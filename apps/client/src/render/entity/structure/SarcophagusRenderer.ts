import type { ClientEntity } from "@client/net/ClientEntity.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import { CRYPT, drawTombLid } from "@client/render/dungeon/DungeonArt.ts";
import type { Graphics } from "pixi.js";

export class SarcophagusRenderer extends BaseEntityRenderer {
  protected getFillColor(): number {
    return CRYPT.cap;
  }

  protected drawEntityShape(
    g: Graphics,
    entity: ClientEntity,
    _fill: number,
    alpha: number,
  ): void {
    g.clear();
    for (const r of entity.hitboxes) {
      drawTombLid(
        g,
        r.offsetX - r.width / 2,
        r.offsetY - r.height / 2,
        r.width,
        r.height,
        alpha,
      );
    }
  }
}
