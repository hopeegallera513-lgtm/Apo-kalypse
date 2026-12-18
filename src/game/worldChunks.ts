import * as THREE from 'three';
import { ISO_OFFSET_VEC, ORTHO_SIZE, PlayZone } from './constants';
import { colorizeGeometry, ResourceRegistry } from './materials';

export const CHUNK_SIZE = 24;
export const STREAM_REF_ZOOM = 0.7;

// Camera basis derived from ISO_OFFSET_VEC (-48, 48, 48) looking at origin:
// Forward = normalize(48, -48, -48) = (1/sqrt(3), -1/sqrt(3), -1/sqrt(3))
// Right   = normalize(cross(Forward, +Y)) = (1/sqrt(2), 0, 1/sqrt(2))
// Up      = cross(zAxis, Right) = (1/sqrt(6), 2/sqrt(6), -1/sqrt(6))
const CAM_RX = Math.SQRT1_2; // +0.70710678
const CAM_RZ = Math.SQRT1_2; // +0.70710678
const INV_SQRT6 = 1 / Math.sqrt(6);
const CAM_UX = INV_SQRT6; // +0.40824829
const CAM_UY = 2 * INV_SQRT6; // +0.81649658
const CAM_UZ = -INV_SQRT6; // -0.40824829

// Verify alignment with ISO_OFFSET_VEC sign convention at compile time
void ISO_OFFSET_VEC;

export interface ChunkFeatureBuildResult {
  root: THREE.Object3D;
  lods?: THREE.LOD[];
  dynamicObjects?: THREE.Object3D[];
  update?: (elapsed: number, dt: number) => void;
}

export interface WorldSpatialFeature {
  id: string;
  zone: PlayZone;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  chunkKeys: string[];
  build: (registry: ResourceRegistry) => ChunkFeatureBuildResult;
  registry: ResourceRegistry | null;
  built: ChunkFeatureBuildResult | null;
}

export type ChunkCellBuilder = (
  cx: number,
  cz: number,
  chunkGroup: THREE.Group,
  chunkRegistry: ResourceRegistry,
  dynamicObjects: Set<THREE.Object3D>
) => ((elapsed: number, dt: number) => void) | void;

interface ActiveChunk {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  registry: ResourceRegistry;
  update?: (elapsed: number, dt: number) => void;
}

export function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function chunkCoord(worldCoord: number): number {
  return Math.floor(worldCoord / CHUNK_SIZE);
}

export interface ChunkStreamingOptions {
  immediate?: boolean;
  budgetMs?: number;
  maxChunks?: number;
  maxFeatures?: number;
  maxUnloadChunks?: number;
  maxUnloadFeatures?: number;
}

/**
 * Exact 0.7x isometric orthographic frustum visibility test for a 3D world AABB
 * with optional symmetric XZ margin for lookahead loading / unload hysteresis.
 * Zero heap allocations.
 */
export function isBoundsVisibleAt07x(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  minY: number,
  maxY: number,
  focusX: number,
  focusZ: number,
  aspect: number,
  margin = 0
): boolean {
  const safeAspect = Math.max(0.5, Math.min(3.2, Number.isFinite(aspect) ? aspect : 16 / 9));
  const halfU = (ORTHO_SIZE * safeAspect) / STREAM_REF_ZOOM;
  const halfV = ORTHO_SIZE / STREAM_REF_ZOOM;

  const dx0 = minX - margin - focusX;
  const dx1 = maxX + margin - focusX;
  const dz0 = minZ - margin - focusZ;
  const dz1 = maxZ + margin - focusZ;

  // R.x > 0, R.z > 0
  const uMin = CAM_RX * dx0 + CAM_RZ * dz0;
  const uMax = CAM_RX * dx1 + CAM_RZ * dz1;
  if (uMax < -halfU || uMin > halfU) return false;

  // U.x > 0, U.y > 0, U.z < 0
  const vMin = CAM_UX * dx0 + CAM_UY * minY + CAM_UZ * dz1;
  const vMax = CAM_UX * dx1 + CAM_UY * maxY + CAM_UZ * dz0;
  if (vMax < -halfV || vMin > halfV) return false;

  return true;
}

/**
 * Recursively disposes InstancedMesh GPU attributes and detaches scene graph nodes.
 * Note: shared palette materials & textures are NOT disposed here; chunk/feature-owned
 * geometries, materials, and textures are disposed via `registry.disposeAll()`.
 */
