import * as THREE from 'three';
import { applyRigRestPose, CharacterRig, HumanoidBoneName } from './characterRig';
import { AtlasRect, CHAR_UV_ATLAS } from './characterTextures';
import { MaterialPalette, ResourceRegistry } from './materials';

export type CharacterMatBucket = 'skin' | 'hair' | 'cloth' | 'leather' | 'armor' | 'trim';

export type LimbUvBand = 'upper' | 'fore' | 'hand' | 'thigh' | 'shin' | 'boot' | 'sole';

export interface BoneWeightEntry {
  bone: HumanoidBoneName;
  weight: number;
}

export interface SkinnedRingSpec {
  /** Center position in world/rig rest-pose space */
  center: [number, number, number];
  /** Local ring X radius and Z radius (or cross-section plane axes) */
  rx: number;
  rz: number;
  /** Optional custom ring basis axes (defaults to world X, Z) */
  axisX?: [number, number, number];
  axisZ?: [number, number, number];
  /** Optional normalized ring V coordinate inside the target UV atlas region */
  uvV?: number;
  /** Optional per-angle radius multipliers for anatomical sculpting */
  profileFn?: (theta: number) => number;
  /**
   * 3-loop joint rule: offset vertices along ring tangent/axis on inner vs outer bend side
   * (compresses inner-bend loop closer to joint hinge so limbs don't collapse on deformation).
   */
  bendShift?: {
    axis: [number, number, number];
    bendNormal: [number, number, number];
    innerOffset: number;
    outerOffset: number;
  };
  weights: BoneWeightEntry[];
}

interface UnifiedTriBuffer {
  positions: number[];
  uvs: number[];
  bucketIds: number[];
  skinIndices: number[];
  skinWeights: number[];
  triCount: number;
}

const BUCKET_TO_ID: Record<Exclude<CharacterMatBucket, 'trim'>, number> = {
  skin: 0,
  hair: 1,
  cloth: 2,
  leather: 3,
  armor: 4,
};

const CREASE_COS_BY_BUCKET_ID = [
  -0.65, // 0: skin (ultra-smooth faces & limbs so painted eyes/lips never facet)
  -0.25, // 1: hair
  -0.30, // 2: cloth
  0.15,  // 3: leather
  0.30,  // 4: armor
];

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _triN = new THREE.Vector3();
const _outwardHint = new THREE.Vector3();

function mapRectUV(rect: AtlasRect, uNorm: number, vNorm: number): [number, number] {
  const u = THREE.MathUtils.lerp(rect.u0, rect.u1, THREE.MathUtils.clamp(uNorm, 0.01, 0.99));
  const v = THREE.MathUtils.lerp(rect.v0, rect.v1, THREE.MathUtils.clamp(vNorm, 0.01, 0.99));
  return [u, v];
}

function limbBandToVRange(band: LimbUvBand): [number, number] {
  // Matches painted vertical bands in CHAR_UV_ATLAS.limbs (v = 1 is top, v = 0 is bottom)
  switch (band) {
    case 'upper':
    case 'thigh':
      return [0.82, 0.98];
    case 'fore':
      return [0.62, 0.78];
    case 'hand':
      return [0.48, 0.58];
    case 'shin':
      return [0.26, 0.44];
    case 'boot':
      return [0.12, 0.22];
    case 'sole':
      return [0.02, 0.08];
  }
}

/**
 * Low-Poly Indexed Character Mesh Builder:
 * - Emits a single unified indexed SkinnedMesh body (skin+hair+cloth+leather+armor) + optional emissive trim mesh.
 * - Keeps vertices smooth within skin/cloth/hair and splits hard edges ONLY across bucket seams (clothing/armor vs skin).
 * - Maps clean non-overlapping UV1 islands matching CHAR_UV_ATLAS for crisp painted faces, belts, and armor trim.
 */
export class CharacterTopologyBuilder {
  private readonly rig: CharacterRig;
  private readonly boneIndexMap = new Map<HumanoidBoneName, number>();
  private readonly bodyBuf: UnifiedTriBuffer = {
    positions: [],
    uvs: [],
    bucketIds: [],
    skinIndices: [],
    skinWeights: [],
    triCount: 0,
  };
  private readonly trimBuf: UnifiedTriBuffer = {
    positions: [],
    uvs: [],
    bucketIds: [],
    skinIndices: [],
    skinWeights: [],
    triCount: 0,
  };

  constructor(rig: CharacterRig) {
    this.rig = rig;
    this.rig.skeleton.bones.forEach((b, idx) => {
      this.boneIndexMap.set(b.name as HumanoidBoneName, idx);
    });
  }

  public getBoneWorldPos(boneName: HumanoidBoneName, localOffset: [number, number, number] = [0, 0, 0]): THREE.Vector3 {
    const b = this.rig.bones[boneName];
    const v = new THREE.Vector3(localOffset[0], localOffset[1], localOffset[2]);
    if (b) v.applyMatrix4(b.matrixWorld);
    return v;
  }

  public getBoneWorldDir(boneName: HumanoidBoneName, localDir: [number, number, number]): THREE.Vector3 {
    const b = this.rig.bones[boneName];
    const v = new THREE.Vector3(localDir[0], localDir[1], localDir[2]);
    if (b) {
      const m3 = new THREE.Matrix3().setFromMatrix4(b.matrixWorld);
      v.applyMatrix3(m3).normalize();
    }
    return v;
  }

  private resolveSkinTuple(entries: BoneWeightEntry[]): { idx: [number, number, number, number]; w: [number, number, number, number] } {
    const idx: [number, number, number, number] = [0, 0, 0, 0];
    const w: [number, number, number, number] = [0, 0, 0, 0];
    let sum = 0;
    const count = Math.min(4, entries.length);
    for (let i = 0; i < count; i++) {
      const bi = this.boneIndexMap.get(entries[i].bone) ?? 0;
      idx[i] = bi;
      w[i] = Math.max(0, entries[i].weight);
      sum += w[i];
    }
    if (sum > 0.0001) {
      for (let i = 0; i < 4; i++) w[i] /= sum;
    } else {
      w[0] = 1;
    }
    return { idx, w };
  }

  private pushTriUV(
    bucket: CharacterMatBucket,
    p0: [number, number, number],
    uv0: [number, number],
    w0: { idx: [number, number, number, number]; w: [number, number, number, number] },
    p1: [number, number, number],
    uv1: [number, number],
    w1: { idx: [number, number, number, number]; w: [number, number, number, number] },
    p2: [number, number, number],
    uv2: [number, number],
    w2: { idx: [number, number, number, number]; w: [number, number, number, number] }
  ): void {
    const buf = bucket === 'trim' ? this.trimBuf : this.bodyBuf;
    const bId = bucket === 'trim' ? 5 : BUCKET_TO_ID[bucket];
    buf.positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    buf.uvs.push(uv0[0], uv0[1], uv1[0], uv1[1], uv2[0], uv2[1]);
    buf.bucketIds.push(bId, bId, bId);
    buf.skinIndices.push(...w0.idx, ...w1.idx, ...w2.idx);
    buf.skinWeights.push(...w0.w, ...w1.w, ...w2.w);
    buf.triCount++;
  }

  private emitQuadOutwardUV(
    bucket: CharacterMatBucket,
    a: { pos: [number, number, number]; uv: [number, number]; skin: { idx: [number, number, number, number]; w: [number, number, number, number] } },
    b: { pos: [number, number, number]; uv: [number, number]; skin: { idx: [number, number, number, number]; w: [number, number, number, number] } },
    c: { pos: [number, number, number]; uv: [number, number]; skin: { idx: [number, number, number, number]; w: [number, number, number, number] } },
    d: { pos: [number, number, number]; uv: [number, number]; skin: { idx: [number, number, number, number]; w: [number, number, number, number] } },
    outwardOrigin: [number, number, number]
  ): void {
    _vA.set(a.pos[0], a.pos[1], a.pos[2]);
    _vB.set(b.pos[0], b.pos[1], b.pos[2]);
    _vC.set(c.pos[0], c.pos[1], c.pos[2]);
    _vD.set(d.pos[0], d.pos[1], d.pos[2]);
    _e1.subVectors(_vD, _vA);
    _e2.subVectors(_vB, _vA);
    _triN.crossVectors(_e1, _e2);
    _outwardHint.set(
      (a.pos[0] + b.pos[0] + c.pos[0] + d.pos[0]) * 0.25 - outwardOrigin[0],
      (a.pos[1] + b.pos[1] + c.pos[1] + d.pos[1]) * 0.25 - outwardOrigin[1],
      (a.pos[2] + b.pos[2] + c.pos[2] + d.pos[2]) * 0.25 - outwardOrigin[2]
    );

    if (_triN.dot(_outwardHint) >= 0) {
      this.pushTriUV(bucket, a.pos, a.uv, a.skin, d.pos, d.uv, d.skin, c.pos, c.uv, c.skin);
      this.pushTriUV(bucket, a.pos, a.uv, a.skin, c.pos, c.uv, c.skin, b.pos, b.uv, b.skin);
    } else {
      this.pushTriUV(bucket, a.pos, a.uv, a.skin, b.pos, b.uv, b.skin, c.pos, c.uv, c.skin);
      this.pushTriUV(bucket, a.pos, a.uv, a.skin, c.pos, c.uv, c.skin, d.pos, d.uv, d.skin);
    }
  }

