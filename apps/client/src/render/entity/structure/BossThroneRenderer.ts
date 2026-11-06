import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import {
  CRYPT,
  chamferedRect,
  drawCryptSeal,
} from "@client/render/dungeon/DungeonArt.ts";
import type { Graphics } from "pixi.js";

export class BossThroneRenderer extends BaseEntityRenderer {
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
    const r = entity.hitboxes[0];
    if (!r) return;
    const x = r.offsetX - r.width / 2,
      y = r.offsetY - r.height / 2;
    const w = r.width,
      h = r.height;
    // Plan view: a seat, the narrow top of a backrest, and two armrest tops.
    chamferedRect(g, x, y, w, h, 10)
      .fill({ color: CRYPT.wall, alpha })
      .stroke({ width: 2, color: CRYPT.outline, alpha: lineAlpha });
    chamferedRect(g, x + w * 0.22, y + h * 0.23, w * 0.56, h * 0.66, 5)
      .fill({ color: CRYPT.cloth, alpha })
      .stroke({ width: 2, color: 0x412e35, alpha: lineAlpha });
    g.moveTo(x + w * 0.28, y + h * 0.78)
      .lineTo(x + w * 0.72, y + h * 0.78)
      .stroke({ width: 1, color: 0x98636a, alpha: alpha * 0.5 });
    for (const side of [0.04, 0.78]) {
      chamferedRect(g, x + w * side, y + 5, w * 0.18, h - 10, 4)
        .fill({ color: fill, alpha })
        .stroke({ width: 1.5, color: CRYPT.edge, alpha: lineAlpha });
      g.rect(x + w * (side + 0.05), y + h * 0.65, w * 0.08, 4).fill({
        color: CRYPT.bronze,
        alpha,
      });
    }
    chamferedRect(g, x + w * 0.22, y + 3, w * 0.56, h * 0.17, 4)
      .fill({ color: fill, alpha })
      .stroke({ width: 1, color: CRYPT.edge, alpha: lineAlpha });
    drawCryptSeal(g, r.offsetX, y + h * 0.115, 6, CRYPT.bronze, alpha);
  }
}
