import { beforeAll, expect, test } from "bun:test";
import { generateProceduralWorldLayout } from "@server/world/generation/generateProceduralWorldLayout.ts";
import { getEntityContent } from "@shared/content/catalog.ts";
import { doResolvedRectSetsOverlap } from "@shared/geometry/collision.ts";
import { resolveHitboxRects } from "@shared/geometry/hitbox.ts";
import { proceduralVillageConfig } from "@shared/world/proceduralConfig.ts";
import type {
  ProceduralRect,
  ProceduralSpawnSpec,
  ProceduralVillagePlan,
} from "@shared/world/layoutTypes.ts";
import {
  bootstrapTestRegistries,
  makeRuntime,
} from "@tests/helpers/worldFixtures.ts";

const CONFIG = proceduralVillageConfig.villageGeneration.fortification;
beforeAll(bootstrapTestRegistries);

function hitboxes(spec: ProceduralSpawnSpec) {
  const content = getEntityContent(spec.typeId)!;
  const rects =
    spec.hitboxRects ??
    content.hitboxProfiles![content.activeHitboxProfile ?? "default"]!;
  return resolveHitboxRects(spec.x, spec.y, rects);
}

function contains(rect: ProceduralRect, x: number, y: number): boolean {
  return x >= rect.minX && x <= rect.maxX && y >= rect.minY && y <= rect.maxY;
}

test("extraction and exactly one red village have a continuous perimeter with one entrance", () => {
  const directions = new Set<string>();
  const redKinds = new Set<string>();
  for (let seed = 0; seed < 64; seed++) {
    const layout = generateProceduralWorldLayout(seed);
    const closed = layout.villages.filter(
      (v) => v.fortification.kind === "walled",
    );
    expect(closed).toHaveLength(1 + CONFIG.redVillageCount);
    expect(
      closed.filter((v) => v.kind === "extraction_fortified"),
    ).toHaveLength(1);
    expect(closed.filter((v) => v.danger === "high")).toHaveLength(
      CONFIG.redVillageCount,
    );
    for (const village of closed) {
      if (village.fortification.kind !== "walled")
        throw new Error("Expected walled village.");
      const gate = village.fortification.entrance;
      directions.add(gate.side);
      if (village.danger === "high") redKinds.add(village.kind);
      const sector = layout.sectors.find((s) => s.id === village.sectorId)!;
      const walls = sector.structures.filter(
        (s) => s.label === `village_perimeter:${village.id}`,
      );
      expect(walls).toHaveLength(1);
      const blockers = hitboxes(walls[0]!);
      const samples: Array<{ x: number; y: number; side: string }> = [];
      const half = CONFIG.wallThickness / 2;
      for (let x = village.minX + 4; x < village.maxX; x += 8)
        samples.push({ x, y: village.minY + half, side: "north" });
      for (let y = village.minY + 4; y < village.maxY; y += 8)
        samples.push({ x: village.maxX - half, y, side: "east" });
      for (let x = village.maxX - 4; x > village.minX; x -= 8)
        samples.push({ x, y: village.maxY - half, side: "south" });
      for (let y = village.maxY - 4; y > village.minY; y -= 8)
        samples.push({ x: village.minX + half, y, side: "west" });
      const open = samples.map(
        (p) => !blockers.some((b) => contains(b, p.x, p.y)),
      );
      const openings = open.filter(
        (value, i) => value && !open[(i + open.length - 1) % open.length],
      ).length;
      expect(openings, `seed ${seed}, ${village.id}`).toBe(1);
      expect(open.filter(Boolean).length * 8).toBe(gate.width);
      expect(
        samples.filter((_p, i) => open[i]).every((p) => p.side === gate.side),
      ).toBe(true);

      const guards = sector.enemies.filter(
        (e) => e.label === `village_guard:${village.id}`,
      );
      expect(guards).toHaveLength(
        village.kind === "extraction_fortified"
          ? CONFIG.extractionGuardTypes.length
          : CONFIG.redGuardTypes.length,
      );
      const statics = layout.sectors
        .flatMap((s) => [...s.structures, ...s.buildings])
        .filter((s) => getEntityContent(s.typeId)?.collisionMode === "static")
        .flatMap(hitboxes);
      for (const guard of guards) {
        expect(getEntityContent(guard.typeId)!.rarityTier).not.toBe(
          "legendary",
        );
        for (const rect of hitboxes(guard)) {
          expect(
            rect.maxX <= village.minX ||
              rect.minX >= village.maxX ||
              rect.maxY <= village.minY ||
              rect.minY >= village.maxY,
          ).toBe(true);
        }
        expect(doResolvedRectSetsOverlap(hitboxes(guard), statics)).toBe(false);
      }
    }
  }
  expect(directions.size).toBe(4);
  expect(redKinds.size).toBeGreaterThan(1);
});

