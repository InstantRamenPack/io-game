import {
  findCraftingStationAtWorldPoint,
  hasNearbyCraftingStation,
  isPlayerNearCraftingStation,
} from "@client/render/hud/craftingStationInteraction.ts";
import type { CraftingModalEntry } from "@client/render/hud/CraftingModal.ts";
import type {
  CraftingTabId,
  HudInteractionState,
} from "@client/render/hud/HudInteractionState.ts";
import type { GameSelectors } from "@client/app/gameSelectors.ts";
import type { PointerInput } from "@client/client/clientTypes.ts";
import type { ResourceId } from "@shared/ids/ResourceId.ts";

export class CraftingHudCoordinator {
  private hover:
    | { kind: "none" }
    | { kind: "recipe"; typeId: ResourceId; surface: "tile" | "preview" } = {
    kind: "none",
  };

  public getHoveredCraftItemTypeId(): ResourceId | null {
    return this.hover.kind === "recipe" ? this.hover.typeId : null;
  }

  public isHoveredCraftPreview(): boolean {
    return this.hover.kind === "recipe" && this.hover.surface === "preview";
  }

  public open(state: HudInteractionState): void {
    state.craftingPanel = "open";
    state.previewedCraft = state.selectedCraft;
    this.hover = { kind: "none" };
  }

  public close(state: HudInteractionState): void {
    state.craftingPanel = "closed";
    state.previewedCraft = state.selectedCraft;
    state.recycleSelection = { kind: "empty" };
    state.craftDrag = { kind: "idle" };
    this.hover = { kind: "none" };
  }

  public reset(state: HudInteractionState): void {
    this.close(state);
  }

  public moveSelection(
    state: HudInteractionState,
    delta: number,
    craftableTypeIds: readonly ResourceId[],
  ): boolean {
    if (!(state.craftingPanel === "open") || delta === 0) {
      return false;
    }

    const currentIndex = Math.max(
      0,
      craftableTypeIds.indexOf(state.selectedCraft),
    );
    const nextIndex = clamp(
      currentIndex + delta,
      0,
      craftableTypeIds.length - 1,
    );
    const nextCraft = craftableTypeIds[nextIndex];
    if (!nextCraft) {
      return false;
    }

    this.hover = { kind: "none" };
    state.selectedCraft = nextCraft;
    state.previewedCraft = nextCraft;
    return true;
  }

  public syncProximity(
    state: HudInteractionState,
    selectors: GameSelectors,
  ): {
    changed: boolean;
    hasNearbyCraftingStation: boolean;
  } {
    const hasNearbyStation = this.hasNearbyCraftingStation(selectors);
    if (state.craftingPanel === "open" && !hasNearbyStation) {
      this.close(state);
      return { changed: true, hasNearbyCraftingStation: hasNearbyStation };
    }
    return { changed: false, hasNearbyCraftingStation: hasNearbyStation };
  }

  public handlePointerMove(options: {
    state: HudInteractionState;
    pointer: PointerInput;
    getCraftAtPoint: (screenX: number, screenY: number) => ResourceId | null;
    getPreviewedCraftAtPoint: (
      screenX: number,
      screenY: number,
      previewedCraft: ResourceId,
    ) => ResourceId | null;
  }): boolean {
    const { state, pointer, getCraftAtPoint, getPreviewedCraftAtPoint } =
      options;
    if (!(state.craftingPanel === "open")) {
      return false;
    }

    const hoveredCraftTile = getCraftAtPoint(pointer.screenX, pointer.screenY);
    const hoveredPreviewCraft =
      hoveredCraftTile === null
        ? getPreviewedCraftAtPoint(
            pointer.screenX,
            pointer.screenY,
            state.previewedCraft,
          )
        : null;
    const nextHoveredCraft = hoveredCraftTile ?? hoveredPreviewCraft;
    const nextHoveredCraftPreview =
      hoveredCraftTile === null && hoveredPreviewCraft !== null;
    if (
      nextHoveredCraft === this.getHoveredCraftItemTypeId() &&
      nextHoveredCraftPreview === this.isHoveredCraftPreview()
    ) {
      return true;
    }

    this.hover =
      nextHoveredCraft === null
        ? { kind: "none" }
        : {
            kind: "recipe",
            typeId: nextHoveredCraft,
            surface: nextHoveredCraftPreview ? "preview" : "tile",
          };
    state.previewedCraft = nextHoveredCraft ?? state.selectedCraft;
    return true;
  }

