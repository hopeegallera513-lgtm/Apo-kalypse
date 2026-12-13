import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  BOSS_PHASE_CONFIGS,
  BossAttackPattern,
  BossFsmRuntime,
  BossFsmState,
  BossPhase,
  BossPhaseConfig,
  BossStepContext,
  BossStepEvent,
  BossStepResult,
  BossTelegraphDecalKind,
  createBossFsmRuntime,
  resolveBossPhase,
  stepBossFsm,
} from './bossStateMachine';
import { computePoiseDecay, computePoiseHit, PoiseHitResult } from './combatMath';
import slamDecalUrl from '../assets/vfx/telegraph_slam_ring.png';
import chargeDecalUrl from '../assets/vfx/telegraph_charge_lane.png';
import cataclysmDecalUrl from '../assets/vfx/telegraph_cataclysm_nova.png';
import { CHARACTER_MOVESETS } from './characterMovesets';
import {
  attachPartToBone,
  buildHumanoidRig,
  CharacterRig,
  CharacterRigAnimator,
  CLASS_RIG_PROPORTIONS,
  HumanoidBoneName,
} from './characterRig';
import { CharacterMatBucket, CharacterTopologyBuilder } from './characterTopology';
import {
  ENEMY_TIER_MODS,
  EnemyTier,
  getGroundElevation,
  POISE_BREAK_DURATION_SEC,
  RENDER_LAYERS,
  ZombieKind,
} from './constants';
import { setHierarchyLayer } from './layerBloomPass';
import { ElementType, ServantClass } from './loadout';
import { colorizeGeometry, MaterialPalette, ResourceRegistry } from './materials';
import {
  applyPolarArcUVs,
  createArcaneRuneCircleShaderMaterial,
  createSlashTrailShaderMaterial,
} from './shaders';
import { wasmKernels } from './wasmKernels';

export {
  BOSS_PHASE_CONFIGS,
  createBossFsmRuntime,
  resolveBossPhase,
  stepBossFsm,
};
export type {
  BossAttackPattern,
  BossFsmRuntime,
  BossFsmState,
  BossPhase,
  BossPhaseConfig,
  BossStepContext,
  BossStepEvent,
  BossStepResult,
  BossTelegraphDecalKind,
};

export interface PlayerRig {
  group: THREE.Group;
  charLight: THREE.PointLight;
  slashMesh: THREE.Mesh;
  slashMat: THREE.ShaderMaterial;
  slashCoreMat: THREE.MeshBasicMaterial;
  battleAuraMesh: THREE.Mesh;
  battleAuraMat: THREE.ShaderMaterial;
  elementalAuraGroup: THREE.Group;
  bodyParts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
  triangleCount: number;
  classTriangleCounts: Record<ServantClass, number>;
  setWeaponClass: (cls: ServantClass, elementHex: number, element?: ElementType) => void;
  setGlowEnabled: (enabled: boolean) => void;
  playAttackClip: (clipName: string, durationSec?: number) => void;
  playSkillClip: (slot: 'skill1' | 'skill2') => void;
  playHitReact: () => void;
  playEmote: (emote: string) => void;
  updateAnimation: (dt: number, planarSpeed: number, isDashing: boolean, yawDeltaRad?: number) => void;
}

interface ClassModelBundle {
  rig: CharacterRig;
  animator: CharacterRigAnimator;
  parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
  triangleCount: number;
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
    const colored = colorizeGeometry(p.geo, p.hex, p.jitter ?? 0.03, undefined, 0);
    // Convert to non-indexed AFTER smooth indexed normal computation so mergeGeometries
    // never hits an index mismatch while keeping 100% smooth interpolated vertex normals.
    const unindexed = colored.index ? colored.toNonIndexed() : colored;
    if (unindexed !== colored) colored.dispose();
    if (unindexed.attributes.uv) unindexed.deleteAttribute('uv');
    if (unindexed.attributes.tangent) unindexed.deleteAttribute('tangent');
    prepped.push(unindexed);
  }
  const merged = mergeGeometries(prepped, false);
  for (const g of prepped) g.dispose();
  if (!merged) {
    return colorizeGeometry(new THREE.BoxGeometry(0.4, 0.4, 0.4), 0x94a3b8, 0.02, registry);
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
    if (!p.geo.attributes.normal) p.geo.computeVertexNormals();
    const nonIdx = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    if (nonIdx !== p.geo) p.geo.dispose();
    if (nonIdx.attributes.uv) nonIdx.deleteAttribute('uv');
    if (nonIdx.attributes.color) nonIdx.deleteAttribute('color');
    prepped.push(nonIdx);
  }
  const merged = mergeGeometries(prepped, false);
  for (const g of prepped) g.dispose();
  if (!merged) {
    return registry.trackGeo(new THREE.SphereGeometry(0.04, 10, 8));
  }
  return registry.trackGeo(merged);
}

// Reusable smooth procedural sculpting builders (fresh BufferGeometry per call for safe merging)
const gBox = (w: number, h: number, d: number, ws = 1, hs = 1, ds = 1) =>
  new THREE.BoxGeometry(w, h, d, ws, hs, ds);

const gSphere = (r: number, ws = 16, hs = 12) =>
  new THREE.SphereGeometry(r, ws, hs);

const gCyl = (rt: number, rb: number, h: number, radial = 14, heightSegs = 2, open = false, ts = 0, tl = Math.PI * 2) =>
  new THREE.CylinderGeometry(rt, rb, h, radial, heightSegs, open, ts, tl);

const gCone = (r: number, h: number, radial = 12, heightSegs = 2) =>
  new THREE.ConeGeometry(r, h, radial, heightSegs);

const gTorus = (r: number, tube: number, radialSegs = 10, tubularSegs = 20, arc = Math.PI * 2) =>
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
 * Builds all 7 distinct low-poly Servant Class character models (~1,800 - 2,200 tris target)
 * bound as continuous SkinnedMeshes to the 33-bone humanoid skeleton:
 * - 3-loop joints (elbows, knees, wrists, ankles, waist, shoulder sockets) with inner-bend compression
 * - 6-to-8 sided anatomical limbs & simplified 3-block hands
 * - ~25-30% triangle budget concentrated in chiseled Head/Face/Hair silhouette
 * - Crisp PBR material separation across Skin, Hair, Cloth, Leather, Armor & Elemental Trim
 */
