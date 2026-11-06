import seedrandom from "seedrandom";
import { proceduralVillageConfig } from "@shared/world/proceduralConfig.ts";
import type {
  ProceduralPoint,
  ProceduralRect,
  ProceduralSector,
  ProceduralSpawnSpec,
  ProceduralVillagePlan,
} from "@shared/world/layoutTypes.ts";
import type { HitboxRect } from "@shared/geometry/hitbox.ts";
import { rectsOverlap } from "@server/world/generation/layoutGeometry.ts";

const CONFIG = proceduralVillageConfig.villageGeneration.fortification;
type Gate = Extract<
  ProceduralVillagePlan["fortification"],
  { kind: "walled" }
>["entrance"];

export function villageGateAxes(gate: Gate): {
  nx: number;
  ny: number;
  tx: number;
  ty: number;
} {
  const nx = gate.side === "east" ? 1 : gate.side === "west" ? -1 : 0;
  const ny = gate.side === "south" ? 1 : gate.side === "north" ? -1 : 0;
  return { nx, ny, tx: -ny, ty: nx };
}

export function villageGuardTypes(village: ProceduralVillagePlan) {
  return village.kind === "extraction_fortified"
    ? CONFIG.extractionGuardTypes
    : CONFIG.redGuardTypes;
}

