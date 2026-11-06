import { getWeaponContent } from "@shared/content/catalog.ts";
import type { ResourceId } from "@shared/ids/ResourceId.ts";

export type LocalWeaponState = {
  typeId: ResourceId;
  cooldownTicksRemaining?: number;
  ammoInMag?: number;
  reloadTicksRemaining?: number;
};

type HeldAttackControllerOptions = {
  tickRate: () => number;
};

export class HeldAttackController {
  private state: { kind: "ready" } | { kind: "cooldown"; untilMs: number } = {
    kind: "ready",
  };
  private readonly tickRate: () => number;

  constructor(options: HeldAttackControllerOptions) {
    this.tickRate = options.tickRate;
  }

  public reset(): void {
    this.state = { kind: "ready" };
  }

  public canSendHeldAttack(
    nowMs: number,
    activeWeapon: LocalWeaponState,
  ): boolean {
    if (this.state.kind === "cooldown") {
      if (nowMs < this.state.untilMs) return false;
      this.state = { kind: "ready" };
    }
    return this.canLikelyExecuteAttack(activeWeapon);
  }

  public canLikelyExecuteAttack(activeWeapon: LocalWeaponState): boolean {
    if (
      typeof activeWeapon.cooldownTicksRemaining === "number" &&
      activeWeapon.cooldownTicksRemaining > 0
    ) {
      return false;
    }
    if (
      typeof activeWeapon.reloadTicksRemaining === "number" &&
      activeWeapon.reloadTicksRemaining > 0
    ) {
      return false;
    }
    if (
      typeof activeWeapon.ammoInMag === "number" &&
      activeWeapon.ammoInMag <= 0
    ) {
      return false;
    }
    return true;
  }

  public onAttackSent(nowMs: number, activeWeapon: LocalWeaponState): void {
    const weaponContent = getWeaponContent(activeWeapon.typeId);
    if (!weaponContent) {
      return;
    }

    const cooldownDurationMs =
      (weaponContent.cooldownTicks * 1000) / this.tickRate();
    this.state = {
      kind: "cooldown",
      untilMs: nowMs + Math.max(1, cooldownDurationMs),
    };
  }
}