export function createPlayerRig(palette: MaterialPalette, registry: ResourceRegistry): PlayerRig {
  const group = new THREE.Group();
  const bodyParts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }> = [];

  const shadow = new THREE.Mesh(palette.shadowGeo, palette.contactShadowHero);
  shadow.position.y = 0.025;
  group.add(shadow);

  // Dedicated real PointLight: actively casts rich saturated colored light onto the ground and scene
  // Modern Three.js physically correct decay=2: high intensity (28) and distance (14) with castShadow=false prevents self-shadowing
  const charLight = new THREE.PointLight(0xff5a36, 0, 14, 2.0);
  charLight.position.set(0, 1.45, 0.15);
  charLight.castShadow = false;
  charLight.visible = false;
  group.add(charLight);

  const elementalTrimMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff5a36,
      emissive: 0xff5a36,
      emissiveIntensity: 0,
      roughness: 0.15,
      metalness: 0.1,
    })
  );

  const WORLD_RIG_SCALE = 1.42;

  const transformGeo = (
    geo: THREE.BufferGeometry,
    pos?: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number]
  ): THREE.BufferGeometry => {
    applyPartTransform(geo, pos, rot, scale);
    return geo;
  };

  const buildClassBundle = (cls: ServantClass): ClassModelBundle => {
    const rig = buildHumanoidRig(cls);
    const prof = CLASS_RIG_PROPORTIONS[cls];
    const h = prof.heightScale;
    const w = prof.shoulderWidthScale;
    const lr = prof.limbRadiusScale;

    const topo = new CharacterTopologyBuilder(rig);

    const addPart = (
      boneName: HumanoidBoneName,
      bucket: CharacterMatBucket,
      geo: THREE.BufferGeometry,
      hex: number,
      pos?: [number, number, number],
      rot?: [number, number, number],
      scale?: [number, number, number],
      jitter = 0.028
    ) => {
      transformGeo(geo, pos, rot, scale);
      topo.addBoundGeometry(bucket, geo, hex, [{ bone: boneName, weight: 1 }], boneName, jitter);
    };

    const addPivotPart = (
      boneName: HumanoidBoneName,
      pivotPos: [number, number, number],
      pivotRot: [number, number, number],
      bucket: CharacterMatBucket,
      geo: THREE.BufferGeometry,
      hex: number,
      localPos?: [number, number, number],
      localRot?: [number, number, number],
      localScale?: [number, number, number],
      jitter = 0.026
    ) => {
      transformGeo(geo, localPos, localRot, localScale);
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(pivotPos[0], pivotPos[1], pivotPos[2]),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(pivotRot[0], pivotRot[1], pivotRot[2])),
        new THREE.Vector3(1, 1, 1)
      );
      geo.applyMatrix4(m);
      topo.addBoundGeometry(bucket, geo, hex, [{ bone: boneName, weight: 1 }], boneName, jitter);
    };

    const addHairCrown = (hex: number, scaleVec: [number, number, number] = [1.05, 0.94, 1.07]) => {
      // Smooth sculpted storybook hair cap covering back & top cranium cleanly
      const cap = gSphere(0.156 * h, 16, 12);
      cap.scale(scaleVec[0], scaleVec[1], scaleVec[2]);
      cap.translate(0, 0.118 * h, -0.015 * h);
      topo.addBoundGeometry('hair', cap, hex, [{ bone: 'Head', weight: 1 }], 'Head', 0.0);
    };

    if (cls === 'saber') {
      topo.addSculptedHeadAndFace({ h, skinHex: 0xfce1cc, irisHex: 0x10b981, browHex: 0xd97706 });
      addHairCrown(0xfacc15, [1.05, 0.96, 1.07]);
      // Parted golden front bangs + tapered cheek locks + signature curved ahoge + braided chignon bun + royal ribbon
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0xfde047,
        points: [
          { pos: [0.018 * h, 0.21 * h, 0.06 * h], rx: 0.048 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.055 * h, 0.16 * h, 0.135 * h], rx: 0.04 * h, rz: 0.022 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.062 * h, 0.095 * h, 0.142 * h], rx: 0.014 * h, rz: 0.01 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0xfde047,
        points: [
          { pos: [-0.018 * h, 0.21 * h, 0.06 * h], rx: 0.048 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [-0.055 * h, 0.16 * h, 0.135 * h], rx: 0.04 * h, rz: 0.022 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [-0.062 * h, 0.095 * h, 0.142 * h], rx: 0.014 * h, rz: 0.01 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0xfde047,
        points: [
          { pos: [0, 0.23 * h, 0.02 * h], rx: 0.02 * h, rz: 0.016 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.032 * h, 0.32 * h, 0.038 * h], rx: 0.014 * h, rz: 0.012 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.088 * h, 0.295 * h, 0.055 * h], rx: 0.005 * h, rz: 0.005 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
      for (const s of [1, -1] as const) {
        topo.addFacetedRibbonChain({
          bucket: 'hair',
          boneSpace: 'Head',
          sides: 4,
          hex: 0xfacc15,
          points: [
            { pos: [0.11 * h * s, 0.14 * h, 0.06 * h], rx: 0.038 * h, rz: 0.028 * h, weights: [{ bone: 'Head', weight: 1 }] },
            { pos: [0.125 * h * s, 0.05 * h, 0.082 * h], rx: 0.032 * h, rz: 0.024 * h, weights: [{ bone: 'Head', weight: 1 }] },
            { pos: [0.105 * h * s, -0.055 * h, 0.086 * h], rx: 0.01 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
          ],
        });
      }
      addPart('Head', 'hair', gSphere(0.082 * h, 7, 5), 0xeab308, [0, 0.095 * h, -0.17 * h]);
      addPart('Head', 'cloth', gTorus(0.068 * h, 0.017 * h, 5, 8), 0x1d4ed8, [0, 0.095 * h, -0.142 * h]);
      addPart('Head', 'cloth', gBox(0.135 * h, 0.044 * h, 0.024 * h), 0x1d4ed8, [0, 0.082 * h, -0.145 * h]);

      topo.addContouredTorsoAndNeck({
        h,
        w,
        lr,
        skinHex: 0xfce1cc,
        hipsHex: 0x1e3a8a,
        hipsBucket: 'cloth',
        chestHex: 0x1e3a8a,
        chestBucket: 'cloth',
        collarHex: 0xf59e0b,
        collarBucket: 'armor',
      });

      // Sculpted Silver Knight Cuirass + Gold Filigree Emblem + Belt Buckle
      addPart('Chest', 'armor', gCyl(0.19 * w, 0.155 * w, 0.24 * h, 8, 2), 0xe2e8f0, [0, 0.075 * h, 0.015], undefined, [1.08, 1, 0.78]);
      addPart('Chest', 'armor', gBox(0.12 * w, 0.19 * h, 0.045 * w), 0xf59e0b, [0, 0.08 * h, 0.14 * w]);
      addPart('Spine', 'armor', gBox(0.27 * w, 0.055 * h, 0.21 * w), 0xcbd5e1, [0, 0.02 * h, 0]);
      addPart('Hips', 'armor', gTorus(0.165 * w, 0.02 * h, 5, 10), 0xf59e0b, [0, 0.085 * h, 0], [Math.PI / 2, 0, 0], [1.06, 0.84, 1]);

      for (const s of [1, -1] as const) {
        const uBone = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
        addPart(uBone, 'armor', gSphere(0.098 * w, 7, 5), 0xe2e8f0, [0.026 * w * s, 0.015 * h, 0], [0, 0, -0.26 * s], [1.14, 0.78, 1.06]);
        addPart(uBone, 'cloth', gBox(0.145 * w, 0.024 * h, 0.16 * w), 0x1d4ed8, [0.036 * w * s, -0.04 * h, 0], [0, 0, -0.24 * s]);
      }

      topo.addAnatomicalLimbs({
        h,
        lr,
        upperHex: 0x1e3a8a,
        upperBucket: 'cloth',
        foreHex: 0xe2e8f0,
        foreBucket: 'armor',
        handHex: 0xcbd5e1,
        handBucket: 'armor',
        thighHex: 0x1e293b,
        thighBucket: 'cloth',
        shinHex: 0xdbe4ee,
        shinBucket: 'armor',
        footHex: 0xcbd5e1,
        footBucket: 'armor',
        soleHex: 0x334155,
      });

      // Continuous Pleated Royal-Blue Battle Skirt + Armored Silver Hip Tassets
      topo.addSkinnedBattleSkirt({ h, w, hex: 0x1d4ed8, hemHex: 0xf8fafc, lengthScale: 1.05, sides: 10 });
      addPart('Hips', 'cloth', gBox(0.14 * w, 0.52 * h, 0.026), 0xf8fafc, [0, -0.28 * h, 0.21 * w], [-0.14, 0, 0]);
      for (const s of [1, -1] as const) {
        const skBone = s === 1 ? 'Skirt_L' : 'Skirt_R';
        addPart(skBone, 'armor', gBox(0.075 * w, 0.36 * h, 0.22 * w), 0xe2e8f0, [0.058 * w * s, -0.18 * h, 0], [0, 0, -0.18 * s]);
        addPart(skBone, 'armor', gBox(0.082 * w, 0.045 * h, 0.23 * w), 0xf59e0b, [0.062 * w * s, -0.35 * h, 0], [0, 0, -0.18 * s]);
      }

      // Excalibur Broadsword in Weapon_R
      const spRot: [number, number, number] = [Math.PI * 0.34, 0, 0];
      addPivotPart('Weapon_R', [0, 0, 0], spRot, 'leather', gCyl(0.022, 0.024, 0.22, 6, 1), 0x1e3a8a, [0, 0, 0], [Math.PI / 2, 0, 0]);
      addPivotPart('Weapon_R', [0, 0, 0], spRot, 'armor', gSphere(0.038, 6, 4), 0xf59e0b, [0, 0, -0.125]);
      addPivotPart('Weapon_R', [0, 0, 0], spRot, 'armor', gBox(0.25, 0.046, 0.058), 0xf59e0b, [0, 0, 0.11]);
      addPivotPart('Weapon_R', [0, 0, 0], spRot, 'trim', new THREE.OctahedronGeometry(0.042, 0), 0xffffff, [0, 0, 0.11]);
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, -0.042);
      bladeShape.lineTo(0.86, -0.03);
      bladeShape.lineTo(1.06, 0);
      bladeShape.lineTo(0.86, 0.03);
      bladeShape.lineTo(0, 0.042);
      bladeShape.closePath();
      const sBladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: 1 });
      addPivotPart('Weapon_R', [0, 0, 0], spRot, 'armor', sBladeGeo, 0xf8fafc, [0.008, 0, 0.13], [0, -Math.PI / 2, 0]);
    } else if (cls === 'archer') {
      topo.addSculptedHeadAndFace({ h, skinHex: 0xf3cbb0, irisHex: 0x65a30d, browHex: 0x5c3a21 });
      addHairCrown(0x6b4423, [1.04, 0.96, 1.06]);
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0x5c3a21,
        points: [
          { pos: [-0.03 * h, 0.21 * h, 0.07 * h], rx: 0.05 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [-0.055 * h, 0.15 * h, 0.132 * h], rx: 0.04 * h, rz: 0.022 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [-0.035 * h, 0.095 * h, 0.138 * h], rx: 0.012 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
      for (const s of [1, -1] as const) {
        topo.addFacetedRibbonChain({
          bucket: 'hair',
          boneSpace: 'Head',
          sides: 4,
          hex: 0x6b4423,
          points: [
            { pos: [0.115 * h * s, 0.13 * h, 0.05 * h], rx: 0.038 * h, rz: 0.026 * h, weights: [{ bone: 'Head', weight: 1 }] },
            { pos: [0.125 * h * s, 0.04 * h, 0.068 * h], rx: 0.028 * h, rz: 0.02 * h, weights: [{ bone: 'Head', weight: 1 }] },
            { pos: [0.105 * h * s, -0.05 * h, 0.065 * h], rx: 0.01 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
          ],
        });
      }

      topo.addContouredTorsoAndNeck({
        h,
        w,
        lr,
        skinHex: 0xf3cbb0,
        hipsHex: 0x3f6212,
        hipsBucket: 'cloth',
        chestHex: 0x5c3a21,
        chestBucket: 'leather',
        collarHex: 0x2d4a2b,
        collarBucket: 'cloth',
      });

      // Forest Cowl Hood + Leather Brigandine Chest Strap + Elemental Clasp
      addPart('Chest', 'cloth', gCyl(0.18 * w, 0.25 * w, 0.16 * h, 8, 1), 0x2d4a2b, [0, 0.16 * h, -0.01], undefined, [1.06, 1, 0.94]);
      addPart('Chest', 'leather', gBox(0.31 * w, 0.048 * h, 0.21 * w), 0x3e2723, [0, -0.07 * h, 0.005]);
      addPart('Chest', 'leather', gBox(0.062 * w, 0.26 * h, 0.21 * w), 0x4a2c18, [0.035 * w, 0.06 * h, 0.01], [0, 0, 0.42]);
      addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.04, 0), 0xffffff, [0, 0.18 * h, 0.16 * w]);

      topo.addSkinnedCloak({ h, w, hex: 0x2d4a2b, trimHex: 0x365314, lengthScale: 1.02 });

      // Quiver & Arrows on Back_Mount
      const qRot: [number, number, number] = [0.15, 0, -0.42];
      const qPos: [number, number, number] = [-0.08 * w, 0.04 * h, -0.05];
      addPivotPart('Back_Mount', qPos, qRot, 'leather', gCyl(0.068, 0.048, 0.46, 7, 1), 0x4a2c18);
      for (const [ax, az] of [[-0.022, 0.01], [0, -0.016], [0.022, 0.012], [-0.012, -0.016]]) {
        addPivotPart('Back_Mount', qPos, qRot, 'leather', gCyl(0.008, 0.008, 0.22, 5, 1), 0xd97706, [ax, 0.27, az]);
        addPivotPart('Back_Mount', qPos, qRot, 'trim', gBox(0.013, 0.065, 0.04), 0xffffff, [ax, 0.36, az]);
      }

      topo.addAnatomicalLimbs({
        h,
        lr,
        upperHex: 0x3f6212,
        upperBucket: 'cloth',
        foreHex: 0x4a2c18,
        foreBucket: 'leather',
        handHex: 0xf3cbb0,
        thighHex: 0x365314,
        thighBucket: 'cloth',
        shinHex: 0x4a2c18,
        shinBucket: 'leather',
        footHex: 0x3e2723,
        footBucket: 'leather',
        bootCuffHex: 0x5c3a21,
        bootCuffBucket: 'leather',
      });

      // Recurve Bow in Weapon_L + Nocked Arrow in Weapon_R
      const bowCurve = gTube(
        [[0, -0.46, -0.18], [0, -0.34, -0.02], [0, -0.14, 0.16], [0, 0, 0.22], [0, 0.14, 0.16], [0, 0.34, -0.02], [0, 0.46, -0.18]],
        12,
        0.024,
        6,
        false
      );
      addPart('Weapon_L', 'leather', bowCurve, 0x6b4423);
      addPart('Weapon_L', 'armor', gCyl(0.03, 0.03, 0.15, 6, 1), 0x92400e, [0, 0, 0.22]);
      addPart('Weapon_L', 'cloth', gCyl(0.006, 0.006, 0.9, 5, 1), 0xe2e8f0, [0, 0, -0.175]);
      addPart('Weapon_L', 'trim', new THREE.OctahedronGeometry(0.036, 0), 0xffffff, [0, 0, 0.255]);

      const arRot: [number, number, number] = [Math.PI * 0.25, 0, 0];
      addPivotPart('Weapon_R', [0, 0, 0], arRot, 'leather', gCyl(0.01, 0.01, 0.66, 5, 1), 0xa16207, [0, 0, 0.22], [Math.PI / 2, 0, 0]);
      addPivotPart('Weapon_R', [0, 0, 0], arRot, 'armor', gCone(0.036, 0.12, 5, 1), 0xe2e8f0, [0, 0, 0.57], [Math.PI / 2, 0, 0]);
      addPivotPart('Weapon_R', [0, 0, 0], arRot, 'trim', gBox(0.014, 0.062, 0.09), 0xffffff, [0, 0, -0.08]);
    } else if (cls === 'lancer') {
      topo.addSculptedHeadAndFace({ h, skinHex: 0xf3cbb0, irisHex: 0xdc2626, browHex: 0x1d4ed8, sternBrow: true });
      addHairCrown(0x1d4ed8, [1.02, 0.96, 1.05]);
      // Spiky swept-back cobalt hair spikes + nape tail
      for (const [sx, sy, sz, rx, rz] of [
        [0, 0.23 * h, 0.02, -0.45, 0],
        [0.08 * h, 0.21 * h, -0.02, -0.5, -0.45],
        [-0.08 * h, 0.21 * h, -0.02, -0.5, 0.45],
        [0.108 * h, 0.14 * h, -0.06 * h, -0.85, -0.55],
        [-0.108 * h, 0.14 * h, -0.06 * h, -0.85, 0.55],
        [0, 0.18 * h, -0.12 * h, -1.1, 0],
        [0, -0.02 * h, -0.155 * h, 2.75, 0],
      ]) {
        addPart('Head', 'hair', gCone(0.052 * h, 0.185 * h, 5, 1), 0x2563eb, [sx, sy, sz], [rx, 0, rz]);
      }

      topo.addContouredTorsoAndNeck({
        h,
        w,
        lr,
        skinHex: 0xf3cbb0,
        hipsHex: 0x4c0519,
        hipsBucket: 'armor',
        chestHex: 0x881337,
        chestBucket: 'armor',
        collarHex: 0x334155,
        collarBucket: 'leather',
      });
      addPart('Chest', 'armor', gBox(0.29 * w, 0.16 * h, 0.2 * w), 0x9f1239, [0, 0.115 * h, 0.02]);
      addPart('Spine', 'leather', gBox(0.24 * w, 0.14 * h, 0.18 * w), 0x334155, [0, 0.03 * h, 0.01]);
      addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.036, 0), 0xffffff, [0, 0.13 * h, 0.14 * w]);

      for (const s of [1, -1] as const) {
        const uBone = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
        const skBone = s === 1 ? 'Skirt_L' : 'Skirt_R';
        const shBone = s === 1 ? 'Shin_L' : 'Shin_R';
        addPart(uBone, 'armor', gBox(0.145 * w, 0.1 * h, 0.16 * w), 0x9f1239, [0.028 * w * s, 0.02 * h, 0], [0, 0, -0.32 * s]);
        addPart(uBone, 'armor', gCone(0.042 * w, 0.105 * h, 5, 1), 0xbe123c, [0.075 * w * s, 0.085 * h, 0], [0, 0, -0.55 * s]);
        addPart(skBone, 'armor', gBox(0.088 * w, 0.28 * h, 0.2 * w), 0x9f1239, [0.04 * w * s, -0.14 * h, 0], [0, 0, -0.16 * s]);
        addPart(shBone, 'armor', gCone(0.062 * lr, 0.14 * h, 5, 1), 0xbe123c, [0, -0.02 * h, 0.058 * lr], [0.25, 0, 0]);
      }

      topo.addAnatomicalLimbs({
        h,
        lr,
        upperHex: 0x881337,
        upperBucket: 'armor',
        foreHex: 0x9f1239,
        foreBucket: 'armor',
        handHex: 0x4c0519,
        handBucket: 'armor',
        thighHex: 0x881337,
        thighBucket: 'armor',
        shinHex: 0x9f1239,
        shinBucket: 'armor',
        footHex: 0x475569,
        footBucket: 'armor',
        soleHex: 0x1e293b,
      });

      const lRot: [number, number, number] = [Math.PI * 0.11, 0, 0];
      addPivotPart('Weapon_R', [0, 0, 0], lRot, 'armor', gCyl(0.024, 0.022, 1.94, 6, 2), 0x9f1239, [0, 0, 0.25], [Math.PI / 2, 0, 0]);
      addPivotPart('Weapon_R', [0, 0, 0], lRot, 'armor', gCone(0.092, 0.25, 6, 1), 0xbe123c, [0, 0, 0.86], [Math.PI / 2, 0, 0]);
      addPivotPart('Weapon_R', [0, 0, 0], lRot, 'armor', gCone(0.074, 0.19, 6, 1), 0xbe123c, [0, 0, 0.68], [Math.PI / 2, 0, 0]);
      addPivotPart('Weapon_R', [0, 0, 0], lRot, 'armor', gCone(0.084, 0.56, 5, 2), 0xe11d48, [0, 0, 1.25], [Math.PI / 2, 0, 0]);
      addPivotPart('Weapon_R', [0, 0, 0], lRot, 'trim', gCone(0.042, 0.2, 5, 1), 0xffffff, [0, 0, -0.78], [-Math.PI / 2, 0, 0]);
    } else if (cls === 'rider') {
      topo.addSculptedHeadAndFace({ h, skinHex: 0xf5d0b5, irisHex: 0x92400e, browHex: 0x7c4324 });
      addHairCrown(0x7c4324, [1.05, 0.96, 1.05]);
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0x8b4c28,
        points: [
          { pos: [0.02 * h, 0.21 * h, 0.06 * h], rx: 0.05 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.045 * h, 0.15 * h, 0.13 * h], rx: 0.035 * h, rz: 0.022 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.065 * h, 0.105 * h, 0.135 * h], rx: 0.012 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0x7c4324,
        points: [
          { pos: [-0.03 * h, 0.21 * h, 0.06 * h], rx: 0.048 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [-0.068 * h, 0.15 * h, 0.125 * h], rx: 0.032 * h, rz: 0.02 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [-0.08 * h, 0.095 * h, 0.12 * h], rx: 0.012 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });

      topo.addContouredTorsoAndNeck({
        h,
        w,
        lr,
        skinHex: 0xf5d0b5,
        hipsHex: 0xcbd5c0,
        hipsBucket: 'cloth',
        chestHex: 0xcbd5c0,
        chestBucket: 'cloth',
        collarHex: 0x3b5978,
        collarBucket: 'cloth',
      });

      addPart('Hips', 'leather', gBox(0.31 * w, 0.056 * h, 0.23 * w), 0x5c3a21, [0, 0.04 * h, 0]);
      addPart('Hips', 'armor', gBox(0.068 * w, 0.068 * h, 0.038 * w), 0xf59e0b, [0, 0.04 * h, 0.118 * w]);
      for (const s of [1, -1] as const) {
        addPart('Hips', 'leather', gBox(0.078 * w, 0.115 * h, 0.11 * w), 0x78350f, [0.172 * w * s, 0, 0.03]);
      }

      addPart('Chest', 'cloth', gCyl(0.18 * w, 0.29 * w, 0.15 * h, 8, 1), 0x3b5978, [0, 0.16 * h, 0], undefined, [1.06, 1, 0.92]);
      addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.036, 0), 0xffffff, [0, 0.18 * h, 0.158 * w]);
      topo.addSkinnedCloak({ h, w, hex: 0x3b5978, trimHex: 0x476b8f, lengthScale: 0.72 });
      addPart('Back_Mount', 'leather', gBox(0.25 * w, 0.27 * h, 0.135 * w), 0x5c4033, [0, 0.03 * h, -0.05]);
      addPart('Back_Mount', 'cloth', gCyl(0.052 * w, 0.052 * w, 0.29 * w, 7, 1), 0x94a3b8, [0, 0.185 * h, -0.05], [0, 0, Math.PI / 2]);

      topo.addAnatomicalLimbs({
        h,
        lr,
        upperHex: 0x3b5978,
        upperBucket: 'cloth',
        foreHex: 0xcbd5c0,
        foreBucket: 'cloth',
        handHex: 0x5c3a21,
        handBucket: 'leather',
        thighHex: 0x5c4033,
        thighBucket: 'cloth',
        shinHex: 0x4a2c18,
        shinBucket: 'leather',
        footHex: 0x3e2723,
        footBucket: 'leather',
        bootCuffHex: 0x78350f,
        bootCuffBucket: 'leather',
      });

      const cRot: [number, number, number] = [Math.PI * 0.34, 0, 0];
      addPivotPart('Weapon_R', [0, 0, 0], cRot, 'leather', gCyl(0.02, 0.022, 0.2, 6, 1), 0x5c3a21, [0, 0, 0], [Math.PI / 2, 0, 0]);
      addPivotPart('Weapon_R', [0, 0, 0], cRot, 'armor', gTorus(0.085, 0.016, 5, 8, Math.PI), 0xf59e0b, [0, 0, 0.06], [0, Math.PI / 2, 0]);
      addPivotPart('Weapon_R', [0, 0, 0], cRot, 'trim', new THREE.OctahedronGeometry(0.036, 0), 0xffffff, [0, 0, -0.11]);
      const cShape = new THREE.Shape();
      cShape.moveTo(0, -0.032);
      cShape.quadraticCurveTo(0.45, -0.05, 0.78, 0.09);
      cShape.quadraticCurveTo(0.42, 0.024, 0, 0.032);
      cShape.closePath();
      const cGeo = new THREE.ExtrudeGeometry(cShape, { depth: 0.015, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 });
      addPivotPart('Weapon_R', [0, 0, 0], cRot, 'armor', cGeo, 0xe2e8f0, [0.008, 0, 0.1], [0, -Math.PI / 2, 0]);
    } else if (cls === 'caster') {
      topo.addSculptedHeadAndFace({ h, skinHex: 0xf8dfd0, irisHex: 0x7c3aed, browHex: 0x2e1065 });
      addHairCrown(0x2e1065, [1.03, 0.98, 1.06]);
      // Long cascading dark-indigo locks weighted across Head -> Chest -> Spine
      topo.addSkinnedLoft({
        bucket: 'hair',
        radialSegs: 6,
        hex: 0x2e1065,
        jitter: 0.024,
        rings: [
          { center: [0, 1.7 * h, -0.09 * h], rx: 0.14 * h, rz: 0.065 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { center: [0, 1.54 * h, -0.11 * h], rx: 0.145 * h, rz: 0.055 * h, weights: [{ bone: 'Head', weight: 0.7 }, { bone: 'Neck', weight: 0.3 }] },
          { center: [0, 1.32 * h, -0.13 * h], rx: 0.155 * h, rz: 0.048 * h, weights: [{ bone: 'Chest', weight: 0.85 }, { bone: 'Head', weight: 0.15 }] },
          { center: [0, 1.1 * h, -0.145 * h], rx: 0.12 * h, rz: 0.035 * h, weights: [{ bone: 'Spine', weight: 0.65 }, { bone: 'Chest', weight: 0.35 }] },
        ],
      });
      for (const s of [1, -1] as const) {
        topo.addFacetedRibbonChain({
          bucket: 'hair',
          boneSpace: 'Head',
          sides: 4,
          hex: 0x3b0764,
          points: [
            { pos: [0.115 * h * s, 0.14 * h, 0.05 * h], rx: 0.036 * h, rz: 0.026 * h, weights: [{ bone: 'Head', weight: 1 }] },
            { pos: [0.122 * h * s, 0.01 * h, 0.065 * h], rx: 0.028 * h, rz: 0.02 * h, weights: [{ bone: 'Head', weight: 0.8 }, { bone: 'Chest', weight: 0.2 }] },
            { pos: [0.11 * h * s, -0.16 * h, 0.068 * h], rx: 0.01 * h, rz: 0.008 * h, weights: [{ bone: 'Chest', weight: 0.7 }, { bone: 'Head', weight: 0.3 }] },
          ],
        });
      }

      topo.addContouredTorsoAndNeck({
        h,
        w,
        lr,
        skinHex: 0xf8dfd0,
        hipsHex: 0xe9d5ff,
        hipsBucket: 'cloth',
        chestHex: 0x6b21a8,
        chestBucket: 'cloth',
        collarHex: 0xfbbf24,
        collarBucket: 'armor',
      });
      addPart('Chest', 'cloth', gCyl(0.18 * w, 0.3 * w, 0.15 * h, 8, 1), 0x7e22ce, [0, 0.165 * h, 0], undefined, [1.08, 1, 0.9]);
      addPart('Chest', 'armor', gBox(0.135 * w, 0.22 * h, 0.2 * w), 0xfbbf24, [0, 0.1 * h, 0.02]);
      addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.044, 0), 0xffffff, [0, 0.16 * h, 0.158 * w]);

      topo.addSkinnedBattleSkirt({ h, w, hex: 0x6b21a8, hemHex: 0xfbbf24, lengthScale: 1.32, sides: 10 });
      for (const s of [1, -1] as const) {
        addPart(s === 1 ? 'Forearm_L' : 'Forearm_R', 'armor', gTorus(0.125 * lr, 0.018 * h, 5, 10), 0xfbbf24, [0, -0.235 * h, 0], [Math.PI / 2, 0, 0]);
      }

      topo.addAnatomicalLimbs({
        h,
        lr,
        upperHex: 0x6b21a8,
        upperBucket: 'cloth',
        foreHex: 0x7e22ce,
        foreBucket: 'cloth',
        handHex: 0xf8dfd0,
        thighHex: 0xe9d5ff,
        thighBucket: 'cloth',
        shinHex: 0xf8dfd0,
        shinBucket: 'skin',
        footHex: 0x78350f,
        footBucket: 'leather',
        soleHex: 0x451a03,
        bellSleeves: true,
      });

      // Carved Mage Staff + Levitating Staff_Crystal
      addPart('Weapon_R', 'leather', gCyl(0.022, 0.017, 1.76 * h, 6, 2), 0x3b2314, [0, 0, 0.02 * h], [Math.PI / 2, 0, 0]);
      addPart('Weapon_R', 'armor', gTorus(0.15 * h, 0.024 * h, 6, 12, Math.PI * 1.48), 0xfbbf24, [0, 0, 0.96 * h], [0, Math.PI / 2, Math.PI * 0.28]);
      addPart('Weapon_R', 'armor', gCone(0.03, 0.13, 5, 1), 0xfbbf24, [0, 0, -0.88 * h], [-Math.PI / 2, 0, 0]);
      addPart('Staff_Crystal', 'trim', gSphere(0.11 * h, 14, 10), 0xffffff, undefined, undefined, [0.88, 1.18, 0.88]);
    } else if (cls === 'assassin') {
      topo.addSculptedHeadAndFace({ h, skinHex: 0xd6b89c, irisHex: 0x94a3b8, browHex: 0x18181b, narrowEyes: true });
      // Pointed angular shinobi hood + cowl + lower stealth mask
      addPart('Head', 'cloth', gCone(0.195 * h, 0.33 * h, 8, 2), 0x18181b, [0, 0.155 * h, -0.02], [-0.14, 0, 0]);
      addPart('Head', 'cloth', gCyl(0.16 * h, 0.182 * h, 0.19 * h, 8, 1, true, Math.PI * 0.35, Math.PI * 1.3), 0x18181b, [0, 0.07 * h, -0.02]);
      addPart('Head', 'cloth', gBox(0.21 * h, 0.12 * h, 0.2 * h), 0x0f172a, [0, 0.03 * h, 0.06 * h]);

      topo.addContouredTorsoAndNeck({
        h,
        w,
        lr,
        skinHex: 0xd6b89c,
        hipsHex: 0x18181b,
        hipsBucket: 'cloth',
        chestHex: 0x18181b,
        chestBucket: 'cloth',
        collarHex: 0x27272a,
        collarBucket: 'cloth',
      });
      addPart('Hips', 'leather', gBox(0.3 * w, 0.062 * h, 0.22 * w), 0x0f172a, [0, 0.05 * h, 0]);
      addPart('Chest', 'cloth', gCyl(0.18 * w, 0.29 * w, 0.16 * h, 8, 1), 0x27272a, [0, 0.155 * h, 0], [0.06, 0, -0.05], [1.06, 1, 0.9]);
      addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.035, 0), 0xffffff, [0.08 * w, 0.165 * h, 0.145 * w]);

      topo.addSkinnedCloak({ h, w, hex: 0x18181b, trimHex: 0x27272a, lengthScale: 0.94 });

      topo.addAnatomicalLimbs({
        h,
        lr,
        upperHex: 0x18181b,
        upperBucket: 'cloth',
        foreHex: 0x0f172a,
        foreBucket: 'leather',
        handHex: 0x0f172a,
        handBucket: 'leather',
        thighHex: 0x18181b,
        thighBucket: 'cloth',
        shinHex: 0x0f172a,
        shinBucket: 'cloth',
        footHex: 0x090d16,
        footBucket: 'leather',
        soleHex: 0x090d16,
      });

      for (const boneName of ['Weapon_R', 'Weapon_L'] as const) {
        const dRot: [number, number, number] = [-Math.PI * 0.12, 0, 0];
        addPivotPart(boneName, [0, 0, 0], dRot, 'leather', gCyl(0.017, 0.017, 0.165, 6, 1), 0x0f172a, undefined, [Math.PI / 2, 0, 0]);
        addPivotPart(boneName, [0, 0, 0], dRot, 'trim', gTorus(0.03, 0.007, 5, 8), 0xffffff, [0, 0, 0.09]);
        const dShape = new THREE.Shape();
        dShape.moveTo(0, -0.025);
        dShape.quadraticCurveTo(-0.26, -0.038, -0.48, 0.056);
        dShape.quadraticCurveTo(-0.22, 0.014, 0, 0.025);
        dShape.closePath();
        const dGeo = new THREE.ExtrudeGeometry(dShape, { depth: 0.013, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1 });
        addPivotPart(boneName, [0, 0, 0], dRot, 'armor', dGeo, 0xcbd5e1, [0.006, 0, -0.07], [0, -Math.PI / 2, 0]);
      }
    } else {
      // BERSERKER
      topo.addSculptedHeadAndFace({ h, skinHex: 0xd4a373, irisHex: 0xd97706, browHex: 0x78350f, sternBrow: true });
      addHairCrown(0xb48a3e, [1.07, 0.96, 1.07]);
      topo.addSkinnedLoft({
        bucket: 'hair',
        radialSegs: 6,
        hex: 0xa37a32,
        jitter: 0.04,
        rings: [
          { center: [0, 1.72 * h, -0.09 * h], rx: 0.16 * h, rz: 0.07 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { center: [0, 1.54 * h, -0.12 * h], rx: 0.175 * h, rz: 0.065 * h, weights: [{ bone: 'Head', weight: 0.7 }, { bone: 'Chest', weight: 0.3 }] },
          { center: [0, 1.32 * h, -0.14 * h], rx: 0.15 * h, rz: 0.045 * h, weights: [{ bone: 'Chest', weight: 0.85 }, { bone: 'Head', weight: 0.15 }] },
        ],
      });
      for (const s of [1, -1] as const) {
        topo.addFacetedRibbonChain({
          bucket: 'hair',
          boneSpace: 'Head',
          sides: 4,
          hex: 0xb48a3e,
          points: [
            { pos: [0.125 * h * s, 0.13 * h, 0.03 * h], rx: 0.042 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
            { pos: [0.145 * h * s, 0.01 * h, 0.045 * h], rx: 0.032 * h, rz: 0.024 * h, weights: [{ bone: 'Head', weight: 0.8 }, { bone: 'Chest', weight: 0.2 }] },
            { pos: [0.13 * h * s, -0.12 * h, 0.04 * h], rx: 0.012 * h, rz: 0.01 * h, weights: [{ bone: 'Chest', weight: 0.6 }, { bone: 'Head', weight: 0.4 }] },
          ],
        });
      }

      topo.addContouredTorsoAndNeck({
        h,
        w,
        lr,
        skinHex: 0xd4a373,
        hipsHex: 0x5c3a21,
        hipsBucket: 'leather',
        chestHex: 0xd4a373,
        chestBucket: 'skin',
      });
      addPart('Chest', 'skin', gBox(0.3 * w, 0.14 * h, 0.21 * w), 0xd9aa7b, [0, 0.12 * h, 0.025]);
      addPart('Chest', 'leather', gBox(0.37 * w, 0.052 * h, 0.24 * w), 0x5c3a21, [0, 0.08 * h, 0.018], [0, 0, 0.52]);
      addPart('Chest', 'leather', gBox(0.37 * w, 0.052 * h, 0.24 * w), 0x5c3a21, [0, 0.08 * h, 0.018], [0, 0, -0.52]);
      addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.045, 0), 0xffffff, [0, 0.08 * h, 0.155 * w]);

      for (const s of [1, -1] as const) {
        const uBone = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
        const fBone = s === 1 ? 'Forearm_L' : 'Forearm_R';
        addPart(uBone, 'armor', gSphere(0.125 * w, 7, 5), 0x57534e, [0.038 * w * s, 0.02 * h, 0], undefined, [1.14, 0.85, 1.08]);
        addPart(uBone, 'armor', gCone(0.036 * w, 0.15 * h, 5, 1), 0xa8a29e, [0.12 * w * s, 0.095 * h, 0], [0, 0, -0.75 * s]);
        addPart(uBone, 'armor', gCone(0.036 * w, 0.15 * h, 5, 1), 0xa8a29e, [0.055 * w * s, 0.135 * h, 0.048], [0.35, 0, -0.35 * s]);
        addPart(uBone, 'armor', gCone(0.036 * w, 0.15 * h, 5, 1), 0xa8a29e, [0.055 * w * s, 0.135 * h, -0.048], [-0.35, 0, -0.35 * s]);
        addPart(fBone, 'armor', gCone(0.026 * w, 0.105 * h, 5, 1), 0xa8a29e, [0.068 * lr * s, -0.1 * h, 0], [0, 0, -1.2 * s]);
        addPart(fBone, 'armor', gCone(0.026 * w, 0.105 * h, 5, 1), 0xa8a29e, [0.068 * lr * s, -0.175 * h, 0], [0, 0, -1.2 * s]);
      }

      topo.addSkinnedBattleSkirt({ h, w, hex: 0x6b4423, hemHex: 0x44403c, lengthScale: 0.68, sides: 8 });
      addPart('Hips', 'leather', gBox(0.15 * w, 0.36 * h, 0.055), 0x5c3a21, [0, -0.19 * h, 0.145 * w], [-0.1, 0, 0]);

      topo.addAnatomicalLimbs({
        h,
        lr,
        upperHex: 0xd4a373,
        upperBucket: 'skin',
        foreHex: 0x57534e,
        foreBucket: 'armor',
        handHex: 0xd4a373,
        thighHex: 0x44403c,
        thighBucket: 'cloth',
        shinHex: 0x57534e,
        shinBucket: 'armor',
        footHex: 0x4a2c18,
        footBucket: 'leather',
        soleHex: 0x292524,
      });

      const aRot: [number, number, number] = [Math.PI * 0.28, 0.22, 0];
      addPivotPart('Weapon_R', [0, 0, 0], aRot, 'leather', gCyl(0.034, 0.03, 1.36, 7, 2), 0x4a2c18, [0, 0, 0.26], [Math.PI / 2, 0, 0]);
      const axeShape = new THREE.Shape();
      axeShape.moveTo(0, -0.14);
      axeShape.lineTo(0.45, -0.35);
      axeShape.lineTo(0.6, 0);
      axeShape.lineTo(0.43, 0.37);
      axeShape.lineTo(0, 0.14);
      axeShape.closePath();
      const axeGeo = new THREE.ExtrudeGeometry(axeShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.011, bevelSize: 0.011, bevelSegments: 1 });
      addPivotPart('Weapon_R', [0, 0, 0], aRot, 'armor', axeGeo, 0x64748b, [0.02, 0, 0.68], [0, -Math.PI / 2, 0]);
      addPivotPart('Weapon_R', [0, 0, 0], aRot, 'armor', gCone(0.062, 0.24, 5, 1), 0x475569, [0, 0.15, 0.68]);
      addPivotPart('Weapon_R', [0, 0, 0], aRot, 'trim', new THREE.OctahedronGeometry(0.064, 0), 0xffffff, [0, 0, 0.68]);
    }

    const { parts, totalTriangles } = topo.finalizeToRig(palette, registry, elementalTrimMat);
    rig.root.scale.setScalar(WORLD_RIG_SCALE);

    const animator = new CharacterRigAnimator(rig);
    group.add(rig.root);
    return { rig, animator, parts, triangleCount: totalTriangles };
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

  const classTriangleCounts: Record<ServantClass, number> = {
    saber: classBundles.saber.triangleCount,
    archer: classBundles.archer.triangleCount,
    lancer: classBundles.lancer.triangleCount,
    rider: classBundles.rider.triangleCount,
    caster: classBundles.caster.triangleCount,
    assassin: classBundles.assassin.triangleCount,
    berserker: classBundles.berserker.triangleCount,
  };

  const elementalAuraGroup = new THREE.Group();
  elementalAuraGroup.position.y = 1.38;
  elementalAuraGroup.visible = false;
  const elementOrbMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const orb = new THREE.Mesh(registry.trackGeo(new THREE.SphereGeometry(0.11, 14, 10)), elementalTrimMat);
    const angle = (i * Math.PI * 2) / 3;
    orb.position.set(Math.cos(angle) * 0.96, 0, Math.sin(angle) * 0.96);
    elementalAuraGroup.add(orb);
    elementOrbMeshes.push(orb);
  }

  let activeClass: ServantClass = 'saber';
  let glowEnabled = false;

  const result: PlayerRig = {
    group,
    charLight,
    slashMesh: null as unknown as THREE.Mesh,
    slashMat: null as unknown as THREE.ShaderMaterial,
    slashCoreMat: null as unknown as THREE.MeshBasicMaterial,
    battleAuraMesh: null as unknown as THREE.Mesh,
    battleAuraMat: null as unknown as THREE.ShaderMaterial,
    elementalAuraGroup,
    bodyParts,
    triangleCount: classBundles.saber.triangleCount,
    classTriangleCounts,
    setGlowEnabled: (enabled: boolean) => {
      if (glowEnabled === enabled) return;
      glowEnabled = enabled;
      charLight.visible = enabled;
      charLight.intensity = enabled ? (activeClass === 'berserker' ? 36 : 28) : 0;
      elementalTrimMat.emissiveIntensity = enabled ? 3.8 : 0;
      elementalAuraGroup.visible = enabled;
    },
    setWeaponClass: (cls: ServantClass, elementHex: number, element?: ElementType) => {
      activeClass = cls;
      elementalTrimMat.color.setHex(elementHex);
      elementalTrimMat.emissive.setHex(elementHex);
      palette.characterUniforms.uRimColor.value.setHex(elementHex);
      charLight.color.setHex(elementHex);
      charLight.visible = glowEnabled;
      charLight.intensity = glowEnabled ? (cls === 'berserker' ? 36 : 28) : 0;
      charLight.distance = 14;
      result.triangleCount = classTriangleCounts[cls];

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
    },
    playAttackClip: (clipName: string, durationSec?: number) => {
      classBundles[activeClass].animator.playOneShot(clipName, durationSec);
    },
    playSkillClip: (slot: 'skill1' | 'skill2') => {
      const clipName = CHARACTER_MOVESETS[activeClass].skills[slot].animClip;
      classBundles[activeClass].animator.playOneShot(clipName, slot === 'skill2' ? 0.46 : 0.34);
    },
    playHitReact: () => {
      classBundles[activeClass].animator.playOneShot('HitReact', 0.22);
    },
    playEmote: (emote: string) => {
      classBundles[activeClass].animator.playEmote(emote);
    },
    updateAnimation: (dt: number, planarSpeed: number, isDashing: boolean, yawDeltaRad = 0) => {
      classBundles[activeClass].animator.update(dt, planarSpeed, isDashing, yawDeltaRad);
      if (glowEnabled) {
        const targetIntensity = isDashing ? 38 : (activeClass === 'berserker' ? 36 : 28);
        charLight.intensity = THREE.MathUtils.damp(charLight.intensity, targetIntensity, 8.0, dt);
      } else if (charLight.intensity !== 0) {
        charLight.intensity = 0;
      }
    },
  };

  result.setWeaponClass('saber', 0xff5a36, 'pyro');

  const slashGeo = registry.trackGeo(
    applyPolarArcUVs(
      new THREE.RingGeometry(1.45, 5.25, 24, 1, -Math.PI * 0.48, Math.PI * 0.96),
      1.45,
      5.25,
      -Math.PI * 0.48,
      Math.PI * 0.96
    ).rotateX(-Math.PI / 2)
  );
  const slashMat = registry.trackMat(createSlashTrailShaderMaterial(0xff5a36));
  const slashMesh = new THREE.Mesh(slashGeo, slashMat);
  slashMesh.position.y = 1.18;
  slashMesh.renderOrder = 6;
  slashMesh.visible = false;

  const slashCoreGeo = registry.trackGeo(
    new THREE.RingGeometry(4.45, 5.12, 24, 1, -Math.PI * 0.42, Math.PI * 0.84).rotateX(-Math.PI / 2)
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

  const battleAuraGeo = registry.trackGeo(new THREE.PlaneGeometry(3.5, 3.5).rotateX(-Math.PI / 2));
  const battleAuraMat = registry.trackMat(createArcaneRuneCircleShaderMaterial(0xfbbf24));
  battleAuraMat.uniforms.uProgress.value = 0.28;
  const battleAuraMesh = new THREE.Mesh(battleAuraGeo, battleAuraMat);
  battleAuraMesh.position.y = 0.08;
  battleAuraMesh.renderOrder = 5;
  battleAuraMesh.visible = false;

  // Tag character bodies with CHARACTERS layer and combat FX with ATTACK_FX layer
  for (const cls of Object.keys(classBundles) as ServantClass[]) {
    setHierarchyLayer(classBundles[cls].rig.root, RENDER_LAYERS.CHARACTERS);
  }
  setHierarchyLayer(charLight, RENDER_LAYERS.CHARACTERS);
  setHierarchyLayer(slashMesh, RENDER_LAYERS.ATTACK_FX);
  setHierarchyLayer(battleAuraMesh, RENDER_LAYERS.ATTACK_FX);
  setHierarchyLayer(elementalAuraGroup, RENDER_LAYERS.ATTACK_FX);

  group.add(slashMesh, battleAuraMesh, elementalAuraGroup);

  return {
    ...result,
    slashMesh,
    slashMat,
    slashCoreMat,
    battleAuraMesh,
    battleAuraMat,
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

  // 1. SHAMBLER: Smooth painterly hunched coat + sculpted limbs + expressive head
  const shambler: ZombieMeshParts = {
    torso: mergeColorizedParts(
      [
        { geo: gLimbLathe(0.39, 0.34, 0.28, 0.96, 14), hex: 0x7e8c76, pos: [0, 0, 0], scale: [1.05, 1, 0.78] },
        { geo: new THREE.BoxGeometry(0.34, 0.42, 0.14), hex: 0x8f3232, pos: [0, 0.08, 0.22] },
        { geo: new THREE.BoxGeometry(0.22, 0.88, 0.44), hex: 0x566048, pos: [-0.25, -0.02, -0.04], rot: [0, 0, 0.08] },
        { geo: new THREE.BoxGeometry(0.22, 0.88, 0.44), hex: 0x4d5640, pos: [0.25, -0.02, -0.04], rot: [0, 0, -0.08] },
        { geo: new THREE.BoxGeometry(0.48, 0.84, 0.18), hex: 0x48503c, pos: [0, 0, -0.19] },
      ],
      registry
    ),
    head: mergeColorizedParts(
      [
        { geo: gLimbLathe(0.24, 0.33, 0.21, 0.56, 14), hex: 0x94a38b, scale: [0.95, 1, 1.05] },
        { geo: new THREE.SphereGeometry(0.06, 10, 8), hex: 0x1e293b, pos: [-0.11, 0.06, 0.26] },
        { geo: new THREE.SphereGeometry(0.06, 10, 8), hex: 0x1e293b, pos: [0.11, 0.06, 0.26] },
        { geo: new THREE.BoxGeometry(0.34, 0.06, 0.14), hex: 0x82917a, pos: [0, 0.14, 0.22] },
        { geo: new THREE.BoxGeometry(0.21, 0.15, 0.18), hex: 0x7c3636, pos: [0, -0.22, 0.15], rot: [0.28, 0, 0] },
      ],
      registry
    ),
    arm: mergeColorizedParts(
      [
        { geo: gLimbLathe(0.13, 0.115, 0.1, 0.42, 12), hex: 0x566048, pos: [0, -0.2, 0] },
        { geo: gLimbLathe(0.105, 0.095, 0.078, 0.44, 12), hex: 0x9aa68f, pos: [0, -0.58, 0] },
        { geo: new THREE.ConeGeometry(0.045, 0.19, 10), hex: 0x6b7263, pos: [-0.04, -0.84, 0.02], rot: [Math.PI, 0, 0.15] },
        { geo: new THREE.ConeGeometry(0.045, 0.19, 10), hex: 0x6b7263, pos: [0.04, -0.84, 0.02], rot: [Math.PI, 0, -0.15] },
      ],
      registry
    ),
    leg: mergeColorizedParts(
      [
        { geo: gLimbLathe(0.15, 0.13, 0.105, 0.72, 12), hex: 0x455568 },
        { geo: new THREE.BoxGeometry(0.17, 0.14, 0.17), hex: 0x8f3232, pos: [0, -0.1, 0.07] },
      ],
      registry
    ),
    boot: mergeColorizedParts(
      [{ geo: new THREE.CapsuleGeometry(0.12, 0.18, 6, 10).rotateX(Math.PI / 2), hex: 0x7e8a75 }],
      registry
    ),
    accent: mergeColorizedParts(
      [{ geo: new THREE.TorusGeometry(0.29, 0.075, 10, 20), hex: 0x48503c, rot: [Math.PI / 2, 0, 0] }],
      registry
    ),
  };

  // 2. FERAL STALKER: Smooth agile dark runner with mane crest & curved claws
  const stalker: ZombieMeshParts = {
    torso: mergeColorizedParts(
      [
        { geo: gLimbLathe(0.35, 0.31, 0.24, 0.94, 14), hex: 0x5c5148, scale: [1, 1, 0.72] },
        { geo: new THREE.BoxGeometry(0.46, 0.34, 0.34), hex: 0x755c42, pos: [0, -0.42, 0] },
        { geo: new THREE.ConeGeometry(0.16, 0.38, 10), hex: 0x634d37, pos: [-0.14, -0.56, 0.14], rot: [Math.PI, 0, 0.18] },
        { geo: new THREE.ConeGeometry(0.16, 0.38, 10), hex: 0x634d37, pos: [0.14, -0.56, -0.14], rot: [Math.PI, 0, -0.18] },
      ],
      registry
    ),
    head: mergeColorizedParts(
      [
        { geo: gLimbLathe(0.22, 0.30, 0.19, 0.54, 14), hex: 0x695d53, scale: [0.95, 1, 1.06] },
        { geo: new THREE.SphereGeometry(0.055, 10, 8), hex: 0xfbbf24, pos: [-0.1, 0.05, 0.26] },
        { geo: new THREE.SphereGeometry(0.055, 10, 8), hex: 0xfbbf24, pos: [0.1, 0.05, 0.26] },
        { geo: new THREE.ConeGeometry(0.14, 0.45, 10), hex: 0x362f2a, pos: [0, 0.22, -0.12], rot: [-0.75, 0, 0] },
        { geo: new THREE.ConeGeometry(0.11, 0.38, 10), hex: 0x2b2623, pos: [-0.12, 0.18, -0.16], rot: [-0.85, 0, 0.25] },
        { geo: new THREE.ConeGeometry(0.11, 0.38, 10), hex: 0x2b2623, pos: [0.12, 0.18, -0.16], rot: [-0.85, 0, -0.25] },
      ],
      registry
    ),
    arm: mergeColorizedParts(
      [
        { geo: gLimbLathe(0.105, 0.09, 0.075, 0.84, 12), hex: 0x5c5148, pos: [0, -0.38, 0] },
        { geo: new THREE.ConeGeometry(0.048, 0.34, 10), hex: 0x292524, pos: [-0.06, -0.92, 0.04], rot: [Math.PI + 0.15, 0, 0.18] },
        { geo: new THREE.ConeGeometry(0.048, 0.38, 10), hex: 0x292524, pos: [0, -0.95, 0.05], rot: [Math.PI + 0.15, 0, 0] },
        { geo: new THREE.ConeGeometry(0.048, 0.34, 10), hex: 0x292524, pos: [0.06, -0.92, 0.04], rot: [Math.PI + 0.15, 0, -0.18] },
      ],
      registry
    ),
    leg: mergeColorizedParts(
      [{ geo: gLimbLathe(0.13, 0.11, 0.088, 0.8, 12), hex: 0x524841 }],
      registry
    ),
    boot: mergeColorizedParts(
      [
        { geo: new THREE.CapsuleGeometry(0.1, 0.18, 6, 10).rotateX(Math.PI / 2), hex: 0x453c36 },
        { geo: new THREE.ConeGeometry(0.04, 0.18, 8), hex: 0x292524, pos: [0, -0.02, 0.22], rot: [Math.PI / 2, 0, 0] },
      ],
      registry
    ),
    accent: mergeColorizedParts(
      [
        { geo: new THREE.ConeGeometry(0.08, 0.26, 10), hex: 0x38322f, pos: [0, 0.18, -0.25], rot: [-0.6, 0, 0] },
        { geo: new THREE.ConeGeometry(0.07, 0.24, 10), hex: 0x38322f, pos: [0, -0.05, -0.25], rot: [-0.6, 0, 0] },
      ],
      registry
    ),
  };

  // 3. PUSTULE BLOAT: Plump smooth stylized bog-monster + rounded glowing lime spores
  const bloat: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    torso: mergeColorizedParts(
      [
        { geo: new THREE.SphereGeometry(0.76, 18, 14), hex: 0x624e66, pos: [0, 0.02, 0.06], scale: [1.08, 1.04, 1.12] },
        { geo: new THREE.SphereGeometry(0.56, 16, 12), hex: 0x577850, pos: [0, -0.22, 0.34], scale: [1.05, 0.92, 0.95] },
        { geo: new THREE.CylinderGeometry(0.6, 0.68, 0.36, 16), hex: 0x524134, pos: [0, -0.58, 0] },
      ],
      registry
    ),
    head: mergeColorizedParts(
      [
        { geo: new THREE.SphereGeometry(0.36, 16, 12), hex: 0x67875b },
        { geo: new THREE.SphereGeometry(0.08, 10, 8), hex: 0xa3e635, pos: [-0.12, 0.08, 0.28] },
        { geo: new THREE.SphereGeometry(0.08, 10, 8), hex: 0xa3e635, pos: [0.12, 0.08, 0.28] },
        { geo: new THREE.BoxGeometry(0.24, 0.14, 0.16), hex: 0x4a263a, pos: [0, -0.14, 0.26] },
      ],
      registry
    ),
    arm: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.2, 0.14, 0.96, 14), hex: 0x68526e, pos: [0, -0.44, 0] },
        { geo: new THREE.SphereGeometry(0.18, 12, 10), hex: 0x7ca12e, pos: [0, -0.88, 0] },
      ],
      registry
    ),
    leg: mergeColorizedParts(
      [{ geo: new THREE.CylinderGeometry(0.22, 0.17, 0.72, 14), hex: 0x544656 }],
      registry
    ),
    boot: mergeColorizedParts(
      [{ geo: new THREE.CapsuleGeometry(0.16, 0.2, 6, 10).rotateX(Math.PI / 2), hex: 0x453d45 }],
      registry
    ),
    accent: mergeColorizedParts(
      [
        { geo: new THREE.SphereGeometry(0.16, 12, 10), hex: 0x84cc16, pos: [-0.28, -0.1, 0.64] },
        { geo: new THREE.SphereGeometry(0.2, 12, 10), hex: 0xa3e635, pos: [0.2, -0.22, 0.68] },
        { geo: new THREE.SphereGeometry(0.14, 12, 10), hex: 0x84cc16, pos: [0.02, 0.18, 0.62] },
        { geo: new THREE.SphereGeometry(0.19, 12, 10), hex: 0x84cc16, pos: [-0.62, 0.36, 0.12] },
        { geo: new THREE.SphereGeometry(0.17, 12, 10), hex: 0xa3e635, pos: [0.62, 0.32, 0.08] },
        { geo: new THREE.SphereGeometry(0.22, 12, 10), hex: 0x84cc16, pos: [-0.22, 0.28, -0.6] },
        { geo: new THREE.SphereGeometry(0.18, 12, 10), hex: 0x84cc16, pos: [0.25, 0.1, -0.62] },
      ],
      registry
    ),
    ring: bloatRing,
  };

  // 4. IRONCLAD HUSK: Smooth sculpted bone-plate brute with rounded pauldrons & horns
  const huskTorsoParts = [
    { geo: new THREE.CylinderGeometry(0.74, 0.52, 1.32, 16), hex: 0x5c4e44, pos: [0, 0, 0] as [number, number, number] },
    { geo: new THREE.BoxGeometry(1.18, 0.72, 0.86), hex: 0xd1c29e, pos: [0, 0.22, 0.04] as [number, number, number] },
    { geo: new THREE.BoxGeometry(0.82, 0.44, 0.78), hex: 0xc2b08c, pos: [0, -0.28, 0.02] as [number, number, number] },
    { geo: new THREE.SphereGeometry(0.46, 14, 12), hex: 0xdccda7, pos: [-0.76, 0.48, 0] as [number, number, number], scale: [1.1, 0.95, 1.05] as [number, number, number] },
    { geo: new THREE.SphereGeometry(0.46, 14, 12), hex: 0xdccda7, pos: [0.76, 0.48, 0] as [number, number, number], scale: [1.1, 0.95, 1.05] as [number, number, number] },
    { geo: new THREE.ConeGeometry(0.18, 0.56, 12), hex: 0xe8dcc0, pos: [-0.84, 0.86, -0.04] as [number, number, number], rot: [0, 0, 0.38] as [number, number, number] },
    { geo: new THREE.ConeGeometry(0.18, 0.56, 12), hex: 0xe8dcc0, pos: [0.84, 0.86, -0.04] as [number, number, number], rot: [0, 0, -0.38] as [number, number, number] },
    { geo: new THREE.CylinderGeometry(0.56, 0.66, 0.42, 16), hex: 0x4d3b2e, pos: [0, -0.68, 0] as [number, number, number] },
  ];

  const huskHeadParts = [
    { geo: new THREE.SphereGeometry(0.44, 16, 12), hex: 0xd4c39e },
    { geo: new THREE.BoxGeometry(0.38, 0.2, 0.3), hex: 0xe5d9ba, pos: [0, -0.22, 0.14] as [number, number, number] },
    { geo: new THREE.SphereGeometry(0.068, 10, 8), hex: 0xf97316, pos: [-0.14, 0.06, 0.38] as [number, number, number] },
    { geo: new THREE.SphereGeometry(0.068, 10, 8), hex: 0xf97316, pos: [0.14, 0.06, 0.38] as [number, number, number] },
    { geo: new THREE.ConeGeometry(0.12, 0.38, 10), hex: 0xebdfc2, pos: [-0.24, 0.38, 0] as [number, number, number], rot: [0, 0, 0.35] as [number, number, number] },
    { geo: new THREE.ConeGeometry(0.12, 0.38, 10), hex: 0xebdfc2, pos: [0.24, 0.38, 0] as [number, number, number], rot: [0, 0, -0.35] as [number, number, number] },
  ];

  const huskArmGeo = mergeColorizedParts(
    [
      { geo: gLimbLathe(0.22, 0.20, 0.18, 0.54, 14), hex: 0x6b5c50, pos: [0, -0.22, 0] },
      { geo: gLimbLathe(0.24, 0.23, 0.21, 0.52, 14), hex: 0x5c6b7d, pos: [0, -0.7, 0] },
      { geo: new THREE.SphereGeometry(0.26, 12, 10), hex: 0xc9b995, pos: [0, -1.04, 0] },
    ],
    registry
  );

  const huskLegGeo = mergeColorizedParts(
    [
      { geo: gLimbLathe(0.24, 0.22, 0.2, 0.48, 14), hex: 0x5c4e44, pos: [0, 0.16, 0] },
      { geo: new THREE.BoxGeometry(0.36, 0.48, 0.38), hex: 0xd1c29e, pos: [0, -0.18, 0.04] },
    ],
    registry
  );

  const huskBootGeo = mergeColorizedParts(
    [{ geo: new THREE.CapsuleGeometry(0.18, 0.24, 6, 10).rotateX(Math.PI / 2), hex: 0x455568 }],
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
        { geo: new THREE.ConeGeometry(0.16, 0.45, 10), hex: 0xebdfc2, pos: [-0.36, 0.1, -0.35], rot: [-0.5, 0, 0.2] },
        { geo: new THREE.ConeGeometry(0.16, 0.45, 10), hex: 0xebdfc2, pos: [0.36, 0.1, -0.35], rot: [-0.5, 0, -0.2] },
      ],
      registry
    ),
    ring: huskRing,
  };

  // BOSS: Elite Alpha Ironclad Husk (smooth golden-horned armored guardian)
  const boss: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    torso: mergeColorizedParts(
      [
        ...huskTorsoParts,
        { geo: new THREE.BoxGeometry(0.62, 0.52, 0.94), hex: 0xb03a36, pos: [0, 0.26, 0.08] },
        { geo: new THREE.ConeGeometry(0.2, 0.72, 12), hex: 0xf6c453, pos: [-0.95, 0.95, 0], rot: [0, 0, 0.52] },
        { geo: new THREE.ConeGeometry(0.2, 0.72, 12), hex: 0xf6c453, pos: [0.95, 0.95, 0], rot: [0, 0, -0.52] },
      ],
      registry
    ),
    head: mergeColorizedParts(
      [
        ...huskHeadParts,
        { geo: new THREE.ConeGeometry(0.16, 0.65, 12), hex: 0xf6c453, pos: [-0.34, 0.52, 0], rot: [0, 0, 0.48] },
        { geo: new THREE.ConeGeometry(0.16, 0.65, 12), hex: 0xf6c453, pos: [0.34, 0.52, 0], rot: [0, 0, -0.48] },
      ],
      registry
    ),
    arm: huskArmGeo,
    leg: huskLegGeo,
    boot: huskBootGeo,
    accent: registry.trackGeo(new THREE.TorusGeometry(0.54, 0.09, 12, 24)),
    ring: bossRing,
  };

  // 5. WRAITH SHRIEKER: Smooth hooded floating spirit with flowing teal robes & wail halo
  const shrieker: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    torso: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.32, 0.58, 1.15, 16), hex: 0x456068, pos: [0, -0.05, 0] },
        { geo: new THREE.BoxGeometry(0.84, 0.42, 0.44), hex: 0x354b52, pos: [0, 0.36, -0.04] },
        { geo: new THREE.ConeGeometry(0.28, 0.75, 12), hex: 0x2e4147, pos: [0, -0.42, -0.26], rot: [Math.PI - 0.3, 0, 0] },
      ],
      registry
    ),
    head: mergeColorizedParts(
      [
        { geo: new THREE.ConeGeometry(0.42, 0.78, 16), hex: 0x32454c, pos: [0, 0.16, -0.06], rot: [-0.28, 0, 0] },
        { geo: new THREE.SphereGeometry(0.24, 14, 12), hex: 0xdce4ed, pos: [0, 0.02, 0.12] },
        { geo: new THREE.SphereGeometry(0.05, 10, 8), hex: 0xb06af7, pos: [-0.08, 0.05, 0.31] },
        { geo: new THREE.SphereGeometry(0.05, 10, 8), hex: 0xb06af7, pos: [0.08, 0.05, 0.31] },
      ],
      registry
    ),
    arm: mergeColorizedParts(
      [
        { geo: new THREE.CylinderGeometry(0.14, 0.24, 0.48, 12), hex: 0x456068, pos: [0, -0.2, 0] },
        { geo: new THREE.CylinderGeometry(0.06, 0.05, 0.44, 10), hex: 0xa8b6c7, pos: [0, -0.58, 0] },
        { geo: new THREE.ConeGeometry(0.04, 0.24, 8), hex: 0xdce4ed, pos: [-0.04, -0.84, 0.02], rot: [Math.PI, 0, 0.14] },
        { geo: new THREE.ConeGeometry(0.04, 0.24, 8), hex: 0xdce4ed, pos: [0.04, -0.84, 0.02], rot: [Math.PI, 0, -0.14] },
      ],
      registry
    ),
    leg: mergeColorizedParts(
      [
        { geo: new THREE.ConeGeometry(0.22, 0.85, 12), hex: 0x364a52, pos: [0, 0, 0], rot: [Math.PI, 0, 0] },
        { geo: new THREE.ConeGeometry(0.14, 0.55, 10), hex: 0x2a3b42, pos: [0.08, -0.2, -0.1], rot: [Math.PI - 0.15, 0, 0] },
      ],
      registry
    ),
    boot: mergeColorizedParts(
      [{ geo: new THREE.SphereGeometry(0.09, 10, 8), hex: 0x9b5de5, pos: [0, 0.35, 0] }],
      registry
    ),
    accent: registry.trackGeo(new THREE.TorusGeometry(0.46, 0.065, 12, 24)),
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
  bossPhase?: BossPhase;
  bossFsm?: BossFsmRuntime;
  telegraphDecalKind?: BossTelegraphDecalKind;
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
  eliteLight?: THREE.PointLight;
  telegraphRing: THREE.Mesh | null;
  staggerHalo: THREE.Mesh;
  overheadBars?: THREE.Group;
  overheadHpFill?: THREE.Mesh;
  overheadHpFillMat?: THREE.MeshBasicMaterial;
  overheadPoiseFill?: THREE.Mesh;
  overheadPoiseFillMat?: THREE.MeshBasicMaterial;
  overheadBarWidth?: number;
  flashMeshes: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
  hp: number;
  maxHp: number;
  stagger: number;
  maxStagger: number;
  staggerTimer: number;
  poiseLastHitSec?: number;
  parryableWindow?: boolean;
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
  telegraphDecalGeo: THREE.BufferGeometry;
  bossSlamDecalMat: THREE.MeshBasicMaterial;
  bossChargeDecalMat: THREE.MeshBasicMaterial;
  bossCataclysmDecalMat: THREE.MeshBasicMaterial;
  staggerHaloGeo: THREE.BufferGeometry;
  staggerHaloMat: THREE.MeshBasicMaterial;
  acidEmissiveMat: THREE.MeshBasicMaterial;
  wailEmissiveMat: THREE.MeshBasicMaterial;
  goldCrownMat: THREE.MeshBasicMaterial;
  eliteCrownGeo: THREE.BufferGeometry;
  barTrackGeo: THREE.BufferGeometry;
  barFillGeo: THREE.BufferGeometry;
  barTrackMat: THREE.MeshBasicMaterial;
  medkitCrateGeo: THREE.BufferGeometry;
  overdriveCrateGeo: THREE.BufferGeometry;
  crossGeo: THREE.BufferGeometry;
  pickupRingGeo: THREE.BufferGeometry;
  medkitRingMat: THREE.MeshBasicMaterial;
  overdriveRingMat: THREE.MeshBasicMaterial;
  orbGeoSm: THREE.BufferGeometry;
  orbGeoLg: THREE.BufferGeometry;
  orbRingGeo: THREE.BufferGeometry;
  orbCrystalMats: Record<'low' | 'mid' | 'high', THREE.MeshStandardMaterial>;
  orbRingMats: Record<'high' | 'std', THREE.MeshBasicMaterial>;
  projArrowGeo: THREE.BufferGeometry;
  projOrbGeo: THREE.BufferGeometry;
  projWaveGeo: THREE.BufferGeometry;
  projAcidGeo: THREE.BufferGeometry;
  projBoneShardGeo: THREE.BufferGeometry;
  projCoreMat: THREE.MeshBasicMaterial;
  bilePoolGeo: THREE.BufferGeometry;
  bilePoolMat: THREE.MeshBasicMaterial;
  projMats: Map<number, THREE.MeshStandardMaterial>;
}

