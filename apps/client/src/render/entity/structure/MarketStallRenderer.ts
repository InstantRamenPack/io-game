import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import {
  VILLAGE,
  drawVillagePlanks,
} from "@client/render/village/VillageArt.ts";
import type { Graphics } from "pixi.js";

export class MarketStallRenderer extends BaseEntityRenderer {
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
    const b = entity.hitboxBounds,
      x = b.minX,
      y = b.minY,
      w = b.width,
      h = b.height;
    drawVillagePlanks(g, x, y, w, h, fill, alpha);
    g.rect(x, y, w, h).stroke({
      width: 2,
      color: VILLAGE.outline,
      alpha: lineAlpha,
    });
    // A partly rolled canvas canopy from above; no frontal facade or legs.
    const stripes = 8;
    for (let i = 0; i < stripes; i++) {
      g.rect(
        x + 3 + (i * (w - 6)) / stripes,
        y + 3,
        (w - 6) / stripes,
        h * 0.36,
      ).fill({ color: i % 2 === 0 ? 0xb96f53 : VILLAGE.linen, alpha });
    }
    g.moveTo(x + 3, y + h * 0.39)
      .lineTo(x + w - 3, y + h * 0.39)
      .stroke({ width: 3, color: VILLAGE.timber, alpha: lineAlpha });
    for (let tray = 0; tray < 3; tray++) {
      const tx = x + 10 + (tray * (w - 20)) / 3;
      const tw = (w - 26) / 3;
      g.rect(tx, y + h * 0.49, tw, h * 0.34)
        .fill({ color: VILLAGE.timber, alpha })
        .stroke({ width: 1, color: VILLAGE.outline, alpha: lineAlpha });
      for (let j = 0; j < 6; j++) {
        g.circle(
          tx + 7 + ((j % 3) * (tw - 14)) / 2,
          y + h * 0.57 + Math.floor(j / 3) * h * 0.13,
          4,
        ).fill({ color: [0xaf5b42, 0xd8ae51, 0x64844b][tray]!, alpha });
      }
    }
    for (const px of [x + 2, x + w - 8]) {
      for (const py of [y + 2, y + h - 8]) {
        g.rect(px, py, 6, 6).fill({ color: VILLAGE.timber, alpha });
      }
    }
  }
}