function hasPlayerRoute(
  layout: ReturnType<typeof generateProceduralWorldLayout>,
  village: ProceduralVillagePlan,
): boolean {
  if (village.fortification.kind !== "walled")
    throw new Error("Expected walled village.");
  const gate = village.fortification.entrance;
  const nx = gate.side === "east" ? 1 : gate.side === "west" ? -1 : 0;
  const ny = gate.side === "south" ? 1 : gate.side === "north" ? -1 : 0;
  const step = 16,
    pad = 160;
  const minX = village.minX - pad,
    minY = village.minY - pad;
  const cols = Math.ceil((village.maxX - minX + pad) / step);
  const rows = Math.ceil((village.maxY - minY + pad) / step);
  const occupied = new Uint8Array(cols * rows),
    seen = new Uint8Array(cols * rows);
  const blockers = layout.sectors
    .flatMap((s) => [...s.structures, ...s.buildings])
    .filter((s) => getEntityContent(s.typeId)?.collisionMode === "static")
    .flatMap(hitboxes)
    .filter(
      (b) =>
        b.maxX >= minX &&
        b.minX <= village.maxX + pad &&
        b.maxY >= minY &&
        b.minY <= village.maxY + pad,
    );
  // Inflate every blocker by a full player's half-width. This checks an actual
  // walkable passage, not a point-sized crack through the perimeter.
  for (const b of blockers) {
    for (
      let row = Math.max(0, Math.floor((b.minY - 16 - minY) / step));
      row < rows && minY + row * step + 8 <= b.maxY + 16;
      row++
    ) {
      for (
        let col = Math.max(0, Math.floor((b.minX - 16 - minX) / step));
        col < cols && minX + col * step + 8 <= b.maxX + 16;
        col++
      ) {
        const x = minX + col * step + 8,
          y = minY + row * step + 8;
        if (x >= b.minX - 16 && y >= b.minY - 16)
          occupied[row * cols + col] = 1;
      }
    }
  }
  const indexAt = (x: number, y: number) =>
    Math.floor((y - minY) / step) * cols + Math.floor((x - minX) / step);
  const start = indexAt(gate.x + nx * 80, gate.y + ny * 80);
  if (occupied[start]) return false;
  const queue = [start];
  seen[start] = 1;
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const index = queue[cursor]!,
      col = index % cols,
      row = Math.floor(index / cols);
    for (const [dc, dr] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const c = col + dc,
        r = row + dr;
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const next = r * cols + c;
      if (!occupied[next] && !seen[next]) {
        seen[next] = 1;
        queue.push(next);
      }
    }
  }
  if (!seen[indexAt(gate.x - nx * 80, gate.y - ny * 80)]) return false;
  if (village.kind === "extraction_fortified")
    return seen[indexAt(layout.extraction.x, layout.extraction.y)] === 1;
  const sector = layout.sectors.find((s) => s.id === village.sectorId)!;
  const crates = sector.structures.filter(
    (s) => s.typeId === "structure:crate" && contains(village, s.x, s.y),
  );
  return crates.some((crate) =>
    [
      [48, 0],
      [-48, 0],
      [0, 48],
      [0, -48],
    ].some(([dx, dy]) => seen[indexAt(crate.x + dx!, crate.y + dy!)] === 1),
  );
}

test("extraction retains horizontal and vertical interior barriers after overlap pruning", () => {
  for (let seed = 0; seed < 64; seed++) {
    const layout = generateProceduralWorldLayout(seed);
    const sector = layout.sectors.find(
      (s) => s.id === layout.extractionSectorId,
    )!;
    for (const typeId of ["structure:fence_h", "structure:fence_v"]) {
      expect(
        sector.structures.filter((s) => s.typeId === typeId && !s.label),
        `seed ${seed}: ${typeId}`,
      ).toHaveLength(2);
    }
  }
});

test("a full-size player can enter each fortified village and reach extraction or its loot", () => {
  for (const seed of [0, 1, 2, 7, 19, 42, 1337, 1338, 7331]) {
    const layout = generateProceduralWorldLayout(seed);
    for (const village of layout.villages.filter(
      (v) => v.fortification.kind === "walled",
    )) {
      expect(
        hasPlayerRoute(layout, village),
        `seed ${seed}: ${village.id}`,
      ).toBe(true);
    }
  }
});

test("runtime loads each perimeter into the shared static geometry index with its gate intact", () => {
  const { runtime } = makeRuntime({ worldSeed: 1337 });
  runtime.world.ensureSpatialIndex();
  for (const village of runtime.world.proceduralLayout!.villages) {
    if (village.fortification.kind !== "walled") continue;
    const wall = runtime.world.entities
      .all()
      .find(
        (e) =>
          e.typeId === "structure:village_wall" &&
          e.x === (village.minX + village.maxX) / 2 &&
          e.y === (village.minY + village.maxY) / 2,
      )!;
    expect(wall).toBeDefined();
    expect(wall.collisionMode).toBe("static");
    expect(wall.hitboxes).toHaveLength(5);
    const gate = village.fortification.entrance;
    expect(
      wall.getWorldHitboxes().some((b) => contains(b, gate.x, gate.y)),
    ).toBe(false);
    const query = runtime.world.staticGeometry.queryBox(
      village.minX,
      village.minY,
      village.maxX,
      village.maxY,
    );
    expect(query.some((b) => b.entityId === wall.id)).toBe(true);
  }
});