const entityCacheMap = new WeakMap<ResourceRegistry, EntitySharedCache>();

function getEntityCache(registry: ResourceRegistry): EntitySharedCache {
  const cached = entityCacheMap.get(registry);
  if (cached) return cached;
  const texLoader = typeof document !== 'undefined' ? new THREE.TextureLoader() : null;
  const createBossDecalMat = (url: string, fallbackHex: number): THREE.MeshBasicMaterial => {
    let map: THREE.Texture | null = null;
    if (texLoader && url) {
      map = texLoader.load(url);
      map.colorSpace = THREE.SRGBColorSpace;
      map.minFilter = THREE.LinearMipmapLinearFilter;
      map.magFilter = THREE.LinearFilter;
      map.generateMipmaps = true;
      registry.trackTex(map);
    }
    return registry.trackMat(
      new THREE.MeshBasicMaterial({
        map,
        color: map ? 0xffffff : fallbackHex,
        transparent: true,
        opacity: 0.92,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      })
    );
  };
  const c: EntitySharedCache = {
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
    telegraphDecalGeo: registry.trackGeo(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)),
    bossSlamDecalMat: createBossDecalMat(slamDecalUrl, 0xff0055),
    bossChargeDecalMat: createBossDecalMat(chargeDecalUrl, 0xf97316),
    bossCataclysmDecalMat: createBossDecalMat(cataclysmDecalUrl, 0xd946ef),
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
    barTrackGeo: registry.trackGeo(new THREE.PlaneGeometry(1, 1)),
    barFillGeo: registry.trackGeo(new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0)),
    barTrackMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x0c0a09,
        transparent: true,
        opacity: 0.84,
        depthTest: false,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      })
    ),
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
    orbGeoSm: registry.trackGeo(new THREE.SphereGeometry(0.24, 14, 10)),
    orbGeoLg: registry.trackGeo(new THREE.SphereGeometry(0.32, 14, 10)),
    orbRingGeo: registry.trackGeo(new THREE.RingGeometry(0.3, 0.48, 24).rotateX(-Math.PI / 2)),
    orbCrystalMats: {
      high: registry.trackMat(new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 1.6, roughness: 0.2, toneMapped: false })),
      mid: registry.trackMat(new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x38bdf8, emissiveIntensity: 1.6, roughness: 0.2, toneMapped: false })),
      low: registry.trackMat(new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xc084fc, emissiveIntensity: 1.6, roughness: 0.2, toneMapped: false })),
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
    projArrowGeo: registry.trackGeo(new THREE.ConeGeometry(0.15, 0.96, 10).rotateX(Math.PI / 2)),
    projOrbGeo: registry.trackGeo(new THREE.SphereGeometry(0.36, 14, 10)),
    projWaveGeo: registry.trackGeo(
      new THREE.RingGeometry(0.76, 1.48, 24, 1, -Math.PI * 0.46, Math.PI * 0.92).rotateX(-Math.PI / 2)
    ),
    projAcidGeo: registry.trackGeo(new THREE.SphereGeometry(0.3, 12, 10)),
    projBoneShardGeo: registry.trackGeo(new THREE.ConeGeometry(0.15, 0.9, 10).rotateX(Math.PI / 2)),
    projCoreMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    ),
    bilePoolGeo: registry.trackGeo(new THREE.CircleGeometry(2.6, 28).rotateX(-Math.PI / 2)),
    bilePoolMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0x84cc16,
        transparent: true,
        opacity: 0.46,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    projMats: new Map<number, THREE.MeshStandardMaterial>(),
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
    const lMesh = new THREE.Mesh(tpl.leg, palette.zombieCloth);
    lMesh.position.y = -legTopY * 0.5;
    lMesh.castShadow = !isShrieker;
    const bMesh = new THREE.Mesh(tpl.boot, isShrieker ? cache.wailEmissiveMat : palette.zombieFlesh);
    bMesh.position.set(0, -legTopY + 0.08, isShrieker ? 0 : 0.06);
    bMesh.castShadow = !isShrieker;
    lg.add(lMesh, bMesh);
    return { lg, lMesh };
  };

  const { lg: leftLeg, lMesh: lLegMesh } = makeZLeg(-legSpread);
  const { lg: rightLeg, lMesh: rLegMesh } = makeZLeg(legSpread);

  const torso = new THREE.Mesh(tpl.torso, isHusk ? palette.zombieBone : palette.zombieCloth);
  torso.position.set(0, torsoY, 0);
  if (isStalker) torso.rotation.x = 0.28;
  else if (kind === 'shambler') torso.rotation.x = 0.16;
  torso.castShadow = true;

  const leftArm = new THREE.Mesh(tpl.arm, isHusk ? palette.zombieBone : palette.zombieFlesh);
  leftArm.rotation.x = isStalker ? -1.1 : isShrieker ? -0.95 : -1.35;
  leftArm.position.set(-armSpread, armY, 0.1);
  leftArm.castShadow = true;

  const rightArm = new THREE.Mesh(tpl.arm, isHusk ? palette.zombieBone : palette.zombieFlesh);
  rightArm.rotation.x = isStalker ? -1.1 : isShrieker ? -0.95 : -1.35;
  rightArm.position.set(armSpread, armY, 0.1);
  rightArm.castShadow = true;

  const head = new THREE.Mesh(tpl.head, isHusk ? palette.zombieBone : isShrieker ? palette.zombieCloth : palette.zombieFlesh);
  head.position.set(0, headY, isStalker ? 0.22 : isBloat ? 0.16 : 0.08);
  head.castShadow = true;

  const accentMat = isBloat
    ? cache.acidEmissiveMat
    : isShrieker
    ? cache.wailEmissiveMat
    : isBoss
    ? cache.goldCrownMat
    : isHusk
    ? palette.zombieBone
    : palette.zombieCloth;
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
      ? cache.telegraphDecalGeo
      : isBloat
      ? templates.bloat.ring
      : isShrieker
      ? templates.shrieker.ring
      : templates.husk.ring;
    const ringMat = isBoss
      ? cache.bossSlamDecalMat
      : isBloat
      ? cache.bloatRingMat
      : isShrieker
      ? cache.wailRingMat
      : cache.huskRingMat;
    telegraphRing = new THREE.Mesh(ringGeo, ringMat);
    telegraphRing.position.y = isBoss ? 0.09 : 0.08;
    if (isBoss) {
      telegraphRing.renderOrder = 2;
      setHierarchyLayer(telegraphRing, RENDER_LAYERS.ATTACK_FX);
    }
    telegraphRing.visible = false;
    group.add(telegraphRing);
  }

  const staggerHalo = new THREE.Mesh(cache.staggerHaloGeo, cache.staggerHaloMat);
  staggerHalo.position.set(0, headY + 0.56, 0);
  staggerHalo.visible = false;
  group.add(staggerHalo);

  let eliteCrown: THREE.Group | undefined;
  let eliteCrownGem: THREE.Mesh | undefined;
  let eliteLight: THREE.PointLight | undefined;
  if (eliteElement && elementHex !== undefined) {
    eliteCrown = new THREE.Group();
    eliteCrown.position.set(0, headY + (isBoss ? 0.82 : 0.62), 0);
    const elMat = getProjectileMat(cache, elementHex, registry);
    const halo = new THREE.Mesh(cache.eliteCrownGeo, cache.goldCrownMat);
    eliteCrownGem = new THREE.Mesh(cache.orbGeoSm, elMat);
    eliteCrownGem.position.y = 0.22;
    eliteCrown.add(halo, eliteCrownGem);
    if (isBoss) eliteCrown.scale.setScalar(1.35);
    setHierarchyLayer(eliteCrown, RENDER_LAYERS.ATTACK_FX);
    group.add(eliteCrown);

    // Dynamic real PointLight on elite and boss enemies casting elemental light on surroundings
    eliteLight = new THREE.PointLight(elementHex, isBoss ? 32 : 18, isBoss ? 15 : 9, 2.0);
    eliteLight.position.set(0, headY + 0.25, 0.2);
    eliteLight.castShadow = false;
    setHierarchyLayer(eliteLight, RENDER_LAYERS.CHARACTERS);
    group.add(eliteLight);
  }

  let overheadBars: THREE.Group | undefined;
  let overheadHpFill: THREE.Mesh | undefined;
  let overheadHpFillMat: THREE.MeshBasicMaterial | undefined;
  let overheadPoiseFill: THREE.Mesh | undefined;
  let overheadPoiseFillMat: THREE.MeshBasicMaterial | undefined;
  let overheadBarWidth: number | undefined;

  if (isBoss || Boolean(eliteElement)) {
    const built = buildOverheadBars(
      cache,
      registry,
      headY,
      baseScale,
      isBoss,
      elementHex ?? 0xff0055
    );
    overheadBars = built.group;
    overheadHpFill = built.hpFill;
    overheadHpFillMat = built.hpFillMat;
    overheadPoiseFill = built.poiseFill;
    overheadPoiseFillMat = built.poiseFillMat;
    overheadBarWidth = built.barWidth;
    group.add(overheadBars);
  }

  setHierarchyLayer(leftLeg, RENDER_LAYERS.CHARACTERS);
  setHierarchyLayer(rightLeg, RENDER_LAYERS.CHARACTERS);
  setHierarchyLayer(torso, RENDER_LAYERS.CHARACTERS);
  setHierarchyLayer(leftArm, RENDER_LAYERS.CHARACTERS);
  setHierarchyLayer(rightArm, RENDER_LAYERS.CHARACTERS);
  setHierarchyLayer(head, RENDER_LAYERS.CHARACTERS);
  setHierarchyLayer(accent, RENDER_LAYERS.CHARACTERS);
  setHierarchyLayer(staggerHalo, RENDER_LAYERS.ATTACK_FX);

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
    bossPhase: isBoss ? 1 : undefined,
    bossFsm: isBoss ? createBossFsmRuntime() : undefined,
    telegraphDecalKind: isBoss ? 'slam_ring' : undefined,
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
    eliteLight,
    telegraphRing,
    staggerHalo,
    overheadBars,
    overheadHpFill,
    overheadHpFillMat,
    overheadPoiseFill,
    overheadPoiseFillMat,
    overheadBarWidth,
    flashMeshes: [
      { mesh: torso, defaultMat: isHusk ? palette.zombieBone : palette.zombieCloth },
      { mesh: head, defaultMat: isHusk ? palette.zombieBone : isShrieker ? palette.zombieCloth : palette.zombieFlesh },
      { mesh: leftArm, defaultMat: isHusk ? palette.zombieBone : palette.zombieFlesh },
      { mesh: rightArm, defaultMat: isHusk ? palette.zombieBone : palette.zombieFlesh },
      { mesh: lLegMesh, defaultMat: palette.zombieCloth },
      { mesh: rLegMesh, defaultMat: palette.zombieCloth },
    ],
    hp: maxHp,
    maxHp,
    stagger: 0,
    maxStagger,
    staggerTimer: 0,
    poiseLastHitSec: 99,
    parryableWindow: false,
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
  z.bossPhase = isBoss ? 1 : undefined;
  z.bossFsm = isBoss ? createBossFsmRuntime() : undefined;
  z.telegraphDecalKind = isBoss ? 'slam_ring' : undefined;
  if (z.bossChargeDir) z.bossChargeDir.set(0, 0, 1);
  else if (isHusk) z.bossChargeDir = new THREE.Vector3(0, 0, 1);
  z.lungeDir.set(0, 0, 1);
  z.bossSummonedHalf = false;
  z.bossSkillToggle = false;

  z.group.position.set(x, 0, posZ);
  z.group.rotation.set(0, 0, 0);
  z.group.scale.setScalar(baseScale);
  z.torso.scale.setScalar(1);
  z.accent.scale.setScalar(1);
  z.head.rotation.set(0, 0, 0);
  z.leftArm.rotation.set(isStalker ? -1.1 : isShrieker ? -0.95 : -1.35, 0, 0);
  z.rightArm.rotation.set(isStalker ? -1.1 : isShrieker ? -0.95 : -1.35, 0, 0);

  if (eliteElement && elementHex !== undefined) {
    const elMat = getProjectileMat(cache, elementHex, registry);
    if (!z.eliteCrown) {
      const crown = new THREE.Group();
      crown.position.set(0, headY + (isBoss ? 0.82 : 0.62), 0);
      const halo = new THREE.Mesh(cache.eliteCrownGeo, cache.goldCrownMat);
      const gem = new THREE.Mesh(cache.orbGeoSm, elMat);
      gem.position.y = 0.22;
      crown.add(halo, gem);
      if (isBoss) crown.scale.setScalar(1.35);
      setHierarchyLayer(crown, RENDER_LAYERS.ATTACK_FX);
      z.group.add(crown);
      z.eliteCrown = crown;
      z.eliteCrownGem = gem;
    } else {
      z.eliteCrown.visible = true;
      if (isBoss) z.eliteCrown.scale.setScalar(1.35);
      if (z.eliteCrownGem) z.eliteCrownGem.material = elMat;
    }
    if (!z.eliteLight) {
      z.eliteLight = new THREE.PointLight(elementHex, isBoss ? 32 : 18, isBoss ? 15 : 9, 2.0);
      z.eliteLight.position.set(0, headY + 0.25, 0.2);
      z.eliteLight.castShadow = false;
      setHierarchyLayer(z.eliteLight, RENDER_LAYERS.CHARACTERS);
      z.group.add(z.eliteLight);
    } else {
      z.eliteLight.color.setHex(elementHex);
      z.eliteLight.intensity = isBoss ? 32 : 18;
      z.eliteLight.distance = isBoss ? 15 : 9;
      z.eliteLight.visible = true;
    }
  } else {
    if (z.eliteCrown) z.eliteCrown.visible = false;
    if (z.eliteLight) z.eliteLight.visible = false;
  }

  if (isBoss || Boolean(eliteElement)) {
    const barColorHex = elementHex ?? 0xff0055;
    if (!z.overheadBars) {
      const built = buildOverheadBars(cache, registry, headY, baseScale, isBoss, barColorHex);
      z.overheadBars = built.group;
      z.overheadHpFill = built.hpFill;
      z.overheadHpFillMat = built.hpFillMat;
      z.overheadPoiseFill = built.poiseFill;
      z.overheadPoiseFillMat = built.poiseFillMat;
      z.overheadBarWidth = built.barWidth;
      z.group.add(z.overheadBars);
    } else {
      configureOverheadBars(z, headY, baseScale, isBoss, barColorHex);
    }
  } else if (z.overheadBars) {
    z.overheadBars.visible = false;
  }

  if (z.telegraphRing) {
    z.telegraphRing.visible = false;
    z.telegraphRing.scale.setScalar(1);
    z.telegraphRing.rotation.set(0, 0, 0);
    z.telegraphRing.position.set(0, isBoss ? 0.09 : 0.08, 0);
    if (isBoss) {
      z.telegraphRing.material = cache.bossSlamDecalMat;
    }
  }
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
  z.poiseLastHitSec = 99;
  z.parryableWindow = false;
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

