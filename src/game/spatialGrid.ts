import * as THREE from './three-shim';
import { OrientedCollider, WORLD_BOUNDS } from './constants';
import { fastDistSq2D, wasmKernels } from './wasmKernels';

export { fastDistSq2D };
export type DistSq2DFn = (dx: number, dz: number) => number;

/**
 * Zero-GC 2D Spatial Hash Grid using typed-array intrusive linked lists.
 * Eliminates O(n^2) entity separation, O(P*Z) projectile scans, and O(n) AoE searches.
 */
export class SpatialHashGrid<T> {
  private readonly minX: number;
  private readonly minZ: number;
  private readonly invCellSize: number;
  private readonly cols: number;
  private readonly rows: number;

  private readonly cellHead: Int32Array;
  private readonly touchedCells: Int32Array;
  private touchedCount = 0;

  private nextIdx: Int32Array;
  private itemX: Float32Array;
  private itemZ: Float32Array;
  private items: Array<T | undefined>;
  private count = 0;
  private capacity: number;

  constructor(
    cellSize = 8,
    minX = WORLD_BOUNDS.minX - 16,
    maxX = WORLD_BOUNDS.maxX + 16,
    minZ = WORLD_BOUNDS.minZ - 16,
    maxZ = WORLD_BOUNDS.maxZ + 16,
    initialCapacity = 128
  ) {
    this.minX = minX;
    this.minZ = minZ;
    this.invCellSize = 1 / cellSize;
    this.cols = Math.max(1, Math.ceil((maxX - minX) * this.invCellSize));
    this.rows = Math.max(1, Math.ceil((maxZ - minZ) * this.invCellSize));

    const totalCells = this.cols * this.rows;
    this.cellHead = new Int32Array(totalCells);
    this.cellHead.fill(-1);
    this.touchedCells = new Int32Array(totalCells);

    this.capacity = initialCapacity;
    this.nextIdx = new Int32Array(initialCapacity);
    this.itemX = new Float32Array(initialCapacity);
    this.itemZ = new Float32Array(initialCapacity);
    this.items = new Array<T | undefined>(initialCapacity);
  }

  private grow(): void {
    const nextCap = this.capacity * 2;
    const nextLinks = new Int32Array(nextCap);
    nextLinks.set(this.nextIdx);
    this.nextIdx = nextLinks;

    const nextX = new Float32Array(nextCap);
    nextX.set(this.itemX);
    this.itemX = nextX;

    const nextZ = new Float32Array(nextCap);
    nextZ.set(this.itemZ);
    this.itemZ = nextZ;

    this.items.length = nextCap;
    this.capacity = nextCap;
  }

  public clear(): void {
    for (let i = 0; i < this.touchedCount; i++) {
      this.cellHead[this.touchedCells[i]] = -1;
    }
    for (let i = 0; i < this.count; i++) {
      this.items[i] = undefined;
    }
    this.touchedCount = 0;
    this.count = 0;
  }

