// @ts-nocheck
import { Vector3, Matrix } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { VertexBuffer } from '@babylonjs/core/Meshes/buffer';
import { applyRigRestPose, CharacterRig, HumanoidBoneName } from './characterRig';
import { AtlasRect, CHAR_UV_ATLAS } from './characterTextures';
import { MaterialPalette, ResourceRegistry } from './materials';

export namespace THREE {
  export type Vector3 = import('@babylonjs/core/Maths/math.vector').Vector3;
  export type Matrix4 = import('@babylonjs/core/Maths/math.vector').Matrix;
  export type Matrix3 = import('@babylonjs/core/Maths/math.vector').Matrix;
  export type SkinnedMesh = import('@babylonjs/core/Meshes/mesh').Mesh;
  export type Mesh = import('@babylonjs/core/Meshes/mesh').Mesh;
  export type Material = any;
  export type BufferGeometry = any;
  export class MathUtils {
    static clamp(v: number, min: number, max: number) {
      return Math.max(min, Math.min(max, v));
    }
    static lerp(a: number, b: number, t: number) {
      return a + (b - a) * t;
    }
  }
}

export type CharacterMatBucket = 'skin' | 'hair' | 'cloth' | 'leather' | 'armor' | 'trim';

export type LimbUvBand = 'upper' | 'fore' | 'hand' | 'thigh' | 'shin' | 'boot' | 'sole';

export interface BoneWeightEntry {
  bone: HumanoidBoneName;
  weight: number;
}

export interface SkinnedRingSpec {
  center: [number, number, number];
  rx: number;
  rz: number;
  axisX?: [number, number, number];
  axisZ?: [number, number, number];
  uvV?: number;
  profileFn?: (theta: number) => number;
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
  -0.65,
  -0.25,
  -0.30,
  0.15,
  0.30,
];

const _vA = new Vector3();
const _vB = new Vector3();
const _vC = new Vector3();
const _vD = new Vector3();
const _e1 = new Vector3();
const _e2 = new Vector3();
const _triN = new Vector3();
const _outwardHint = new Vector3();

function mapRectUV(rect: AtlasRect, uNorm: number, vNorm: number): [number, number] {
  const u = THREE.MathUtils.lerp(rect.u0, rect.u1, THREE.MathUtils.clamp(uNorm, 0.01, 0.99));
  const v = THREE.MathUtils.lerp(rect.v0, rect.v1, THREE.MathUtils.clamp(vNorm, 0.01, 0.99));
  return [u, v];
}

