import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { drawRoundedRect } from "@client/render/pixi/PixiGraphicUtils.ts";
import {
  CRYPT,
  chamferedRect,
  drawCryptSeal,
} from "@client/render/dungeon/DungeonArt.ts";
import type * as PIXI from "pixi.js";

export class CrateRenderer extends BaseEntityRenderer {
  protected drawEntityShape(
    graphics: PIXI.Graphics,
    entity: ClientEntity,
    fillColor: number,
    alpha: number,
    lineAlpha = 1,
  ): void {
    const { minX, minY, width, height } = entity.hitboxBounds;
    const dungeonRole = this.pixiRenderer.getDungeonRoomRoleAt(
      entity.x,
      entity.y,
    );
    if (dungeonRole) {
      graphics.clear();
      const accent = dungeonRole === "dungeon_treasure" ? 0xab8fbe : CRYPT.teal;
      chamferedRect(graphics, minX, minY, width, height, 6)
        .fill({ color: CRYPT.wall, alpha })
        .stroke({ width: 2, color: CRYPT.outline, alpha: lineAlpha });
      chamferedRect(graphics, minX + 5, minY + 5, width - 10, height - 10, 3)
        .fill({ color: fillColor === 0xff4242 ? fillColor : CRYPT.cap, alpha })
        .stroke({ width: 1, color: CRYPT.bronze, alpha: lineAlpha });
      for (const x of [minX + 8, minX + width - 8]) {
        for (const y of [minY + 8, minY + height - 8]) {
          graphics.circle(x, y, 2).fill({ color: accent, alpha });
        }
      }
      drawCryptSeal(
        graphics,
        minX + width / 2,
        minY + height / 2,
        Math.min(width, height) * 0.22,
        accent,
        alpha,
      );
      return;
    }
    drawRoundedRect(
      graphics,
      minX,
      minY,
      width,
      height,
      3,
      { color: fillColor, alpha },
      { width: 2, color: 0x2c1b10, alpha: lineAlpha },
    );
    if (alpha <= 0) {
      return;
    }

    graphics
      .rect(minX + 5, minY + 5, width - 10, height - 10)
      .stroke({ width: 3, color: 0xc19460, alpha });
    graphics
      .moveTo(minX + 7, minY + 7)
      .lineTo(minX + width - 7, minY + height - 7)
      .moveTo(minX + width - 7, minY + 7)
      .lineTo(minX + 7, minY + height - 7)
      .stroke({ width: 5, color: 0x65472e, alpha: lineAlpha });
    graphics
      .moveTo(minX + 7, minY + 7)
      .lineTo(minX + width - 7, minY + height - 7)
      .moveTo(minX + width - 7, minY + 7)
      .lineTo(minX + 7, minY + height - 7)
      .stroke({ width: 2.5, color: 0xc19460, alpha });
    for (const x of [minX + 5, minX + width - 5]) {
      for (const y of [minY + 5, minY + height - 5]) {
        graphics.circle(x, y, 1).fill({ color: 0x65472e, alpha });
      }
    }
  }

  protected getFillColor(): number {
    return 0x9b6a34;
  }
}
