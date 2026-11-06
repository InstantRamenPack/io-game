import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { CRYPT } from "@client/render/dungeon/DungeonArt.ts";
import type { Graphics } from "pixi.js";

export class WeaponRackRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return 0x765d45;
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
    // Horizontal weapons laid on a worktop, never a frontal standing rack.
    g.roundRect(x, y, w, h, 3)
      .fill({ color: fill, alpha })
      .stroke({ width: 2, color: CRYPT.outline, alpha: lineAlpha });
    for (const row of [0.33, 0.66]) {
      g.moveTo(x + 2, y + h * row)
        .lineTo(x + w - 2, y + h * row)
        .stroke({ width: 1, color: 0x493c31, alpha: alpha * 0.7 });
    }
    for (const sx of [x + 2, x + w - 7]) {
      for (const sy of [y + 2, y + h - 7]) {
        g.rect(sx, sy, 5, 5).fill({ color: CRYPT.wall, alpha });
        g.circle(sx + 2.5, sy + 2.5, 1).fill({ color: CRYPT.edge, alpha });
      }
    }
    g.rect(x + w * 0.14, y + h * 0.22, w * 0.49, 3).fill({
      color: 0xaeb8bc,
      alpha,
    });
    g.rect(x + w * 0.12, y + h * 0.2, w * 0.13, 5).fill({
      color: CRYPT.outline,
      alpha,
    });
    g.rect(x + w * 0.32, y + h * 0.29, 5, 4).fill({ color: CRYPT.wall, alpha });
    g.poly([
      x + w * 0.24,
      y + h * 0.65 - 2,
      x + w * 0.65,
      y + h * 0.65 - 2,
      x + w * 0.72,
      y + h * 0.65,
      x + w * 0.65,
      y + h * 0.65 + 2,
      x + w * 0.24,
      y + h * 0.65 + 2,
    ]).fill({ color: 0xb4bec0, alpha });
    g.rect(x + w * 0.22, y + h * 0.65 - 5, 3, 10).fill({
      color: CRYPT.bronze,
      alpha,
    });
    g.rect(x + w * 0.12, y + h * 0.65 - 1.5, w * 0.1, 3).fill({
      color: CRYPT.outline,
      alpha,
    });
    g.rect(x + w * 0.77, y + h * 0.22, w * 0.13, h * 0.56).fill({
      color: CRYPT.recess,
      alpha,
    });
    for (let i = 0; i < 3; i++) {
      g.rect(x + w * 0.79 + i * 3, y + h * 0.3, 1.5, h * 0.35).fill({
        color: CRYPT.bronze,
        alpha,
      });
    }
  }
}