  private toCol(x: number): number {
    const c = Math.floor((x - this.minX) * this.invCellSize);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  private toRow(z: number): number {
    const r = Math.floor((z - this.minZ) * this.invCellSize);
    return r < 0 ? 0 : r >= this.rows ? this.rows - 1 : r;
  }

  public insert(item: T, x: number, z: number): void {
    if (this.count >= this.capacity) {
      this.grow();
    }
    const idx = this.count++;
    const cell = this.toRow(z) * this.cols + this.toCol(x);
    const prevHead = this.cellHead[cell];
    if (prevHead === -1) {
      this.touchedCells[this.touchedCount++] = cell;
    }
    this.items[idx] = item;
    this.itemX[idx] = x;
    this.itemZ[idx] = z;
    this.nextIdx[idx] = prevHead;
    this.cellHead[cell] = idx;
  }

  /**
   * Appends all items within `radius` of `(x, z)` into `out` (clearing `out` first).
   * Zero heap allocations when caller reuses `out`.
   */
  public queryRadius(x: number, z: number, radius: number, out: T[]): number {
    out.length = 0;
    if (this.count === 0) return 0;

    const minC = this.toCol(x - radius);
    const maxC = this.toCol(x + radius);
    const minR = this.toRow(z - radius);
    const maxR = this.toRow(z + radius);
    const rSq = radius * radius;

    for (let r = minR; r <= maxR; r++) {
      const rowOffset = r * this.cols;
      for (let c = minC; c <= maxC; c++) {
        let idx = this.cellHead[rowOffset + c];
        while (idx !== -1) {
          const dx = this.itemX[idx] - x;
          const dz = this.itemZ[idx] - z;
          if (dx * dx + dz * dz <= rSq) {
            out.push(this.items[idx] as T);
          }
          idx = this.nextIdx[idx];
        }
      }
    }
    return out.length;
  }
}

interface PreparedCollider {
  cx: number;
  cz: number;
  halfW: number;
  halfD: number;
  rotated: boolean;
  phaseable: boolean;
  cosY: number;
  sinY: number;
  aabbHalfX: number;
  aabbHalfZ: number;
}

/**
 * Static 2D Spatial Grid for Oriented Bounding Box (OBB) building/prop colliders.
 * Precomputes trig (`cosY`, `sinY`) and AABB envelopes at world build time so 60Hz
 * collision resolution tests only 0-4 nearby boxes instead of all ~100 city colliders.
 */
export class StaticColliderGrid {
  private readonly minX: number;
  private readonly minZ: number;
  private readonly cellSize: number;
  private readonly invCellSize: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly colliders: PreparedCollider[];
  private readonly buckets: Int32Array[];
  private readonly visitStamp: Int32Array;
  private currentStamp = 1;

  constructor(
    rawColliders: OrientedCollider[],
    cellSize = 16,
    minX = WORLD_BOUNDS.minX - 16,
    maxX = WORLD_BOUNDS.maxX + 16,
    minZ = WORLD_BOUNDS.minZ - 16,
    maxZ = WORLD_BOUNDS.maxZ + 16
  ) {
    this.minX = minX;
    this.minZ = minZ;
    this.cellSize = cellSize;
    this.invCellSize = 1 / cellSize;
    this.cols = Math.max(1, Math.ceil((maxX - minX) * this.invCellSize));
    this.rows = Math.max(1, Math.ceil((maxZ - minZ) * this.invCellSize));

    const tempBuckets: number[][] = Array.from({ length: this.cols * this.rows }, () => []);
    this.colliders = new Array<PreparedCollider>(rawColliders.length);

    for (let i = 0; i < rawColliders.length; i++) {
      const raw = rawColliders[i];
      const rotated = raw.yawRad !== 0;
      const cosY = rotated ? Math.cos(raw.yawRad) : 1;
      const sinY = rotated ? Math.sin(raw.yawRad) : 0;
      const absCos = Math.abs(cosY);
      const absSin = Math.abs(sinY);
      const aabbHalfX = rotated ? raw.halfW * absCos + raw.halfD * absSin : raw.halfW;
      const aabbHalfZ = rotated ? raw.halfW * absSin + raw.halfD * absCos : raw.halfD;

      this.colliders[i] = {
        cx: raw.cx,
        cz: raw.cz,
        halfW: raw.halfW,
        halfD: raw.halfD,
        rotated,
        phaseable: Boolean(raw.phaseable),
        cosY,
        sinY,
        aabbHalfX,
        aabbHalfZ,
      };

      const minC = this.toCol(raw.cx - aabbHalfX);
      const maxC = this.toCol(raw.cx + aabbHalfX);
      const minR = this.toRow(raw.cz - aabbHalfZ);
      const maxR = this.toRow(raw.cz + aabbHalfZ);

      for (let r = minR; r <= maxR; r++) {
        const rowOffset = r * this.cols;
        for (let c = minC; c <= maxC; c++) {
          tempBuckets[rowOffset + c].push(i);
        }
      }
    }

    this.buckets = tempBuckets.map((b) => Int32Array.from(b));
    this.visitStamp = new Int32Array(rawColliders.length);
  }

