import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { VILLAGE } from "@client/render/village/VillageArt.ts";
import type { Graphics } from "pixi.js";

export class FenceRenderer extends BaseEntityRenderer {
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
    const b = entity.hitboxBounds;
    const horizontal = b.width >= b.height;
    const length = horizontal ? b.width : b.height;
    const thickness = Math.min(b.width, b.height);
    const count = Math.max(1, Math.ceil((length - thickness) / 80));
    g.rect(b.minX, b.minY, b.width, b.height)
      .fill({ color: fill, alpha })
      .stroke({ width: 1.5, color: VILLAGE.outline, alpha: lineAlpha });
    g.moveTo(
      horizontal ? b.minX + 2 : b.centerX - thickness * 0.2,
      horizontal ? b.centerY - thickness * 0.2 : b.minY + 2,
    )
      .lineTo(
        horizontal ? b.maxX - 2 : b.centerX - thickness * 0.2,
        horizontal ? b.centerY - thickness * 0.2 : b.maxY - 2,
      )
      .stroke({ width: 2, color: VILLAGE.woodLight, alpha: alpha * 0.55 });
    for (let i = 0; i <= count; i++) {
      const offset = thickness / 2 + (i * (length - thickness)) / count;
      const px = horizontal ? b.minX + offset : b.centerX;
      const py = horizontal ? b.centerY : b.minY + offset;
      g.rect(px - thickness / 2, py - thickness / 2, thickness, thickness)
        .fill({ color: VILLAGE.timber, alpha })
        .stroke({ width: 1, color: VILLAGE.outline, alpha: lineAlpha });
      g.rect(
        px - thickness * 0.25,
        py - thickness * 0.25,
        thickness * 0.5,
        thickness * 0.5,
      ).fill({ color: VILLAGE.woodLight, alpha });
    }
  }
}
