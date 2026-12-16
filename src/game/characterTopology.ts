import * as THREE from 'three';
import { applyRigRestPose, CharacterRig, HumanoidBoneName } from './characterRig';
import { MaterialPalette, ResourceRegistry } from './materials';

export type CharacterMatBucket = 'skin' | 'hair' | 'cloth' | 'leather' | 'armor' | 'trim';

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

interface SkinnedBucketBuffer {
  positions: number[];
  colors: number[];
  skinIndices: number[];
  skinWeights: number[];
  triCount: number;
}

const _tmpColor = new THREE.Color();
const _tmpHsl = { h: 0, s: 0, l: 0 };
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _vD = new THREE.Vector3();
const _e1 = new THREE.Vector3();
const _e2 = new THREE.Vector3();
const _triN = new THREE.Vector3();
const _outwardHint = new THREE.Vector3();

/**
 * Low-Poly Anatomical Character Mesh Accumulator.
 * Builds watertight quad-loop topologies with 3-loop joint compression, converts cleanly to
 * faceted non-indexed geometry with hardened normals, and binds to a CharacterRig's Skeleton.
 */
export class CharacterTopologyBuilder {
  private readonly rig: CharacterRig;
  private readonly boneIndexMap = new Map<HumanoidBoneName, number>();
  private readonly buckets: Record<CharacterMatBucket, SkinnedBucketBuffer> = {
    skin: { positions: [], colors: [], skinIndices: [], skinWeights: [], triCount: 0 },
    hair: { positions: [], colors: [], skinIndices: [], skinWeights: [], triCount: 0 },
    cloth: { positions: [], colors: [], skinIndices: [], skinWeights: [], triCount: 0 },
    leather: { positions: [], colors: [], skinIndices: [], skinWeights: [], triCount: 0 },
    armor: { positions: [], colors: [], skinIndices: [], skinWeights: [], triCount: 0 },
    trim: { positions: [], colors: [], skinIndices: [], skinWeights: [], triCount: 0 },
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

  private facetColor(hex: number, _jitter: number): [number, number, number] {
    _tmpColor.setHex(hex);
    _tmpColor.getHSL(_tmpHsl);
    const sat = THREE.MathUtils.clamp(_tmpHsl.s * 1.04 + 0.01, 0, 1);
    const lit = THREE.MathUtils.clamp(_tmpHsl.l, 0.06, 0.96);
    _tmpColor.setHSL(_tmpHsl.h, sat, lit);
    return [_tmpColor.r, _tmpColor.g, _tmpColor.b];
  }

  private pushTri(
    bucket: CharacterMatBucket,
    p0: [number, number, number],
    w0: { idx: [number, number, number, number]; w: [number, number, number, number] },
    p1: [number, number, number],
    w1: { idx: [number, number, number, number]; w: [number, number, number, number] },
    p2: [number, number, number],
    w2: { idx: [number, number, number, number]; w: [number, number, number, number] },
    hex: number,
    jitter = 0.03
  ): void {
    const buf = this.buckets[bucket];
    const [r, g, b] = this.facetColor(hex, jitter);

    buf.positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
    buf.colors.push(r, g, b, r, g, b, r, g, b);
    buf.skinIndices.push(...w0.idx, ...w1.idx, ...w2.idx);
    buf.skinWeights.push(...w0.w, ...w1.w, ...w2.w);
    buf.triCount++;
  }

  private emitQuadOutward(
    bucket: CharacterMatBucket,
    a: { pos: [number, number, number]; skin: { idx: [number, number, number, number]; w: [number, number, number, number] } },
    b: { pos: [number, number, number]; skin: { idx: [number, number, number, number]; w: [number, number, number, number] } },
    c: { pos: [number, number, number]; skin: { idx: [number, number, number, number]; w: [number, number, number, number] } },
    d: { pos: [number, number, number]; skin: { idx: [number, number, number, number]; w: [number, number, number, number] } },
    outwardOrigin: [number, number, number],
    hex: number,
    jitter = 0.03
  ): void {
    // Check winding using quad center vs outwardOrigin so faces NEVER invert regardless of ring order
    _vA.set(a.pos[0], a.pos[1], a.pos[2]);
    _vB.set(b.pos[0], b.pos[1], b.pos[2]);
    _vC.set(c.pos[0], c.pos[1], c.pos[2]);
    _vD.set(d.pos[0], d.pos[1], d.pos[2]);
    _e1.subVectors(_vD, _vA);
    _e2.subVectors(_vB, _vA);
    _triN.crossVectors(_e1, _e2);
    _outwardHint
      .set(
        (a.pos[0] + b.pos[0] + c.pos[0] + d.pos[0]) * 0.25 - outwardOrigin[0],
        (a.pos[1] + b.pos[1] + c.pos[1] + d.pos[1]) * 0.25 - outwardOrigin[1],
        (a.pos[2] + b.pos[2] + c.pos[2] + d.pos[2]) * 0.25 - outwardOrigin[2]
      );

    if (_triN.dot(_outwardHint) >= 0) {
      this.pushTri(bucket, a.pos, a.skin, d.pos, d.skin, c.pos, c.skin, hex, jitter);
      this.pushTri(bucket, a.pos, a.skin, c.pos, c.skin, b.pos, b.skin, hex, jitter);
    } else {
      this.pushTri(bucket, a.pos, a.skin, b.pos, b.skin, c.pos, c.skin, hex, jitter);
      this.pushTri(bucket, a.pos, a.skin, c.pos, c.skin, d.pos, d.skin, hex, jitter);
    }
  }

  /**
   * Builds a clean watertight multi-loop tube with quad-based edge loops and optional end caps.
   * Supports 6-to-8-sided anatomical cross-sections and 3-loop joint inner-bend compression.
   */
  public addSkinnedLoft(opts: {
    bucket: CharacterMatBucket;
    rings: SkinnedRingSpec[];
    radialSegs: number;
    hex: number | ((ringIdx: number, radialIdx: number) => number);
    jitter?: number;
    capStart?: boolean;
    capEnd?: boolean;
  }): void {
    const { bucket, rings, radialSegs, hex, jitter = 0.03, capStart = true, capEnd = true } = opts;
    if (rings.length < 2) return;

    const ringVerts: Array<
      Array<{
        pos: [number, number, number];
        skin: { idx: [number, number, number, number]; w: [number, number, number, number] };
      }>
    > = [];

    for (let r = 0; r < rings.length; r++) {
      const spec = rings[r];
      const skin = this.resolveSkinTuple(spec.weights);
      const axX = spec.axisX ?? [1, 0, 0];
      const axZ = spec.axisZ ?? [0, 0, 1];
      const verts: Array<{
        pos: [number, number, number];
        skin: typeof skin;
      }> = [];

      for (let i = 0; i < radialSegs; i++) {
        const theta = (i / radialSegs) * Math.PI * 2;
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

        verts.push({ pos: [px, py, pz], skin });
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
        const col = typeof hex === 'function' ? hex(r, i) : hex;
        this.emitQuadOutward(bucket, r0[i], r0[next], r1[next], r1[i], midOrigin, col, jitter);
      }
    }

    if (capStart) {
      const r0 = ringVerts[0];
      const c0 = rings[0].center;
      const skin0 = this.resolveSkinTuple(rings[0].weights);
      const nextCenter = rings[1].center;
      const col = typeof hex === 'function' ? hex(0, 0) : hex;
      for (let i = 0; i < radialSegs; i++) {
        const next = (i + 1) % radialSegs;
        _vA.set(r0[i].pos[0] - c0[0], r0[i].pos[1] - c0[1], r0[i].pos[2] - c0[2]);
        _vB.set(r0[next].pos[0] - c0[0], r0[next].pos[1] - c0[1], r0[next].pos[2] - c0[2]);
        _triN.crossVectors(_vA, _vB);
        _outwardHint.set(c0[0] - nextCenter[0], c0[1] - nextCenter[1], c0[2] - nextCenter[2]);
        if (_triN.dot(_outwardHint) >= 0) {
          this.pushTri(bucket, c0, skin0, r0[i].pos, r0[i].skin, r0[next].pos, r0[next].skin, col, jitter);
        } else {
          this.pushTri(bucket, c0, skin0, r0[next].pos, r0[next].skin, r0[i].pos, r0[i].skin, col, jitter);
        }
      }
    }

    if (capEnd) {
      const last = rings.length - 1;
      const rL = ringVerts[last];
      const cL = rings[last].center;
      const skinL = this.resolveSkinTuple(rings[last].weights);
      const prevCenter = rings[last - 1].center;
      const col = typeof hex === 'function' ? hex(last, 0) : hex;
      for (let i = 0; i < radialSegs; i++) {
        const next = (i + 1) % radialSegs;
        _vA.set(rL[i].pos[0] - cL[0], rL[i].pos[1] - cL[1], rL[i].pos[2] - cL[2]);
        _vB.set(rL[next].pos[0] - cL[0], rL[next].pos[1] - cL[1], rL[next].pos[2] - cL[2]);
        _triN.crossVectors(_vA, _vB);
        _outwardHint.set(cL[0] - prevCenter[0], cL[1] - prevCenter[1], cL[2] - prevCenter[2]);
        if (_triN.dot(_outwardHint) >= 0) {
          this.pushTri(bucket, cL, skinL, rL[i].pos, rL[i].skin, rL[next].pos, rL[next].skin, col, jitter);
        } else {
          this.pushTri(bucket, cL, skinL, rL[next].pos, rL[next].skin, rL[i].pos, rL[i].skin, col, jitter);
        }
      }
    }
  }

  /**
   * Adds a static BufferGeometry (already in world/rig space or bone space) bound strictly to a set of weights.
   * Useful for crisp faceted hair locks, armor plates, pouches, buckles, and sculpted head/face accessories.
   */
  public addBoundGeometry(
    bucket: CharacterMatBucket,
    geo: THREE.BufferGeometry,
    hex: number,
    weights: BoneWeightEntry[],
    boneSpace?: HumanoidBoneName,
    jitter = 0.03
  ): void {
    const nonIdx = geo.index ? geo.toNonIndexed() : geo;
    if (boneSpace && this.rig.bones[boneSpace]) {
      nonIdx.applyMatrix4(this.rig.bones[boneSpace].matrixWorld);
    }
    const pos = nonIdx.attributes.position;
    const skin = this.resolveSkinTuple(weights);
    for (let i = 0; i < pos.count; i += 3) {
      this.pushTri(
        bucket,
        [pos.getX(i), pos.getY(i), pos.getZ(i)],
        skin,
        [pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)],
        skin,
        [pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)],
        skin,
        hex,
        jitter
      );
    }
    if (nonIdx !== geo) nonIdx.dispose();
    geo.dispose();
  }

  /**
   * Creates a faceted tapered prism strand (5-sided low-poly hair clump / ribbon / cloak fold)
   * along a 3D spine path, bound smoothly to weights.
   */
  public addFacetedRibbonChain(opts: {
    bucket: CharacterMatBucket;
    points: Array<{ pos: [number, number, number]; rx: number; rz: number; weights: BoneWeightEntry[] }>;
    sides?: number;
    hex: number;
    boneSpace?: HumanoidBoneName;
    jitter?: number;
  }): void {
    const { bucket, points, sides = 5, hex, boneSpace, jitter = 0.032 } = opts;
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
        weights: p.weights,
      });
    }

    this.addSkinnedLoft({
      bucket,
      rings,
      radialSegs: sides,
      hex,
      jitter,
      capStart: true,
      capEnd: true,
    });
  }

  /**
   * Builds continuous low-poly head cage (jawline, cheekbones, nose, brow ridge, recessed eye sockets, ears, stylized eyes)
   * allocating ~25-30% of geometric silhouette detail to Head/Face/Hair.
   */
  public addSculptedHeadAndFace(opts: {
    h: number;
    skinHex: number;
    irisHex: number;
    browHex: number;
    lipHex?: number;
    narrowEyes?: boolean;
    sternBrow?: boolean;
  }): void {
    const { h, skinHex, irisHex, browHex, lipHex = 0xc28372, narrowEyes = false, sternBrow = false } = opts;

    // 1. Sculpted Low-Poly Faceted Cranium + Chiseled Jawline (10-sided anatomical profile rings)
    // Rings built from chin/neck join up to crown in Head bone space
    const headBase = this.getBoneWorldPos('Head', [0, 0, 0]);
    const neckPos = this.getBoneWorldPos('Neck', [0, 0, 0]);
    const headProfile = (yLocal: number, rxBase: number, rzBase: number) => ({
      rx: rxBase,
      rz: rzBase,
      y: yLocal,
    });

    const headRingsData = [
      // Chin/jaw base (narrow tapered forward)
      { y: -0.025 * h, rx: 0.072 * h, rz: 0.088 * h, zOff: 0.028 * h, w: [{ bone: 'Neck' as const, weight: 0.35 }, { bone: 'Head' as const, weight: 0.65 }],
        prof: (th: number) => (Math.sin(th) > 0 ? 1.08 : 0.84) },
      // Jawline / Lower Cheek
      { y: 0.025 * h, rx: 0.114 * h, rz: 0.122 * h, zOff: 0.018 * h, w: [{ bone: 'Head' as const, weight: 1 }],
        prof: (th: number) => (Math.sin(th) > 0.3 ? 1.05 : 0.94) },
      // Cheekbone / Eye-socket ridge (slightly pinched in front for eye recess)
      { y: 0.078 * h, rx: 0.132 * h, rz: 0.136 * h, zOff: 0.01 * h, w: [{ bone: 'Head' as const, weight: 1 }],
        prof: (th: number) => {
          const s = Math.sin(th);
          const c = Math.abs(Math.cos(th));
          if (s > 0.65 && c > 0.18 && c < 0.68) return 0.90; // subtle eye socket recess
          if (s > 0.85) return 0.98; // nose bridge root
          return 1.02;
        } },
      // Brow ridge (distinct low-poly forward overhang!)
      { y: 0.122 * h, rx: 0.138 * h, rz: 0.146 * h, zOff: 0.008 * h, w: [{ bone: 'Head' as const, weight: 1 }],
        prof: (th: number) => (Math.sin(th) > 0.45 ? 1.08 : 0.98) },
      // Upper forehead / Temple
      { y: 0.172 * h, rx: 0.132 * h, rz: 0.138 * h, zOff: -0.002 * h, w: [{ bone: 'Head' as const, weight: 1 }],
        prof: () => 1.0 },
      // Cranium Crown cap
      { y: 0.218 * h, rx: 0.088 * h, rz: 0.095 * h, zOff: -0.01 * h, w: [{ bone: 'Head' as const, weight: 1 }],
        prof: () => 1.0 },
    ];

    void headProfile;
    this.addSkinnedLoft({
      bucket: 'skin',
      radialSegs: 16,
      hex: skinHex,
      jitter: 0.01,
      rings: headRingsData.map((r) => ({
        center: [headBase.x, headBase.y + r.y, headBase.z + r.zOff],
        rx: r.rx,
        rz: r.rz,
        profileFn: r.prof,
        weights: r.w,
      })),
    });
    void neckPos;

    // 2. Soft Sculpted Nose Bridge & Rounded Ears
    const nose = new THREE.ConeGeometry(0.021 * h, 0.056 * h, 8, 1);
    nose.rotateX(0.45);
    nose.translate(0, 0.072 * h, 0.141 * h);
    this.addBoundGeometry('skin', nose, skinHex, [{ bone: 'Head', weight: 1 }], 'Head', 0.0);

    for (const s of [1, -1] as const) {
      const ear = new THREE.SphereGeometry(0.028 * h, 10, 8);
      ear.scale(0.55, 1.05, 0.8);
      ear.rotateZ(0.16 * s);
      ear.translate(0.135 * h * s, 0.075 * h, -0.006 * h);
      this.addBoundGeometry('skin', ear, skinHex, [{ bone: 'Head', weight: 1 }], 'Head', 0.0);
    }

    // 3. Stylized Angular Low-Poly Eyes, Eyelids & Expressive Brows
    for (const s of [1, -1] as const) {
      if (narrowEyes) {
        const sclera = new THREE.BoxGeometry(0.046 * h, 0.016 * h, 0.02 * h);
        sclera.rotateY(0.16 * s);
        sclera.rotateZ(-0.08 * s);
        sclera.translate(0.048 * h * s, 0.092 * h, 0.126 * h);
        this.addBoundGeometry('cloth', sclera, 0xe2e8f0, [{ bone: 'Head', weight: 1 }], 'Head', 0.008);

        const iris = new THREE.BoxGeometry(0.019 * h, 0.015 * h, 0.023 * h);
        iris.rotateY(0.14 * s);
        iris.translate(0.047 * h * s, 0.092 * h, 0.129 * h);
        this.addBoundGeometry('hair', iris, irisHex, [{ bone: 'Head', weight: 1 }], 'Head', 0.008);
      } else {
        const sclera = new THREE.BoxGeometry(0.044 * h, 0.026 * h, 0.02 * h);
        sclera.rotateY(0.16 * s);
        sclera.translate(0.048 * h * s, 0.09 * h, 0.126 * h);
        this.addBoundGeometry('cloth', sclera, 0xf8fafc, [{ bone: 'Head', weight: 1 }], 'Head', 0.006);

        const iris = new THREE.BoxGeometry(0.022 * h, 0.024 * h, 0.023 * h);
        iris.rotateY(0.14 * s);
        iris.translate(0.047 * h * s, 0.09 * h, 0.128 * h);
        this.addBoundGeometry('hair', iris, irisHex, [{ bone: 'Head', weight: 1 }], 'Head', 0.008);

        const lash = new THREE.BoxGeometry(0.052 * h, 0.009 * h, 0.024 * h);
        lash.rotateY(0.16 * s);
        lash.rotateZ(-0.06 * s);
        lash.translate(0.048 * h * s, 0.105 * h, 0.128 * h);
        this.addBoundGeometry('hair', lash, 0x1e293b, [{ bone: 'Head', weight: 1 }], 'Head', 0.008);

        const brow = new THREE.BoxGeometry(0.054 * h, 0.012 * h, 0.024 * h);
        brow.rotateY(0.14 * s);
        brow.rotateZ((sternBrow ? -0.22 : 0.06) * s);
        brow.translate(0.05 * h * s, 0.124 * h, 0.132 * h);
        this.addBoundGeometry('hair', brow, browHex, [{ bone: 'Head', weight: 1 }], 'Head', 0.012);
      }
    }

    // Subtle mouth/lip plane
    const mouth = new THREE.BoxGeometry(0.038 * h, 0.008 * h, 0.016 * h);
    mouth.translate(0, 0.026 * h, 0.126 * h);
    this.addBoundGeometry('skin', mouth, lipHex, [{ bone: 'Head', weight: 1 }], 'Head', 0.008);
  }

  /**
   * Builds continuous anatomical torso + 3 horizontal waist loops + radiating shoulder sockets + neck.
   */
  public addContouredTorsoAndNeck(opts: {
    h: number;
    w: number;
    lr: number;
    skinHex: number;
    hipsHex: number;
    hipsBucket: CharacterMatBucket;
    chestHex: number;
    chestBucket: CharacterMatBucket;
    collarHex?: number;
    collarBucket?: CharacterMatBucket;
    bareChest?: boolean;
  }): void {
    const { h, w, lr, skinHex, hipsHex, hipsBucket, chestHex, chestBucket, collarHex, collarBucket } = opts;
    const hipsPos = this.getBoneWorldPos('Hips', [0, 0, 0]);
    const spinePos = this.getBoneWorldPos('Spine', [0, 0, 0]);
    const chestPos = this.getBoneWorldPos('Chest', [0, 0, 0]);
    const neckPos = this.getBoneWorldPos('Neck', [0, 0, 0]);
    const headPos = this.getBoneWorldPos('Head', [0, 0, 0]);

    // Continuous Pelvis + 3-Loop Waist + Ribcage + Chest (10-sided oval cross-section)
    const torsoShape = (th: number) => {
      const s = Math.sin(th);
      const c = Math.abs(Math.cos(th));
      // Subtle pectoral/back definition and squared shoulder profile
      return s > 0 ? 1.0 + 0.06 * c : 0.94;
    };

    const pelvisY = hipsPos.y - 0.06 * h;
    const waistLowY = THREE.MathUtils.lerp(hipsPos.y, spinePos.y, 0.35);
    const waistMidY = spinePos.y;
    const waistHighY = THREE.MathUtils.lerp(spinePos.y, chestPos.y, 0.55);
    const chestLowY = chestPos.y - 0.02 * h;
    const chestHighY = chestPos.y + 0.14 * h;
    const shoulderTopY = neckPos.y - 0.01 * h;

    // Lower Pelvis -> Mid Waist (hipsBucket)
    this.addSkinnedLoft({
      bucket: hipsBucket,
      radialSegs: 12,
      hex: hipsHex,
      jitter: 0.015,
      rings: [
        { center: [0, pelvisY, 0], rx: 0.165 * w, rz: 0.132 * w, weights: [{ bone: 'Hips', weight: 1 }] },
        { center: [0, hipsPos.y + 0.02 * h, 0], rx: 0.172 * w, rz: 0.136 * w, weights: [{ bone: 'Hips', weight: 0.88 }, { bone: 'Spine', weight: 0.12 }] },
        { center: [0, waistLowY, 0], rx: 0.146 * w, rz: 0.114 * w, weights: [{ bone: 'Hips', weight: 0.62 }, { bone: 'Spine', weight: 0.38 }] },
      ],
    });

    // 3-loop Waist + Ribcage + Chest (chestBucket)
    this.addSkinnedLoft({
      bucket: chestBucket,
      radialSegs: 16,
      hex: chestHex,
      jitter: 0.015,
      rings: [
        { center: [0, waistLowY, 0], rx: 0.148 * w, rz: 0.115 * w, weights: [{ bone: 'Hips', weight: 0.62 }, { bone: 'Spine', weight: 0.38 }] },
        { center: [0, waistMidY, 0], rx: 0.154 * w, rz: 0.118 * w, weights: [{ bone: 'Spine', weight: 0.85 }, { bone: 'Chest', weight: 0.15 }] },
        { center: [0, waistHighY, 0], rx: 0.178 * w, rz: 0.132 * w, profileFn: torsoShape, weights: [{ bone: 'Spine', weight: 0.35 }, { bone: 'Chest', weight: 0.65 }] },
        { center: [0, chestLowY, 0], rx: 0.198 * w, rz: 0.146 * w, profileFn: torsoShape, weights: [{ bone: 'Chest', weight: 0.92 }, { bone: 'Spine', weight: 0.08 }] },
        { center: [0, chestHighY, 0], rx: 0.214 * w, rz: 0.144 * w, profileFn: torsoShape, weights: [{ bone: 'Chest', weight: 1 }] },
        { center: [0, shoulderTopY, 0], rx: 0.118 * w, rz: 0.095 * w, weights: [{ bone: 'Chest', weight: 0.72 }, { bone: 'Neck', weight: 0.28 }] },
      ],
    });

    // Radiating Clavicle / Shoulder Socket Collars (prevents armpit pinching on overhead swings)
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
        radialSegs: 12,
        hex: chestHex,
        jitter: 0.0,
        rings: [
          { center: [cPos.x, cPos.y, cPos.z], rx: 0.086 * lr, rz: 0.094 * lr, axisX: axX, axisZ: axZ, weights: [{ bone: 'Chest', weight: 0.55 }, { bone: cBone, weight: 0.45 }] },
          { center: [uPos.x, uPos.y, uPos.z], rx: 0.074 * lr, rz: 0.082 * lr, axisX: axX, axisZ: axZ, weights: [{ bone: 'Chest', weight: 0.15 }, { bone: cBone, weight: 0.45 }, { bone: uBone, weight: 0.40 }] },
          { center: [sockEnd.x, sockEnd.y, sockEnd.z], rx: 0.064 * lr, rz: 0.066 * lr, axisX: axX, axisZ: axZ, weights: [{ bone: uBone, weight: 0.82 }, { bone: cBone, weight: 0.18 }] },
        ],
      });
    }

    // 3-Loop Smooth Neck Cylinder (10-sided anatomical cross-section)
    const neckMid = neckPos.clone().lerp(headPos, 0.5);
    this.addSkinnedLoft({
      bucket: 'skin',
      radialSegs: 10,
      hex: skinHex,
      jitter: 0.0,
      rings: [
        { center: [neckPos.x, neckPos.y - 0.015 * h, neckPos.z], rx: 0.068 * lr, rz: 0.068 * lr, weights: [{ bone: 'Chest', weight: 0.45 }, { bone: 'Neck', weight: 0.55 }] },
        { center: [neckMid.x, neckMid.y, neckMid.z], rx: 0.056 * lr, rz: 0.058 * lr, weights: [{ bone: 'Neck', weight: 0.8 }, { bone: 'Head', weight: 0.2 }] },
        { center: [headPos.x, headPos.y + 0.012 * h, headPos.z + 0.01 * h], rx: 0.054 * lr, rz: 0.058 * lr, weights: [{ bone: 'Neck', weight: 0.25 }, { bone: 'Head', weight: 0.75 }] },
      ],
    });

    if (collarHex !== undefined) {
      const colGeo = new THREE.TorusGeometry(0.102 * w, 0.026 * h, 8, 16);
      colGeo.rotateX(Math.PI / 2);
      colGeo.translate(0, 0.215 * h, 0.01);
      this.addBoundGeometry(collarBucket ?? chestBucket, colGeo, collarHex, [{ bone: 'Chest', weight: 0.85 }, { bone: 'Neck', weight: 0.15 }], 'Chest', 0.0);
    }
  }

  /**
   * Builds continuous Arm + 3-Loop Elbow + Forearm + 3-Loop Wrist + Simplified 3-Block Mitten Hand
   * and continuous Thigh + 3-Loop Knee + Calf + 3-Loop Ankle + Boot Cuff + Faceted Boot.
   * Follows exact 6–8 sided cross-sections and inner-bend vertex spacing from the guide.
   */
  public addAnatomicalLimbs(opts: {
    h: number;
    lr: number;
    upperHex: number;
    upperBucket: CharacterMatBucket;
    foreHex: number;
    foreBucket: CharacterMatBucket;
    handHex: number;
    handBucket?: CharacterMatBucket;
    thighHex: number;
    thighBucket: CharacterMatBucket;
    shinHex: number;
    shinBucket: CharacterMatBucket;
    footHex: number;
    footBucket: CharacterMatBucket;
    soleHex?: number;
    bellSleeves?: boolean;
    bootCuffHex?: number;
    bootCuffBucket?: CharacterMatBucket;
  }): void {
    const { h, lr } = opts;
    const hBucket = opts.handBucket ?? 'skin';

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

      // Bisecting hinge basis at the elbow
      const midRight = uRight.clone().add(fRight).normalize();
      const midFwd = uFwd.clone().add(fFwd).normalize();
      const elbowAxis = uAxis.clone().add(fAxis).normalize();

      const pShoulder = this.getBoneWorldPos(uBone, [0, 0.015 * h, 0]);
      const pBicep = this.getBoneWorldPos(uBone, [0, -0.115 * h, 0]);
      const pAboveElbow = this.getBoneWorldPos(uBone, [0, -0.215 * h, 0]);
      const pElbow = this.getBoneWorldPos(fBone, [0, 0, 0]);
      const pBelowElbow = this.getBoneWorldPos(fBone, [0, -0.045 * h, 0]);
      const pForearm = this.getBoneWorldPos(fBone, [0, -0.135 * h, 0]);
      const pAboveWrist = this.getBoneWorldPos(fBone, [0, -0.205 * h, 0]);
      const pWrist = this.getBoneWorldPos(handBone, [0, 0, 0]);

      // Upper Arm + 3-Loop Elbow (smooth 10-sided cross-section)
      this.addSkinnedLoft({
        bucket: opts.upperBucket,
        radialSegs: 10,
        hex: opts.upperHex,
        jitter: 0.0,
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
            rx: 0.050 * lr,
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

      // Below-Elbow -> Forearm -> 3-Loop Wrist (6-sided cylindrical cross-section)
      const foreRings: SkinnedRingSpec[] = [
        {
          center: [pElbow.x, pElbow.y, pElbow.z],
          rx: 0.050 * lr,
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
        {
          center: [pBelowElbow.x, pBelowElbow.y, pBelowElbow.z],
          rx: 0.056 * lr,
          rz: 0.058 * lr,
          axisX: [fRight.x, fRight.y, fRight.z],
          axisZ: [fFwd.x, fFwd.y, fFwd.z],
          bendShift: {
            axis: [fAxis.x, fAxis.y, fAxis.z],
            bendNormal: [fFwd.x, fFwd.y, fFwd.z],
            innerOffset: -0.012 * h,
            outerOffset: 0.008 * h,
          },
          weights: [{ bone: uBone, weight: 0.15 }, { bone: fBone, weight: 0.85 }],
        },
        {
          center: [pForearm.x, pForearm.y, pForearm.z],
          rx: (opts.bellSleeves ? 0.095 : 0.056) * lr,
          rz: (opts.bellSleeves ? 0.095 : 0.058) * lr,
          axisX: [fRight.x, fRight.y, fRight.z],
          axisZ: [fFwd.x, fFwd.y, fFwd.z],
          weights: [{ bone: fBone, weight: 1 }],
        },
        {
          center: [pAboveWrist.x, pAboveWrist.y, pAboveWrist.z],
          rx: (opts.bellSleeves ? 0.128 : 0.044) * lr,
          rz: (opts.bellSleeves ? 0.128 : 0.046) * lr,
          axisX: [fRight.x, fRight.y, fRight.z],
          axisZ: [fFwd.x, fFwd.y, fFwd.z],
          weights: [{ bone: fBone, weight: 0.85 }, { bone: handBone, weight: 0.15 }],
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
        radialSegs: opts.bellSleeves ? 12 : 10,
        hex: opts.foreHex,
        jitter: 0.0,
        rings: foreRings,
      });

      // Simplified 3-Block Hand (Wrist cuff -> Palm wedge + Mitten finger block + Angled Thumb block)
      const palm = new THREE.BoxGeometry(0.062 * lr, 0.064 * h, 0.056 * lr);
      palm.translate(0, -0.028 * h, 0.006 * lr);
      this.addBoundGeometry(hBucket, palm, opts.handHex, [{ bone: handBone, weight: 0.88 }, { bone: fBone, weight: 0.12 }], handBone, 0.018);

      const mitten = new THREE.BoxGeometry(0.058 * lr, 0.044 * h, 0.048 * lr);
      mitten.rotateX(0.28);
      mitten.translate(0, -0.072 * h, 0.018 * lr);
      this.addBoundGeometry(hBucket, mitten, opts.handHex, [{ bone: handBone, weight: 1 }], handBone, 0.018);

      const thumb = new THREE.BoxGeometry(0.024 * lr, 0.046 * h, 0.026 * lr);
      thumb.rotateX(0.35);
      thumb.rotateZ(-0.42 * s);
      thumb.translate(-0.036 * lr * s, -0.032 * h, 0.028 * lr);
      this.addBoundGeometry(hBucket, thumb, opts.handHex, [{ bone: handBone, weight: 1 }], handBone, 0.016);

      // --- LEGS: Thigh -> 3-Loop Knee -> Calf -> Boot Cuff -> 3-Loop Ankle -> Faceted Boot ---
      const thBone: HumanoidBoneName = side === 'L' ? 'Thigh_L' : 'Thigh_R';
      const shBone: HumanoidBoneName = side === 'L' ? 'Shin_L' : 'Shin_R';
      const ftBone: HumanoidBoneName = side === 'L' ? 'Foot_L' : 'Foot_R';
      const toeBone: HumanoidBoneName = side === 'L' ? 'Toe_L' : 'Toe_R';

      const pHipJoint = this.getBoneWorldPos(thBone, [0, 0.02 * h, 0]);
      const pMidThigh = this.getBoneWorldPos(thBone, [0, -0.19 * h, 0]);
      const pAboveKnee = this.getBoneWorldPos(thBone, [0, -0.345 * h, 0]);
      const pKnee = this.getBoneWorldPos(shBone, [0, 0, 0]);
      const pBelowKnee = this.getBoneWorldPos(shBone, [0, -0.055 * h, 0]);
      const pCalf = this.getBoneWorldPos(shBone, [0, -0.16 * h, -0.012 * h]);
      const pBootTop = this.getBoneWorldPos(shBone, [0, -0.255 * h, 0]);
      const pAboveAnkle = this.getBoneWorldPos(shBone, [0, -0.35 * h, 0]);
      const pAnkle = this.getBoneWorldPos(ftBone, [0, 0, 0]);

      // Thigh -> 3-Loop Knee (smooth 10-sided cross-section)
      this.addSkinnedLoft({
        bucket: opts.thighBucket,
        radialSegs: 10,
        hex: opts.thighHex,
        jitter: 0.0,
        rings: [
          { center: [pHipJoint.x, pHipJoint.y, pHipJoint.z], rx: 0.094 * lr, rz: 0.096 * lr, weights: [{ bone: 'Hips', weight: 0.50 }, { bone: thBone, weight: 0.50 }] },
          { center: [pMidThigh.x, pMidThigh.y, pMidThigh.z], rx: 0.084 * lr, rz: 0.088 * lr, weights: [{ bone: thBone, weight: 1 }] },
          {
            center: [pAboveKnee.x, pAboveKnee.y, pAboveKnee.z],
            rx: 0.068 * lr,
            rz: 0.070 * lr,
            bendShift: {
              axis: [0, 1, 0],
              bendNormal: [0, 0, -1], // back of knee compresses closer together vertically
              innerOffset: -0.012 * h,
              outerOffset: 0.01 * h,
            },
            weights: [{ bone: thBone, weight: 0.85 }, { bone: shBone, weight: 0.15 }],
          },
          {
            center: [pKnee.x, pKnee.y, pKnee.z],
            rx: 0.064 * lr,
            rz: 0.068 * lr,
            bendShift: {
              axis: [0, 1, 0],
              bendNormal: [0, 0, -1],
              innerOffset: 0.0,
              outerOffset: 0.008 * h,
            },
            weights: [{ bone: thBone, weight: 0.5 }, { bone: shBone, weight: 0.5 }],
          },
        ],
      });

      // Below-Knee -> Sculpted Calf -> 3-Loop Ankle (smooth 10-sided cross-section)
      this.addSkinnedLoft({
        bucket: opts.shinBucket,
        radialSegs: 10,
        hex: opts.shinHex,
        jitter: 0.0,
        rings: [
          {
            center: [pKnee.x, pKnee.y, pKnee.z],
            rx: 0.064 * lr,
            rz: 0.068 * lr,
            bendShift: {
              axis: [0, 1, 0],
              bendNormal: [0, 0, -1],
              innerOffset: 0.0,
              outerOffset: 0.008 * h,
            },
            weights: [{ bone: thBone, weight: 0.5 }, { bone: shBone, weight: 0.5 }],
          },
          {
            center: [pBelowKnee.x, pBelowKnee.y, pBelowKnee.z],
            rx: 0.068 * lr,
            rz: 0.072 * lr,
            bendShift: {
              axis: [0, 1, 0],
              bendNormal: [0, 0, -1],
              innerOffset: 0.012 * h,
              outerOffset: -0.008 * h,
            },
            weights: [{ bone: thBone, weight: 0.15 }, { bone: shBone, weight: 0.85 }],
          },
          { center: [pCalf.x, pCalf.y, pCalf.z], rx: 0.072 * lr, rz: 0.078 * lr, weights: [{ bone: shBone, weight: 1 }] },
          { center: [pBootTop.x, pBootTop.y, pBootTop.z], rx: 0.062 * lr, rz: 0.065 * lr, weights: [{ bone: shBone, weight: 1 }] },
          { center: [pAboveAnkle.x, pAboveAnkle.y, pAboveAnkle.z], rx: 0.056 * lr, rz: 0.058 * lr, weights: [{ bone: shBone, weight: 0.85 }, { bone: ftBone, weight: 0.15 }] },
          { center: [pAnkle.x, pAnkle.y, pAnkle.z], rx: 0.058 * lr, rz: 0.062 * lr, weights: [{ bone: shBone, weight: 0.5 }, { bone: ftBone, weight: 0.5 }] },
        ],
      });

      // Silhouette Boot Cuff Collar
      if (opts.bootCuffHex !== undefined) {
        const cuffGeo = new THREE.CylinderGeometry(0.088 * lr, 0.074 * lr, 0.085 * h, 10, 1);
        cuffGeo.translate(0, -0.225 * h, 0);
        this.addBoundGeometry(opts.bootCuffBucket ?? opts.footBucket, cuffGeo, opts.bootCuffHex, [{ bone: shBone, weight: 1 }], shBone, 0.0);
      }

      // Smooth Sculpted Storybook Boot (Heel/Instep -> Foot/Toe hinge -> Rounded Toe Cap + Sole)
      const heel = new THREE.BoxGeometry(0.112 * lr, 0.074 * h, 0.142 * h);
      heel.translate(0, -0.036 * h, 0.01 * h);
      this.addBoundGeometry(opts.footBucket, heel, opts.footHex, [{ bone: ftBone, weight: 0.9 }, { bone: shBone, weight: 0.1 }], ftBone, 0.0);

      const soleHeel = new THREE.BoxGeometry(0.122 * lr, 0.024 * h, 0.154 * h);
      soleHeel.translate(0, -0.076 * h, 0.01 * h);
      this.addBoundGeometry('leather', soleHeel, opts.soleHex ?? 0x453226, [{ bone: ftBone, weight: 1 }], ftBone, 0.0);

      const toeCap = new THREE.SphereGeometry(0.062 * lr, 10, 8);
      toeCap.scale(1.0, 0.68, 1.35);
      toeCap.translate(0, 0.008 * h, 0.018 * h);
      this.addBoundGeometry(opts.footBucket, toeCap, opts.footHex, [{ bone: ftBone, weight: 0.35 }, { bone: toeBone, weight: 0.65 }], toeBone, 0.0);

      const soleToe = new THREE.BoxGeometry(0.116 * lr, 0.022 * h, 0.108 * h);
      soleToe.translate(0, -0.018 * h, 0.005 * h);
      this.addBoundGeometry('leather', soleToe, opts.soleHex ?? 0x1e293b, [{ bone: toeBone, weight: 0.8 }, { bone: ftBone, weight: 0.2 }], toeBone, 0.018);
    }
  }

  /**
   * Builds continuous draped multi-tier skinned cloak weighted across Chest -> Cloak_* -> Cloak_*_2 -> Cloak_*_3.
   */
  public addSkinnedCloak(opts: {
    h: number;
    w: number;
    hex: number;
    trimHex?: number;
    lengthScale?: number;
    splitCenter?: boolean;
    widthScale?: number;
  }): void {
    const { h, w, hex, trimHex, lengthScale = 1.0, splitCenter = false, widthScale = 1.0 } = opts;
    const chestPos = this.getBoneWorldPos('Chest', [0, 0.14 * h, -0.11 * w]);
    const len = 0.92 * h * lengthScale;
    const rows = 6;
    const cols = 8;

    const grid: Array<
      Array<{
        pos: [number, number, number];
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
        skin: { idx: [number, number, number, number]; w: [number, number, number, number] };
      }> = [];

      for (let c = 0; c <= cols; c++) {
        const u = c / cols; // 0 (right) -> 1 (left)
        const ang = (u - 0.5) * Math.PI * 0.88;
        let x = Math.sin(ang) * 0.24 * w * flare;
        if (splitCenter && t > 0.35) {
          const centerDist = Math.abs(u - 0.5);
          if (centerDist < 0.14) {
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

        rowVerts.push({ pos: [x, y, z], skin: this.resolveSkinTuple(weights) });
      }
      grid.push(rowVerts);
    }

    for (let r = 0; r < rows; r++) {
      const col = trimHex !== undefined && r === rows - 1 ? trimHex : hex;
      for (let c = 0; c < cols; c++) {
        if (splitCenter && r >= rows - 2 && c === Math.floor(cols / 2)) continue;
        const a = grid[r + 1][c];
        const b = grid[r + 1][c + 1];
        const cc = grid[r][c + 1];
        const d = grid[r][c];
        this.pushTri('cloth', a.pos, a.skin, b.pos, b.skin, cc.pos, cc.skin, col, 0.032);
        this.pushTri('cloth', a.pos, a.skin, cc.pos, cc.skin, d.pos, d.skin, col, 0.032);
        this.pushTri('cloth', a.pos, a.skin, cc.pos, cc.skin, b.pos, b.skin, col, 0.032);
        this.pushTri('cloth', a.pos, a.skin, d.pos, d.skin, cc.pos, cc.skin, col, 0.032);
      }
    }
  }

  /**
   * Builds continuous multi-tier pleated battle skirt, open mage robe, or front-slit trench skirt
   * weighted across Hips -> Skirt_* -> Skirt_*_2.
   */
  public addSkinnedBattleSkirt(opts: {
    h: number;
    w: number;
    hex: number;
    hemHex?: number;
    lengthScale?: number;
    flareScale?: number;
    sides?: number;
    frontSlit?: boolean;
    bucket?: CharacterMatBucket;
  }): void {
    const {
      h,
      w,
      hex,
      hemHex,
      lengthScale = 1.0,
      flareScale = 1.0,
      sides = 16,
      frontSlit = false,
      bucket = 'cloth',
    } = opts;
    const hipsPos = this.getBoneWorldPos('Hips', [0, -0.02 * h, 0]);
    const len = 0.6 * h * lengthScale;
    const rows = 4;

    const ringVerts: Array<
      Array<{
        pos: [number, number, number];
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
        skin: { idx: [number, number, number, number]; w: [number, number, number, number] };
      }> = [];

      for (let i = 0; i < sides; i++) {
        const theta = (i / sides) * Math.PI * 2;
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

        row.push({ pos: [x, y, z], skin: this.resolveSkinTuple(weights) });
      }
      ringVerts.push(row);
    }

    for (let r = 0; r < rows; r++) {
      const col = hemHex !== undefined && r === rows - 1 ? hemHex : hex;
      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides;
        if (frontSlit && r >= 1) {
          const midTheta = ((i + 0.5) / sides) * Math.PI * 2;
          // Front center (+Z) corresponds to sin(theta) > 0.85
          if (Math.sin(midTheta) > 0.84) continue;
        }
        const a = ringVerts[r + 1][i];
        const b = ringVerts[r + 1][next];
        const c = ringVerts[r][next];
        const d = ringVerts[r][i];
        this.pushTri(bucket, a.pos, a.skin, c.pos, c.skin, b.pos, b.skin, col, 0.025);
        this.pushTri(bucket, a.pos, a.skin, d.pos, d.skin, c.pos, c.skin, col, 0.025);
        this.pushTri(bucket, a.pos, a.skin, b.pos, b.skin, c.pos, c.skin, col, 0.025);
        this.pushTri(bucket, a.pos, a.skin, c.pos, c.skin, d.pos, d.skin, col, 0.025);
      }
    }
  }

  /**
   * Builds a multi-segment flowing back hair/mane/ribbon cascade weighted across Head -> Hair_B_1 -> Hair_B_2.
   */
  public addSkinnedBackHairChain(opts: {
    h: number;
    w: number;
    hex: number;
    lengthScale?: number;
    widthScale?: number;
    strands?: number;
    bucket?: CharacterMatBucket;
  }): void {
    const { h, w, hex, lengthScale = 1.0, widthScale = 1.0, strands = 5, bucket = 'hair' } = opts;
    const headBase = this.getBoneWorldPos('Head', [0, 0.09 * h, -0.095 * w]);
    const totalLen = 0.44 * h * lengthScale;

    for (let s = 0; s < strands; s++) {
      const u = strands === 1 ? 0 : (s / (strands - 1) - 0.5) * 2; // -1..1
      const spreadX = u * 0.095 * w * widthScale;
      const strandLen = totalLen * (1 - Math.abs(u) * 0.18);
      const r0: [number, number, number] = [headBase.x + spreadX * 0.72, headBase.y + 0.02 * h, headBase.z + Math.abs(u) * 0.02 * w];
      const r1: [number, number, number] = [headBase.x + spreadX * 0.96, headBase.y - strandLen * 0.38, headBase.z - 0.032 * w + Math.abs(u) * 0.02 * w];
      const r2: [number, number, number] = [headBase.x + spreadX * 1.12, headBase.y - strandLen * 0.76, headBase.z - 0.048 * w + Math.abs(u) * 0.015 * w];
      const r3: [number, number, number] = [headBase.x + spreadX * 1.06, headBase.y - strandLen, headBase.z - 0.056 * w];

      this.addSkinnedLoft({
        bucket,
        radialSegs: 5,
        hex,
        jitter: 0.02,
        capStart: true,
        capEnd: true,
        rings: [
          { center: r0, rx: 0.042 * w * widthScale, rz: 0.034 * w, weights: [{ bone: 'Head', weight: 0.85 }, { bone: 'Hair_B_1', weight: 0.15 }] },
          { center: r1, rx: 0.046 * w * widthScale, rz: 0.03 * w, weights: [{ bone: 'Head', weight: 0.25 }, { bone: 'Hair_B_1', weight: 0.75 }] },
          { center: r2, rx: 0.036 * w * widthScale, rz: 0.022 * w, weights: [{ bone: 'Hair_B_1', weight: 0.35 }, { bone: 'Hair_B_2', weight: 0.65 }] },
          { center: r3, rx: 0.012 * w, rz: 0.01 * w, weights: [{ bone: 'Hair_B_2', weight: 1 }] },
        ],
      });
    }
  }

  private applyCreaseAwareSmoothNormals(
    geo: THREE.BufferGeometry,
    positions: number[],
    creaseCos = 0.28
  ): void {
  const vertCount = positions.length / 3;
  const triCount = Math.floor(vertCount / 3);
  const faceNormals = new Float32Array(triCount * 3);
  const posToTris = new Map<string, number[]>();

  for (let t = 0; t < triCount; t++) {
    const i0 = t * 9;
    const ax = positions[i0];
    const ay = positions[i0 + 1];
    const az = positions[i0 + 2];
    const bx = positions[i0 + 3];
    const by = positions[i0 + 4];
    const bz = positions[i0 + 5];
    const cx = positions[i0 + 6];
    const cy = positions[i0 + 7];
    const cz = positions[i0 + 8];

    const abx = bx - ax;
    const aby = by - ay;
    const abz = bz - az;
    const acx = cx - ax;
    const acy = cy - ay;
    const acz = cz - az;

    // Area-weighted unnormalized cross product
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const nOff = t * 3;
    faceNormals[nOff] = nx;
    faceNormals[nOff + 1] = ny;
    faceNormals[nOff + 2] = nz;

    for (let k = 0; k < 3; k++) {
      const vOff = i0 + k * 3;
      const key = `${Math.round(positions[vOff] * 5000)}_${Math.round(positions[vOff + 1] * 5000)}_${Math.round(positions[vOff + 2] * 5000)}`;
      let list = posToTris.get(key);
      if (!list) {
        list = [];
        posToTris.set(key, list);
      }
      list.push(t);
    }
  }

  const outNormals = new Float32Array(positions.length);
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
      const key = `${Math.round(positions[vOff] * 5000)}_${Math.round(positions[vOff + 1] * 5000)}_${Math.round(positions[vOff + 2] * 5000)}`;
      const neighbors = posToTris.get(key);
      let sx = 0;
      let sy = 0;
      let sz = 0;
      if (neighbors) {
        for (let i = 0; i < neighbors.length; i++) {
          const nt = neighbors[i];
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
      if (sLen > 1e-8) {
        outNormals[vOff] = sx / sLen;
        outNormals[vOff + 1] = sy / sLen;
        outNormals[vOff + 2] = sz / sLen;
      } else {
        outNormals[vOff] = ux;
        outNormals[vOff + 1] = uy;
        outNormals[vOff + 2] = uz;
      }
    }
  }
  geo.setAttribute('normal', new THREE.BufferAttribute(outNormals, 3));
}

  /**
   * Emits SkinnedMeshes attached directly to rig.root and bound to rig.skeleton.
   * Returns list of body meshes (for hit-flash compatibility) and total triangle count audit.
   */
  public finalizeToRig(
    palette: MaterialPalette,
    registry: ResourceRegistry,
    elementalTrimMat: THREE.Material,
    armorMatOverride?: THREE.Material
  ): {
    parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
    totalTriangles: number;
  } {
    const matMap: Record<CharacterMatBucket, THREE.Material> = {
      skin: palette.charSkin,
      hair: palette.charHair,
      cloth: palette.charCloth,
      leather: palette.charLeather,
      armor: armorMatOverride ?? palette.charArmor,
      trim: elementalTrimMat,
    };

    const parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }> = [];
    let totalTriangles = 0;

    for (const key of Object.keys(this.buckets) as CharacterMatBucket[]) {
      const buf = this.buckets[key];
      if (buf.triCount === 0) continue;
      totalTriangles += buf.triCount;

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(buf.positions, 3));
      const vertCount = buf.positions.length / 3;
      const uvs = new Float32Array(vertCount * 2);
      for (let v = 0; v < vertCount; v++) {
        const px = buf.positions[v * 3];
        const py = buf.positions[v * 3 + 1];
        const pz = buf.positions[v * 3 + 2];
        uvs[v * 2] = (px + pz) * 1.4;
        uvs[v * 2 + 1] = py * 1.4;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
      if (key !== 'trim') {
        geo.setAttribute('color', new THREE.Float32BufferAttribute(buf.colors, 3));
      }
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(buf.skinIndices, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(buf.skinWeights, 4));
      const creaseCosByBucket: Record<CharacterMatBucket, number> = {
        skin: -0.35,
        cloth: -0.15,
        hair: -0.05,
        leather: 0.12,
        armor: 0.25,
        trim: 0.1,
      };
      this.applyCreaseAwareSmoothNormals(geo, buf.positions, creaseCosByBucket[key]);
      geo.computeBoundingSphere();
      registry.trackGeo(geo);

      const mat = matMap[key];
      const mesh = new THREE.SkinnedMesh(geo, mat);
      mesh.castShadow = key !== 'trim';
      mesh.receiveShadow = key !== 'trim';
      mesh.frustumCulled = false;

      // rig.root is at identity before WORLD_RIG_SCALE is applied
      this.rig.root.add(mesh);
      mesh.bind(this.rig.skeleton, new THREE.Matrix4());

      if (key !== 'trim') {
        parts.push({ mesh, defaultMat: mat });
      }
    }

    applyRigRestPose(this.rig);
    return { parts, totalTriangles };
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
