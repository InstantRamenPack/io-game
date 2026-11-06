import type { Entity } from "@server/entities/Entity.ts";
import type { World } from "@server/world/World.ts";
import { Player } from "@server/entities/Player.ts";
import type {
  ExtractionLockedReason,
  ExtractionSnapshot,
} from "@shared/net/snapshots.ts";
import { extractionConfig } from "@shared/config/gameplayConfig.ts";
import { scaleAuthoredSimulationTicks } from "@shared/config/simulationTicks.ts";

export const HELIPAD_X = extractionConfig.fallbackHelipad.x;
export const HELIPAD_Y = extractionConfig.fallbackHelipad.y;
export const HELIPAD_RADIUS = extractionConfig.fallbackHelipad.radius;

type ExtractionState =
  | { kind: "active" }
  | { kind: "locked"; reason: ExtractionLockedReason }
  | { kind: "boarding"; elapsedTicks: number }
  | { kind: "complete"; elapsedTicks: number };

export class ExtractionSystem {
  private state: ExtractionState = { kind: "active" };
  private boardTimerGoalTicks = 0;

  private cachedPlayersOnPad = 0;
  private cachedTotalAlivePlayers = 0;
  private cachedEnemiesInRadius = 0;
  private readonly enemyQueryBuffer: Entity[] = [];

  constructor(_waveSystem?: unknown) {}

  public isComplete(): boolean {
    return this.state.kind === "complete";
  }

  public update(world: World): void {
    if (this.state.kind === "complete") {
      return;
    }
    this.boardTimerGoalTicks = scaleAuthoredSimulationTicks(
      extractionConfig.boardTimerGoalTicks,
      world.gameConfig.tickRate,
    );
    const simStep = world.gameConfig.simulationSpeedMultiplier;

    const helipad = world.proceduralLayout?.extraction ?? {
      x: HELIPAD_X,
      y: HELIPAD_Y,
      radius: HELIPAD_RADIUS,
    };

    let totalAlivePlayers = 0;
    let playersOnPad = 0;
    for (const entity of world.entities.all()) {
      if (!(entity instanceof Player) || !entity.alive) {
        continue;
      }
      totalAlivePlayers += 1;
      const dx = entity.x - helipad.x;
      const dy = entity.y - helipad.y;
      if (Math.sqrt(dx * dx + dy * dy) <= helipad.radius) {
        playersOnPad += 1;
      }
    }

    let enemiesInRadius = 0;
    world.ensureSpatialIndex();
    for (const entity of world.spatial.queryBox(
      helipad.x - extractionConfig.enemyDangerRadius,
      helipad.y - extractionConfig.enemyDangerRadius,
      helipad.x + extractionConfig.enemyDangerRadius,
      helipad.y + extractionConfig.enemyDangerRadius,
      this.enemyQueryBuffer,
    )) {
      if (!entity.typeId.startsWith("enemy:") || !entity.alive) {
        continue;
      }
      const dx = entity.x - helipad.x;
      const dy = entity.y - helipad.y;
      if (Math.sqrt(dx * dx + dy * dy) <= extractionConfig.enemyDangerRadius) {
        enemiesInRadius += 1;
      }
    }

    this.cachedPlayersOnPad = playersOnPad;
    this.cachedTotalAlivePlayers = totalAlivePlayers;
    this.cachedEnemiesInRadius = enemiesInRadius;

    if (
      world.infrastructureSystem &&
      !world.infrastructureSystem.isCommsActive()
    ) {
      this.state = { kind: "locked", reason: "comms_offline" };
      return;
    }

    const allOnPad = totalAlivePlayers > 0 && playersOnPad >= totalAlivePlayers;

    switch (this.state.kind) {
      case "locked":
        this.state = { kind: "active" };
        break;
      case "active":
        if (allOnPad) this.state = { kind: "boarding", elapsedTicks: 0 };
        break;
      case "boarding": {
        if (!allOnPad) {
          this.state = { kind: "active" };
          break;
        }
        const elapsedTicks = Math.min(
          this.state.elapsedTicks + simStep,
          this.boardTimerGoalTicks,
        );
        this.state =
          elapsedTicks >= this.boardTimerGoalTicks
            ? { kind: "complete", elapsedTicks }
            : { kind: "boarding", elapsedTicks };
        break;
      }
    }
  }

  public toSnapshot(): ExtractionSnapshot {
    return {
      stage: this.state.kind === "boarding" ? "board_timer" : this.state.kind,
      lockedReason:
        this.state.kind === "locked" ? this.state.reason : undefined,
      boardElapsedTicks:
        this.state.kind === "boarding" || this.state.kind === "complete"
          ? Math.round(this.state.elapsedTicks)
          : 0,
      boardTimerGoalTicks: this.boardTimerGoalTicks,
      chopperElapsedTicks: 0,
      playersOnPad: this.cachedPlayersOnPad,
      totalAlivePlayers: this.cachedTotalAlivePlayers,
      enemiesInRadius: this.cachedEnemiesInRadius,
    };
  }
}
