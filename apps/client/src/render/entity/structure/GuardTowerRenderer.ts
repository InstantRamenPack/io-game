import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import {
  VILLAGE,
  drawVillagePlanks,
} from "@client/render/village/VillageArt.ts";
import type { Graphics } from "pixi.js";

export class GuardTowerRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return VILLAGE.timberLight;
  }

  protected drawEntityShape(
    g: Graphics,
    entity: ClientEntity,
    fill: number,
    alpha: number,
    lineAlpha = 1,
  ): void {
    g.clear();
    const b = entity.hitboxBounds,
      x = b.minX,
      y = b.minY,
      w = b.width,
      h = b.height;
    drawVillagePlanks(g, x, y, w, h, fill, alpha);
    g.rect(x, y, w, h).stroke({
      width: 3,
      color: VILLAGE.outline,
      alpha: lineAlpha,
    });
    g.rect(x + 9, y + 9, w - 18, h - 18)
      .fill({ color: VILLAGE.olive, alpha: alpha * 0.8 })
      .stroke({ width: 2, color: VILLAGE.timber, alpha: lineAlpha });
    g.rect(x + w * 0.36, y + h * 0.4, w * 0.28, h * 0.3)
      .fill({ color: VILLAGE.timber, alpha })
      .stroke({ width: 2, color: VILLAGE.outline, alpha: lineAlpha });
    for (const py of [y + h * 0.48, y + h * 0.57]) {
      g.moveTo(x + w * 0.4, py)
        .lineTo(x + w * 0.6, py)
        .stroke({ width: 2, color: VILLAGE.woodLight, alpha });
    }
    for (const px of [x + 2, x + w - 13]) {
      for (const py of [y + 2, y + h - 13]) {
        g.rect(px, py, 11, 11)
          .fill({ color: VILLAGE.timber, alpha })
          .stroke({ width: 1, color: VILLAGE.outline, alpha: lineAlpha });
        g.rect(px + 3, py + 3, 5, 5).fill({ color: VILLAGE.woodLight, alpha });
      }
    }
    g.moveTo(b.centerX - 10, y + 22)
      .lineTo(b.centerX, y + 16)
      .lineTo(b.centerX + 10, y + 22)
      .stroke({ width: 3, color: VILLAGE.linen, alpha: alpha * 0.8 });
  }
}