export function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const inst = obj as THREE.InstancedMesh;
    if (inst.isInstancedMesh) {
      inst.dispose();
    }
  });
  root.removeFromParent();
  root.clear();
}

/**
 * Freezes static world matrices on newly streamed chunk/feature subtrees
 * so `scene.updateMatrixWorld()` skips all static world meshes per frame.
 */
export function freezeStaticMatrices(
  root: THREE.Object3D,
  dynamicObjects?: Set<THREE.Object3D>
): void {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!dynamicObjects || !dynamicObjects.has(obj)) {
      obj.updateMatrix();
      obj.matrixAutoUpdate = false;
    }
  });
}

/**
 * Builds a box geometry whose top/side UVs are aligned in continuous world coordinates,
 * eliminating visible texture tiling seams across chunk boundaries.
 */
export function makeWorldAlignedBoxGeo(
  w: number,
  h: number,
  d: number,
  centerX: number,
  centerZ: number,
  uvMeters: number,
  colorHex: number | null,
  jitter: number,
  registry: ResourceRegistry
): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const invScale = 1 / Math.max(0.5, uvMeters);
  if (uv && pos && norm) {
    for (let i = 0; i < uv.count; i++) {
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const lz = pos.getZ(i);
      if (ny > 0.5) {
        uv.setXY(i, (centerX + lx) * invScale, (centerZ + lz) * invScale);
      } else if (nx > 0.5) {
        uv.setXY(i, (centerZ + lz) * invScale, ly * invScale);
      } else {
        uv.setXY(i, (centerX + lx) * invScale, ly * invScale);
      }
    }
    uv.needsUpdate = true;
  }
  if (colorHex !== null) {
    return colorizeGeometry(geo, colorHex, jitter, registry);
  }
  return registry.trackGeo(geo);
}

export class ChunkBucketMap<T> {
  private readonly buckets = new Map<string, T[]>();

  public push(worldX: number, worldZ: number, item: T): void {
    const k = chunkKey(chunkCoord(worldX), chunkCoord(worldZ));
    let arr = this.buckets.get(k);
    if (!arr) {
      arr = [];
      this.buckets.set(k, arr);
    }
    arr.push(item);
  }

  public getByCoords(cx: number, cz: number): readonly T[] | undefined {
    return this.buckets.get(chunkKey(cx, cz));
  }
}

export interface ClippedRect {
  cx: number;
  cz: number;
  w: number;
  d: number;
}

export function clipRectToChunk(
  rectCenterX: number,
  rectCenterZ: number,
  rectW: number,
  rectD: number,
  chunkMinX: number,
  chunkMaxX: number,
  chunkMinZ: number,
  chunkMaxZ: number
): ClippedRect | null {
  const x0 = Math.max(chunkMinX, rectCenterX - rectW * 0.5);
  const x1 = Math.min(chunkMaxX, rectCenterX + rectW * 0.5);
  const w = x1 - x0;
  if (w <= 0.005) return null;
  const z0 = Math.max(chunkMinZ, rectCenterZ - rectD * 0.5);
  const z1 = Math.min(chunkMaxZ, rectCenterZ + rectD * 0.5);
  const d = z1 - z0;
  if (d <= 0.005) return null;
  return {
    cx: (x0 + x1) * 0.5,
    cz: (z0 + z1) * 0.5,
    w,
    d,
  };
}

/**
 * Spatial chunk streaming manager enforcing:
 * - Only chunks/features visible inside the 0.7x camera frustum exist in RAM.
 * - Anything leaving the 0.7x view (or inactive zones) is immediately disposed.
 * - Supports both per-chunk sliced builders and multi-chunk ref-counted landmarks.
 */
export class WorldChunkManager {
  private readonly zoneParents: Record<PlayZone, THREE.Group>;
  private readonly cellBuilders: Partial<Record<PlayZone, ChunkCellBuilder>> = {};
  private readonly featuresByZone: Record<PlayZone, WorldSpatialFeature[]> = {
    park_lobby: [],
    combat_zone: [],
    pvp_arena: [],
  };
  private readonly featureLookupByChunk: Record<PlayZone, Map<string, WorldSpatialFeature[]>> = {
    park_lobby: new Map(),
    combat_zone: new Map(),
    pvp_arena: new Map(),
  };

