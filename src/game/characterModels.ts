import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { applyRigRestPose, CharacterRig, CLASS_RIG_PROPORTIONS, HumanoidBoneName } from './characterRig';
import {
  CHAR_UV_ATLAS,
  CharacterSkinId,
  getCharacterTextureCache,
} from './characterTextures';
import { CharacterMatBucket, CharacterTopologyBuilder, countObjectTriangles } from './characterTopology';
import { QualityTier } from './layerBloomPass';
import { ServantClass } from './loadout';
import {
  colorizeGeometry,
  createAtlasCharacterMaterial,
  MaterialPalette,
  ResourceRegistry,
} from './materials';

export const WORLD_RIG_SCALE = 1.42;

const _pivotPos = new THREE.Vector3();
const _pivotEuler = new THREE.Euler();
const _pivotQuat = new THREE.Quaternion();
const _pivotScale = new THREE.Vector3(1, 1, 1);
const _pivotMat = new THREE.Matrix4();

function applyPartTransform(
  geo: THREE.BufferGeometry,
  pos?: [number, number, number],
  rot?: [number, number, number],
  scale?: [number, number, number]
): THREE.BufferGeometry {
  if (scale) geo.scale(scale[0], scale[1], scale[2]);
  if (rot) {
    if (rot[0]) geo.rotateX(rot[0]);
    if (rot[1]) geo.rotateY(rot[1]);
    if (rot[2]) geo.rotateZ(rot[2]);
  }
  if (pos) geo.translate(pos[0], pos[1], pos[2]);
  return geo;
}

const gBox = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d, 1, 1, 1);
const gSphere = (r: number, ws = 10, hs = 8) => new THREE.SphereGeometry(r, ws, hs);
const gCyl = (rt: number, rb: number, h: number, radial = 8, heightSegs = 1, open = false, ts = 0, tl = Math.PI * 2) =>
  new THREE.CylinderGeometry(rt, rb, h, radial, heightSegs, open, ts, tl);
const gCone = (r: number, h: number, radial = 6, heightSegs = 1) => new THREE.ConeGeometry(r, h, radial, heightSegs);
const gTorus = (r: number, tube: number, radialSegs = 5, tubularSegs = 10, arc = Math.PI * 2) =>
  new THREE.TorusGeometry(r, tube, radialSegs, tubularSegs, arc);
const gTube = (pts: Array<[number, number, number]>, tubularSegs = 10, radius = 0.024, radialSegs = 5) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
    tubularSegs,
    radius,
    radialSegs,
    false
  );

type WeaponSocketTarget = 'weapon_R' | 'weapon_L' | 'staff_crystal';

interface PendingWeaponPiece {
  target: WeaponSocketTarget;
  bucket: 'armor' | 'leather' | 'trim';
  geo: THREE.BufferGeometry;
  hex: number;
}

export interface BuiltServantMesh {
  parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
  bodyMesh: THREE.SkinnedMesh;
  bodyMat: THREE.MeshStandardMaterial;
  skinId: CharacterSkinId;
  qualityTier: QualityTier;
  textureKey: string;
  totalTriangles: number;
}

/**
 * Builds low-poly, smoothly sculpted, 2D-atlas-textured character models (1,500-3,000 tris)
 * bound as ONE unified indexed SkinnedMesh body + detached socketed weapon meshes (`weapon_R`/`weapon_L`).
 */
