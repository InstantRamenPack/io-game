import { expect, test } from "bun:test";
import { Container, Graphics, Sprite } from "pixi.js";
import { ClientEntity } from "@client/net/ClientEntity.ts";
import type { PixiRenderer } from "@client/render/PixiRenderer.ts";
import { DungeonRenderer } from "@client/render/entity/structure/DungeonRenderer.ts";
import { BrazierRenderer } from "@client/render/entity/structure/BrazierRenderer.ts";
import { StonePillarRenderer } from "@client/render/entity/structure/StonePillarRenderer.ts";
import { BossThroneRenderer } from "@client/render/entity/structure/BossThroneRenderer.ts";
import { SarcophagusRenderer } from "@client/render/entity/structure/SarcophagusRenderer.ts";
import { WeaponRackRenderer } from "@client/render/entity/structure/WeaponRackRenderer.ts";
import { CrateRenderer } from "@client/render/entity/structure/CrateRenderer.ts";
import { BarrelRenderer } from "@client/render/entity/structure/BarrelRenderer.ts";
import { BonePileRenderer } from "@client/render/entity/structure/BonePileRenderer.ts";
import { TripwireRenderer } from "@client/render/entity/structure/TripwireRenderer.ts";
import type { HitboxRect } from "@shared/geometry/hitbox.ts";
import { getEntityContent } from "@shared/content/catalog.ts";
import { makeStructureSnapshot } from "@tests/helpers/snapshotFixtures.ts";

class TestDungeonRenderer extends DungeonRenderer {
  public draw(entity: ClientEntity): Graphics {
    const g = new Graphics();
    this.drawEntityShape(g, entity, this.getFillColor(), 1);
    return g;
  }
}

test("wall caps and recessed tombs stay inside solid geometry around a corridor junction", () => {
  const hitboxes: HitboxRect[] = [
    { width: 600, height: 240, offsetX: 320, offsetY: -200 },
    { width: 200, height: 300, offsetX: 120, offsetY: 70 },
    { width: 200, height: 300, offsetX: 520, offsetY: 70 },
  ];
  const layer = new Container();
  const renderer = new TestDungeonRenderer({
    entityContainer: layer,
  } as PixiRenderer);
  const entity = new ClientEntity(
    makeStructureSnapshot(1, 0, 0, {
      typeId: "structure:dungeon",
      hitboxes,
      maxHp: 0,
    }),
    1,
    8,
  );
  const g = renderer.draw(entity);
  // Sample both walkable corridor space and solid wall interiors. A room-wide
  // image or decorations outside the owning wall would paint this open lane.
  for (let y = Math.floor(g.bounds.minY) + 5; y < g.bounds.maxY; y += 10) {
    for (let x = Math.floor(g.bounds.minX) + 5; x < g.bounds.maxX; x += 10) {
      const solid = hitboxes.some(
        (r) =>
          Math.abs(x - r.offsetX) < r.width / 2 &&
          Math.abs(y - r.offsetY) < r.height / 2,
      );
      expect(g.containsPoint({ x, y }), `paint at ${x},${y}`).toBe(solid);
    }
  }
  expect(entity.hitboxes).toEqual(hitboxes);
  g.destroy();
  renderer.destroy();
  layer.destroy();
});

test("dungeon objects use vector paths and keep their geometry anchored when the camera moves", () => {
  const variants = [
    [DungeonRenderer, "dungeon"],
    [BrazierRenderer, "brazier"],
    [StonePillarRenderer, "stone_pillar"],
    [BossThroneRenderer, "boss_throne"],
    [SarcophagusRenderer, "sarcophagus"],
    [WeaponRackRenderer, "weapon_rack"],
    [CrateRenderer, "crate"],
    [BarrelRenderer, "barrel"],
    [BonePileRenderer, "bone_pile"],
    [TripwireRenderer, "tripwire"],
  ] as const;
  for (const [Ctor, resource] of variants) {
    const typeId = `structure:${resource}` as const;
    const content = getEntityContent(typeId)!;
    const layer = new Container();
    const renderer = new Ctor({
      entityContainer: layer,
      getDungeonRoomRoleAt: () => "dungeon_treasure",
    } as unknown as PixiRenderer);
    const entity = new ClientEntity(
      makeStructureSnapshot(1, 100, 120, {
        typeId,
        hitboxes: content.hitboxProfiles!.default,
        maxHp: 0,
      }),
      1,
      8,
    );
    renderer.sync(entity);
    const geometry: Graphics[] = [];
    const visit = (container: Container) => {
      expect(container instanceof Sprite).toBe(false);
      if (container instanceof Graphics) {
        expect(
          container.context.instructions.some((i) => i.action === "texture"),
        ).toBe(false);
        geometry.push(container);
      }
      for (const child of container.children) visit(child);
    };
    visit(layer);
    expect(geometry.length).toBeGreaterThan(0);
    const instructions = geometry.map((g) => [...g.context.instructions]);
    const original = layer.children[0]!.position.clone();
    layer.position.set(-520, -350);
    renderer.sync(entity);
    expect(layer.children[0]!.position).toEqual(original);
    geometry.forEach((g, index) =>
      expect(g.context.instructions).toEqual(instructions[index]!),
    );
    renderer.destroy();
    expect(layer.children).toHaveLength(0);
    layer.destroy();
  }
});
