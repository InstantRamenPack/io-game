import { getItemRendering, getWeaponContent } from "@shared/content/catalog.ts";
import { shouldResetKatanaComboByCooldownMs } from "@shared/gameplay/katanaCombo.ts";
import type {
  EquippedAnimatedSyncInput,
  EquippedItemRenderer,
  EquippedRenderContext,
  EquippedStaticSyncInput,
} from "@client/render/entity/equipped/EquippedItemRenderer.ts";
import { BaseEquippedItemRenderer } from "@client/render/entity/equipped/EquippedItemRenderer.ts";
import { toRadians } from "@client/render/entity/equipped/equippedMath.ts";
import {
  katanaChainBreakRecoverRotationOffset,
  katanaStabComboPose,
  katanaSweepDownRotationOffset,
  katanaSweepUpRotationOffset,
  resolveKatanaSwingOffsets,
} from "@client/render/entity/equipped/katanaEquippedAnimation.ts";

type KatanaComboPhase = "sweepDown" | "sweepUp" | "stab";

type EntityKatanaState =
  | { kind: "idle" }
  | { kind: "attacking"; phase: KatanaComboPhase; lastAttackMs: number }
  | {
      kind: "carrying";
      nextPhase: "sweepUp" | "stab";
      rotationOffset: number;
      lastAttackMs: number;
    }
  | {
      kind: "recovering";
      fromRotationOffset: number;
      startMs: number;
      durationMs: number;
    };

/**
 * Held katana combo: sweep down and hold, sweep back to center, then a fast
 * middle stab with recover-and-rise. No idle recovery between chained steps;
 * a separate recover plays when the chain window expires without another attack.
 */
