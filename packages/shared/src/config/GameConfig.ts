import { COMPAT_HASH } from "@shared/config/compatManifest.ts";
import {
  dayNightConfig,
  runtimeConfig,
} from "@shared/config/gameplayConfig.ts";

/**
 * Shared runtime configuration used by both server and client.
 * Values are loaded from strict shared JSON config.
 */
export class GameConfig {
  public tickRate = runtimeConfig.tickRate;
  public simulationSpeedMultiplier = runtimeConfig.simulationSpeedMultiplier;
  public worldSize = { ...runtimeConfig.worldSize };
  public collision = { ...runtimeConfig.collision };
  public network = { ...runtimeConfig.network };
  public replication = { ...runtimeConfig.replication };
  public debug = { ...runtimeConfig.debug };
  public interpolation = { ...runtimeConfig.interpolation };
  public dayNight = {
    dayDurationTicks: dayNightConfig.dayDurationTicks,
    nightDurationTicks: dayNightConfig.nightDurationTicks,
    stormDamage: { ...dayNightConfig.stormDamage },
  };
  public compatHash = COMPAT_HASH;

  /**
   * Creates a config instance from the shared JSON-backed defaults.
   * @returns Loaded runtime configuration.
   */
  public static load(
    env: Record<string, string | undefined> = process.env,
  ): GameConfig {
    const config = new GameConfig();
    const envTickRate = env.TICK_RATE ?? env.DEBUG_TICK_RATE;
    if (envTickRate !== undefined) {
      const parsedTickRate = Number(envTickRate);
      if (!Number.isFinite(parsedTickRate) || parsedTickRate <= 0) {
        throw new Error(
          `Invalid TICK_RATE "${envTickRate}". Expected a positive number.`,
        );
      }
      config.tickRate = parsedTickRate;
    }
    const envSimulationSpeed =
      env.SIMULATION_SPEED_MULTIPLIER ??
      env.SIMULATION_SPEED ??
      env.DEBUG_SIMULATION_SPEED;
    if (envSimulationSpeed !== undefined) {
      const parsedSimulationSpeed = Number(envSimulationSpeed);
      if (
        !Number.isFinite(parsedSimulationSpeed) ||
        parsedSimulationSpeed <= 0
      ) {
        throw new Error(
          `Invalid SIMULATION_SPEED "${envSimulationSpeed}". Expected a positive number.`,
        );
      }
      config.simulationSpeedMultiplier = parsedSimulationSpeed;
    }
    return config;
  }
}
