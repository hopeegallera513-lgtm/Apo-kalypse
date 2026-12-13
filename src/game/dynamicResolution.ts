import type { IDynamicResolution } from './gameLoop.interface';

export class DynamicResolutionScaler implements IDynamicResolution {
  private baseWidth: number;
  private baseHeight: number;
  private scale = 1.0;
  private readonly minScale = 0.5;
  private readonly maxScale = 1.0;
  private lowFpsFrames = 0;
  private highFpsFrames = 0;

  constructor(width: number, height: number) {
    this.baseWidth = Math.max(1, width);
    this.baseHeight = Math.max(1, height);
  }

  public setBaseResolution(width: number, height: number): void {
    this.baseWidth = Math.max(1, width);
    this.baseHeight = Math.max(1, height);
  }

  public getScale(): number {
    return this.scale;
  }

  public getTargetResolution(): [number, number] {
    return [
      Math.max(1, Math.round(this.baseWidth * this.scale)),
      Math.max(1, Math.round(this.baseHeight * this.scale)),
    ];
  }

  public onFrameEnd(achievedFps: number): void {
    if (achievedFps < 55) {
      this.lowFpsFrames++;
      this.highFpsFrames = 0;
      if (this.lowFpsFrames >= 12 && this.scale > this.minScale) {
        this.scale = Math.max(this.minScale, Math.round((this.scale - 0.125) * 1000) / 1000);
        this.lowFpsFrames = 0;
      }
    } else if (achievedFps >= 59) {
      this.highFpsFrames++;
      this.lowFpsFrames = 0;
      if (this.highFpsFrames >= 30 && this.scale < this.maxScale) {
        this.scale = Math.min(this.maxScale, Math.round((this.scale + 0.125) * 1000) / 1000);
        this.highFpsFrames = 0;
      }
    } else {
      this.lowFpsFrames = 0;
      this.highFpsFrames = 0;
    }
  }
}
