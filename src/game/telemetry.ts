// @ts-nocheck
import * as THREE from './three-shim';

export interface EngineDiagnosticsSnapshot {
  fpsAvg: number;
  fps1PercentLow: number;
  frameTimeAvgMs: number;
  frameTimeP95Ms: number;
  frameTimeMaxMs: number;
  physicsTimeAvgMs: number;
  renderTimeAvgMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  jsHeapUsedMB: number | null;
  jsHeapLimitMB: number | null;
  activeEntities: {
    zombies: number;
    projectiles: number;
    expOrbs: number;
    fxActive: number;
    pooledReserve: number;
  };
  webgl: {
    isSoftwareGl: boolean;
    safeMode: boolean;
    contextLostCount: number;
    pixelRatio: number;
    wasmKernelsActive: boolean;
  };
  characterTriangles?: number;
  classTriangleCounts?: Record<string, number>;
  loadedChunks?: number;
}

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize: number;
    totalJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}

/**
 * Lightweight, Zero-GC Ring-Buffer Frame & WebGL Profiler.
 * Collects CPU physics/render timings, frame consistency (p95 & 1% lows),
 * WebGL draw calls/memory, and JS heap metrics without touching the DOM.
 */
export class EngineTelemetry {
  private readonly capacity = 120;
  private readonly frameMsBuf = new Float32Array(120);
  private readonly physicsMsBuf = new Float32Array(120);
  private readonly renderMsBuf = new Float32Array(120);
  private readonly sortScratch = new Float32Array(120);

  private writeIdx = 0;
  private sampleCount = 0;
  public contextLostCount = 0;

  public recordFrame(frameMs: number, physicsMs: number, renderMs: number): void {
    const idx = this.writeIdx;
    this.frameMsBuf[idx] = frameMs;
    this.physicsMsBuf[idx] = physicsMs;
    this.renderMsBuf[idx] = renderMs;
    this.writeIdx = (idx + 1) % this.capacity;
    if (this.sampleCount < this.capacity) {
      this.sampleCount++;
    }
  }

  public getSnapshot(
    renderer: THREE.WebGLRenderer | null,
    meta: {
      zombies: number;
      projectiles: number;
      expOrbs: number;
      fxActive: number;
      pooledReserve: number;
      isSoftwareGl: boolean;
      safeMode: boolean;
      wasmKernelsActive: boolean;
      characterTriangles?: number;
      classTriangleCounts?: Record<string, number>;
      loadedChunks?: number;
    }
  ): EngineDiagnosticsSnapshot {
    const n = this.sampleCount;
    let frameSum = 0;
    let physSum = 0;
    let rendSum = 0;
    let maxFrame = 0;

    for (let i = 0; i < n; i++) {
      const f = this.frameMsBuf[i];
      frameSum += f;
      physSum += this.physicsMsBuf[i];
      rendSum += this.renderMsBuf[i];
      if (f > maxFrame) maxFrame = f;
      this.sortScratch[i] = f;
    }

    let p95Frame = 16.67;
    let worst1PctFrame = 16.67;
    if (n > 0) {
      const slice = this.sortScratch.subarray(0, n);
      slice.sort();
      p95Frame = slice[Math.min(n - 1, Math.floor(n * 0.95))];
      worst1PctFrame = slice[Math.min(n - 1, Math.floor(n * 0.99))];
    }

    const avgFrame = n > 0 ? frameSum / n : 16.67;
    const avgPhys = n > 0 ? physSum / n : 0;
    const avgRend = n > 0 ? rendSum / n : 0;

    const perfMem = (typeof performance !== 'undefined' ? (performance as PerformanceWithMemory).memory : undefined);
    const jsHeapUsedMB = perfMem ? Math.round((perfMem.usedJSHeapSize / (1024 * 1024)) * 10) / 10 : null;
    const jsHeapLimitMB = perfMem ? Math.round((perfMem.jsHeapSizeLimit / (1024 * 1024)) * 10) / 10 : null;

    const info = renderer?.info;
    return {
      fpsAvg: avgFrame > 0.01 ? Math.round(1000 / avgFrame) : 60,
      fps1PercentLow: worst1PctFrame > 0.01 ? Math.round(1000 / worst1PctFrame) : 60,
      frameTimeAvgMs: Math.round(avgFrame * 100) / 100,
      frameTimeP95Ms: Math.round(p95Frame * 100) / 100,
      frameTimeMaxMs: Math.round(maxFrame * 100) / 100,
      physicsTimeAvgMs: Math.round(avgPhys * 100) / 100,
      renderTimeAvgMs: Math.round(avgRend * 100) / 100,
      drawCalls: info?.render.calls ?? 0,
      triangles: info?.render.triangles ?? 0,
      geometries: info?.memory.geometries ?? 0,
      textures: info?.memory.textures ?? 0,
      programs: info?.programs?.length ?? 0,
      jsHeapUsedMB,
      jsHeapLimitMB,
      activeEntities: {
        zombies: meta.zombies,
        projectiles: meta.projectiles,
        expOrbs: meta.expOrbs,
        fxActive: meta.fxActive,
        pooledReserve: meta.pooledReserve,
      },
      webgl: {
        isSoftwareGl: meta.isSoftwareGl,
        safeMode: meta.safeMode,
        contextLostCount: this.contextLostCount,
        pixelRatio: renderer ? renderer.getPixelRatio() : 1,
        wasmKernelsActive: meta.wasmKernelsActive,
      },
      characterTriangles: meta.characterTriangles,
      classTriangleCounts: meta.classTriangleCounts,
      loadedChunks: meta.loadedChunks,
    };
  }
}
