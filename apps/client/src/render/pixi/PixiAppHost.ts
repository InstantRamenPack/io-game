import { Application } from "pixi.js";

export class PixiAppHost {
  private state:
    | { kind: "uninitialized" }
    | { kind: "initializing"; ready: Promise<Application> }
    | { kind: "ready"; app: Application } = { kind: "uninitialized" };

  public async attach(
    hostElement: HTMLElement,
    options: {
      backgroundColor: number;
      antialias: boolean;
      autoDensity: boolean;
      autoStart: boolean;
      resolution: number;
    },
  ): Promise<Application> {
    if (this.state.kind === "uninitialized") {
      const app = new Application();
      const ready = app
        .init({
          preference: "webgpu",
          resizeTo: window,
          background: options.backgroundColor,
          antialias: options.antialias,
          autoDensity: options.autoDensity,
          autoStart: options.autoStart,
          resolution: options.resolution,
        })
        .then(
          () => {
            this.state = { kind: "ready", app };
            return app;
          },
          (error: unknown) => {
            this.state = { kind: "uninitialized" };
            throw error;
          },
        );
      this.state = { kind: "initializing", ready };
    }
    const app =
      this.state.kind === "ready" ? this.state.app : await this.state.ready;
    hostElement.replaceChildren(app.canvas as HTMLCanvasElement);
    return app;
  }

  public getApp(): Application {
    if (this.state.kind !== "ready")
      throw new Error("Pixi application has not been initialized.");
    return this.state.app;
  }

  public getAppIfReady(): Application | null {
    return this.state.kind === "ready" ? this.state.app : null;
  }

  public getCanvas(): HTMLCanvasElement | null {
    const app = this.getAppIfReady();
    return app ? (app.canvas as HTMLCanvasElement) : null;
  }

  public resize(resolution: number): void {
    const app = this.getAppIfReady();
    if (!app) return;
    app.renderer.resolution = resolution;
    app.renderer.resize(window.innerWidth, window.innerHeight);
  }
}
