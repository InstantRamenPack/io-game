import type { InputContext } from "@client/input/InputContext.ts";
import type { InputCommand } from "@client/input/InputCommand.ts";
import { INTERACT_HOLD_DURATION_MS } from "@shared/gameplay/constants.ts";

type RouterOptions = {
  getContext: () => InputContext;
  dispatch: (command: InputCommand) => void;
};

type HoldState<T> =
  | { kind: "idle" }
  | { kind: "holding"; timer: ReturnType<typeof setTimeout>; target: T }
  | { kind: "fired" };

export class GameInputRouter {
  private itemHold: HoldState<string> = { kind: "idle" };
  private repairHold: HoldState<number> = { kind: "idle" };

  constructor(private readonly options: RouterOptions) {}

  public bind(target: Window): void {
    target.addEventListener("keydown", (event) => this.onKeyDown(event));
    target.addEventListener("keyup", (event) => this.onKeyUp(event));
  }

  public cancelRepairHold(): void {
    if (this.repairHold.kind === "holding") clearTimeout(this.repairHold.timer);
    this.repairHold = { kind: "idle" };
    this.options.dispatch({ type: "cancelRepairHold" });
  }

  public reset(): void {
    if (this.itemHold.kind === "holding") clearTimeout(this.itemHold.timer);
    this.itemHold = { kind: "idle" };
    this.options.dispatch({ type: "cancelUseItemHold" });
    this.cancelRepairHold();
  }

  public syncContext(): void {
    const context = this.options.getContext();
    if (context.sessionMode !== "playing") {
      if (this.itemHold.kind !== "idle" || this.repairHold.kind !== "idle")
        this.reset();
      return;
    }
    if (
      this.repairHold.kind === "holding" &&
      context.nearDamagedTower !== this.repairHold.target
    )
      this.cancelRepairHold();
  }

  private onKeyUp(event: KeyboardEvent): void {
    const key = event.key.toLowerCase();

    if (key === "e") {
      if (this.itemHold.kind === "holding") {
        clearTimeout(this.itemHold.timer);
        this.options.dispatch({ type: "cancelUseItemHold" });
      }
      this.itemHold = { kind: "idle" };
    }

    if (key === "r") {
      if (this.repairHold.kind === "holding")
        clearTimeout(this.repairHold.timer);
      if (this.repairHold.kind !== "fired")
        this.options.dispatch({ type: "cancelRepairHold" });
      this.repairHold = { kind: "idle" };
    }
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.repeat) {
      return;
    }

    const context = this.options.getContext();
    if (context.textEntryActive || context.chatOpen) {
      return;
    }

    const gameplayActive = context.sessionMode === "playing";
    if (!gameplayActive) {
      return;
    }

    const key = event.key.toLowerCase();

    if (key === "enter") {
      if (context.craftingOpen) {
        event.preventDefault();
        this.options.dispatch({ type: "queueSelectedCraft" });
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      this.options.dispatch({ type: "openChat" });
      return;
    }

    if (key === "/") {
      event.preventDefault();
      event.stopPropagation();
      this.options.dispatch({ type: "openChatSlash" });
      return;
    }

    if (key === "t") {
      event.preventDefault();
      event.stopPropagation();
      this.options.dispatch({ type: "openChat" });
      return;
    }

    if (event.code === "Backquote") {
      event.preventDefault();
      event.stopPropagation();
      this.options.dispatch({ type: "toggleSectorFeed" });
      return;
    }

    if (key === "c") {
      event.preventDefault();
      this.options.dispatch({
        type: context.craftingOpen ? "closeCraftingMenu" : "toggleCraftingMenu",
      });
      return;
    }

    if (key === "e") {
      event.preventDefault();
      if (context.craftingOpen || context.chestOpen) {
        this.options.dispatch({ type: "closeHubTower" });
        return;
      }
      if (context.nearPickup) {
        this.options.dispatch({ type: "pickupNearestItem" });
        return;
      }
      if (context.nearChest !== null) {
        this.options.dispatch({
          type: "openChest",
          chestEntityId: context.nearChest,
        });
        return;
      }
      if (context.selectedUsableTypeId !== null) {
        const typeId = context.selectedUsableTypeId;
        this.options.dispatch({ type: "startUseItemHold" });
        if (this.itemHold.kind === "holding") clearTimeout(this.itemHold.timer);
        this.itemHold = {
          kind: "holding",
          target: typeId,
          timer: setTimeout(() => {
            this.itemHold = { kind: "fired" };
            this.options.dispatch({ type: "useConsumable", typeId });
          }, INTERACT_HOLD_DURATION_MS),
        };
        return;
      }
      this.options.dispatch({ type: "pickupNearestItem" });
      return;
    }

    if (key === "r") {
      event.preventDefault();
      if (context.nearDamagedTower !== null) {
        if (this.repairHold.kind === "holding")
          clearTimeout(this.repairHold.timer);
        const towerId = context.nearDamagedTower;
        this.options.dispatch({ type: "startRepairHold" });
        this.repairHold = {
          kind: "holding",
          target: towerId,
          timer: setTimeout(() => {
            this.repairHold = { kind: "fired" };
            this.options.dispatch({ type: "repairTower", towerId });
          }, INTERACT_HOLD_DURATION_MS),
        };
        return;
      }
      this.options.dispatch({ type: "reloadSelectedWeapon" });
      return;
    }

    if (key === "h") {
      event.preventDefault();
      if (context.chestOpen || context.craftingOpen) {
        this.options.dispatch({ type: "closeHubTower" });
        return;
      }
      this.options.dispatch({
        type: context.inventoryOpen ? "closeInventory" : "toggleInventory",
      });
      return;
    }

    if (key === "q") {
      event.preventDefault();
      this.options.dispatch({
        type: "dropSelectedItem",
        dropWholeStack: event.ctrlKey,
      });
      return;
    }

    if (key === "escape") {
      if (context.chestOpen || context.craftingOpen) {
        event.preventDefault();
        this.options.dispatch({ type: "closeHubTower" });
        return;
      }

      if (context.inventoryOpen) {
        event.preventDefault();
        this.options.dispatch({ type: "closeInventory" });
      }
      return;
    }

    if (context.craftingOpen) {
      if (key === "arrowup") {
        event.preventDefault();
        this.options.dispatch({ type: "moveCraftSelection", delta: -1 });
        return;
      }

      if (key === "arrowdown") {
        event.preventDefault();
        this.options.dispatch({ type: "moveCraftSelection", delta: 1 });
        return;
      }

      return;
    }

    const digitMatch = /^Digit([0-9])$/.exec(event.code);
    if (!digitMatch) {
      return;
    }

    const rawDigit = Number(digitMatch[1]);
    const ordinal = rawDigit === 0 ? 10 : rawDigit;
    event.preventDefault();
    this.options.dispatch({ type: "selectHotbarOrdinal", ordinal });
  }
}