  public handleCraftModalPointerDown(options: {
    state: HudInteractionState;
    screenX: number;
    screenY: number;
    shiftKey: boolean;
    canSubmitCraft: (itemTypeId: ResourceId) => boolean;
    queueCraftItem: (itemTypeId: ResourceId) => void;
    isRecycleButtonAtPoint: (screenX: number, screenY: number) => boolean;
    isRecycleDropAtPoint: (screenX: number, screenY: number) => boolean;
    canRecycleHotbarIndex: (index: number) => boolean;
    queueRecycleHotbarIndex: (index: number) => void;
    queueRecycleChestIndex: (index: number) => void;
    getSelectedHotbarIndex: () => number;
    getCraftAtPoint: (screenX: number, screenY: number) => ResourceId | null;
    getTabAtPoint: (screenX: number, screenY: number) => CraftingTabId | null;
  }): boolean {
    const {
      state,
      screenX,
      screenY,
      shiftKey,
      canSubmitCraft,
      queueCraftItem,
      isRecycleButtonAtPoint,
      isRecycleDropAtPoint,
      canRecycleHotbarIndex,
      queueRecycleHotbarIndex,
      queueRecycleChestIndex,
      getSelectedHotbarIndex,
      getCraftAtPoint,
      getTabAtPoint,
    } = options;

    if (isRecycleButtonAtPoint(screenX, screenY)) {
      const selection = state.recycleSelection;
      if (
        selection.kind === "hotbar" &&
        canRecycleHotbarIndex(selection.index)
      ) {
        queueRecycleHotbarIndex(selection.index);
        state.recycleSelection = { kind: "empty" };
      } else if (selection.kind === "chest") {
        queueRecycleChestIndex(selection.index);
        state.recycleSelection = { kind: "empty" };
      }
      return true;
    }

    if (isRecycleDropAtPoint(screenX, screenY)) {
      if (state.recycleSelection.kind !== "empty") {
        state.recycleSelection = { kind: "empty" };
        return true;
      }
      const selectedIndex = getSelectedHotbarIndex();
      if (canRecycleHotbarIndex(selectedIndex))
        state.recycleSelection = { kind: "hotbar", index: selectedIndex };
      return true;
    }

    const clickedTab = getTabAtPoint(screenX, screenY);
    if (clickedTab) {
      state.craftingTab = clickedTab;
      this.hover = { kind: "none" };
      return true;
    }

    const clickedCraft = getCraftAtPoint(screenX, screenY);
    if (!clickedCraft) {
      return false;
    }

    this.hover = { kind: "recipe", typeId: clickedCraft, surface: "tile" };
    state.selectedCraft = clickedCraft;
    state.previewedCraft = clickedCraft;
    if (canSubmitCraft(clickedCraft)) {
      if (shiftKey) {
        queueCraftItem(clickedCraft);
      } else {
        state.craftDrag = { kind: "dragging", typeId: clickedCraft };
      }
    }
    return true;
  }

  public handleGameplayPointerDown(options: {
    state: HudInteractionState;
    pointer: PointerInput;
    selectors: GameSelectors;
    openCraftingMenu: () => void;
    queueBuildPlacement: (x: number, y: number) => void;
  }): boolean {
    const { state, pointer, selectors, openCraftingMenu, queueBuildPlacement } =
      options;
    if (state.craftingPanel === "open") {
      return true;
    }

    const clickedStation = findCraftingStationAtWorldPoint(
      selectors.getCraftingStations(),
      pointer.worldX,
      pointer.worldY,
    );
    if (
      clickedStation &&
      isPlayerNearCraftingStation(selectors.getPlayerEntity(), clickedStation)
    ) {
      openCraftingMenu();
      return true;
    }

    const inventory = selectors.getInventory();
    const selectedSlot =
      inventory?.hotbarSlots[inventory.selectedHotbarIndex ?? 0] ?? null;
    if (selectedSlot?.kind === "buildable") {
      queueBuildPlacement(pointer.worldX, pointer.worldY);
      return true;
    }

    return false;
  }

  public buildCraftEntries(options: {
    craftableTypeIds: readonly ResourceId[];
    formatTypeLabel: (typeId: string) => string;
    formatCosts: (costs: Array<{ typeId: string; amount: number }>) => string;
    hasRecipeResources: (itemTypeId: ResourceId) => boolean;
    getRecipeForItem: (itemTypeId: ResourceId) => {
      hint?: string;
      outputAmount: number;
      costs: Array<{ typeId: string; amount: number }>;
    };
  }): CraftingModalEntry[] {
    const {
      craftableTypeIds,
      formatTypeLabel,
      formatCosts,
      hasRecipeResources,
      getRecipeForItem,
    } = options;
    return craftableTypeIds.map((itemTypeId) => {
      const recipe = getRecipeForItem(itemTypeId);
      return {
        typeId: itemTypeId,
        label: formatTypeLabel(itemTypeId),
        description: recipe.hint ?? "Assemble this item at the tower hub.",
        costsLabel: formatCosts(recipe.costs),
        outputAmount: recipe.outputAmount,
        available: hasRecipeResources(itemTypeId),
      } satisfies CraftingModalEntry;
    });
  }

  public hasNearbyCraftingStation(selectors: GameSelectors): boolean {
    return this.hasNearbyCraftingStationInternal(selectors);
  }

  private hasNearbyCraftingStationInternal(selectors: GameSelectors): boolean {
    return hasNearbyCraftingStation(
      selectors.getPlayerEntity(),
      selectors.getCraftingStations(),
    );
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
