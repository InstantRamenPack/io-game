import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { VILLAGE } from "@client/render/village/VillageArt.ts";
import type { Graphics } from "pixi.js";

export class CampShelterRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return 0xb7ac7d;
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
    g.roundRect(x, y, w, h, 4)
      .fill({ color: VILLAGE.timber, alpha })
      .stroke({ width: 2, color: VILLAGE.outline, alpha: lineAlpha });
    g.poly([
      x + 7,
      y + 7,
      x + w - 7,
      y + 7,
      x + w - 14,
      y + h / 2,
      x + 14,
      y + h / 2,
    ]).fill({ color: fill, alpha });
    g.poly([
      x + 14,
      y + h / 2,
      x + w - 14,
      y + h / 2,
      x + w - 7,
      y + h - 7,
      x + 7,
      y + h - 7,
    ]).fill({ color: 0x8a8b65, alpha });
    g.moveTo(x + 10, y + h / 2)
      .lineTo(x + w - 10, y + h / 2)
      .stroke({ width: 3, color: VILLAGE.linen, alpha: alpha * 0.7 });
    for (const fraction of [0.18, 0.5, 0.82]) {
      const px = x + w * fraction;
      g.moveTo(px, y + 8)
        .lineTo(px + 4, y + h / 2)
        .lineTo(px, y + h - 8)
        .stroke({ width: 1, color: VILLAGE.timber, alpha: alpha * 0.4 });
    }
    g.rect(x + w * 0.68, y + h * 0.18, w * 0.12, h * 0.16)
      .fill({ color: VILLAGE.linen, alpha: alpha * 0.55 })
      .stroke({ width: 1, color: VILLAGE.timber, alpha: alpha * 0.5 });
    for (const px of [x + 3, x + w - 7]) {
      for (const py of [y + 3, y + h - 7]) {
        g.rect(px, py, 4, 4).fill({ color: VILLAGE.iron, alpha });
      }
    }
  }
}
