import type { Graphics } from "pixi.js";
import type { MapFeatureSnapshot, MapSnapshot } from "@shared/net/snapshots.ts";
import { VILLAGE } from "@client/render/village/VillageArt.ts";

// Paint the authored village lots, rather than drawing a fixed settlement
// illustration over procedurally placed houses. The BSP gaps become paths.
export function drawVillageGround(g: Graphics, map: MapSnapshot): void {
  for (const village of map.features) {
    if (village.role !== "village") continue;
    drawSettlement(g, village, map.features, map.seed);
  }
}

function drawSettlement(
  g: Graphics,
  village: MapFeatureSnapshot,
  features: readonly MapFeatureSnapshot[],
  seed: number,
): void {
  const { minX: x, minY: y, maxX, maxY } = village;
  const w = maxX - x,
    h = maxY - y;
  const fortified = village.label === "Fortified Extraction Village";
  const military = fortified || village.label === "Military Village";
  const scavenger = village.label === "Scavenger Village";
  const earth = scavenger ? 0xc3b08b : military ? 0xc8b88d : VILLAGE.sand;
  g.roundRect(x, y, w, h, 60).fill({ color: VILLAGE.grass, alpha: 0.95 });
  g.roundRect(x + 22, y + 22, w - 44, h - 44, 48).fill({
    color: earth,
    alpha: scavenger ? 0.36 : 0.2,
  });

  if (!military && !scavenger) {
    // Walkable planted ground, not decorative fences or other fake blockers.
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const gx = sx < 0 ? x + 105 : maxX - 189;
        const gy = sy < 0 ? y + 105 : maxY - 157;
        g.roundRect(gx, gy, 84, 52, 6).fill({ color: 0x99754f, alpha: 0.8 });
        for (let row = 0; row < 3; row++) {
          g.moveTo(gx + 7, gy + 10 + row * 16)
            .lineTo(gx + 77, gy + 10 + row * 16)
            .stroke({ width: 1, color: 0x74583c, alpha: 0.6 });
          for (let col = 0; col < 4; col++) {
            const px = gx + 14 + col * 18,
              py = gy + 9 + row * 16;
            g.ellipse(px - 2, py, 3.5, 2.5).fill(0x678d47);
            g.ellipse(px + 2, py + 2, 3, 2.5).fill(0x88a85a);
          }
        }
      }
    }
  }

  const lots = features.filter(
    (f) =>
      f.role.startsWith("village_") &&
      f.role !== "village_entrance" &&
      f.id.startsWith(village.id + "_"),
  );
  const entrance = features.find(
    (f) => f.id === `${village.id}_entrance` && f.role === "village_entrance",
  );
  if (entrance) {
    // The approach feature spans both sides of the real opening. No decorative
    // gates or rails are drawn across this walkable entry corridor.
    const horizontal = entrance.minX < x || entrance.maxX > maxX;
    if (horizontal) {
      g.moveTo(entrance.minX, entrance.centerY).lineTo(
        entrance.maxX,
        entrance.centerY,
      );
    } else {
      g.moveTo(entrance.centerX, entrance.minY).lineTo(
        entrance.centerX,
        entrance.maxY,
      );
    }
    g.stroke({ width: 60, color: earth, alpha: 0.85, cap: "round" });
  }
  // Loop and lot-edge paths stay in the wide authored BSP gaps. Short house
  // porches are drawn from their real doorway geometry by HouseRenderer.
  const inset = 60;
  g.roundRect(x + inset, y + inset, w - inset * 2, h - inset * 2, 32).stroke({
    width: 46,
    color: earth,
    alpha: 0.88,
  });
  for (const lot of lots) {
    const left = Math.max(x + inset, lot.minX - 36);
    const right = Math.min(maxX - inset, lot.maxX + 36);
    const top = Math.max(y + inset, lot.minY - 36);
    const bottom = Math.min(maxY - inset, lot.maxY + 36);
    if (right <= left || bottom <= top) continue;
    g.moveTo(left, bottom)
      .lineTo(left, top)
      .lineTo(right, top)
      .lineTo(right, bottom)
      .stroke({
        width: 42,
        color: earth,
        alpha: 0.85,
        cap: "round",
        join: "round",
      });
    if (
      lot.role === "village_market" ||
      lot.role === "village_camp" ||
      lot.role === "village_command_post"
    ) {
      g.roundRect(
        lot.minX + 18,
        lot.minY + 18,
        Math.max(1, lot.maxX - lot.minX - 36),
        Math.max(1, lot.maxY - lot.minY - 36),
        24,
      ).fill({ color: earth, alpha: 0.45 });
    }
    if (military && lot.role !== "village_helipad") {
      for (const sign of [-1, 1]) {
        const px = lot.centerX + sign * 18;
        g.moveTo(px, top - 7)
          .lineTo(px, top + 7)
          .stroke({ width: 2, color: VILLAGE.olive, alpha: 0.55 });
      }
    }
  }

  // Low-contrast grass, pebbles and wheel wear are flat ground marks, not
  // fake trees, furniture or loot that players would expect to collide with.
  const cols = Math.floor(w / 78),
    rows = Math.floor(h / 78);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const hash =
        (Math.imul(col + seed, 374761393) ^
          Math.imul(row + Math.round(x), 668265263)) >>>
        0;
      const px = x + 36 + col * 78 + (hash % 22);
      const py = y + 36 + row * 78 + ((hash >>> 4) % 22);
      if (hash % 4 === 0) {
        for (const dx of [-4, 0, 4]) {
          g.moveTo(px, py).lineTo(px + dx, py - 5 - (dx === 0 ? 3 : 0));
        }
        g.stroke({ width: 1.5, color: 0x6e8c51, alpha: 0.6 });
      } else if (hash % 7 === 0) {
        g.ellipse(px, py, 3, 2).fill({ color: 0x989b83, alpha: 0.5 });
        g.ellipse(px + 6, py + 3, 1.8, 1.4).fill({
          color: 0x989b83,
          alpha: 0.45,
        });
      }
    }
  }

  if (fortified) {
    const pad = lots.find((f) => f.role === "village_helipad");
    if (pad) {
      const pw = pad.maxX - pad.minX,
        ph = pad.maxY - pad.minY;
      g.roundRect(pad.minX + 20, pad.minY + 20, pw - 40, ph - 40, 14).fill({
        color: earth,
        alpha: 0.7,
      });
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const px = pad.centerX + sx * (pw / 2 - 35);
          const py = pad.centerY + sy * (ph / 2 - 35);
          g.moveTo(px - sx * 45, py)
            .lineTo(px, py)
            .lineTo(px, py - sy * 45)
            .stroke({ width: 3, color: VILLAGE.olive, alpha: 0.6 });
        }
      }
    }
  }
}
