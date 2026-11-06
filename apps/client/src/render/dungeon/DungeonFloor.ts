import type { Graphics } from "pixi.js";
import type { MapFeatureSnapshot, MapSnapshot } from "@shared/net/snapshots.ts";
import {
  CRYPT,
  chamferedRect,
  drawCryptGrate,
  drawCryptSeal,
} from "@client/render/dungeon/DungeonArt.ts";

const SLATE = [0x555a5f, 0x51565b, 0x585c60, 0x53575b, 0x4d5358];
const TILE_WIDTH = 96;
const TILE_HEIGHT = 64;

function stoneHash(x: number, y: number, seed: number): number {
  return (Math.imul(x + seed, 374761393) ^ Math.imul(y, 668265263)) >>> 0;
}

// Built only when the map changes. Every mark uses world coordinates and the
// existing world camera; no screen-space texture or separate parallax layer.
export function drawDungeonFloor(g: Graphics, map: MapSnapshot): void {
  const b = map.dungeonBounds;
  g.rect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY).fill(CRYPT.recess);
  for (let row = 0, y = b.minY; y < b.maxY; row++, y += TILE_HEIGHT) {
    const offset = ((row % 2) * TILE_WIDTH) / 2;
    for (
      let col = -1, x = b.minX - offset;
      x < b.maxX;
      col++, x += TILE_WIDTH
    ) {
      const minX = Math.max(x, b.minX);
      const width = Math.min(x + TILE_WIDTH, b.maxX) - minX;
      const height = Math.min(TILE_HEIGHT, b.maxY - y);
      if (width < 5 || height < 5) continue;
      const hash = stoneHash(col, row, map.seed);
      chamferedRect(g, minX + 1, y + 1, width - 2, height - 2, 3).fill(
        SLATE[hash % SLATE.length]!,
      );
      g.moveTo(minX + 5, y + 3)
        .lineTo(minX + width - 5, y + 3)
        .stroke({ width: 1, color: 0x778089, alpha: 0.19 });
      if (hash % 11 === 0 && width > 36) {
        const cx = minX + width * 0.6;
        g.moveTo(cx - 8, y + 2)
          .lineTo(cx - 3, y + 14)
          .lineTo(cx - 9, y + 23)
          .lineTo(cx + 3, y + 32)
          .stroke({ width: 1, color: CRYPT.recess, alpha: 0.5 });
      }
    }
  }
  for (const room of map.features) {
    if (room.role.startsWith("dungeon_")) drawRoomInlays(g, room);
  }
}

