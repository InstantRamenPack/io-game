import type { ClientEntity } from "@client/net/ClientEntity.ts";
import type { EntityPresentationState } from "@client/render/entity/EntityRenderer.ts";
import { BaseEntityRenderer } from "@client/render/entity/BaseEntityRenderer.ts";
import {
  VILLAGE,
  drawVillagePlanks,
  resolveHouseDoorway,
} from "@client/render/village/VillageArt.ts";
import * as PIXI from "pixi.js";

const FLOOR_Z_INDEX = -999_999_999;
const WALL_THICKNESS = 16;

export class HouseRenderer extends BaseEntityRenderer {
  private readonly floorGraphic: PIXI.Graphics;

  constructor(...args: ConstructorParameters<typeof BaseEntityRenderer>) {
    super(...args);
    this.floorGraphic = new PIXI.Graphics({ label: "house-floor" });
    this.floorGraphic.zIndex = FLOOR_Z_INDEX;
    this.pixiRenderer.entityContainer!.addChild(this.floorGraphic);
  }

  public override sync(
    entity: ClientEntity,
    presentation?: EntityPresentationState,
  ): void {
    super.sync(entity, presentation);
    this.floorGraphic.position.set(
      presentation?.x ?? entity.x,
      presentation?.y ?? entity.y,
    );
  }

  public override setVisibilityAlpha(alpha: number): void {
    super.setVisibilityAlpha(alpha);
    this.floorGraphic.alpha = Math.max(0, Math.min(1, alpha));
  }

  protected override redrawPresentation(
    entity: ClientEntity,
    rotation = entity.rotation,
  ): void {
    super.redrawPresentation(entity, rotation);
    const g = this.floorGraphic;
    const b = entity.hitboxBounds;
    g.clear();
    drawVillagePlanks(
      g,
      b.minX + WALL_THICKNESS,
      b.minY + WALL_THICKNESS,
      Math.max(0, b.width - WALL_THICKNESS * 2),
      Math.max(0, b.height - WALL_THICKNESS * 2),
    );
    const door = resolveHouseDoorway(entity.hitboxes);
    if (!door) return;
    const horizontal = door.side === "north" || door.side === "south";
    const porchX = horizontal
      ? door.x - door.width / 2
      : door.x - (door.side === "west" ? 28 : WALL_THICKNESS);
    const porchY = horizontal
      ? door.y - (door.side === "north" ? 28 : WALL_THICKNESS)
      : door.y - door.width / 2;
    drawVillagePlanks(
      g,
      porchX,
      porchY,
      horizontal ? door.width : 28 + WALL_THICKNESS,
      horizontal ? 28 + WALL_THICKNESS : door.width,
      0xc19a6e,
    );
    // A flat doormat and threshold identify the actual opening without a door
    // facade, fake stair, or decoration that covers a walkable gap.
    const mx = horizontal
      ? door.x - door.width * 0.28
      : door.x - (door.side === "west" ? -7 : 17);
    const my = horizontal
      ? door.y - (door.side === "north" ? -7 : 17)
      : door.y - door.width * 0.28;
    g.rect(
      mx,
      my,
      horizontal ? door.width * 0.56 : 10,
      horizontal ? 10 : door.width * 0.56,
    ).fill({ color: VILLAGE.timber, alpha: 0.6 });
  }

  public override destroy(): void {
    this.floorGraphic.destroy();
    super.destroy();
  }

  protected drawEntityShape(
    g: PIXI.Graphics,
    entity: ClientEntity,
    fill: number,
    alpha: number,
    lineAlpha = 1,
  ): void {
    g.clear();
    for (const r of entity.hitboxes) {
      const x = r.offsetX - r.width / 2,
        y = r.offsetY - r.height / 2;
      g.rect(x, y, r.width, r.height)
        .fill({ color: fill, alpha })
        .stroke({ width: 2, color: VILLAGE.outline, alpha: lineAlpha });
      g.rect(
        x + 3,
        y + 3,
        Math.max(1, r.width - 6),
        Math.max(1, r.height - 6),
      ).fill({ color: VILLAGE.timberLight, alpha: alpha * 0.4 });
      const horizontal = r.width > r.height;
      const length = horizontal ? r.width : r.height;
      for (let offset = 8; offset < length; offset += 80) {
        const px = horizontal ? x + offset : r.offsetX;
        const py = horizontal ? r.offsetY : y + offset;
        g.rect(px - 3, py - 3, 6, 6).fill({ color: VILLAGE.timber, alpha });
        g.circle(px, py, 1.1).fill({ color: VILLAGE.woodLight, alpha });
      }
    }
  }

  protected getFillColor(entity: ClientEntity): number {
    return entity.label === "Barracks" || entity.label === "Command Post"
      ? 0x525b42
      : VILLAGE.timber;
  }
}
