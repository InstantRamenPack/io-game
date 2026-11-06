import { spyOn } from "bun:test";

/** Runs synchronous timer tests without waiting for wall-clock time. */
export function withManualClock(
  run: (clock: { advance(ms: number): void; pending(): number }) => void,
): void {
  let now = 0;
  let nextId = 1;
  const tasks = new Map<number, { at: number; callback: () => void }>();
  const timer = spyOn(globalThis, "setTimeout").mockImplementation(((
    callback: () => void,
    delay = 0,
  ) => {
    const id = nextId++;
    tasks.set(id, { at: now + delay, callback });
    return id;
  }) as unknown as typeof setTimeout);
  const clear = spyOn(globalThis, "clearTimeout").mockImplementation(((
    id: number,
  ) => {
    tasks.delete(Number(id));
  }) as typeof clearTimeout);
  const performanceNow = spyOn(performance, "now").mockImplementation(
    () => now,
  );
  try {
    run({
      advance(ms) {
        const end = now + ms;
        for (;;) {
          const next = [...tasks].sort((a, b) => a[1].at - b[1].at)[0];
          if (!next || next[1].at > end) break;
          now = next[1].at;
          tasks.delete(next[0]);
          next[1].callback();
        }
        now = end;
      },
      pending: () => tasks.size,
    });
  } finally {
    timer.mockRestore();
    clear.mockRestore();
    performanceNow.mockRestore();
  }
}
