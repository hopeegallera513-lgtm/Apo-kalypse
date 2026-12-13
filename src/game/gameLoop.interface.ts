/**
 * Typed interface contracts for 60fps fixed-timestep game loop
 * and dynamic resolution scaling (DRS).
 */

export interface IGameLoop {
  /** Called once per OS frame. Must not block. */
  update(deltaTime: number): void;
  /** Fixed-step logic. Independent of render rate. */
  fixedUpdate(fixedDelta: number): void;
  /** Render. Called after fixedUpdate chain. */
  render(deltaTime: number): void;
}

export interface IDynamicResolution {
  getTargetResolution(): [number, number];
  onFrameEnd(achievedFps: number): void;
}
