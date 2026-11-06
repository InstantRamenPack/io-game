import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import {
  CRYPT,
  chamferedRect,
  drawCryptSeal,
} from "@client/render/dungeon/DungeonArt.ts";
import type { Graphics } from "pixi.js";

export class StonePillarRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return CRYPT.cap;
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
      const x = r.offsetX - r.width / 2;
      const y = r.offsetY - r.height / 2;
      const w = r.width,
        h = r.height;
      chamferedRect(g, x, y, w, h, 10)
        .fill({ color: CRYPT.wall, alpha })
        .stroke({ width: 2, color: CRYPT.outline, alpha: lineAlpha });
      chamferedRect(g, x + 5, y + 5, w - 10, h - 10, 8)
        .fill({ color: fill, alpha })
        .stroke({ width: 1.5, color: CRYPT.edge, alpha: lineAlpha });
      chamferedRect(g, x + 10, y + 10, w - 20, h - 20, 5).stroke({
        width: 1,
        color: CRYPT.bronzeDark,
        alpha: lineAlpha,
      });
      drawCryptSeal(
        g,
        r.offsetX,
        r.offsetY,
        Math.min(w, h) * 0.22,
        CRYPT.bronze,
        alpha,
      );
      g.moveTo(x + w * 0.63, y + 5)
        .lineTo(x + w * 0.58, y + 12)
        .lineTo(x + w * 0.66, y + 17)
        .stroke({ width: 1, color: CRYPT.outline, alpha: alpha * 0.6 });
    }
  }
}