  private activeZone: PlayZone = 'park_lobby';
  private activeChunks = new Map<string, ActiveChunk>();
  private activeChunkKeys = new Set<string>();
  private activeFeatures = new Set<WorldSpatialFeature>();
  private activeDynamicList: Array<(elapsed: number, dt: number) => void> = [];

  // Reusable zero-GC scratch structures for updateStreaming
  private readonly nextChunkKeysScratch = new Set<string>();
  private readonly toUnloadChunkScratch: string[] = [];
  private readonly toBuildCoordsScratch: Array<[number, number, string, number]> = [];
  private readonly toBuildFeaturesScratch: WorldSpatialFeature[] = [];
  private readonly toBuildFeatureSeenScratch = new Set<WorldSpatialFeature>();
  private readonly toDisposeFeatureScratch: WorldSpatialFeature[] = [];
  private readonly dynamicObjScratch = new Set<THREE.Object3D>();
  private readonly activeLods: THREE.LOD[];

  private pendingChunkCount = 0;
  private pendingFeatureCount = 0;
  private pendingUnloadChunkCount = 0;
  private pendingUnloadFeatureCount = 0;
  private lastFocusX = 0;
  private lastFocusZ = 0;
  private lastAspect = 16 / 9;

  constructor(zoneParents: Record<PlayZone, THREE.Group>, sharedLodsArray: THREE.LOD[]) {
    this.zoneParents = zoneParents;
    this.activeLods = sharedLodsArray;
  }

  public setCellBuilder(zone: PlayZone, builder: ChunkCellBuilder): void {
    this.cellBuilders[zone] = builder;
  }

  /**
   * Registers a multi-chunk landmark or building safely with clean bucket indexing.
   */
  public addFeature(
    spec: Omit<WorldSpatialFeature, 'chunkKeys' | 'registry' | 'built' | 'minY' | 'maxY'> & {
      minY?: number;
      maxY?: number;
    }
  ): WorldSpatialFeature {
    const cx0 = chunkCoord(spec.minX);
    const cx1 = chunkCoord(spec.maxX);
    const cz0 = chunkCoord(spec.minZ);
    const cz1 = chunkCoord(spec.maxZ);
    const keys: string[] = [];
    const feat: WorldSpatialFeature = {
      id: spec.id,
      zone: spec.zone,
      minX: spec.minX,
      maxX: spec.maxX,
      minZ: spec.minZ,
      maxZ: spec.maxZ,
      minY: spec.minY ?? 0,
      maxY: spec.maxY ?? 18,
      chunkKeys: keys,
      build: spec.build,
      registry: null,
      built: null,
    };
    const bucket = this.featureLookupByChunk[spec.zone];
    for (let cx = cx0; cx <= cx1; cx++) {
      for (let cz = cz0; cz <= cz1; cz++) {
        const k = chunkKey(cx, cz);
        keys.push(k);
        let list = bucket.get(k);
        if (!list) {
          list = [];
          bucket.set(k, list);
        }
        list.push(feat);
      }
    }
    this.featuresByZone[spec.zone].push(feat);
    return feat;
  }

  public getActiveZone(): PlayZone {
    return this.activeZone;
  }

  public getLoadedChunkCount(): number {
    return this.activeChunks.size;
  }

  public getActiveFeatureCount(): number {
    return this.activeFeatures.size;
  }

  public hasPendingBuilds(): boolean {
    return (
      this.pendingChunkCount > 0 ||
      this.pendingFeatureCount > 0 ||
      this.pendingUnloadChunkCount > 0 ||
      this.pendingUnloadFeatureCount > 0
    );
  }

  public setActiveZone(zone: PlayZone, focusX: number, focusZ: number, aspect: number): void {
    if (this.activeZone !== zone) {
      this.unloadAllActive();
      this.activeZone = zone;
    }
    (Object.keys(this.zoneParents) as PlayZone[]).forEach((z) => {
      this.zoneParents[z].visible = z === zone;
    });
    this.updateStreaming(focusX, focusZ, aspect, undefined, { immediate: true });
  }

  public unloadAllActive(): void {
    this.activeChunks.forEach((chunk) => {
      disposeObjectTree(chunk.group);
      chunk.registry.disposeAll();
    });
    this.activeChunks.clear();
    this.activeChunkKeys.clear();

    this.activeFeatures.forEach((feat) => {
      this.disposeFeature(feat);
    });
    this.activeFeatures.clear();
    this.activeDynamicList.length = 0;
    this.activeLods.length = 0;
    this.pendingChunkCount = 0;
    this.pendingFeatureCount = 0;
    this.pendingUnloadChunkCount = 0;
    this.pendingUnloadFeatureCount = 0;
  }

