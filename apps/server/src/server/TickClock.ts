/**
 * Fixed-rate timer wrapper used by the authoritative server tick loop.
 * Keeps timer concerns out of GameServer.
 */
export class TickClock {
  private readonly intervalMs: number;
  private state:
    | { kind: "stopped" }
    | {
        kind: "running";
        timer: ReturnType<typeof setTimeout>;
        nextTickAtMs: number;
        overloadCounter: number;
      } = { kind: "stopped" };

  /**
   * Creates a timer that targets the configured tick rate.
   * @param tickRate Desired simulation ticks per second.
   */
  constructor(tickRate: number) {
    this.intervalMs = 1000 / tickRate;
  }

  /**
   * Starts periodic callbacks at the configured fixed interval.
   * @param cb Tick callback invoked on each interval.
   */
  public start(cb: () => void): void {
    if (this.state.kind === "running") {
      return;
    }

    const pump = (): void => {
      const state = this.state;
      if (state.kind !== "running") return;

      let now = performance.now();
      let steps = 0;
      while (now >= state.nextTickAtMs && steps < 3) {
        cb();
        if (this.state !== state) return;
        state.nextTickAtMs += this.intervalMs;
        steps += 1;
        now = performance.now();
      }

      if (now >= state.nextTickAtMs) {
        const skippedTicks =
          Math.floor((now - state.nextTickAtMs) / this.intervalMs) + 1;
        state.nextTickAtMs += skippedTicks * this.intervalMs;
        state.overloadCounter += 1;
        if (state.overloadCounter % 30 === 0) {
          console.warn("tick_clock_overloaded");
        }
      }

      const delayMs = Math.max(1, Math.round(state.nextTickAtMs - now));
      state.timer = setTimeout(pump, delayMs);
    };

    this.state = {
      kind: "running",
      timer: setTimeout(pump, Math.max(1, Math.round(this.intervalMs))),
      nextTickAtMs: performance.now() + this.intervalMs,
      overloadCounter: 0,
    };
  }

  /**
   * Stops the periodic callback loop if it is running.
   */
  public stop(): void {
    if (this.state.kind === "running") clearTimeout(this.state.timer);
    this.state = { kind: "stopped" };
  }
}
