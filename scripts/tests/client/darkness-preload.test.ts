import { expect, mock, spyOn, test } from "bun:test";
import {
  RenderTexture,
  Texture,
  type Application,
  type Container,
} from "pixi.js";
import { PixiLightsOutOverlay } from "@client/render/pixi/PixiLightsOutOverlay.ts";
import type { VisibilityBlockerShape } from "@client/render/renderTypes.ts";

test("startup renders darkness offscreen and reuses its resources on first entry", () => {
  const previousDocument = globalThis.document;
  const addColorStop = mock(() => {});
  const createCanvas = mock(() => ({
    getContext: () => ({
      createRadialGradient: () => ({ addColorStop }),
      fillRect() {},
    }),
  }));
  globalThis.document = { createElement: createCanvas } as unknown as Document;
  const texture = RenderTexture.create({ width: 4096, height: 4096 });
  const from = spyOn(Texture, "from").mockReturnValue(texture);
  const create = spyOn(RenderTexture, "create");
  const render = mock(
    (_options: { container: Container; target: RenderTexture }) => {},
  );
  const overlay = new PixiLightsOutOverlay();
  const app = {
    screen: { width: 800, height: 600 },
    renderer: { resolution: 2, render },
  } as unknown as Application;
  try {
    overlay.warmUp(app);
    expect(createCanvas).toHaveBeenCalledTimes(1);
    expect(from).toHaveBeenCalledTimes(1);
    // One retained shadow target and one disposable target for the overlay draw.
    expect(create).toHaveBeenCalledTimes(2);
    expect(render).toHaveBeenCalledTimes(2);
    const shadowDraw = render.mock.calls[0]!;
    const overlayDraw = render.mock.calls[1]!;
    expect(shadowDraw[0].target.width).toBe(800);
    expect(shadowDraw[0].target.source.resolution).toBe(2);
    expect(
      shadowDraw[0].container.children.filter(
        (child) => child.blendMode === "erase",
      ),
    ).toHaveLength(2);
    expect(overlayDraw[0].container).toBe(overlay.container);
    expect(overlayDraw[0].target.destroyed).toBe(true);
    expect(overlay.container.visible).toBe(false);

    overlay.warmUp(app);
    expect(render).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledTimes(2);

    const blockers: VisibilityBlockerShape[] = [
      {
        kind: "rects",
        sourceEntityId: 1,
        rects: [{ minX: 440, minY: 280, maxX: 480, maxY: 320 }],
      },
    ];
    const visibility = {
      center: { x: 400, y: 300 },
      radius: 600,
      restricted: true,
    };
    const worldToScreen = (_app: Application, x: number, y: number) => ({
      x,
      y,
    });
    overlay.update(app, visibility, blockers, worldToScreen, 1);
    expect(overlay.container.visible).toBe(true);
    expect(render).toHaveBeenCalledTimes(3);
    expect(render.mock.calls[2]![0].target).toBe(shadowDraw[0].target);
    expect(create).toHaveBeenCalledTimes(2);
    expect(from).toHaveBeenCalledTimes(1);

    overlay.update(app, visibility, blockers, worldToScreen, 0);
    expect(overlay.container.visible).toBe(false);
    expect(render).toHaveBeenCalledTimes(3);
    app.screen.width = 1000;
    overlay.update(app, visibility, blockers, worldToScreen, 1);
    expect(create).toHaveBeenCalledTimes(3);
    expect(shadowDraw[0].target.destroyed).toBe(true);
  } finally {
    render.mock.calls[0]?.[0].container.destroy({ children: true });
    for (const result of create.mock.results) {
      if (result.type === "return" && !result.value.destroyed)
        result.value.destroy(true);
    }
    create.mockRestore();
    from.mockRestore();
    overlay.container.destroy({ children: true });
    texture.destroy(true);
    globalThis.document = previousDocument;
  }
});
