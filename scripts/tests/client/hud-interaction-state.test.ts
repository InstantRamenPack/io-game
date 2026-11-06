import { expect, test } from "bun:test";
import { InventoryEditCoordinator } from "@client/render/hud/InventoryEditCoordinator.ts";
import { ChestHudCoordinator } from "@client/render/hud/ChestHudCoordinator.ts";
import { CraftingHudCoordinator } from "@client/render/hud/CraftingHudCoordinator.ts";
import {
  getHeldSlot,
  getOpenChestId,
  type HudInteractionState,
} from "@client/render/hud/HudInteractionState.ts";
import { toHotbarSlotItems } from "@client/render/hud/hotbarModel.ts";
import type { PointerInput } from "@client/client/clientTypes.ts";
import type { InventorySlotRef } from "@client/render/hud/InventoryView.ts";
import type { ChestSlotRef } from "@client/render/hud/ChestView.ts";

function state(): HudInteractionState {
  return {
    craftingPanel: "closed",
    craftingTab: "weapons",
    inventoryPanel: "closed",
    storage: { kind: "closed" },
    sectorFeedOpen: false,
    selectedCraft: "item:basic_sword",
    previewedCraft: "item:basic_sword",
    hoveredInventorySlotRef: null,
    inventoryInteraction: { kind: "idle" },
    hoveredChestSlotRef: null,
    chestInteraction: { kind: "idle" },
    recycleSelection: { kind: "empty" },
    craftDrag: { kind: "idle" },
  };
}

function pointer(kind: PointerInput["kind"], x: number): PointerInput {
  return {
    kind,
    screenX: x,
    screenY: 0,
    worldX: x,
    worldY: 0,
    shiftKey: false,
  };
}

test("inventory clicks hold a selection; crossing the drag threshold moves it exactly once", () => {
  const coordinator = new InventoryEditCoordinator();
  const hud = state();
  const moves: Array<[InventorySlotRef, InventorySlotRef]> = [];
  const hotbarItems = toHotbarSlotItems([
    { kind: "buildable", typeId: "item:medkit", count: 1 },
    { kind: "empty" },
  ]);
  const send = (kind: PointerInput["kind"], x: number) =>
    coordinator.handlePointerInput({
      state: hud,
      pointer: pointer(kind, x),
      hotbarItems,
      getSlotRefAtPoint: (sx) =>
        sx < 0 ? null : { source: "hotbar", index: sx < 10 ? 0 : 1 },
      queueInventoryMove: (from, to) => moves.push([from, to]),
      markDirty() {},
    });
  coordinator.open(hud);
  send("down", 0);
  send("move", 4);
  send("up", 4);
  expect(moves).toHaveLength(0);
  expect(getHeldSlot(hud.inventoryInteraction)).toEqual({
    source: "hotbar",
    index: 0,
  });
  send("down", 0);
  send("move", 12);
  send("up", 12);
  send("up", 12);
  expect(moves).toEqual([
    [
      { source: "hotbar", index: 0 },
      { source: "hotbar", index: 1 },
    ],
  ]);
  expect(getHeldSlot(hud.inventoryInteraction)).toBeNull();
  send("down", 0);
  coordinator.close(hud);
  coordinator.open(hud);
  send("up", 12);
  expect(moves).toHaveLength(1);
});

test("closing storage clears both its identity and any pending drag", () => {
  const coordinator = new ChestHudCoordinator();
  const hud = state();
  const moves: Array<[ChestSlotRef, ChestSlotRef]> = [];
  const send = (kind: PointerInput["kind"], x: number) =>
    coordinator.handlePointerInput({
      state: hud,
      pointer: pointer(kind, x),
      getSlotRefAtPoint: (sx) => ({
        source: sx < 10 ? "chest" : "hotbar",
        index: 0,
      }),
      getSlotItem: () => ({ typeId: "item:medkit" }),
      queueChestMove: (from, to) => moves.push([from, to]),
      findFirstEmptySlot: () => 1,
      markDirty() {},
    });
  coordinator.open(hud, 5);
  send("down", 0);
  send("move", 12);
  coordinator.close(hud);
  expect(getOpenChestId(hud)).toBeNull();
  expect(getHeldSlot(hud.chestInteraction)).toBeNull();
  coordinator.open(hud, 6);
  send("up", 12);
  expect(moves).toHaveLength(0);
  send("down", 0);
  send("move", 12);
  send("up", 12);
  send("up", 12);
  expect(moves).toEqual([
    [
      { source: "chest", index: 0 },
      { source: "hotbar", index: 0 },
    ],
  ]);
  expect(getOpenChestId(hud)).toBe(6);
});

test("closing crafting cancels its pending output, recycling selection, and hover", () => {
  const coordinator = new CraftingHudCoordinator();
  const hud = state();
  coordinator.open(hud);
  hud.craftDrag = { kind: "dragging", typeId: "item:medkit" };
  hud.recycleSelection = { kind: "chest", index: 2 };
  coordinator.handlePointerMove({
    state: hud,
    pointer: pointer("move", 0),
    getCraftAtPoint: () => "item:medkit",
    getPreviewedCraftAtPoint: () => null,
  });
  expect(coordinator.getHoveredCraftItemTypeId()).toBe("item:medkit");
  coordinator.close(hud);
  expect(hud.craftingPanel).toBe("closed");
  expect(hud.craftDrag as HudInteractionState["craftDrag"]).toEqual({
    kind: "idle",
  });
  expect(
    hud.recycleSelection as HudInteractionState["recycleSelection"],
  ).toEqual({ kind: "empty" });
  expect(coordinator.getHoveredCraftItemTypeId()).toBeNull();
  expect(coordinator.isHoveredCraftPreview()).toBe(false);
});
