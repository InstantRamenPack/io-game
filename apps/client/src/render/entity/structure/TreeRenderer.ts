import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { getTreeCanopyRadiusFromHitboxWidth } from "@shared/content/structure/treeVisual.ts";
import type { Graphics } from "pixi.js";

export class TreeRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return 0x326036;
  }

  protected drawEntityShape(
    g: Graphics,
    entity: ClientEntity,
    fill: number,
    alpha: number,
    lineAlpha = 1,
  ): void {
    g.clear();
    const cx = entity.hitboxBounds.centerX,
      cy = entity.hitboxBounds.centerY;
    // Preserve the canopy footprint used by the visibility blocker feed.
    const r = getTreeCanopyRadiusFromHitboxWidth(entity.hitboxBounds.width);
    g.circle(cx, cy, r)
      .fill({ color: fill, alpha })
      .stroke({ width: 2, color: 0x25472b, alpha: lineAlpha });
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      g.circle(
        cx + Math.cos(a) * r * 0.43,
        cy + Math.sin(a) * r * 0.43,
        r * 0.43,
      ).fill({ color: i % 2 === 0 ? 0x4e8440 : 0x467a3c, alpha });
    }
    g.circle(cx - r * 0.22, cy - r * 0.24, r * 0.34).fill({
      color: 0x6b9a4a,
      alpha: alpha * 0.85,
    });
  }
}
