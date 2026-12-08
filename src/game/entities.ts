import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CHARACTER_MOVESETS } from './characterMovesets';
import {
  attachPartToBone,
  buildHumanoidRig,
  CharacterRig,
  CharacterRigAnimator,
  CLASS_RIG_PROPORTIONS,
  HumanoidBoneName,
} from './characterRig';
import { ENEMY_TIER_MODS, EnemyTier, getGroundElevation, ZombieKind } from './constants';
import { ElementType, ServantClass } from './loadout';
import { colorizeGeometry, MaterialPalette, ResourceRegistry } from './materials';
import { wasmKernels } from './wasmKernels';

export interface PlayerRig {
  group: THREE.Group;
  slashMesh: THREE.Mesh;
  slashMat: THREE.MeshBasicMaterial;
  slashCoreMat: THREE.MeshBasicMaterial;
  battleAuraMesh: THREE.Mesh;
  battleAuraMat: THREE.MeshBasicMaterial;
  elementalAuraGroup: THREE.Group;
  bodyParts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
  setWeaponClass: (cls: ServantClass, elementHex: number, element?: ElementType) => void;
  playAttackClip: (clipName: string, durationSec?: number) => void;
  playSkillClip: (slot: 'skill1' | 'skill2') => void;
  playHitReact: () => void;
  updateAnimation: (dt: number, planarSpeed: number, isDashing: boolean) => void;
}

interface ClassModelBundle {
  rig: CharacterRig;
  animator: CharacterRigAnimator;
  parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
}

type MatKey = 'matte' | 'cloth' | 'metal' | 'stone' | 'trim';

interface ColorPartSpec {
  geo: THREE.BufferGeometry;
  hex: number;
  jitter?: number;
  disp?: number;
  pos?: [number, number, number];
  rot?: [number, number, number];
  scale?: [number, number, number];
}

function applyPartTransform(
  geo: THREE.BufferGeometry,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number]
): void {
  if (scale) geo.scale(scale[0], scale[1], scale[2]);
  if (rot) {
    if (rot[0]) geo.rotateX(rot[0]);
    if (rot[1]) geo.rotateY(rot[1]);
    if (rot[2]) geo.rotateZ(rot[2]);
  }
  if (pos) geo.translate(pos[0], pos[1], pos[2]);
}

function mergeColorizedParts(
  parts: ColorPartSpec[],
  registry: ResourceRegistry
): THREE.BufferGeometry {
  const prepped: THREE.BufferGeometry[] = [];
  for (const p of parts) {
    applyPartTransform(p.geo, p.pos, p.rot, p.scale);
    const colored = colorizeGeometry(p.geo, p.hex, p.jitter ?? 0.035, undefined, p.disp ?? 0);
    if (colored.attributes.uv) colored.deleteAttribute('uv');
    if (colored.attributes.tangent) colored.deleteAttribute('tangent');
    prepped.push(colored);
  }
  const merged = mergeGeometries(prepped, false);
  for (const g of prepped) g.dispose();
  if (!merged) {
    return colorizeGeometry(new THREE.BoxGeometry(0.4, 0.4, 0.4), 0x94a3b8, 0.03, registry);
  }
  return registry.trackGeo(merged);
}

function mergeTrimParts(
  parts: ColorPartSpec[],
  registry: ResourceRegistry
): THREE.BufferGeometry {
  const prepped: THREE.BufferGeometry[] = [];
  for (const p of parts) {
    applyPartTransform(p.geo, p.pos, p.rot, p.scale);
    const nonIdx = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    if (nonIdx !== p.geo) p.geo.dispose();
    if (nonIdx.attributes.uv) nonIdx.deleteAttribute('uv');
    if (nonIdx.attributes.color) nonIdx.deleteAttribute('color');
    if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
    prepped.push(nonIdx);
  }
  const merged = mergeGeometries(prepped, false);
  for (const g of prepped) g.dispose();
  if (!merged) {
    return registry.trackGeo(new THREE.OctahedronGeometry(0.04, 1));
  }
  return registry.trackGeo(merged);
}

// Reusable procedural sculpting builders (fresh BufferGeometry per call for safe merging)
const gBox = (w: number, h: number, d: number, ws = 1, hs = 1, ds = 1) =>
  new THREE.BoxGeometry(w, h, d, ws, hs, ds);

const gSphere = (r: number, ws = 12, hs = 9) =>
  new THREE.SphereGeometry(r, ws, hs);

const gCyl = (rt: number, rb: number, h: number, radial = 10, heightSegs = 2, open = false, ts = 0, tl = Math.PI * 2) =>
  new THREE.CylinderGeometry(rt, rb, h, radial, heightSegs, open, ts, tl);

const gCone = (r: number, h: number, radial = 8, heightSegs = 2) =>
  new THREE.ConeGeometry(r, h, radial, heightSegs);

const gTorus = (r: number, tube: number, radialSegs = 8, tubularSegs = 16, arc = Math.PI * 2) =>
  new THREE.TorusGeometry(r, tube, radialSegs, tubularSegs, arc);

const gLathe = (
  profile: Array<[number, number]>,
  radialSegs = 12,
  phiStart = 0,
  phiLength = Math.PI * 2
) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)),
    radialSegs,
    phiStart,
    phiLength
  );

const gTube = (
  pts: Array<[number, number, number]>,
  tubularSegs = 16,
  radius = 0.024,
  radialSegs = 8,
  closed = false
) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
    tubularSegs,
    radius,
    radialSegs,
    closed
  );

function gLimbLathe(rTop: number, rMid: number, rBot: number, height: number, radial = 12): THREE.BufferGeometry {
  const hh = height * 0.5;
  return gLathe(
    [
      [0, -hh],
      [rBot * 0.78, -hh + height * 0.03],
      [rBot, -hh + height * 0.14],
      [rMid * 1.04, -hh * 0.15],
      [rMid, hh * 0.25],
      [rTop, hh - height * 0.14],
      [rTop * 0.78, hh - height * 0.03],
      [0, hh],
    ],
    radial
  );
}

/**
 * Builds all 7 distinct high-detail Servant Class character models (>1,500 tris each)
 * rigged to the 33-bone humanoid skeleton and merged per bone/material for 60 FPS mobile efficiency:
 * - Saber: Blonde knight in silver plate cuirass, layered pauldrons & royal-blue battle skirt + broadsword
 * - Archer: Chestnut-haired ranger in forest-green hooded cloak, leather brigandine, quiver + recurve bow
 * - Lancer: Spiky blue-haired spearman in sleek segmented crimson armor + long barbed crimson lance
 * - Rider: Young brown-haired scout in cropped slate-blue cape, sage tunic, pouches + curved cutlass
 * - Caster: Long dark-haired mage in regal purple & gold bell-sleeved robes + levitating crystal staff
 * - Assassin: Hooded & masked shinobi in matte-black stealth tunic, shadow cloak + dual reverse daggers
 * - Berserker: Towering blonde barbarian with muscular sculpted chest, spiked iron pauldrons/bracers + battleaxe
 */
