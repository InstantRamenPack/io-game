import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import type { Graphics } from "pixi.js";

export class BarrelRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return 0x8a6846;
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
    const cx = r.offsetX,
      cy = r.offsetY;
    const radius = Math.min(r.width, r.height) / 2;
    g.circle(cx, cy, radius)
      .fill({ color: 0x42494d, alpha })
      .stroke({ width: 2, color: 0x292a28, alpha: lineAlpha });
    g.circle(cx, cy, radius - 4)
      .fill({ color: fill, alpha })
      .stroke({ width: 1, color: 0xa08b6a, alpha: lineAlpha });
    for (const offset of [-0.4, 0, 0.4]) {
      const dx = radius * offset;
      const half = Math.sqrt(Math.max(0, (radius - 5) ** 2 - dx ** 2));
      g.moveTo(cx + dx, cy - half)
        .lineTo(cx + dx, cy + half)
        .stroke({ width: 1, color: 0x5a4431, alpha });
    }
    g.circle(cx + radius * 0.28, cy - radius * 0.22, radius * 0.13)
      .fill({ color: 0x5a4431, alpha })
      .stroke({ width: 1, color: 0xb09b78, alpha: lineAlpha });
  }
}
