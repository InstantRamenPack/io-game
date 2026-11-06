import {
  getHeldSlot,
  getOpenChestId,
} from "@client/render/hud/HudInteractionState.ts";
import type { PointerInput } from "@client/client/clientTypes.ts";
import type { HudInteractionState } from "@client/render/hud/HudInteractionState.ts";
import type { ChestSlotRef } from "@client/render/hud/ChestView.ts";
import type { GameSelectors } from "@client/app/gameSelectors.ts";
import {
  findChestAtWorldPoint,
  isPlayerNearChest,
} from "@client/render/hud/chestInteraction.ts";
import type { InventorySlotSnapshot } from "@shared/net/snapshots.ts";
import { CHEST_SLOT_COUNT } from "@shared/gameplay/constants.ts";
import { getItemContent } from "@shared/content/catalog.ts";

export class ChestHudCoordinator {
  private static readonly DRAG_THRESHOLD_PX = 8;

  public open(state: HudInteractionState, chestEntityId: number): void {
    state.storage = { kind: "open", entityId: chestEntityId };
    this.clearDragState(state);
  }

  public close(state: HudInteractionState): void {
    state.storage = { kind: "closed" };
    this.clearDragState(state);
  }

  public reset(state: HudInteractionState): void {
    this.close(state);
  }

  public syncProximity(
    state: HudInteractionState,
    selectors: GameSelectors,
  ): { changed: boolean } {
    if (!(state.storage.kind === "open") || getOpenChestId(state) === null) {
      return { changed: false };
    }
    const chests = selectors.getChests();
    const openChest = chests.find((c) => c.id === getOpenChestId(state));
    if (
      !openChest ||
      !isPlayerNearChest(selectors.getPlayerEntity(), openChest)
    ) {
      this.close(state);
      return { changed: true };
    }
    return { changed: false };
  }

  public handlePointerInput(options: {
    state: HudInteractionState;
    pointer: PointerInput;
    getSlotRefAtPoint: (
      screenX: number,
      screenY: number,
    ) => ChestSlotRef | null;
    getSlotItem: (ref: ChestSlotRef) => { typeId: string | null } | null;
    queueChestMove: (from: ChestSlotRef, to: ChestSlotRef) => void;
    findFirstEmptySlot: (source: "chest" | "hotbar") => number | null;
    markDirty: () => void;
    tryRecycleDrop?: (
      screenX: number,
      screenY: number,
      ref: ChestSlotRef,
    ) => boolean;
  }): boolean {
    const {
      state,
      pointer,
      getSlotRefAtPoint,
      getSlotItem,
      queueChestMove,
      findFirstEmptySlot,
      markDirty,
    } = options;

    const hoveredRef = getSlotRefAtPoint(pointer.screenX, pointer.screenY);
    const prevHovered = state.hoveredChestSlotRef;
    if (
      hoveredRef?.source !== prevHovered?.source ||
      hoveredRef?.index !== prevHovered?.index
    ) {
      state.hoveredChestSlotRef = hoveredRef;
      markDirty();
    }

    if (pointer.kind === "move") {
      const interaction = state.chestInteraction;
      if (interaction.kind === "pressed") {
        const dx = pointer.screenX - interaction.screenX;
        const dy = pointer.screenY - interaction.screenY;
        if (Math.hypot(dx, dy) >= ChestHudCoordinator.DRAG_THRESHOLD_PX) {
          state.chestInteraction = { kind: "dragging", ref: interaction.ref };
        }
      }
      return true;
    }

    if (pointer.kind === "up") {
      const interaction = state.chestInteraction;
      if (
        interaction.kind === "dragging" &&
        hoveredRef !== null &&
        (interaction.ref.source !== hoveredRef.source ||
          interaction.ref.index !== hoveredRef.index)
      ) {
        queueChestMove(interaction.ref, hoveredRef);
      } else if (hoveredRef === null) {
        const dropRef = getHeldSlot(interaction);
        if (dropRef)
          options.tryRecycleDrop?.(pointer.screenX, pointer.screenY, dropRef);
      }
      this.clearDragState(state);
      markDirty();
      return true;
    }

    if (hoveredRef === null) {
      this.clearDragState(state);
      markDirty();
      return true;
    }

    const item = getSlotItem(hoveredRef);
    if (pointer.shiftKey && item?.typeId) {
      const targetSource = hoveredRef.source === "chest" ? "hotbar" : "chest";
      const targetIndex = findFirstEmptySlot(targetSource);
      if (targetIndex !== null) {
        queueChestMove(hoveredRef, {
          source: targetSource,
          index: targetIndex,
        });
        this.clearDragState(state);
        markDirty();
      }
      return true;
    }
    const held = getHeldSlot(state.chestInteraction);
    if (held !== null) {
      if (
        held.source === hoveredRef.source &&
        held.index === hoveredRef.index
      ) {
        state.chestInteraction = {
          kind: "pressed",
          ref: hoveredRef,
          screenX: pointer.screenX,
          screenY: pointer.screenY,
        };
        return true;
      }
      queueChestMove(held, hoveredRef);
      this.clearDragState(state);
      markDirty();
      return true;
    }

    if (!item?.typeId) {
      return true;
    }

    state.chestInteraction = {
      kind: "pressed",
      ref: hoveredRef,
      screenX: pointer.screenX,
      screenY: pointer.screenY,
    };
    markDirty();
    return true;
  }

  public handleGameplayPointerDown(options: {
    state: HudInteractionState;
    pointer: PointerInput;
    selectors: GameSelectors;
    openChest: (chestEntityId: number) => void;
    queueBuildPlacement: (x: number, y: number) => void;
  }): boolean {
    const { state, pointer, selectors, openChest, queueBuildPlacement } =
      options;
    if (state.storage.kind === "open") {
      return true;
    }

    const clickedChest = findChestAtWorldPoint(
      selectors.getChests(),
      pointer.worldX,
      pointer.worldY,
    );
    if (
      clickedChest &&
      isPlayerNearChest(selectors.getPlayerEntity(), clickedChest)
    ) {
      openChest(clickedChest.id);
      return true;
    }

    const inventory = selectors.getInventory();
    const selectedSlot =
      inventory?.hotbarSlots[inventory.selectedHotbarIndex ?? 0] ?? null;
    if (
      selectedSlot?.kind === "buildable" &&
      !!getItemContent(selectedSlot.typeId)?.buildsEntityTypeId
    ) {
      queueBuildPlacement(pointer.worldX, pointer.worldY);
      return true;
    }

    return false;
  }

  public getOpenChestSlots(
    state: HudInteractionState,
    selectors: GameSelectors,
  ): readonly InventorySlotSnapshot[] | null {
    if (!(state.storage.kind === "open") || getOpenChestId(state) === null) {
      return null;
    }
    const chests = selectors.getChests();
    const chest = chests.find((c) => c.id === getOpenChestId(state));
    return chest?.chestSlots ?? buildEmptyChestSlots();
  }

  private clearDragState(state: HudInteractionState): void {
    state.chestInteraction = { kind: "idle" };
  }
}

function buildEmptyChestSlots(): readonly InventorySlotSnapshot[] {
  return Array.from({ length: CHEST_SLOT_COUNT }, () => ({
    kind: "empty" as const,
  }));
}