export function createPlayerRig(palette: MaterialPalette, registry: ResourceRegistry): PlayerRig {
  const group = new THREE.Group();
  const bodyParts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }> = [];

  const shadow = new THREE.Mesh(palette.shadowGeo, palette.contactShadow);
  shadow.position.y = 0.03;
  group.add(shadow);

  const elementalTrimMat = registry.trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff5a36 })
  );

  const WORLD_RIG_SCALE = 1.42;

  const buildClassBundle = (cls: ServantClass): ClassModelBundle => {
    const rig = buildHumanoidRig(cls);
    rig.root.scale.setScalar(WORLD_RIG_SCALE);
    const prof = CLASS_RIG_PROPORTIONS[cls];
    const h = prof.heightScale;
    const w = prof.shoulderWidthScale;
    const lr = prof.limbRadiusScale;
    const parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }> = [];

    // Accumulate parts by (target Object3D, material key) and merge into 1 mesh per bucket
    const buckets = new Map<THREE.Object3D, Partial<Record<MatKey, ColorPartSpec[]>>>();

    const qObj = (
      target: THREE.Object3D,
      matKey: MatKey,
      geo: THREE.BufferGeometry,
      hex: number,
      pos?: [number, number, number],
      rot?: [number, number, number],
      scale?: [number, number, number],
      jitter = 0.03,
      disp = 0
    ) => {
      let byMat = buckets.get(target);
      if (!byMat) {
        byMat = {};
        buckets.set(target, byMat);
      }
      let list = byMat[matKey];
      if (!list) {
        list = [];
        byMat[matKey] = list;
      }
      list.push({ geo, hex, pos, rot, scale, jitter, disp });
    };

    const qBone = (
      boneName: HumanoidBoneName,
      matKey: MatKey,
      geo: THREE.BufferGeometry,
      hex: number,
      pos?: [number, number, number],
      rot?: [number, number, number],
      scale?: [number, number, number],
      jitter = 0.03,
      disp = 0
    ) => {
      const bone = rig.bones[boneName];
      if (bone) qObj(bone, matKey, geo, hex, pos, rot, scale, jitter, disp);
    };

    const matLookup: Record<Exclude<MatKey, 'trim'>, THREE.Material> = {
      matte: palette.matte,
      cloth: palette.cloth,
      metal: palette.metal,
      stone: palette.stone,
    };

    const flushBuckets = () => {
      for (const [target, byMat] of buckets.entries()) {
        for (const [keyStr, specs] of Object.entries(byMat)) {
          if (!specs || specs.length === 0) continue;
          const mKey = keyStr as MatKey;
          if (mKey === 'trim') {
            const geo = mergeTrimParts(specs, registry);
            const mesh = new THREE.Mesh(geo, elementalTrimMat);
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            target.add(mesh);
          } else {
            const mat = matLookup[mKey];
            const geo = mergeColorizedParts(specs, registry);
            const mesh = new THREE.Mesh(geo, mat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            target.add(mesh);
            parts.push({ mesh, defaultMat: mat });
          }
        }
      }
      buckets.clear();
    };

    const addSculptedHead = (
      skinHex: number,
      irisHex: number,
      browHex: number,
      opts?: { narrowEyes?: boolean; sternBrow?: boolean }
    ) => {
      // Sculpted cranium + tapered jaw + nose bridge + ears + sclera + iris + brows
      qBone('Head', 'matte', gSphere(0.152 * h, 14, 10), skinHex, [0, 0.088 * h, 0.008], undefined, [0.92, 1.04, 0.94], 0.016);
      qBone('Head', 'matte', gCone(0.115 * h, 0.14 * h, 10, 1), skinHex, [0, -0.005 * h, 0.028 * h], [Math.PI, 0, 0], [0.95, 1, 0.85], 0.015);
      // Neck cylinder
      qBone('Neck', 'matte', gLimbLathe(0.056 * lr, 0.06 * lr, 0.068 * lr, 0.13 * h, 10), skinHex, [0, 0.045 * h, 0], undefined, undefined, 0.015);
      // Nose bridge
      qBone('Head', 'matte', gCone(0.022 * h, 0.058 * h, 6, 1), skinHex, [0, 0.068 * h, 0.148 * h], [0.42, 0, 0], undefined, 0.012);
      // Ears
      for (const s of [1, -1] as const) {
        qBone('Head', 'matte', gSphere(0.032 * h, 8, 6), skinHex, [0.14 * h * s, 0.075 * h, -0.005 * h], undefined, [0.48, 1.08, 0.72], 0.015);
      }
      // Eyes & Brows
      if (opts?.narrowEyes) {
        for (const s of [1, -1] as const) {
          qBone('Head', 'stone', gBox(0.048 * h, 0.018 * h, 0.025 * h), 0xe2e8f0, [0.05 * h * s, 0.088 * h, 0.136 * h], [0, 0.15 * s, -0.08 * s], undefined, 0.01);
          qBone('Head', 'matte', gBox(0.02 * h, 0.016 * h, 0.028 * h), irisHex, [0.048 * h * s, 0.088 * h, 0.138 * h], undefined, undefined, 0.01);
        }
      } else {
        for (const s of [1, -1] as const) {
          // Sclera + Iris + Upper Eyelash/Lid + Brow
          qBone('Head', 'stone', gSphere(0.025 * h, 8, 6), 0xf8fafc, [0.05 * h * s, 0.086 * h, 0.128 * h], undefined, [1.15, 0.85, 0.55], 0.008);
          qBone('Head', 'matte', gSphere(0.017 * h, 8, 6), irisHex, [0.049 * h * s, 0.086 * h, 0.136 * h], undefined, [1.0, 1.05, 0.55], 0.01);
          qBone('Head', 'matte', gBox(0.05 * h, 0.011 * h, 0.02 * h), 0x1e293b, [0.05 * h * s, 0.103 * h, 0.136 * h], [0, 0.12 * s, -0.06 * s], undefined, 0.01);
          const browAngle = opts?.sternBrow ? -0.22 * s : 0.06 * s;
          qBone('Head', 'matte', gBox(0.054 * h, 0.014 * h, 0.022 * h), browHex, [0.052 * h * s, 0.122 * h, 0.134 * h], [0, 0.1 * s, browAngle], undefined, 0.015);
        }
      }
      // Subtle mouth line
      qBone('Head', 'matte', gBox(0.042 * h, 0.009 * h, 0.018 * h), 0xc08474, [0, 0.03 * h, 0.135 * h], undefined, undefined, 0.01);
    };

    const addHairCrown = (hex: number, scaleVec: [number, number, number] = [1.04, 0.98, 1.06]) => {
      qBone('Head', 'cloth', gSphere(0.164 * h, 14, 10), hex, [0, 0.112 * h, -0.016], undefined, scaleVec, 0.035, 0.006);
    };

    const addSculptedLimbs = (opts: {
      upperHex: number;
      upperMat: MatKey;
      foreHex: number;
      foreMat: MatKey;
      handHex: number;
      handMat?: MatKey;
      thighHex: number;
      thighMat: MatKey;
      shinHex: number;
      shinMat: MatKey;
      footHex: number;
      footMat: MatKey;
      soleHex?: number;
      bellSleeves?: boolean;
      bootCuffHex?: number;
      bootCuffMat?: MatKey;
    }) => {
      const hMat = opts.handMat ?? 'matte';
      for (const side of ['L', 'R'] as const) {
        const s = side === 'L' ? 1 : -1;
        const uBone = side === 'L' ? 'UpperArm_L' : 'UpperArm_R';
        const fBone = side === 'L' ? 'Forearm_L' : 'Forearm_R';
        const handBone = side === 'L' ? 'Hand_L' : 'Hand_R';
        const thBone = side === 'L' ? 'Thigh_L' : 'Thigh_R';
        const shBone = side === 'L' ? 'Shin_L' : 'Shin_R';
        const ftBone = side === 'L' ? 'Foot_L' : 'Foot_R';
        const toeBone = side === 'L' ? 'Toe_L' : 'Toe_R';

        // Sculpted Upper Arm + Elbow cap
        qBone(uBone, opts.upperMat, gLimbLathe(0.066 * lr, 0.062 * lr, 0.052 * lr, 0.275 * h, 12), opts.upperHex, [0, -0.13 * h, 0]);
        qBone(uBone, opts.upperMat, gSphere(0.052 * lr, 8, 6), opts.upperHex, [0, -0.255 * h, 0]);

        // Sculpted Forearm (or flaring bell-sleeve)
        if (opts.bellSleeves) {
          qBone(
            fBone,
            opts.foreMat,
            gLathe(
              [
                [0.055 * lr, 0.13 * h],
                [0.068 * lr, 0.04 * h],
                [0.105 * lr, -0.05 * h],
                [0.145 * lr, -0.125 * h],
                [0.12 * lr, -0.135 * h],
                [0.06 * lr, -0.11 * h],
              ],
              14
            ),
            opts.foreHex,
            [0, -0.125 * h, 0]
          );
        } else {
          qBone(fBone, opts.foreMat, gLimbLathe(0.058 * lr, 0.062 * lr, 0.048 * lr, 0.255 * h, 12), opts.foreHex, [0, -0.125 * h, 0]);
        }

        // Articulated Sculpted Hand: Palm + Knuckle bevel + Thumb
        qBone(handBone, hMat, gBox(0.068 * lr, 0.088 * h, 0.082 * lr, 2, 2, 2), opts.handHex, [0, -0.025 * h, 0.006]);
        qBone(handBone, hMat, gSphere(0.046 * lr, 8, 6), opts.handHex, [0, -0.058 * h, 0.012], undefined, [0.95, 1.15, 0.88]);
        qBone(handBone, hMat, gCyl(0.016 * lr, 0.02 * lr, 0.056 * h, 6, 1), opts.handHex, [-0.036 * lr * s, -0.025 * h, 0.032 * lr], [0.4, 0, -0.5 * s]);

        // Sculpted Thigh + Knee joint
        qBone(thBone, opts.thighMat, gLimbLathe(0.092 * lr, 0.086 * lr, 0.068 * lr, 0.425 * h, 12), opts.thighHex, [0, -0.2 * h, 0]);
        qBone(thBone, opts.thighMat, gSphere(0.068 * lr, 8, 6), opts.thighHex, [0, -0.4 * h, 0]);

        // Sculpted Shin with calf contour + optional folded boot cuff
        qBone(
          shBone,
          opts.shinMat,
          gLathe(
            [
              [0, -0.21 * h],
              [0.054 * lr, -0.19 * h],
              [0.058 * lr, -0.1 * h],
              [0.078 * lr, 0.04 * h],
              [0.074 * lr, 0.16 * h],
              [0.066 * lr, 0.205 * h],
              [0, 0.21 * h],
            ],
            12
          ),
          opts.shinHex,
          [0, -0.2 * h, 0]
        );
        if (opts.bootCuffHex !== undefined) {
          qBone(
            shBone,
            opts.bootCuffMat ?? opts.shinMat,
            gLathe(
              [
                [0.074 * lr, -0.055 * h],
                [0.092 * lr, -0.03 * h],
                [0.096 * lr, 0.045 * h],
                [0.076 * lr, 0.055 * h],
              ],
              12
            ),
            opts.bootCuffHex,
            [0, -0.095 * h, 0]
          );
        }

        // Sculpted Boot (Ankle collar + Heel + Instep + Toe Cap + Sole on Toe_L/R!)
        qBone(ftBone, opts.footMat, gSphere(0.064 * lr, 10, 8), opts.footHex, [0, -0.02 * h, -0.015 * h], undefined, [0.92, 0.86, 1.25]);
        qBone(ftBone, opts.footMat, gBox(0.116 * lr, 0.072 * h, 0.145 * h, 2, 1, 2), opts.footHex, [0, -0.045 * h, 0.015 * h]);
        qBone(ftBone, 'matte', gBox(0.122 * lr, 0.026 * h, 0.155 * h, 2, 1, 2), opts.soleHex ?? 0x1e293b, [0, -0.078 * h, 0.012 * h]);
        qBone(toeBone, opts.footMat, gSphere(0.062 * lr, 10, 7), opts.footHex, [0, 0.015 * h, -0.015 * h], undefined, [1.0, 0.72, 1.38]);
        qBone(toeBone, 'matte', gBox(0.118 * lr, 0.024 * h, 0.1 * h, 2, 1, 2), opts.soleHex ?? 0x1e293b, [0, -0.018 * h, -0.01 * h]);
      }
    };

    const addTorsoCore = (
      hipsHex: number,
      hipsMat: MatKey,
      chestHex: number,
      chestMat: MatKey,
      collarHex?: number,
      collarMat?: MatKey
    ) => {
      qBone(
        'Hips',
        hipsMat,
        gLathe(
          [
            [0, -0.09 * h],
            [0.165 * w, -0.07 * h],
            [0.172 * w, 0.01 * h],
            [0.148 * w, 0.09 * h],
            [0, 0.1 * h],
          ],
          12
        ),
        hipsHex,
        [0, 0.04 * h, 0],
        undefined,
        [1.06, 1, 0.82]
      );
      qBone(
        'Spine',
        chestMat,
        gLathe(
          [
            [0, -0.09 * h],
            [0.142 * w, -0.07 * h],
            [0.152 * w, 0.03 * h],
            [0.17 * w, 0.12 * h],
            [0, 0.13 * h],
          ],
          12
        ),
        chestHex,
        [0, 0.06 * h, 0],
        undefined,
        [1.04, 1, 0.78]
      );
      qBone(
        'Chest',
        chestMat,
        gLathe(
          [
            [0, -0.14 * h],
            [0.162 * w, -0.12 * h],
            [0.205 * w, 0.04 * h],
            [0.212 * w, 0.13 * h],
            [0.135 * w, 0.18 * h],
            [0, 0.19 * h],
          ],
          14
        ),
        chestHex,
        [0, 0.07 * h, 0],
        undefined,
        [1.06, 1, 0.78]
      );
      if (collarHex !== undefined) {
        qBone('Chest', collarMat ?? chestMat, gTorus(0.105 * w, 0.028 * h, 8, 14), collarHex, [0, 0.22 * h, 0.01], [Math.PI / 2, 0, 0]);
      }
      // Sculpted shoulder clavicle caps
      for (const side of ['L', 'R'] as const) {
        const cBone = side === 'L' ? 'Clavicle_L' : 'Clavicle_R';
        qBone(cBone, chestMat, gSphere(0.068 * lr, 8, 6), chestHex, [0.06 * w * (side === 'L' ? 1 : -1), 0, 0], undefined, [1.2, 0.9, 0.95]);
      }
    };

    if (cls === 'saber') {
      addSculptedHead(0xfce1cc, 0x10b981, 0xd97706);
      // Blonde hair crown, parted front bangs, cheek locks, back chignon bun & royal-blue ribbon
      addHairCrown(0xfacc15, [1.05, 0.98, 1.07]);
      qBone('Head', 'cloth', gCone(0.074 * h, 0.16 * h, 7, 2), 0xfde047, [0.032 * h, 0.155 * h, 0.128 * h], [2.72, 0, -0.18]);
      qBone('Head', 'cloth', gCone(0.074 * h, 0.16 * h, 7, 2), 0xfde047, [-0.032 * h, 0.155 * h, 0.128 * h], [2.72, 0, 0.18]);
      // Signature ahoge strand
      qBone('Head', 'cloth', gTube([[0, 0.25 * h, 0.02], [0.03 * h, 0.34 * h, 0.04], [0.09 * h, 0.31 * h, 0.06]], 10, 0.015 * h, 6), 0xfde047);
      for (const s of [1, -1] as const) {
        qBone('Head', 'cloth', gCone(0.052 * h, 0.23 * h, 7, 2), 0xfacc15, [0.128 * h * s, 0.035 * h, 0.078 * h], [2.95, 0, -0.18 * s]);
        qBone('Head', 'cloth', gSphere(0.068 * h, 8, 6), 0xeab308, [0.065 * h * s, 0.02 * h, -0.11 * h], undefined, [0.9, 1.35, 0.85]);
      }
      // Chignon bun + royal-blue ribbon bow
      qBone('Head', 'cloth', gSphere(0.084 * h, 10, 8), 0xeab308, [0, 0.09 * h, -0.18 * h]);
      qBone('Head', 'cloth', gTorus(0.07 * h, 0.018 * h, 6, 12), 0x1d4ed8, [0, 0.09 * h, -0.15 * h]);
      qBone('Head', 'cloth', gBox(0.14 * h, 0.048 * h, 0.028 * h, 2, 1, 1), 0x1d4ed8, [0, 0.08 * h, -0.15 * h]);

      // Royal-blue bodice + silver knight cuirass + gold filigree chest emblem
      addTorsoCore(0x1e3a8a, 'cloth', 0x1e3a8a, 'cloth', 0xf59e0b, 'metal');
      qBone(
        'Chest',
        'metal',
        gLathe(
          [
            [0.155 * w, -0.11 * h],
            [0.215 * w, 0.02 * h],
            [0.218 * w, 0.13 * h],
            [0.14 * w, 0.17 * h],
          ],
          14
        ),
        0xe2e8f0,
        [0, 0.07 * h, 0.015],
        undefined,
        [1.06, 1, 0.78]
      );
      qBone('Chest', 'metal', gBox(0.14 * w, 0.21 * h, 0.06 * w, 2, 2, 1), 0xf59e0b, [0, 0.075 * h, 0.145 * w]);
      qBone('Spine', 'metal', gBox(0.28 * w, 0.06 * h, 0.21 * w, 2, 1, 2), 0xcbd5e1, [0, 0.02 * h, 0]);
      qBone('Hips', 'metal', gTorus(0.17 * w, 0.022 * h, 6, 14), 0xf59e0b, [0, 0.09 * h, 0], [Math.PI / 2, 0, 0], [1.06, 0.84, 1]);

      // Layered silver & blue pauldrons + gauntlets
      for (const s of [1, -1] as const) {
        const uBone = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
        const fBone = s === 1 ? 'Forearm_L' : 'Forearm_R';
        qBone(uBone, 'metal', gSphere(0.105 * w, 10, 8, ), 0xe2e8f0, [0.03 * w * s, 0.015 * h, 0], [0, 0, -0.28 * s], [1.15, 0.78, 1.08]);
        qBone(uBone, 'cloth', gBox(0.16 * w, 0.026 * h, 0.17 * w, 2, 1, 2), 0x1d4ed8, [0.04 * w * s, -0.045 * h, 0], [0, 0, -0.25 * s]);
        qBone(fBone, 'metal', gLathe([[0.065 * lr, -0.09 * h], [0.08 * lr, 0.02 * h], [0.078 * lr, 0.09 * h]], 10), 0xcbd5e1, [0, -0.14 * h, 0]);
      }

      addSculptedLimbs({
        upperHex: 0x1e3a8a,
        upperMat: 'cloth',
        foreHex: 0xe2e8f0,
        foreMat: 'metal',
        handHex: 0xcbd5e1,
        handMat: 'metal',
        thighHex: 0x1e293b,
        thighMat: 'cloth',
        shinHex: 0xdbe4ee,
        shinMat: 'metal',
        footHex: 0xcbd5e1,
        footMat: 'metal',
        soleHex: 0x334155,
      });

      // Multi-pleated flared royal-blue battle skirt + white under-skirt + armored silver hip tassets
      qBone('Hips', 'cloth', gCyl(0.175 * w, 0.39 * w, 0.62 * h, 14, 3, true), 0x1d4ed8, [0, -0.3 * h, 0], undefined, [1.06, 1, 0.9]);
      qBone('Hips', 'cloth', gCyl(0.37 * w, 0.43 * w, 0.13 * h, 14, 2, true), 0xf8fafc, [0, -0.62 * h, 0], undefined, [1.06, 1, 0.9], 0.018);
      qBone('Hips', 'cloth', gBox(0.15 * w, 0.56 * h, 0.032, 2, 4, 1), 0xf8fafc, [0, -0.3 * h, 0.22 * w], [-0.14, 0, 0]);
      for (const s of [1, -1] as const) {
        const skBone = s === 1 ? 'Skirt_L' : 'Skirt_R';
        qBone(skBone, 'metal', gBox(0.085 * w, 0.39 * h, 0.24 * w, 1, 3, 2), 0xe2e8f0, [0.06 * w * s, -0.19 * h, 0], [0, 0, -0.18 * s]);
        qBone(skBone, 'metal', gBox(0.092 * w, 0.05 * h, 0.25 * w, 1, 1, 2), 0xf59e0b, [0.065 * w * s, -0.37 * h, 0], [0, 0, -0.18 * s]);
      }
      qBone('Skirt_B', 'cloth', gBox(0.32 * w, 0.45 * h, 0.065 * w, 3, 3, 1), 0x1e3a8a, [0, -0.23 * h, -0.05 * w], [0.16, 0, 0]);

      // Excalibur-inspired silver & gold broadsword with beveled fuller blade
      const swordPivot = new THREE.Group();
      swordPivot.rotation.x = Math.PI * 0.34;
      attachPartToBone(rig, 'Weapon_R', swordPivot);
      qObj(swordPivot, 'cloth', gLimbLathe(0.024, 0.021, 0.025, 0.22, 8), 0x1e3a8a, [0, 0, 0], [Math.PI / 2, 0, 0]);
      qObj(swordPivot, 'metal', gSphere(0.04, 8, 6), 0xf59e0b, [0, 0, -0.125]);
      qObj(swordPivot, 'metal', gBox(0.26, 0.048, 0.062, 3, 1, 1), 0xf59e0b, [0, 0, 0.11]);
      qObj(swordPivot, 'trim', new THREE.OctahedronGeometry(0.044, 1), 0xffffff, [0, 0, 0.11]);
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, -0.044);
      bladeShape.lineTo(0.86, -0.032);
      bladeShape.lineTo(1.06, 0);
      bladeShape.lineTo(0.86, 0.032);
      bladeShape.lineTo(0, 0.044);
      bladeShape.closePath();
      const sBladeGeo = new THREE.ExtrudeGeometry(bladeShape, {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 2,
      });
      sBladeGeo.rotateY(-Math.PI / 2);
      qObj(swordPivot, 'metal', sBladeGeo, 0xf8fafc, [0.009, 0, 0.13], undefined, undefined, 0.02);
    } else if (cls === 'archer') {
      addSculptedHead(0xf3cbb0, 0x65a30d, 0x5c3a21);
      // Side-parted chestnut hair + cheek/back locks
      addHairCrown(0x6b4423, [1.04, 0.99, 1.07]);
      qBone('Head', 'cloth', gCone(0.095 * h, 0.17 * h, 7, 2), 0x5c3a21, [-0.045 * h, 0.135 * h, 0.125 * h], [2.65, 0.22, 0.3]);
      qBone('Head', 'cloth', gCone(0.068 * h, 0.25 * h, 7, 2), 0x6b4423, [-0.128 * h, 0.02 * h, 0.055 * h], [3.0, 0, 0.16]);
      qBone('Head', 'cloth', gCone(0.058 * h, 0.23 * h, 7, 2), 0x6b4423, [0.124 * h, 0.03 * h, 0.045 * h], [3.0, 0, -0.16]);

      // Leather brigandine vest over forest-olive tunic + sculpted hood cowl
      addTorsoCore(0x3f6212, 'cloth', 0x5c3a21, 'matte', 0x2d4a2b, 'cloth');
      qBone('Chest', 'cloth', gLathe([[0.27 * w, -0.06 * h], [0.24 * w, 0.04 * h], [0.18 * w, 0.11 * h]], 14), 0x2d4a2b, [0, 0.17 * h, -0.01], undefined, [1.08, 1, 0.95]);
      qBone('Chest', 'matte', gBox(0.32 * w, 0.05 * h, 0.22 * w, 2, 1, 2), 0x3e2723, [0, -0.07 * h, 0.005]);
      qBone('Chest', 'matte', gBox(0.065 * w, 0.28 * h, 0.22 * w, 1, 2, 2), 0x4a2c18, [0.04 * w, 0.06 * h, 0.01], [0, 0, 0.42]);
      qBone('Chest', 'trim', new THREE.OctahedronGeometry(0.042, 1), 0xffffff, [0, 0.185 * h, 0.168 * w]);

      // Flowing 3-panel forest-green ranger cloak (subdivided for sculpted folds)
      qBone('Cloak_B', 'cloth', gBox(0.44 * w, 0.96 * h, 0.048, 4, 5, 1), 0x2d4a2b, [0, -0.46 * h, -0.04], undefined, undefined, 0.045);
      qBone('Cloak_L', 'cloth', gBox(0.19 * w, 0.88 * h, 0.15 * w, 2, 5, 2), 0x365314, [0.05 * w, -0.42 * h, 0.02], undefined, undefined, 0.045);
      qBone('Cloak_R', 'cloth', gBox(0.19 * w, 0.88 * h, 0.15 * w, 2, 5, 2), 0x365314, [-0.05 * w, -0.42 * h, 0.02], undefined, undefined, 0.045);

      // Back quiver with 5 fletched arrows
      const quiverPivot = new THREE.Group();
      quiverPivot.position.set(-0.08 * w, 0.04 * h, -0.05);
      quiverPivot.rotation.set(0.15, 0, -0.42);
      attachPartToBone(rig, 'Back_Mount', quiverPivot);
      qObj(quiverPivot, 'matte', gLathe([[0, -0.24], [0.054, -0.23], [0.066, 0.2], [0.072, 0.24], [0.054, 0.24]], 10), 0x4a2c18);
      for (const [ax, az] of [[-0.024, 0.01], [0, -0.018], [0.024, 0.012], [-0.014, -0.018], [0.014, 0.02]]) {
        qObj(quiverPivot, 'matte', gCyl(0.009, 0.009, 0.24, 6, 1), 0xd97706, [ax, 0.28, az]);
        qObj(quiverPivot, 'trim', gBox(0.014, 0.07, 0.044), 0xffffff, [ax, 0.37, az]);
      }

      addSculptedLimbs({
        upperHex: 0x3f6212,
        upperMat: 'cloth',
        foreHex: 0x4a2c18,
        foreMat: 'matte',
        handHex: 0xf3cbb0,
        thighHex: 0x365314,
        thighMat: 'cloth',
        shinHex: 0x4a2c18,
        shinMat: 'matte',
        footHex: 0x3e2723,
        footMat: 'matte',
        bootCuffHex: 0x5c3a21,
        bootCuffMat: 'matte',
      });

      // Curved Recurve Bow in Left Hand + Arrow in Right Hand
      const bowCurve = gTube(
        [
          [0, -0.46, -0.18],
          [0, -0.34, -0.02],
          [0, -0.14, 0.16],
          [0, 0, 0.22],
          [0, 0.14, 0.16],
          [0, 0.34, -0.02],
          [0, 0.46, -0.18],
        ],
        20,
        0.026,
        8,
        false
      );
      qBone('Weapon_L', 'matte', bowCurve, 0x6b4423);
      qBone('Weapon_L', 'metal', gCyl(0.032, 0.032, 0.16, 8, 1), 0x92400e, [0, 0, 0.22]);
      qBone('Weapon_L', 'cloth', gCyl(0.007, 0.007, 0.92, 6, 1), 0xe2e8f0, [0, 0, -0.175]);
      qBone('Weapon_L', 'trim', new THREE.OctahedronGeometry(0.038, 1), 0xffffff, [0, 0, 0.255]);

      const arrowPivot = new THREE.Group();
      arrowPivot.rotation.x = Math.PI * 0.25;
      attachPartToBone(rig, 'Weapon_R', arrowPivot);
      qObj(arrowPivot, 'matte', gCyl(0.011, 0.011, 0.68, 6, 1), 0xa16207, [0, 0, 0.22], [Math.PI / 2, 0, 0]);
      qObj(arrowPivot, 'metal', gCone(0.038, 0.13, 6, 1), 0xe2e8f0, [0, 0, 0.58], [Math.PI / 2, 0, 0]);
      qObj(arrowPivot, 'trim', gBox(0.015, 0.068, 0.095), 0xffffff, [0, 0, -0.08]);
    } else if (cls === 'lancer') {
      addSculptedHead(0xf3cbb0, 0xdc2626, 0x1d4ed8);
      // Spiky swept-back cobalt-blue hair + nape tail
      addHairCrown(0x1d4ed8, [1.02, 0.98, 1.05]);
      for (const [sx, sy, sz, rx, rz] of [
        [0, 0.23 * h, 0.02, -0.45, 0],
        [0.08 * h, 0.21 * h, -0.02, -0.5, -0.45],
        [-0.08 * h, 0.21 * h, -0.02, -0.5, 0.45],
        [0.11 * h, 0.14 * h, -0.06 * h, -0.85, -0.55],
        [-0.11 * h, 0.14 * h, -0.06 * h, -0.85, 0.55],
        [0, 0.18 * h, -0.12 * h, -1.1, 0],
        [0, -0.02 * h, -0.16 * h, 2.75, 0],
      ]) {
        qBone('Head', 'cloth', gCone(0.056 * h, 0.19 * h, 6, 2), 0x2563eb, [sx, sy, sz], [rx, 0, rz]);
      }

      // Segmented crimson-maroon battle suit + slate ribbing
      addTorsoCore(0x4c0519, 'metal', 0x881337, 'metal', 0x334155, 'matte');
      qBone('Chest', 'metal', gBox(0.3 * w, 0.17 * h, 0.21 * w, 3, 2, 2), 0x9f1239, [0, 0.115 * h, 0.02]);
      qBone('Spine', 'matte', gBox(0.24 * w, 0.15 * h, 0.19 * w, 2, 2, 2), 0x334155, [0, 0.03 * h, 0.01]);
      qBone('Chest', 'trim', new THREE.OctahedronGeometry(0.036, 1), 0xffffff, [0, 0.13 * h, 0.14 * w]);

      for (const s of [1, -1] as const) {
        const uBone = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
        const skBone = s === 1 ? 'Skirt_L' : 'Skirt_R';
        const shBone = s === 1 ? 'Shin_L' : 'Shin_R';
        qBone(uBone, 'metal', gBox(0.15 * w, 0.11 * h, 0.17 * w, 2, 2, 2), 0x9f1239, [0.03 * w * s, 0.02 * h, 0], [0, 0, -0.32 * s]);
        qBone(uBone, 'metal', gCone(0.045 * w, 0.11 * h, 6, 1), 0xbe123c, [0.08 * w * s, 0.09 * h, 0], [0, 0, -0.55 * s]);
        qBone(skBone, 'metal', gBox(0.092 * w, 0.29 * h, 0.21 * w, 1, 2, 2), 0x9f1239, [0.04 * w * s, -0.14 * h, 0], [0, 0, -0.16 * s]);
        qBone(shBone, 'metal', gCone(0.068 * lr, 0.15 * h, 6, 2), 0xbe123c, [0, -0.02 * h, 0.062 * lr], [0.25, 0, 0]);
      }

      addSculptedLimbs({
        upperHex: 0x881337,
        upperMat: 'metal',
        foreHex: 0x9f1239,
        foreMat: 'metal',
        handHex: 0x4c0519,
        handMat: 'metal',
        thighHex: 0x881337,
        thighMat: 'metal',
        shinHex: 0x9f1239,
        shinMat: 'metal',
        footHex: 0x475569,
        footMat: 'metal',
        soleHex: 0x1e293b,
      });

      // Long barbed crimson lance (Gae Bolg silhouette)
      const lancePivot = new THREE.Group();
      lancePivot.rotation.x = Math.PI * 0.11;
      attachPartToBone(rig, 'Weapon_R', lancePivot);
      qObj(lancePivot, 'metal', gCyl(0.026, 0.024, 1.96, 10, 3), 0x9f1239, [0, 0, 0.25], [Math.PI / 2, 0, 0]);
      qObj(lancePivot, 'metal', gCone(0.096, 0.26, 8, 2), 0xbe123c, [0, 0, 0.86], [Math.PI / 2, 0, 0]);
      qObj(lancePivot, 'metal', gCone(0.078, 0.2, 8, 2), 0xbe123c, [0, 0, 0.68], [Math.PI / 2, 0, 0]);
      qObj(lancePivot, 'metal', gCone(0.088, 0.58, 6, 3), 0xe11d48, [0, 0, 1.25], [Math.PI / 2, 0, 0]);
      qObj(lancePivot, 'trim', gCone(0.045, 0.22, 6, 2), 0xffffff, [0, 0, -0.78], [-Math.PI / 2, 0, 0]);
    } else if (cls === 'rider') {
      addSculptedHead(0xf5d0b5, 0x92400e, 0x7c4324);
      // Tousled warm-brown scout hair
      addHairCrown(0x7c4324, [1.05, 0.98, 1.05]);
      qBone('Head', 'cloth', gCone(0.07 * h, 0.16 * h, 6, 2), 0x8b4c28, [0.05 * h, 0.15 * h, 0.13 * h], [2.75, 0, -0.22]);
      qBone('Head', 'cloth', gCone(0.07 * h, 0.16 * h, 6, 2), 0x7c4324, [-0.07 * h, 0.15 * h, 0.12 * h], [2.75, 0, 0.25]);
      qBone('Head', 'cloth', gCone(0.06 * h, 0.18 * h, 6, 2), 0x7c4324, [0.12 * h, 0.05 * h, 0.03 * h], [2.9, 0, -0.22]);
      qBone('Head', 'cloth', gCone(0.06 * h, 0.18 * h, 6, 2), 0x7c4324, [-0.12 * h, 0.05 * h, 0.03 * h], [2.9, 0, 0.22]);

      // Pale sage-cream tunic + leather belt & dual explorer pouches
      addTorsoCore(0xcbd5c0, 'cloth', 0xcbd5c0, 'cloth', 0x3b5978, 'cloth');
      qBone('Hips', 'matte', gBox(0.32 * w, 0.058 * h, 0.24 * w, 2, 1, 2), 0x5c3a21, [0, 0.04 * h, 0]);
      qBone('Hips', 'metal', gBox(0.07 * w, 0.07 * h, 0.04 * w, 1, 1, 1), 0xf59e0b, [0, 0.04 * h, 0.12 * w]);
      for (const s of [1, -1] as const) {
        qBone('Hips', 'matte', gBox(0.082 * w, 0.12 * h, 0.115 * w, 2, 2, 2), 0x78350f, [0.175 * w * s, 0, 0.03]);
      }

      // Cropped slate-blue hooded traveler cape + scout backpack & bedroll
      qBone('Chest', 'cloth', gLathe([[0.31 * w, -0.07 * h], [0.25 * w, 0.05 * h], [0.19 * w, 0.11 * h]], 14), 0x3b5978, [0, 0.16 * h, 0], undefined, [1.08, 1, 0.94]);
      qBone('Chest', 'trim', new THREE.OctahedronGeometry(0.038, 1), 0xffffff, [0, 0.18 * h, 0.16 * w]);
      qBone('Cloak_B', 'cloth', gBox(0.42 * w, 0.68 * h, 0.048, 4, 4, 1), 0x3b5978, [0, -0.32 * h, -0.03], undefined, undefined, 0.04);
      qBone('Cloak_L', 'cloth', gBox(0.18 * w, 0.62 * h, 0.14 * w, 2, 4, 2), 0x476b8f, [0.05 * w, -0.29 * h, 0.02], undefined, undefined, 0.04);
      qBone('Cloak_R', 'cloth', gBox(0.18 * w, 0.62 * h, 0.14 * w, 2, 4, 2), 0x476b8f, [-0.05 * w, -0.29 * h, 0.02], undefined, undefined, 0.04);
      qBone('Back_Mount', 'matte', gBox(0.26 * w, 0.28 * h, 0.14 * w, 2, 2, 2), 0x5c4033, [0, 0.03 * h, -0.05]);
      qBone('Back_Mount', 'cloth', gCyl(0.055 * w, 0.055 * w, 0.3 * w, 10, 2), 0x94a3b8, [0, 0.19 * h, -0.05], [0, 0, Math.PI / 2]);

      addSculptedLimbs({
        upperHex: 0x3b5978,
        upperMat: 'cloth',
        foreHex: 0xcbd5c0,
        foreMat: 'cloth',
        handHex: 0x5c3a21,
        handMat: 'matte',
        thighHex: 0x5c4033,
        thighMat: 'cloth',
        shinHex: 0x4a2c18,
        shinMat: 'matte',
        footHex: 0x3e2723,
        footMat: 'matte',
        bootCuffHex: 0x78350f,
        bootCuffMat: 'matte',
      });

      // Curved scout cutlass with beveled blade & brass knuckle-bow
      const cutlassPivot = new THREE.Group();
      cutlassPivot.rotation.x = Math.PI * 0.34;
      attachPartToBone(rig, 'Weapon_R', cutlassPivot);
      qObj(cutlassPivot, 'matte', gLimbLathe(0.022, 0.02, 0.024, 0.2, 8), 0x5c3a21, [0, 0, 0], [Math.PI / 2, 0, 0]);
      qObj(cutlassPivot, 'metal', gTorus(0.088, 0.018, 6, 12, Math.PI), 0xf59e0b, [0, 0, 0.06], [0, Math.PI / 2, 0]);
      qObj(cutlassPivot, 'trim', new THREE.OctahedronGeometry(0.038, 1), 0xffffff, [0, 0, -0.11]);
      const cShape = new THREE.Shape();
      cShape.moveTo(0, -0.034);
      cShape.quadraticCurveTo(0.45, -0.052, 0.78, 0.092);
      cShape.quadraticCurveTo(0.42, 0.025, 0, 0.034);
      cShape.closePath();
      const cGeo = new THREE.ExtrudeGeometry(cShape, {
        depth: 0.016,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 2,
      });
      cGeo.rotateY(-Math.PI / 2);
      qObj(cutlassPivot, 'metal', cGeo, 0xe2e8f0, [0.008, 0, 0.1], undefined, undefined, 0.02);
    } else if (cls === 'caster') {
      addSculptedHead(0xf8dfd0, 0x7c3aed, 0x2e1065);
      // Long straight midnight-indigo hair cascading down back & shoulders
      addHairCrown(0x2e1065, [1.03, 1.0, 1.06]);
      qBone('Head', 'cloth', gBox(0.28 * h, 0.56 * h, 0.09 * h, 3, 4, 1), 0x2e1065, [0, -0.12 * h, -0.11 * h], [0.08, 0, 0]);
      for (const s of [1, -1] as const) {
        qBone('Head', 'cloth', gCone(0.048 * h, 0.36 * h, 6, 3), 0x3b0764, [0.125 * h * s, -0.04 * h, 0.06 * h], [Math.PI, 0, -0.08 * s]);
      }

      // Regal purple & gold-trimmed mage robes + inner lavender gown
      addTorsoCore(0xe9d5ff, 'cloth', 0x6b21a8, 'cloth', 0xfbbf24, 'metal');
      qBone('Hips', 'cloth', gCyl(0.15 * w, 0.38 * w, 0.78 * h, 14, 4, true), 0xe9d5ff, [0, -0.38 * h, 0], undefined, [1.0, 1, 0.88]);
      qBone('Chest', 'cloth', gLathe([[0.31 * w, -0.07 * h], [0.25 * w, 0.04 * h], [0.18 * w, 0.1 * h]], 14), 0x7e22ce, [0, 0.17 * h, 0], undefined, [1.1, 1, 0.9]);
      qBone('Chest', 'metal', gBox(0.14 * w, 0.24 * h, 0.21 * w, 2, 2, 2), 0xfbbf24, [0, 0.1 * h, 0.02]);
      qBone('Chest', 'trim', new THREE.OctahedronGeometry(0.046, 1), 0xffffff, [0, 0.16 * h, 0.16 * w]);

      // Gold-bordered purple robe outer panels on Skirt_L/R/B
      for (const s of [1, -1] as const) {
        const skBone = s === 1 ? 'Skirt_L' : 'Skirt_R';
        qBone(skBone, 'cloth', gBox(0.16 * w, 0.72 * h, 0.24 * w, 2, 4, 2), 0x6b21a8, [0.06 * w * s, -0.36 * h, 0.01], [0, 0, -0.14 * s]);
        qBone(skBone, 'metal', gBox(0.04 * w, 0.72 * h, 0.25 * w, 1, 4, 2), 0xfbbf24, [0.13 * w * s, -0.36 * h, 0.02], [0, 0, -0.14 * s]);
        qBone(s === 1 ? 'Forearm_L' : 'Forearm_R', 'metal', gTorus(0.138 * lr, 0.02 * h, 6, 14), 0xfbbf24, [0, -0.245 * h, 0], [Math.PI / 2, 0, 0]);
      }
      qBone('Skirt_B', 'cloth', gBox(0.32 * w, 0.74 * h, 0.08 * w, 3, 4, 1), 0x581c87, [0, -0.37 * h, -0.04], [0.12, 0, 0]);

      addSculptedLimbs({
        upperHex: 0x6b21a8,
        upperMat: 'cloth',
        foreHex: 0x7e22ce,
        foreMat: 'cloth',
        handHex: 0xf8dfd0,
        thighHex: 0xe9d5ff,
        thighMat: 'cloth',
        shinHex: 0xf8dfd0,
        shinMat: 'matte',
        footHex: 0x78350f,
        footMat: 'matte',
        soleHex: 0x451a03,
        bellSleeves: true,
      });

      // Tall carved staff aligned along +Z so Staff_Crystal [0, 0, 0.98*h] floats inside the golden crescent crown!
      qBone('Weapon_R', 'matte', gCyl(0.024, 0.018, 1.78 * h, 10, 3), 0x3b2314, [0, 0, 0.02 * h], [Math.PI / 2, 0, 0]);
      qBone('Weapon_R', 'metal', gTorus(0.155 * h, 0.026 * h, 8, 16, Math.PI * 1.48), 0xfbbf24, [0, 0, 0.96 * h], [0, Math.PI / 2, Math.PI * 0.28]);
      qBone('Weapon_R', 'metal', gCone(0.032, 0.14, 6, 2), 0xfbbf24, [0, 0, -0.9 * h], [-Math.PI / 2, 0, 0]);
      qBone('Staff_Crystal', 'trim', new THREE.OctahedronGeometry(0.115 * h, 1), 0xffffff, undefined, undefined, [0.75, 1.35, 0.75]);
    } else if (cls === 'assassin') {
      addSculptedHead(0xd6b89c, 0x94a3b8, 0x18181b, { narrowEyes: true });
      // Sculpted pointed charcoal shinobi hood + cowl + lower face mask
      qBone('Head', 'cloth', gCone(0.2 * h, 0.34 * h, 10, 3), 0x18181b, [0, 0.15 * h, -0.02], [-0.14, 0, 0]);
      qBone('Head', 'cloth', gCyl(0.165 * h, 0.188 * h, 0.21 * h, 12, 2, true, Math.PI * 0.35, Math.PI * 1.3), 0x18181b, [0, 0.07 * h, -0.02]);
      qBone('Head', 'cloth', gBox(0.22 * h, 0.13 * h, 0.21 * h, 2, 2, 2), 0x0f172a, [0, 0.03 * h, 0.065 * h]);

      // Fitted matte-black shinobi tunic + sash + shoulder shawl
      addTorsoCore(0x18181b, 'cloth', 0x18181b, 'cloth', 0x27272a, 'cloth');
      qBone('Hips', 'matte', gBox(0.31 * w, 0.065 * h, 0.23 * w, 2, 1, 2), 0x0f172a, [0, 0.05 * h, 0]);
      qBone('Chest', 'cloth', gLathe([[0.31 * w, -0.09 * h], [0.25 * w, 0.02 * h], [0.19 * w, 0.11 * h]], 14), 0x27272a, [0, 0.16 * h, 0], [0.06, 0, -0.05], [1.08, 1, 0.92]);
      qBone('Chest', 'trim', new THREE.OctahedronGeometry(0.036, 1), 0xffffff, [0.08 * w, 0.17 * h, 0.15 * w]);

      qBone('Cloak_B', 'cloth', gBox(0.42 * w, 0.88 * h, 0.045, 4, 5, 1), 0x18181b, [0, -0.42 * h, -0.03], undefined, undefined, 0.035);
      qBone('Cloak_L', 'cloth', gBox(0.17 * w, 0.82 * h, 0.13 * w, 2, 5, 2), 0x27272a, [0.05 * w, -0.39 * h, 0.02], undefined, undefined, 0.035);
      qBone('Cloak_R', 'cloth', gBox(0.17 * w, 0.82 * h, 0.13 * w, 2, 5, 2), 0x27272a, [-0.05 * w, -0.39 * h, 0.02], undefined, undefined, 0.035);

      addSculptedLimbs({
        upperHex: 0x18181b,
        upperMat: 'cloth',
        foreHex: 0x0f172a,
        foreMat: 'matte',
        handHex: 0x0f172a,
        thighHex: 0x18181b,
        thighMat: 'cloth',
        shinHex: 0x0f172a,
        shinMat: 'cloth',
        footHex: 0x090d16,
        footMat: 'matte',
        soleHex: 0x090d16,
      });

      // Dual curved beveled reverse-grip shinobi daggers
      for (const boneName of ['Weapon_R', 'Weapon_L'] as const) {
        const dgPivot = new THREE.Group();
        dgPivot.rotation.x = -Math.PI * 0.12;
        attachPartToBone(rig, boneName, dgPivot);
        qObj(dgPivot, 'matte', gCyl(0.018, 0.018, 0.17, 8, 1), 0x0f172a, undefined, [Math.PI / 2, 0, 0]);
        qObj(dgPivot, 'trim', gTorus(0.032, 0.008, 6, 12), 0xffffff, [0, 0, 0.09]);
        const dShape = new THREE.Shape();
        dShape.moveTo(0, -0.026);
        dShape.quadraticCurveTo(-0.26, -0.04, -0.49, 0.058);
        dShape.quadraticCurveTo(-0.22, 0.015, 0, 0.026);
        dShape.closePath();
        const dGeo = new THREE.ExtrudeGeometry(dShape, {
          depth: 0.014,
          bevelEnabled: true,
          bevelThickness: 0.005,
          bevelSize: 0.005,
          bevelSegments: 2,
        });
        dGeo.rotateY(-Math.PI / 2);
        qObj(dgPivot, 'metal', dGeo, 0xcbd5e1, [0.007, 0, -0.07], undefined, undefined, 0.02);
      }
    } else {
      // BERSERKER: Towering muscular blonde barbarian with multi-spiked iron pauldrons/bracers, tattered kilt & colossal battleaxe
      addSculptedHead(0xd4a373, 0xd97706, 0x78350f, { sternBrow: true });
      addHairCrown(0xb48a3e, [1.08, 0.99, 1.07]);
      qBone('Head', 'cloth', gBox(0.32 * h, 0.36 * h, 0.12 * h, 3, 4, 1), 0xa37a32, [0, -0.02 * h, -0.1 * h], undefined, undefined, 0.045);
      for (const s of [1, -1] as const) {
        qBone('Head', 'cloth', gCone(0.075 * h, 0.28 * h, 6, 2), 0xb48a3e, [0.14 * h * s, 0, 0.04 * h], [3.0, 0, -0.2 * s]);
      }

      // Broad bare muscular chest, abs & crossed dark-leather chest harness
      addTorsoCore(0x5c3a21, 'matte', 0xd4a373, 'matte');
      qBone('Chest', 'matte', gBox(0.31 * w, 0.15 * h, 0.22 * w, 2, 2, 2), 0xd9aa7b, [0, 0.12 * h, 0.03]);
      qBone('Chest', 'matte', gBox(0.38 * w, 0.055 * h, 0.25 * w, 2, 1, 2), 0x5c3a21, [0, 0.08 * h, 0.02], [0, 0, 0.52]);
      qBone('Chest', 'matte', gBox(0.38 * w, 0.055 * h, 0.25 * w, 2, 1, 2), 0x5c3a21, [0, 0.08 * h, 0.02], [0, 0, -0.52]);
      qBone('Chest', 'trim', new THREE.OctahedronGeometry(0.048, 1), 0xffffff, [0, 0.08 * h, 0.16 * w]);

      // Massive multi-spiked dark-iron pauldrons & spiked bracers
      for (const s of [1, -1] as const) {
        const uBone = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
        const fBone = s === 1 ? 'Forearm_L' : 'Forearm_R';
        qBone(uBone, 'metal', gSphere(0.135 * w, 10, 8), 0x57534e, [0.04 * w * s, 0.02 * h, 0], undefined, [1.15, 0.85, 1.1]);
        qBone(uBone, 'metal', gCone(0.038 * w, 0.16 * h, 6, 1), 0xa8a29e, [0.13 * w * s, 0.1 * h, 0], [0, 0, -0.75 * s]);
        qBone(uBone, 'metal', gCone(0.038 * w, 0.16 * h, 6, 1), 0xa8a29e, [0.06 * w * s, 0.14 * h, 0.05], [0.35, 0, -0.35 * s]);
        qBone(uBone, 'metal', gCone(0.038 * w, 0.16 * h, 6, 1), 0xa8a29e, [0.06 * w * s, 0.14 * h, -0.05], [-0.35, 0, -0.35 * s]);
        qBone(fBone, 'metal', gCyl(0.074 * lr, 0.066 * lr, 0.22 * h, 8, 2), 0x57534e, [0, -0.13 * h, 0]);
        qBone(fBone, 'metal', gCone(0.028 * w, 0.11 * h, 5, 1), 0xa8a29e, [0.07 * lr * s, -0.1 * h, 0], [0, 0, -1.2 * s]);
        qBone(fBone, 'metal', gCone(0.028 * w, 0.11 * h, 5, 1), 0xa8a29e, [0.07 * lr * s, -0.18 * h, 0], [0, 0, -1.2 * s]);
      }

      // Tattered leather & fur battle kilt
      qBone('Skirt_L', 'matte', gBox(0.13 * w, 0.38 * h, 0.24 * w, 2, 3, 2), 0x6b4423, [0.05 * w, -0.18 * h, 0], [0, 0, -0.16], undefined, 0.05);
      qBone('Skirt_R', 'matte', gBox(0.13 * w, 0.38 * h, 0.24 * w, 2, 3, 2), 0x6b4423, [-0.05 * w, -0.18 * h, 0], [0, 0, 0.16], undefined, 0.05);
      qBone('Skirt_B', 'cloth', gBox(0.32 * w, 0.4 * h, 0.09 * w, 3, 3, 1), 0x44403c, [0, -0.19 * h, -0.04], [0.15, 0, 0], undefined, 0.05);
      qBone('Hips', 'matte', gBox(0.16 * w, 0.38 * h, 0.06, 2, 3, 1), 0x5c3a21, [0, -0.2 * h, 0.15 * w], [-0.1, 0, 0], undefined, 0.05);

      addSculptedLimbs({
        upperHex: 0xd4a373,
        upperMat: 'matte',
        foreHex: 0x57534e,
        foreMat: 'metal',
        handHex: 0xd4a373,
        thighHex: 0x44403c,
        thighMat: 'cloth',
        shinHex: 0x57534e,
        shinMat: 'metal',
        footHex: 0x4a2c18,
        footMat: 'matte',
        soleHex: 0x292524,
      });

      // Colossal beveled dark-iron battleaxe
      const axePivot = new THREE.Group();
      axePivot.rotation.set(Math.PI * 0.28, 0.22, 0);
      attachPartToBone(rig, 'Weapon_R', axePivot);
      qObj(axePivot, 'matte', gCyl(0.036, 0.032, 1.38, 10, 3), 0x4a2c18, [0, 0, 0.26], [Math.PI / 2, 0, 0]);
      const axeShape = new THREE.Shape();
      axeShape.moveTo(0, -0.14);
      axeShape.lineTo(0.46, -0.36);
      axeShape.lineTo(0.62, 0);
      axeShape.lineTo(0.44, 0.38);
      axeShape.lineTo(0, 0.14);
      axeShape.closePath();
      const axeGeo = new THREE.ExtrudeGeometry(axeShape, {
        depth: 0.042,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
        bevelSegments: 2,
      });
      axeGeo.rotateY(-Math.PI / 2);
      qObj(axePivot, 'metal', axeGeo, 0x64748b, [0.021, 0, 0.68], undefined, undefined, 0.035);
      qObj(axePivot, 'metal', gCone(0.065, 0.26, 6, 2), 0x475569, [0, 0.16, 0.68]);
      qObj(axePivot, 'trim', new THREE.OctahedronGeometry(0.068, 1), 0xffffff, [0, 0, 0.68]);
    }

    flushBuckets();

    const animator = new CharacterRigAnimator(rig);
    group.add(rig.root);
    return { rig, animator, parts };
  };

  const classBundles: Record<ServantClass, ClassModelBundle> = {
    saber: buildClassBundle('saber'),
    archer: buildClassBundle('archer'),
    lancer: buildClassBundle('lancer'),
    rider: buildClassBundle('rider'),
    caster: buildClassBundle('caster'),
    assassin: buildClassBundle('assassin'),
    berserker: buildClassBundle('berserker'),
  };

  const elementalAuraGroup = new THREE.Group();
  elementalAuraGroup.position.y = 1.38;
  const elementOrbMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const orb = new THREE.Mesh(registry.trackGeo(new THREE.OctahedronGeometry(0.12, 0)), elementalTrimMat);
    const angle = (i * Math.PI * 2) / 3;
    orb.position.set(Math.cos(angle) * 0.96, 0, Math.sin(angle) * 0.96);
    elementalAuraGroup.add(orb);
    elementOrbMeshes.push(orb);
  }

  let activeClass: ServantClass = 'saber';

  const setWeaponClass = (cls: ServantClass, elementHex: number, element?: ElementType) => {
    activeClass = cls;
    elementalTrimMat.color.setHex(elementHex);

    for (const [key, bundle] of Object.entries(classBundles)) {
      const isActive = key === cls;
      bundle.rig.root.visible = isActive;
      if (isActive) {
        bodyParts.length = 0;
        bodyParts.push(...bundle.parts);
      }
    }

    shadow.scale.setScalar(cls === 'berserker' ? 1.32 : cls === 'rider' ? 0.88 : 1.04);

    if (element) {
      const scaleMap: Record<ElementType, [number, number, number]> = {
        pyro: [1.1, 1.5, 1.1],
        hydro: [1.2, 0.85, 1.2],
        anemo: [0.7, 1.6, 0.7],
        electro: [0.85, 1.8, 0.85],
        dendro: [1.15, 1.15, 1.15],
        cryo: [0.9, 1.45, 0.9],
        geo: [1.35, 1.35, 1.35],
      };
      const s = scaleMap[element];
      for (const orb of elementOrbMeshes) {
        orb.scale.set(s[0], s[1], s[2]);
      }
    }
  };
  setWeaponClass('saber', 0xff5a36, 'pyro');

  const playAttackClip = (clipName: string, durationSec?: number) => {
    classBundles[activeClass].animator.playOneShot(clipName, durationSec);
  };

  const playSkillClip = (slot: 'skill1' | 'skill2') => {
    const clipName = CHARACTER_MOVESETS[activeClass].skills[slot].animClip;
    classBundles[activeClass].animator.playOneShot(clipName, slot === 'skill2' ? 0.46 : 0.34);
  };

  const playHitReact = () => {
    classBundles[activeClass].animator.playOneShot('HitReact', 0.22);
  };

  const updateAnimation = (dt: number, planarSpeed: number, isDashing: boolean) => {
    classBundles[activeClass].animator.update(dt, planarSpeed, isDashing);
  };

  const slashGeo = registry.trackGeo(
    new THREE.RingGeometry(1.5, 5.2, 20, 1, -Math.PI * 0.48, Math.PI * 0.96).rotateX(-Math.PI / 2)
  );
  const slashMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff5a36,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  const slashMesh = new THREE.Mesh(slashGeo, slashMat);
  slashMesh.position.y = 1.15;
  slashMesh.renderOrder = 6;
  slashMesh.visible = false;

  const slashCoreGeo = registry.trackGeo(
    new THREE.RingGeometry(4.15, 5.15, 20, 1, -Math.PI * 0.44, Math.PI * 0.88).rotateX(-Math.PI / 2)
  );
  const slashCoreMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  const slashCoreMesh = new THREE.Mesh(slashCoreGeo, slashCoreMat);
  slashCoreMesh.position.y = 0.02;
  slashMesh.add(slashCoreMesh);

  const battleAuraGeo = registry.trackGeo(new THREE.RingGeometry(1.16, 1.56, 32).rotateX(-Math.PI / 2));
  const battleAuraMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  const battleAuraMesh = new THREE.Mesh(battleAuraGeo, battleAuraMat);
  battleAuraMesh.position.y = 0.08;
  battleAuraMesh.renderOrder = 5;
  battleAuraMesh.visible = false;

  group.add(slashMesh, battleAuraMesh, elementalAuraGroup);

  return {
    group,
    slashMesh,
    slashMat,
    slashCoreMat,
    battleAuraMesh,
    battleAuraMat,
    elementalAuraGroup,
    bodyParts,
    setWeaponClass,
    playAttackClip,
    playSkillClip,
    playHitReact,
    updateAnimation,
  };
}

