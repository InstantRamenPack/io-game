import { expect, spyOn, test } from "bun:test";
import { Container, Sprite, Texture } from "pixi.js";
import { KatanaEquippedRenderer } from "@client/render/entity/equipped/KatanaEquippedRenderer.ts";
import {
  buildEquippedRenderContext,
  equippedAttackProgress,
} from "@client/render/entity/equipped/equippedItemVisualSync.ts";
import {
  katanaSweepDownRotationOffset,
  katanaSweepUpRotationOffset,
  katanaStabComboPose,
  resolveKatanaSwingOffsets,
} from "@client/render/entity/equipped/katanaEquippedAnimation.ts";
import {
  getItemRendering,
  requireWeaponContent,
} from "@shared/content/catalog.ts";
import { ClientEntity } from "@client/net/ClientEntity.ts";
import { makePlayerSnapshot } from "@tests/helpers/snapshotFixtures.ts";
import { TimedAnimation } from "@client/render/TimedAnimation.ts";

function input(facingLeft: boolean) {
  const context = buildEquippedRenderContext({
    entity: new ClientEntity(makePlayerSnapshot(1, 0, 0), 1, 8),
    rotation: facingLeft ? Math.PI : 0,
    typeId: "item:katana",
    weaponContent: requireWeaponContent("item:katana"),
    renderManifest: getItemRendering("item:katana")!.sprite!,
    attackAnimationDurationMs: 300,
    attackAnimationRemainingMs: 300,
  });
  return {
    ...context,
    container: new Container(),
    sprite: new Sprite(Texture.WHITE),
    texture: Texture.WHITE,
  };
}

for (const facingLeft of [false, true]) {
  test(`katana preserves chained sweep/sweep/stab poses facing ${facingLeft ? "left" : "right"}`, () => {
    const time = spyOn(performance, "now").mockReturnValue(0);
    try {
      const renderer = new KatanaEquippedRenderer();
      const view = input(facingLeft);
      const offsets = resolveKatanaSwingOffsets(
        view.renderManifest,
        view.facingLeft,
      );
      const baseRotation =
        view.rotation +
        (view.renderManifest.rotationDeg * Math.PI) / 180 +
        (facingLeft ? Math.PI : 0);
      for (const [index, phase] of ["down", "up", "stab"].entries()) {
        time.mockReturnValue(index * 300);
        renderer.onAttackStart(view);
        // A duplicate observed attack edge cannot advance an active combo.
        renderer.onAttackStart(view);
        view.progress = 0.5;
        renderer.syncAnimated(view);
        if (phase === "stab") {
          const stab = katanaStabComboPose(
            0.5,
            offsets,
            view.renderManifest,
            getItemRendering("item:katana")!.comboStab!.jabDistance,
            view.mirrorSign,
          );
          expect(view.container.rotation).toBeCloseTo(
            baseRotation + stab.rotationOffset,
          );
          expect(view.sprite.x).toBeCloseTo(stab.spriteX);
        } else {
          const rotation =
            phase === "down"
              ? katanaSweepDownRotationOffset(0.5, offsets)
              : katanaSweepUpRotationOffset(0.5, offsets);
          expect(view.container.rotation).toBeCloseTo(baseRotation + rotation);
        }
        view.progress = 1;
        renderer.syncAnimated(view);
      }
      expect(view.container.rotation).toBeCloseTo(
        baseRotation + offsets.startOffset,
      );
      time.mockReturnValue(3000);
      renderer.onAttackStart(view);
      view.progress = 0.5;
      renderer.syncAnimated(view);
      expect(view.container.rotation).toBeCloseTo(
        baseRotation + katanaSweepDownRotationOffset(0.5, offsets),
      );
      view.sprite.destroy();
      view.container.destroy();
    } finally {
      time.mockRestore();
    }
  });
}

test("completed attack animations retain their duration for idle combo timing and restart cleanly", () => {
  const animation = new TimedAnimation();
  const progress = () =>
    equippedAttackProgress({
      attackAnimationDurationMs: animation.durationMs,
      attackAnimationRemainingMs: animation.remainingMs,
    });
  expect(progress()).toBe(0);
  animation.start(300);
  animation.advance(150);
  expect(progress()).toBe(0.5);
  animation.advance(200);
  animation.advance(1000);
  expect(progress()).toBe(1);
  expect(animation.durationMs).toBe(300);
  animation.start(200);
  expect(progress()).toBe(0);
  animation.reset();
  expect(animation.remainingMs).toBe(0);
  expect(animation.durationMs).toBe(0);
});
