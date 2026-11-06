import type { Graphics } from "pixi.js";

// Shared flat materials: the same weight of outlines and broad color planes as
// village furniture, with bronze trim and cool stone reserved for the crypt.
export const CRYPT = {
  outline: 0x20252b,
  wall: 0x30363d,
  cap: 0x50565d,
  edge: 0x697078,
  recess: 0x252b31,
  bronze: 0x987954,
  bronzeDark: 0x5c5143,
  teal: 0x68a6a0,
  cloth: 0x683f47,
  bone: 0xc8c3ad,
  ember: 0xf0a154,
} as const;

export function chamferedRect(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  cut = 6,
): Graphics {
  const c = Math.min(cut, width / 3, height / 3);
  return g.poly([
    x + c,
    y,
    x + width - c,
    y,
    x + width,
    y + c,
    x + width,
    y + height - c,
    x + width - c,
    y + height,
    x + c,
    y + height,
    x,
    y + height - c,
    x,
    y + c,
  ]);
}

export function drawCryptSeal(
  g: Graphics,
  x: number,
  y: number,
  radius: number,
  color: number = CRYPT.bronze,
  alpha = 1,
): void {
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    g.poly([
      x + dx * radius * 0.18,
      y + dy * radius * 0.18,
      x + dx * radius * 0.56 - dy * radius * 0.22,
      y + dy * radius * 0.56 + dx * radius * 0.22,
      x + dx * radius,
      y + dy * radius,
      x + dx * radius * 0.56 + dy * radius * 0.22,
      y + dy * radius * 0.56 - dx * radius * 0.22,
    ]).stroke({ width: 1.6, color, alpha });
  }
  g.circle(x, y, 2).fill({ color, alpha });
}

export function drawCryptGrate(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  alpha = 1,
): void {
  g.roundRect(x, y, width, height, 3)
    .fill({ color: CRYPT.recess, alpha })
    .stroke({ width: 2, color: CRYPT.edge, alpha: alpha * 0.65 });
  for (let px = x + 5; px < x + width - 2; px += 6) {
    g.moveTo(px, y + 3).lineTo(px, y + height - 3);
  }
  g.stroke({ width: 2, color: CRYPT.cap, alpha });
}

export function drawTombLid(
  g: Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  alpha = 1,
): void {
  chamferedRect(g, x, y, width, height, 9)
    .fill({ color: CRYPT.recess, alpha })
    .stroke({ width: 2, color: CRYPT.outline, alpha });
  chamferedRect(g, x + 4, y + 4, width - 8, height - 8, 6)
    .fill({ color: CRYPT.cap, alpha })
    .stroke({ width: 1.5, color: CRYPT.edge, alpha });
  chamferedRect(g, x + 8, y + 8, width - 16, height - 16, 4).stroke({
    width: 1,
    color: CRYPT.bronze,
    alpha: alpha * 0.7,
  });
  drawCryptSeal(
    g,
    x + width / 2,
    y + height / 2,
    Math.min(width, height) * 0.23,
    CRYPT.bronze,
    alpha,
  );
  for (const sign of [-1, 1]) {
    g.moveTo(x + width / 2 + sign * width * 0.31, y + height * 0.35)
      .lineTo(x + width / 2 + sign * width * 0.26, y + height * 0.5)
      .lineTo(x + width / 2 + sign * width * 0.31, y + height * 0.65)
      .stroke({ width: 2, color: CRYPT.bronzeDark, alpha });
  }
}
