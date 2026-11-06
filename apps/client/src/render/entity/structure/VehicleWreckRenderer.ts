import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { VILLAGE } from "@client/render/village/VillageArt.ts";
import type { Graphics } from "pixi.js";

export class VehicleWreckRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return 0x858975;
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
    g.roundRect(x + 2, y + 2, w - 4, h - 4, 12)
      .fill({ color: fill, alpha })
      .stroke({ width: 2, color: VILLAGE.outline, alpha: lineAlpha });
    for (const px of [x + w * 0.2, x + w * 0.75]) {
      for (const py of [y + 2, y + h - 12]) {
        g.roundRect(px, py, w * 0.1, 10, 2).fill({ color: 0x393f39, alpha });
      }
    }
    g.roundRect(x + w * 0.3, y + h * 0.15, w * 0.39, h * 0.7, 7)
      .fill({ color: 0x626d63, alpha })
      .stroke({ width: 2, color: VILLAGE.outline, alpha: lineAlpha });
    for (const px of [x + w * 0.32, x + w * 0.6]) {
      g.poly([
        px,
        y + h * 0.2,
        px + w * 0.07,
        y + h * 0.24,
        px + w * 0.07,
        y + h * 0.76,
        px,
        y + h * 0.8,
      ]).fill({ color: 0xabb8ad, alpha: alpha * 0.8 });
    }
    g.moveTo(x + w * 0.07, y + h * 0.3)
      .lineTo(x + w * 0.18, y + h * 0.45)
      .lineTo(x + w * 0.11, y + h * 0.7)
      .stroke({ width: 2, color: VILLAGE.timber, alpha: alpha * 0.6 });
    g.rect(x + w * 0.73, y + h * 0.24, w * 0.2, h * 0.52)
      .fill({ color: 0x747b68, alpha })
      .stroke({ width: 1.5, color: VILLAGE.outline, alpha: lineAlpha });
    for (const fraction of [0.34, 0.5, 0.66]) {
      g.moveTo(x + w * 0.76, y + h * fraction)
        .lineTo(x + w * 0.9, y + h * fraction)
        .stroke({ width: 1, color: VILLAGE.iron, alpha });
    }
  }
}