export interface ZombieMeshParts {
  leg: THREE.BufferGeometry;
  boot: THREE.BufferGeometry;
  torso: THREE.BufferGeometry;
  arm: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
  accent: THREE.BufferGeometry;
  ring?: THREE.BufferGeometry;
}

export interface ZombieTemplateSet {
  shambler: ZombieMeshParts;
  stalker: ZombieMeshParts;
  bloat: ZombieMeshParts & { ring: THREE.BufferGeometry };
  husk: ZombieMeshParts & { ring: THREE.BufferGeometry };
  shrieker: ZombieMeshParts & { ring: THREE.BufferGeometry };
  boss: ZombieMeshParts & { ring: THREE.BufferGeometry };
}

export function createZombieTemplates(registry: ResourceRegistry): ZombieTemplateSet {
  const huskRing = registry.trackGeo(new THREE.RingGeometry(2.6, 3.2, 24).rotateX(-Math.PI / 2));
  const bloatRing = registry.trackGeo(new THREE.RingGeometry(3.3, 4.1, 28).rotateX(-Math.PI / 2));
  const wailRing = registry.trackGeo(new THREE.RingGeometry(4.8, 5.5, 32).rotateX(-Math.PI / 2));
  const bossRing = registry.trackGeo(new THREE.RingGeometry(4.8, 5.8, 36).rotateX(-Math.PI / 2));

  // 1. SHAMBLER: Hunched, torn olive-brown jacket, exposed bloody ribs/flesh, slack jaw
  const shambler: ZombieMeshParts = {
    torso: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.38, 0.3, 0.96, 7), hex: 0x8e9b85, pos: [0, 0, 0], scale: [1, 1, 0.78] },
        { geo: new THREE.BoxGeometry(0.36, 0.44, 0.12), hex: 0x7f1d1d, pos: [0, 0.08, 0.24] },
        { geo: new THREE.BoxGeometry(0.24, 0.92, 0.46), hex: 0x4b533e, pos: [-0.26, -0.02, -0.04], rot: [0, 0, 0.08] },
        { geo: new THREE.BoxGeometry(0.24, 0.92, 0.46), hex: 0x434a38, pos: [0.26, -0.02, -0.04], rot: [0, 0, -0.08] },
        { geo: new THREE.BoxGeometry(0.52, 0.88, 0.2), hex: 0x3f4634, pos: [0, 0, -0.2] },
      ],
      registry
    ),
    head: mergeColorizedParts(
      [
        { geo: new THREE.IcosahedronGeometry(0.34, 1), hex: 0x9ca892, disp: 0.02 },
        { geo: new THREE.BoxGeometry(0.11, 0.08, 0.08), hex: 0x1e293b, pos: [-0.11, 0.05, 0.28] },
        { geo: new THREE.BoxGeometry(0.11, 0.08, 0.08), hex: 0x1e293b, pos: [0.11, 0.05, 0.28] },
        { geo: new THREE.BoxGeometry(0.22, 0.16, 0.18), hex: 0x7c2d2d, pos: [0, -0.2, 0.18], rot: [0.25, 0, 0] },
      ],
      registry
    ),
    arm: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.13, 0.11, 0.44, 6), hex: 0x4b533e, pos: [0, -0.2, 0] },
        { geo: new THREE.CylinderGeometry(0.1, 0.08, 0.46, 6), hex: 0x9aa68f, pos: [0, -0.58, 0] },
        { geo: new THREE.ConeGeometry(0.05, 0.2, 4), hex: 0x6b7263, pos: [-0.04, -0.84, 0.02], rot: [Math.PI, 0, 0.15] },
        { geo: new THREE.ConeGeometry(0.05, 0.2, 4), hex: 0x6b7263, pos: [0.04, -0.84, 0.02], rot: [Math.PI, 0, -0.15] },
      ],
      registry
    ),
    leg: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.15, 0.11, 0.72, 6), hex: 0x334155 },
        { geo: new THREE.BoxGeometry(0.18, 0.14, 0.18), hex: 0x7f1d1d, pos: [0, -0.1, 0.08] },
      ],
      registry
    ),
    boot: mergeColorizedParts(
      [{ geo: new THREE.BoxGeometry(0.24, 0.15, 0.36), hex: 0x7e8a75 }],
      registry
    ),
    accent: mergeColorizedParts(
      [{ geo: new THREE.TorusGeometry(0.3, 0.08, 5, 7), hex: 0x3f4634, rot: [Math.PI / 2, 0, 0] }],
      registry
    ),
  };

  // 2. FERAL STALKER: Lean sinewy dark runner, spiky mane crest, tattered loincloth, long talon claws
  const stalker: ZombieMeshParts = {
    torso: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.36, 0.24, 0.94, 7), hex: 0x524841, scale: [1, 1, 0.72] },
        { geo: new THREE.BoxGeometry(0.46, 0.34, 0.34), hex: 0x6b533b, pos: [0, -0.42, 0] },
        { geo: new THREE.ConeGeometry(0.16, 0.38, 4), hex: 0x594430, pos: [-0.14, -0.56, 0.14], rot: [Math.PI, 0, 0.18] },
        { geo: new THREE.ConeGeometry(0.16, 0.38, 4), hex: 0x594430, pos: [0.14, -0.56, -0.14], rot: [Math.PI, 0, -0.18] },
      ],
      registry
    ),
    head: mergeColorizedParts(
      [
        { geo: new THREE.IcosahedronGeometry(0.31, 1), hex: 0x5d5249, disp: 0.02 },
        { geo: new THREE.BoxGeometry(0.09, 0.06, 0.07), hex: 0xfbbf24, pos: [-0.1, 0.05, 0.26] },
        { geo: new THREE.BoxGeometry(0.09, 0.06, 0.07), hex: 0xfbbf24, pos: [0.1, 0.05, 0.26] },
        { geo: new THREE.ConeGeometry(0.14, 0.45, 5), hex: 0x26211e, pos: [0, 0.22, -0.12], rot: [-0.75, 0, 0] },
        { geo: new THREE.ConeGeometry(0.11, 0.38, 4), hex: 0x1c1917, pos: [-0.12, 0.18, -0.16], rot: [-0.85, 0, 0.25] },
        { geo: new THREE.ConeGeometry(0.11, 0.38, 4), hex: 0x1c1917, pos: [0.12, 0.18, -0.16], rot: [-0.85, 0, -0.25] },
      ],
      registry
    ),
    arm: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.1, 0.08, 0.84, 6), hex: 0x524841, pos: [0, -0.38, 0] },
        { geo: new THREE.ConeGeometry(0.05, 0.34, 4), hex: 0x1c1917, pos: [-0.06, -0.92, 0.04], rot: [Math.PI + 0.15, 0, 0.18] },
        { geo: new THREE.ConeGeometry(0.05, 0.38, 4), hex: 0x1c1917, pos: [0, -0.95, 0.05], rot: [Math.PI + 0.15, 0, 0] },
        { geo: new THREE.ConeGeometry(0.05, 0.34, 4), hex: 0x1c1917, pos: [0.06, -0.92, 0.04], rot: [Math.PI + 0.15, 0, -0.18] },
      ],
      registry
    ),
    leg: mergeColorizedParts(
      [{ geo: new THREE.CylinderGeometry(0.13, 0.09, 0.8, 6), hex: 0x453c36 }],
      registry
    ),
    boot: mergeColorizedParts(
      [
        { geo: new THREE.BoxGeometry(0.2, 0.14, 0.34), hex: 0x3b332d },
        { geo: new THREE.ConeGeometry(0.04, 0.18, 4), hex: 0x1c1917, pos: [0, -0.02, 0.22], rot: [Math.PI / 2, 0, 0] },
      ],
      registry
    ),
    accent: mergeColorizedParts(
      [
        { geo: new THREE.ConeGeometry(0.08, 0.26, 4), hex: 0x292524, pos: [0, 0.18, -0.25], rot: [-0.6, 0, 0] },
        { geo: new THREE.ConeGeometry(0.07, 0.24, 4), hex: 0x292524, pos: [0, -0.05, -0.25], rot: [-0.6, 0, 0] },
      ],
      registry
    ),
  };

  // 3. PUSTULE BLOAT: Swollen grotesque purple-green body + glowing neon-lime toxic boils
  const bloat: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    torso: mergeColorizedParts(
      [
        { geo: new THREE.IcosahedronGeometry(0.76, 1), hex: 0x523f54, pos: [0, 0.02, 0.06], scale: [1.08, 1.05, 1.12], disp: 0.03 },
        { geo: new THREE.IcosahedronGeometry(0.56, 1), hex: 0x4d6b47, pos: [0, -0.22, 0.34], scale: [1.05, 0.92, 0.95] },
        { geo: new THREE.CylinderGeometry(0.6, 0.68, 0.36, 7), hex: 0x44362b, pos: [0, -0.58, 0] },
      ],
      registry
    ),
    head: mergeColorizedParts(
      [
        { geo: new THREE.IcosahedronGeometry(0.36, 1), hex: 0x5d7a52, disp: 0.025 },
        { geo: new THREE.IcosahedronGeometry(0.08, 0), hex: 0x84cc16, pos: [-0.12, 0.08, 0.28] },
        { geo: new THREE.IcosahedronGeometry(0.08, 0), hex: 0x84cc16, pos: [0.12, 0.08, 0.28] },
        { geo: new THREE.BoxGeometry(0.24, 0.14, 0.16), hex: 0x3b1d2e, pos: [0, -0.14, 0.26] },
      ],
      registry
    ),
    arm: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.2, 0.14, 0.96, 7), hex: 0x58445c, pos: [0, -0.44, 0] },
        { geo: new THREE.IcosahedronGeometry(0.18, 0), hex: 0x6b8e23, pos: [0, -0.88, 0] },
      ],
      registry
    ),
    leg: mergeColorizedParts(
      [{ geo: new THREE.CylinderGeometry(0.22, 0.17, 0.72, 7), hex: 0x463a47 }],
      registry
    ),
    boot: mergeColorizedParts(
      [{ geo: new THREE.BoxGeometry(0.34, 0.2, 0.44), hex: 0x362f36 }],
      registry
    ),
    // Glowing neon-lime pustules clustered on belly, shoulders & back (rendered with acidEmissiveMat)
    accent: mergeColorizedParts(
      [
        { geo: new THREE.IcosahedronGeometry(0.16, 0), hex: 0x84cc16, pos: [-0.28, -0.1, 0.64] },
        { geo: new THREE.IcosahedronGeometry(0.2, 0), hex: 0xa3e635, pos: [0.2, -0.22, 0.68] },
        { geo: new THREE.IcosahedronGeometry(0.14, 0), hex: 0x84cc16, pos: [0.02, 0.18, 0.62] },
        { geo: new THREE.IcosahedronGeometry(0.19, 0), hex: 0x84cc16, pos: [-0.62, 0.36, 0.12] },
        { geo: new THREE.IcosahedronGeometry(0.17, 0), hex: 0xa3e635, pos: [0.62, 0.32, 0.08] },
        { geo: new THREE.IcosahedronGeometry(0.22, 0), hex: 0x84cc16, pos: [-0.22, 0.28, -0.6] },
        { geo: new THREE.IcosahedronGeometry(0.18, 0), hex: 0x84cc16, pos: [0.25, 0.1, -0.62] },
      ],
      registry
    ),
    ring: bloatRing,
  };

  // 4. IRONCLAD HUSK: Massive calcified pale-ochre bone armor + jagged shoulder spikes + iron bracers
  const huskTorsoParts = [
    { geo: new THREE.CylinderGeometry(0.74, 0.52, 1.32, 8), hex: 0x4c4038, pos: [0, 0, 0] as [number, number, number] },
    { geo: new THREE.BoxGeometry(1.18, 0.72, 0.86), hex: 0xc8b894, pos: [0, 0.22, 0.04] as [number, number, number] },
    { geo: new THREE.BoxGeometry(0.82, 0.44, 0.78), hex: 0xb8a682, pos: [0, -0.28, 0.02] as [number, number, number] },
    // Jagged calcified shoulder pauldrons
    { geo: new THREE.IcosahedronGeometry(0.46, 0), hex: 0xd6c7a1, pos: [-0.76, 0.48, 0] as [number, number, number], scale: [1.1, 0.95, 1.05] as [number, number, number] },
    { geo: new THREE.IcosahedronGeometry(0.46, 0), hex: 0xd6c7a1, pos: [0.76, 0.48, 0] as [number, number, number], scale: [1.1, 0.95, 1.05] as [number, number, number] },
    { geo: new THREE.ConeGeometry(0.18, 0.56, 5), hex: 0xe2d6b7, pos: [-0.84, 0.86, -0.04] as [number, number, number], rot: [0, 0, 0.38] as [number, number, number] },
    { geo: new THREE.ConeGeometry(0.18, 0.56, 5), hex: 0xe2d6b7, pos: [0.84, 0.86, -0.04] as [number, number, number], rot: [0, 0, -0.38] as [number, number, number] },
    // Tattered leather war kilt
    { geo: new THREE.CylinderGeometry(0.56, 0.66, 0.42, 7), hex: 0x3b2d23, pos: [0, -0.68, 0] as [number, number, number] },
  ];

  const huskHeadParts = [
    { geo: new THREE.IcosahedronGeometry(0.44, 1), hex: 0xcab994, disp: 0.025 },
    { geo: new THREE.BoxGeometry(0.38, 0.2, 0.3), hex: 0xdfd3b4, pos: [0, -0.22, 0.14] as [number, number, number] },
    { geo: new THREE.BoxGeometry(0.12, 0.08, 0.08), hex: 0xf97316, pos: [-0.14, 0.06, 0.36] as [number, number, number] },
    { geo: new THREE.BoxGeometry(0.12, 0.08, 0.08), hex: 0xf97316, pos: [0.14, 0.06, 0.36] as [number, number, number] },
    { geo: new THREE.ConeGeometry(0.12, 0.38, 4), hex: 0xe5d9ba, pos: [-0.24, 0.38, 0] as [number, number, number], rot: [0, 0, 0.35] as [number, number, number] },
    { geo: new THREE.ConeGeometry(0.12, 0.38, 4), hex: 0xe5d9ba, pos: [0.24, 0.38, 0] as [number, number, number], rot: [0, 0, -0.35] as [number, number, number] },
  ];

  const huskArmGeo = mergeColorizedParts(
    [
      { geo: new THREE.CylinderGeometry(0.22, 0.19, 0.54, 7), hex: 0x5c4f44, pos: [0, -0.22, 0] },
      { geo: new THREE.CylinderGeometry(0.24, 0.22, 0.52, 6), hex: 0x475569, pos: [0, -0.7, 0] },
      { geo: new THREE.IcosahedronGeometry(0.26, 0), hex: 0xbcae8a, pos: [0, -1.04, 0] },
    ],
    registry
  );

  const huskLegGeo = mergeColorizedParts(
    [
      { geo: new THREE.CylinderGeometry(0.24, 0.2, 0.48, 7), hex: 0x4c4038, pos: [0, 0.16, 0] },
      { geo: new THREE.BoxGeometry(0.36, 0.48, 0.38), hex: 0xc8b894, pos: [0, -0.18, 0.04] },
    ],
    registry
  );

  const huskBootGeo = mergeColorizedParts(
    [{ geo: new THREE.BoxGeometry(0.4, 0.24, 0.54), hex: 0x334155 }],
    registry
  );

  const husk: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    torso: mergeColorizedParts(huskTorsoParts, registry),
    head: mergeColorizedParts(huskHeadParts, registry),
    arm: huskArmGeo,
    leg: huskLegGeo,
    boot: huskBootGeo,
    accent: mergeColorizedParts(
      [
        { geo: new THREE.ConeGeometry(0.16, 0.45, 4), hex: 0xe5d9ba, pos: [-0.36, 0.1, -0.35], rot: [-0.5, 0, 0.2] },
        { geo: new THREE.ConeGeometry(0.16, 0.45, 4), hex: 0xe5d9ba, pos: [0.36, 0.1, -0.35], rot: [-0.5, 0, -0.2] },
      ],
      registry
    ),
    ring: huskRing,
  };

  // BOSS: Elite Alpha Ironclad Husk (massive armored warlord with horned crown + spiked crest)
  const boss: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    torso: mergeColorizedParts(
      [
        ...huskTorsoParts,
        { geo: new THREE.BoxGeometry(0.62, 0.52, 0.94), hex: 0x991b1b, pos: [0, 0.26, 0.08] },
        { geo: new THREE.ConeGeometry(0.2, 0.72, 5), hex: 0xfbbf24, pos: [-0.95, 0.95, 0], rot: [0, 0, 0.52] },
        { geo: new THREE.ConeGeometry(0.2, 0.72, 5), hex: 0xfbbf24, pos: [0.95, 0.95, 0], rot: [0, 0, -0.52] },
      ],
      registry
    ),
    head: mergeColorizedParts(
      [
        ...huskHeadParts,
        { geo: new THREE.ConeGeometry(0.16, 0.65, 5), hex: 0xfbbf24, pos: [-0.34, 0.52, 0], rot: [0, 0, 0.48] },
        { geo: new THREE.ConeGeometry(0.16, 0.65, 5), hex: 0xfbbf24, pos: [0.34, 0.52, 0], rot: [0, 0, -0.48] },
      ],
      registry
    ),
    arm: huskArmGeo,
    leg: huskLegGeo,
    boot: huskBootGeo,
    accent: registry.trackGeo(new THREE.TorusGeometry(0.54, 0.09, 6, 12)),
    ring: bossRing,
  };

  // 5. WRAITH SHRIEKER: Floating spectral hooded reaper, flowing dark-teal tattered robes, pale skull, wail halo
  const shrieker: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    torso: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.32, 0.58, 1.15, 7), hex: 0x3b4f56, pos: [0, -0.05, 0] },
        { geo: new THREE.BoxGeometry(0.84, 0.42, 0.44), hex: 0x2c3c42, pos: [0, 0.36, -0.04] },
        { geo: new THREE.ConeGeometry(0.28, 0.75, 5), hex: 0x253338, pos: [0, -0.42, -0.26], rot: [Math.PI - 0.3, 0, 0] },
      ],
      registry
    ),
    head: mergeColorizedParts(
      [
        { geo: new THREE.ConeGeometry(0.42, 0.78, 7), hex: 0x27353b, pos: [0, 0.16, -0.06], rot: [-0.28, 0, 0] },
        { geo: new THREE.IcosahedronGeometry(0.24, 1), hex: 0xcbd5e1, pos: [0, 0.02, 0.12] },
        { geo: new THREE.BoxGeometry(0.08, 0.06, 0.06), hex: 0xa855f7, pos: [-0.08, 0.05, 0.31] },
        { geo: new THREE.BoxGeometry(0.08, 0.06, 0.06), hex: 0xa855f7, pos: [0.08, 0.05, 0.31] },
      ],
      registry
    ),
    arm: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.14, 0.24, 0.48, 6), hex: 0x3b4f56, pos: [0, -0.2, 0] },
        { geo: new THREE.CylinderGeometry(0.06, 0.05, 0.44, 5), hex: 0x94a3b8, pos: [0, -0.58, 0] },
        { geo: new THREE.ConeGeometry(0.04, 0.24, 4), hex: 0xcbd5e1, pos: [-0.04, -0.84, 0.02], rot: [Math.PI, 0, 0.14] },
        { geo: new THREE.ConeGeometry(0.04, 0.24, 4), hex: 0xcbd5e1, pos: [0.04, -0.84, 0.02], rot: [Math.PI, 0, -0.14] },
      ],
      registry
    ),
    // Animated flowing shroud ribbons instead of walking legs
    leg: mergeColorizedParts(
      [
        { geo: new THREE.ConeGeometry(0.22, 0.85, 4), hex: 0x2a3940, pos: [0, 0, 0], rot: [Math.PI, 0, 0] },
        { geo: new THREE.ConeGeometry(0.14, 0.55, 4), hex: 0x1e293b, pos: [0.08, -0.2, -0.1], rot: [Math.PI - 0.15, 0, 0] },
      ],
      registry
    ),
    boot: mergeColorizedParts(
      [{ geo: new THREE.OctahedronGeometry(0.08, 0), hex: 0x7e22ce, pos: [0, 0.35, 0] }],
      registry
    ),
    accent: registry.trackGeo(new THREE.TorusGeometry(0.46, 0.065, 6, 16)),
    ring: wailRing,
  };

  return { shambler, stalker, bloat, husk, shrieker, boss };
}

