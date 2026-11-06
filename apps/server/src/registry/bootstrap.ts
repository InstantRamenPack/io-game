import { buildGameTypeEntries } from "@server/registry/buildRegistries.ts";
import {
  gameTypeRegistry,
  hasGameTypeEntry,
} from "@server/registry/registries.ts";
import { getItemLikeTypeEntry } from "@server/registry/itemLikeRegistry.ts";

let registryState: "uninitialized" | "ready" = "uninitialized";

/**
 * Registers all currently implemented concrete entity and item types.
 */
export function bootstrapTypeRegistries(): void {
  if (registryState === "ready") {
    return;
  }

  gameTypeRegistry.registerAll(buildGameTypeEntries());

  validateRegistryContent();

  gameTypeRegistry.freeze();
  registryState = "ready";
}

function validateRegistryContent(): void {
  for (const [, entry] of gameTypeRegistry.entries()) {
    if (
      entry.category !== "item" &&
      entry.category !== "mag" &&
      entry.category !== "blueprint"
    ) {
      continue;
    }

    if (
      entry.content.buildsEntityTypeId &&
      !hasGameTypeEntry(entry.content.buildsEntityTypeId, "entity")
    ) {
      throw new Error(
        `Item ${entry.typeId} references unknown building type ${entry.content.buildsEntityTypeId}.`,
      );
    }

    for (const cost of entry.content.recipe?.costs ?? []) {
      if (!getItemLikeTypeEntry(cost.typeId)) {
        throw new Error(
          `Item ${entry.typeId} recipe references unknown item ${cost.typeId}.`,
        );
      }
    }
  }
}