const _barScratchQuat = new THREE.Quaternion();

function buildOverheadBars(
  cache: EntitySharedCache,
  registry: ResourceRegistry,
  headY: number,
  baseScale: number,
  isBoss: boolean,
  hpColorHex: number
): {
  group: THREE.Group;
  hpFill: THREE.Mesh;
  hpFillMat: THREE.MeshBasicMaterial;
  poiseFill: THREE.Mesh;
  poiseFillMat: THREE.MeshBasicMaterial;
  barWidth: number;
} {
  const barWidth = isBoss ? 3.4 : 2.35;
  const hpH = isBoss ? 0.2 : 0.14;
  const poiseH = isBoss ? 0.12 : 0.085;
  const pad = 0.08;
  const poiseY = -(hpH * 0.5 + poiseH * 0.5 + 0.09);

  const group = new THREE.Group();
  const invScale = 1 / Math.max(0.2, baseScale);
  group.scale.setScalar(invScale);
  group.position.set(0, headY + (isBoss ? 1.6 : 1.25), 0);

  const hpTrack = new THREE.Mesh(cache.barTrackGeo, cache.barTrackMat);
  hpTrack.scale.set(barWidth + pad, hpH + pad, 1);
  hpTrack.position.set(0, 0, 0);
  hpTrack.renderOrder = 25;

  const hpFillMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: hpColorHex,
      transparent: true,
      opacity: 0.96,
      depthTest: false,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  );
  const hpFill = new THREE.Mesh(cache.barFillGeo, hpFillMat);
  hpFill.scale.set(barWidth, hpH, 1);
  hpFill.position.set(-barWidth * 0.5, 0, 0.002);
  hpFill.renderOrder = 26;

  const poiseTrack = new THREE.Mesh(cache.barTrackGeo, cache.barTrackMat);
  poiseTrack.scale.set(barWidth + pad, poiseH + pad * 0.85, 1);
  poiseTrack.position.set(0, poiseY, 0);
  poiseTrack.renderOrder = 25;

  const poiseFillMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.94,
      depthTest: false,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  );
  const poiseFill = new THREE.Mesh(cache.barFillGeo, poiseFillMat);
  poiseFill.scale.set(0.0001, poiseH, 1);
  poiseFill.position.set(-barWidth * 0.5, poiseY, 0.002);
  poiseFill.renderOrder = 26;

  group.add(hpTrack, hpFill, poiseTrack, poiseFill);
  setHierarchyLayer(group, RENDER_LAYERS.DEFAULT);

  return { group, hpFill, hpFillMat, poiseFill, poiseFillMat, barWidth };
}

