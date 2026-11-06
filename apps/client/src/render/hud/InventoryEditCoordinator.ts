import { getHeldSlot } from "@client/render/hud/HudInteractionState.ts";
import type { PointerInput } from "@client/client/clientTypes.ts";
import type { HotbarSlotItem } from "@client/render/hud/HotbarView.ts";
import { sanitizeHotbarEditState } from "@client/render/hud/hotbarEditModel.ts";
import type { HudInteractionState } from "@client/render/hud/HudInteractionState.ts";
import type { InventorySlotRef } from "@client/render/hud/InventoryView.ts";

export class InventoryEditCoordinator {
  private static readonly DRAG_THRESHOLD_PX = 8;

  public open(state: HudInteractionState): void {
    state.inventoryPanel = "open";
    this.clearDragState(state);
  }

  public close(state: HudInteractionState): void {
    state.inventoryPanel = "closed";
    this.clearDragState(state);
  }

  public reset(state: HudInteractionState): void {
    this.close(state);
  }

  public sanitizeState(
    state: HudInteractionState,
    hotbarItems: HotbarSlotItem[],
  ): void {
    const { hoveredSlotRef, heldSlotRef } = sanitizeHotbarEditState({
      inventoryOpen: state.inventoryPanel === "open",
      hoveredSlotRef: state.hoveredInventorySlotRef,
      heldSlotRef: getHeldSlot(state.inventoryInteraction),
      hotbarItems,
    });

    state.hoveredInventorySlotRef = hoveredSlotRef;
    if (!(state.inventoryPanel === "open") || heldSlotRef === null)
      state.inventoryInteraction = { kind: "idle" };
  }

  public handlePointerInput(options: {
    state: HudInteractionState;
    pointer: PointerInput;
    hotbarItems: HotbarSlotItem[];
    getSlotRefAtPoint: (
      screenX: number,
      screenY: number,
    ) => InventorySlotRef | null;
    queueInventoryMove: (from: InventorySlotRef, to: InventorySlotRef) => void;
    markDirty: () => void;
  }): boolean {
    const {
      state,
      pointer,
      hotbarItems,
      getSlotRefAtPoint,
      queueInventoryMove,
      markDirty,
    } = options;
    const hoveredSlotRef = getSlotRefAtPoint(pointer.screenX, pointer.screenY);
    const sameHoveredRef =
      hoveredSlotRef?.source === state.hoveredInventorySlotRef?.source &&
      hoveredSlotRef?.index === state.hoveredInventorySlotRef?.index;
    if (!sameHoveredRef) {
      state.hoveredInventorySlotRef = hoveredSlotRef;
      markDirty();
    }

    if (pointer.kind === "move") {
      const interaction = state.inventoryInteraction;
      if (interaction.kind === "pressed") {
        const dx = pointer.screenX - interaction.screenX;
        const dy = pointer.screenY - interaction.screenY;
        if (Math.hypot(dx, dy) >= InventoryEditCoordinator.DRAG_THRESHOLD_PX) {
          state.inventoryInteraction = {
            kind: "dragging",
            ref: interaction.ref,
          };
        }
      }
      return true;
    }

    if (pointer.kind === "up") {
      const interaction = state.inventoryInteraction;
      if (
        interaction.kind === "dragging" &&
        hoveredSlotRef !== null &&
        (hoveredSlotRef.source !== interaction.ref.source ||
          hoveredSlotRef.index !== interaction.ref.index)
      ) {
        queueInventoryMove(interaction.ref, hoveredSlotRef);
        this.clearDragState(state);
        markDirty();
      } else if (interaction.kind !== "idle") {
        state.inventoryInteraction = { kind: "held", ref: interaction.ref };
      }
      return true;
    }

    if (hoveredSlotRef === null) {
      this.clearDragState(state);
      markDirty();
      return true;
    }

    const item = hotbarItems[hoveredSlotRef.index];
    const held = getHeldSlot(state.inventoryInteraction);
    if (held !== null) {
      if (
        held.source === hoveredSlotRef.source &&
        held.index === hoveredSlotRef.index
      ) {
        state.inventoryInteraction = {
          kind: "pressed",
          ref: hoveredSlotRef,
          screenX: pointer.screenX,
          screenY: pointer.screenY,
        };
        return true;
      }

      queueInventoryMove(held, hoveredSlotRef);
      this.clearDragState(state);
      markDirty();
      return true;
    }

    if (!item?.typeId) {
      return true;
    }

    state.inventoryInteraction = {
      kind: "pressed",
      ref: hoveredSlotRef,
      screenX: pointer.screenX,
      screenY: pointer.screenY,
    };
    markDirty();
    return true;
  }

  private clearDragState(state: HudInteractionState): void {
    state.inventoryInteraction = { kind: "idle" };
  }
}
