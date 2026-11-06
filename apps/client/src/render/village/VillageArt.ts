import type { Graphics } from "pixi.js";
import { getHitboxBounds, type HitboxRect } from "@shared/geometry/hitbox.ts";

export const VILLAGE = {
  outline: 0x3e3529,
  timber: 0x715039,
  timberLight: 0x9a704a,
  floor: 0xd8a574,
  floorLine: 0xb78559,
  wood: 0xae7947,
  woodLight: 0xc69762,
  blue: 0x5d8293,
  linen: 0xe9dfc8,
  olive: 0x717953,
  iron: 0x69716a,
  sand: 0xdac096,
  grass: 0xaac17f,
} as const;

export function drawVillagePlanks(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number = VILLAGE.floor,
  alpha = 1,
): void {
  g.rect(x, y, w, h).fill({ color, alpha });
  for (let row = 1, py = y + 24; py < y + h; row++, py += 24) {
    g.moveTo(x, py)
      .lineTo(x + w, py)
      .stroke({ width: 1, color: VILLAGE.floorLine, alpha: alpha * 0.65 });
    for (let px = x + 48 + (row % 3) * 51; px < x + w - 5; px += 152) {
      g.moveTo(px, py - 23)
        .lineTo(px, py)
        .stroke({ width: 1, color: VILLAGE.floorLine, alpha: alpha * 0.45 });
    }
  }
}

export type HouseDoorway = {
  side: "south" | "north" | "east" | "west";
  x: number;
  y: number;
  width: number;
};

// Houses arrive with their cardinal rotation already baked into the hitboxes.
// Derive the real opening instead of rotating a second time or assuming south.
export function resolveHouseDoorway(
  hitboxes: readonly HitboxRect[],
): HouseDoorway | undefined {
  if (hitboxes.length === 0) return undefined;
  const bounds = getHitboxBounds(hitboxes);
  for (const side of ["south", "north", "east", "west"] as const) {
    const horizontal = side === "south" || side === "north";
    const edge =
      side === "south"
        ? bounds.maxY
        : side === "north"
          ? bounds.minY
          : side === "east"
            ? bounds.maxX
            : bounds.minX;
    const intervals = hitboxes
      .filter((r) => {
        const position = horizontal ? r.offsetY : r.offsetX;
        const half = (horizontal ? r.height : r.width) / 2;
        return (
          Math.abs(
            position +
              (side === "south" || side === "east" ? half : -half) -
              edge,
          ) < 0.1
        );
      })
      .map((r) => {
        const center = horizontal ? r.offsetX : r.offsetY;
        const half = (horizontal ? r.width : r.height) / 2;
        return { start: center - half, end: center + half };
      })
      .sort((a, b) => a.start - b.start);
    let cursor = horizontal ? bounds.minX : bounds.minY;
    for (const interval of intervals) {
      if (interval.start - cursor >= 32) {
        const center = (cursor + interval.start) / 2;
        return {
          side,
          x: horizontal ? center : edge,
          y: horizontal ? edge : center,
          width: interval.start - cursor,
        };
      }
      cursor = Math.max(cursor, interval.end);
    }
  }
  return undefined;
}