export interface ZombieEntity {
  id: number;
  kind: ZombieKind;
  tier: EnemyTier;
  baseScale: number;
  hoverOffset: number;
  eliteElement?: ElementType;
  bossName?: string;
  bossChargeDir?: THREE.Vector3;
  lungeDir: THREE.Vector3;
  bossSummonedHalf?: boolean;
  bossSkillToggle?: boolean;
  group: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  torso: THREE.Mesh;
  head: THREE.Mesh;
  accent: THREE.Mesh;
  eliteCrown?: THREE.Group;
  eliteCrownGem?: THREE.Mesh;
  telegraphRing: THREE.Mesh | null;
  staggerHalo: THREE.Mesh;
  flashMeshes: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
  hp: number;
  maxHp: number;
  stagger: number;
  maxStagger: number;
  staggerTimer: number;
  wailBuffTimer: number;
  recoveryTimer: number;
  flankSign: number;
  flankSwitchTimer: number;
  speed: number;
  baseSpeed: number;
  damage: number;
  radius: number;
  scoreValue: number;
  primedElement?: string | null;
  primedTimer?: number;
  telegraphTimer?: number;
  behaviorRole?: 'rusher' | 'zoner' | 'bruiser' | 'flanker' | 'controller';
  state: 'wander' | 'chase' | 'windup' | 'attack' | 'charge' | 'staggered' | 'recovery';
  wanderAngle: number;
  wanderTimer: number;
  attackCd: number;
  windupTimer: number;
  hitFlash: number;
  hitRecoilTimer?: number;
  hitRecoilDir?: number;
  walkPhase: number;
}