export function villageGateApproach(
  village: ProceduralVillagePlan,
): ProceduralRect {
  if (village.fortification.kind !== "walled")
    throw new Error("Open village has no gate approach.");
  const gate = village.fortification.entrance;
  const { nx, ny, tx, ty } = villageGateAxes(gate);
  const halfSpan =
    Math.max(
      gate.width / 2,
      ((villageGuardTypes(village).length - 1) * CONFIG.guardSpacing) / 2,
    ) + 32;
  const depth =
    CONFIG.guardOffset + (CONFIG.guardRows - 1) * CONFIG.guardSpacing + 32;
  const points = [-halfSpan, halfSpan].flatMap((tangent) =>
    [-CONFIG.interiorInset, depth].map((normal) => ({
      x: gate.x + nx * normal + tx * tangent,
      y: gate.y + ny * normal + ty * tangent,
    })),
  );
  return {
    minX: Math.min(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxX: Math.max(...points.map((p) => p.x)),
    maxY: Math.max(...points.map((p) => p.y)),
  };
}

export function assignVillageFortifications(
  seed: number,
  villages: ProceduralVillagePlan[],
  sectors: readonly ProceduralSector[],
  worldCenter: ProceduralPoint,
): void {
  if (
    ![
      CONFIG.wallThickness,
      CONFIG.entranceWidth,
      CONFIG.interiorInset,
      CONFIG.guardOffset,
      CONFIG.guardSpacing,
      CONFIG.guardRows,
    ].every((value) => Number.isInteger(value) && value > 0) ||
    !Number.isInteger(CONFIG.redVillageCount) ||
    CONFIG.redVillageCount < 0 ||
    CONFIG.entranceWidth < 64 ||
    CONFIG.interiorInset < CONFIG.wallThickness + 48 ||
    CONFIG.redGuardTypes.length === 0 ||
    CONFIG.extractionGuardTypes.length === 0
  ) {
    throw new Error("Invalid village fortification dimensions.");
  }
  const rng = seedrandom(`${seed}:village-fortifications`);
  if (
    CONFIG.redVillageCount > villages.filter((v) => v.danger === "high").length
  ) {
    throw new Error(
      "Not enough red villages for the configured fortifications.",
    );
  }
  const red = villages
    .filter((v) => v.danger === "high")
    .map((v) => ({ village: v, rank: rng() }))
    .sort((a, b) => a.rank - b.rank)
    .slice(0, CONFIG.redVillageCount)
    .map((entry) => entry.village);
  const selected = new Set(red);
  for (const village of villages) {
    if (village.kind !== "extraction_fortified" && !selected.has(village))
      continue;
    const sector = sectors.find((s) => s.id === village.sectorId)!;
    const candidates = (["north", "south", "east", "west"] as const)
      .map((side) => {
        const gate: Gate = {
          side,
          width: CONFIG.entranceWidth,
          x:
            side === "east"
              ? village.maxX
              : side === "west"
                ? village.minX
                : (village.minX + village.maxX) / 2,
          y:
            side === "south"
              ? village.maxY
              : side === "north"
                ? village.minY
                : (village.minY + village.maxY) / 2,
        };
        const candidate = {
          ...village,
          fortification: { kind: "walled" as const, entrance: gate },
        };
        const approach = villageGateApproach(candidate);
        const { nx, ny } = villageGateAxes(gate);
        return {
          gate,
          approach,
          score:
            nx * (worldCenter.x - village.center.x) +
            ny * (worldCenter.y - village.center.y),
        };
      })
      .filter(
        ({ approach }) =>
          approach.minX >= sector.minX + 16 &&
          approach.maxX <= sector.maxX - 16 &&
          approach.minY >= sector.minY + 16 &&
          approach.maxY <= sector.maxY - 16 &&
          !villages.some(
            (other) => other !== village && rectsOverlap(approach, other),
          ),
      )
      .sort((a, b) => b.score - a.score);
    const selectedGate = candidates[0];
    if (!selectedGate)
      throw new Error(`No clear fortification entrance for ${village.id}.`);
    village.fortification = { kind: "walled", entrance: selectedGate.gate };
  }
}

export function createVillageWall(
  village: ProceduralVillagePlan,
): ProceduralSpawnSpec {
  if (village.fortification.kind !== "walled")
    throw new Error("Cannot wall an open village.");
  const { entrance } = village.fortification;
  const t = CONFIG.wallThickness;
  const cx = (village.minX + village.maxX) / 2,
    cy = (village.minY + village.maxY) / 2;
  const rects: HitboxRect[] = [];
  const addRect = (minX: number, minY: number, maxX: number, maxY: number) => {
    if (maxX <= minX || maxY <= minY)
      throw new Error("Village gate exceeds wall extent.");
    rects.push({
      width: maxX - minX,
      height: maxY - minY,
      offsetX: (minX + maxX) / 2 - cx,
      offsetY: (minY + maxY) / 2 - cy,
    });
  };
  for (const side of ["north", "south", "east", "west"] as const) {
    const horizontal = side === "north" || side === "south";
    const minX = side === "east" ? village.maxX - t : village.minX;
    const maxX = side === "west" ? village.minX + t : village.maxX;
    const minY = horizontal
      ? side === "north"
        ? village.minY
        : village.maxY - t
      : village.minY + t;
    const maxY = horizontal
      ? side === "north"
        ? village.minY + t
        : village.maxY
      : village.maxY - t;
    if (side !== entrance.side) addRect(minX, minY, maxX, maxY);
    else if (horizontal) {
      addRect(minX, minY, entrance.x - entrance.width / 2, maxY);
      addRect(entrance.x + entrance.width / 2, minY, maxX, maxY);
    } else {
      addRect(minX, minY, maxX, entrance.y - entrance.width / 2);
      addRect(minX, entrance.y + entrance.width / 2, maxX, maxY);
    }
  }
  return {
    typeId: "structure:village_wall",
    x: cx,
    y: cy,
    label: `village_perimeter:${village.id}`,
    hitboxRects: rects,
  };
}

export function villageGuardSlots(
  village: ProceduralVillagePlan,
): ProceduralPoint[] {
  if (village.fortification.kind !== "walled") return [];
  const gate = village.fortification.entrance;
  const { nx, ny, tx, ty } = villageGateAxes(gate);
  const count = villageGuardTypes(village).length;
  const slots: ProceduralPoint[] = [];
  for (let row = 0; row < CONFIG.guardRows; row++) {
    for (let col = 0; col < count; col++) {
      const tangent = (col - (count - 1) / 2) * CONFIG.guardSpacing;
      const normal = CONFIG.guardOffset + row * CONFIG.guardSpacing;
      slots.push({
        x: gate.x + nx * normal + tx * tangent,
        y: gate.y + ny * normal + ty * tangent,
      });
    }
  }
  return slots;
}