function configureOverheadBars(
  z: ZombieEntity,
  headY: number,
  baseScale: number,
  isBoss: boolean,
  hpColorHex: number
): void {
  if (!z.overheadBars || !z.overheadHpFill || !z.overheadHpFillMat || !z.overheadPoiseFill || !z.overheadPoiseFillMat) {
    return;
  }
  const barWidth = isBoss ? 3.4 : 2.35;
  const invScale = 1 / Math.max(0.2, baseScale);
  z.overheadBarWidth = barWidth;
  z.overheadBars.scale.setScalar(invScale);
  z.overheadBars.position.set(0, headY + (isBoss ? 1.6 : 1.25), 0);
  z.overheadBars.visible = true;
  z.overheadHpFillMat.color.setHex(hpColorHex);
  z.overheadHpFill.scale.x = barWidth;
  z.overheadPoiseFillMat.color.setHex(0xf59e0b);
  z.overheadPoiseFill.scale.x = 0.0001;
}

/**
 * Keeps overhead Health + Poise bar lines facing the camera and synced to live HP/Poise.
 */
export function updateZombieOverheadBars(
  z: ZombieEntity,
  cameraQuat: THREE.Quaternion
): void {
  if (!z.overheadBars || !z.overheadBars.visible || !z.overheadHpFill || !z.overheadPoiseFill || !z.overheadPoiseFillMat) {
    return;
  }
  if (z.hp <= 0 || !z.group.visible) {
    z.overheadBars.visible = false;
    return;
  }

  _barScratchQuat.copy(z.group.quaternion).invert().multiply(cameraQuat);
  z.overheadBars.quaternion.copy(_barScratchQuat);

  const barW = z.overheadBarWidth ?? (z.kind === 'boss' ? 3.4 : 2.35);
  const hpRatio = Math.max(0, Math.min(1, z.hp / Math.max(1, z.maxHp)));
  z.overheadHpFill.scale.x = Math.max(0.0001, hpRatio * barW);
  z.overheadHpFill.visible = hpRatio > 0.001;

  const isBroken = z.state === 'staggered';
  const poiseRatio = isBroken
    ? Math.max(0, Math.min(1, z.staggerTimer / Math.max(0.1, POISE_BREAK_DURATION_SEC)))
    : Math.max(0, Math.min(1, z.stagger / Math.max(1, z.maxStagger)));
  z.overheadPoiseFill.scale.x = Math.max(0.0001, poiseRatio * barW);
  z.overheadPoiseFill.visible = poiseRatio > 0.001;
  z.overheadPoiseFillMat.color.setHex(isBroken ? 0xfde047 : 0xf59e0b);
}