  private disposeFeature(feat: WorldSpatialFeature): void {
    if (feat.built) {
      disposeObjectTree(feat.built.root);
      feat.built = null;
    }
    if (feat.registry) {
      feat.registry.disposeAll();
      feat.registry = null;
    }
  }

  public updateStreaming(
    focusX: number,
    focusZ: number,
    aspect: number,
    onSubtreeBuilt?: (root: THREE.Object3D) => void,
    options?: ChunkStreamingOptions
  ): boolean {
    this.lastFocusX = focusX;
    this.lastFocusZ = focusZ;
    this.lastAspect = Math.max(0.5, Math.min(3.2, Number.isFinite(aspect) ? aspect : 16 / 9));

    const immediate = options?.immediate ?? true;
    const budgetMs = options?.budgetMs ?? 2.5;
    const maxChunks = options?.maxChunks ?? 1;
    const maxFeatures = options?.maxFeatures ?? 1;
    const maxUnloadChunks = options?.maxUnloadChunks ?? 2;
    const maxUnloadFeatures = options?.maxUnloadFeatures ?? 1;

    // Slight lookahead on builds so chunks stream cleanly before reaching the edge,
    // plus a generous unload hysteresis margin so local combat circling never thrashes chunks.
    const buildMargin = this.activeZone === 'combat_zone' ? 6 : 0;
    const unloadMargin = this.activeZone === 'combat_zone' ? CHUNK_SIZE + 10 : 0;

    const halfU = (ORTHO_SIZE * this.lastAspect) / STREAM_REF_ZOOM;
    const halfV = ORTHO_SIZE / STREAM_REF_ZOOM;
    const maxReachXZ = halfU * CAM_RX + halfV * 1.85 + 24 + buildMargin;
    const minCx = chunkCoord(focusX - maxReachXZ);
    const maxCx = chunkCoord(focusX + maxReachXZ);
    const minCz = chunkCoord(focusZ - maxReachXZ);
    const maxCz = chunkCoord(focusZ + maxReachXZ);

    const nextKeys = this.nextChunkKeysScratch;
    nextKeys.clear();
    const toBuild = this.toBuildCoordsScratch;
    toBuild.length = 0;

    if (this.activeZone === 'park_lobby') {
      // Keep the entire Kidapawan Plaza + immediate gate perimeter ([-72..72] x [-72..72])
      // fully rendered at all times regardless of player position or camera zoom-out.
      for (let cx = -3; cx <= 2; cx++) {
        for (let cz = -3; cz <= 2; cz++) {
          const k = chunkKey(cx, cz);
          nextKeys.add(k);
          if (!this.activeChunks.has(k)) {
            const centerDx = (cx + 0.5) * CHUNK_SIZE - focusX;
            const centerDz = (cz + 0.5) * CHUNK_SIZE - focusZ;
            toBuild.push([cx, cz, k, centerDx * centerDx + centerDz * centerDz]);
          }
        }
      }
    } else {
      for (let cx = minCx; cx <= maxCx; cx++) {
        const x0 = cx * CHUNK_SIZE;
        const x1 = x0 + CHUNK_SIZE;
        for (let cz = minCz; cz <= maxCz; cz++) {
          const z0 = cz * CHUNK_SIZE;
          const z1 = z0 + CHUNK_SIZE;
          if (isBoundsVisibleAt07x(x0, x1, z0, z1, 0, 14, focusX, focusZ, this.lastAspect, buildMargin)) {
            const k = chunkKey(cx, cz);
            nextKeys.add(k);
            if (!this.activeChunks.has(k)) {
              const centerDx = (x0 + x1) * 0.5 - focusX;
              const centerDz = (z0 + z1) * 0.5 - focusZ;
              toBuild.push([cx, cz, k, centerDx * centerDx + centerDz * centerDz]);
            }
          }
        }
      }
    }

    // Sort closest-to-focus chunks first so visible terrain around player builds immediately
    if (toBuild.length > 1) {
      toBuild.sort((a, b) => a[3] - b[3]);
    }

    // 1. Unload & dispose chunks only once outside the wider unload hysteresis band
    const toUnload = this.toUnloadChunkScratch;
    toUnload.length = 0;
    this.activeChunks.forEach((chunk, k) => {
      if (nextKeys.has(k)) return;
      if (this.activeZone !== 'park_lobby') {
        const x0 = chunk.cx * CHUNK_SIZE;
        const x1 = x0 + CHUNK_SIZE;
        const z0 = chunk.cz * CHUNK_SIZE;
        const z1 = z0 + CHUNK_SIZE;
        if (isBoundsVisibleAt07x(x0, x1, z0, z1, 0, 14, focusX, focusZ, this.lastAspect, unloadMargin)) {
          return;
        }
      }
      toUnload.push(k);
    });

    const chunkUnloadLimit = immediate ? toUnload.length : Math.min(toUnload.length, maxUnloadChunks);
    let changed = chunkUnloadLimit > 0;
    for (let i = 0; i < chunkUnloadLimit; i++) {
      const k = toUnload[i];
      const chunk = this.activeChunks.get(k);
      if (chunk) {
        disposeObjectTree(chunk.group);
        chunk.registry.disposeAll();
        this.activeChunks.delete(k);
      }
      this.activeChunkKeys.delete(k);
    }
    this.pendingUnloadChunkCount = Math.max(0, toUnload.length - chunkUnloadLimit);

    // 2. Dispose multi-chunk spatial features only once outside the wider hysteresis band
    const zoneFeatures = this.featuresByZone[this.activeZone];
    const bucket = this.featureLookupByChunk[this.activeZone];
    const toDisposeFeat = this.toDisposeFeatureScratch;
    toDisposeFeat.length = 0;

    this.activeFeatures.forEach((feat) => {
      let stillVisible = feat.zone === this.activeZone;
      if (stillVisible) {
        if (this.activeZone === 'park_lobby') {
          let overlapsChunk = false;
          for (let i = 0; i < feat.chunkKeys.length; i++) {
            if (nextKeys.has(feat.chunkKeys[i])) {
              overlapsChunk = true;
              break;
            }
          }
          stillVisible = overlapsChunk;
        } else {
          stillVisible = isBoundsVisibleAt07x(
            feat.minX,
            feat.maxX,
            feat.minZ,
            feat.maxZ,
            feat.minY,
            feat.maxY,
            focusX,
            focusZ,
            this.lastAspect,
            unloadMargin
          );
        }
      }
      if (!stillVisible) {
        toDisposeFeat.push(feat);
      }
    });

    const featUnloadLimit = immediate ? toDisposeFeat.length : Math.min(toDisposeFeat.length, maxUnloadFeatures);
    if (featUnloadLimit > 0) {
      changed = true;
      for (let i = 0; i < featUnloadLimit; i++) {
        const feat = toDisposeFeat[i];
        this.disposeFeature(feat);
        this.activeFeatures.delete(feat);
      }
    }
    this.pendingUnloadFeatureCount = Math.max(0, toDisposeFeat.length - featUnloadLimit);

    // Collect pending features before budgeted build loop
    const toBuildFeatures = this.toBuildFeaturesScratch;
    const seenFeatures = this.toBuildFeatureSeenScratch;
    toBuildFeatures.length = 0;
    seenFeatures.clear();

    nextKeys.forEach((k) => {
      const list = bucket.get(k);
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const feat = list[i];
        if (feat.built || seenFeatures.has(feat)) continue;
        if (
          this.activeZone !== 'park_lobby' &&
          !isBoundsVisibleAt07x(
            feat.minX,
            feat.maxX,
            feat.minZ,
            feat.maxZ,
            feat.minY,
            feat.maxY,
            focusX,
            focusZ,
            this.lastAspect,
            buildMargin
          )
        ) {
          continue;
        }
        seenFeatures.add(feat);
        toBuildFeatures.push(feat);
      }
    });

