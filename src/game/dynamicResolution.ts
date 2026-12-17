import type { IDynamicResolution } from './gameLoop.interface';

export class DynamicResolutionScaler implements IDynamicResolution {
  private baseWidth: number;
  private baseHeight: number;
  private scale = 1.0;
  private readonly minScale = 0.5;
  private readonly maxScale = 1.0;
  private lowFpsFrames = 0;
  private highFpsFrames = 0;

  constructor(width: number, height: number, initialScale = 1.0) {
    this.baseWidth = Math.max(1, width);
    this.baseHeight = Math.max(1, height);
    this.scale = Math.max(this.minScale, Math.min(this.maxScale, initialScale));
  }

  public setBaseResolution(width: number, height: number): void {
    this.baseWidth = Math.max(1, width);
    this.baseHeight = Math.max(1, height);
  }

  public getScale(): number {
    return this.scale;
  }

  public setScale(newScale: number): void {
    this.scale = Math.max(this.minScale, Math.min(this.maxScale, newScale));
  }

  public getTargetResolution(): [number, number] {
    return [
      Math.max(1, Math.round(this.baseWidth * this.scale)),
      Math.max(1, Math.round(this.baseHeight * this.scale)),
    ];
  }

  public onFrameEnd(achievedFps: number): void {
    if (achievedFps < 40) {
      // Rapid emergency downscale on major hitches or lower-spec mobile drops
      this.lowFpsFrames += 3;
      this.highFpsFrames = 0;
      if (this.lowFpsFrames >= 4 && this.scale > this.minScale) {
        this.scale = Math.max(this.minScale, Math.round((this.scale - 0.2) * 1000) / 1000);
        this.lowFpsFrames = 0;
      }
    } else if (achievedFps < 54) {
      this.lowFpsFrames++;
      this.highFpsFrames = 0;
      if (this.lowFpsFrames >= 5 && this.scale > this.minScale) {
        this.scale = Math.max(this.minScale, Math.round((this.scale - 0.125) * 1000) / 1000);
        this.lowFpsFrames = 0;
      }
    } else if (achievedFps >= 58) {
      this.highFpsFrames++;
      this.lowFpsFrames = 0;
      if (this.highFpsFrames >= 45 && this.scale < this.maxScale) {
        this.scale = Math.min(this.maxScale, Math.round((this.scale + 0.08) * 1000) / 1000);
        this.highFpsFrames = 0;
      }
    } else {
      this.lowFpsFrames = 0;
      this.highFpsFrames = 0;
    }
  }
}