export function applyEntityPoiseHit(
  z: ZombieEntity,
  incomingPoiseDmg: number
): PoiseHitResult {
  const phasePoiseResistMult =
    z.kind === 'boss' && z.bossPhase
      ? BOSS_PHASE_CONFIGS[z.bossPhase].poiseResistMult
      : 1;
  const res = computePoiseHit({
    currentPoise: z.stagger,
    maxPoise: z.maxStagger,
    incomingPoiseDamage: incomingPoiseDmg,
    isHeavyArmored: z.kind === 'husk' || z.kind === 'boss',
    isHyperArmorState: z.state === 'windup' || z.state === 'charge',
    isAlreadyBroken: z.state === 'staggered',
    phasePoiseResistMult,
  });

  z.stagger = res.nextPoise;
  z.poiseLastHitSec = 0;

  if (res.poiseBroken) {
    z.state = 'staggered';
    z.staggerTimer = POISE_BREAK_DURATION_SEC;
    z.windupTimer = 0;
    if (z.telegraphRing) z.telegraphRing.visible = false;
  } else if (res.interruptedWindup) {
    z.state = 'chase';
    z.windupTimer = 0;
    if (z.telegraphRing) z.telegraphRing.visible = false;
  }

  return res;
}

export function tickEntityPoiseDecay(z: ZombieEntity, dt: number): void {
  const safeDt = Math.max(0, dt);
  z.poiseLastHitSec = (z.poiseLastHitSec ?? 99) + safeDt;
  z.stagger = computePoiseDecay(
    z.stagger,
    z.maxStagger,
    z.poiseLastHitSec,
    safeDt,
    z.state === 'staggered'
  );
}

