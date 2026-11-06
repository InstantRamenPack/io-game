import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import type { HitboxRect } from "@shared/geometry/hitbox.ts";
import {
  CRYPT,
  chamferedRect,
  drawCryptSeal,
  drawTombLid,
} from "@client/render/dungeon/DungeonArt.ts";
import type * as PIXI from "pixi.js";

type RectEdge = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  inwardX: number;
  inwardY: number;
  depth: number;
};

type ResolvedRect = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

type Interval = {
  start: number;
  end: number;
};

const EDGE_EPSILON = 0.001;

export class DungeonRenderer extends BaseEntityRenderer {
  protected drawEntityShape(
    graphics: PIXI.Graphics,
    entity: ClientEntity,
    fillColor: number,
    alpha: number,
    lineAlpha = 1,
  ): void {
    graphics.clear();
    const rects = resolveLocalRects(entity.hitboxes);

    for (const rect of rects) {
      graphics
        .rect(
          rect.minX,
          rect.minY,
          rect.maxX - rect.minX,
          rect.maxY - rect.minY,
        )
        .fill({ color: fillColor, alpha });
    }

    for (const edge of getOuterEdges(rects)) {
      drawWallCap(graphics, edge, alpha, lineAlpha);
    }
  }

  protected getFillColor(): number {
    return CRYPT.wall;
  }
}

function drawWallCap(
  g: PIXI.Graphics,
  edge: RectEdge,
  alpha: number,
  lineAlpha: number,
): void {
  const length = Math.hypot(edge.x2 - edge.x1, edge.y2 - edge.y1);
  const dx = (edge.x2 - edge.x1) / length;
  const dy = (edge.y2 - edge.y1) / length;
  const depth = Math.min(32, edge.depth);
  const blocks = Math.ceil(length / 56);
  const step = length / blocks;
  // All of the cap lies INSIDE the authoritative wall footprint. The walkway
  // edge never moves with camera position and doors never acquire fake posts.
  for (let i = 0; i < blocks; i++) {
    const x = edge.x1 + dx * (i * step + 1);
    const y = edge.y1 + dy * (i * step + 1);
    const ex = x + dx * (step - 2);
    const ey = y + dy * (step - 2);
    g.poly([
      x,
      y,
      ex,
      ey,
      ex + edge.inwardX * depth,
      ey + edge.inwardY * depth,
      x + edge.inwardX * depth,
      y + edge.inwardY * depth,
    ])
      .fill({ color: i % 3 === 0 ? 0x484f56 : CRYPT.cap, alpha })
      .stroke({ width: 1, color: CRYPT.outline, alpha: lineAlpha });
    g.moveTo(x + edge.inwardX * 3, y + edge.inwardY * 3)
      .lineTo(ex + edge.inwardX * 3, ey + edge.inwardY * 3)
      .stroke({ width: 2, color: CRYPT.edge, alpha: alpha * 0.65 });
    if (i % 4 === 2 && step > 28 && depth > 18) {
      const cx = (x + ex) / 2 + edge.inwardX * depth * 0.5;
      const cy = (y + ey) / 2 + edge.inwardY * depth * 0.5;
      drawCryptSeal(g, cx, cy, 7, CRYPT.bronze, alpha * 0.8);
    } else if (i % 4 === 0 && step > 28 && depth > 18) {
      for (let slot = -1; slot <= 1; slot++) {
        const cx = (x + ex) / 2 + dx * slot * 5;
        const cy = (y + ey) / 2 + dy * slot * 5;
        g.moveTo(cx + edge.inwardX * 7, cy + edge.inwardY * 7)
          .lineTo(cx + edge.inwardX * 16, cy + edge.inwardY * 16)
          .stroke({ width: 2, color: CRYPT.teal, alpha: alpha * 0.65 });
      }
    }
  }
  g.moveTo(edge.x1, edge.y1)
    .lineTo(edge.x2, edge.y2)
    .stroke({ width: 2, color: CRYPT.outline, alpha: lineAlpha });

  // Crypt niches are carved into solid wall tops. Restrict their complete
  // footprint to the owning solid rectangle, including at corridor junctions.
  if (edge.depth >= 180 && length >= 200) {
    const count = Math.floor(length / 220);
    for (let i = 0; i < count; i++) {
      const distance = ((i + 0.5) * length) / count;
      const cx = edge.x1 + dx * distance + edge.inwardX * 61;
      const cy = edge.y1 + dy * distance + edge.inwardY * 61;
      g.save().rotateTransform(Math.atan2(dy, dx)).translateTransform(cx, cy);
      chamferedRect(g, -50, -34, 100, 68, 8)
        .fill({ color: CRYPT.recess, alpha })
        .stroke({ width: 2, color: CRYPT.outline, alpha: lineAlpha });
      drawTombLid(g, -39, -18, 78, 36, alpha * 0.8);
      g.restore();
    }
  }
}