  /**
   * Builds a clean watertight multi-loop tube with explicit UV region mapping.
   * Starts ring angle at -PI/2 (-Z back) so frontal UV wraps cleanly around +Z with zero seam smear.
   */
  public addSkinnedLoft(opts: {
    bucket: CharacterMatBucket;
    rings: SkinnedRingSpec[];
    radialSegs: number;
    uvRegion?: keyof typeof CHAR_UV_ATLAS;
    uvVRange?: [number, number];
    frontFocusedU?: boolean;
    capStart?: boolean;
    capEnd?: boolean;
  }): void {
    const {
      bucket,
      rings,
      radialSegs,
      uvRegion = bucket === 'hair' ? 'hair' : bucket === 'skin' ? 'face' : 'torso',
      uvVRange = [0.05, 0.95],
      frontFocusedU = false,
      capStart = true,
      capEnd = true,
    } = opts;
    if (rings.length < 2) return;

    const rect = CHAR_UV_ATLAS[uvRegion];
    const mapUFromIndex = (idxNorm: number): number => {
      if (!frontFocusedU) return idxNorm;
      // Allocate 76% of horizontal UV width to the front hemisphere (-90deg..+90deg around +Z)
      const s = idxNorm - 0.5;
      if (Math.abs(s) <= 0.25) {
        return 0.5 + (s / 0.25) * 0.38;
      }
      return s < 0
        ? 0.12 * ((s + 0.5) / 0.25)
        : 0.88 + 0.12 * ((s - 0.25) / 0.25);
    };

    const ringVerts: Array<
      Array<{
        pos: [number, number, number];
        uvStart: [number, number];
        uvEnd: [number, number];
        skin: { idx: [number, number, number, number]; w: [number, number, number, number] };
      }>
    > = [];

    for (let r = 0; r < rings.length; r++) {
      const spec = rings[r];
      const skin = this.resolveSkinTuple(spec.weights);
      const axX = spec.axisX ?? [1, 0, 0];
      const axZ = spec.axisZ ?? [0, 0, 1];
      const vNorm =
        spec.uvV ??
        THREE.MathUtils.lerp(uvVRange[0], uvVRange[1], r / Math.max(1, rings.length - 1));
      const verts: Array<{
        pos: [number, number, number];
        uvStart: [number, number];
        uvEnd: [number, number];
        skin: typeof skin;
      }> = [];

      for (let i = 0; i < radialSegs; i++) {
        // Start at -PI/2 (-Z back) so +Z face center sits at i = radialSegs / 2
        const theta = -Math.PI * 0.5 + (i / radialSegs) * Math.PI * 2;
        const mult = spec.profileFn ? spec.profileFn(theta) : 1.0;
        const lx = Math.cos(theta) * spec.rx * mult;
        const lz = Math.sin(theta) * spec.rz * mult;
        let px = spec.center[0] + axX[0] * lx + axZ[0] * lz;
        let py = spec.center[1] + axX[1] * lx + axZ[1] * lz;
        let pz = spec.center[2] + axX[2] * lx + axZ[2] * lz;

        if (spec.bendShift) {
          const dx = px - spec.center[0];
          const dy = py - spec.center[1];
          const dz = pz - spec.center[2];
          const bn = spec.bendShift.bendNormal;
          const proj = dx * bn[0] + dy * bn[1] + dz * bn[2];
          const rScale = Math.max(0.02, Math.max(spec.rx, spec.rz));
          const bendFactor = THREE.MathUtils.clamp(proj / rScale, -1, 1);
          const shift =
            bendFactor >= 0
              ? bendFactor * spec.bendShift.innerOffset
              : -bendFactor * spec.bendShift.outerOffset;
          const bAx = spec.bendShift.axis;
          px += bAx[0] * shift;
          py += bAx[1] * shift;
          pz += bAx[2] * shift;
        }

        const u0 = mapUFromIndex(i / radialSegs);
        const uvStart = mapRectUV(rect, u0, vNorm);
        const uvEnd = i === 0 ? mapRectUV(rect, 1.0, vNorm) : uvStart;
        verts.push({ pos: [px, py, pz], uvStart, uvEnd, skin });
      }
      ringVerts.push(verts);
    }

    for (let r = 0; r < rings.length - 1; r++) {
      const r0 = ringVerts[r];
      const r1 = ringVerts[r + 1];
      const midOrigin: [number, number, number] = [
        (rings[r].center[0] + rings[r + 1].center[0]) * 0.5,
        (rings[r].center[1] + rings[r + 1].center[1]) * 0.5,
        (rings[r].center[2] + rings[r + 1].center[2]) * 0.5,
      ];
      for (let i = 0; i < radialSegs; i++) {
        const next = (i + 1) % radialSegs;
        const a0 = r0[i];
        const b0 = r0[next];
        const c1 = r1[next];
        const d1 = r1[i];
        const uvB = next === 0 ? b0.uvEnd : b0.uvStart;
        const uvC = next === 0 ? c1.uvEnd : c1.uvStart;
        this.emitQuadOutwardUV(
          bucket,
          { pos: a0.pos, uv: a0.uvStart, skin: a0.skin },
          { pos: b0.pos, uv: uvB, skin: b0.skin },
          { pos: c1.pos, uv: uvC, skin: c1.skin },
          { pos: d1.pos, uv: d1.uvStart, skin: d1.skin },
          midOrigin
        );
      }
    }

    if (capStart) {
      const r0 = ringVerts[0];
      const c0 = rings[0].center;
      const skin0 = this.resolveSkinTuple(rings[0].weights);
      const nextCenter = rings[1].center;
      const v0 = rings[0].uvV ?? uvVRange[0];
      const uvC = mapRectUV(rect, 0.5, v0);
      for (let i = 0; i < radialSegs; i++) {
        const next = (i + 1) % radialSegs;
        const uvNext = next === 0 ? r0[next].uvEnd : r0[next].uvStart;
        _vA.set(r0[i].pos[0] - c0[0], r0[i].pos[1] - c0[1], r0[i].pos[2] - c0[2]);
        _vB.set(r0[next].pos[0] - c0[0], r0[next].pos[1] - c0[1], r0[next].pos[2] - c0[2]);
        _triN.crossVectors(_vA, _vB);
        _outwardHint.set(c0[0] - nextCenter[0], c0[1] - nextCenter[1], c0[2] - nextCenter[2]);
        if (_triN.dot(_outwardHint) >= 0) {
          this.pushTriUV(bucket, c0, uvC, skin0, r0[i].pos, r0[i].uvStart, r0[i].skin, r0[next].pos, uvNext, r0[next].skin);
        } else {
          this.pushTriUV(bucket, c0, uvC, skin0, r0[next].pos, uvNext, r0[next].skin, r0[i].pos, r0[i].uvStart, r0[i].skin);
        }
      }
    }

    if (capEnd) {
      const last = rings.length - 1;
      const rL = ringVerts[last];
      const cL = rings[last].center;
      const skinL = this.resolveSkinTuple(rings[last].weights);
      const prevCenter = rings[last - 1].center;
      const vL = rings[last].uvV ?? uvVRange[1];
      const uvC = mapRectUV(rect, 0.5, vL);
      for (let i = 0; i < radialSegs; i++) {
        const next = (i + 1) % radialSegs;
        const uvNext = next === 0 ? rL[next].uvEnd : rL[next].uvStart;
        _vA.set(rL[i].pos[0] - cL[0], rL[i].pos[1] - cL[1], rL[i].pos[2] - cL[2]);
        _vB.set(rL[next].pos[0] - cL[0], rL[next].pos[1] - cL[1], rL[next].pos[2] - cL[2]);
        _triN.crossVectors(_vA, _vB);
        _outwardHint.set(cL[0] - prevCenter[0], cL[1] - prevCenter[1], cL[2] - prevCenter[2]);
        if (_triN.dot(_outwardHint) >= 0) {
          this.pushTriUV(bucket, cL, uvC, skinL, rL[i].pos, rL[i].uvStart, rL[i].skin, rL[next].pos, uvNext, rL[next].skin);
        } else {
          this.pushTriUV(bucket, cL, uvC, skinL, rL[next].pos, uvNext, rL[next].skin, rL[i].pos, rL[i].uvStart, rL[i].skin);
        }
      }
    }
  }

