import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { CRYPT } from "@client/render/dungeon/DungeonArt.ts";
import type { Graphics } from "pixi.js";

export class TripwireRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return 0xf45e4e;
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
    const vertical = b.height > b.width;
    const ax = vertical ? b.centerX : b.minX + 5;
    const ay = vertical ? b.minY + 5 : b.centerY;
    const bx = vertical ? b.centerX : b.maxX - 5;
    const by = vertical ? b.maxY - 5 : b.centerY;
    g.moveTo(ax, ay)
      .lineTo(bx, by)
      .stroke({ width: 7, color: fill, alpha: alpha * 0.12 });
    g.moveTo(ax, ay).lineTo(bx, by).stroke({ width: 2, color: fill, alpha });
    for (const [x, y] of [
      [ax, ay],
      [bx, by],
    ]) {
      g.roundRect(x! - 5, y! - 5, 10, 10, 2)
        .fill({ color: CRYPT.cap, alpha })
        .stroke({ width: 1.5, color: CRYPT.outline, alpha: lineAlpha });
      g.circle(x!, y!, 2.5).fill({ color: fill, alpha });
    }
  }
}