function resolveLocalRects(hitboxes: readonly HitboxRect[]): ResolvedRect[] {
  return hitboxes.map((hitbox) => ({
    minX: hitbox.offsetX - hitbox.width / 2,
    minY: hitbox.offsetY - hitbox.height / 2,
    maxX: hitbox.offsetX + hitbox.width / 2,
    maxY: hitbox.offsetY + hitbox.height / 2,
  }));
}

function getOuterEdges(rects: readonly ResolvedRect[]): RectEdge[] {
  const edges: RectEdge[] = [];
  for (const rect of rects) {
    addVerticalOuterEdges(edges, rect, rect.minX, "left", rects);
    addVerticalOuterEdges(edges, rect, rect.maxX, "right", rects);
    addHorizontalOuterEdges(edges, rect, rect.minY, "top", rects);
    addHorizontalOuterEdges(edges, rect, rect.maxY, "bottom", rects);
  }
  return edges;
}

function addVerticalOuterEdges(
  edges: RectEdge[],
  rect: ResolvedRect,
  x: number,
  side: "left" | "right",
  rects: readonly ResolvedRect[],
): void {
  const covered = rects
    .filter((other) => {
      if (other === rect) {
        return false;
      }
      const touches =
        side === "left"
          ? nearlyEqual(other.maxX, x)
          : nearlyEqual(other.minX, x);
      return (
        touches &&
        intervalsOverlap(rect.minY, rect.maxY, other.minY, other.maxY)
      );
    })
    .map((other) => ({
      start: Math.max(rect.minY, other.minY),
      end: Math.min(rect.maxY, other.maxY),
    }));

  for (const interval of subtractIntervals(rect.minY, rect.maxY, covered)) {
    edges.push({
      x1: x,
      y1: interval.start,
      x2: x,
      y2: interval.end,
      inwardX: side === "left" ? 1 : -1,
      inwardY: 0,
      depth: rect.maxX - rect.minX,
    });
  }
}

function addHorizontalOuterEdges(
  edges: RectEdge[],
  rect: ResolvedRect,
  y: number,
  side: "top" | "bottom",
  rects: readonly ResolvedRect[],
): void {
  const covered = rects
    .filter((other) => {
      if (other === rect) {
        return false;
      }
      const touches =
        side === "top"
          ? nearlyEqual(other.maxY, y)
          : nearlyEqual(other.minY, y);
      return (
        touches &&
        intervalsOverlap(rect.minX, rect.maxX, other.minX, other.maxX)
      );
    })
    .map((other) => ({
      start: Math.max(rect.minX, other.minX),
      end: Math.min(rect.maxX, other.maxX),
    }));

  for (const interval of subtractIntervals(rect.minX, rect.maxX, covered)) {
    edges.push({
      x1: interval.start,
      y1: y,
      x2: interval.end,
      y2: y,
      inwardX: 0,
      inwardY: side === "top" ? 1 : -1,
      depth: rect.maxY - rect.minY,
    });
  }
}

function subtractIntervals(
  start: number,
  end: number,
  covered: readonly Interval[],
): Interval[] {
  const result: Interval[] = [];
  let cursor = start;
  for (const interval of [...covered].sort((a, b) => a.start - b.start)) {
    if (interval.end <= cursor + EDGE_EPSILON) {
      continue;
    }
    if (interval.start > cursor + EDGE_EPSILON) {
      result.push({ start: cursor, end: interval.start });
    }
    cursor = Math.max(cursor, interval.end);
  }
  if (cursor < end - EDGE_EPSILON) {
    result.push({ start: cursor, end });
  }
  return result;
}

function intervalsOverlap(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): boolean {
  return Math.max(aStart, bStart) < Math.min(aEnd, bEnd) - EDGE_EPSILON;
}

function nearlyEqual(a: number, b: number): boolean {
  return Math.abs(a - b) <= EDGE_EPSILON;
}
