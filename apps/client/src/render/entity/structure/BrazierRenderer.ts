import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { CRYPT } from "@client/render/dungeon/DungeonArt.ts";
import type { Graphics } from "pixi.js";

export class BrazierRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return CRYPT.wall;
  }

  protected drawEntityShape(
    g: Graphics,
    entity: ClientEntity,
    fill: number,
    alpha: number,
    lineAlpha = 1,
  ): void {
    g.clear();
    const r = entity.hitboxes[0];
    if (!r) return;
    const { offsetX: x, offsetY: y } = r;
    const radius = Math.min(r.width, r.height) / 2;
    // Broad, faint, world-anchored pools of light; the iron bowl remains the
    // collision footprint. Embers are seen from above rather than as a flame.
    for (const [scale, opacity] of [
      [4.8, 0.025],
      [3.6, 0.035],
      [2.5, 0.05],
      [1.6, 0.09],
    ]) {
      g.circle(x, y, radius * scale!).fill({
        color: CRYPT.ember,
        alpha: alpha * opacity!,
      });
    }
    g.circle(x, y, radius)
      .fill({ color: fill, alpha })
      .stroke({ width: 2, color: CRYPT.outline, alpha: lineAlpha });
    g.circle(x, y, radius * 0.78)
      .fill({ color: 0x442f26, alpha })
      .stroke({ width: 2, color: CRYPT.bronze, alpha: lineAlpha });
    for (let i = 0; i < 10; i++) {
      const angle = i * 2.4;
      const distance = radius * (i % 3 === 0 ? 0.25 : 0.53);
      g.circle(
        x + Math.cos(angle) * distance,
        y + Math.sin(angle) * distance,
        radius * 0.16,
      ).fill({ color: i % 3 === 0 ? 0xffdc86 : 0xe9813c, alpha });
    }
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      g.moveTo(x + Math.cos(a) * radius * 0.72, y + Math.sin(a) * radius * 0.72)
        .lineTo(x + Math.cos(a) * radius, y + Math.sin(a) * radius)
        .stroke({ width: 4, color: CRYPT.outline, alpha: lineAlpha });
    }
  }
}