let nextZombieId = 1;

interface EntitySharedCache {
  huskRingMat: THREE.MeshBasicMaterial;
  bloatRingMat: THREE.MeshBasicMaterial;
  wailRingMat: THREE.MeshBasicMaterial;
  bossRingMat: THREE.MeshBasicMaterial;
  staggerHaloGeo: THREE.BufferGeometry;
  staggerHaloMat: THREE.MeshBasicMaterial;
  acidEmissiveMat: THREE.MeshBasicMaterial;
  wailEmissiveMat: THREE.MeshBasicMaterial;
  goldCrownMat: THREE.MeshBasicMaterial;
  eliteCrownGeo: THREE.BufferGeometry;
  medkitCrateGeo: THREE.BufferGeometry;
  overdriveCrateGeo: THREE.BufferGeometry;
  crossGeo: THREE.BufferGeometry;
  pickupRingGeo: THREE.BufferGeometry;
  medkitRingMat: THREE.MeshBasicMaterial;
  overdriveRingMat: THREE.MeshBasicMaterial;
  orbGeoSm: THREE.BufferGeometry;
  orbGeoLg: THREE.BufferGeometry;
  orbRingGeo: THREE.BufferGeometry;
  orbCrystalMats: Record<'low' | 'mid' | 'high', THREE.MeshBasicMaterial>;
  orbRingMats: Record<'high' | 'std', THREE.MeshBasicMaterial>;
  projArrowGeo: THREE.BufferGeometry;
  projOrbGeo: THREE.BufferGeometry;
  projWaveGeo: THREE.BufferGeometry;
  projAcidGeo: THREE.BufferGeometry;
  projBoneShardGeo: THREE.BufferGeometry;
  bilePoolGeo: THREE.BufferGeometry;
  bilePoolMat: THREE.MeshBasicMaterial;
  projMats: Map<number, THREE.MeshBasicMaterial>;
}

