import type { Entity } from "@server/entities/Entity.ts";
import type { GoalActor } from "@server/goals/GoalActor.ts";
import type { GoalContext } from "@server/goals/GoalContext.ts";
import { Goal } from "@server/goals/Goal.ts";
import { MeleeWeapon } from "@server/items/MeleeWeapon.ts";
import { goalTargetResolver } from "@server/goals/services/GoalTargetResolver.ts";

/**
 * Melee attack goal that swings one configured weapon slot once a target is in range.
 */
export class AttackAtGoal<
  TSelf extends Entity & GoalActor = Entity & GoalActor,
> extends Goal<TSelf> {
  private readonly weaponSlot: number;
  private readonly minIntervalTicks: number;
  private state:
    | { kind: "ready" }
    | { kind: "cooldown"; ticksRemaining: number } = { kind: "ready" };

  constructor(priority: number, weaponSlot: number, minIntervalTicks = 0) {
    super(priority, ["attack"]);
    this.weaponSlot = weaponSlot;
    this.minIntervalTicks = minIntervalTicks;
  }

  public override canStart(ctx: GoalContext<TSelf>): boolean {
    const weapon = this.resolveWeapon(ctx);
    return this.resolveTargetInRange(ctx, weapon) !== null;
  }

  public override start(_ctx: GoalContext<TSelf>): void {
    // no-op
  }

  public override tick(ctx: GoalContext<TSelf>): void {
    if (this.state.kind === "cooldown") {
      this.state.ticksRemaining--;
      if (this.state.ticksRemaining <= 0) this.state = { kind: "ready" };
    }

    const weapon = this.resolveWeapon(ctx);
    const target = this.resolveTargetInRange(ctx, weapon);
    if (!target || this.state.kind === "cooldown") {
      return;
    }

    this.state =
      this.minIntervalTicks > 0
        ? { kind: "cooldown", ticksRemaining: this.minIntervalTicks }
        : { kind: "ready" };
    weapon.hit(
      ctx.world,
      ctx.self,
      Math.atan2(target.y - ctx.self.y, target.x - ctx.self.x),
    );
  }

  public override shouldContinue(ctx: GoalContext<TSelf>): boolean {
    const weapon = this.resolveWeapon(ctx);
    return this.resolveTargetInRange(ctx, weapon) !== null;
  }

  public override stop(_ctx: GoalContext<TSelf>): void {
    // no-op
  }

  private resolveTargetInRange(
    ctx: GoalContext<TSelf>,
    weapon: MeleeWeapon,
  ): Entity | null {
    const target = goalTargetResolver.resolveTrackedCombatTarget(ctx);
    if (!target) {
      return null;
    }

    return weapon.canReachTarget(ctx.world, ctx.self, target) ? target : null;
  }

  private resolveWeapon(ctx: GoalContext<TSelf>): MeleeWeapon {
    const weapon = ctx.self.weapons[this.weaponSlot];
    if (weapon instanceof MeleeWeapon) {
      return weapon;
    }

    throw new Error(
      `AttackAtGoal expected melee weapon in slot ${this.weaponSlot} for ${ctx.self.typeId}.`,
    );
  }
}
