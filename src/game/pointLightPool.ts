import * as THREE from 'three';

export interface PooledLightCandidate {
  x: number;
  y: number;
  z: number;
  hex: number;
  intensity: number;
  distance: number;
  decay: number;
  priority: number;
  flickerPhase: number;
  score: number;
}

export const WORLD_POINT_LIGHT_SLOTS = 6;
export const ENTITY_POINT_LIGHT_SLOTS = 4;

/**
 * Fixed-capacity scene-root PointLight pool that keeps Three.js `NUM_POINT_LIGHTS`
 * 100% constant across chunk streaming, zone switches, elite/boss spawns, and remote
 * player joins/leaves.
 *
 * Why this eliminates 1-second mid-game freezes:
 * Three.js bakes active visible PointLight count into `#define NUM_POINT_LIGHTS N` in
 * every PBR shader. Dynamically adding/removing PointLights or toggling `light.visible`
 * invalidates the entire WebGL program cache and triggers synchronous main-thread GLSL
 * compilation stalls. Keeping a fixed pool permanently `visible = true` and zeroing
 * unused slots via `intensity = 0` prevents all mid-game shader recompilations.
 */
export class FixedPointLightPool {
  private readonly lights: THREE.PointLight[] = [];
  private readonly candidates: PooledLightCandidate[] = [];
  private readonly chosenIndices: Int32Array;
  private candidateCount = 0;
  private focusX = 0;
  private focusZ = 0;

  constructor(
    scene: THREE.Scene,
    capacity: number,
    options?: {
      enableLayer?: number;
      maxCandidates?: number;
    }
  ) {
    const cap = Math.max(1, Math.floor(capacity));
    const maxCand = Math.max(cap * 2, options?.maxCandidates ?? 64);
    this.chosenIndices = new Int32Array(cap);

    for (let i = 0; i < cap; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 20, 1.8);
      light.castShadow = false;
      light.visible = true;
      light.position.set(0, -100, 0);
      if (options?.enableLayer !== undefined) {
        light.layers.enable(options.enableLayer);
      }
      scene.add(light);
      this.lights.push(light);
    }

    for (let i = 0; i < maxCand; i++) {
      this.candidates.push({
        x: 0,
        y: 0,
        z: 0,
        hex: 0xffffff,
        intensity: 0,
        distance: 16,
        decay: 1.8,
        priority: 0,
        flickerPhase: -1,
        score: 0,
      });
    }
  }

  public getCapacity(): number {
    return this.lights.length;
  }

  public getLights(): readonly THREE.PointLight[] {
    return this.lights;
  }

  public beginFrame(focusX: number, focusZ: number): void {
    this.focusX = focusX;
    this.focusZ = focusZ;
    this.candidateCount = 0;
  }

  public submit(
    x: number,
    y: number,
    z: number,
    hex: number,
    intensity: number,
    distance: number,
    decay = 1.8,
    priority = 0,
    flickerPhase = -1
  ): void {
    if (intensity <= 0.001) return;
    const dx = x - this.focusX;
    const dz = z - this.focusZ;
    const distSq = dx * dx + dz * dz;
    // Skip lights far beyond their visible influence from the camera/player focus
    const cullRad = distance + 48;
    if (priority < 2 && distSq > cullRad * cullRad) return;

    // Lower score = more important (priority tier dominates, then proximity)
    const score = distSq - priority * 100000;

    if (this.candidateCount < this.candidates.length) {
      const slot = this.candidates[this.candidateCount++];
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.hex = hex;
      slot.intensity = intensity;
      slot.distance = distance;
      slot.decay = decay;
      slot.priority = priority;
      slot.flickerPhase = flickerPhase;
      slot.score = score;
      return;
    }

    // Pool of candidates full: replace worst candidate if this one scores better
    let worstIdx = 0;
    let worstScore = this.candidates[0].score;
    for (let i = 1; i < this.candidateCount; i++) {
      if (this.candidates[i].score > worstScore) {
        worstScore = this.candidates[i].score;
        worstIdx = i;
      }
    }
    if (score < worstScore) {
      const slot = this.candidates[worstIdx];
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.hex = hex;
      slot.intensity = intensity;
      slot.distance = distance;
      slot.decay = decay;
      slot.priority = priority;
      slot.flickerPhase = flickerPhase;
      slot.score = score;
    }
  }

  public commit(elapsed: number): number {
    const cap = this.lights.length;
    const n = this.candidateCount;
    let selected = 0;

    // Zero-GC top-K selection (cap <= 6, n <= 64)
    for (let k = 0; k < cap && k < n; k++) {
      let bestIdx = -1;
      let bestScore = Infinity;
      for (let i = 0; i < n; i++) {
        let alreadyPicked = false;
        for (let p = 0; p < selected; p++) {
          if (this.chosenIndices[p] === i) {
            alreadyPicked = true;
            break;
          }
        }
        if (alreadyPicked) continue;
        const sc = this.candidates[i].score;
        if (sc < bestScore) {
          bestScore = sc;
          bestIdx = i;
        }
      }
      if (bestIdx < 0) break;
      this.chosenIndices[selected++] = bestIdx;
    }

    for (let i = 0; i < cap; i++) {
      const light = this.lights[i];
      // Always keep visible = true so Three.js NUM_POINT_LIGHTS never changes!
      if (!light.visible) light.visible = true;

      if (i < selected) {
        const c = this.candidates[this.chosenIndices[i]];
        light.position.set(c.x, c.y, c.z);
        light.color.setHex(c.hex);
        light.distance = c.distance;
        light.decay = c.decay;
        if (c.flickerPhase >= 0) {
          const flick =
            1.0 +
            Math.sin(elapsed * 7.8 + c.flickerPhase) * 0.14 +
            Math.cos(elapsed * 13.4 + c.flickerPhase * 1.7) * 0.08;
          light.intensity = c.intensity * flick;
        } else {
          light.intensity = c.intensity;
        }
      } else {
        light.intensity = 0;
      }
    }

    return selected;
  }

  public clearAll(): void {
    this.candidateCount = 0;
    for (let i = 0; i < this.lights.length; i++) {
      this.lights[i].visible = true;
      this.lights[i].intensity = 0;
    }
  }

  public dispose(): void {
    for (let i = 0; i < this.lights.length; i++) {
      const l = this.lights[i];
      if (l.parent) l.parent.remove(l);
      l.dispose();
    }
    this.lights.length = 0;
  }
}