  /**
   * Adds a BufferGeometry bound to a set of weights and mapped cleanly into an atlas patch.
   */
  public addBoundGeometry(
    bucket: CharacterMatBucket,
    geo: THREE.BufferGeometry,
    weights: BoneWeightEntry[],
    boneSpace?: HumanoidBoneName,
    uvOpts?: {
      region?: keyof typeof CHAR_UV_ATLAS;
      uRange?: [number, number];
      vRange?: [number, number];
      solidCenter?: boolean;
    }
  ): void {
    const nonIdx = geo.index ? geo.toNonIndexed() : geo;
    if (boneSpace && this.rig.bones[boneSpace]) {
      nonIdx.applyMatrix4(this.rig.bones[boneSpace].matrixWorld);
    }
    const pos = nonIdx.attributes.position;
    const uvAttr = nonIdx.attributes.uv;
    const skin = this.resolveSkinTuple(weights);
    const region = uvOpts?.region ?? (bucket === 'hair' ? 'hair' : bucket === 'skin' ? 'face' : 'torso');
    const rect = CHAR_UV_ATLAS[region];
    const uR = uvOpts?.uRange ?? [0.15, 0.85];
    const vR = uvOpts?.vRange ?? [0.15, 0.85];

    const resolveVertUv = (idx: number): [number, number] => {
      if (uvOpts?.solidCenter) {
        return mapRectUV(rect, (uR[0] + uR[1]) * 0.5, (vR[0] + vR[1]) * 0.5);
      }
      if (uvAttr) {
        const uN = THREE.MathUtils.lerp(uR[0], uR[1], THREE.MathUtils.clamp(uvAttr.getX(idx), 0, 1));
        const vN = THREE.MathUtils.lerp(vR[0], vR[1], THREE.MathUtils.clamp(uvAttr.getY(idx), 0, 1));
        return mapRectUV(rect, uN, vN);
      }
      return mapRectUV(rect, (uR[0] + uR[1]) * 0.5, (vR[0] + vR[1]) * 0.5);
    };

    for (let i = 0; i < pos.count; i += 3) {
      this.pushTriUV(
        bucket,
        [pos.getX(i), pos.getY(i), pos.getZ(i)],
        resolveVertUv(i),
        skin,
        [pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)],
        resolveVertUv(i + 1),
        skin,
        [pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)],
        resolveVertUv(i + 2),
        skin
      );
    }
    if (nonIdx !== geo) nonIdx.dispose();
    geo.dispose();
  }

  /**
   * Creates a sleek low-poly tapered hair clump / ribbon strand along a 3D spine path.
   */
  public addFacetedRibbonChain(opts: {
    bucket: CharacterMatBucket;
    points: Array<{ pos: [number, number, number]; rx: number; rz: number; weights: BoneWeightEntry[] }>;
    sides?: number;
    boneSpace?: HumanoidBoneName;
  }): void {
    const { bucket, points, sides = 4, boneSpace } = opts;
    if (points.length < 2) return;
    const matWorld = boneSpace && this.rig.bones[boneSpace] ? this.rig.bones[boneSpace].matrixWorld : null;
    const rings: SkinnedRingSpec[] = [];

    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const prev = points[Math.max(0, i - 1)].pos;
      const next = points[Math.min(points.length - 1, i + 1)].pos;
      const tangent = new THREE.Vector3(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]).normalize();
      if (tangent.lengthSq() < 0.0001) tangent.set(0, -1, 0);
      const ref = Math.abs(tangent.z) < 0.85 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
      const axX = new THREE.Vector3().crossVectors(ref, tangent).normalize();
      const axZ = new THREE.Vector3().crossVectors(tangent, axX).normalize();

      const c = new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]);
      if (matWorld) {
        c.applyMatrix4(matWorld);
        const m3 = new THREE.Matrix3().setFromMatrix4(matWorld);
        axX.applyMatrix3(m3).normalize();
        axZ.applyMatrix3(m3).normalize();
      }

      rings.push({
        center: [c.x, c.y, c.z],
        rx: p.rx,
        rz: p.rz,
        axisX: [axX.x, axX.y, axX.z],
        axisZ: [axZ.x, axZ.y, axZ.z],
        uvV: 1 - i / Math.max(1, points.length - 1),
        weights: p.weights,
      });
    }

    this.addSkinnedLoft({
      bucket,
      rings,
      radialSegs: sides,
      uvRegion: bucket === 'hair' ? 'hair' : 'torso',
      capStart: true,
      capEnd: true,
    });
  }

  /**
   * Builds smooth low-poly sculpted cranium + jawline + nose + ear shells (~136 tris).
   * Facial features (eyes, brows, lashes, lips) are cleanly projected onto CHAR_UV_ATLAS.face
   * instead of heavy 3D boxes, saving ~300+ tris per hero while staying razor sharp.
   */
  public addSculptedHeadAndFace(opts: { h: number }): void {
    const { h } = opts;
    const headBase = this.getBoneWorldPos('Head', [0, 0, 0]);

    const headRingsData = [
      // Chin/jaw base (vNorm = 0.08 -> bottom of face atlas)
      {
        y: -0.025 * h,
        rx: 0.072 * h,
        rz: 0.086 * h,
        zOff: 0.026 * h,
        uvV: 0.08,
        w: [{ bone: 'Neck' as const, weight: 0.35 }, { bone: 'Head' as const, weight: 0.65 }],
        prof: (th: number) => (Math.sin(th) > 0 ? 1.07 : 0.86),
      },
      // Jawline / mouth band (uvV = 0.25 -> canvasY = 0.75)
      {
        y: 0.026 * h,
        rx: 0.114 * h,
        rz: 0.122 * h,
        zOff: 0.018 * h,
        uvV: 0.25,
        w: [{ bone: 'Head' as const, weight: 1 }],
        prof: (th: number) => (Math.sin(th) > 0.3 ? 1.04 : 0.94),
      },
      // Cheekbone / lower eye socket (uvV = 0.42 -> canvasY = 0.58)
      {
        y: 0.078 * h,
        rx: 0.132 * h,
        rz: 0.136 * h,
        zOff: 0.01 * h,
        uvV: 0.42,
        w: [{ bone: 'Head' as const, weight: 1 }],
        prof: (th: number) => (Math.sin(th) > 0.8 ? 1.01 : 1.0),
      },
      // Brow ridge (uvV = 0.58 -> canvasY = 0.42)
      {
        y: 0.124 * h,
        rx: 0.136 * h,
        rz: 0.142 * h,
        zOff: 0.008 * h,
        uvV: 0.58,
        w: [{ bone: 'Head' as const, weight: 1 }],
        prof: (th: number) => (Math.sin(th) > 0.45 ? 1.05 : 0.98),
      },
      // Forehead (uvV = 0.76)
      {
        y: 0.174 * h,
        rx: 0.13 * h,
        rz: 0.136 * h,
        zOff: -0.002 * h,
        uvV: 0.76,
        w: [{ bone: 'Head' as const, weight: 1 }],
        prof: () => 1.0,
      },
      // Cranium crown (uvV = 0.94)
      {
        y: 0.218 * h,
        rx: 0.086 * h,
        rz: 0.094 * h,
        zOff: -0.01 * h,
        uvV: 0.94,
        w: [{ bone: 'Head' as const, weight: 1 }],
        prof: () => 1.0,
      },
    ];

    this.addSkinnedLoft({
      bucket: 'skin',
      radialSegs: 12,
      uvRegion: 'face',
      frontFocusedU: true,
      capStart: true,
      capEnd: true,
      rings: headRingsData.map((r) => ({
        center: [headBase.x, headBase.y + r.y, headBase.z + r.zOff],
        rx: r.rx,
        rz: r.rz,
        uvV: r.uvV,
        profileFn: r.prof,
        weights: r.w,
      })),
    });

    // Subtle sculpted low-poly nose bridge (6-sided cone = 12 tris, mapped cleanly to skin center)
    const nose = new THREE.ConeGeometry(0.018 * h, 0.05 * h, 5, 1);
    nose.rotateX(0.42);
    nose.translate(0, 0.072 * h, 0.136 * h);
    this.addBoundGeometry('skin', nose, [{ bone: 'Head', weight: 1 }], 'Head', {
      region: 'face',
      uRange: [0.48, 0.52],
      vRange: [0.34, 0.42],
      solidCenter: true,
    });

    // Low-poly ear wedges (6x4 spheres = ~36 tris total -> sleek silhouette)
    for (const s of [1, -1] as const) {
      const ear = new THREE.SphereGeometry(0.025 * h, 6, 4);
      ear.scale(0.5, 1.05, 0.78);
      ear.rotateZ(0.16 * s);
      ear.translate(0.132 * h * s, 0.075 * h, -0.006 * h);
      this.addBoundGeometry('skin', ear, [{ bone: 'Head', weight: 1 }], 'Head', {
        region: 'face',
        uRange: [s > 0 ? 0.14 : 0.84, s > 0 ? 0.18 : 0.88],
        vRange: [0.38, 0.48],
        solidCenter: true,
      });
    }
  }

  /**
   * Builds continuous anatomical torso + 3-loop waist + shoulder sockets + neck.
   * UV-mapped across Torso bands: skirt/hips -> belt -> chest -> collar.
   */
  public addContouredTorsoAndNeck(opts: {
    h: number;
    w: number;
    lr: number;
    hipsBucket: CharacterMatBucket;
    chestBucket: CharacterMatBucket;
    collarBucket?: CharacterMatBucket;
    includeCollar?: boolean;
  }): void {
    const { h, w, lr, hipsBucket, chestBucket, collarBucket, includeCollar = false } = opts;
    const hipsPos = this.getBoneWorldPos('Hips', [0, 0, 0]);
    const spinePos = this.getBoneWorldPos('Spine', [0, 0, 0]);
    const chestPos = this.getBoneWorldPos('Chest', [0, 0, 0]);
    const neckPos = this.getBoneWorldPos('Neck', [0, 0, 0]);
    const headPos = this.getBoneWorldPos('Head', [0, 0, 0]);

    const torsoShape = (th: number) => {
      const s = Math.sin(th);
      const c = Math.abs(Math.cos(th));
      return s > 0 ? 1.0 + 0.06 * c : 0.94;
    };

    const pelvisY = hipsPos.y - 0.06 * h;
    const waistLowY = THREE.MathUtils.lerp(hipsPos.y, spinePos.y, 0.35);
    const waistMidY = spinePos.y;
    const waistHighY = THREE.MathUtils.lerp(spinePos.y, chestPos.y, 0.55);
    const chestLowY = chestPos.y - 0.02 * h;
    const chestHighY = chestPos.y + 0.14 * h;
    const shoulderTopY = neckPos.y - 0.01 * h;

    // Lower pelvis -> belt band
    this.addSkinnedLoft({
      bucket: hipsBucket,
      radialSegs: 10,
      uvRegion: 'torso',
      frontFocusedU: true,
      rings: [
        { center: [0, pelvisY, 0], rx: 0.165 * w, rz: 0.132 * w, uvV: 0.24, weights: [{ bone: 'Hips', weight: 1 }] },
        { center: [0, hipsPos.y + 0.02 * h, 0], rx: 0.172 * w, rz: 0.136 * w, uvV: 0.34, weights: [{ bone: 'Hips', weight: 0.88 }, { bone: 'Spine', weight: 0.12 }] },
        { center: [0, waistLowY, 0], rx: 0.146 * w, rz: 0.114 * w, uvV: 0.42, weights: [{ bone: 'Hips', weight: 0.62 }, { bone: 'Spine', weight: 0.38 }] },
      ],
    });

    // Belt -> chest -> collar band
    this.addSkinnedLoft({
      bucket: chestBucket,
      radialSegs: 10,
      uvRegion: 'torso',
      frontFocusedU: true,
      rings: [
        { center: [0, waistLowY, 0], rx: 0.148 * w, rz: 0.115 * w, uvV: 0.40, weights: [{ bone: 'Hips', weight: 0.62 }, { bone: 'Spine', weight: 0.38 }] },
        { center: [0, waistMidY, 0], rx: 0.154 * w, rz: 0.118 * w, uvV: 0.48, weights: [{ bone: 'Spine', weight: 0.85 }, { bone: 'Chest', weight: 0.15 }] },
        { center: [0, waistHighY, 0], rx: 0.178 * w, rz: 0.132 * w, uvV: 0.58, profileFn: torsoShape, weights: [{ bone: 'Spine', weight: 0.35 }, { bone: 'Chest', weight: 0.65 }] },
        { center: [0, chestLowY, 0], rx: 0.198 * w, rz: 0.146 * w, uvV: 0.70, profileFn: torsoShape, weights: [{ bone: 'Chest', weight: 0.92 }, { bone: 'Spine', weight: 0.08 }] },
        { center: [0, chestHighY, 0], rx: 0.214 * w, rz: 0.144 * w, uvV: 0.84, profileFn: torsoShape, weights: [{ bone: 'Chest', weight: 1 }] },
        { center: [0, shoulderTopY, 0], rx: 0.118 * w, rz: 0.095 * w, uvV: 0.95, weights: [{ bone: 'Chest', weight: 0.72 }, { bone: 'Neck', weight: 0.28 }] },
      ],
    });

    // Clavicle / shoulder socket transition collars (8 segs)
    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? 1 : -1;
      const cBone = side === 'L' ? 'Clavicle_L' : 'Clavicle_R';
      const uBone = side === 'L' ? 'UpperArm_L' : 'UpperArm_R';
      const cPos = this.getBoneWorldPos(cBone, [0.02 * w * s, 0, 0]);
      const uPos = this.getBoneWorldPos(uBone, [0, 0, 0]);
      const uDir = this.getBoneWorldDir(uBone, [0, -1, 0]);
      const sockEnd = uPos.clone().addScaledVector(uDir, 0.05 * h);
      const axX: [number, number, number] = [0, 0, 1];
      const axZ: [number, number, number] = [0, 1, 0];

      this.addSkinnedLoft({
        bucket: chestBucket,
        radialSegs: 8,
        uvRegion: 'torso',
        rings: [
          { center: [cPos.x, cPos.y, cPos.z], rx: 0.086 * lr, rz: 0.094 * lr, axisX: axX, axisZ: axZ, uvV: 0.82, weights: [{ bone: 'Chest', weight: 0.55 }, { bone: cBone, weight: 0.45 }] },
          { center: [uPos.x, uPos.y, uPos.z], rx: 0.074 * lr, rz: 0.082 * lr, axisX: axX, axisZ: axZ, uvV: 0.80, weights: [{ bone: 'Chest', weight: 0.15 }, { bone: cBone, weight: 0.45 }, { bone: uBone, weight: 0.40 }] },
          { center: [sockEnd.x, sockEnd.y, sockEnd.z], rx: 0.064 * lr, rz: 0.066 * lr, axisX: axX, axisZ: axZ, uvV: 0.78, weights: [{ bone: uBone, weight: 0.82 }, { bone: cBone, weight: 0.18 }] },
        ],
      });
    }

    // Neck cylinder (8 segs)
    const neckMid = neckPos.clone().lerp(headPos, 0.5);
    this.addSkinnedLoft({
      bucket: 'skin',
      radialSegs: 8,
      uvRegion: 'face',
      rings: [
        { center: [neckPos.x, neckPos.y - 0.015 * h, neckPos.z], rx: 0.068 * lr, rz: 0.068 * lr, uvV: 0.04, weights: [{ bone: 'Chest', weight: 0.45 }, { bone: 'Neck', weight: 0.55 }] },
        { center: [neckMid.x, neckMid.y, neckMid.z], rx: 0.056 * lr, rz: 0.058 * lr, uvV: 0.06, weights: [{ bone: 'Neck', weight: 0.8 }, { bone: 'Head', weight: 0.2 }] },
        { center: [headPos.x, headPos.y + 0.012 * h, headPos.z + 0.01 * h], rx: 0.054 * lr, rz: 0.058 * lr, uvV: 0.08, weights: [{ bone: 'Neck', weight: 0.25 }, { bone: 'Head', weight: 0.75 }] },
      ],
    });

    if (includeCollar) {
      const colGeo = new THREE.TorusGeometry(0.102 * w, 0.025 * h, 6, 12);
      colGeo.rotateX(Math.PI / 2);
      colGeo.translate(0, 0.215 * h, 0.01);
      this.addBoundGeometry(collarBucket ?? chestBucket, colGeo, [{ bone: 'Chest', weight: 0.85 }, { bone: 'Neck', weight: 0.15 }], 'Chest', {
        region: 'torso',
        uRange: [0.15, 0.85],
        vRange: [0.88, 0.98],
      });
    }
  }

  /**
   * Builds streamlined 8-sided articulated limbs with 3-loop elbow/knee hinge weighting,
   * 2-block mitten hands, and sculpted low-poly boots mapped cleanly onto CHAR_UV_ATLAS.limbs.
   */
  public addAnatomicalLimbs(opts: {
    h: number;
    lr: number;
    upperBucket: CharacterMatBucket;
    foreBucket: CharacterMatBucket;
    handBucket?: CharacterMatBucket;
    thighBucket: CharacterMatBucket;
    shinBucket: CharacterMatBucket;
    footBucket: CharacterMatBucket;
    bellSleeves?: boolean;
    hasBootCuff?: boolean;
    bootCuffBucket?: CharacterMatBucket;
  }): void {
    const { h, lr } = opts;
    const hBucket = opts.handBucket ?? 'skin';
    const [uV0, uV1] = limbBandToVRange('upper');
    const [fV0, fV1] = limbBandToVRange('fore');
    const [hV0, hV1] = limbBandToVRange('hand');
    const [tV0, tV1] = limbBandToVRange('thigh');
    const [sV0, sV1] = limbBandToVRange('shin');
    const [bV0, bV1] = limbBandToVRange('boot');
    const [slV0, slV1] = limbBandToVRange('sole');

    for (const side of ['L', 'R'] as const) {
      const s = side === 'L' ? 1 : -1;
      const cBone: HumanoidBoneName = side === 'L' ? 'Clavicle_L' : 'Clavicle_R';
      const uBone: HumanoidBoneName = side === 'L' ? 'UpperArm_L' : 'UpperArm_R';
      const fBone: HumanoidBoneName = side === 'L' ? 'Forearm_L' : 'Forearm_R';
      const handBone: HumanoidBoneName = side === 'L' ? 'Hand_L' : 'Hand_R';

      const uAxis = this.getBoneWorldDir(uBone, [0, -1, 0]);
      const uFwd = this.getBoneWorldDir(uBone, [0, 0, 1]);
      const uRight = this.getBoneWorldDir(uBone, [1, 0, 0]);
      const fAxis = this.getBoneWorldDir(fBone, [0, -1, 0]);
      const fFwd = this.getBoneWorldDir(fBone, [0, 0, 1]);
      const fRight = this.getBoneWorldDir(fBone, [1, 0, 0]);

      const midRight = uRight.clone().add(fRight).normalize();
      const midFwd = uFwd.clone().add(fFwd).normalize();
      const elbowAxis = uAxis.clone().add(fAxis).normalize();

      const pShoulder = this.getBoneWorldPos(uBone, [0, 0.015 * h, 0]);
      const pBicep = this.getBoneWorldPos(uBone, [0, -0.115 * h, 0]);
      const pAboveElbow = this.getBoneWorldPos(uBone, [0, -0.215 * h, 0]);
      const pElbow = this.getBoneWorldPos(fBone, [0, 0, 0]);
      const pForearm = this.getBoneWorldPos(fBone, [0, -0.125 * h, 0]);
      const pWrist = this.getBoneWorldPos(handBone, [0, 0, 0]);

      // Upper Arm (8 radial segs)
      this.addSkinnedLoft({
        bucket: opts.upperBucket,
        radialSegs: 8,
        uvRegion: 'limbs',
        uvVRange: [uV1, uV0],
        rings: [
          {
            center: [pShoulder.x, pShoulder.y, pShoulder.z],
            rx: 0.068 * lr,
            rz: 0.072 * lr,
            axisX: [uRight.x, uRight.y, uRight.z],
            axisZ: [uFwd.x, uFwd.y, uFwd.z],
            weights: [{ bone: cBone, weight: 0.34 }, { bone: uBone, weight: 0.66 }],
          },
          {
            center: [pBicep.x, pBicep.y, pBicep.z],
            rx: 0.062 * lr,
            rz: 0.066 * lr,
            axisX: [uRight.x, uRight.y, uRight.z],
            axisZ: [uFwd.x, uFwd.y, uFwd.z],
            weights: [{ bone: uBone, weight: 0.94 }, { bone: cBone, weight: 0.06 }],
          },
          {
            center: [pAboveElbow.x, pAboveElbow.y, pAboveElbow.z],
            rx: 0.052 * lr,
            rz: 0.054 * lr,
            axisX: [uRight.x, uRight.y, uRight.z],
            axisZ: [uFwd.x, uFwd.y, uFwd.z],
            bendShift: {
              axis: [uAxis.x, uAxis.y, uAxis.z],
              bendNormal: [uFwd.x, uFwd.y, uFwd.z],
              innerOffset: 0.012 * h,
              outerOffset: -0.008 * h,
            },
            weights: [{ bone: uBone, weight: 0.85 }, { bone: fBone, weight: 0.15 }],
          },
          {
            center: [pElbow.x, pElbow.y, pElbow.z],
            rx: 0.05 * lr,
            rz: 0.054 * lr,
            axisX: [midRight.x, midRight.y, midRight.z],
            axisZ: [midFwd.x, midFwd.y, midFwd.z],
            bendShift: {
              axis: [elbowAxis.x, elbowAxis.y, elbowAxis.z],
              bendNormal: [midFwd.x, midFwd.y, midFwd.z],
              innerOffset: 0.004 * h,
              outerOffset: -0.01 * h,
            },
            weights: [{ bone: uBone, weight: 0.5 }, { bone: fBone, weight: 0.5 }],
          },
        ],
      });

      // Forearm (8 radial segs, 10 if bellSleeves)
      const foreRings: SkinnedRingSpec[] = [
        {
          center: [pElbow.x, pElbow.y, pElbow.z],
          rx: 0.05 * lr,
          rz: 0.054 * lr,
          axisX: [midRight.x, midRight.y, midRight.z],
          axisZ: [midFwd.x, midFwd.y, midFwd.z],
          weights: [{ bone: uBone, weight: 0.5 }, { bone: fBone, weight: 0.5 }],
        },
        {
          center: [pForearm.x, pForearm.y, pForearm.z],
          rx: (opts.bellSleeves ? 0.098 : 0.056) * lr,
          rz: (opts.bellSleeves ? 0.098 : 0.058) * lr,
          axisX: [fRight.x, fRight.y, fRight.z],
          axisZ: [fFwd.x, fFwd.y, fFwd.z],
          weights: [{ bone: fBone, weight: 1 }],
        },
        {
          center: [pWrist.x, pWrist.y, pWrist.z],
          rx: (opts.bellSleeves ? 0.132 : 0.042) * lr,
          rz: (opts.bellSleeves ? 0.132 : 0.040) * lr,
          axisX: [fRight.x, fRight.y, fRight.z],
          axisZ: [fFwd.x, fFwd.y, fFwd.z],
          weights: [{ bone: fBone, weight: 0.5 }, { bone: handBone, weight: 0.5 }],
        },
      ];
      this.addSkinnedLoft({
        bucket: opts.foreBucket,
        radialSegs: opts.bellSleeves ? 10 : 8,
        uvRegion: 'limbs',
        uvVRange: [fV1, fV0],
        rings: foreRings,
      });

      // Streamlined 2-block sculpted hand (24 tris/hand)
      const palm = new THREE.BoxGeometry(0.064 * lr, 0.088 * h, 0.054 * lr);
      palm.translate(0, -0.042 * h, 0.01 * lr);
      this.addBoundGeometry(hBucket, palm, [{ bone: handBone, weight: 0.9 }, { bone: fBone, weight: 0.1 }], handBone, {
        region: 'limbs',
        vRange: [hV0, hV1],
        solidCenter: true,
      });

      const thumb = new THREE.BoxGeometry(0.024 * lr, 0.044 * h, 0.025 * lr);
      thumb.rotateX(0.35);
      thumb.rotateZ(-0.4 * s);
      thumb.translate(-0.036 * lr * s, -0.032 * h, 0.026 * lr);
      this.addBoundGeometry(hBucket, thumb, [{ bone: handBone, weight: 1 }], handBone, {
        region: 'limbs',
        vRange: [hV0, hV1],
        solidCenter: true,
      });

      // Legs -> 3-loop knee -> Calf -> Sculpted Boot
      const thBone: HumanoidBoneName = side === 'L' ? 'Thigh_L' : 'Thigh_R';
      const shBone: HumanoidBoneName = side === 'L' ? 'Shin_L' : 'Shin_R';
      const ftBone: HumanoidBoneName = side === 'L' ? 'Foot_L' : 'Foot_R';
      const toeBone: HumanoidBoneName = side === 'L' ? 'Toe_L' : 'Toe_R';

      const pHipJoint = this.getBoneWorldPos(thBone, [0, 0.02 * h, 0]);
      const pMidThigh = this.getBoneWorldPos(thBone, [0, -0.19 * h, 0]);
      const pAboveKnee = this.getBoneWorldPos(thBone, [0, -0.345 * h, 0]);
      const pKnee = this.getBoneWorldPos(shBone, [0, 0, 0]);
      const pCalf = this.getBoneWorldPos(shBone, [0, -0.16 * h, -0.012 * h]);
      const pAnkle = this.getBoneWorldPos(ftBone, [0, 0, 0]);

      this.addSkinnedLoft({
        bucket: opts.thighBucket,
        radialSegs: 8,
        uvRegion: 'limbs',
        uvVRange: [tV1, tV0],
        rings: [
          { center: [pHipJoint.x, pHipJoint.y, pHipJoint.z], rx: 0.094 * lr, rz: 0.096 * lr, weights: [{ bone: 'Hips', weight: 0.5 }, { bone: thBone, weight: 0.5 }] },
          { center: [pMidThigh.x, pMidThigh.y, pMidThigh.z], rx: 0.084 * lr, rz: 0.088 * lr, weights: [{ bone: thBone, weight: 1 }] },
          {
            center: [pAboveKnee.x, pAboveKnee.y, pAboveKnee.z],
            rx: 0.068 * lr,
            rz: 0.070 * lr,
            bendShift: { axis: [0, 1, 0], bendNormal: [0, 0, -1], innerOffset: -0.012 * h, outerOffset: 0.01 * h },
            weights: [{ bone: thBone, weight: 0.85 }, { bone: shBone, weight: 0.15 }],
          },
          {
            center: [pKnee.x, pKnee.y, pKnee.z],
            rx: 0.064 * lr,
            rz: 0.068 * lr,
            weights: [{ bone: thBone, weight: 0.5 }, { bone: shBone, weight: 0.5 }],
          },
        ],
      });

      this.addSkinnedLoft({
        bucket: opts.shinBucket,
        radialSegs: 8,
        uvRegion: 'limbs',
        uvVRange: [sV1, sV0],
        rings: [
          { center: [pKnee.x, pKnee.y, pKnee.z], rx: 0.064 * lr, rz: 0.068 * lr, weights: [{ bone: thBone, weight: 0.5 }, { bone: shBone, weight: 0.5 }] },
          { center: [pCalf.x, pCalf.y, pCalf.z], rx: 0.072 * lr, rz: 0.078 * lr, weights: [{ bone: shBone, weight: 1 }] },
          { center: [pAnkle.x, pAnkle.y, pAnkle.z], rx: 0.056 * lr, rz: 0.06 * lr, weights: [{ bone: shBone, weight: 0.5 }, { bone: ftBone, weight: 0.5 }] },
        ],
      });

      if (opts.hasBootCuff) {
        const cuffGeo = new THREE.CylinderGeometry(0.088 * lr, 0.074 * lr, 0.085 * h, 8, 1);
        cuffGeo.translate(0, -0.225 * h, 0);
        this.addBoundGeometry(opts.bootCuffBucket ?? opts.footBucket, cuffGeo, [{ bone: shBone, weight: 1 }], shBone, {
          region: 'limbs',
          vRange: [bV0, bV1],
        });
      }

      const heel = new THREE.BoxGeometry(0.112 * lr, 0.074 * h, 0.142 * h);
      heel.translate(0, -0.036 * h, 0.01 * h);
      this.addBoundGeometry(opts.footBucket, heel, [{ bone: ftBone, weight: 0.9 }, { bone: shBone, weight: 0.1 }], ftBone, {
        region: 'limbs',
        vRange: [bV0, bV1],
        solidCenter: true,
      });

      const soleHeel = new THREE.BoxGeometry(0.122 * lr, 0.024 * h, 0.154 * h);
      soleHeel.translate(0, -0.076 * h, 0.01 * h);
      this.addBoundGeometry('leather', soleHeel, [{ bone: ftBone, weight: 1 }], ftBone, {
        region: 'limbs',
        vRange: [slV0, slV1],
        solidCenter: true,
      });

      const toeCap = new THREE.SphereGeometry(0.062 * lr, 6, 4);
      toeCap.scale(1.0, 0.68, 1.35);
      toeCap.translate(0, 0.008 * h, 0.018 * h);
      this.addBoundGeometry(opts.footBucket, toeCap, [{ bone: ftBone, weight: 0.35 }, { bone: toeBone, weight: 0.65 }], toeBone, {
        region: 'limbs',
        vRange: [bV0, bV1],
        solidCenter: true,
      });

      const soleToe = new THREE.BoxGeometry(0.116 * lr, 0.022 * h, 0.108 * h);
      soleToe.translate(0, -0.018 * h, 0.005 * h);
      this.addBoundGeometry('leather', soleToe, [{ bone: toeBone, weight: 0.8 }, { bone: ftBone, weight: 0.2 }], toeBone, {
        region: 'limbs',
        vRange: [slV0, slV1],
        solidCenter: true,
      });
    }
  }

  /**
   * Builds streamlined draped cloak (4x5 double-faced = 80 tris) weighted to Cloak_* bones.
   */
  public addSkinnedCloak(opts: {
    h: number;
    w: number;
    lengthScale?: number;
    splitCenter?: boolean;
    widthScale?: number;
  }): void {
    const { h, w, lengthScale = 1.0, splitCenter = false, widthScale = 1.0 } = opts;
    const chestPos = this.getBoneWorldPos('Chest', [0, 0.14 * h, -0.11 * w]);
    const len = 0.92 * h * lengthScale;
    const rows = 4;
    const cols = 5;

    const grid: Array<
      Array<{
        pos: [number, number, number];
        uv: [number, number];
        skin: { idx: [number, number, number, number]; w: [number, number, number, number] };
      }>
    > = [];

    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const y = chestPos.y - t * len;
      const flare = (1.0 + t * 0.68) * widthScale;
      const zFlare = -0.025 * w - t * 0.16 * w;
      const rowVerts: Array<{
        pos: [number, number, number];
        uv: [number, number];
        skin: { idx: [number, number, number, number]; w: [number, number, number, number] };
      }> = [];

      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const ang = (u - 0.5) * Math.PI * 0.88;
        let x = Math.sin(ang) * 0.24 * w * flare;
        if (splitCenter && t > 0.35) {
          const centerDist = Math.abs(u - 0.5);
          if (centerDist < 0.16) {
            x += (u >= 0.5 ? 1 : -1) * (t - 0.35) * 0.08 * w;
          }
        }
        const z = chestPos.z + zFlare + (1 - Math.cos(ang)) * 0.14 * w;

        const wChest = Math.max(0, 1 - t * 2.4);
        const wSwing = 1 - wChest;
        const leftW = Math.max(0, (u - 0.5) * 2) * wSwing;
        const rightW = Math.max(0, (0.5 - u) * 2) * wSwing;
        const backW = Math.max(0, 1 - Math.abs(u - 0.5) * 2) * wSwing;

        const wT1 = THREE.MathUtils.clamp(1.0 - Math.max(0, t - 0.25) * 2.1, 0, 1);
        const wT2 = THREE.MathUtils.clamp(1.0 - Math.abs(t - 0.55) * 2.6, 0, 1);
        const wT3 = THREE.MathUtils.clamp((t - 0.52) * 2.2, 0, 1);
        const normT = Math.max(0.001, wT1 + wT2 + wT3);
        const f1 = wT1 / normT;
        const f2 = wT2 / normT;
        const f3 = wT3 / normT;

        const weights: BoneWeightEntry[] = [{ bone: 'Chest', weight: wChest }];
        if (backW >= leftW && backW >= rightW) {
          if (f1 > 0.02) weights.push({ bone: 'Cloak_B', weight: backW * f1 });
          if (f2 > 0.02) weights.push({ bone: 'Cloak_B_2', weight: backW * f2 });
          if (f3 > 0.02) weights.push({ bone: 'Cloak_B_3', weight: backW * f3 });
          const sideBone: HumanoidBoneName = u >= 0.5 ? 'Cloak_L' : 'Cloak_R';
          if (Math.max(leftW, rightW) > 0.04) weights.push({ bone: sideBone, weight: Math.max(leftW, rightW) * (f1 + f2) });
        } else if (leftW >= rightW) {
          if (f1 > 0.02) weights.push({ bone: 'Cloak_L', weight: leftW * f1 });
          if (f2 > 0.02) weights.push({ bone: 'Cloak_L_2', weight: leftW * f2 });
          if (f3 > 0.02) weights.push({ bone: 'Cloak_L_3', weight: leftW * f3 });
          if (backW > 0.04) weights.push({ bone: 'Cloak_B', weight: backW * (f1 + f2) });
        } else {
          if (f1 > 0.02) weights.push({ bone: 'Cloak_R', weight: rightW * f1 });
          if (f2 > 0.02) weights.push({ bone: 'Cloak_R_2', weight: rightW * f2 });
          if (f3 > 0.02) weights.push({ bone: 'Cloak_R_3', weight: rightW * f3 });
          if (backW > 0.04) weights.push({ bone: 'Cloak_B', weight: backW * (f1 + f2) });
        }

        const uv = mapRectUV(CHAR_UV_ATLAS.torso, 0.08 + u * 0.84, 0.30 - t * 0.28);
        rowVerts.push({ pos: [x, y, z], uv, skin: this.resolveSkinTuple(weights) });
      }
      grid.push(rowVerts);
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (splitCenter && r >= rows - 1 && c === Math.floor(cols / 2)) continue;
        const a = grid[r + 1][c];
        const b = grid[r + 1][c + 1];
        const cc = grid[r][c + 1];
        const d = grid[r][c];
        this.pushTriUV('cloth', a.pos, a.uv, a.skin, b.pos, b.uv, b.skin, cc.pos, cc.uv, cc.skin);
        this.pushTriUV('cloth', a.pos, a.uv, a.skin, cc.pos, cc.uv, cc.skin, d.pos, d.uv, d.skin);
        this.pushTriUV('cloth', a.pos, a.uv, a.skin, cc.pos, cc.uv, cc.skin, b.pos, b.uv, b.skin);
        this.pushTriUV('cloth', a.pos, a.uv, a.skin, d.pos, d.uv, d.skin, cc.pos, cc.uv, cc.skin);
      }
    }
  }

  /**
   * Builds streamlined articulated pleated battle skirt weighted across Hips -> Skirt_* -> Skirt_*_2.
   */
  public addSkinnedBattleSkirt(opts: {
    h: number;
    w: number;
    lengthScale?: number;
    flareScale?: number;
    sides?: number;
    frontSlit?: boolean;
    bucket?: CharacterMatBucket;
  }): void {
    const {
      h,
      w,
      lengthScale = 1.0,
      flareScale = 1.0,
      sides = 10,
      frontSlit = false,
      bucket = 'cloth',
    } = opts;
    const hipsPos = this.getBoneWorldPos('Hips', [0, -0.02 * h, 0]);
    const len = 0.6 * h * lengthScale;
    const rows = 3;

    const ringVerts: Array<
      Array<{
        pos: [number, number, number];
        uvStart: [number, number];
        uvEnd: [number, number];
        skin: { idx: [number, number, number, number]; w: [number, number, number, number] };
      }>
    > = [];

    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const y = hipsPos.y - t * len;
      const rx = (0.175 + t * 0.2 * flareScale) * w;
      const rz = (0.145 + t * 0.185 * flareScale) * w;
      const row: Array<{
        pos: [number, number, number];
        uvStart: [number, number];
        uvEnd: [number, number];
        skin: { idx: [number, number, number, number]; w: [number, number, number, number] };
      }> = [];

      for (let i = 0; i < sides; i++) {
        const theta = -Math.PI * 0.5 + (i / sides) * Math.PI * 2;
        const pleat = i % 2 === 0 ? 1.045 : 0.96;
        const x = Math.cos(theta) * rx * pleat;
        const z = Math.sin(theta) * rz * pleat;

        const wHips = Math.max(0.1, 1 - t * 1.15);
        const wSk = 1 - wHips;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        const t1 = t < 0.55 ? 1 - t * 0.5 : 0.35;
        const t2 = t > 0.3 ? (t - 0.3) / 0.7 : 0.0;
        const normT = Math.max(0.001, t1 + t2);
        const f1 = t1 / normT;
        const f2 = t2 / normT;

        const weights: BoneWeightEntry[] = [{ bone: 'Hips', weight: wHips }];
        if (Math.abs(cosT) >= Math.abs(sinT)) {
          const b1: HumanoidBoneName = cosT >= 0 ? 'Skirt_L' : 'Skirt_R';
          const b2: HumanoidBoneName = cosT >= 0 ? 'Skirt_L_2' : 'Skirt_R_2';
          weights.push({ bone: b1, weight: wSk * f1 });
          if (f2 > 0.02) weights.push({ bone: b2, weight: wSk * f2 });
        } else {
          const b1: HumanoidBoneName = sinT >= 0 ? 'Skirt_F' : 'Skirt_B';
          const b2: HumanoidBoneName = sinT >= 0 ? 'Skirt_F_2' : 'Skirt_B_2';
          weights.push({ bone: b1, weight: wSk * f1 });
          if (f2 > 0.02) weights.push({ bone: b2, weight: wSk * f2 });
        }

        const vSkirt = 0.32 - t * 0.30; // Skirt top -> hem trim band at bottom of torso atlas
        const uvStart = mapRectUV(CHAR_UV_ATLAS.torso, 0.08 + (i / sides) * 0.84, vSkirt);
        const uvEnd = i === 0 ? mapRectUV(CHAR_UV_ATLAS.torso, 0.92, vSkirt) : uvStart;
        row.push({ pos: [x, y, z], uvStart, uvEnd, skin: this.resolveSkinTuple(weights) });
      }
      ringVerts.push(row);
    }

    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides;
        if (frontSlit && r >= 1) {
          const midTheta = -Math.PI * 0.5 + ((i + 0.5) / sides) * Math.PI * 2;
          if (Math.sin(midTheta) > 0.84) continue;
        }
        const a = ringVerts[r + 1][i];
        const b = ringVerts[r + 1][next];
        const c = ringVerts[r][next];
        const d = ringVerts[r][i];
        const uvB = next === 0 ? b.uvEnd : b.uvStart;
        const uvC = next === 0 ? c.uvEnd : c.uvStart;
        this.pushTriUV(bucket, a.pos, a.uvStart, a.skin, c.pos, uvC, c.skin, b.pos, uvB, b.skin);
        this.pushTriUV(bucket, a.pos, a.uvStart, a.skin, d.pos, d.uvStart, d.skin, c.pos, uvC, c.skin);
        this.pushTriUV(bucket, a.pos, a.uvStart, a.skin, b.pos, uvB, b.skin, c.pos, uvC, c.skin);
        this.pushTriUV(bucket, a.pos, a.uvStart, a.skin, c.pos, uvC, c.skin, d.pos, d.uvStart, d.skin);
      }
    }
  }

  /**
   * Builds a multi-segment flowing back hair/mane/ribbon cascade weighted across Head -> Hair_B_1 -> Hair_B_2.
   */
  public addSkinnedBackHairChain(opts: {
    h: number;
    w: number;
    lengthScale?: number;
    widthScale?: number;
    strands?: number;
    bucket?: CharacterMatBucket;
  }): void {
    const { h, w, lengthScale = 1.0, widthScale = 1.0, strands = 4, bucket = 'hair' } = opts;
    const headBase = this.getBoneWorldPos('Head', [0, 0.09 * h, -0.095 * w]);
    const totalLen = 0.44 * h * lengthScale;

    for (let s = 0; s < strands; s++) {
      const u = strands === 1 ? 0 : (s / (strands - 1) - 0.5) * 2;
      const spreadX = u * 0.095 * w * widthScale;
      const strandLen = totalLen * (1 - Math.abs(u) * 0.18);
      const r0: [number, number, number] = [headBase.x + spreadX * 0.72, headBase.y + 0.02 * h, headBase.z + Math.abs(u) * 0.02 * w];
      const r1: [number, number, number] = [headBase.x + spreadX * 0.96, headBase.y - strandLen * 0.38, headBase.z - 0.032 * w + Math.abs(u) * 0.02 * w];
      const r2: [number, number, number] = [headBase.x + spreadX * 1.12, headBase.y - strandLen * 0.76, headBase.z - 0.048 * w + Math.abs(u) * 0.015 * w];
      const r3: [number, number, number] = [headBase.x + spreadX * 1.06, headBase.y - strandLen, headBase.z - 0.056 * w];

      this.addSkinnedLoft({
        bucket,
        radialSegs: 4,
        uvRegion: bucket === 'hair' ? 'hair' : 'torso',
        uvVRange: [0.92, 0.06],
        capStart: true,
        capEnd: true,
        rings: [
          { center: r0, rx: 0.044 * w * widthScale, rz: 0.034 * w, weights: [{ bone: 'Head', weight: 0.85 }, { bone: 'Hair_B_1', weight: 0.15 }] },
          { center: r1, rx: 0.048 * w * widthScale, rz: 0.03 * w, weights: [{ bone: 'Head', weight: 0.25 }, { bone: 'Hair_B_1', weight: 0.75 }] },
          { center: r2, rx: 0.038 * w * widthScale, rz: 0.022 * w, weights: [{ bone: 'Hair_B_1', weight: 0.35 }, { bone: 'Hair_B_2', weight: 0.65 }] },
          { center: r3, rx: 0.012 * w, rz: 0.01 * w, weights: [{ bone: 'Hair_B_2', weight: 1 }] },
        ],
      });
    }
  }

  /**
   * Computes crease-aware normals that smooth continuously within the same bucket
   * while splitting crisp hard edges across bucket boundaries (e.g. clothing/armor vs skin),
   * then welds vertices into an indexed BufferGeometry with tangents.
   */
  private buildIndexedGeometry(buf: UnifiedTriBuffer, computeTangents: boolean): THREE.BufferGeometry {
    const vertCount = buf.positions.length / 3;
    const triCount = Math.floor(vertCount / 3);
    const faceNormals = new Float32Array(triCount * 3);
    const posToTris = new Map<string, number[]>();

    for (let t = 0; t < triCount; t++) {
      const i0 = t * 9;
      const ax = buf.positions[i0];
      const ay = buf.positions[i0 + 1];
      const az = buf.positions[i0 + 2];
      const bx = buf.positions[i0 + 3];
      const by = buf.positions[i0 + 4];
      const bz = buf.positions[i0 + 5];
      const cx = buf.positions[i0 + 6];
      const cy = buf.positions[i0 + 7];
      const cz = buf.positions[i0 + 8];

      const abx = bx - ax;
      const aby = by - ay;
      const abz = bz - az;
      const acx = cx - ax;
      const acy = cy - ay;
      const acz = cz - az;

      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      const nOff = t * 3;
      faceNormals[nOff] = nx;
      faceNormals[nOff + 1] = ny;
      faceNormals[nOff + 2] = nz;

      for (let k = 0; k < 3; k++) {
        const vOff = i0 + k * 3;
        const key = `${Math.round(buf.positions[vOff] * 4000)}_${Math.round(buf.positions[vOff + 1] * 4000)}_${Math.round(buf.positions[vOff + 2] * 4000)}`;
        let list = posToTris.get(key);
        if (!list) {
          list = [];
          posToTris.set(key, list);
        }
        list.push(t);
      }
    }

    const weldedPos: number[] = [];
    const weldedNorm: number[] = [];
    const weldedUv: number[] = [];
    const weldedSkinIdx: number[] = [];
    const weldedSkinW: number[] = [];
    const indices: number[] = [];
    const weldMap = new Map<string, number>();

    for (let t = 0; t < triCount; t++) {
      const nOff = t * 3;
      const fnx = faceNormals[nOff];
      const fny = faceNormals[nOff + 1];
      const fnz = faceNormals[nOff + 2];
      const fLen = Math.hypot(fnx, fny, fnz) || 1;
      const ux = fnx / fLen;
      const uy = fny / fLen;
      const uz = fnz / fLen;

      for (let k = 0; k < 3; k++) {
        const vIdx = t * 3 + k;
        const vOff = vIdx * 3;
        const uvOff = vIdx * 2;
        const sOff = vIdx * 4;
        const bucketId = buf.bucketIds[vIdx];
        const creaseCos = bucketId < CREASE_COS_BY_BUCKET_ID.length ? CREASE_COS_BY_BUCKET_ID[bucketId] : 0.1;

        const pKey = `${Math.round(buf.positions[vOff] * 4000)}_${Math.round(buf.positions[vOff + 1] * 4000)}_${Math.round(buf.positions[vOff + 2] * 4000)}`;
        const neighbors = posToTris.get(pKey);
        let sx = 0;
        let sy = 0;
        let sz = 0;
        if (neighbors) {
          for (let i = 0; i < neighbors.length; i++) {
            const nt = neighbors[i];
            const nBucket = buf.bucketIds[nt * 3];
            // Hard edge whenever clothing/armor meets skin or different material group
            if (nBucket !== bucketId) continue;
            const no = nt * 3;
            const nnx = faceNormals[no];
            const nny = faceNormals[no + 1];
            const nnz = faceNormals[no + 2];
            const nLen = Math.hypot(nnx, nny, nnz) || 1;
            const dot = (ux * nnx + uy * nny + uz * nnz) / nLen;
            if (dot >= creaseCos) {
              sx += nnx;
              sy += nny;
              sz += nnz;
            }
          }
        }
        const sLen = Math.hypot(sx, sy, sz);
        const nx = sLen > 1e-8 ? sx / sLen : ux;
        const ny = sLen > 1e-8 ? sy / sLen : uy;
        const nz = sLen > 1e-8 ? sz / sLen : uz;

        const u = buf.uvs[uvOff];
        const v = buf.uvs[uvOff + 1];
        const wKey =
          `${pKey}|${bucketId}|${Math.round(nx * 500)}_${Math.round(ny * 500)}_${Math.round(nz * 500)}|` +
          `${Math.round(u * 2000)}_${Math.round(v * 2000)}|` +
          `${buf.skinIndices[sOff]}_${buf.skinIndices[sOff + 1]}_${Math.round(buf.skinWeights[sOff] * 100)}`;

        let outIdx = weldMap.get(wKey);
        if (outIdx === undefined) {
          outIdx = weldedPos.length / 3;
          weldMap.set(wKey, outIdx);
          weldedPos.push(buf.positions[vOff], buf.positions[vOff + 1], buf.positions[vOff + 2]);
          weldedNorm.push(nx, ny, nz);
          weldedUv.push(u, v);
          weldedSkinIdx.push(
            buf.skinIndices[sOff],
            buf.skinIndices[sOff + 1],
            buf.skinIndices[sOff + 2],
            buf.skinIndices[sOff + 3]
          );
          weldedSkinW.push(
            buf.skinWeights[sOff],
            buf.skinWeights[sOff + 1],
            buf.skinWeights[sOff + 2],
            buf.skinWeights[sOff + 3]
          );
        }
        indices.push(outIdx);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(weldedPos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(weldedNorm, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(weldedUv, 2));
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(weldedSkinIdx, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weldedSkinW, 4));
    geo.setIndex(indices);
    if (computeTangents) {
      geo.computeTangents();
    }
    geo.computeBoundingSphere();
    return geo;
  }

  /**
   * Emits ONE unified indexed SkinnedMesh body + optional emissive trim SkinnedMesh
   * attached directly to rig.root and bound to rig.skeleton.
   */
  public finalizeToRig(
    _palette: MaterialPalette,
    registry: ResourceRegistry,
    elementalTrimMat: THREE.Material,
    unifiedBodyMat: THREE.Material
  ): {
    bodyMesh: THREE.SkinnedMesh;
    bodyMat: THREE.Material;
    parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
    totalTriangles: number;
  } {
    const parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }> = [];
    let totalTriangles = 0;

    const bodyGeo = registry.trackGeo(this.buildIndexedGeometry(this.bodyBuf, true));
    totalTriangles += this.bodyBuf.triCount;
    const bodyMesh = new THREE.SkinnedMesh(bodyGeo, unifiedBodyMat);
    bodyMesh.castShadow = true;
    bodyMesh.receiveShadow = true;
    bodyMesh.frustumCulled = false;
    this.rig.root.add(bodyMesh);
    bodyMesh.bind(this.rig.skeleton, new THREE.Matrix4());
    parts.push({ mesh: bodyMesh, defaultMat: unifiedBodyMat });

    if (this.trimBuf.triCount > 0) {
      const trimGeo = registry.trackGeo(this.buildIndexedGeometry(this.trimBuf, false));
      totalTriangles += this.trimBuf.triCount;
      const trimMesh = new THREE.SkinnedMesh(trimGeo, elementalTrimMat);
      trimMesh.castShadow = false;
      trimMesh.receiveShadow = false;
      trimMesh.frustumCulled = false;
      this.rig.root.add(trimMesh);
      trimMesh.bind(this.rig.skeleton, new THREE.Matrix4());
    }

    applyRigRestPose(this.rig);
    return { bodyMesh, bodyMat: unifiedBodyMat, parts, totalTriangles };
  }
}

export function countObjectTriangles(root: THREE.Object3D): number {
  let tris = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.geometry) {
      const g = mesh.geometry;
      if (g.index) tris += Math.floor(g.index.count / 3);
      else if (g.attributes.position) tris += Math.floor(g.attributes.position.count / 3);
    }
  });
  return tris;
}