const entityCacheMap = new WeakMap<ResourceRegistry, EntitySharedCache>();

function getEntityCache(registry: ResourceRegistry): EntitySharedCache {
  let c = entityCacheMap.get(registry);
  if (c) return c;
  c = {
    huskRingMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    bloatRingMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x84cc16,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    wailRingMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xa855f7,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    bossRingMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff0055,
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    staggerHaloGeo: registry.trackGeo(new THREE.TorusGeometry(0.48, 0.06, 5, 14).rotateX(Math.PI / 2)),
    staggerHaloMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.92,
      })
    ),
    acidEmissiveMat: registry.trackMat(new THREE.MeshBasicMaterial({ color: 0x84cc16 })),
    wailEmissiveMat: registry.trackMat(
      new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.88 })
    ),
    goldCrownMat: registry.trackMat(new THREE.MeshBasicMaterial({ color: 0xfbbf24 })),
    eliteCrownGeo: registry.trackGeo(new THREE.TorusGeometry(0.42, 0.06, 5, 10).rotateX(Math.PI / 2)),
    medkitCrateGeo: colorizeGeometry(new THREE.BoxGeometry(1.15, 0.9, 1.15), 0x22c55e, 0.04, registry),
    overdriveCrateGeo: colorizeGeometry(new THREE.BoxGeometry(1.15, 0.9, 1.15), 0xf59e0b, 0.04, registry),
    crossGeo: colorizeGeometry(new THREE.BoxGeometry(0.75, 0.2, 0.28), 0xf8fafc, 0.02, registry),
    pickupRingGeo: registry.trackGeo(new THREE.RingGeometry(0.85, 1.15, 14).rotateX(-Math.PI / 2)),
    medkitRingMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    overdriveRingMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.65,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    orbGeoSm: registry.trackGeo(new THREE.OctahedronGeometry(0.26, 0)),
    orbGeoLg: registry.trackGeo(new THREE.OctahedronGeometry(0.34, 0)),
    orbRingGeo: registry.trackGeo(new THREE.RingGeometry(0.3, 0.48, 8).rotateX(-Math.PI / 2)),
    orbCrystalMats: {
      high: registry.trackMat(new THREE.MeshBasicMaterial({ color: 0xfacc15 })),
      mid: registry.trackMat(new THREE.MeshBasicMaterial({ color: 0x38bdf8 })),
      low: registry.trackMat(new THREE.MeshBasicMaterial({ color: 0xc084fc })),
    },
    orbRingMats: {
      high: registry.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xfef08a,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      ),
      std: registry.trackMat(
        new THREE.MeshBasicMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      ),
    },
    projArrowGeo: registry.trackGeo(new THREE.ConeGeometry(0.12, 0.8, 4).rotateX(Math.PI / 2)),
    projOrbGeo: registry.trackGeo(new THREE.IcosahedronGeometry(0.32, 1)),
    projWaveGeo: registry.trackGeo(
      new THREE.RingGeometry(0.8, 1.4, 12, 1, -Math.PI * 0.45, Math.PI * 0.9).rotateX(-Math.PI / 2)
    ),
    projAcidGeo: registry.trackGeo(new THREE.DodecahedronGeometry(0.3, 0)),
    projBoneShardGeo: registry.trackGeo(new THREE.ConeGeometry(0.14, 0.85, 5).rotateX(Math.PI / 2)),
    bilePoolGeo: registry.trackGeo(new THREE.CircleGeometry(2.6, 20).rotateX(-Math.PI / 2)),
    bilePoolMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x84cc16,
        transparent: true,
        opacity: 0.46,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    projMats: new Map<number, THREE.MeshBasicMaterial>(),
  };
  entityCacheMap.set(registry, c);
  return c;
}

export function createZombieEntity(
  kind: ZombieKind,
  x: number,
  z: number,
  templates: ZombieTemplateSet,
  palette: MaterialPalette,
  registry: ResourceRegistry,
  tier: EnemyTier = 'standard',
  eliteElement?: ElementType,
  elementHex?: number,
  bossName?: string
): ZombieEntity {
  const tpl = templates[kind];
  const cache = getEntityCache(registry);
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const isBoss = kind === 'boss';
  const isHusk = kind === 'husk' || isBoss;
  const isBloat = kind === 'bloat';
  const isShrieker = kind === 'shrieker';
  const isStalker = kind === 'stalker';

  const tierMod = ENEMY_TIER_MODS[tier];
  const baseScale = tierMod.scale;
  const hoverOffset = isShrieker ? 0.55 : 0;

  const shadow = new THREE.Mesh(palette.shadowGeo, palette.contactShadow);
  shadow.position.y = 0.03;
  if (isHusk) shadow.scale.setScalar(1.45);
  else if (isBloat) shadow.scale.setScalar(1.3);
  else if (isShrieker) shadow.scale.setScalar(0.95);
  group.add(shadow);

  const legSpread = isHusk ? 0.4 : isBloat ? 0.34 : isShrieker ? 0.24 : 0.21;
  const legTopY = isHusk ? 0.88 : isBloat ? 0.72 : isShrieker ? 0.88 : isStalker ? 0.8 : 0.72;
  const torsoY = (isHusk ? 1.56 : isBloat ? 1.38 : isShrieker ? 1.48 : 1.24) + hoverOffset;
  const armY = (isHusk ? 1.92 : isBloat ? 1.66 : isShrieker ? 1.82 : 1.54) + hoverOffset;
  const armSpread = isHusk ? 0.92 : isBloat ? 0.74 : isShrieker ? 0.5 : 0.48;
  const headY = (isHusk ? 2.55 : isBloat ? 2.26 : isShrieker ? 2.38 : 2.02) + hoverOffset;

  const makeZLeg = (ox: number) => {
    const lg = new THREE.Group();
    lg.position.set(ox, legTopY + hoverOffset, 0);
    const lMesh = new THREE.Mesh(tpl.leg, isShrieker ? palette.cloth : palette.cloth);
    lMesh.position.y = -legTopY * 0.5;
    lMesh.castShadow = !isShrieker;
    const bMesh = new THREE.Mesh(tpl.boot, isShrieker ? cache.wailEmissiveMat : palette.matte);
    bMesh.position.set(0, -legTopY + 0.08, isShrieker ? 0 : 0.06);
    bMesh.castShadow = !isShrieker;
    lg.add(lMesh, bMesh);
    return { lg, lMesh };
  };

  const { lg: leftLeg, lMesh: lLegMesh } = makeZLeg(-legSpread);
  const { lg: rightLeg, lMesh: rLegMesh } = makeZLeg(legSpread);

  const torso = new THREE.Mesh(tpl.torso, isHusk ? palette.stone : palette.cloth);
  torso.position.set(0, torsoY, 0);
  if (isStalker) torso.rotation.x = 0.28;
  else if (kind === 'shambler') torso.rotation.x = 0.16;
  torso.castShadow = true;

  const leftArm = new THREE.Mesh(tpl.arm, isHusk ? palette.metal : palette.matte);
  leftArm.rotation.x = isStalker ? -1.1 : isShrieker ? -0.95 : -1.35;
  leftArm.position.set(-armSpread, armY, 0.1);
  leftArm.castShadow = true;

  const rightArm = new THREE.Mesh(tpl.arm, isHusk ? palette.metal : palette.matte);
  rightArm.rotation.x = isStalker ? -1.1 : isShrieker ? -0.95 : -1.35;
  rightArm.position.set(armSpread, armY, 0.1);
  rightArm.castShadow = true;

  const head = new THREE.Mesh(tpl.head, isHusk ? palette.stone : isShrieker ? palette.cloth : palette.matte);
  head.position.set(0, headY, isStalker ? 0.22 : isBloat ? 0.16 : 0.08);
  head.castShadow = true;

  const accentMat = isBloat
    ? cache.acidEmissiveMat
    : isShrieker
    ? cache.wailEmissiveMat
    : isBoss
    ? cache.goldCrownMat
    : isHusk
    ? palette.stone
    : palette.cloth;
  const accent = new THREE.Mesh(tpl.accent, accentMat);
  if (isBloat) {
    accent.position.set(0, torsoY, 0);
  } else if (isShrieker) {
    accent.position.set(0, armY - 0.12, 0.85);
  } else if (isBoss) {
    accent.rotation.x = Math.PI / 2;
    accent.position.set(0, headY + 0.45, 0);
  } else if (kind === 'shambler') {
    accent.position.set(0, torsoY + 0.44, 0.04);
  } else {
    accent.position.set(0, torsoY + 0.12, 0);
  }
  accent.castShadow = !isBloat && !isShrieker;

  let telegraphRing: THREE.Mesh | null = null;
  if (isHusk || isBloat || isShrieker) {
    const ringGeo = isBoss
      ? templates.boss.ring
      : isBloat
      ? templates.bloat.ring
      : isShrieker
      ? templates.shrieker.ring
      : templates.husk.ring;
    const ringMat = isBoss
      ? cache.bossRingMat
      : isBloat
      ? cache.bloatRingMat
      : isShrieker
      ? cache.wailRingMat
      : cache.huskRingMat;
    telegraphRing = new THREE.Mesh(ringGeo, ringMat);
    telegraphRing.position.y = 0.08;
    telegraphRing.visible = false;
    group.add(telegraphRing);
  }

  const staggerHalo = new THREE.Mesh(cache.staggerHaloGeo, cache.staggerHaloMat);
  staggerHalo.position.set(0, headY + 0.56, 0);
  staggerHalo.visible = false;
  group.add(staggerHalo);

  let eliteCrown: THREE.Group | undefined;
  let eliteCrownGem: THREE.Mesh | undefined;
  if (eliteElement && elementHex !== undefined) {
    eliteCrown = new THREE.Group();
    eliteCrown.position.set(0, headY + (isBoss ? 0.82 : 0.62), 0);
    let elMat = cache.projMats.get(elementHex);
    if (!elMat) {
      elMat = registry.trackMat(new THREE.MeshBasicMaterial({ color: elementHex }));
      cache.projMats.set(elementHex, elMat);
    }
    const halo = new THREE.Mesh(cache.eliteCrownGeo, cache.goldCrownMat);
    eliteCrownGem = new THREE.Mesh(cache.orbGeoSm, elMat);
    eliteCrownGem.position.y = 0.22;
    eliteCrown.add(halo, eliteCrownGem);
    if (isBoss) eliteCrown.scale.setScalar(1.35);
    group.add(eliteCrown);
  }

  group.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, accent);
  group.scale.setScalar(baseScale);

  // Calibrated baseline stats per archetype (grounded tactical pace)
  const baseStats = isStalker
    ? { hp: 28, stagger: 28, speed: 7.6, damage: 11, radius: 0.68, scoreValue: 150, role: 'flanker' as const }
    : isBloat
    ? { hp: 56, stagger: 48, speed: 3.9, damage: 18, radius: 0.96, scoreValue: 240, role: 'zoner' as const }
    : isShrieker
    ? { hp: 40, stagger: 38, speed: 5.8, damage: 14, radius: 0.78, scoreValue: 260, role: 'controller' as const }
    : kind === 'husk'
    ? { hp: 105, stagger: 125, speed: 3.6, damage: 24, radius: 1.15, scoreValue: 340, role: 'bruiser' as const }
    : isBoss
    ? { hp: 260, stagger: 165, speed: 4.2, damage: 28, radius: 1.72, scoreValue: 1800, role: 'bruiser' as const }
    : { hp: 34, stagger: 32, speed: 4.4, damage: 10, radius: 0.74, scoreValue: 110, role: 'rusher' as const };

  const eliteMult = eliteElement && !isBoss ? 1.2 : 1.0;
  const maxHp = Math.round(baseStats.hp * tierMod.hp * eliteMult);
  const maxStagger = Math.round(baseStats.stagger * tierMod.stagger);
  const speed = baseStats.speed * tierMod.speed * (eliteElement && !isBoss ? 1.08 : 1.0);
  const damage = Math.round(baseStats.damage * tierMod.atk * (eliteElement && !isBoss ? 1.15 : 1.0));
  const radius = baseStats.radius * (tier === 'boss' ? 1.05 : baseScale);
  const scoreValue = Math.round(baseStats.scoreValue * (tier === 'alpha' ? 1.8 : tier === 'runt' ? 0.75 : 1) * (eliteElement ? 1.4 : 1));

  return {
    id: nextZombieId++,
    kind,
    tier,
    baseScale,
    hoverOffset,
    eliteElement,
    bossName,
    bossChargeDir: isHusk ? new THREE.Vector3(0, 0, 1) : undefined,
    lungeDir: new THREE.Vector3(0, 0, 1),
    bossSummonedHalf: false,
    bossSkillToggle: false,
    group,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    torso,
    head,
    accent,
    eliteCrown,
    eliteCrownGem,
    telegraphRing,
    staggerHalo,
    flashMeshes: [
      { mesh: torso, defaultMat: isHusk ? palette.stone : palette.cloth },
      { mesh: head, defaultMat: isHusk ? palette.stone : isShrieker ? palette.cloth : palette.matte },
      { mesh: leftArm, defaultMat: isHusk ? palette.metal : palette.matte },
      { mesh: rightArm, defaultMat: isHusk ? palette.metal : palette.matte },
      { mesh: lLegMesh, defaultMat: palette.cloth },
      { mesh: rLegMesh, defaultMat: palette.cloth },
    ],
    hp: maxHp,
    maxHp,
    stagger: 0,
    maxStagger,
    staggerTimer: 0,
    wailBuffTimer: 0,
    recoveryTimer: 0,
    flankSign: Math.random() < 0.5 ? -1 : 1,
    flankSwitchTimer: 1.2 + Math.random() * 1.4,
    speed,
    baseSpeed: speed,
    damage,
    radius,
    scoreValue,
    behaviorRole: baseStats.role,
    state: 'wander',
    wanderAngle: Math.random() * Math.PI * 2,
    wanderTimer: 1 + Math.random() * 2,
    attackCd: 0.35 + Math.random() * 0.4,
    windupTimer: 0,
    hitFlash: 0,
    hitRecoilTimer: 0,
    hitRecoilDir: 1,
    walkPhase: Math.random() * Math.PI * 2,
  };
}

/**
 * Reconfigures a pooled ZombieEntity of the same `ZombieKind` in-place with zero mesh allocations.
 */