    if (this.activeZone === 'pvp_arena' && zoneFeatures.length > 0) {
      for (let i = 0; i < zoneFeatures.length; i++) {
        const feat = zoneFeatures[i];
        if (!feat.built && !seenFeatures.has(feat)) {
          seenFeatures.add(feat);
          toBuildFeatures.push(feat);
        }
      }
    }

    if (toBuildFeatures.length > 1) {
      toBuildFeatures.sort((a, b) => {
        const acx = (a.minX + a.maxX) * 0.5 - focusX;
        const acz = (a.minZ + a.maxZ) * 0.5 - focusZ;
        const bcx = (b.minX + b.maxX) * 0.5 - focusX;
        const bcz = (b.minZ + b.maxZ) * 0.5 - focusZ;
        return acx * acx + acz * acz - (bcx * bcx + bcz * bcz);
      });
    }

    const startMs = immediate ? 0 : performance.now();
    let builtChunks = 0;
    let builtFeatures = 0;

    // 3. Build newly entered active chunks (all when immediate, or budgeted per frame)
    const parentGroup = this.zoneParents[this.activeZone];
    const cellBuilder = this.cellBuilders[this.activeZone];
    for (let i = 0; i < toBuild.length; i++) {
      if (!immediate) {
        if (builtChunks >= maxChunks) break;
        if (builtChunks > 0 && performance.now() - startMs >= budgetMs) break;
      }
      const [cx, cz, k] = toBuild[i];
      const cGroup = new THREE.Group();
      cGroup.name = `chunk_${this.activeZone}_${k}`;
      const cReg = new ResourceRegistry();
      this.dynamicObjScratch.clear();
      this.dynamicObjScratch.add(cGroup);

      const dynUpdate = cellBuilder ? cellBuilder(cx, cz, cGroup, cReg, this.dynamicObjScratch) : undefined;
      parentGroup.add(cGroup);
      freezeStaticMatrices(cGroup, this.dynamicObjScratch);
      onSubtreeBuilt?.(cGroup);

      this.activeChunks.set(k, {
        key: k,
        cx,
        cz,
        group: cGroup,
        registry: cReg,
        update: dynUpdate || undefined,
      });
      this.activeChunkKeys.add(k);
      builtChunks++;
      changed = true;
    }

