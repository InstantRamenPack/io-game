import type { GoalActor } from "@server/goals/GoalActor.ts";
import type { GoalContext } from "@server/goals/GoalContext.ts";
import type { Goal, GoalControl } from "@server/goals/Goal.ts";

/**
 * Selects and runs the best compatible goal set for one goal-controlled entity each tick.
 */
export class GoalSelector<TSelf extends GoalActor = GoalActor> {
  private readonly goals: Array<{
    goal: Goal<TSelf>;
    controlMask: number;
    state: "inactive" | "starting" | "active" | "stopping";
  }> = [];

  /**
   * Registers a new goal and keeps the selector sorted by priority.
   * @param goal Goal to add.
   */
  public add(goal: Goal<TSelf>): void {
    this.goals.push({
      goal,
      controlMask: this.resolveControlMask(goal.controls),
      state: "inactive",
    });
    this.goals.sort((left, right) => left.goal.priority - right.goal.priority);
  }

  /**
   * Stops and removes all active goals.
   * @param ctx Runtime goal context for the acting entity.
   */
  public clear(ctx: GoalContext<TSelf>): void {
    for (const scheduled of this.goals) {
      if (scheduled.state === "active") {
        scheduled.goal.stop(ctx);
      }
      scheduled.state = "inactive";
    }
  }

  /**
   * Chooses the desired active goal set, starts/stops deltas, then ticks actives.
   * @param ctx Runtime goal context for the acting entity.
   */
  public tick(ctx: GoalContext<TSelf>): void {
    let claimedControlsMask = 0;

    for (const scheduled of this.goals) {
      if ((claimedControlsMask & scheduled.controlMask) !== 0) {
        scheduled.state =
          scheduled.state === "active" ? "stopping" : "inactive";
        continue;
      }

      const eligible =
        scheduled.state === "active"
          ? scheduled.goal.shouldContinue(ctx)
          : scheduled.goal.canStart(ctx);
      if (!eligible) {
        scheduled.state =
          scheduled.state === "active" ? "stopping" : "inactive";
        continue;
      }

      scheduled.state = scheduled.state === "active" ? "active" : "starting";
      claimedControlsMask |= scheduled.controlMask;
    }

    for (const scheduled of this.goals) {
      if (scheduled.state === "stopping") {
        scheduled.goal.stop(ctx);
      }
    }

    for (const scheduled of this.goals) {
      if (scheduled.state === "starting") {
        scheduled.goal.start(ctx);
      }
    }

    for (const scheduled of this.goals) {
      if (scheduled.state === "starting") scheduled.state = "active";
      else if (scheduled.state === "stopping") scheduled.state = "inactive";
      if (scheduled.state === "active") {
        scheduled.goal.tick(ctx);
      }
    }
  }
  public hasActiveControl(control: GoalControl): boolean {
    const requestedControlMask = GOAL_CONTROL_MASK[control];
    for (const scheduled of this.goals) {
      if (
        (scheduled.state === "active" || scheduled.state === "stopping") &&
        (scheduled.controlMask & requestedControlMask) !== 0
      ) {
        return true;
      }
    }
    return false;
  }

  private resolveControlMask(
    requestedControls: readonly GoalControl[],
  ): number {
    let controlMask = 0;
    for (const requestedControl of requestedControls) {
      controlMask |= GOAL_CONTROL_MASK[requestedControl];
    }
    return controlMask;
  }
}

const GOAL_CONTROL_MASK: Record<GoalControl, number> = {
  move: 1,
  look: 2,
  attack: 4,
  target: 8,
};