export function buildServantClassMesh(
  cls: ServantClass,
  rig: CharacterRig,
  palette: MaterialPalette,
  registry: ResourceRegistry,
  elementalTrimMat: THREE.Material,
  skinId: CharacterSkinId = 'default',
  qualityTier: QualityTier = 'high'
): BuiltServantMesh {
  const prof = CLASS_RIG_PROPORTIONS[cls];
  const h = prof.heightScale;
  const w = prof.shoulderWidthScale;
  const lr = prof.limbRadiusScale;

  const texCache = getCharacterTextureCache(registry);
  const texBundle = texCache.acquireHeroSkin(cls, skinId, qualityTier);
  const bodyMat = createAtlasCharacterMaterial(palette.characterUniforms, registry, texBundle, {
    keyId: `hero-${cls}`,
    lowShimmer: cls === 'lancer',
  });

  const topo = new CharacterTopologyBuilder(rig);
  const weaponPieces: PendingWeaponPiece[] = [];

  const uvOptsFor = (
    boneName: HumanoidBoneName,
    bucket: CharacterMatBucket
  ): {
    region: keyof typeof CHAR_UV_ATLAS;
    uRange: [number, number];
    vRange: [number, number];
    solidCenter: boolean;
  } => {
    if (bucket === 'hair') {
      return { region: 'hair', uRange: [0.25, 0.75], vRange: [0.25, 0.75], solidCenter: false };
    }
    if (bucket === 'skin') {
      return { region: 'face', uRange: [0.46, 0.54], vRange: [0.58, 0.68], solidCenter: true };
    }
    if (boneName === 'Head') {
      // Hoods/cowls around head map cleanly to secondary/cloak swatch in lower torso atlas
      return { region: 'torso', uRange: [0.35, 0.65], vRange: [0.18, 0.28], solidCenter: true };
    }
    if (boneName.startsWith('Shin') || boneName.startsWith('Foot') || boneName.startsWith('Forearm')) {
      return { region: 'limbs', uRange: [0.3, 0.7], vRange: [0.26, 0.42], solidCenter: true };
    }
    if (boneName.startsWith('Skirt')) {
      return bucket === 'armor'
        ? { region: 'torso', uRange: [0.38, 0.62], vRange: [0.68, 0.76], solidCenter: true }
        : { region: 'torso', uRange: [0.35, 0.65], vRange: [0.14, 0.24], solidCenter: true };
    }
    if (boneName.startsWith('Hips')) {
      return bucket === 'leather'
        ? { region: 'torso', uRange: [0.35, 0.65], vRange: [0.38, 0.46], solidCenter: true }
        : { region: 'torso', uRange: [0.42, 0.58], vRange: [0.40, 0.46], solidCenter: true };
    }
    if (boneName.startsWith('UpperArm') || boneName.startsWith('Clavicle')) {
      return bucket === 'armor'
        ? { region: 'torso', uRange: [0.38, 0.62], vRange: [0.68, 0.78], solidCenter: true }
        : { region: 'torso', uRange: [0.35, 0.65], vRange: [0.16, 0.28], solidCenter: true };
    }
    if (bucket === 'armor') {
      return { region: 'torso', uRange: [0.40, 0.60], vRange: [0.68, 0.78], solidCenter: true };
    }
    if (bucket === 'leather') {
      return { region: 'torso', uRange: [0.38, 0.62], vRange: [0.38, 0.46], solidCenter: true };
    }
    return { region: 'torso', uRange: [0.35, 0.65], vRange: [0.58, 0.76], solidCenter: true };
  };

  const addPart = (
    boneName: HumanoidBoneName,
    bucket: CharacterMatBucket,
    geo: THREE.BufferGeometry,
    pos?: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number]
  ) => {
    applyPartTransform(geo, pos, rot, scale);
    topo.addBoundGeometry(
      bucket,
      geo,
      [{ bone: boneName, weight: 1 }],
      boneName,
      uvOptsFor(boneName, bucket)
    );
  };

  const addDualPart = (
    boneA: HumanoidBoneName,
    weightA: number,
    boneB: HumanoidBoneName,
    weightB: number,
    bucket: CharacterMatBucket,
    geo: THREE.BufferGeometry,
    pos?: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number]
  ) => {
    applyPartTransform(geo, pos, rot, scale);
    topo.addBoundGeometry(
      bucket,
      geo,
      [
        { bone: boneA, weight: weightA },
        { bone: boneB, weight: weightB },
      ],
      boneA,
      uvOptsFor(boneA, bucket)
    );
  };

  const addWeaponPiece = (
    target: WeaponSocketTarget,
    bucket: 'armor' | 'leather' | 'trim',
    geo: THREE.BufferGeometry,
    hex: number,
    localPos?: [number, number, number],
    localRot?: [number, number, number],
    localScale?: [number, number, number],
    pivotRot?: [number, number, number]
  ) => {
    applyPartTransform(geo, localPos, localRot, localScale);
    if (pivotRot) {
      _pivotPos.set(0, 0, 0);
      _pivotEuler.set(pivotRot[0], pivotRot[1], pivotRot[2]);
      _pivotQuat.setFromEuler(_pivotEuler);
      _pivotMat.compose(_pivotPos, _pivotQuat, _pivotScale);
      geo.applyMatrix4(_pivotMat);
    }
    weaponPieces.push({ target, bucket, geo, hex });
  };

  const addHairCrown = (scaleVec: [number, number, number] = [1.05, 0.95, 1.07]) => {
    const cap = gSphere(0.156 * h, 10, 8);
    cap.scale(scaleVec[0], scaleVec[1], scaleVec[2]);
    cap.translate(0, 0.118 * h, -0.014 * h);
    topo.addBoundGeometry('hair', cap, [{ bone: 'Head', weight: 1 }], 'Head', {
      region: 'hair',
      uRange: [0.15, 0.85],
      vRange: [0.20, 0.85],
    });
  };

  if (cls === 'saber') {
    topo.addSculptedHeadAndFace({ h });
    addHairCrown([1.05, 0.96, 1.07]);

    for (const s of [1, -1] as const) {
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        points: [
          { pos: [0.018 * h * s, 0.21 * h, 0.06 * h], rx: 0.048 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.056 * h * s, 0.16 * h, 0.136 * h], rx: 0.04 * h, rz: 0.022 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.062 * h * s, 0.095 * h, 0.142 * h], rx: 0.014 * h, rz: 0.01 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        points: [
          { pos: [0.112 * h * s, 0.14 * h, 0.06 * h], rx: 0.036 * h, rz: 0.026 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.125 * h * s, 0.05 * h, 0.082 * h], rx: 0.03 * h, rz: 0.022 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.105 * h * s, -0.055 * h, 0.086 * h], rx: 0.01 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
    }
    topo.addFacetedRibbonChain({
      bucket: 'hair',
      boneSpace: 'Head',
      sides: 4,
      points: [
        { pos: [0, 0.23 * h, 0.02 * h], rx: 0.02 * h, rz: 0.016 * h, weights: [{ bone: 'Head', weight: 1 }] },
        { pos: [0.032 * h, 0.32 * h, 0.038 * h], rx: 0.014 * h, rz: 0.012 * h, weights: [{ bone: 'Head', weight: 1 }] },
        { pos: [0.088 * h, 0.295 * h, 0.055 * h], rx: 0.005 * h, rz: 0.005 * h, weights: [{ bone: 'Head', weight: 1 }] },
      ],
    });
    // Braided chignon bun + royal-blue ribbon loop & tails
    addPart('Head', 'hair', gSphere(0.084 * h, 8, 6), [0, 0.095 * h, -0.172 * h]);
    addPart('Head', 'cloth', gTorus(0.072 * h, 0.018 * h, 5, 8), [0, 0.095 * h, -0.142 * h]);
    topo.addSkinnedBackHairChain({ h, w, lengthScale: 0.62, widthScale: 0.45, strands: 2, bucket: 'cloth' });

    topo.addContouredTorsoAndNeck({
      h,
      w,
      lr,
      hipsBucket: 'cloth',
      chestBucket: 'cloth',
      collarBucket: 'cloth',
      includeCollar: true,
    });

    // Silver-steel cuirass front silhouette + waist sash
    addPart('Chest', 'armor', gCyl(0.192 * w, 0.156 * w, 0.24 * h, 8, 1), [0, 0.075 * h, 0.015], undefined, [1.08, 1, 0.78]);
    addPart('Chest', 'armor', gBox(0.115 * w, 0.19 * h, 0.044 * w), [0, 0.08 * h, 0.142 * w]);
    addPart('Hips', 'armor', gTorus(0.168 * w, 0.02 * h, 5, 10), [0, 0.085 * h, 0], [Math.PI / 2, 0, 0], [1.06, 0.84, 1]);

    // Multi-tier silver pauldrons
    for (const s of [1, -1] as const) {
      const cBone: HumanoidBoneName = s === 1 ? 'Clavicle_L' : 'Clavicle_R';
      const uBone: HumanoidBoneName = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gSphere(0.102 * w, 8, 6), [0.026 * w * s, 0.018 * h, 0], [0, 0, -0.26 * s], [1.16, 0.8, 1.08]);
      addDualPart(uBone, 0.72, cBone, 0.28, 'cloth', gBox(0.148 * w, 0.026 * h, 0.165 * w), [0.036 * w * s, -0.042 * h, 0], [0, 0, -0.24 * s]);
    }

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperBucket: 'cloth',
      foreBucket: 'armor',
      handBucket: 'armor',
      thighBucket: 'cloth',
      shinBucket: 'armor',
      footBucket: 'armor',
    });

    // Flared royal-blue gown + front panel + articulated silver hip faulds
    topo.addSkinnedBattleSkirt({ h, w, lengthScale: 1.12, flareScale: 1.18, sides: 10 });
    addPart('Skirt_F', 'cloth', gBox(0.14 * w, 0.42 * h, 0.024), [0, -0.22 * h, 0.06 * w], [-0.14, 0, 0]);
    for (const s of [1, -1] as const) {
      const sk1 = s === 1 ? 'Skirt_L' : 'Skirt_R';
      const sk2 = s === 1 ? 'Skirt_L_2' : 'Skirt_R_2';
      addPart(sk1, 'armor', gBox(0.075 * w, 0.24 * h, 0.22 * w), [0.056 * w * s, -0.12 * h, 0], [0, 0, -0.16 * s]);
      addPart(sk2, 'armor', gBox(0.08 * w, 0.16 * h, 0.23 * w), [0.032 * w * s, -0.04 * h, 0], [0, 0, -0.14 * s]);
    }

    // Detached golden-hilted silver broadsword mounted onto socket weapon_R
    const spRot: [number, number, number] = [Math.PI * 0.34, 0, 0];
    addWeaponPiece('weapon_R', 'leather', gCyl(0.022, 0.024, 0.22, 6, 1), 0x1e3a8a, [0, 0, 0], [Math.PI / 2, 0, 0], undefined, spRot);
    addWeaponPiece('weapon_R', 'armor', gSphere(0.038, 6, 4), 0xf59e0b, [0, 0, -0.125], undefined, undefined, spRot);
    addWeaponPiece('weapon_R', 'armor', gBox(0.25, 0.046, 0.058), 0xf59e0b, [0, 0, 0.11], undefined, undefined, spRot);
    addWeaponPiece('weapon_R', 'trim', new THREE.OctahedronGeometry(0.042, 0), 0xffffff, [0, 0, 0.11], undefined, undefined, spRot);
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.042);
    bladeShape.lineTo(0.86, -0.03);
    bladeShape.lineTo(1.08, 0);
    bladeShape.lineTo(0.86, 0.03);
    bladeShape.lineTo(0, 0.042);
    bladeShape.closePath();
    const sBladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.016, bevelEnabled: false, curveSegments: 3 });
    addWeaponPiece('weapon_R', 'armor', sBladeGeo, 0xf8fafc, [0.008, 0, 0.13], [0, -Math.PI / 2, 0], undefined, spRot);
    rig.sockets.weapon_base_R.position.set(0, -0.06, 0.14);
    rig.sockets.weapon_tip_R.position.set(0, -0.92, 0.64);
  } else if (cls === 'archer') {
    topo.addSculptedHeadAndFace({ h });
    addHairCrown([1.04, 0.96, 1.06]);
    topo.addSkinnedBackHairChain({ h, w, lengthScale: 0.88, widthScale: 1.05, strands: 5 });
    for (const s of [1, -1] as const) {
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        points: [
          { pos: [0.02 * h * s, 0.21 * h, 0.07 * h], rx: 0.048 * h, rz: 0.028 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.056 * h * s, 0.15 * h, 0.132 * h], rx: 0.038 * h, rz: 0.022 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.044 * h * s, 0.095 * h, 0.138 * h], rx: 0.012 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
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
      hipsBucket: 'cloth',
      chestBucket: 'cloth',
      collarBucket: 'cloth',
      includeCollar: true,
    });

    // Dropped hood cowl around shoulders + emerald clasp
    addPart('Chest', 'cloth', gCyl(0.2 * w, 0.27 * w, 0.15 * h, 8, 1), [0, 0.15 * h, -0.02], [0.18, 0, 0], [1.08, 1, 0.96]);
    addPart('Chest', 'cloth', gBox(0.26 * w, 0.09 * h, 0.14 * w), [0, 0.18 * h, -0.13 * w], [0.42, 0, 0]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.038, 0), [0, 0.18 * h, 0.16 * w]);

    // Split emerald-olive ranger cloak
    topo.addSkinnedCloak({ h, w, lengthScale: 1.06, splitCenter: true });

    // Quiver + green-fletched arrows on Back_Mount
    const qRot: [number, number, number] = [0.15, 0, -0.42];
    const qPos: [number, number, number] = [-0.08 * w, 0.04 * h, -0.05];
    const addQuiverPiece = (
      bucket: CharacterMatBucket,
      geo: THREE.BufferGeometry,
      localPos?: [number, number, number]
    ) => {
      applyPartTransform(geo, localPos);
      _pivotPos.set(qPos[0], qPos[1], qPos[2]);
      _pivotEuler.set(qRot[0], qRot[1], qRot[2]);
      _pivotQuat.setFromEuler(_pivotEuler);
      _pivotMat.compose(_pivotPos, _pivotQuat, _pivotScale);
      geo.applyMatrix4(_pivotMat);
      topo.addBoundGeometry(bucket, geo, [{ bone: 'Back_Mount', weight: 1 }], 'Back_Mount', uvOptsFor('Back_Mount', bucket));
    };
    addQuiverPiece('leather', gCyl(0.068, 0.048, 0.46, 7, 1));
    for (const [ax, az] of [[-0.022, 0.01], [0, -0.016], [0.022, 0.012], [-0.012, -0.016]]) {
      addQuiverPiece('leather', gCyl(0.008, 0.008, 0.22, 4, 1), [ax, 0.27, az]);
      addQuiverPiece('trim', gBox(0.014, 0.068, 0.042), [ax, 0.36, az]);
    }

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperBucket: 'cloth',
      foreBucket: 'leather',
      thighBucket: 'cloth',
      shinBucket: 'leather',
      footBucket: 'leather',
      hasBootCuff: true,
      bootCuffBucket: 'leather',
    });

    // Detached Mahogany recurve bow (weapon_L) + arrow (weapon_R)
    const bowCurve = gTube(
      [[0, -0.48, -0.19], [0, -0.35, -0.02], [0, -0.14, 0.17], [0, 0, 0.23], [0, 0.14, 0.17], [0, 0.35, -0.02], [0, 0.48, -0.19]],
      10,
      0.025,
      5
    );
    addWeaponPiece('weapon_L', 'leather', bowCurve, 0x6b4423);
    addWeaponPiece('weapon_L', 'armor', gCyl(0.032, 0.032, 0.16, 6, 1), 0x92400e, [0, 0, 0.23]);
    addWeaponPiece('weapon_L', 'leather', gCyl(0.006, 0.006, 0.94, 4, 1), 0xe2e8f0, [0, 0, -0.185]);
    addWeaponPiece('weapon_L', 'trim', new THREE.OctahedronGeometry(0.036, 0), 0xffffff, [0, 0, 0.26]);

    const arRot: [number, number, number] = [Math.PI * 0.25, 0, 0];
    addWeaponPiece('weapon_R', 'leather', gCyl(0.01, 0.01, 0.66, 5, 1), 0xa16207, [0, 0, 0.22], [Math.PI / 2, 0, 0], undefined, arRot);
    addWeaponPiece('weapon_R', 'armor', gCone(0.036, 0.12, 5, 1), 0xe2e8f0, [0, 0, 0.57], [Math.PI / 2, 0, 0], undefined, arRot);
    addWeaponPiece('weapon_R', 'trim', gBox(0.014, 0.062, 0.09), 0xffffff, [0, 0, -0.08], undefined, undefined, arRot);
    rig.sockets.weapon_base_R.position.set(0, -0.05, 0.12);
    rig.sockets.weapon_tip_R.position.set(0, -0.40, 0.40);
  } else if (cls === 'lancer') {
    topo.addSculptedHeadAndFace({ h });
    addHairCrown([1.02, 0.96, 1.05]);
    for (const [sx, sy, sz, rx, rz] of [
      [0, 0.23 * h, 0.02, -0.45, 0],
      [0.082 * h, 0.21 * h, -0.02, -0.5, -0.46],
      [-0.082 * h, 0.21 * h, -0.02, -0.5, 0.46],
      [0.11 * h, 0.14 * h, -0.06 * h, -0.85, -0.55],
      [-0.11 * h, 0.14 * h, -0.06 * h, -0.85, 0.55],
      [0, 0.18 * h, -0.12 * h, -1.1, 0],
      [0, -0.02 * h, -0.155 * h, 2.75, 0],
    ]) {
      addPart('Head', 'hair', gCone(0.052 * h, 0.185 * h, 5, 1), [sx, sy, sz], [rx, 0, rz]);
    }

    topo.addContouredTorsoAndNeck({
      h,
      w,
      lr,
      hipsBucket: 'armor',
      chestBucket: 'armor',
      collarBucket: 'armor',
      includeCollar: true,
    });
    // Crimson breastplate silhouette + waist belt ring + chest gem
    addPart('Chest', 'armor', gBox(0.29 * w, 0.16 * h, 0.205 * w), [0, 0.115 * h, 0.02]);
    addPart('Spine', 'armor', gBox(0.245 * w, 0.14 * h, 0.185 * w), [0, 0.03 * h, 0.01]);
    addPart('Hips', 'armor', gTorus(0.158 * w, 0.018 * h, 5, 10), [0, 0.08 * h, 0], [Math.PI / 2, 0, 0], [1.04, 0.84, 1]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.036, 0), [0, 0.13 * h, 0.145 * w]);

    for (const s of [1, -1] as const) {
      const cBone: HumanoidBoneName = s === 1 ? 'Clavicle_L' : 'Clavicle_R';
      const uBone: HumanoidBoneName = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
      const sk1 = s === 1 ? 'Skirt_L' : 'Skirt_R';
      const shBone = s === 1 ? 'Shin_L' : 'Shin_R';
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gBox(0.145 * w, 0.1 * h, 0.16 * w), [0.028 * w * s, 0.02 * h, 0], [0, 0, -0.32 * s]);
      addPart(sk1, 'armor', gBox(0.088 * w, 0.22 * h, 0.2 * w), [0.04 * w * s, -0.11 * h, 0], [0, 0, -0.16 * s]);
      addPart(shBone, 'armor', gCone(0.062 * lr, 0.14 * h, 5, 1), [0, -0.02 * h, 0.058 * lr], [0.25, 0, 0]);
    }

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperBucket: 'armor',
      foreBucket: 'armor',
      handBucket: 'armor',
      thighBucket: 'armor',
      shinBucket: 'armor',
      footBucket: 'armor',
      hasBootCuff: true,
      bootCuffBucket: 'armor',
    });

    // Detached crimson-black barbed spear
    const lRot: [number, number, number] = [Math.PI * 0.11, 0, 0];
    addWeaponPiece('weapon_R', 'armor', gCyl(0.024, 0.022, 1.98, 6, 1), 0x2d0a18, [0, 0, 0.25], [Math.PI / 2, 0, 0], undefined, lRot);
    addWeaponPiece('weapon_R', 'armor', gCone(0.095, 0.26, 6, 1), 0xbe123c, [0, 0, 0.86], [Math.PI / 2, 0, 0], undefined, lRot);
    addWeaponPiece('weapon_R', 'armor', gCone(0.078, 0.2, 6, 1), 0xbe123c, [0, 0, 0.68], [Math.PI / 2, 0, 0], undefined, lRot);
    addWeaponPiece('weapon_R', 'armor', gCone(0.088, 0.58, 5, 1), 0xe11d48, [0, 0, 1.27], [Math.PI / 2, 0, 0], undefined, lRot);
    addWeaponPiece('weapon_R', 'trim', gCone(0.042, 0.2, 5, 1), 0xffffff, [0, 0, -0.79], [-Math.PI / 2, 0, 0], undefined, lRot);
    rig.sockets.weapon_base_R.position.set(0, -0.18, 0.55);
    rig.sockets.weapon_tip_R.position.set(0, -0.52, 1.48);
  } else if (cls === 'rider') {
    topo.addSculptedHeadAndFace({ h });
    addHairCrown([1.05, 0.96, 1.05]);

    topo.addFacetedRibbonChain({
      bucket: 'hair',
      boneSpace: 'Head',
      sides: 4,
      points: [
        { pos: [0.02 * h, 0.205 * h, 0.06 * h], rx: 0.052 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
        { pos: [0.048 * h, 0.148 * h, 0.132 * h], rx: 0.038 * h, rz: 0.022 * h, weights: [{ bone: 'Head', weight: 1 }] },
        { pos: [0.066 * h, 0.102 * h, 0.138 * h], rx: 0.012 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
      ],
    });
    topo.addFacetedRibbonChain({
      bucket: 'hair',
      boneSpace: 'Head',
      sides: 4,
      points: [
        { pos: [-0.03 * h, 0.205 * h, 0.06 * h], rx: 0.048 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
        { pos: [-0.068 * h, 0.148 * h, 0.125 * h], rx: 0.034 * h, rz: 0.02 * h, weights: [{ bone: 'Head', weight: 1 }] },
        { pos: [-0.08 * h, 0.095 * h, 0.122 * h], rx: 0.012 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
      ],
    });
    // Open traveling hood framing head from behind/top
    addPart('Head', 'cloth', gSphere(0.185 * h, 10, 8), [0, 0.125 * h, -0.045 * h], [-0.14, 0, 0], [1.08, 1.02, 1.15]);
    addPart('Head', 'cloth', gCone(0.16 * h, 0.22 * h, 6, 1), [0, 0.175 * h, -0.145 * h], [-1.05, 0, 0]);

    topo.addContouredTorsoAndNeck({
      h,
      w,
      lr,
      hipsBucket: 'cloth',
      chestBucket: 'cloth',
      collarBucket: 'cloth',
      includeCollar: true,
    });

    // Hip pouches + pleated khaki overskirt
    for (const s of [1, -1] as const) {
      addPart('Hips', 'leather', gBox(0.082 * w, 0.12 * h, 0.115 * w), [0.175 * w * s, 0, 0.03]);
    }
    topo.addSkinnedBattleSkirt({ h, w, lengthScale: 0.62, flareScale: 0.92, sides: 10, frontSlit: true });

    // Traveling mantle + clasp + cloak + backpack/bedroll
    addPart('Chest', 'cloth', gCyl(0.19 * w, 0.30 * w, 0.16 * h, 8, 1), [0, 0.155 * h, -0.01], undefined, [1.08, 1, 0.94]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.036, 0), [0, 0.175 * h, 0.158 * w]);
    topo.addSkinnedCloak({ h, w, lengthScale: 0.88 });
    addPart('Back_Mount', 'leather', gBox(0.24 * w, 0.24 * h, 0.13 * w), [0, 0.03 * h, -0.05]);
    addPart('Back_Mount', 'cloth', gCyl(0.048 * w, 0.048 * w, 0.28 * w, 7, 1), [0, 0.17 * h, -0.05], [0, 0, Math.PI / 2]);

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperBucket: 'cloth',
      foreBucket: 'armor',
      handBucket: 'leather',
      thighBucket: 'cloth',
      shinBucket: 'armor',
      footBucket: 'leather',
      hasBootCuff: true,
      bootCuffBucket: 'leather',
    });

    // Detached curved silver cutlass
    const cRot: [number, number, number] = [Math.PI * 0.34, 0, 0];
    addWeaponPiece('weapon_R', 'leather', gCyl(0.02, 0.022, 0.2, 6, 1), 0x5c3a21, undefined, [Math.PI / 2, 0, 0], undefined, cRot);
    addWeaponPiece('weapon_R', 'armor', gTorus(0.085, 0.016, 5, 8, Math.PI), 0xd97706, [0, 0, 0.06], [0, Math.PI / 2, 0], undefined, cRot);
    addWeaponPiece('weapon_R', 'trim', new THREE.OctahedronGeometry(0.036, 0), 0xffffff, [0, 0, -0.11], undefined, undefined, cRot);
    const cShape = new THREE.Shape();
    cShape.moveTo(0, -0.032);
    cShape.quadraticCurveTo(0.45, -0.05, 0.78, 0.09);
    cShape.quadraticCurveTo(0.42, 0.024, 0, 0.032);
    cShape.closePath();
    const cGeo = new THREE.ExtrudeGeometry(cShape, { depth: 0.015, bevelEnabled: false, curveSegments: 4 });
    addWeaponPiece('weapon_R', 'armor', cGeo, 0xe2e8f0, [0.008, 0, 0.1], [0, -Math.PI / 2, 0], undefined, cRot);
    rig.sockets.weapon_base_R.position.set(0, -0.05, 0.10);
    rig.sockets.weapon_tip_R.position.set(0, -0.74, 0.52);
  } else if (cls === 'caster') {
    topo.addSculptedHeadAndFace({ h });
    addHairCrown([1.04, 0.98, 1.07]);
    topo.addSkinnedBackHairChain({ h, w, lengthScale: 0.96, widthScale: 1.08, strands: 5 });

    for (const s of [1, -1] as const) {
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        points: [
          { pos: [0.022 * h * s, 0.21 * h, 0.065 * h], rx: 0.048 * h, rz: 0.028 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.052 * h * s, 0.15 * h, 0.132 * h], rx: 0.038 * h, rz: 0.02 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.062 * h * s, 0.092 * h, 0.138 * h], rx: 0.012 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        points: [
          { pos: [0.115 * h * s, 0.14 * h, 0.05 * h], rx: 0.036 * h, rz: 0.026 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.122 * h * s, 0.01 * h, 0.065 * h], rx: 0.028 * h, rz: 0.02 * h, weights: [{ bone: 'Head', weight: 0.7 }, { bone: 'Hair_B_1', weight: 0.3 }] },
          { pos: [0.11 * h * s, -0.14 * h, 0.068 * h], rx: 0.01 * h, rz: 0.008 * h, weights: [{ bone: 'Hair_B_1', weight: 0.6 }, { bone: 'Hair_B_2', weight: 0.4 }] },
        ],
      });
    }

    topo.addContouredTorsoAndNeck({
      h,
      w,
      lr,
      hipsBucket: 'cloth',
      chestBucket: 'cloth',
      collarBucket: 'armor',
      includeCollar: true,
    });
    // Shoulder mantle + waist trim ring + chest gem
    addPart('Chest', 'cloth', gCyl(0.185 * w, 0.31 * w, 0.15 * h, 8, 1), [0, 0.16 * h, 0], undefined, [1.08, 1, 0.9]);
    addPart('Hips', 'armor', gTorus(0.16 * w, 0.018 * h, 5, 10), [0, 0.06 * h, 0], [Math.PI / 2, 0, 0], [1.04, 0.85, 1]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.044, 0), [0, 0.16 * h, 0.158 * w]);

    // Open-front plum-violet robe skirt + bell sleeve trim rings
    topo.addSkinnedBattleSkirt({ h, w, lengthScale: 1.34, flareScale: 1.15, sides: 10, frontSlit: true });
    for (const s of [1, -1] as const) {
      addPart(s === 1 ? 'Forearm_L' : 'Forearm_R', 'armor', gTorus(0.125 * lr, 0.018 * h, 5, 8), [0, -0.235 * h, 0], [Math.PI / 2, 0, 0]);
    }

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperBucket: 'cloth',
      foreBucket: 'cloth',
      thighBucket: 'cloth',
      shinBucket: 'cloth',
      footBucket: 'leather',
      bellSleeves: true,
    });

    // Detached dark-wood mage staff with golden curved prongs + animated amethyst crystal
    addWeaponPiece('weapon_R', 'leather', gCyl(0.022, 0.017, 1.78 * h, 6, 1), 0x3b2314, [0, 0, 0.02 * h], [Math.PI / 2, 0, 0]);
    addWeaponPiece('weapon_R', 'armor', gTorus(0.15 * h, 0.024 * h, 5, 10, Math.PI * 1.48), 0xf59e0b, [0, 0, 0.96 * h], [0, Math.PI / 2, Math.PI * 0.28]);
    addWeaponPiece('weapon_R', 'armor', gCone(0.03, 0.13, 5, 1), 0xf59e0b, [0, 0, -0.88 * h], [-Math.PI / 2, 0, 0]);
    addWeaponPiece('staff_crystal', 'trim', new THREE.OctahedronGeometry(0.12 * h, 0), 0xffffff, undefined, undefined, [0.85, 1.32, 0.85]);
    rig.sockets.weapon_base_R.position.set(0, 0, 0.35 * h);
    rig.sockets.weapon_tip_R.position.set(0, 0, 1.05 * h);
  } else if (cls === 'assassin') {
    topo.addSculptedHeadAndFace({ h });
    addHairCrown([1.0, 0.94, 1.0]);
    for (const s of [1, -1] as const) {
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        points: [
          { pos: [0.022 * h * s, 0.2 * h, 0.068 * h], rx: 0.044 * h, rz: 0.024 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.056 * h * s, 0.145 * h, 0.132 * h], rx: 0.034 * h, rz: 0.018 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.064 * h * s, 0.088 * h, 0.136 * h], rx: 0.01 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        points: [
          { pos: [0.108 * h * s, 0.125 * h, 0.058 * h], rx: 0.03 * h, rz: 0.02 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.112 * h * s, 0.035 * h, 0.072 * h], rx: 0.022 * h, rz: 0.016 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.098 * h * s, -0.05 * h, 0.07 * h], rx: 0.009 * h, rz: 0.007 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
    }
    // Charcoal pointed hood framing open face
    addPart('Head', 'cloth', gSphere(0.188 * h, 10, 8), [0, 0.13 * h, -0.042 * h], [-0.12, 0, 0], [1.08, 1.05, 1.18]);
    addPart('Head', 'cloth', gCone(0.175 * h, 0.25 * h, 6, 1), [0, 0.195 * h, -0.135 * h], [-0.95, 0, 0]);

    topo.addContouredTorsoAndNeck({
      h,
      w,
      lr,
      hipsBucket: 'cloth',
      chestBucket: 'leather',
      collarBucket: 'cloth',
      includeCollar: true,
    });
    // Hip pouches + wide shoulder cape + cloak + long split coat skirt
    for (const s of [1, -1] as const) {
      addPart('Hips', 'leather', gBox(0.072 * w, 0.11 * h, 0.1 * w), [0.17 * w * s, -0.01 * h, 0.03]);
    }
    addPart('Chest', 'cloth', gCyl(0.185 * w, 0.30 * w, 0.16 * h, 8, 1), [0, 0.155 * h, 0], [0.06, 0, -0.04], [1.06, 1, 0.92]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.035, 0), [0.075 * w, 0.165 * h, 0.145 * w]);

    topo.addSkinnedCloak({ h, w, lengthScale: 1.05, widthScale: 1.06 });
    topo.addSkinnedBattleSkirt({ h, w, lengthScale: 1.48, flareScale: 1.12, sides: 10, frontSlit: true });

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperBucket: 'cloth',
      foreBucket: 'leather',
      handBucket: 'leather',
      thighBucket: 'cloth',
      shinBucket: 'leather',
      footBucket: 'leather',
    });

    // Twin detached reverse-grip curved dirks (weapon_R & weapon_L)
    for (const socketTarget of ['weapon_R', 'weapon_L'] as const) {
      const dRot: [number, number, number] = [-Math.PI * 0.12, 0, 0];
      addWeaponPiece(socketTarget, 'leather', gCyl(0.017, 0.017, 0.17, 6, 1), 0x0f172a, undefined, [Math.PI / 2, 0, 0], undefined, dRot);
      addWeaponPiece(socketTarget, 'armor', gBox(0.11, 0.025, 0.03), 0xcbd5e1, [0, 0, -0.07], undefined, undefined, dRot);
      addWeaponPiece(socketTarget, 'trim', gTorus(0.03, 0.007, 5, 8), 0xffffff, [0, 0, 0.09], undefined, undefined, dRot);
      const dShape = new THREE.Shape();
      dShape.moveTo(0, -0.025);
      dShape.quadraticCurveTo(-0.27, -0.04, -0.5, 0.06);
      dShape.quadraticCurveTo(-0.22, 0.014, 0, 0.025);
      dShape.closePath();
      const dGeo = new THREE.ExtrudeGeometry(dShape, { depth: 0.013, bevelEnabled: false, curveSegments: 4 });
      addWeaponPiece(socketTarget, 'armor', dGeo, 0xe2e8f0, [0.006, 0, -0.08], [0, -Math.PI / 2, 0], undefined, dRot);
    }
    rig.sockets.weapon_base_R.position.set(0, 0.02, -0.08);
    rig.sockets.weapon_tip_R.position.set(0, 0.22, -0.54);
  } else {
    // BERSERKER
    topo.addSculptedHeadAndFace({ h });
    addHairCrown([1.08, 0.96, 1.08]);
    topo.addSkinnedBackHairChain({ h, w, lengthScale: 1.15, widthScale: 1.38, strands: 6 });

    for (const s of [1, -1] as const) {
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        points: [
          { pos: [0.025 * h * s, 0.21 * h, 0.06 * h], rx: 0.046 * h, rz: 0.028 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.065 * h * s, 0.145 * h, 0.132 * h], rx: 0.036 * h, rz: 0.022 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.075 * h * s, 0.085 * h, 0.138 * h], rx: 0.012 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        points: [
          { pos: [0.125 * h * s, 0.13 * h, 0.03 * h], rx: 0.042 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.145 * h * s, 0.01 * h, 0.045 * h], rx: 0.032 * h, rz: 0.024 * h, weights: [{ bone: 'Head', weight: 0.7 }, { bone: 'Hair_B_1', weight: 0.3 }] },
          { pos: [0.13 * h * s, -0.12 * h, 0.04 * h], rx: 0.012 * h, rz: 0.01 * h, weights: [{ bone: 'Hair_B_1', weight: 0.6 }, { bone: 'Hair_B_2', weight: 0.4 }] },
        ],
      });
    }

    topo.addContouredTorsoAndNeck({
      h,
      w,
      lr,
      hipsBucket: 'leather',
      chestBucket: 'skin',
    });
    addPart('Chest', 'armor', gCyl(0.068 * w, 0.068 * w, 0.03 * w, 8, 1), [0, 0.08 * h, 0.145 * w], [Math.PI / 2, 0, 0]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.044, 0), [0, 0.08 * h, 0.16 * w]);

    // Huge spiked pauldrons & bracer spikes
    for (const s of [1, -1] as const) {
      const cBone: HumanoidBoneName = s === 1 ? 'Clavicle_L' : 'Clavicle_R';
      const uBone: HumanoidBoneName = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
      const fBone: HumanoidBoneName = s === 1 ? 'Forearm_L' : 'Forearm_R';
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gSphere(0.13 * w, 8, 6), [0.038 * w * s, 0.02 * h, 0], undefined, [1.16, 0.86, 1.1]);
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gCone(0.038 * w, 0.16 * h, 5, 1), [0.125 * w * s, 0.1 * h, 0], [0, 0, -0.78 * s]);
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gCone(0.036 * w, 0.15 * h, 5, 1), [0.058 * w * s, 0.14 * h, 0.048], [0.35, 0, -0.35 * s]);
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gCone(0.036 * w, 0.15 * h, 5, 1), [0.058 * w * s, 0.14 * h, -0.048], [-0.35, 0, -0.35 * s]);
      addPart(fBone, 'armor', gCone(0.026 * w, 0.105 * h, 5, 1), [0.068 * lr * s, -0.1 * h, 0], [0, 0, -1.2 * s]);
      addPart(fBone, 'armor', gCone(0.026 * w, 0.105 * h, 5, 1), [0.068 * lr * s, -0.175 * h, 0], [0, 0, -1.2 * s]);
    }

    // Battle kilt + loin panel
    topo.addSkinnedBattleSkirt({ h, w, lengthScale: 0.78, flareScale: 1.06, sides: 10, frontSlit: true });
    addPart('Skirt_F', 'leather', gBox(0.14 * w, 0.34 * h, 0.045), [0, -0.17 * h, 0.02 * w], [-0.1, 0, 0]);

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperBucket: 'skin',
      foreBucket: 'armor',
      handBucket: 'skin',
      thighBucket: 'skin',
      shinBucket: 'armor',
      footBucket: 'leather',
    });

    // Detached colossal double-crescent iron battleaxe
    const aRot: [number, number, number] = [Math.PI * 0.28, 0.22, 0];
    addWeaponPiece('weapon_R', 'leather', gCyl(0.034, 0.03, 1.42, 6, 1), 0x3b2314, [0, 0, 0.28], [Math.PI / 2, 0, 0], undefined, aRot);
    const axeShape = new THREE.Shape();
    axeShape.moveTo(0, -0.15);
    axeShape.lineTo(0.47, -0.38);
    axeShape.lineTo(0.62, 0);
    axeShape.lineTo(0.45, 0.39);
    axeShape.lineTo(0, 0.15);
    axeShape.closePath();
    const axeGeo = new THREE.ExtrudeGeometry(axeShape, { depth: 0.042, bevelEnabled: false, curveSegments: 3 });
    addWeaponPiece('weapon_R', 'armor', axeGeo, 0x64748b, [0.021, 0, 0.7], [0, -Math.PI / 2, 0], undefined, aRot);
    addWeaponPiece('weapon_R', 'armor', gCone(0.068, 0.28, 5, 1), 0x475569, [0, 0.16, 0.7], undefined, undefined, aRot);
    addWeaponPiece('weapon_R', 'armor', gCone(0.068, 0.24, 5, 1), 0x475569, [0, -0.16, 0.7], [Math.PI, 0, 0], undefined, aRot);
    addWeaponPiece('weapon_R', 'trim', new THREE.OctahedronGeometry(0.065, 0), 0xffffff, [0, 0, 0.7], undefined, undefined, aRot);
    rig.sockets.weapon_base_R.position.set(0, -0.16, 0.28);
    rig.sockets.weapon_tip_R.position.set(0, -0.82, 0.68);
  }

  const finalized = topo.finalizeToRig(palette, registry, elementalTrimMat, bodyMat);
  const parts = [...finalized.parts];

  // Attach detached socketed weapon meshes onto weapon_R / weapon_L / Staff_Crystal
  const socketTargets: Record<WeaponSocketTarget, THREE.Object3D> = {
    weapon_R: rig.sockets.weapon_R,
    weapon_L: rig.sockets.weapon_L,
    staff_crystal: rig.bones.Staff_Crystal,
  };

  for (const targetKey of ['weapon_R', 'weapon_L', 'staff_crystal'] as const) {
    const targetObj = socketTargets[targetKey];
    const pieces = weaponPieces.filter((p) => p.target === targetKey);
    if (pieces.length === 0 || !targetObj) continue;

    for (const bucket of ['armor', 'leather', 'trim'] as const) {
      const bucketPieces = pieces.filter((p) => p.bucket === bucket);
      if (bucketPieces.length === 0) continue;

      const prepped: THREE.BufferGeometry[] = [];
      for (const piece of bucketPieces) {
        if (!piece.geo.attributes.normal) piece.geo.computeVertexNormals();
        if (bucket === 'trim') {
          const ni = piece.geo.index ? piece.geo.toNonIndexed() : piece.geo;
          if (ni !== piece.geo) piece.geo.dispose();
          if (ni.attributes.uv) ni.deleteAttribute('uv');
          if (ni.attributes.color) ni.deleteAttribute('color');
          if (ni.attributes.tangent) ni.deleteAttribute('tangent');
          prepped.push(ni);
        } else {
          const colored = colorizeGeometry(piece.geo, piece.hex, 0.012, undefined, 0);
          const ni = colored.index ? colored.toNonIndexed() : colored;
          if (ni !== colored) colored.dispose();
          if (ni.attributes.uv) ni.deleteAttribute('uv');
          if (ni.attributes.tangent) ni.deleteAttribute('tangent');
          prepped.push(ni);
        }
      }

      const merged = mergeGeometries(prepped, false);
      for (const g of prepped) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      registry.trackGeo(merged);

      const mat =
        bucket === 'trim'
          ? elementalTrimMat
          : bucket === 'leather'
          ? palette.charLeather
          : cls === 'lancer'
          ? palette.charLancerArmor
          : palette.charArmor;

      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = bucket !== 'trim';
      mesh.receiveShadow = bucket !== 'trim';
      targetObj.add(mesh);
      if (bucket !== 'trim') {
        parts.push({ mesh, defaultMat: mat });
      }
    }
  }

  applyRigRestPose(rig);
  rig.root.scale.setScalar(WORLD_RIG_SCALE);
  const totalTriangles = countObjectTriangles(rig.root);

  return {
    parts,
    bodyMesh: finalized.bodyMesh,
    bodyMat,
    skinId,
    qualityTier,
    textureKey: texBundle.key,
    totalTriangles,
  };
}