export function reconfigureZombieEntity(
  z: ZombieEntity,
  x: number,
  posZ: number,
  _palette: MaterialPalette,
  registry: ResourceRegistry,
  tier: EnemyTier = 'standard',
  eliteElement?: ElementType,
  elementHex?: number,
  bossName?: string
): void {
  const kind = z.kind;
  const cache = getEntityCache(registry);
  const isBoss = kind === 'boss';
  const isHusk = kind === 'husk' || isBoss;
  const isBloat = kind === 'bloat';
  const isShrieker = kind === 'shrieker';
  const isStalker = kind === 'stalker';

  const tierMod = ENEMY_TIER_MODS[tier];
  const baseScale = tierMod.scale;
  const headY = (isHusk ? 2.55 : isBloat ? 2.26 : isShrieker ? 2.38 : 2.02) + z.hoverOffset;

  const baseStats = isStalker
    ? { hp: 28, stagger: 28, speed: 7.6, damage: 11, radius: 0.68, scoreValue: 150, role: 'flanker' as const }
    : isBloat
    ? { hp: 56, stagger: 48, speed: 3.9, damage: 18, radius: 0.96, scoreValue: 240, role: 'zoner' as const }
    : isShrieker
    ? { hp: 40, stagger: 38, speed: 5.8, damage: 14, radius: 0.78, scoreValue: 260, role: 'controller' as const }
    : kind === 'husk'
    ? { hp: 105, stagger: 125, speed: 3.6, damage: 24, radius: 1.15, scoreValue: 340, role: 'bruiser' as const }
    : isBoss
    ? { hp: 260, stagger: 165, speed: 4.2, damage: 28, radius: 1.72, scoreValue: 1800, role: 'bruiser' as const }
    : { hp: 34, stagger: 32, speed: 4.4, damage: 10, radius: 0.74, scoreValue: 110, role: 'rusher' as const };

  const eliteMult = eliteElement && !isBoss ? 1.2 : 1.0;
  const maxHp = Math.round(baseStats.hp * tierMod.hp * eliteMult);
  const maxStagger = Math.round(baseStats.stagger * tierMod.stagger);
  const speed = baseStats.speed * tierMod.speed * (eliteElement && !isBoss ? 1.08 : 1.0);
  const damage = Math.round(baseStats.damage * tierMod.atk * (eliteElement && !isBoss ? 1.15 : 1.0));
  const radius = baseStats.radius * (tier === 'boss' ? 1.05 : baseScale);
  const scoreValue = Math.round(
    baseStats.scoreValue * (tier === 'alpha' ? 1.8 : tier === 'runt' ? 0.75 : 1) * (eliteElement ? 1.4 : 1)
  );

  z.id = nextZombieId++;
  z.tier = tier;
  z.baseScale = baseScale;
  z.eliteElement = eliteElement;
  z.bossName = bossName;
  if (z.bossChargeDir) z.bossChargeDir.set(0, 0, 1);
  z.lungeDir.set(0, 0, 1);
  z.bossSummonedHalf = false;
  z.bossSkillToggle = false;

  z.group.position.set(x, 0, posZ);
  z.group.rotation.set(0, 0, 0);
  z.group.scale.setScalar(baseScale);
  z.torso.scale.setScalar(1);
  z.accent.scale.setScalar(1);
  z.head.rotation.set(0, 0, 0);

  if (eliteElement && elementHex !== undefined) {
    let elMat = cache.projMats.get(elementHex);
    if (!elMat) {
      elMat = registry.trackMat(new THREE.MeshBasicMaterial({ color: elementHex }));
      cache.projMats.set(elementHex, elMat);
    }
    if (!z.eliteCrown) {
      const crown = new THREE.Group();
      crown.position.set(0, headY + (isBoss ? 0.82 : 0.62), 0);
      const halo = new THREE.Mesh(cache.eliteCrownGeo, cache.goldCrownMat);
      const gem = new THREE.Mesh(cache.orbGeoSm, elMat);
      gem.position.y = 0.22;
      crown.add(halo, gem);
      if (isBoss) crown.scale.setScalar(1.35);
      z.group.add(crown);
      z.eliteCrown = crown;
      z.eliteCrownGem = gem;
    } else {
      z.eliteCrown.visible = true;
      if (z.eliteCrownGem) z.eliteCrownGem.material = elMat;
    }
  } else if (z.eliteCrown) {
    z.eliteCrown.visible = false;
  }

  if (z.telegraphRing) z.telegraphRing.visible = false;
  z.staggerHalo.visible = false;

  for (let i = 0; i < z.flashMeshes.length; i++) {
    const fm = z.flashMeshes[i];
    fm.mesh.material = fm.defaultMat;
  }

  z.hp = maxHp;
  z.maxHp = maxHp;
  z.stagger = 0;
  z.maxStagger = maxStagger;
  z.staggerTimer = 0;
  z.wailBuffTimer = 0;
  z.recoveryTimer = 0;
  z.flankSign = Math.random() < 0.5 ? -1 : 1;
  z.flankSwitchTimer = 1.2 + Math.random() * 1.4;
  z.speed = speed;
  z.baseSpeed = speed;
  z.damage = damage;
  z.radius = radius;
  z.scoreValue = scoreValue;
  z.behaviorRole = baseStats.role;
  z.state = 'wander';
  z.wanderAngle = Math.random() * Math.PI * 2;
  z.wanderTimer = 1 + Math.random() * 2;
  z.attackCd = 0.35 + Math.random() * 0.4;
  z.windupTimer = 0;
  z.hitFlash = 0;
  z.hitRecoilTimer = 0;
  z.hitRecoilDir = 1;
  z.walkPhase = Math.random() * Math.PI * 2;
}

/**
 * Distinct procedural animation per Monster Archetype + Staggered / Windup / Attack poses.
 */
export function updateZombieAnimation(
  z: ZombieEntity,
  dt: number,
  moveSpd: number,
  elapsed: number,
  skipFarLimbTrig = false
): void {
  if (
    skipFarLimbTrig &&
    z.state !== 'staggered' &&
    z.state !== 'windup' &&
    z.state !== 'charge' &&
    (!z.hitRecoilTimer || z.hitRecoilTimer <= 0)
  ) {
    if (z.staggerHalo.visible) z.staggerHalo.visible = false;
    if (moveSpd > 0.05) z.walkPhase += dt * moveSpd * 0.9;
    return;
  }
  const isBoss = z.kind === 'boss';
  const isHusk = z.kind === 'husk' || isBoss;
  const isBloat = z.kind === 'bloat';
  const isShrieker = z.kind === 'shrieker';
  const isStalker = z.kind === 'stalker';

  // Staggered pose: slumped backward/sideways + spinning golden stagger halo
  if (z.state === 'staggered') {
    z.staggerHalo.visible = true;
    z.staggerHalo.rotation.z = elapsed * 5.2;
    z.staggerHalo.position.x = Math.sin(elapsed * 8) * 0.14;
    z.torso.rotation.x = -0.35;
    z.torso.rotation.z = Math.sin(elapsed * 9) * 0.16;
    z.head.rotation.x = 0.42;
    z.leftArm.rotation.x = -0.35;
    z.rightArm.rotation.x = -0.35;
    z.leftLeg.rotation.x = 0.2;
    z.rightLeg.rotation.x = -0.2;
    return;
  }
  z.staggerHalo.visible = false;

  // Spectral hover & shroud ribbon wave for Wraith Shrieker
  if (isShrieker) {
    const hoverWave = Math.sin(elapsed * 2.4 + z.id) * 0.14;
    z.torso.position.y = 1.48 + z.hoverOffset + hoverWave;
    z.head.position.y = 2.38 + z.hoverOffset + hoverWave;
    z.leftArm.position.y = 1.82 + z.hoverOffset + hoverWave;
    z.rightArm.position.y = 1.82 + z.hoverOffset + hoverWave;
    z.accent.position.y = 1.7 + z.hoverOffset + hoverWave;
    z.accent.rotation.z = elapsed * 1.8;
    z.leftLeg.rotation.x = 0.28 + Math.sin(elapsed * 2.8 + z.id) * 0.2;
    z.rightLeg.rotation.x = 0.28 + Math.cos(elapsed * 2.8 + z.id) * 0.2;
    if (z.state === 'windup') {
      z.leftArm.rotation.x = -2.45;
      z.rightArm.rotation.x = -2.45;
      z.accent.scale.setScalar(1.35 + Math.sin(elapsed * 14) * 0.16);
    } else {
      z.leftArm.rotation.x = -1.05 + Math.sin(elapsed * 2.2) * 0.12;
      z.rightArm.rotation.x = -1.05 - Math.sin(elapsed * 2.2) * 0.12;
      z.accent.scale.setScalar(1);
    }
    return;
  }

  // Windup / Charge poses
  if (z.state === 'windup') {
    if (isBloat) {
      const pulse = 1 + Math.sin(elapsed * 22) * 0.14;
      z.torso.scale.set(pulse, 1.08, pulse);
      z.accent.scale.setScalar(1.12 + Math.sin(elapsed * 26) * 0.12);
      z.leftArm.rotation.x = -2.0;
      z.rightArm.rotation.x = -2.0;
    } else if (isStalker) {
      // Crouched predator pounce coil
      z.torso.rotation.x = 0.55;
      z.leftArm.rotation.x = 0.45;
      z.rightArm.rotation.x = 0.45;
      z.leftLeg.rotation.x = -0.65;
      z.rightLeg.rotation.x = 0.45;
    } else if (isHusk) {
      z.torso.rotation.x = -0.22;
      z.leftArm.rotation.x = -2.55;
      z.rightArm.rotation.x = -2.55;
    } else {
      z.leftArm.rotation.x = -2.25;
      z.rightArm.rotation.x = -2.25;
    }
    return;
  }

  if (z.state === 'charge') {
    if (isStalker) {
      // Mid-air stretched talon leap
      z.torso.rotation.x = 0.65;
      z.leftArm.rotation.x = -2.15;
      z.rightArm.rotation.x = -2.15;
      z.leftLeg.rotation.x = 0.7;
      z.rightLeg.rotation.x = 0.55;
    } else if (isHusk) {
      // Heavy shoulder-check ram
      z.torso.rotation.x = 0.35;
      z.torso.rotation.y = 0.35;
      z.leftArm.rotation.x = -1.6;
      z.rightArm.rotation.x = -0.4;
    }
    return;
  }

  // Recovery / Neutral locomotion
  z.torso.scale.setScalar(1);
  if (isBloat) {
    z.accent.scale.setScalar(1 + Math.sin(elapsed * 5 + z.id) * 0.08);
  }

  if (moveSpd > 0.05) {
    const rate = isStalker ? 1.18 : isHusk ? 0.72 : isBloat ? 0.78 : 0.92;
    z.walkPhase += dt * (moveSpd * rate);
    const swing = Math.sin(z.walkPhase) * (isStalker ? 0.78 : isHusk ? 0.42 : 0.54);
    z.leftLeg.rotation.x = swing;
    z.rightLeg.rotation.x = -swing;

    if (isStalker) {
      z.torso.rotation.x = 0.34;
      z.torso.rotation.z = z.flankSign * 0.14 + Math.sin(z.walkPhase) * 0.08;
      z.leftArm.rotation.x = -1.05 - swing * 0.65;
      z.rightArm.rotation.x = -1.05 + swing * 0.65;
    } else if (isBloat) {
      z.torso.rotation.x = 0.12;
      z.torso.rotation.z = Math.sin(z.walkPhase) * 0.13;
      z.leftArm.rotation.x = -1.15 - swing * 0.35;
      z.rightArm.rotation.x = -1.15 + swing * 0.35;
    } else if (isHusk) {
      z.torso.rotation.x = 0.1;
      z.torso.rotation.y = Math.sin(z.walkPhase) * 0.08;
      z.torso.rotation.z = Math.sin(z.walkPhase) * 0.06;
      z.leftArm.rotation.x = -1.2 - swing * 0.45;
      z.rightArm.rotation.x = -1.2 + swing * 0.45;
    } else {
      // Shambler asymmetrical limp
      z.torso.rotation.x = 0.22;
      z.torso.rotation.z = Math.sin(z.walkPhase * 0.5) * 0.14;
      z.leftArm.rotation.x = -1.45 + Math.sin(z.walkPhase) * 0.22;
      z.rightArm.rotation.x = -1.25 - Math.sin(z.walkPhase) * 0.18;
    }
  } else {
    z.leftLeg.rotation.x = 0;
    z.rightLeg.rotation.x = 0;
    z.torso.rotation.y = 0;
    z.torso.rotation.z = Math.sin(elapsed * 2 + z.id) * 0.04;
    z.torso.rotation.x = isStalker ? 0.28 : z.kind === 'shambler' ? 0.16 : 0.06;
    z.leftArm.rotation.x = isStalker ? -1.1 : -1.3;
    z.rightArm.rotation.x = isStalker ? -1.1 : -1.3;
  }

  // Smoothly recover squash/stretch and apply visceral hit recoil snap
  if (Math.abs(z.group.scale.x - 1) > 0.004 || Math.abs(z.group.scale.y - 1) > 0.004) {
    const k = Math.min(1, dt * 16);
    z.group.scale.x += (1 - z.group.scale.x) * k;
    z.group.scale.y += (1 - z.group.scale.y) * k;
    z.group.scale.z += (1 - z.group.scale.z) * k;
  }
  if (z.hitRecoilTimer && z.hitRecoilTimer > 0) {
    z.hitRecoilTimer = Math.max(0, z.hitRecoilTimer - dt);
    const recoil = Math.min(1, z.hitRecoilTimer / 0.16);
    const dir = z.hitRecoilDir ?? 1;
    z.torso.rotation.x -= 0.46 * recoil;
    z.torso.rotation.z += 0.24 * recoil * dir;
    z.head.rotation.x -= 0.38 * recoil;
  }
}

export interface BilePoolHazard {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  life: number;
  maxLife: number;
  tickCd: number;
  damage: number;
}

export function createBilePoolHazard(
  x: number,
  y: number,
  z: number,
  damage: number,
  registry: ResourceRegistry
): BilePoolHazard {
  const cache = getEntityCache(registry);
  const mesh = new THREE.Mesh(cache.bilePoolGeo, cache.bilePoolMat);
  mesh.position.set(x, y + 0.05, z);
  return {
    mesh,
    x,
    z,
    radius: 2.6,
    life: 4.5,
    maxLife: 4.5,
    tickCd: 0.2,
    damage: Math.max(4, Math.round(damage * 0.35)),
  };
}

export interface PickupEntity {
  kind: 'medkit' | 'overdrive';
  group: THREE.Group;
  x: number;
  z: number;
  phase: number;
}

export function createPickupEntity(
  kind: 'medkit' | 'overdrive',
  x: number,
  z: number,
  palette: MaterialPalette,
  registry: ResourceRegistry
): PickupEntity {
  const cache = getEntityCache(registry);
  const group = new THREE.Group();
  group.position.set(x, 0.2, z);

  const crateGeo = kind === 'medkit' ? cache.medkitCrateGeo : cache.overdriveCrateGeo;
  const crate = new THREE.Mesh(crateGeo, palette.matte);
  crate.position.y = 0.65;
  crate.castShadow = true;

  const cross1 = new THREE.Mesh(cache.crossGeo, palette.lanternGlow);
  cross1.position.y = 1.14;
  const cross2 = new THREE.Mesh(cache.crossGeo, palette.lanternGlow);
  cross2.position.y = 1.14;
  cross2.rotation.y = Math.PI / 2;

  const ringMat = kind === 'medkit' ? cache.medkitRingMat : cache.overdriveRingMat;
  const ring = new THREE.Mesh(cache.pickupRingGeo, ringMat);
  ring.position.y = 0.06;

  group.add(crate, cross1, cross2, ring);
  return { kind, group, x, z, phase: Math.random() * Math.PI * 2 };
}

export interface ExpOrbEntity {
  id: number;
  group: THREE.Group;
  mesh: THREE.Mesh;
  glowMesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  value: number;
  phase: number;
  collected: boolean;
}

let nextExpOrbId = 1;

export function createExpOrb(
  x: number,
  z: number,
  value: number,
  _palette: MaterialPalette,
  registry: ResourceRegistry
): ExpOrbEntity {
  const cache = getEntityCache(registry);
  const group = new THREE.Group();
  group.position.set(x, 0.45, z);

  const crystalGeo = value >= 30 ? cache.orbGeoLg : cache.orbGeoSm;
  const crystalMat =
    value >= 30 ? cache.orbCrystalMats.high : value >= 20 ? cache.orbCrystalMats.mid : cache.orbCrystalMats.low;
  const mesh = new THREE.Mesh(crystalGeo, crystalMat);

  const glowMesh = new THREE.Mesh(
    cache.orbRingGeo,
    value >= 30 ? cache.orbRingMats.high : cache.orbRingMats.std
  );
  glowMesh.position.y = -0.32;

  group.add(mesh, glowMesh);

  return {
    id: nextExpOrbId++,
    group,
    mesh,
    glowMesh,
    x,
    y: 0.45,
    z,
    value,
    phase: Math.random() * Math.PI * 2,
    collected: false,
  };
}

