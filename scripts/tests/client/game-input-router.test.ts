import { withManualClock } from "@tests/helpers/manualClock.ts";
import { INTERACT_HOLD_DURATION_MS } from "@shared/gameplay/constants.ts";
import { describe, expect, test } from "bun:test";
import type { InputCommand } from "@client/input/InputCommand.ts";
import type { InputContext } from "@client/input/InputContext.ts";
import { GameInputRouter } from "@client/input/GameInputRouter.ts";

function makePlayingContext(): InputContext {
  return {
    sessionMode: "playing",
    chatOpen: false,
    inventoryOpen: false,
    craftingOpen: false,
    chestOpen: false,
    textEntryActive: false,
    nearPickup: false,
    nearChest: null,
    nearCraftingStation: false,
    nearDamagedTower: null,
    selectedUsableTypeId: null,
  };
}

describe("game input router", () => {
  test("pressing R requests a manual reload in active gameplay", () => {
    const commands: InputCommand[] = [];
    const router = new GameInputRouter({
      getContext: makePlayingContext,
      dispatch: (command) => commands.push(command),
    });
    const event = {
      key: "r",
      code: "KeyR",
      repeat: false,
      preventDefault() {},
      stopPropagation() {},
    } as KeyboardEvent;

    (
      router as unknown as {
        onKeyDown(event: KeyboardEvent): void;
      }
    ).onKeyDown(event);

    expect(commands).toEqual([{ type: "reloadSelectedWeapon" }]);
  });
});

function key(
  router: GameInputRouter,
  kind: "down" | "up",
  value: string,
): void {
  const handler = router as unknown as {
    onKeyDown(event: KeyboardEvent): void;
    onKeyUp(event: KeyboardEvent): void;
  };
  const event = {
    key: value,
    repeat: false,
    preventDefault() {},
    stopPropagation() {},
  } as KeyboardEvent;
  if (kind === "down") handler.onKeyDown(event);
  else handler.onKeyUp(event);
}

test("releasing a hold cancels its timer; a completed hold dispatches only once", () => {
  withManualClock((clock) => {
    const context = {
      ...makePlayingContext(),
      selectedUsableTypeId: "item:medkit" as const,
    };
    const commands: InputCommand[] = [];
    const router = new GameInputRouter({
      getContext: () => context,
      dispatch: (command) => commands.push(command),
    });
    key(router, "down", "e");
    clock.advance(INTERACT_HOLD_DURATION_MS - 1);
    key(router, "up", "e");
    clock.advance(INTERACT_HOLD_DURATION_MS);
    expect(commands.map((command) => command.type)).toEqual([
      "startUseItemHold",
      "cancelUseItemHold",
    ]);
    commands.length = 0;
    key(router, "down", "e");
    clock.advance(INTERACT_HOLD_DURATION_MS);
    key(router, "up", "e");
    clock.advance(INTERACT_HOLD_DURATION_MS);
    expect(commands).toEqual([
      { type: "startUseItemHold" },
      { type: "useConsumable", typeId: "item:medkit" },
    ]);
    expect(clock.pending()).toBe(0);
  });
});

test("moving away cancels repair before a new tower can inherit the old hold", () => {
  withManualClock((clock) => {
    const context = {
      ...makePlayingContext(),
      nearDamagedTower: 12 as number | null,
    };
    const commands: InputCommand[] = [];
    const router = new GameInputRouter({
      getContext: () => context,
      dispatch: (command) => commands.push(command),
    });
    key(router, "down", "r");
    clock.advance(100);
    context.nearDamagedTower = 13;
    router.syncContext();
    clock.advance(INTERACT_HOLD_DURATION_MS);
    expect(commands.map((command) => command.type)).toEqual([
      "startRepairHold",
      "cancelRepairHold",
    ]);
    commands.length = 0;
    key(router, "down", "r");
    clock.advance(INTERACT_HOLD_DURATION_MS);
    key(router, "up", "r");
    expect(commands).toEqual([
      { type: "startRepairHold" },
      { type: "repairTower", towerId: 13 },
    ]);
    expect(clock.pending()).toBe(0);
  });
});

test("ending a session cancels pending consumable and repair actions", () => {
  withManualClock((clock) => {
    const context: InputContext = {
      ...makePlayingContext(),
      nearDamagedTower: 12,
      selectedUsableTypeId: "item:medkit",
    };
    const commands: InputCommand[] = [];
    const router = new GameInputRouter({
      getContext: () => context,
      dispatch: (command) => commands.push(command),
    });
    key(router, "down", "r");
    key(router, "down", "e");
    context.sessionMode = "menu";
    router.syncContext();
    clock.advance(INTERACT_HOLD_DURATION_MS * 2);
    expect(commands.map((command) => command.type)).toEqual([
      "startRepairHold",
      "startUseItemHold",
      "cancelUseItemHold",
      "cancelRepairHold",
    ]);
    expect(clock.pending()).toBe(0);
  });
});
