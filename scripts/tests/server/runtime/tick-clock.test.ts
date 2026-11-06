import { expect, test } from "bun:test";
import { TickClock } from "@server/server/TickClock.ts";
import { withManualClock } from "@tests/helpers/manualClock.ts";

test("stopping a clock from its callback leaves no scheduled work", () => {
  withManualClock((time) => {
    const clock = new TickClock(20);
    let ticks = 0;
    clock.start(() => {
      ticks++;
      clock.stop();
    });
    time.advance(1000);
    expect(ticks).toBe(1);
    expect(time.pending()).toBe(0);
  });
});

test("restarting a clock inside its callback cannot revive the previous loop", () => {
  withManualClock((time) => {
    const clock = new TickClock(20);
    let oldTicks = 0;
    let newTicks = 0;
    clock.start(() => {
      oldTicks++;
      clock.stop();
      clock.start(() => newTicks++);
    });
    time.advance(200);
    expect(oldTicks).toBe(1);
    expect(newTicks).toBe(3);
    expect(time.pending()).toBe(1);
    clock.stop();
    expect(time.pending()).toBe(0);
  });
});