function limbBandToVRange(band: LimbUvBand): [number, number] {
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
    this.rig.skeleton.bones.forEach((b: any, idx: number) => {
      this.boneIndexMap.set(b.name as HumanoidBoneName, idx);
    });
  }

  public getBoneWorldPos(boneName: HumanoidBoneName, localOffset: [number, number, number] = [0, 0, 0]): Vector3 {
    const b = this.rig.bones[boneName];
    const v = new Vector3(localOffset[0], localOffset[1], localOffset[2]);
    if (b && (b as any).matrixWorld) {
      return Vector3.TransformCoordinates(v, (b as any).matrixWorld);
    }
    return v;
  }

  public getBoneWorldDir(boneName: HumanoidBoneName, localDir: [number, number, number]): Vector3 {
    const b = this.rig.bones[boneName];
    const v = new Vector3(localDir[0], localDir[1], localDir[2]);
    if (b && (b as any).matrixWorld) {
      return Vector3.TransformNormal(v, (b as any).matrixWorld).normalize();
    }
    return v.normalize();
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

    _e1.copyFrom(_vB).subtractInPlace(_vA);
    _e2.copyFrom(_vC).subtractInPlace(_vA);
    Vector3.CrossToRef(_e1, _e2, _triN);

    _outwardHint.copyFrom(_vA).addInPlace(_vB).addInPlace(_vC).addInPlace(_vD).scaleInPlace(0.25);
    _outwardHint.subtractInPlace(new Vector3(outwardOrigin[0], outwardOrigin[1], outwardOrigin[2]));

    if (_triN.dot(_outwardHint) < 0) {
      this.pushTriUV(bucket, a.pos, a.uv, a.skin, c.pos, c.uv, c.skin, b.pos, b.uv, b.skin);
      this.pushTriUV(bucket, a.pos, a.uv, a.skin, d.pos, d.uv, d.skin, c.pos, c.uv, c.skin);
    } else {
      this.pushTriUV(bucket, a.pos, a.uv, a.skin, b.pos, b.uv, b.skin, c.pos, c.uv, c.skin);
      this.pushTriUV(bucket, a.pos, a.uv, a.skin, c.pos, c.uv, c.skin, d.pos, d.uv, d.skin);
    }
  }

  public addSkinnedLoft(opts: {
    bucket: CharacterMatBucket;
    radialSegs: number;
    uvRegion: 'torso' | 'limbs' | 'face' | 'hair';
    uvVRange: [number, number];
    capStart?: boolean;
    capEnd?: boolean;
    rings: SkinnedRingSpec[];
  }): void {
    const { bucket, radialSegs, uvRegion, uvVRange, capStart = false, capEnd = false, rings } = opts;
    const atlasRect = CHAR_UV_ATLAS[uvRegion];
    const ringCount = rings.length;
    const ringVerts: Array<
      Array<{
        pos: [number, number, number];
        uv: [number, number];
        skin: { idx: [number, number, number, number]; w: [number, number, number, number] };
      }>
    > = [];

    for (let r = 0; r < ringCount; r++) {
      const spec = rings[r];
      const tRing = r / Math.max(1, ringCount - 1);
      const vNorm = THREE.MathUtils.lerp(uvVRange[0], uvVRange[1], spec.uvV !== undefined ? spec.uvV : tRing);
      const [cX, cY, cZ] = spec.center;
      const cPos = new Vector3(cX, cY, cZ);

      const axX = spec.axisX ? new Vector3(...spec.axisX).normalize() : new Vector3(1, 0, 0);
      const axZ = spec.axisZ ? new Vector3(...spec.axisZ).normalize() : new Vector3(0, 0, 1);
      const skinTuple = this.resolveSkinTuple(spec.weights);

      const levelVerts: Array<{
        pos: [number, number, number];
        uv: [number, number];
        skin: { idx: [number, number, number, number]; w: [number, number, number, number] };
      }> = [];

      for (let i = 0; i <= radialSegs; i++) {
        const uNorm = i / radialSegs;
        const theta = uNorm * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const profile = spec.profileFn ? spec.profileFn(theta) : 1.0;

        let rx = spec.rx * profile;
        let rz = spec.rz * profile;

        if (spec.bendShift) {
          const bAxis = new Vector3(...spec.bendShift.axis).normalize();
          const bNorm = new Vector3(...spec.bendShift.bendNormal).normalize();
          const dotB = cosT * bAxis.x + sinT * bAxis.z;
          const shiftVal = dotB > 0 ? spec.bendShift.innerOffset : spec.bendShift.outerOffset;
          cPos.addInPlace(bNorm.scale(shiftVal));
        }

        const dx = axX.scale(cosT * rx);
        const dz = axZ.scale(sinT * rz);
        const vPos = cPos.add(dx).add(dz);
        const uv = mapRectUV(atlasRect, uNorm, vNorm);

        levelVerts.push({
          pos: [vPos.x, vPos.y, vPos.z],
          uv,
          skin: skinTuple,
        });
      }
      ringVerts.push(levelVerts);
    }

    for (let r = 0; r < ringCount - 1; r++) {
      const cur = ringVerts[r];
      const nxt = ringVerts[r + 1];
      const centerPos = rings[r].center;
      for (let i = 0; i < radialSegs; i++) {
        this.emitQuadOutwardUV(bucket, cur[i], cur[i + 1], nxt[i + 1], nxt[i], centerPos);
      }
    }

    if (capStart && ringVerts.length > 0) {
      const startRing = ringVerts[0];
      const center = rings[0].center;
      let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < startRing.length - 1; i++) {
        cx += startRing[i].pos[0];
        cy += startRing[i].pos[1];
        cz += startRing[i].pos[2];
      }
      cx /= (startRing.length - 1);
      cy /= (startRing.length - 1);
      cz /= (startRing.length - 1);
      const capSkin = startRing[0].skin;
      const capUv = startRing[0].uv;
      for (let i = 0; i < radialSegs; i++) {
        this.pushTriUV(bucket, [cx, cy, cz], capUv, capSkin, startRing[i + 1].pos, startRing[i + 1].uv, startRing[i + 1].skin, startRing[i].pos, startRing[i].uv, startRing[i].skin);
      }
    }

    if (capEnd && ringVerts.length > 0) {
      const endRing = ringVerts[ringVerts.length - 1];
      let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < endRing.length - 1; i++) {
        cx += endRing[i].pos[0];
        cy += endRing[i].pos[1];
        cz += endRing[i].pos[2];
      }
      cx /= (endRing.length - 1);
      cy /= (endRing.length - 1);
      cz /= (endRing.length - 1);
      const capSkin = endRing[0].skin;
      const capUv = endRing[0].uv;
      for (let i = 0; i < radialSegs; i++) {
        this.pushTriUV(bucket, [cx, cy, cz], capUv, capSkin, endRing[i].pos, endRing[i].uv, endRing[i].skin, endRing[i + 1].pos, endRing[i + 1].uv, endRing[i + 1].skin);
      }
    }
  }

  public addBoundGeometry(
    bucket: CharacterMatBucket,
    geo: any,
    weights: BoneWeightEntry[],
    _primaryBone: HumanoidBoneName,
    opts: {
      region?: 'torso' | 'limbs' | 'face' | 'hair';
      vRange?: [number, number];
      solidCenter?: boolean;
    } = {}
  ): void {
    const skinTuple = this.resolveSkinTuple(weights);
    const region = opts.region ?? 'torso';
    const vRange = opts.vRange ?? [0.05, 0.95];
    const atlasRect = CHAR_UV_ATLAS[region];

    let posArr: Float32Array | null = null;
    let uvArr: Float32Array | null = null;
    let idxArr: Uint32Array | null = null;

    if (geo.getVerticesData) {
      posArr = geo.getVerticesData(VertexBuffer.PositionKind);
      uvArr = geo.getVerticesData(VertexBuffer.UVKind);
      idxArr = geo.getIndices();
    } else if (geo.attributes && geo.attributes.position) {
      posArr = geo.attributes.position.array;
      uvArr = geo.attributes.uv ? geo.attributes.uv.array : null;
      idxArr = geo.index ? geo.index.array : null;
    }

    if (!posArr) return;
    const count = posArr.length / 3;
    const uvs = uvArr || new Float32Array(count * 2);

    if (idxArr) {
      for (let t = 0; t < idxArr.length; t += 3) {
        const i0 = idxArr[t];
        const i1 = idxArr[t + 1];
        const i2 = idxArr[t + 2];
        const p0: [number, number, number] = [posArr[i0 * 3], posArr[i0 * 3 + 1], posArr[i0 * 3 + 2]];
        const p1: [number, number, number] = [posArr[i1 * 3], posArr[i1 * 3 + 1], posArr[i1 * 3 + 2]];
        const p2: [number, number, number] = [posArr[i2 * 3], posArr[i2 * 3 + 1], posArr[i2 * 3 + 2]];
        const uv0: [number, number] = [uvs[i0 * 2] ?? 0.5, uvs[i0 * 2 + 1] ?? 0.5];
        const uv1: [number, number] = [uvs[i1 * 2] ?? 0.5, uvs[i1 * 2 + 1] ?? 0.5];
        const uv2: [number, number] = [uvs[i2 * 2] ?? 0.5, uvs[i2 * 2 + 1] ?? 0.5];
        this.pushTriUV(bucket, p0, uv0, skinTuple, p1, uv1, skinTuple, p2, uv2, skinTuple);
      }
    }
  }

  public addFacetedRibbonChain(opts: {
    bucket: CharacterMatBucket;
    start: [number, number, number];
    end: [number, number, number];
    width: number;
    uvRegion: 'torso' | 'limbs' | 'face' | 'hair';
    uvVRange: [number, number];
    weights: BoneWeightEntry[];
  }): void {
    const { bucket, start, end, width, uvRegion, uvVRange, weights } = opts;
    const atlasRect = CHAR_UV_ATLAS[uvRegion];
    const skinTuple = this.resolveSkinTuple(weights);
    const p0 = new Vector3(...start);
    const p1 = new Vector3(...end);
    const halfW = width * 0.5;

    const uv00 = mapRectUV(atlasRect, 0, uvVRange[0]);
    const uv10 = mapRectUV(atlasRect, 1, uvVRange[0]);
    const uv01 = mapRectUV(atlasRect, 0, uvVRange[1]);
    const uv11 = mapRectUV(atlasRect, 1, uvVRange[1]);

    const leftStart: [number, number, number] = [p0.x - halfW, p0.y, p0.z];
    const rightStart: [number, number, number] = [p0.x + halfW, p0.y, p0.z];
    const leftEnd: [number, number, number] = [p1.x - halfW, p1.y, p1.z];
    const rightEnd: [number, number, number] = [p1.x + halfW, p1.y, p1.z];

    this.pushTriUV(bucket, leftStart, uv00, skinTuple, rightStart, uv10, skinTuple, rightEnd, uv11, skinTuple);
    this.pushTriUV(bucket, leftStart, uv00, skinTuple, rightEnd, uv11, skinTuple, leftEnd, uv01, skinTuple);
  }

  public addSculptedHeadAndFace(h: number, w: number, skinBucket: CharacterMatBucket): void {
    const headPos = this.getBoneWorldPos('Head', [0, 0.05 * h, 0]);
    const rX = 0.095 * w;
    const rY = 0.115 * h;
    const rZ = 0.105 * w;
    const [hV0, hV1] = limbBandToVRange('upper');

    this.addSkinnedLoft({
      bucket: skinBucket,
      radialSegs: 8,
      uvRegion: 'face',
      uvVRange: [0.15, 0.85],
      capStart: true,
      capEnd: true,
      rings: [
        { center: [headPos.x, headPos.y - rY * 0.7, headPos.z], rx: rX * 0.78, rz: rZ * 0.82, weights: [{ bone: 'Head', weight: 1 }] },
        { center: [headPos.x, headPos.y, headPos.z], rx: rX, rz: rZ, weights: [{ bone: 'Head', weight: 1 }] },
        { center: [headPos.x, headPos.y + rY * 0.7, headPos.z], rx: rX * 0.82, rz: rZ * 0.88, weights: [{ bone: 'Head', weight: 1 }] },
      ],
    });
  }

  public addContouredTorsoAndNeck(h: number, w: number, chestBucket: CharacterMatBucket): void {
    const hipsPos = this.getBoneWorldPos('Hips', [0, 0, 0]);
    const spinePos = this.getBoneWorldPos('Spine', [0, 0, 0]);
    const chestPos = this.getBoneWorldPos('Chest', [0, 0, 0]);
    const neckPos = this.getBoneWorldPos('Neck', [0, 0, 0]);

    this.addSkinnedLoft({
      bucket: chestBucket,
      radialSegs: 8,
      uvRegion: 'torso',
      uvVRange: [0.35, 0.82],
      capStart: true,
      capEnd: true,
      rings: [
        { center: [hipsPos.x, hipsPos.y + 0.02 * h, hipsPos.z], rx: 0.14 * w, rz: 0.11 * w, weights: [{ bone: 'Hips', weight: 0.8 }, { bone: 'Spine', weight: 0.2 }] },
        { center: [spinePos.x, spinePos.y, spinePos.z], rx: 0.13 * w, rz: 0.10 * w, weights: [{ bone: 'Spine', weight: 0.7 }, { bone: 'Chest', weight: 0.3 }] },
        { center: [chestPos.x, chestPos.y, chestPos.z], rx: 0.19 * w, rz: 0.13 * w, weights: [{ bone: 'Chest', weight: 1 }] },
        { center: [neckPos.x, neckPos.y - 0.02 * h, neckPos.z], rx: 0.065 * w, rz: 0.065 * w, weights: [{ bone: 'Chest', weight: 0.4 }, { bone: 'Neck', weight: 0.6 }] },
      ],
    });
  }

  public addAnatomicalLimbs(h: number, w: number, opts: any): void {
    for (const side of ['L', 'R'] as const) {
      const uBone: HumanoidBoneName = side === 'L' ? 'UpperArm_L' : 'UpperArm_R';
      const fBone: HumanoidBoneName = side === 'L' ? 'Forearm_L' : 'Forearm_R';
      const handBone: HumanoidBoneName = side === 'L' ? 'Hand_L' : 'Hand_R';
      const s = side === 'L' ? 1 : -1;
      const lr = opts.limbRadiusScale ?? 1.0;

      const pSg = this.getBoneWorldPos(side === 'L' ? 'Clavicle_L' : 'Clavicle_R', [0, 0, 0]);
      const pElbow = this.getBoneWorldPos(fBone, [0, 0, 0]);
      const pWrist = this.getBoneWorldPos(handBone, [0, 0, 0]);

      this.addSkinnedLoft({
        bucket: opts.upperBucket ?? 'armor',
        radialSegs: 8,
        uvRegion: 'limbs',
        uvVRange: [0.82, 0.98],
        rings: [
          { center: [pSg.x, pSg.y, pSg.z], rx: 0.06 * lr, rz: 0.06 * lr, weights: [{ bone: uBone, weight: 1 }] },
          { center: [pElbow.x * 0.5 + pSg.x * 0.5, pElbow.y * 0.5 + pSg.y * 0.5, pElbow.z * 0.5 + pSg.z * 0.5], rx: 0.05 * lr, rz: 0.05 * lr, weights: [{ bone: uBone, weight: 1 }] },
          { center: [pElbow.x, pElbow.y, pElbow.z], rx: 0.045 * lr, rz: 0.045 * lr, weights: [{ bone: uBone, weight: 0.5 }, { bone: fBone, weight: 0.5 }] },
        ],
      });

      this.addSkinnedLoft({
        bucket: opts.foreBucket ?? 'skin',
        radialSegs: 8,
        uvRegion: 'limbs',
        uvVRange: [0.62, 0.78],
        rings: [
          { center: [pElbow.x, pElbow.y, pElbow.z], rx: 0.045 * lr, rz: 0.045 * lr, weights: [{ bone: uBone, weight: 0.5 }, { bone: fBone, weight: 0.5 }] },
          { center: [pWrist.x, pWrist.y, pWrist.z], rx: 0.038 * lr, rz: 0.038 * lr, weights: [{ bone: fBone, weight: 1 }] },
        ],
      });

      const thBone: HumanoidBoneName = side === 'L' ? 'Thigh_L' : 'Thigh_R';
      const shBone: HumanoidBoneName = side === 'L' ? 'Shin_L' : 'Shin_R';
      const ftBone: HumanoidBoneName = side === 'L' ? 'Foot_L' : 'Foot_R';
      const pHip = this.getBoneWorldPos(thBone, [0, 0, 0]);
      const pKnee = this.getBoneWorldPos(shBone, [0, 0, 0]);
      const pFoot = this.getBoneWorldPos(ftBone, [0, 0, 0]);

      this.addSkinnedLoft({
        bucket: opts.thighBucket ?? 'armor',
        radialSegs: 8,
        uvRegion: 'limbs',
        uvVRange: [0.82, 0.98],
        rings: [
          { center: [pHip.x, pHip.y, pHip.z], rx: 0.08 * lr, rz: 0.08 * lr, weights: [{ bone: 'Hips', weight: 0.5 }, { bone: thBone, weight: 0.5 }] },
          { center: [pKnee.x, pKnee.y, pKnee.z], rx: 0.06 * lr, rz: 0.06 * lr, weights: [{ bone: thBone, weight: 0.5 }, { bone: shBone, weight: 0.5 }] },
        ],
      });

      this.addSkinnedLoft({
        bucket: opts.shinBucket ?? 'leather',
        radialSegs: 8,
        uvRegion: 'limbs',
        uvVRange: [0.26, 0.44],
        rings: [
          { center: [pKnee.x, pKnee.y, pKnee.z], rx: 0.06 * lr, rz: 0.06 * lr, weights: [{ bone: thBone, weight: 0.5 }, { bone: shBone, weight: 0.5 }] },
          { center: [pFoot.x, pFoot.y, pFoot.z], rx: 0.05 * lr, rz: 0.05 * lr, weights: [{ bone: shBone, weight: 0.5 }, { bone: ftBone, weight: 0.5 }] },
        ],
      });
    }
  }

  public addSkinnedCloak(opts: {
    h: number;
    w: number;
    lengthScale?: number;
    splitCenter?: boolean;
    widthScale?: number;
  }): void {
    const { h, w, lengthScale = 1.0, widthScale = 1.0 } = opts;
    const chestPos = this.getBoneWorldPos('Chest', [0, 0.14 * h, -0.11 * w]);
    const len = 0.92 * h * lengthScale;
    this.addFacetedRibbonChain({
      bucket: 'cloth',
      start: [chestPos.x - 0.2 * w * widthScale, chestPos.y, chestPos.z],
      end: [chestPos.x - 0.25 * w * widthScale, chestPos.y - len, chestPos.z - 0.1 * w],
      width: 0.4 * w * widthScale,
      uvRegion: 'torso',
      uvVRange: [0.1, 0.9],
      weights: [{ bone: 'Chest', weight: 0.7 }, { bone: 'Cloak_B', weight: 0.3 }],
    });
  }

  public addSkinnedBattleSkirt(opts: {
    h: number;
    w: number;
    lengthScale?: number;
    flareScale?: number;
    sides?: number;
    frontSlit?: boolean;
    bucket?: CharacterMatBucket;
  }): void {
    const { h, w, lengthScale = 1.0, bucket = 'cloth' } = opts;
    const hipsPos = this.getBoneWorldPos('Hips', [0, -0.02 * h, 0]);
    const len = 0.6 * h * lengthScale;
    this.addFacetedRibbonChain({
      bucket,
      start: [hipsPos.x - 0.2 * w, hipsPos.y, hipsPos.z],
      end: [hipsPos.x - 0.25 * w, hipsPos.y - len, hipsPos.z],
      width: 0.4 * w,
      uvRegion: 'torso',
      uvVRange: [0.2, 0.8],
      weights: [{ bone: 'Hips', weight: 0.6 }, { bone: 'Skirt_F', weight: 0.4 }],
    });
  }

  public addSkinnedBackHairChain(opts: {
    h: number;
    w: number;
    lengthScale?: number;
    widthScale?: number;
    strands?: number;
    bucket?: CharacterMatBucket;
  }): void {
    const { h, w, lengthScale = 1.0, bucket = 'hair' } = opts;
    const headPos = this.getBoneWorldPos('Head', [0, 0.09 * h, -0.095 * w]);
    const len = 0.44 * h * lengthScale;
    this.addFacetedRibbonChain({
      bucket,
      start: [headPos.x, headPos.y, headPos.z],
      end: [headPos.x, headPos.y - len, headPos.z - 0.05 * w],
      width: 0.12 * w,
      uvRegion: 'hair',
      uvVRange: [0.1, 0.9],
      weights: [{ bone: 'Head', weight: 0.5 }, { bone: 'Hair_B_1', weight: 0.5 }],
    });
  }

  private buildIndexedGeometry(buf: UnifiedTriBuffer, _computeTangents: boolean): any {
    const vertCount = buf.positions.length / 3;
    const positions = new Float32Array(buf.positions);
    const normals = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(buf.uvs);
    const indices = new Uint32Array(vertCount);
    for (let i = 0; i < vertCount; i++) indices[i] = i;
    const matricesIndices = new Float32Array(buf.skinIndices);
    const matricesWeights = new Float32Array(buf.skinWeights);

    VertexData.ComputeNormals(positions, indices, normals);

    const vertexData = new VertexData();
    vertexData.positions = positions;
    vertexData.normals = normals;
    vertexData.uvs = uvs;
    vertexData.indices = indices;
    vertexData.matricesIndices = matricesIndices;
    vertexData.matricesWeights = matricesWeights;

    return vertexData;
  }

  public finalizeToRig(
    _palette: MaterialPalette,
    _registry: ResourceRegistry,
    elementalTrimMat: any,
    unifiedBodyMat: any
  ): {
    bodyMesh: Mesh;
    bodyMat: any;
    parts: Array<{ mesh: Mesh; defaultMat: any }>;
    totalTriangles: number;
  } {
    const scene = null;
    const parts: Array<{ mesh: Mesh; defaultMat: any }> = [];
    let totalTriangles = this.bodyBuf.triCount;

    const bodyMesh = new Mesh("characterBody", scene);
    const bodyData = this.buildIndexedGeometry(this.bodyBuf, true);
    bodyData.applyToMesh(bodyMesh, true);
    bodyMesh.material = unifiedBodyMat;
    bodyMesh.skeleton = this.rig.skeleton;
    bodyMesh.parent = this.rig.root;
    parts.push({ mesh: bodyMesh, defaultMat: unifiedBodyMat });

    if (this.trimBuf.triCount > 0) {
      totalTriangles += this.trimBuf.triCount;
      const trimMesh = new Mesh("characterTrim", scene);
      const trimData = this.buildIndexedGeometry(this.trimBuf, false);
      trimData.applyToMesh(trimMesh, true);
      trimMesh.material = elementalTrimMat;
      trimMesh.skeleton = this.rig.skeleton;
      trimMesh.parent = this.rig.root;
    }

    applyRigRestPose(this.rig);
    return { bodyMesh, bodyMat: unifiedBodyMat, parts, totalTriangles };
  }
}

export function countObjectTriangles(root: any): number {
  let tris = 0;
  if (!root) return 0;
  root.traverse?.((obj: any) => {
    if (obj.getTotalIndices) {
      tris += Math.floor(obj.getTotalIndices() / 3);
    } else if (obj.geometry && obj.getTotalIndices) {
      tris += Math.floor(obj.getTotalIndices() / 3);
    }
  });
  return tris;
}
