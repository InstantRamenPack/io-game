import type { ResourceId } from "@shared/ids/ResourceId.ts";
import type { ChestSlotRef } from "@client/render/hud/ChestView.ts";
import type { InventorySlotRef } from "@client/render/hud/InventoryView.ts";

export type CraftingTabId =
  | "weapons"
  | "armor"
  | "ammo"
  | "healing"
  | "buildings";

export type SlotInteraction<T> =
  | { kind: "idle" }
  | { kind: "held"; ref: T }
  | { kind: "pressed"; ref: T; screenX: number; screenY: number }
  | { kind: "dragging"; ref: T };

export function getHeldSlot<T>(interaction: SlotInteraction<T>): T | null {
  return interaction.kind === "idle" ? null : interaction.ref;
}

export type HudInteractionState = {
  craftingPanel: "closed" | "open";
  craftingTab: CraftingTabId;
  inventoryPanel: "closed" | "open";
  storage: { kind: "closed" } | { kind: "open"; entityId: number };
  sectorFeedOpen: boolean;
  selectedCraft: ResourceId;
  previewedCraft: ResourceId;
  hoveredInventorySlotRef: InventorySlotRef | null;
  inventoryInteraction: SlotInteraction<InventorySlotRef>;
  hoveredChestSlotRef: ChestSlotRef | null;
  chestInteraction: SlotInteraction<ChestSlotRef>;
  recycleSelection:
    | { kind: "empty" }
    | { kind: "hotbar" | "chest"; index: number };
  craftDrag: { kind: "idle" } | { kind: "dragging"; typeId: ResourceId };
};

export function getOpenChestId(state: HudInteractionState): number | null {
  return state.storage.kind === "open" ? state.storage.entityId : null;
}
