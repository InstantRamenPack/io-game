import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { VILLAGE } from "@client/render/village/VillageArt.ts";
import type { Graphics } from "pixi.js";

export class VillageWallRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return VILLAGE.timber;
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
      const horizontal = r.width > r.height;
      const length = horizontal ? r.width : r.height;
      const thickness = horizontal ? r.height : r.width;
      g.rect(x, y, r.width, r.height)
        .fill({ color: fill, alpha })
        .stroke({ width: 2, color: VILLAGE.outline, alpha: lineAlpha });
      const count = Math.ceil(length / 24),
        step = length / count;
      for (let i = 0; i < count; i++) {
        g.rect(
          horizontal ? x + i * step + 1 : x + 3,
          horizontal ? y + 3 : y + i * step + 1,
          horizontal ? step - 2 : thickness - 6,
          horizontal ? thickness - 6 : step - 2,
        ).fill({ color: i % 3 === 0 ? 0x7b6547 : VILLAGE.timberLight, alpha });
      }
      for (let offset = 16; offset <= length - 5; offset += 80) {
        const px = horizontal ? x + offset : r.offsetX;
        const py = horizontal ? r.offsetY : y + offset;
        g.rect(px - 5, py - 5, 10, 10)
          .fill({ color: VILLAGE.iron, alpha })
          .stroke({ width: 1, color: VILLAGE.outline, alpha: lineAlpha });
        g.circle(px, py, 1.8).fill({
          color: VILLAGE.linen,
          alpha: alpha * 0.6,
        });
      }
    }
  }
}
