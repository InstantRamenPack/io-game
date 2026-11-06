import { expect, spyOn, test } from "bun:test";
import { Application } from "pixi.js";
import { PixiAppHost } from "@client/render/pixi/PixiAppHost.ts";

const options = {
  backgroundColor: 0,
  antialias: true,
  autoDensity: true,
  autoStart: false,
  resolution: 1,
};

test("concurrent renderer attachment waits for initialization before exposing a canvas", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = {} as Window & typeof globalThis;
  const gate = Promise.withResolvers<void>();
  const canvas = {} as HTMLCanvasElement;
  const init = spyOn(Application.prototype, "init").mockImplementation(
    async function (this: Application) {
      await gate.promise;
      Object.defineProperty(this, "canvas", { value: canvas });
    },
  );
  try {
    const host = new PixiAppHost();
    const attached: unknown[][] = [];
    const target = {
      replaceChildren: (...children: unknown[]) => attached.push(children),
    } as unknown as HTMLElement;
    const first = host.attach(target, options);
    const second = host.attach(target, options);
    expect(init).toHaveBeenCalledTimes(1);
    expect(host.getAppIfReady()).toBeNull();
    expect(host.getCanvas()).toBeNull();
    expect(() => host.getApp()).toThrow();
    expect(attached).toHaveLength(0);
    gate.resolve();
    const [app1, app2] = await Promise.all([first, second]);
    expect(app1).toBe(app2);
    expect(host.getApp()).toBe(app1);
    expect(attached).toEqual([[canvas], [canvas]]);
  } finally {
    init.mockRestore();
    globalThis.window = previousWindow;
  }
});

test("failed renderer initialization allows a fresh retry", async () => {
  const previousWindow = globalThis.window;
  globalThis.window = {} as Window & typeof globalThis;
  let attempts = 0;
  const init = spyOn(Application.prototype, "init").mockImplementation(
    async function (this: Application) {
      if (++attempts === 1) throw new Error("GPU startup failed");
      Object.defineProperty(this, "canvas", { value: {} });
    },
  );
  try {
    const host = new PixiAppHost();
    const target = { replaceChildren() {} } as unknown as HTMLElement;
    await expect(host.attach(target, options)).rejects.toThrow(
      "GPU startup failed",
    );
    expect(host.getAppIfReady()).toBeNull();
    await host.attach(target, options);
    expect(attempts).toBe(2);
    expect(host.getAppIfReady()).not.toBeNull();
  } finally {
    init.mockRestore();
    globalThis.window = previousWindow;
  }
});