/**
 * Advances the 3-phase Boss FSM on a `ZombieEntity` and syncs legacy fields + telegraph decals.
 */
export function stepBossEntityStateMachine(
  z: ZombieEntity,
  dt: number,
  playerX: number,
  playerZ: number,
  playerInvuln: boolean,
  registry?: ResourceRegistry
): { moveSpd: number; events: BossStepEvent[] } {
  const safeDt = Math.max(0, dt);
  const fsm = z.bossFsm ?? (z.bossFsm = createBossFsmRuntime());

  if (z.wailBuffTimer > 0) {
    z.wailBuffTimer = Math.max(0, z.wailBuffTimer - safeDt);
  }

  if (z.state === 'staggered') {
    if (z.staggerTimer > 0) {
      z.staggerTimer = Math.max(0, z.staggerTimer - safeDt);
    }
  } else if (fsm.state === 'staggered' && z.state === 'recovery') {
    fsm.state = 'recover';
    fsm.stateTimer = Math.max(0, z.recoveryTimer);
    fsm.stateDuration = Math.max(0.01, z.recoveryTimer);
    fsm.telegraphVisible = false;
    fsm.telegraphProgress = 0;
  } else if (
    (fsm.state === 'telegraph' || fsm.state === 'phase_transition') &&
    z.state === 'chase'
  ) {
    fsm.state = 'stalk';
    fsm.stateTimer = 0;
    fsm.stateDuration = 0;
    fsm.telegraphVisible = false;
    fsm.telegraphProgress = 0;
    fsm.comboSlamsRemaining = 0;
    fsm.attackCooldown = Math.max(fsm.attackCooldown, 0.35);
  }

  const isStaggered = z.state === 'staggered' && z.staggerTimer > 0;
  const effectiveBaseSpeed = z.speed * (z.wailBuffTimer > 0 ? 1.25 : 1);

  const res = stepBossFsm({
    runtime: fsm,
    dt: safeDt,
    x: z.group.position.x,
    z: z.group.position.z,
    rotY: z.group.rotation.y,
    radius: z.radius,
    baseSpeed: effectiveBaseSpeed,
    hp: z.hp,
    maxHp: z.maxHp,
    isStaggered,
    staggerTimer: z.staggerTimer,
    playerX,
    playerZ,
    playerInvuln,
  });

  z.group.position.x = res.nextX;
  z.group.position.z = res.nextZ;
  z.group.rotation.y = res.rotY;
  z.state = res.legacyState;
  z.bossPhase = fsm.phase;
  z.windupTimer =
    fsm.state === 'telegraph' || fsm.state === 'phase_transition' ? fsm.stateTimer : 0;
  z.recoveryTimer = fsm.state === 'recover' ? fsm.stateTimer : 0;
  z.attackCd = fsm.attackCooldown;
  z.telegraphDecalKind = fsm.telegraphDecalKind;

  if (z.bossChargeDir) {
    z.bossChargeDir.set(fsm.chargeDirX, 0, fsm.chargeDirZ);
  } else {
    z.bossChargeDir = new THREE.Vector3(fsm.chargeDirX, 0, fsm.chargeDirZ);
  }

  z.parryableWindow =
    fsm.state === 'execute' || (fsm.state === 'telegraph' && fsm.telegraphProgress >= 0.55);

  if (z.telegraphRing) {
    z.telegraphRing.visible = fsm.telegraphVisible;
    if (fsm.telegraphVisible) {
      const geo = z.telegraphRing.geometry;
      if (!geo.boundingBox && typeof geo.computeBoundingBox === 'function') {
        geo.computeBoundingBox();
      }
      const fallbackRadius = geo.type === 'RingGeometry' ? 5.8 : 1;
      const localRadius = Math.max(0.25, geo.boundingBox?.max.x ?? fallbackRadius);
      const curGroupScale = Math.max(0.2, z.group.scale.x || z.baseScale || 1);
      const targetScale = fsm.telegraphRadius / localRadius / curGroupScale;

      if (registry) {
        const cache = getEntityCache(registry);
        const desiredMat =
          fsm.telegraphDecalKind === 'charge_lane'
            ? cache.bossChargeDecalMat
            : fsm.telegraphDecalKind === 'cataclysm_nova'
            ? cache.bossCataclysmDecalMat
            : cache.bossSlamDecalMat;
        if (z.telegraphRing.material !== desiredMat) {
          z.telegraphRing.material = desiredMat;
        }
        desiredMat.opacity = Math.min(
          1,
          0.74 + Math.sin(fsm.telegraphProgress * Math.PI * 6) * 0.12 + fsm.telegraphProgress * 0.16
        );
      }

      if (geo.type === 'RingGeometry') {
        z.telegraphRing.scale.setScalar(targetScale * (0.55 + fsm.telegraphProgress * 0.48));
      } else if (fsm.telegraphDecalKind === 'charge_lane') {
        const laneHalfWidth = Math.max(1.15, (z.radius * 1.15) / curGroupScale);
        const laneHalfLen = targetScale * 1.15 * (0.5 + 0.5 * fsm.telegraphProgress);
        z.telegraphRing.scale.set(laneHalfWidth, 1, laneHalfLen);
        z.telegraphRing.rotation.set(0, Math.PI, 0);
        z.telegraphRing.position.set(0, 0.09, laneHalfLen * 0.6);
      } else {
        const pulseScale = targetScale * (0.62 + 0.38 * fsm.telegraphProgress);
        z.telegraphRing.scale.setScalar(pulseScale);
        z.telegraphRing.rotation.set(0, 0, 0);
        z.telegraphRing.position.set(0, 0.09, 0);
      }
    }
  }

  return {
    moveSpd: res.moveSpd,
    events: res.events,
  };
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
  const isBoss = z.kind === 'boss';
  const bossPhase: BossPhase = isBoss ? (z.bossPhase ?? z.bossFsm?.phase ?? 1) : 1;
  const bossCadence = bossPhase === 3 ? 1.45 : bossPhase === 2 ? 1.22 : 1.0;

  if (
    skipFarLimbTrig &&
    z.state !== 'staggered' &&
    z.state !== 'windup' &&
    z.state !== 'charge' &&
    z.bossFsm?.state !== 'phase_transition' &&
    (!z.hitRecoilTimer || z.hitRecoilTimer <= 0)
  ) {
    if (z.staggerHalo.visible) z.staggerHalo.visible = false;
    if (moveSpd > 0.05) z.walkPhase += dt * moveSpd * 0.9 * (isBoss ? bossCadence : 1);
    return;
  }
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
    z.torso.scale.setScalar(1);
    z.head.rotation.x = 0.42;
    z.leftArm.rotation.x = -0.35;
    z.rightArm.rotation.x = -0.35;
    z.leftArm.rotation.z = 0;
    z.rightArm.rotation.z = 0;
    z.leftLeg.rotation.x = 0.2;
    z.rightLeg.rotation.x = -0.2;
    if (isBoss) {
      z.accent.scale.setScalar(1);
      if (z.eliteCrown) z.eliteCrown.scale.setScalar(1.35);
    }
    return;
  }
  z.staggerHalo.visible = false;
  z.leftArm.rotation.z = 0;
  z.rightArm.rotation.z = 0;
  z.head.rotation.x = 0;

  // Boss Phase Transition roar: both arms raised overhead + pulsing scale & aura
  if (isBoss && z.bossFsm?.state === 'phase_transition') {
    const phaseCfg = BOSS_PHASE_CONFIGS[bossPhase];
    const pulse = 1 + Math.sin(elapsed * 18) * 0.09;
    z.torso.rotation.x = -0.28 + Math.sin(elapsed * 16) * 0.05;
    z.torso.rotation.y = 0;
    z.torso.rotation.z = 0;
    z.torso.scale.set(pulse, 1 + Math.sin(elapsed * 16) * 0.06, pulse);
    z.head.rotation.x = -0.32;
    z.leftArm.rotation.x = -2.92 + Math.sin(elapsed * 14) * 0.1;
    z.rightArm.rotation.x = -2.92 - Math.sin(elapsed * 14) * 0.1;
    z.leftArm.rotation.z = 0.22;
    z.rightArm.rotation.z = -0.22;
    z.leftLeg.rotation.x = -0.14;
    z.rightLeg.rotation.x = 0.14;
    z.group.scale.setScalar(z.baseScale * (1 + Math.sin(elapsed * 16) * 0.08));
    z.accent.scale.setScalar(1.22 + Math.sin(elapsed * 20) * 0.22);
    z.accent.rotation.z = elapsed * 4.5 * bossCadence;
    if (z.eliteCrown) {
      z.eliteCrown.scale.setScalar(1.35 * (1.1 + Math.sin(elapsed * 18) * 0.16));
    }
    if (z.eliteLight) {
      z.eliteLight.color.setHex(phaseCfg.auraHex);
      z.eliteLight.intensity = 40 + Math.sin(elapsed * 20) * 14;
    }
    return;
  }

  if (isBoss) {
    z.accent.scale.setScalar(1);
    z.accent.rotation.z = elapsed * (bossPhase >= 2 ? 2.4 * bossCadence : 1.2);
    if (z.eliteCrown) z.eliteCrown.scale.setScalar(1.35);
    if (z.eliteLight && bossPhase >= 2) {
      z.eliteLight.color.setHex(BOSS_PHASE_CONFIGS[bossPhase].auraHex);
      z.eliteLight.intensity = 34 + bossPhase * 4;
    }
  }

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
      if (isBoss) {
        z.torso.scale.setScalar(1);
        const tremor = bossPhase >= 2 ? Math.sin(elapsed * 14 * bossCadence) * 0.07 : 0;
        z.leftArm.rotation.x = -2.55 + tremor;
        z.rightArm.rotation.x = -2.55 - tremor;
      } else {
        z.leftArm.rotation.x = -2.55;
        z.rightArm.rotation.x = -2.55;
      }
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
      if (isBoss) z.torso.scale.setScalar(1);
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
    const baseRate = isStalker ? 1.18 : isHusk ? 0.72 : isBloat ? 0.78 : 0.92;
    const rate = baseRate * (isBoss ? bossCadence : 1);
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
    z.torso.rotation.z = Math.sin(elapsed * 2 * (isBoss ? bossCadence : 1) + z.id) * 0.04;
    z.torso.rotation.x = isStalker ? 0.28 : z.kind === 'shambler' ? 0.16 : 0.06;
    z.leftArm.rotation.x = isStalker ? -1.1 : -1.3;
    z.rightArm.rotation.x = isStalker ? -1.1 : -1.3;
  }

  // Smoothly recover squash/stretch and apply visceral hit recoil snap
  const restScale = isBoss ? z.baseScale : 1;
  if (
    Math.abs(z.group.scale.x - restScale) > 0.004 ||
    Math.abs(z.group.scale.y - restScale) > 0.004
  ) {
    const k = Math.min(1, dt * 16);
    z.group.scale.x += (restScale - z.group.scale.x) * k;
    z.group.scale.y += (restScale - z.group.scale.y) * k;
    z.group.scale.z += (restScale - z.group.scale.z) * k;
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
  const crateMat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: kind === 'medkit' ? 0x22c55e : 0xf59e0b,
      emissive: kind === 'medkit' ? 0x22c55e : 0xf59e0b,
      emissiveIntensity: 0.85,
      roughness: 0.35,
      metalness: 0.1,
      toneMapped: false,
    })
  );
  const crate = new THREE.Mesh(crateGeo, crateMat);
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
  setHierarchyLayer(group, RENDER_LAYERS.ATTACK_FX);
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
  setHierarchyLayer(group, RENDER_LAYERS.ATTACK_FX);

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
  coreMesh: THREE.Mesh;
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