export class KatanaEquippedRenderer
  extends BaseEquippedItemRenderer
  implements EquippedItemRenderer
{
  private readonly stateByEntityId = new Map<number, EntityKatanaState>();

  public override syncStatic(input: EquippedStaticSyncInput): void {
    super.syncStatic(input);
    const state = this.getOrCreateState(input.entity.id);
    this.syncIdleOrCarryOrRecover(input, state);
  }

  public override syncAnimated(input: EquippedAnimatedSyncInput): void {
    const state = this.beginChainBreakRecoverIfNeeded(
      input,
      this.getOrCreateState(input.entity.id),
    );
    if (state.kind !== "attacking") {
      this.syncIdleOrCarryOrRecover(input, state);
      return;
    }

    const phase = state.phase;
    const offsets = resolveKatanaSwingOffsets(
      input.renderManifest,
      input.facingLeft,
    );

    if (input.progress >= 0.999) {
      const finished = this.finishAttackPhase(state, offsets);
      this.stateByEntityId.set(input.entity.id, finished);
      this.syncIdleOrCarryOrRecover(input, finished);
      return;
    }

    const baseRotation =
      input.rotation +
      toRadians(input.renderManifest.rotationDeg) +
      (input.facingLeft ? Math.PI : 0);

    if (phase === "stab") {
      const stabPose = katanaStabComboPose(
        input.progress,
        offsets,
        input.renderManifest,
        this.resolveStabJabDistance(input.typeId),
        input.mirrorSign,
      );
      input.sprite.position.set(stabPose.spriteX, stabPose.spriteY);
      input.container.rotation = baseRotation + stabPose.rotationOffset;
      return;
    }

    const rotationOffset =
      phase === "sweepDown"
        ? katanaSweepDownRotationOffset(input.progress, offsets)
        : katanaSweepUpRotationOffset(input.progress, offsets);
    input.sprite.position.set(
      input.renderManifest.x * (input.mirrorSign === 1 ? 1 : -1),
      input.renderManifest.y,
    );
    input.container.rotation = baseRotation + rotationOffset;
  }

  public onAttackStart(context: EquippedRenderContext): void {
    const state = this.getOrCreateState(context.entity.id);
    if (state.kind === "attacking") return;

    const weaponContent = getWeaponContent(context.typeId);
    const comboContent =
      weaponContent?.attackStyle === "swing" ? weaponContent.combo : undefined;
    if (!comboContent) return;

    const nowMs = performance.now();
    const continueChain =
      state.kind === "carrying" &&
      !shouldResetKatanaComboByCooldownMs(
        comboContent,
        context.attackAnimationDurationMs,
        state.lastAttackMs,
        nowMs,
      );
    this.stateByEntityId.set(context.entity.id, {
      kind: "attacking",
      phase: continueChain ? state.nextPhase : "sweepDown",
      lastAttackMs: nowMs,
    });
  }

  private beginChainBreakRecoverIfNeeded(
    input: EquippedAnimatedSyncInput,
    state: EntityKatanaState,
  ): EntityKatanaState {
    if (state.kind !== "carrying") return state;
    const weaponContent = getWeaponContent(input.typeId);
    const comboContent =
      weaponContent?.attackStyle === "swing" ? weaponContent.combo : undefined;
    if (
      !comboContent ||
      !shouldResetKatanaComboByCooldownMs(
        comboContent,
        input.attackAnimationDurationMs,
        state.lastAttackMs,
        performance.now(),
      )
    )
      return state;
    const recovering: EntityKatanaState = {
      kind: "recovering",
      fromRotationOffset: state.rotationOffset,
      startMs: performance.now(),
      durationMs: input.attackAnimationDurationMs,
    };
    this.stateByEntityId.set(input.entity.id, recovering);
    return recovering;
  }

  private syncIdleOrCarryOrRecover(
    input: EquippedAnimatedSyncInput | EquippedStaticSyncInput,
    state: EntityKatanaState,
  ): void {
    const offsets = resolveKatanaSwingOffsets(
      input.renderManifest,
      input.facingLeft,
    );

    if (state.kind === "recovering") {
      const elapsedMs = performance.now() - state.startMs;
      const progress = elapsedMs / Math.max(1, state.durationMs);
      const rotationOffset = katanaChainBreakRecoverRotationOffset(
        progress,
        state.fromRotationOffset,
        offsets.startOffset,
      );
      this.applyPose(input, rotationOffset);
      if (progress >= 1) {
        this.stateByEntityId.set(input.entity.id, { kind: "idle" });
      }
      return;
    }

    this.applyPose(
      input,
      state.kind === "carrying" ? state.rotationOffset : null,
    );
  }

  private finishAttackPhase(
    state: Extract<EntityKatanaState, { kind: "attacking" }>,
    offsets: ReturnType<typeof resolveKatanaSwingOffsets>,
  ): EntityKatanaState {
    switch (state.phase) {
      case "sweepDown":
        return {
          kind: "carrying",
          nextPhase: "sweepUp",
          rotationOffset: offsets.endOffset,
          lastAttackMs: state.lastAttackMs,
        };
      case "sweepUp":
        return {
          kind: "carrying",
          nextPhase: "stab",
          rotationOffset: offsets.startOffset,
          lastAttackMs: state.lastAttackMs,
        };
      case "stab":
        return { kind: "idle" };
    }
  }

  private applyPose(
    input: EquippedAnimatedSyncInput | EquippedStaticSyncInput,
    rotationOffset: number | null,
  ): void {
    const offsets = resolveKatanaSwingOffsets(
      input.renderManifest,
      input.facingLeft,
    );
    const resolvedOffset = rotationOffset ?? offsets.startOffset;
    input.sprite.position.set(
      input.renderManifest.x * (input.mirrorSign === 1 ? 1 : -1),
      input.renderManifest.y,
    );
    input.container.rotation =
      input.rotation +
      toRadians(input.renderManifest.rotationDeg) +
      resolvedOffset +
      (input.facingLeft ? Math.PI : 0);
  }

  private resolveStabJabDistance(
    typeId: EquippedRenderContext["typeId"],
  ): number {
    const comboStab = getItemRendering(typeId)?.comboStab;
    if (!comboStab) {
      throw new Error(
        `Katana rendering is missing comboStab tuning for ${typeId}.`,
      );
    }
    return comboStab.jabDistance;
  }

  private getOrCreateState(entityId: number): EntityKatanaState {
    const existing = this.stateByEntityId.get(entityId);
    if (existing) {
      return existing;
    }
    const created: EntityKatanaState = { kind: "idle" };
    this.stateByEntityId.set(entityId, created);
    return created;
  }
}
