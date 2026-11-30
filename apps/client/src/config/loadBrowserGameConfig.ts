import { GameConfig } from "@shared/config/GameConfig.ts";

export function loadBrowserGameConfig(): GameConfig {
  return GameConfig.load({
    TICK_RATE: import.meta.env.VITE_TICK_RATE,
    SIMULATION_SPEED_MULTIPLIER: import.meta.env
      .VITE_SIMULATION_SPEED_MULTIPLIER,
  });
}
