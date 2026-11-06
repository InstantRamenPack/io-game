import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { VILLAGE } from "@client/render/village/VillageArt.ts";
import type { Graphics } from "pixi.js";

export class FurnitureRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return VILLAGE.wood;
  }

  protected drawEntityShape(
    g: Graphics,
    entity: ClientEntity,
    fill: number,
    alpha: number,
    lineAlpha = 1,
  ): void {
    g.clear();
    for (const r of entity.hitboxes) {
      const x = r.offsetX - r.width / 2,
        y = r.offsetY - r.height / 2;
      const w = r.width,
        h = r.height;
      g.roundRect(x, y, w, h, 3)
        .fill({ color: fill, alpha })
        .stroke({ width: 2, color: VILLAGE.outline, alpha: lineAlpha });
      switch (entity.typeId) {
        case "structure:wooden_bed": {
          const vertical = h > w;
          const length = Math.max(w, h),
            breadth = Math.min(w, h);
          g.save()
            .rotateTransform(vertical ? Math.PI / 2 : 0)
            .translateTransform(r.offsetX, r.offsetY);
          const left = -length / 2,
            top = -breadth / 2;
          g.roundRect(left + 7, top + 6, length - 14, breadth - 12, 3).fill({
            color: VILLAGE.linen,
            alpha,
          });
          g.roundRect(left + 11, top + 10, length * 0.21, breadth - 20, 4)
            .fill({ color: 0xf5edda, alpha })
            .stroke({ width: 1.5, color: 0xb3a58e, alpha: lineAlpha });
          g.rect(
            left + length * 0.36,
            top + 6,
            length * 0.64 - 7,
            breadth - 12,
          ).fill({ color: VILLAGE.blue, alpha });
          g.rect(left + length * 0.36, top + 6, 6, breadth - 12).fill({
            color: 0x9bb0b6,
            alpha,
          });
          g.moveTo(left + length * 0.48, top + 9)
            .lineTo(left + length * 0.48, top + breadth - 9)
            .stroke({ width: 1, color: 0x496b7a, alpha: alpha * 0.6 });
          for (const px of [left + 2, left + length - 7]) {
            for (const py of [top + 2, top + breadth - 7]) {
              g.rect(px, py, 5, 5).fill({ color: VILLAGE.timber, alpha });
            }
          }
          g.restore();
          break;
        }
        case "structure:wooden_chair":
          g.roundRect(x + 5, y + 9, w - 10, h - 14, 2).fill({
            color: VILLAGE.woodLight,
            alpha,
          });
          g.rect(x + 3, y + 3, w - 6, 6).fill({ color: VILLAGE.timber, alpha });
          g.moveTo(x + 8, y + h * 0.6)
            .lineTo(x + w - 8, y + h * 0.6)
            .stroke({
              width: 1,
              color: VILLAGE.timberLight,
              alpha: alpha * 0.6,
            });
          break;
        case "structure:wooden_table":
          for (const row of [0.3, 0.65]) {
            g.moveTo(x + 4, y + h * row)
              .lineTo(x + w - 4, y + h * row)
              .stroke({
                width: 1,
                color: VILLAGE.timberLight,
                alpha: alpha * 0.8,
              });
          }
          g.rect(x + w * 0.36, y + h * 0.27, w * 0.26, h * 0.44).fill({
            color: VILLAGE.linen,
            alpha,
          });
          g.moveTo(x + w * 0.4, y + h * 0.42)
            .lineTo(x + w * 0.56, y + h * 0.42)
            .stroke({ width: 1, color: 0x968e6d, alpha: alpha * 0.7 });
          g.circle(x + w * 0.77, y + h * 0.34, 4)
            .fill({ color: 0xd2c7ac, alpha })
            .stroke({ width: 1, color: VILLAGE.timber, alpha: lineAlpha });
          g.circle(x + w * 0.77, y + h * 0.34, 2).fill({
            color: VILLAGE.timber,
            alpha,
          });
          break;
      }
    }
  }
}
