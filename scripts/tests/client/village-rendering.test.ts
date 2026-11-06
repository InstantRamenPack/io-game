import { expect, spyOn, test } from "bun:test";
import type { Graphics } from "pixi.js";
import { Container, Sprite } from "pixi.js";
import { ClientEntity } from "@client/net/ClientEntity.ts";
import type { PixiRenderer } from "@client/render/PixiRenderer.ts";
import { HouseRenderer } from "@client/render/entity/structure/HouseRenderer.ts";
import { FurnitureRenderer } from "@client/render/entity/structure/FurnitureRenderer.ts";
import { MarketStallRenderer } from "@client/render/entity/structure/MarketStallRenderer.ts";
import { CampShelterRenderer } from "@client/render/entity/structure/CampShelterRenderer.ts";
import { GuardTowerRenderer } from "@client/render/entity/structure/GuardTowerRenderer.ts";
import { VehicleWreckRenderer } from "@client/render/entity/structure/VehicleWreckRenderer.ts";
import { FenceRenderer } from "@client/render/entity/structure/FenceRenderer.ts";
import { TreeRenderer } from "@client/render/entity/structure/TreeRenderer.ts";
import { VillageWallRenderer } from "@client/render/entity/structure/VillageWallRenderer.ts";
import { resolveHouseDoorway } from "@client/render/village/VillageArt.ts";
import { getEntityContent } from "@shared/content/catalog.ts";
import { getTreeCanopyRadiusFromHitboxWidth } from "@shared/content/structure/treeVisual.ts";
import { getHitboxBounds, type HitboxRect } from "@shared/geometry/hitbox.ts";
import type { ResourceId } from "@shared/ids/ResourceId.ts";
import { makeStructureSnapshot } from "@tests/helpers/snapshotFixtures.ts";

function rotateRects(
  rects: readonly HitboxRect[],
  turns: number,
): HitboxRect[] {
  const a = (turns * Math.PI) / 2;
  const c = Math.round(Math.cos(a)),
    s = Math.round(Math.sin(a));
  return rects.map((r) => ({
    width: turns % 2 === 0 ? r.width : r.height,
    height: turns % 2 === 0 ? r.height : r.width,
    offsetX: r.offsetX * c - r.offsetY * s,
    offsetY: r.offsetX * s + r.offsetY * c,
  }));
}

test("every house size keeps its real doorway and continuous floor at all four cardinal rotations", () => {
  for (const typeId of [
    "structure:house_s",
    "structure:house_m",
    "structure:house_l",
    "structure:house_xl",
    "structure:barracks",
    "structure:command_post",
  ] as const) {
    const original = getEntityContent(typeId)!.hitboxProfiles!.default!;
    for (let turns = 0; turns < 4; turns++) {
      const hitboxes = rotateRects(original, turns);
      const door = resolveHouseDoorway(hitboxes)!;
      expect(door.side).toBe(
        (["south", "west", "north", "east"] as const)[turns]!,
      );
      const layer = new Container();
      const renderer = new HouseRenderer({
        entityContainer: layer,
      } as PixiRenderer);
      const entity = new ClientEntity(
        makeStructureSnapshot(1, 100, 120, {
          typeId,
          hitboxes,
          rotation: (turns * Math.PI) / 2,
          maxHp: 0,
        }),
        1,
        8,
      );
      renderer.sync(entity);
      const floor = layer.children.find(
        (c) => c.label === "house-floor",
      ) as Graphics;
      const walls = layer.children.find((c) => c !== floor)!
        .children[0] as Graphics;
      const inwardX = door.side === "west" ? 1 : door.side === "east" ? -1 : 0;
      const inwardY =
        door.side === "north" ? 1 : door.side === "south" ? -1 : 0;
      for (const offset of [-18, -4, 4, 12, 20]) {
        const point = {
          x: door.x + inwardX * offset,
          y: door.y + inwardY * offset,
        };
        expect(floor.containsPoint(point)).toBe(true);
        expect(walls.containsPoint(point)).toBe(false);
      }
      const clear = spyOn(floor, "clear");
      for (let frame = 0; frame < 20; frame++) {
        layer.position.set(frame * -7, frame * -3);
        renderer.sync(entity);
      }
      expect(clear).not.toHaveBeenCalled();
      expect(floor.position.x).toBe(entity.x);
      expect(floor.position.y).toBe(entity.y);
      entity.visualVersion++;
      renderer.sync(entity);
      expect(clear).toHaveBeenCalledTimes(1);
      renderer.setVisibilityAlpha(0.35);
      expect(floor.alpha).toBeCloseTo(0.35);
      clear.mockRestore();
      renderer.destroy();
      expect(layer.children).toHaveLength(0);
      layer.destroy();
    }
  }
});

test("village props stay inside their footprints and use native vector graphics", () => {
  const cases = [
    [FurnitureRenderer, "wooden_bed"],
    [FurnitureRenderer, "wooden_table"],
    [FurnitureRenderer, "wooden_chair"],
    [MarketStallRenderer, "market_stall"],
    [CampShelterRenderer, "camp_shelter"],
    [GuardTowerRenderer, "guard_tower"],
    [VehicleWreckRenderer, "vehicle_wreck"],
    [FenceRenderer, "fence_h"],
    [FenceRenderer, "fence_v"],
    [TreeRenderer, "tree"],
    [VillageWallRenderer, "village_wall"],
  ] as const;
  for (const [Ctor, resource] of cases) {
    const typeId = `structure:${resource}` as ResourceId;
    const hitboxes = getEntityContent(typeId)!.hitboxProfiles!.default!;
    const layer = new Container();
    const renderer = new Ctor({ entityContainer: layer } as PixiRenderer);
    const entity = new ClientEntity(
      makeStructureSnapshot(1, 100, 100, { typeId, hitboxes, maxHp: 0 }),
      1,
      8,
    );
    renderer.sync(entity);
    const g = layer.children[0]!.children[0] as Graphics;
    expect(g.context.instructions.length).toBeGreaterThan(0);
    expect(g.context.instructions.some((i) => i.action === "texture")).toBe(
      false,
    );
    const walk = (node: Container) => {
      expect(node instanceof Sprite).toBe(false);
      node.children.forEach(walk);
    };
    walk(layer);
    const b = getHitboxBounds(hitboxes);
    const expected =
      resource === "tree"
        ? (() => {
            const r = getTreeCanopyRadiusFromHitboxWidth(b.width);
            return {
              minX: b.centerX - r,
              maxX: b.centerX + r,
              minY: b.centerY - r,
              maxY: b.centerY + r,
            };
          })()
        : b;
    expect(g.bounds.minX).toBeGreaterThanOrEqual(expected.minX - 2);
    expect(g.bounds.maxX).toBeLessThanOrEqual(expected.maxX + 2);
    expect(g.bounds.minY).toBeGreaterThanOrEqual(expected.minY - 2);
    expect(g.bounds.maxY).toBeLessThanOrEqual(expected.maxY + 2);
    expect(entity.hitboxes).toEqual(hitboxes);
    renderer.destroy();
    expect(layer.children).toHaveLength(0);
    layer.destroy();
  }
});