  private toCol(x: number): number {
    const c = Math.floor((x - this.minX) * this.invCellSize);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  private toRow(z: number): number {
    const r = Math.floor((z - this.minZ) * this.invCellSize);
    return r < 0 ? 0 : r >= this.rows ? this.rows - 1 : r;
  }

  /**
   * Uploads precomputed OBB colliders into shared WASM linear memory and rebuilds
   * the WASM spatial hash buckets for zero-copy 60Hz collision resolution.
   */
  public uploadToWasm(): void {
    const n = Math.min(this.colliders.length, wasmKernels.maxColliders);
    const {
      colCx,
      colCz,
      colHalfW,
      colHalfD,
      colCosY,
      colSinY,
      colAabbHx,
      colAabbHz,
      colRotated,
      colPhaseable,
    } = wasmKernels;
    for (let i = 0; i < n; i++) {
      const box = this.colliders[i];
      colCx[i] = box.cx;
      colCz[i] = box.cz;
      colHalfW[i] = box.halfW;
      colHalfD[i] = box.halfD;
      colCosY[i] = box.cosY;
      colSinY[i] = box.sinY;
      colAabbHx[i] = box.aabbHalfX;
      colAabbHz[i] = box.aabbHalfZ;
      colRotated[i] = box.rotated ? 1 : 0;
      colPhaseable[i] = box.phaseable ? 1 : 0;
    }
    wasmKernels.rebuildColliderGrid(n, this.cellSize, this.minX, this.minZ, this.cols, this.rows);
  }

  public resolveCircle(pos: THREE.Vector3, radius: number): void {
    pos.x = THREE.MathUtils.clamp(pos.x, WORLD_BOUNDS.minX + radius, WORLD_BOUNDS.maxX - radius);
    pos.z = THREE.MathUtils.clamp(pos.z, WORLD_BOUNDS.minZ + radius, WORLD_BOUNDS.maxZ - radius);

    if (this.colliders.length === 0) return;

    const minC = this.toCol(pos.x - radius - 0.5);
    const maxC = this.toCol(pos.x + radius + 0.5);
    const minR = this.toRow(pos.z - radius - 0.5);
    const maxR = this.toRow(pos.z + radius + 0.5);
    const rSq = radius * radius;

    let stamp = ++this.currentStamp;
    if (stamp >= 0x7ffffff0) {
      this.visitStamp.fill(0);
      stamp = this.currentStamp = 1;
    }

    for (let r = minR; r <= maxR; r++) {
      const rowOffset = r * this.cols;
      for (let c = minC; c <= maxC; c++) {
        const bucket = this.buckets[rowOffset + c];
        for (let k = 0; k < bucket.length; k++) {
          const idx = bucket[k];
          if (this.visitStamp[idx] === stamp) continue;
          this.visitStamp[idx] = stamp;

          const box = this.colliders[idx];
          const dx = pos.x - box.cx;
          if (Math.abs(dx) >= box.aabbHalfX + radius) continue;
          const dz = pos.z - box.cz;
          if (Math.abs(dz) >= box.aabbHalfZ + radius) continue;

          if (!box.rotated) {
            const cx = Math.max(-box.halfW, Math.min(dx, box.halfW));
            const cz = Math.max(-box.halfD, Math.min(dz, box.halfD));
            const rx = dx - cx;
            const rz = dz - cz;
            const distSq = rx * rx + rz * rz;
            if (distSq < rSq) {
              const dist = Math.sqrt(distSq) || 0.001;
              const push = radius - dist;
              pos.x += (rx / dist) * push;
              pos.z += (rz / dist) * push;
            }
          } else {
            const lx = dx * box.cosY - dz * box.sinY;
            const lz = dx * box.sinY + dz * box.cosY;
            const cx = Math.max(-box.halfW, Math.min(lx, box.halfW));
            const cz = Math.max(-box.halfD, Math.min(lz, box.halfD));
            const rx = lx - cx;
            const rz = lz - cz;
            const distSq = rx * rx + rz * rz;
            if (distSq < rSq) {
              const dist = Math.sqrt(distSq) || 0.001;
              const push = radius - dist;
              const plx = (rx / dist) * push;
              const plz = (rz / dist) * push;
              pos.x += plx * box.cosY + plz * box.sinY;
              pos.z += -plx * box.sinY + plz * box.cosY;
            }
          }
        }
      }
    }
  }
}
