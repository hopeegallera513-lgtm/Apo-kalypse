import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { Scene } from '@babylonjs/core/scene';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';

export const WORLD_POINT_LIGHT_SLOTS = 24;
export const ENTITY_POINT_LIGHT_SLOTS = 16;

interface LightCandidate {
  x: number;
  y: number;
  z: number;
  colorHex: number;
  intensity: number;
  range: number;
  priority: number;
  layer: number;
  flickerSeed: number;
  distSq: number;
}

export class FixedPointLightPool {
  private readonly lights: PointLight[] = [];
  private readonly candidates: LightCandidate[] = [];
  private camX = 0;
  private camZ = 0;

  constructor(scene: Scene, capacity = 32, options?: { enableLayer?: number }) {
    for (let i = 0; i < capacity; i++) {
      const light = new PointLight(`fixedPointLight_${i}`, new Vector3(0, -1000, 0), scene);
      light.diffuse = new Color3(1, 1, 1);
      light.specular = new Color3(1, 1, 1);
      light.intensity = 0;
      light.range = 0;
      if (options?.enableLayer !== undefined) {
        (light as any)._customLayer = options.enableLayer;
      }
      this.lights.push(light);
    }
  }

  public getCapacity(): number {
    return this.lights.length;
  }

  public getLights(): PointLight[] {
    return this.lights;
  }

  public beginFrame(camX: number, camZ: number): void {
    this.camX = camX;
    this.camZ = camZ;
    this.candidates.length = 0;
  }

  public submit(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    intensity: number,
    range: number,
    priority = 1,
    layer = 0,
    flickerSeed = 0
  ): void {
    const dx = x - this.camX;
    const dz = z - this.camZ;
    const distSq = dx * dx + dz * dz;
    this.candidates.push({
      x,
      y,
      z,
      colorHex,
      intensity,
      range,
      priority,
      layer,
      flickerSeed,
      distSq,
    });
  }

  public commit(time: number): number {
    this.candidates.sort((a, b) => {
      if (b.priority !== a.priority) {
        return b.priority - a.priority;
      }
      return a.distSq - b.distSq;
    });

    const count = Math.min(this.candidates.length, this.lights.length);
    for (let i = 0; i < count; i++) {
      const cand = this.candidates[i];
      const l = this.lights[i];
      l.position.set(cand.x, cand.y, cand.z);

      const r = ((cand.colorHex >> 16) & 255) / 255;
      const g = ((cand.colorHex >> 8) & 255) / 255;
      const b = (cand.colorHex & 255) / 255;
      l.diffuse.set(r, g, b);

      let finalIntensity = cand.intensity;
      if (cand.flickerSeed > 0) {
        finalIntensity *= 1 + Math.sin(time * 6 + cand.flickerSeed) * 0.15;
      }
      l.intensity = finalIntensity;
      l.range = cand.range;
    }

    for (let i = count; i < this.lights.length; i++) {
      const l = this.lights[i];
      l.intensity = 0;
      l.range = 0;
      l.position.set(0, -1000, 0);
    }

    return count;
  }

  public clearAll(): void {
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      l.intensity = 0;
      l.range = 0;
      l.position.set(0, -1000, 0);
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.lights.length; i++) {
      this.lights[i].dispose();
    }
    this.lights.length = 0;
  }
}