function drawRoomInlays(g: Graphics, room: MapFeatureSnapshot): void {
  const { minX, minY, maxX, maxY, centerX: cx, centerY: cy } = room;
  const w = maxX - minX;
  const h = maxY - minY;
  const radius = Math.min(w, h) * (room.role === "dungeon_boss" ? 0.28 : 0.18);
  const inset = 18;
  const corner = Math.min(70, w * 0.18, h * 0.18);

  // Broken corner inlays leave the centers of all four sides visually open.
  // These are flush floor marks, never additional collision or fake doorways.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const x = sx < 0 ? minX + inset : maxX - inset;
      const y = sy < 0 ? minY + inset : maxY - inset;
      g.moveTo(x - sx * corner, y)
        .lineTo(x, y)
        .lineTo(x, y - sy * corner)
        .stroke({ width: 3, color: CRYPT.bronzeDark, alpha: 0.8 });
      g.moveTo(x - sx * corner, y - sy * 6)
        .lineTo(x - sx * 6, y - sy * 6)
        .lineTo(x - sx * 6, y - sy * corner)
        .stroke({ width: 1, color: CRYPT.bronze, alpha: 0.6 });
      drawCryptSeal(g, x - sx * 25, y - sy * 25, 8, CRYPT.bronze, 0.6);
      drawCryptGrate(
        g,
        x - sx * (corner + 26) - 15,
        y - sy * 18 - 6,
        30,
        12,
        0.65,
      );
      // Small flat chips and discarded chain links add detail at the margins;
      // their size and subdued contrast keep them distinct from solid cover.
      for (let i = 0; i < 3; i++) {
        const rx = x - sx * (13 + i * 9);
        const ry = y - sy * (corner + 10 + (i % 2) * 7);
        g.poly([rx - 3, ry, rx, ry - 3, rx + 5, ry - 1, rx + 2, ry + 4])
          .fill({ color: CRYPT.edge, alpha: 0.35 })
          .stroke({ width: 1, color: CRYPT.recess, alpha: 0.5 });
        g.ellipse(x - sx * (corner + 5 + i * 7), y - sy * 36, 4, 2.5).stroke({
          width: 1,
          color: CRYPT.bronzeDark,
          alpha: 0.7,
        });
      }
      if (
        [
          "dungeon_boss",
          "dungeon_mini_boss",
          "dungeon_treasure",
          "dungeon_entrance",
        ].includes(room.role)
      ) {
        const lx = x - sx * 21,
          ly = y - sy * (corner + 26);
        g.circle(lx, ly, 34).fill({ color: CRYPT.ember, alpha: 0.035 });
        g.circle(lx, ly, 22).fill({ color: CRYPT.ember, alpha: 0.04 });
        // Small votive candles are floor dressing, not additional cover.
        for (const [dx, dy] of [
          [-5, 3],
          [3, -5],
          [6, 6],
        ]) {
          g.circle(lx + dx!, ly + dy!, 3.5)
            .fill(CRYPT.bronzeDark)
            .stroke({ width: 1, color: CRYPT.outline, alpha: 0.7 });
          g.circle(lx + dx!, ly + dy!, 1.6).fill(0xf5c884);
        }
      }
    }
  }

  const role = room.role;
  if (role === "dungeon_boss" || role === "dungeon_mini_boss") {
    chamferedRect(
      g,
      cx - radius,
      cy - radius,
      radius * 2,
      radius * 2,
      radius * 0.55,
    ).stroke({ width: 4, color: CRYPT.recess, alpha: 0.7 });
    chamferedRect(
      g,
      cx - radius + 7,
      cy - radius + 7,
      radius * 2 - 14,
      radius * 2 - 14,
      radius * 0.5,
    ).stroke({ width: 1.5, color: CRYPT.bronze, alpha: 0.65 });
    for (const sign of [-1, 1]) {
      g.rect(
        cx + sign * w * 0.32 - 14,
        minY + 65,
        28,
        Math.max(1, h - 130),
      ).fill({ color: CRYPT.cloth, alpha: 0.55 });
      for (const y of [minY + 76, maxY - 76]) {
        g.moveTo(cx + sign * w * 0.32 - 10, y)
          .lineTo(cx + sign * w * 0.32 + 10, y)
          .stroke({ width: 2, color: CRYPT.bronze, alpha: 0.5 });
      }
    }
    for (const [dx, dy] of [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ]) {
      const ex = cx + dx! * (w / 2 - 58);
      const ey = cy + dy! * (h / 2 - 58);
      g.moveTo(cx + dx! * (radius + 16), cy + dy! * (radius + 16))
        .lineTo(ex, ey)
        .stroke({ width: 2, color: CRYPT.bronzeDark, alpha: 0.6 });
      drawCryptSeal(g, ex, ey, 11, CRYPT.bronze, 0.7);
    }
  } else if (role === "dungeon_treasure") {
    chamferedRect(
      g,
      cx - w * 0.28,
      cy - h * 0.16,
      w * 0.56,
      h * 0.32,
      18,
    ).stroke({ width: 2, color: 0x9a85b1, alpha: 0.5 });
    g.moveTo(cx - w * 0.24, cy + h * 0.2)
      .lineTo(cx + w * 0.24, cy + h * 0.2)
      .stroke({ width: 2, color: CRYPT.bronze, alpha: 0.45 });
  } else if (role === "dungeon_armory") {
    // Flat inset supply-bay markings below the actual workbench entities.
    for (const sign of [-1, 1]) {
      g.rect(
        cx + sign * w * 0.34 - 20,
        minY + 58,
        40,
        Math.max(1, h - 116),
      ).fill({ color: CRYPT.cloth, alpha: 0.35 });
    }
  } else if (role === "dungeon_trap") {
    for (let i = -1; i <= 1; i++) {
      for (const x of [minX + 18, maxX - 42]) {
        drawCryptGrate(g, x, cy + i * h * 0.22 - 14, 24, 28, 0.8);
      }
    }
  } else if (role === "dungeon_enemy_swarm") {
    // Recessed ossuary tiles: low-contrast bone engravings, not false blockers.
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const x = cx + sx * (w / 2 - 60);
        const y = cy + sy * (h / 2 - 70);
        chamferedRect(g, x - 18, y - 25, 36, 50, 6)
          .fill({ color: CRYPT.recess, alpha: 0.35 })
          .stroke({ width: 1, color: CRYPT.bronzeDark, alpha: 0.6 });
        for (let j = -1; j <= 1; j++) {
          g.moveTo(x - 9, y + j * 9 - 3)
            .lineTo(x + 9, y + j * 9 + 3)
            .stroke({ width: 2, color: CRYPT.bone, alpha: 0.24 });
        }
      }
    }
  } else if (role === "dungeon_entrance") {
    for (const sign of [-1, 1]) {
      const y = cy + sign * h * 0.28;
      g.moveTo(cx - w * 0.22, y)
        .lineTo(cx + w * 0.22, y)
        .stroke({ width: 3, color: CRYPT.bronze, alpha: 0.55 });
      drawCryptSeal(g, cx, y, 10, CRYPT.bronze, 0.8);
    }
  } else if (role === "dungeon_maze") {
    for (const sign of [-1, 1]) {
      drawCryptSeal(g, cx + sign * w * 0.3, cy, 9, CRYPT.teal, 0.5);
    }
  }

  if (role !== "dungeon_treasure" && role !== "dungeon_trap") {
    drawCryptSeal(g, cx, cy, Math.min(42, radius * 0.65), CRYPT.bronze, 0.55);
  }
}
