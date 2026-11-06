type AnimationState =
  | { kind: "idle" }
  | { kind: "playing"; remainingMs: number; durationMs: number }
  | { kind: "finished"; durationMs: number };

/** Shared lifetime for attack animations, damage flashes, and shock pulses. */
export class TimedAnimation {
  private state: AnimationState = { kind: "idle" };

  public get remainingMs(): number {
    return this.state.kind === "playing" ? this.state.remainingMs : 0;
  }

  public get durationMs(): number {
    return this.state.kind === "idle" ? 0 : this.state.durationMs;
  }

  public start(durationMs: number): void {
    this.state = { kind: "playing", remainingMs: durationMs, durationMs };
  }

  public advance(deltaMs: number): void {
    if (this.state.kind !== "playing") return;
    this.state.remainingMs = Math.max(0, this.state.remainingMs - deltaMs);
    if (this.state.remainingMs === 0)
      this.state = { kind: "finished", durationMs: this.state.durationMs };
  }

  public reset(): void {
    this.state = { kind: "idle" };
  }
}
