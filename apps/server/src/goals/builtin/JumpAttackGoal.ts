import { makeHitboxRect } from "@shared/geometry/hitbox.ts";
import type { Enemy } from "@server/entities/Enemy.ts";
import { Player } from "@server/entities/Player.ts";
import { Goal } from "@server/goals/Goal.ts";
import { megaknightSlam } from "@server/effects/area/areaEffects.ts";
import type { GoalContext } from "@server/goals/GoalContext.ts";
import { goalTargetResolver } from "@server/goals/services/GoalTargetResolver.ts";

type JumpState =
  | { kind: "idle" }
  | { kind: "cooldown"; untilTick: number }
  | {
      kind: "windup" | "airborne" | "land";
      tick: number;
      targetX: number;
      targetY: number;
    };
type ActiveJump = Extract<JumpState, { tick: number }>;

const WINDUP_TICKS = 8;
const AIRBORNE_TICKS = 3;
const LAND_TICKS = 12;
const COOLDOWN_TICKS = 50;
const ANIMATION_PROFILE_NAME = "jump_attack_animation";

/**
 * Jump attack goal: winds up, leaps to target, lands with AoE damage.
 * Body hitboxes compress while airborne and burst larger on impact.
 */
export class JumpAttackGoal<TSelf extends Enemy = Enemy> extends Goal<TSelf> {
  private state: JumpState = { kind: "idle" };

  private readonly baseProfileName: string;
  private readonly baseSize: number;
  private readonly minSize: number;
  private readonly landSize: number;
  private readonly jumpRange: number;
  /**
   * @param priority Lower values run first.
   * @param baseProfileName Profile to restore after the jump sequence ends.
   * @param baseSize Normal hitbox size used for windup interpolation.
   * @param minSize Hitbox size while airborne.
   * @param landSize Peak hitbox size on impact.
   * @param jumpRange Distance to target that triggers the jump.
   */
  constructor(
    priority: number,
    baseProfileName: string,
    baseSize: number,
    minSize: number,
    landSize: number,
    jumpRange: number,
  ) {
    super(priority, ["move", "attack"]);
    this.baseProfileName = baseProfileName;
    this.baseSize = baseSize;
    this.minSize = minSize;
    this.landSize = landSize;
    this.jumpRange = jumpRange;
  }

  public override canStart(ctx: GoalContext<TSelf>): boolean {
    if (
      this.state.kind === "cooldown" &&
      ctx.world.tick >= this.state.untilTick
    )
      this.state = { kind: "idle" };
    if (this.state.kind !== "idle") return false;
    return this.resolveTargetInRange(ctx) !== null;
  }

  public override start(ctx: GoalContext<TSelf>): void {
    ctx.self.setDesiredVelocity(0, 0);
    ctx.self.setHitboxProfile(this.baseProfileName);
    const target = this.resolveTargetInRange(ctx);
    this.state = {
      kind: "windup",
      tick: 0,
      targetX: target?.x ?? ctx.self.x,
      targetY: target?.y ?? ctx.self.y,
    };
  }

  public override tick(ctx: GoalContext<TSelf>): void {
    const state = this.state;
    switch (state.kind) {
      case "windup":
        this.tickWindup(ctx, state);
        break;
      case "airborne":
        this.tickAirborne(ctx, state);
        break;
      case "land":
        this.tickLand(ctx, state);
        break;
      default:
        return;
    }
    if (this.state === state) state.tick++;
  }

  public override shouldContinue(_ctx: GoalContext<TSelf>): boolean {
    return (
      this.state.kind === "windup" ||
      this.state.kind === "airborne" ||
      this.state.kind === "land"
    );
  }

  public override stop(ctx: GoalContext<TSelf>): void {
    if (this.state.kind !== "cooldown") this.state = { kind: "idle" };
    ctx.self.setHitboxProfile(this.baseProfileName);
    ctx.self.setDesiredVelocity(0, 0);
  }

  private tickWindup(ctx: GoalContext<TSelf>, state: ActiveJump): void {
    const t = Math.min(1, state.tick / Math.max(1, WINDUP_TICKS - 1));
    const size = Math.round(this.lerp(this.baseSize, this.minSize, t));
    this.setAnimatedSquareHitbox(ctx, size);

    if (state.tick >= WINDUP_TICKS - 1) {
      this.state = { ...state, kind: "airborne", tick: 0 };
    }
  }

  private tickAirborne(ctx: GoalContext<TSelf>, state: ActiveJump): void {
    this.setAnimatedSquareHitbox(ctx, this.minSize);

    const remaining = AIRBORNE_TICKS - state.tick;
    const dx = state.targetX - ctx.self.x;
    const dy = state.targetY - ctx.self.y;
    const launchVx = dx / Math.max(1, AIRBORNE_TICKS);
    const launchVy = dy / Math.max(1, AIRBORNE_TICKS);

    if (state.tick === 0) {
      ctx.self.applyImpulse(launchVx, launchVy);
    }

    if (remaining <= 1 || (Math.abs(dx) < 1 && Math.abs(dy) < 1)) {
      ctx.self.x = state.targetX;
      ctx.self.y = state.targetY;
      ctx.self.resetMovement();
    } else {
      const { momentumVx, momentumVy } = ctx.self.getDebugVelocityComponents();
      ctx.self.steerTowardVelocity(
        dx / remaining - momentumVx,
        dy / remaining - momentumVy,
        Math.hypot(dx / remaining, dy / remaining),
      );
    }

    if (state.tick >= AIRBORNE_TICKS - 1) {
      this.state = { ...state, kind: "land", tick: 0 };
    }
  }

  private tickLand(ctx: GoalContext<TSelf>, state: ActiveJump): void {
    if (state.tick === 0) {
      ctx.self.resetMovement();
      this.applyAoeDamage(ctx);
    }

    const half = LAND_TICKS / 2;
    const size =
      state.tick < half
        ? this.lerp(this.minSize, this.landSize, state.tick / half)
        : this.lerp(this.landSize, this.baseSize, (state.tick - half) / half);
    this.setAnimatedSquareHitbox(ctx, Math.round(size));

    if (state.tick >= LAND_TICKS - 1) {
      ctx.self.setHitboxProfile(this.baseProfileName);
      this.state = {
        kind: "cooldown",
        untilTick: ctx.world.tick + COOLDOWN_TICKS,
      };
    }
  }

  private applyAoeDamage(ctx: GoalContext<TSelf>): void {
    megaknightSlam.apply(ctx.world, ctx.self, {
      x: ctx.self.x,
      y: ctx.self.y,
    });
  }

  private setAnimatedSquareHitbox(ctx: GoalContext<TSelf>, size: number): void {
    ctx.self.setHitboxProfileRects(ANIMATION_PROFILE_NAME, [
      makeHitboxRect(size, size),
    ]);
    ctx.self.setHitboxProfile(ANIMATION_PROFILE_NAME);
  }

  private resolveTarget(ctx: GoalContext<TSelf>): Player | null {
    return goalTargetResolver.resolveTrackedLivingTarget(ctx, Player);
  }

  private resolveTargetInRange(ctx: GoalContext<TSelf>): Player | null {
    const target = this.resolveTarget(ctx);
    if (!target) {
      return null;
    }
    const dx = target.x - ctx.self.x;
    const dy = target.y - ctx.self.y;
    return dx * dx + dy * dy <= this.jumpRange * this.jumpRange ? target : null;
  }

  private lerp(a: number, b: number, t: number): number {
    return a + (b - a) * t;
  }
}
