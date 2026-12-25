import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { PlayZone, ORTHO_SIZE, ISO_OFFSET_VEC } from './constants';
import { ResourceRegistry } from './materials';

export const CHUNK_SIZE = 24;
export const STREAM_REF_ZOOM = 0.7;

const CAM_RX = Math.SQRT1_2;
const CAM_RZ = Math.SQRT1_2;
const INV_SQRT6 = 1 / Math.sqrt(6);
const CAM_UX = INV_SQRT6;
const CAM_UY = 2 * INV_SQRT6;
const CAM_UZ = -INV_SQRT6;

void ISO_OFFSET_VEC;

export interface ChunkFeatureBuildResult {
  root: any;
  lods?: any[];
  dynamicObjects?: any[];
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
  chunkGroup: TransformNode,
  chunkRegistry: ResourceRegistry,
  dynamicObjects: Set<TransformNode>
) => ((elapsed: number, dt: number) => void) | void;

interface ActiveChunk {
  key: string;
  cx: number;
  cz: number;
  group: TransformNode;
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

  const uMin = CAM_RX * dx0 + CAM_RZ * dz0;
  const uMax = CAM_RX * dx1 + CAM_RZ * dz1;
  if (uMax < -halfU || uMin > halfU) return false;

  const vMin = CAM_UX * dx0 + CAM_UY * minY + CAM_UZ * dz1;
  const vMax = CAM_UX * dx1 + CAM_UY * maxY + CAM_UZ * dz0;
  if (vMax < -halfV || vMin > halfV) return false;

  return true;
}

export function disposeObjectTree(root: any): void {
  if (!root) return;
  root.dispose?.(false, true);
}

export function freezeStaticMatrices(root: any, dynamicObjects?: Set<any>): void {
  root.computeWorldMatrix?.(true);
  root.traverse?.((obj: any) => {
    if (!dynamicObjects || !dynamicObjects.has(obj)) {
      if (obj.freezeWorldMatrix) {
        obj.freezeWorldMatrix();
      }
    }
  });
}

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
): Mesh {
  void centerX;
  void centerZ;
  void uvMeters;
  void colorHex;
  void jitter;
  void registry;
  const box = MeshBuilder.CreateBox('worldAlignedBox', { width: w, height: h, depth: d }, null);
  return box;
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

export class WorldChunkManager {
  private readonly zoneParents: Record<PlayZone, TransformNode>;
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

  private readonly nextChunkKeysScratch = new Set<string>();
  private readonly toUnloadChunkScratch: string[] = [];
  private readonly toBuildCoordsScratch: Array<[number, number, string, number]> = [];
  private readonly toBuildFeaturesScratch: WorldSpatialFeature[] = [];
  private readonly toBuildFeatureSeenScratch = new Set<WorldSpatialFeature>();
  private readonly toDisposeFeatureScratch: WorldSpatialFeature[] = [];
  private readonly dynamicObjScratch = new Set<any>();
  private readonly activeLods: any[];

  private pendingChunkCount = 0;
  private pendingFeatureCount = 0;
  private pendingUnloadChunkCount = 0;
  private pendingUnloadFeatureCount = 0;
  private lastFocusX = 0;
  private lastFocusZ = 0;
  private lastAspect = 16 / 9;

  constructor(zoneParents: Record<PlayZone, TransformNode>, sharedLodsArray: any[]) {
    this.zoneParents = zoneParents;
    this.activeLods = sharedLodsArray;
  }

  public setCellBuilder(zone: PlayZone, builder: ChunkCellBuilder): void {
    this.cellBuilders[zone] = builder;
  }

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
      const parent = this.zoneParents[z];
      if (parent) parent.setEnabled(z === zone);
    });
    this.updateStreaming(focusX, focusZ, aspect, undefined, { immediate: true });
  }

  public unloadAllActive(): void {
    this.activeChunks.forEach((chunk) => {
      disposeObjectTree(chunk.group);
      chunk.registry?.disposeAll?.();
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
      feat.registry.disposeAll?.();
      feat.registry = null;
    }
  }

  public updateStreaming(
    focusX: number,
    focusZ: number,
    aspect: number,
    onSubtreeBuilt?: (root: any) => void,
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

    if (toBuild.length > 1) {
      toBuild.sort((a, b) => a[3] - b[3]);
    }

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
        chunk.registry?.disposeAll?.();
        this.activeChunks.delete(k);
      }
      this.activeChunkKeys.delete(k);
    }
    this.pendingUnloadChunkCount = Math.max(0, toUnload.length - chunkUnloadLimit);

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

    const startMs = immediate ? 0 : performance.now();
    let builtChunks = 0;
    let builtFeatures = 0;

    const parentGroup = this.zoneParents[this.activeZone];
    const cellBuilder = this.cellBuilders[this.activeZone];
    for (let i = 0; i < toBuild.length; i++) {
      if (!immediate) {
        if (builtChunks >= maxChunks) break;
        if (builtChunks > 0 && performance.now() - startMs >= budgetMs) break;
      }
      const [cx, cz, k] = toBuild[i];
      const cGroup = new TransformNode(`chunk_${this.activeZone}_${k}`, parentGroup.getScene());
      cGroup.parent = parentGroup;
      const cReg = new ResourceRegistry();
      this.dynamicObjScratch.clear();
      this.dynamicObjScratch.add(cGroup);

      const dynUpdate = cellBuilder ? cellBuilder(cx, cz, cGroup, cReg, this.dynamicObjScratch) : undefined;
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

    for (let i = 0; i < toBuildFeatures.length; i++) {
      if (!immediate) {
        if (builtFeatures >= maxFeatures) break;
        if ((builtChunks > 0 || builtFeatures > 0) && performance.now() - startMs >= budgetMs) break;
      }
      const feat = toBuildFeatures[i];
      const fReg = new ResourceRegistry();
      const built = feat.build(fReg);
      if (built.root) {
        if (built.root.parent !== parentGroup) {
          built.root.parent = parentGroup;
        }
      }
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