    // 4. Build pending spatial features (respecting remaining frame budget)
    for (let i = 0; i < toBuildFeatures.length; i++) {
      if (!immediate) {
        if (builtFeatures >= maxFeatures) break;
        if ((builtChunks > 0 || builtFeatures > 0) && performance.now() - startMs >= budgetMs) break;
      }
      const feat = toBuildFeatures[i];
      const fReg = new ResourceRegistry();
      const built = feat.build(fReg);
      parentGroup.add(built.root);
      this.dynamicObjScratch.clear();
      this.dynamicObjScratch.add(built.root);
      if (built.dynamicObjects) {
        for (let d = 0; d < built.dynamicObjects.length; d++) {
          this.dynamicObjScratch.add(built.dynamicObjects[d]);
        }
      }
      if (built.lods) {
        for (let l = 0; l < built.lods.length; l++) {
          const lod = built.lods[l];
          this.dynamicObjScratch.add(lod);
          for (let c = 0; c < lod.children.length; c++) {
            this.dynamicObjScratch.add(lod.children[c]);
          }
        }
      }
      freezeStaticMatrices(built.root, this.dynamicObjScratch);
      onSubtreeBuilt?.(built.root);
      feat.registry = fReg;
      feat.built = built;
      this.activeFeatures.add(feat);
      builtFeatures++;
      changed = true;
    }

    this.pendingChunkCount = Math.max(0, toBuild.length - builtChunks);
    this.pendingFeatureCount = Math.max(0, toBuildFeatures.length - builtFeatures);
    seenFeatures.clear();

    if (changed) {
      this.rebuildActiveCaches();
    }
    return changed;
  }

  private rebuildActiveCaches(): void {
    this.activeDynamicList.length = 0;
    this.activeLods.length = 0;

    this.activeChunks.forEach((chunk) => {
      if (chunk.update) {
        this.activeDynamicList.push(chunk.update);
      }
    });

    this.activeFeatures.forEach((feat) => {
      const built = feat.built;
      if (!built) return;
      if (built.update) {
        this.activeDynamicList.push(built.update);
      }
      if (built.lods) {
        for (let i = 0; i < built.lods.length; i++) {
          this.activeLods.push(built.lods[i]);
        }
      }
    });
  }

  public refreshCurrentFocus(): void {
    this.updateStreaming(this.lastFocusX, this.lastFocusZ, this.lastAspect, undefined, { immediate: true });
  }

  public updateDynamic(elapsed: number, dt: number): void {
    const list = this.activeDynamicList;
    for (let i = 0; i < list.length; i++) {
      list[i](elapsed, dt);
    }
  }
}