function getProjectileMat(cache: EntitySharedCache, colorHex: number, registry: ResourceRegistry): THREE.MeshStandardMaterial {
  let mat = cache.projMats.get(colorHex);
  if (!mat) {
    mat = registry.trackMat(
      new THREE.MeshStandardMaterial({
        color: colorHex,
        emissive: colorHex,
        emissiveIntensity: 1.8,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    );
    cache.projMats.set(colorHex, mat);
  }
  return mat;
}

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

  const mat = getProjectileMat(cache, colorHex, registry);

  let geo: THREE.BufferGeometry;
  let radius = 0.6;
  let life = 1.2;
  let pierceLeft = 1;
  let coreScale: [number, number, number] = [0.58, 0.58, 0.58];

  if (kind === 'arrow') {
    geo = cache.projArrowGeo;
    radius = 0.55;
    life = 1.1;
    pierceLeft = 1;
    coreScale = [0.55, 0.55, 0.82];
  } else if (kind === 'wave') {
    geo = cache.projWaveGeo;
    radius = 1.3;
    life = 0.65;
    pierceLeft = 3;
    coreScale = [0.78, 1.0, 0.78];
  } else if (kind === 'acid') {
    geo = cache.projAcidGeo;
    radius = 0.65;
    life = 1.35;
    pierceLeft = 1;
    coreScale = [0.54, 0.54, 0.54];
  } else if (kind === 'bone_shard') {
    geo = cache.projBoneShardGeo;
    radius = 0.55;
    life = 1.5;
    pierceLeft = 1;
    coreScale = [0.55, 0.55, 0.75];
  } else {
    geo = cache.projOrbGeo;
    radius = 0.75;
    life = 1.3;
    pierceLeft = 1;
    coreScale = [0.58, 0.58, 0.58];
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 6;
  const coreMesh = new THREE.Mesh(geo, cache.projCoreMat);
  coreMesh.scale.set(coreScale[0], coreScale[1], coreScale[2]);
  coreMesh.renderOrder = 7;
  group.add(mesh, coreMesh);
  setHierarchyLayer(group, RENDER_LAYERS.ATTACK_FX);

  return {
    id: nextProjId++,
    group,
    mesh,
    coreMesh,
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
  const mat = getProjectileMat(cache, colorHex, registry);

  let geo: THREE.BufferGeometry;
  let radius = 0.6;
  let life = 1.2;
  let pierceLeft = 1;
  let coreScale: [number, number, number] = [0.58, 0.58, 0.58];

  if (kind === 'arrow') {
    geo = cache.projArrowGeo;
    radius = 0.55;
    life = 1.1;
    pierceLeft = 1;
    coreScale = [0.55, 0.55, 0.82];
  } else if (kind === 'wave') {
    geo = cache.projWaveGeo;
    radius = 1.3;
    life = 0.65;
    pierceLeft = 3;
    coreScale = [0.78, 1.0, 0.78];
  } else if (kind === 'acid') {
    geo = cache.projAcidGeo;
    radius = 0.65;
    life = 1.35;
    pierceLeft = 1;
    coreScale = [0.54, 0.54, 0.54];
  } else if (kind === 'bone_shard') {
    geo = cache.projBoneShardGeo;
    radius = 0.55;
    life = 1.5;
    pierceLeft = 1;
    coreScale = [0.55, 0.55, 0.75];
  } else {
    geo = cache.projOrbGeo;
    radius = 0.75;
    life = 1.3;
    pierceLeft = 1;
    coreScale = [0.58, 0.58, 0.58];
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
  proj.coreMesh.geometry = geo;
  proj.coreMesh.scale.set(coreScale[0], coreScale[1], coreScale[2]);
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
  private readonly capacity = 240;
  private activeCount = 0;
  private readonly colorScratch = new THREE.Color();

  constructor(scene: THREE.Scene, registry: ResourceRegistry) {
    const geo = registry.trackGeo(new THREE.SphereGeometry(0.2, 10, 8));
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
    setHierarchyLayer(this.mesh, RENDER_LAYERS.ATTACK_FX);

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

  public burstCone(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    spreadRad: number,
    colorHex: number,
    count = 10,
    speed = 9
  ): void {
    let spawned = 0;
    const { pActive, pLife, pMaxLife, pX, pY, pZ, pVx, pVy, pVz, pScale, pRx, pRy } = wasmKernels;
    const baseAngle = Math.atan2(dirZ, dirX);
    this.colorScratch.setHex(colorHex);
    for (let i = 0; i < this.capacity && spawned < count; i++) {
      if (pActive[i] === 0) {
        pActive[i] = 1;
        this.activeCount++;
        const life = 0.22 + Math.random() * 0.22;
        pLife[i] = life;
        pMaxLife[i] = life;
        pX[i] = x + (Math.random() - 0.5) * 0.3;
        pY[i] = y + (Math.random() - 0.5) * 0.25;
        pZ[i] = z + (Math.random() - 0.5) * 0.3;
        const a = baseAngle + (Math.random() - 0.5) * spreadRad;
        const spd = (0.55 + Math.random() * 0.65) * speed;
        pVx[i] = Math.cos(a) * spd;
        pVy[i] = 1.8 + Math.random() * speed * 0.5;
        pVz[i] = Math.sin(a) * spd;
        pScale[i] = 0.55 + Math.random() * 0.65;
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

  public spawnMote(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    scale = 0.48,
    life = 0.28
  ): void {
    const { pActive, pLife, pMaxLife, pX, pY, pZ, pVx, pVy, pVz, pScale, pRx, pRy } = wasmKernels;
    for (let i = 0; i < this.capacity; i++) {
      if (pActive[i] === 0) {
        pActive[i] = 1;
        this.activeCount++;
        pLife[i] = life;
        pMaxLife[i] = life;
        pX[i] = x;
        pY[i] = y;
        pZ[i] = z;
        pVx[i] = vx;
        pVy[i] = vy;
        pVz[i] = vz;
        pScale[i] = scale;
        pRx[i] = Math.random() * 6;
        pRy[i] = Math.random() * 6;
        this.colorScratch.setHex(colorHex);
        this.mesh.setColorAt(i, this.colorScratch);
        this.mesh.visible = true;
        if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
        return;
      }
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

interface SparkSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  width: number;
  length: number;
}

/**
 * Zero-GC directional spark, centripetal arcane mote, and skyward arrow-rain pool.
 * Uses velocity-aligned elongated diamond geometry with additive rendering.
 */
export class SparkStreakPool {
  public readonly mesh: THREE.InstancedMesh;
  private readonly capacity = 128;
  private readonly slots: SparkSlot[] = [];
  private activeCount = 0;
  private readonly posVec = new THREE.Vector3();
  private readonly dirVec = new THREE.Vector3();
  private readonly zAxis = new THREE.Vector3(0, 0, 1);
  private readonly quat = new THREE.Quaternion();
  private readonly scaleVec = new THREE.Vector3();
  private readonly mat4 = new THREE.Matrix4();
  private readonly colorScratch = new THREE.Color();

  constructor(scene: THREE.Scene, registry: ResourceRegistry) {
    const geo = registry.trackGeo(new THREE.OctahedronGeometry(0.11, 0).scale(0.55, 0.55, 3.8));
    const mat = registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    );
    this.mesh = new THREE.InstancedMesh(geo, mat, this.capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 7;
    this.mesh.visible = false;
    setHierarchyLayer(this.mesh, RENDER_LAYERS.ATTACK_FX);

    const colors = new Float32Array(this.capacity * 3);
    for (let i = 0; i < colors.length; i++) colors[i] = 1;
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
    this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);

    this.scaleVec.set(0, 0, 0);
    this.posVec.set(0, -50, 0);
    this.mat4.compose(this.posVec, this.quat, this.scaleVec);

    for (let i = 0; i < this.capacity; i++) {
      this.slots.push({
        active: false,
        life: 0,
        maxLife: 0.3,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: -10,
        drag: 1.8,
        width: 1,
        length: 1,
      });
      this.mesh.setMatrixAt(i, this.mat4);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    scene.add(this.mesh);
  }

  private acquireSlot(): number {
    let oldestIdx = 0;
    let lowestLife = Infinity;
    for (let i = 0; i < this.capacity; i++) {
      if (!this.slots[i].active) return i;
      if (this.slots[i].life < lowestLife) {
        lowestLife = this.slots[i].life;
        oldestIdx = i;
      }
    }
    return oldestIdx;
  }

  public spawnStreak(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    colorHex: number,
    life = 0.28,
    width = 0.9,
    length = 1.0,
    gravity = -10,
    drag = 1.8
  ): void {
    const idx = this.acquireSlot();
    const s = this.slots[idx];
    if (!s.active) this.activeCount++;
    s.active = true;
    s.life = life;
    s.maxLife = life;
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.gravity = gravity;
    s.drag = drag;
    s.width = width;
    s.length = length;

    this.colorScratch.setHex(colorHex);
    this.mesh.setColorAt(idx, this.colorScratch);
    this.mesh.visible = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public burstCone(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    spreadRad: number,
    colorHex: number,
    count = 10,
    speed = 16,
    life = 0.26,
    gravity = -9
  ): void {
    const baseAngle = Math.atan2(dirZ, dirX);
    this.colorScratch.setHex(colorHex);
    for (let k = 0; k < count; k++) {
      const idx = this.acquireSlot();
      const s = this.slots[idx];
      if (!s.active) this.activeCount++;
      const a = baseAngle + (Math.random() - 0.5) * spreadRad;
      const spd = speed * (0.65 + Math.random() * 0.7);
      s.active = true;
      s.life = life * (0.8 + Math.random() * 0.45);
      s.maxLife = s.life;
      s.x = x + (Math.random() - 0.5) * 0.35;
      s.y = y + (Math.random() - 0.5) * 0.3;
      s.z = z + (Math.random() - 0.5) * 0.35;
      s.vx = Math.cos(a) * spd;
      s.vy = (Math.random() - 0.25) * spd * 0.45 + 2.2;
      s.vz = Math.sin(a) * spd;
      s.gravity = gravity;
      s.drag = 2.0;
      s.width = 0.75 + Math.random() * 0.5;
      s.length = 0.85 + Math.random() * 0.65;
      this.mesh.setColorAt(idx, this.colorScratch);
    }
    this.mesh.visible = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public burstRadial(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count = 16,
    speed = 15,
    life = 0.34,
    gravity = -12
  ): void {
    this.colorScratch.setHex(colorHex);
    for (let k = 0; k < count; k++) {
      const idx = this.acquireSlot();
      const s = this.slots[idx];
      if (!s.active) this.activeCount++;
      const a = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = speed * (0.65 + Math.random() * 0.65);
      s.active = true;
      s.life = life * (0.8 + Math.random() * 0.45);
      s.maxLife = s.life;
      s.x = x;
      s.y = y;
      s.z = z;
      s.vx = Math.cos(a) * spd;
      s.vy = 2.0 + Math.random() * spd * 0.45;
      s.vz = Math.sin(a) * spd;
      s.gravity = gravity;
      s.drag = 1.9;
      s.width = 0.85 + Math.random() * 0.45;
      s.length = 1.0 + Math.random() * 0.6;
      this.mesh.setColorAt(idx, this.colorScratch);
    }
    this.mesh.visible = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public burstImplode(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    colorHex: number,
    count = 8,
    life = 0.32
  ): void {
    this.colorScratch.setHex(colorHex);
    for (let k = 0; k < count; k++) {
      const idx = this.acquireSlot();
      const s = this.slots[idx];
      if (!s.active) this.activeCount++;
      const a = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.3) * 1.4;
      const r = radius * (0.75 + Math.random() * 0.45);
      const sx = cx + Math.cos(a) * r;
      const sy = cy + elev;
      const sz = cz + Math.sin(a) * r;
      const invT = 1 / Math.max(0.16, life);
      const swirlX = -Math.sin(a) * r * 0.55;
      const swirlZ = Math.cos(a) * r * 0.55;
      s.active = true;
      s.life = life;
      s.maxLife = life;
      s.x = sx;
      s.y = sy;
      s.z = sz;
      s.vx = (cx - sx + swirlX) * invT;
      s.vy = (cy - sy) * invT;
      s.vz = (cz - sz + swirlZ) * invT;
      s.gravity = 0;
      s.drag = 0.3;
      s.width = 0.65 + Math.random() * 0.35;
      s.length = 0.75 + Math.random() * 0.45;
      this.mesh.setColorAt(idx, this.colorScratch);
    }
    this.mesh.visible = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public burstRain(
    cx: number,
    cz: number,
    radius: number,
    colorHex: number,
    count = 16,
    height = 13,
    speed = 32,
    life = 0.42
  ): void {
    this.colorScratch.setHex(colorHex);
    for (let k = 0; k < count; k++) {
      const idx = this.acquireSlot();
      const s = this.slots[idx];
      if (!s.active) this.activeCount++;
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * radius;
      s.active = true;
      s.life = life * (0.8 + Math.random() * 0.35);
      s.maxLife = s.life;
      s.x = cx + Math.cos(a) * r;
      s.y = height + Math.random() * 4.5;
      s.z = cz + Math.sin(a) * r;
      s.vx = (Math.random() - 0.5) * 3.5;
      s.vy = -speed * (0.85 + Math.random() * 0.3);
      s.vz = (Math.random() - 0.5) * 3.5;
      s.gravity = -18;
      s.drag = 0.2;
      s.width = 0.95;
      s.length = 1.65;
      this.mesh.setColorAt(idx, this.colorScratch);
    }
    this.mesh.visible = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number): void {
    if (this.activeCount === 0) return;
    const dampBase = Math.max(0, 1 - dt * 1.6);
    let remaining = 0;
    for (let i = 0; i < this.capacity; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        this.posVec.set(0, -50, 0);
        this.scaleVec.set(0, 0, 0);
        this.mat4.compose(this.posVec, this.quat, this.scaleVec);
        this.mesh.setMatrixAt(i, this.mat4);
        continue;
      }
      remaining++;
      const dragFactor = s.drag > 0 ? Math.max(0, 1 - s.drag * dt) : dampBase;
      s.vy += s.gravity * dt;
      s.vx *= dragFactor;
      s.vz *= dragFactor;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < 0.08) {
        s.y = 0.08;
        s.vy = Math.abs(s.vy) * 0.35;
      }

      const t = s.life / s.maxLife;
      const spd = Math.hypot(s.vx, s.vy, s.vz);
      if (spd > 0.05) {
        this.dirVec.set(s.vx / spd, s.vy / spd, s.vz / spd);
      } else {
        this.dirVec.set(0, 1, 0);
      }
      this.quat.setFromUnitVectors(this.zAxis, this.dirVec);
      this.posVec.set(s.x, s.y, s.z);
      const lenScale = s.length * (0.45 + Math.min(1.8, spd * 0.085)) * t;
      const wScale = s.width * (0.5 + 0.5 * t);
      this.scaleVec.set(wScale, wScale, lenScale);
      this.mat4.compose(this.posVec, this.quat, this.scaleVec);
      this.mesh.setMatrixAt(i, this.mat4);
    }
    this.activeCount = remaining;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.activeCount === 0) {
      this.mesh.visible = false;
    }
  }

  public clear(): void {
    this.activeCount = 0;
    this.posVec.set(0, -50, 0);
    this.scaleVec.set(0, 0, 0);
    this.mat4.compose(this.posVec, this.quat, this.scaleVec);
    for (let i = 0; i < this.capacity; i++) {
      this.slots[i].active = false;
      this.mesh.setMatrixAt(i, this.mat4);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.visible = false;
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

    // Smooth spirit afterimage silhouette (Zero-GC InstancedMesh)
    const geo = registry.trackGeo(new THREE.CapsuleGeometry(0.45, 1.15, 8, 14));
    geo.scale(0.92, 1.15, 0.72);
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
    setHierarchyLayer(this.mesh, RENDER_LAYERS.ATTACK_FX);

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