export function reconfigureExpOrbEntity(
  orb: ExpOrbEntity,
  x: number,
  z: number,
  value: number,
  registry: ResourceRegistry
): void {
  const cache = getEntityCache(registry);
  orb.id = nextExpOrbId++;
  orb.x = x;
  orb.y = 0.45;
  orb.z = z;
  orb.value = value;
  orb.phase = Math.random() * Math.PI * 2;
  orb.collected = false;
  orb.group.position.set(x, 0.45, z);
  orb.mesh.geometry = value >= 30 ? cache.orbGeoLg : cache.orbGeoSm;
  orb.mesh.material =
    value >= 30 ? cache.orbCrystalMats.high : value >= 20 ? cache.orbCrystalMats.mid : cache.orbCrystalMats.low;
  orb.glowMesh.material = value >= 30 ? cache.orbRingMats.high : cache.orbRingMats.std;
}

export interface ProjectileEntity {
  id: number;
  group: THREE.Group;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  maxLife: number;
  radius: number;
  damage: number;
  pierceLeft: number;
  hitZombieIds: Set<number>;
  colorHex: number;
  kind: 'arrow' | 'orb' | 'wave' | 'acid' | 'bone_shard';
  fromEnemy?: boolean;
  spawnBilePool?: boolean;
}

let nextProjId = 1;

export function createProjectileEntity(
  x: number,
  y: number,
  z: number,
  dirX: number,
  dirZ: number,
  speed: number,
  damage: number,
  kind: 'arrow' | 'orb' | 'wave' | 'acid' | 'bone_shard',
  colorHex: number,
  registry: ResourceRegistry,
  fromEnemy = false,
  spawnBilePool = false
): ProjectileEntity {
  const cache = getEntityCache(registry);
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const rotY = Math.atan2(dirX, dirZ);
  group.rotation.y = rotY;

  let mat = cache.projMats.get(colorHex);
  if (!mat) {
    mat = registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
      })
    );
    cache.projMats.set(colorHex, mat);
  }

  let geo: THREE.BufferGeometry;
  let radius = 0.6;
  let life = 1.2;
  let pierceLeft = 1;

  if (kind === 'arrow') {
    geo = cache.projArrowGeo;
    radius = 0.55;
    life = 1.1;
    pierceLeft = 1;
  } else if (kind === 'wave') {
    geo = cache.projWaveGeo;
    radius = 1.3;
    life = 0.65;
    pierceLeft = 3;
  } else if (kind === 'acid') {
    geo = cache.projAcidGeo;
    radius = 0.65;
    life = 1.35;
    pierceLeft = 1;
  } else if (kind === 'bone_shard') {
    geo = cache.projBoneShardGeo;
    radius = 0.55;
    life = 1.5;
    pierceLeft = 1;
  } else {
    geo = cache.projOrbGeo;
    radius = 0.75;
    life = 1.3;
    pierceLeft = 1;
  }

  const mesh = new THREE.Mesh(geo, mat);
  group.add(mesh);

  return {
    id: nextProjId++,
    group,
    mesh,
    x,
    y,
    z,
    vx: dirX * speed,
    vz: dirZ * speed,
    life,
    maxLife: life,
    radius,
    damage,
    pierceLeft,
    hitZombieIds: new Set<number>(),
    colorHex,
    kind,
    fromEnemy,
    spawnBilePool,
  };
}

export function reconfigureProjectileEntity(
  proj: ProjectileEntity,
  x: number,
  y: number,
  z: number,
  dirX: number,
  dirZ: number,
  speed: number,
  damage: number,
  kind: 'arrow' | 'orb' | 'wave' | 'acid' | 'bone_shard',
  colorHex: number,
  registry: ResourceRegistry,
  fromEnemy = false,
  spawnBilePool = false
): void {
  const cache = getEntityCache(registry);
  let mat = cache.projMats.get(colorHex);
  if (!mat) {
    mat = registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.92,
      })
    );
    cache.projMats.set(colorHex, mat);
  }

  let geo: THREE.BufferGeometry;
  let radius = 0.6;
  let life = 1.2;
  let pierceLeft = 1;

  if (kind === 'arrow') {
    geo = cache.projArrowGeo;
    radius = 0.55;
    life = 1.1;
    pierceLeft = 1;
  } else if (kind === 'wave') {
    geo = cache.projWaveGeo;
    radius = 1.3;
    life = 0.65;
    pierceLeft = 3;
  } else if (kind === 'acid') {
    geo = cache.projAcidGeo;
    radius = 0.65;
    life = 1.35;
    pierceLeft = 1;
  } else if (kind === 'bone_shard') {
    geo = cache.projBoneShardGeo;
    radius = 0.55;
    life = 1.5;
    pierceLeft = 1;
  } else {
    geo = cache.projOrbGeo;
    radius = 0.75;
    life = 1.3;
    pierceLeft = 1;
  }

  proj.id = nextProjId++;
  proj.x = x;
  proj.y = y;
  proj.z = z;
  proj.vx = dirX * speed;
  proj.vz = dirZ * speed;
  proj.life = life;
  proj.maxLife = life;
  proj.radius = radius;
  proj.damage = damage;
  proj.pierceLeft = pierceLeft;
  proj.hitZombieIds.clear();
  proj.colorHex = colorHex;
  proj.kind = kind;
  proj.fromEnemy = fromEnemy;
  proj.spawnBilePool = spawnBilePool;

  proj.group.position.set(x, y, z);
  proj.group.rotation.set(0, Math.atan2(dirX, dirZ), 0);
  proj.mesh.rotation.set(0, 0, 0);
  proj.mesh.geometry = geo;
  proj.mesh.material = mat;
}

export interface TargetReticle {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerGroup: THREE.Group;
  mat: THREE.MeshBasicMaterial;
  setMode: (hardLocked: boolean) => void;
}

export function createTargetReticle(registry: ResourceRegistry): TargetReticle {
  const group = new THREE.Group();
  group.visible = false;

  const mat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x00f3ff,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  const outerGeo = registry.trackGeo(new THREE.RingGeometry(0.95, 1.18, 36).rotateX(-Math.PI / 2));
  const outerRing = new THREE.Mesh(outerGeo, mat);
  outerRing.position.y = 0.06;

  const innerGroup = new THREE.Group();
  innerGroup.position.y = 0.07;
  const chevronGeo = registry.trackGeo(new THREE.ConeGeometry(0.18, 0.36, 3).rotateX(Math.PI / 2));
  for (let i = 0; i < 4; i++) {
    const c = new THREE.Mesh(chevronGeo, mat);
    const a = (i * Math.PI) / 2;
    c.position.set(Math.cos(a) * 1.28, 0, Math.sin(a) * 1.28);
    c.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
    innerGroup.add(c);
  }

  group.add(outerRing, innerGroup);

  const setMode = (hardLocked: boolean) => {
    mat.color.setHex(hardLocked ? 0xff3100 : 0x00f3ff);
  };

  return { group, outerRing, innerGroup, mat, setMode };
}

export class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly capacity = 140;
  private activeCount = 0;
  private readonly colorScratch = new THREE.Color();

  constructor(scene: THREE.Scene, registry: ResourceRegistry) {
    const geo = registry.trackGeo(new THREE.IcosahedronGeometry(0.22, 0));
    const mat = registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        toneMapped: false,
      })
    );
    this.mesh = new THREE.InstancedMesh(geo, mat, this.capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;

    const colors = new Float32Array(this.capacity * 3);
    for (let i = 0; i < colors.length; i++) colors[i] = 1;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

    wasmKernels.pActive.fill(0, 0, this.capacity);
    const matOut = wasmKernels.pMatOut;
    matOut.fill(0, 0, this.capacity * 16);
    this.colorScratch.setHex(0x84cc16);

    for (let i = 0; i < this.capacity; i++) {
      const base = i * 16;
      matOut[base + 13] = -50;
      matOut[base + 15] = 1;
      this.mesh.setColorAt(i, this.colorScratch);
    }
    (this.mesh.instanceMatrix.array as Float32Array).set(matOut.subarray(0, this.capacity * 16));
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  public burst(x: number, y: number, z: number, colorHex: number, count = 10, speed = 7): void {
    let spawned = 0;
    const {
      pActive,
      pLife,
      pMaxLife,
      pX,
      pY,
      pZ,
      pVx,
      pVy,
      pVz,
      pScale,
      pRx,
      pRy,
    } = wasmKernels;

    this.colorScratch.setHex(colorHex);
    for (let i = 0; i < this.capacity && spawned < count; i++) {
      if (pActive[i] === 0) {
        pActive[i] = 1;
        this.activeCount++;
        const life = 0.28 + Math.random() * 0.28;
        pLife[i] = life;
        pMaxLife[i] = life;
        pX[i] = x + (Math.random() - 0.5) * 0.5;
        pY[i] = y + (Math.random() - 0.5) * 0.4;
        pZ[i] = z + (Math.random() - 0.5) * 0.5;
        const a = Math.random() * Math.PI * 2;
        const spd = (0.4 + Math.random() * 0.8) * speed;
        pVx[i] = Math.cos(a) * spd;
        pVy[i] = 2.5 + Math.random() * speed * 0.7;
        pVz[i] = Math.sin(a) * spd;
        pScale[i] = 0.65 + Math.random() * 0.85;
        pRx[i] = Math.random() * 6;
        pRy[i] = Math.random() * 6;
        this.mesh.setColorAt(i, this.colorScratch);
        spawned++;
      }
    }
    if (spawned > 0) {
      this.mesh.visible = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public update(dt: number): void {
    if (this.activeCount === 0) return;

    this.activeCount = wasmKernels.stepParticles(this.capacity, dt);
    (this.mesh.instanceMatrix.array as Float32Array).set(
      wasmKernels.pMatOut.subarray(0, this.capacity * 16)
    );
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.activeCount === 0) {
      this.mesh.visible = false;
    }
  }
}

export class ZombieThreatIndicators {
  private mesh: THREE.InstancedMesh;
  private dummy: THREE.Object3D;
  private colorScratch: THREE.Color;
  private capacity: number = 32;
  private candidateIndices: number[] = [];

  constructor(scene: THREE.Scene, registry: ResourceRegistry) {
    this.dummy = new THREE.Object3D();
    this.colorScratch = new THREE.Color();

    // Sharp chevron / arrowhead geometry pointing forward (+Y in 2D shape)
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.32);
    shape.lineTo(0.18, -0.16);
    shape.lineTo(0.08, -0.09);
    shape.lineTo(0, -0.02);
    shape.lineTo(-0.08, -0.09);
    shape.lineTo(-0.18, -0.16);
    shape.closePath();

    const extrudeSettings: THREE.ExtrudeGeometryOptions = {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 1,
    };
    // rotateX(Math.PI / 2) turns the tip from +Y to +Z, matching atan2(dx, dz) yaw
    const geo = registry.trackGeo(
      new THREE.ExtrudeGeometry(shape, extrudeSettings).rotateX(Math.PI / 2)
    );

    const mat = registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );

    this.mesh = new THREE.InstancedMesh(geo, mat, this.capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 8;
    this.mesh.count = 0;

    const colors = new Float32Array(this.capacity * 3);
    for (let i = 0; i < this.capacity * 3; i++) {
      colors[i] = 1.0;
    }
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

    scene.add(this.mesh);
  }

  public update(
    playerPos: THREE.Vector3,
    zombies: ZombieEntity[],
    inLobby: boolean,
    elapsed: number
  ): void {
    if (inLobby || zombies.length === 0) {
      if (this.mesh.count !== 0) {
        this.mesh.count = 0;
      }
      return;
    }

    this.candidateIndices.length = 0;
    for (let i = 0; i < zombies.length; i++) {
      if (zombies[i].hp > 0) {
        this.candidateIndices.push(i);
      }
    }

    const aliveCount = this.candidateIndices.length;
    if (aliveCount === 0) {
      if (this.mesh.count !== 0) {
        this.mesh.count = 0;
      }
      return;
    }

    const px = playerPos.x;
    const pz = playerPos.z;

    if (aliveCount > this.capacity) {
      this.candidateIndices.sort((a, b) => {
        const za = zombies[a];
        const zb = zombies[b];
        const da = (za.group.position.x - px) ** 2 + (za.group.position.z - pz) ** 2;
        const db = (zb.group.position.x - px) ** 2 + (zb.group.position.z - pz) ** 2;
        return da - db;
      });
    }

    const count = Math.min(aliveCount, this.capacity);
    this.mesh.count = count;

    const orbitRadius = 2.35;
    const groundElevation = getGroundElevation(px, pz);

    for (let i = 0; i < count; i++) {
      const z = zombies[this.candidateIndices[i]];
      const zx = z.group.position.x;
      const zz = z.group.position.z;

      const dx = zx - px;
      const dz = zz - pz;
      const dist = Math.hypot(dx, dz);

      let dirX = 0;
      let dirZ = 1;
      if (dist > 0.001) {
        dirX = dx / dist;
        dirZ = dz / dist;
      }

      const yaw = Math.atan2(dirX, dirZ);
      const hover = Math.sin(elapsed * 5.2 + i * 0.9) * 0.025;
      const arrowY = groundElevation + 0.18 + hover;

      const posX = px + dirX * orbitRadius;
      const posZ = pz + dirZ * orbitRadius;

      this.dummy.position.set(posX, arrowY, posZ);
      this.dummy.rotation.set(0, yaw, 0);

      const isUrgent = dist < 7.5 || z.state === 'windup' || z.state === 'charge';
      const isDistant = dist > 18.0;
      const isBoss = z.tier === 'boss' || z.tier === 'alpha';

      let scale = 1.0;
      if (isUrgent) {
        const pulse = 1.0 + Math.sin(elapsed * 12.0 + i) * 0.18;
        scale = (isBoss ? 1.45 : 1.22) * pulse;
        this.colorScratch.setHex(0xff1e27);
      } else if (isDistant) {
        scale = isBoss ? 1.15 : 0.82;
        this.colorScratch.setHex(0xfb923c);
      } else {
        const pulse = 1.0 + Math.sin(elapsed * 4.5 + i) * 0.08;
        scale = (isBoss ? 1.3 : 1.0) * pulse;
        this.colorScratch.setHex(0xf97316);
      }

      this.dummy.scale.set(scale, scale, scale);
      this.dummy.updateMatrix();

      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.colorScratch);
    }

    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  public clear(): void {
    this.mesh.count = 0;
  }

  public dispose(): void {
    this.clear();
    if (this.mesh.parent) {
      this.mesh.parent.remove(this.mesh);
    }
  }
}

interface AfterimageSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  scaleXZ: number;
  scaleY: number;
}

export class DashAfterimagePool {
  private mesh: THREE.InstancedMesh;
  private dummy: THREE.Object3D;
  private colorScratch: THREE.Color;
  private capacity = 16;
  private slots: AfterimageSlot[] = [];

  constructor(scene: THREE.Scene, registry: ResourceRegistry) {
    this.dummy = new THREE.Object3D();
    this.colorScratch = new THREE.Color();

    // Sleek vertical spirit silhouette blade (Zero-GC InstancedMesh)
    const geo = registry.trackGeo(new THREE.OctahedronGeometry(0.62, 1));
    geo.scale(0.82, 1.95, 0.58);
    geo.translate(0, 1.15, 0);

    const mat = registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    );

    this.mesh = new THREE.InstancedMesh(geo, mat, this.capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;

    const colors = new Float32Array(this.capacity * 3);
    for (let i = 0; i < this.capacity * 3; i++) colors[i] = 1.0;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

    for (let i = 0; i < this.capacity; i++) {
      this.slots.push({
        active: false,
        life: 0,
        maxLife: 0.25,
        x: 0,
        y: -50,
        z: 0,
        yaw: 0,
        scaleXZ: 1,
        scaleY: 1,
      });
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }

    scene.add(this.mesh);
  }

  public spawn(x: number, y: number, z: number, yaw: number, hex: number, scale = 1.0, life = 0.26): void {
    let slotIdx = -1;
    let lowestLife = Infinity;
    for (let i = 0; i < this.capacity; i++) {
      if (!this.slots[i].active) {
        slotIdx = i;
        break;
      }
      if (this.slots[i].life < lowestLife) {
        lowestLife = this.slots[i].life;
        slotIdx = i;
      }
    }
    if (slotIdx < 0) return;

    const s = this.slots[slotIdx];
    s.active = true;
    s.life = life;
    s.maxLife = life;
    s.x = x;
    s.y = y;
    s.z = z;
    s.yaw = yaw;
    s.scaleXZ = scale;
    s.scaleY = scale;

    this.colorScratch.setHex(hex);
    this.mesh.setColorAt(slotIdx, this.colorScratch);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number): void {
    let dirty = false;
    for (let i = 0; i < this.capacity; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      dirty = true;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.dummy.position.set(0, -50, 0);
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.mesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const t = s.life / s.maxLife;
      s.y += dt * 0.45;
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(0, s.yaw, 0);
      this.dummy.scale.set(s.scaleXZ * t, s.scaleY * (0.65 + 0.45 * t), s.scaleXZ * t);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public clear(): void {
    for (let i = 0; i < this.capacity; i++) {
      this.slots[i].active = false;
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}


