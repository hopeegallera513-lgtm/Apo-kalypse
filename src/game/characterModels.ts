import * as THREE from 'three';
import { applyRigRestPose, CharacterRig, CLASS_RIG_PROPORTIONS, HumanoidBoneName } from './characterRig';
import { CharacterMatBucket, CharacterTopologyBuilder } from './characterTopology';
import { ServantClass } from './loadout';
import { MaterialPalette, ResourceRegistry } from './materials';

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
const gSphere = (r: number, ws = 14, hs = 10) => new THREE.SphereGeometry(r, ws, hs);
const gCyl = (rt: number, rb: number, h: number, radial = 10, heightSegs = 1, open = false, ts = 0, tl = Math.PI * 2) =>
  new THREE.CylinderGeometry(rt, rb, h, radial, heightSegs, open, ts, tl);
const gCone = (r: number, h: number, radial = 8, heightSegs = 1) => new THREE.ConeGeometry(r, h, radial, heightSegs);
const gTorus = (r: number, tube: number, radialSegs = 6, tubularSegs = 12, arc = Math.PI * 2) =>
  new THREE.TorusGeometry(r, tube, radialSegs, tubularSegs, arc);
const gTube = (pts: Array<[number, number, number]>, tubularSegs = 12, radius = 0.024, radialSegs = 6) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z))),
    tubularSegs,
    radius,
    radialSegs,
    false
  );

export interface BuiltServantMesh {
  parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
  totalTriangles: number;
}

/**
 * Builds sprite-sheet-faithful stylized 3D models & weapons for all 7 servant classes
 * bound to the multi-segment humanoid skeleton. Used by both local player & remote avatars.
 */
export function buildServantClassMesh(
  cls: ServantClass,
  rig: CharacterRig,
  palette: MaterialPalette,
  registry: ResourceRegistry,
  elementalTrimMat: THREE.Material
): BuiltServantMesh {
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
    jitter = 0.024
  ) => {
    applyPartTransform(geo, pos, rot, scale);
    topo.addBoundGeometry(bucket, geo, hex, [{ bone: boneName, weight: 1 }], boneName, jitter);
  };

  const addDualPart = (
    boneA: HumanoidBoneName,
    weightA: number,
    boneB: HumanoidBoneName,
    weightB: number,
    bucket: CharacterMatBucket,
    geo: THREE.BufferGeometry,
    hex: number,
    pos?: [number, number, number],
    rot?: [number, number, number],
    scale?: [number, number, number],
    jitter = 0.024
  ) => {
    applyPartTransform(geo, pos, rot, scale);
    topo.addBoundGeometry(
      bucket,
      geo,
      hex,
      [
        { bone: boneA, weight: weightA },
        { bone: boneB, weight: weightB },
      ],
      boneA,
      jitter
    );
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
    jitter = 0.024
  ) => {
    applyPartTransform(geo, localPos, localRot, localScale);
    _pivotPos.set(pivotPos[0], pivotPos[1], pivotPos[2]);
    _pivotEuler.set(pivotRot[0], pivotRot[1], pivotRot[2]);
    _pivotQuat.setFromEuler(_pivotEuler);
    _pivotMat.compose(_pivotPos, _pivotQuat, _pivotScale);
    geo.applyMatrix4(_pivotMat);
    topo.addBoundGeometry(bucket, geo, hex, [{ bone: boneName, weight: 1 }], boneName, jitter);
  };

  const addHairCrown = (hex: number, scaleVec: [number, number, number] = [1.05, 0.95, 1.07]) => {
    const cap = gSphere(0.156 * h, 16, 12);
    cap.scale(scaleVec[0], scaleVec[1], scaleVec[2]);
    cap.translate(0, 0.118 * h, -0.014 * h);
    topo.addBoundGeometry('hair', cap, hex, [{ bone: 'Head', weight: 1 }], 'Head', 0.0);
  };

  if (cls === 'saber') {
    // SABER (IMG_1389): Blonde knightess, braided chignon bun + royal-blue ribbon, silver cuirass/pauldrons/faulds, royal-blue gown + white ruffled petticoat, golden broadsword
    topo.addSculptedHeadAndFace({ h, skinHex: 0xfce1cc, irisHex: 0x10b981, browHex: 0xc28a24 });
    addHairCrown(0xf5cf47, [1.05, 0.96, 1.07]);

    // Parted golden bangs + cheek locks + ahoge
    for (const s of [1, -1] as const) {
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0xfde047,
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
        hex: 0xf5cf47,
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
      hex: 0xfde047,
      points: [
        { pos: [0, 0.23 * h, 0.02 * h], rx: 0.02 * h, rz: 0.016 * h, weights: [{ bone: 'Head', weight: 1 }] },
        { pos: [0.032 * h, 0.32 * h, 0.038 * h], rx: 0.014 * h, rz: 0.012 * h, weights: [{ bone: 'Head', weight: 1 }] },
        { pos: [0.088 * h, 0.295 * h, 0.055 * h], rx: 0.005 * h, rz: 0.005 * h, weights: [{ bone: 'Head', weight: 1 }] },
      ],
    });
    // Braided chignon bun + flowing royal-blue ribbon tails
    addPart('Head', 'hair', gSphere(0.084 * h, 8, 6), 0xeab308, [0, 0.095 * h, -0.172 * h]);
    addPart('Head', 'cloth', gTorus(0.072 * h, 0.018 * h, 5, 10), 0x1d4ed8, [0, 0.095 * h, -0.142 * h]);
    addPart('Head', 'cloth', gBox(0.145 * h, 0.048 * h, 0.024 * h), 0x1d4ed8, [0, 0.085 * h, -0.148 * h]);
    topo.addSkinnedBackHairChain({ h, w, hex: 0x1d4ed8, lengthScale: 0.62, widthScale: 0.45, strands: 2, bucket: 'cloth' });

    topo.addContouredTorsoAndNeck({
      h,
      w,
      lr,
      skinHex: 0xfce1cc,
      hipsHex: 0x1e3a8a,
      hipsBucket: 'cloth',
      chestHex: 0x1e3a8a,
      chestBucket: 'cloth',
      collarHex: 0xf8fafc,
      collarBucket: 'cloth',
    });

    // Silver-steel cuirass + gold filigree crest + royal waist sash
    addPart('Chest', 'armor', gCyl(0.192 * w, 0.156 * w, 0.24 * h, 10, 2), 0xe2e8f0, [0, 0.075 * h, 0.015], undefined, [1.08, 1, 0.78]);
    addPart('Chest', 'armor', gBox(0.115 * w, 0.19 * h, 0.044 * w), 0xf59e0b, [0, 0.08 * h, 0.142 * w]);
    addPart('Chest', 'cloth', gBox(0.14 * w, 0.055 * h, 0.18 * w), 0xf8fafc, [0, 0.205 * h, 0.02 * w]);
    addPart('Spine', 'armor', gBox(0.27 * w, 0.055 * h, 0.21 * w), 0xcbd5e1, [0, 0.02 * h, 0]);
    addPart('Hips', 'armor', gTorus(0.168 * w, 0.022 * h, 5, 12), 0xf59e0b, [0, 0.085 * h, 0], [Math.PI / 2, 0, 0], [1.06, 0.84, 1]);

    // Multi-tier silver pauldrons with royal-blue trim
    for (const s of [1, -1] as const) {
      const cBone: HumanoidBoneName = s === 1 ? 'Clavicle_L' : 'Clavicle_R';
      const uBone: HumanoidBoneName = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gSphere(0.102 * w, 8, 6), 0xe2e8f0, [0.026 * w * s, 0.018 * h, 0], [0, 0, -0.26 * s], [1.16, 0.8, 1.08]);
      addDualPart(uBone, 0.72, cBone, 0.28, 'cloth', gBox(0.148 * w, 0.026 * h, 0.165 * w), 0x1d4ed8, [0.036 * w * s, -0.042 * h, 0], [0, 0, -0.24 * s]);
    }

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperHex: 0xf8fafc,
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

    // Flared royal-blue gown + white ruffled petticoat hem + articulated silver hip faulds
    topo.addSkinnedBattleSkirt({ h, w, hex: 0x1d4ed8, hemHex: 0xf8fafc, lengthScale: 1.12, flareScale: 1.18, sides: 14 });
    addPart('Skirt_F', 'cloth', gBox(0.14 * w, 0.42 * h, 0.024), 0xf8fafc, [0, -0.22 * h, 0.06 * w], [-0.14, 0, 0]);
    for (const s of [1, -1] as const) {
      const sk1 = s === 1 ? 'Skirt_L' : 'Skirt_R';
      const sk2 = s === 1 ? 'Skirt_L_2' : 'Skirt_R_2';
      addPart(sk1, 'armor', gBox(0.075 * w, 0.24 * h, 0.22 * w), 0xe2e8f0, [0.056 * w * s, -0.12 * h, 0], [0, 0, -0.16 * s]);
      addPart(sk2, 'armor', gBox(0.08 * w, 0.16 * h, 0.23 * w), 0xf59e0b, [0.032 * w * s, -0.04 * h, 0], [0, 0, -0.14 * s]);
    }

    // Golden-hilted silver broadsword
    const spRot: [number, number, number] = [Math.PI * 0.34, 0, 0];
    addPivotPart('Weapon_R', [0, 0, 0], spRot, 'leather', gCyl(0.022, 0.024, 0.22, 6, 1), 0x1e3a8a, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], spRot, 'armor', gSphere(0.038, 6, 4), 0xf59e0b, [0, 0, -0.125]);
    addPivotPart('Weapon_R', [0, 0, 0], spRot, 'armor', gBox(0.25, 0.046, 0.058), 0xf59e0b, [0, 0, 0.11]);
    addPivotPart('Weapon_R', [0, 0, 0], spRot, 'trim', new THREE.OctahedronGeometry(0.042, 0), 0xffffff, [0, 0, 0.11]);
    const bladeShape = new THREE.Shape();
    bladeShape.moveTo(0, -0.042);
    bladeShape.lineTo(0.86, -0.03);
    bladeShape.lineTo(1.08, 0);
    bladeShape.lineTo(0.86, 0.03);
    bladeShape.lineTo(0, 0.042);
    bladeShape.closePath();
    const sBladeGeo = new THREE.ExtrudeGeometry(bladeShape, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.007, bevelSize: 0.007, bevelSegments: 1 });
    addPivotPart('Weapon_R', [0, 0, 0], spRot, 'armor', sBladeGeo, 0xf8fafc, [0.008, 0, 0.13], [0, -Math.PI / 2, 0]);
    rig.sockets.weapon_base_R.position.set(0, -0.06, 0.14);
    rig.sockets.weapon_tip_R.position.set(0, -0.92, 0.64);
  } else if (cls === 'archer') {
    // ARCHER (IMG_1392): Hood DOWN forest-green cowl & split emerald cloak, shoulder-length brunette hair, olive quilted tunic + cross-chest strap, quiver w/ green fletching, brown recurve bow
    topo.addSculptedHeadAndFace({ h, skinHex: 0xf3cbb0, irisHex: 0x65a30d, browHex: 0x5c3a21 });
    addHairCrown(0x6b4423, [1.04, 0.96, 1.06]);
    topo.addSkinnedBackHairChain({ h, w, hex: 0x5c3a21, lengthScale: 0.88, widthScale: 1.05, strands: 5 });
    for (const s of [1, -1] as const) {
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0x5c3a21,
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
      hipsHex: 0x365314,
      hipsBucket: 'cloth',
      chestHex: 0x3f6212,
      chestBucket: 'cloth',
      collarHex: 0x2d4a2b,
      collarBucket: 'cloth',
    });

    // Dropped hood cowl around shoulders + brown leather strap/belt + emerald clasp
    addPart('Chest', 'cloth', gCyl(0.2 * w, 0.27 * w, 0.15 * h, 8, 1), 0x2d4a2b, [0, 0.15 * h, -0.02], [0.18, 0, 0], [1.08, 1, 0.96]);
    addPart('Chest', 'cloth', gBox(0.26 * w, 0.09 * h, 0.14 * w), 0x223b20, [0, 0.18 * h, -0.13 * w], [0.42, 0, 0]);
    addPart('Chest', 'leather', gBox(0.31 * w, 0.05 * h, 0.21 * w), 0x4a2c18, [0, -0.07 * h, 0.005]);
    addPart('Chest', 'leather', gBox(0.058 * w, 0.28 * h, 0.21 * w), 0x5c3a21, [0.035 * w, 0.06 * h, 0.01], [0, 0, 0.42]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.038, 0), 0xffffff, [0, 0.18 * h, 0.16 * w]);

    // Split emerald-olive ranger cloak
    topo.addSkinnedCloak({ h, w, hex: 0x2d4a2b, trimHex: 0x365314, lengthScale: 1.06, splitCenter: true });

    // Quiver + green-fletched arrows on Back_Mount
    const qRot: [number, number, number] = [0.15, 0, -0.42];
    const qPos: [number, number, number] = [-0.08 * w, 0.04 * h, -0.05];
    addPivotPart('Back_Mount', qPos, qRot, 'leather', gCyl(0.068, 0.048, 0.46, 7, 1), 0x4a2c18);
    for (const [ax, az] of [[-0.022, 0.01], [0, -0.016], [0.022, 0.012], [-0.012, -0.016]]) {
      addPivotPart('Back_Mount', qPos, qRot, 'leather', gCyl(0.008, 0.008, 0.22, 5, 1), 0xd97706, [ax, 0.27, az]);
      addPivotPart('Back_Mount', qPos, qRot, 'trim', gBox(0.014, 0.068, 0.042), 0xffffff, [ax, 0.36, az]);
    }

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperHex: 0x3f6212,
      upperBucket: 'cloth',
      foreHex: 0x4a2c18,
      foreBucket: 'leather',
      handHex: 0xf3cbb0,
      thighHex: 0x2a3324,
      thighBucket: 'cloth',
      shinHex: 0x4a2c18,
      shinBucket: 'leather',
      footHex: 0x3e2723,
      footBucket: 'leather',
      bootCuffHex: 0x6b4423,
      bootCuffBucket: 'leather',
    });

    // Mahogany recurve bow + arrow
    const bowCurve = gTube(
      [[0, -0.48, -0.19], [0, -0.35, -0.02], [0, -0.14, 0.17], [0, 0, 0.23], [0, 0.14, 0.17], [0, 0.35, -0.02], [0, 0.48, -0.19]],
      14,
      0.025,
      6
    );
    addPart('Weapon_L', 'leather', bowCurve, 0x6b4423);
    addPart('Weapon_L', 'armor', gCyl(0.032, 0.032, 0.16, 6, 1), 0x92400e, [0, 0, 0.23]);
    addPart('Weapon_L', 'cloth', gCyl(0.006, 0.006, 0.94, 5, 1), 0xe2e8f0, [0, 0, -0.185]);
    addPart('Weapon_L', 'trim', new THREE.OctahedronGeometry(0.036, 0), 0xffffff, [0, 0, 0.26]);

    const arRot: [number, number, number] = [Math.PI * 0.25, 0, 0];
    addPivotPart('Weapon_R', [0, 0, 0], arRot, 'leather', gCyl(0.01, 0.01, 0.66, 5, 1), 0xa16207, [0, 0, 0.22], [Math.PI / 2, 0, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], arRot, 'armor', gCone(0.036, 0.12, 5, 1), 0xe2e8f0, [0, 0, 0.57], [Math.PI / 2, 0, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], arRot, 'trim', gBox(0.014, 0.062, 0.09), 0xffffff, [0, 0, -0.08]);
    rig.sockets.weapon_base_R.position.set(0, -0.05, 0.12);
    rig.sockets.weapon_tip_R.position.set(0, -0.40, 0.40);
  } else if (cls === 'lancer') {
    // LANCER (IMG_1391): Short spiky cobalt hair, form-fitting crimson-burgundy bodysuit with crisp gold filigree trim lines, crimson hip tassets, crimson-black barbed demonic spear
    topo.addSculptedHeadAndFace({ h, skinHex: 0xf3cbb0, irisHex: 0xdc2626, browHex: 0x1e40af, sternBrow: true });
    addHairCrown(0x1e3a8a, [1.02, 0.96, 1.05]);
    for (const [sx, sy, sz, rx, rz] of [
      [0, 0.23 * h, 0.02, -0.45, 0],
      [0.082 * h, 0.21 * h, -0.02, -0.5, -0.46],
      [-0.082 * h, 0.21 * h, -0.02, -0.5, 0.46],
      [0.11 * h, 0.14 * h, -0.06 * h, -0.85, -0.55],
      [-0.11 * h, 0.14 * h, -0.06 * h, -0.85, 0.55],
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
      hipsHex: 0x580c24,
      hipsBucket: 'armor',
      chestHex: 0x881337,
      chestBucket: 'armor',
      collarHex: 0xf59e0b,
      collarBucket: 'armor',
    });
    // Crimson breastplate + gold filigree chevron & waist belt trim
    addPart('Chest', 'armor', gBox(0.29 * w, 0.16 * h, 0.205 * w), 0x9f1239, [0, 0.115 * h, 0.02]);
    addPart('Chest', 'armor', gBox(0.26 * w, 0.032 * h, 0.215 * w), 0xf59e0b, [0, 0.19 * h, 0.018]);
    addPart('Chest', 'armor', gBox(0.042 * w, 0.18 * h, 0.218 * w), 0xf59e0b, [0.06 * w, 0.09 * h, 0.02], [0, 0, 0.35]);
    addPart('Chest', 'armor', gBox(0.042 * w, 0.18 * h, 0.218 * w), 0xf59e0b, [-0.06 * w, 0.09 * h, 0.02], [0, 0, -0.35]);
    addPart('Spine', 'armor', gBox(0.245 * w, 0.14 * h, 0.185 * w), 0x6b0f2b, [0, 0.03 * h, 0.01]);
    addPart('Hips', 'armor', gTorus(0.158 * w, 0.018 * h, 5, 10), 0xf59e0b, [0, 0.08 * h, 0], [Math.PI / 2, 0, 0], [1.04, 0.84, 1]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.036, 0), 0xffffff, [0, 0.13 * h, 0.145 * w]);

    for (const s of [1, -1] as const) {
      const cBone: HumanoidBoneName = s === 1 ? 'Clavicle_L' : 'Clavicle_R';
      const uBone: HumanoidBoneName = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
      const sk1 = s === 1 ? 'Skirt_L' : 'Skirt_R';
      const sk2 = s === 1 ? 'Skirt_L_2' : 'Skirt_R_2';
      const shBone = s === 1 ? 'Shin_L' : 'Shin_R';
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gBox(0.145 * w, 0.1 * h, 0.16 * w), 0x9f1239, [0.028 * w * s, 0.02 * h, 0], [0, 0, -0.32 * s]);
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gBox(0.15 * w, 0.024 * h, 0.168 * w), 0xf59e0b, [0.032 * w * s, -0.02 * h, 0], [0, 0, -0.32 * s]);
      addPart(sk1, 'armor', gBox(0.088 * w, 0.22 * h, 0.2 * w), 0x9f1239, [0.04 * w * s, -0.11 * h, 0], [0, 0, -0.16 * s]);
      addPart(sk2, 'armor', gBox(0.092 * w, 0.08 * h, 0.21 * w), 0xf59e0b, [0.022 * w * s, -0.02 * h, 0], [0, 0, -0.14 * s]);
      addPart(shBone, 'armor', gCone(0.062 * lr, 0.14 * h, 5, 1), 0xbe123c, [0, -0.02 * h, 0.058 * lr], [0.25, 0, 0]);
    }

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperHex: 0x7f1d1d,
      upperBucket: 'armor',
      foreHex: 0x9f1239,
      foreBucket: 'armor',
      handHex: 0x4c0519,
      handBucket: 'armor',
      thighHex: 0x7f1d1d,
      thighBucket: 'armor',
      shinHex: 0x9f1239,
      shinBucket: 'armor',
      footHex: 0x4c0519,
      footBucket: 'armor',
      soleHex: 0x1e293b,
    });

    // Long crimson-black demonic barbed spear
    const lRot: [number, number, number] = [Math.PI * 0.11, 0, 0];
    addPivotPart('Weapon_R', [0, 0, 0], lRot, 'armor', gCyl(0.024, 0.022, 1.98, 6, 2), 0x2d0a18, [0, 0, 0.25], [Math.PI / 2, 0, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], lRot, 'armor', gCone(0.095, 0.26, 6, 1), 0xbe123c, [0, 0, 0.86], [Math.PI / 2, 0, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], lRot, 'armor', gCone(0.078, 0.2, 6, 1), 0xbe123c, [0, 0, 0.68], [Math.PI / 2, 0, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], lRot, 'armor', gCone(0.088, 0.58, 5, 2), 0xe11d48, [0, 0, 1.27], [Math.PI / 2, 0, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], lRot, 'trim', gCone(0.042, 0.2, 5, 1), 0xffffff, [0, 0, -0.79], [-Math.PI / 2, 0, 0]);
    rig.sockets.weapon_base_R.position.set(0, -0.18, 0.55);
    rig.sockets.weapon_tip_R.position.set(0, -0.52, 1.48);
  } else if (cls === 'rider') {
    // RIDER (IMG_1393): Warm umber-brown hooded traveling cape + bronze clasp, slate-blue quilted armored tunic + greaves, tan pleated overskirt + belt pouches, open boyish shaggy-brunette face, silver cutlass
    topo.addSculptedHeadAndFace({ h, skinHex: 0xf5d0b5, irisHex: 0x92400e, browHex: 0x6b3e22 });
    addHairCrown(0x6b3e22, [1.05, 0.96, 1.05]);

    // Shaggy boyish brunette bangs + brown hood draped cleanly behind & framing cheeks
    topo.addFacetedRibbonChain({
      bucket: 'hair',
      boneSpace: 'Head',
      sides: 4,
      hex: 0x7c4828,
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
      hex: 0x6b3e22,
      points: [
        { pos: [-0.03 * h, 0.205 * h, 0.06 * h], rx: 0.048 * h, rz: 0.03 * h, weights: [{ bone: 'Head', weight: 1 }] },
        { pos: [-0.068 * h, 0.148 * h, 0.125 * h], rx: 0.034 * h, rz: 0.02 * h, weights: [{ bone: 'Head', weight: 1 }] },
        { pos: [-0.08 * h, 0.095 * h, 0.122 * h], rx: 0.012 * h, rz: 0.008 * h, weights: [{ bone: 'Head', weight: 1 }] },
      ],
    });
    // Open traveling hood framing head from behind/top without covering face
    addPart('Head', 'cloth', gSphere(0.185 * h, 14, 10, ), 0x6b4423, [0, 0.125 * h, -0.045 * h], [-0.14, 0, 0], [1.08, 1.02, 1.15]);
    addPart('Head', 'cloth', gCone(0.16 * h, 0.22 * h, 7, 1), 0x5c3a21, [0, 0.175 * h, -0.145 * h], [-1.05, 0, 0]);

    topo.addContouredTorsoAndNeck({
      h,
      w,
      lr,
      skinHex: 0xf5d0b5,
      hipsHex: 0xc2b280,
      hipsBucket: 'cloth',
      chestHex: 0x3b5978,
      chestBucket: 'cloth',
      collarHex: 0x6b4423,
      collarBucket: 'cloth',
    });

    // Belt + bronze buckle + twin hip utility pouches + khaki pleated overskirt
    addPart('Hips', 'leather', gBox(0.31 * w, 0.056 * h, 0.23 * w), 0x5c3a21, [0, 0.045 * h, 0]);
    addPart('Hips', 'armor', gBox(0.068 * w, 0.068 * h, 0.038 * w), 0xd97706, [0, 0.045 * h, 0.118 * w]);
    for (const s of [1, -1] as const) {
      addPart('Hips', 'leather', gBox(0.082 * w, 0.12 * h, 0.115 * w), 0x6b4423, [0.175 * w * s, 0, 0.03]);
    }
    topo.addSkinnedBattleSkirt({ h, w, hex: 0xc2b280, hemHex: 0xa89668, lengthScale: 0.62, flareScale: 0.92, sides: 12, frontSlit: true });

    // Brown traveling shoulder mantle + bronze chest clasp + warm brown cloak
    addPart('Chest', 'cloth', gCyl(0.19 * w, 0.30 * w, 0.16 * h, 8, 1), 0x6b4423, [0, 0.155 * h, -0.01], undefined, [1.08, 1, 0.94]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.036, 0), 0xffffff, [0, 0.175 * h, 0.158 * w]);
    topo.addSkinnedCloak({ h, w, hex: 0x6b4423, trimHex: 0x4a2c18, lengthScale: 0.88 });
    addPart('Back_Mount', 'leather', gBox(0.24 * w, 0.24 * h, 0.13 * w), 0x4a2c18, [0, 0.03 * h, -0.05]);
    addPart('Back_Mount', 'cloth', gCyl(0.048 * w, 0.048 * w, 0.28 * w, 7, 1), 0x94a3b8, [0, 0.17 * h, -0.05], [0, 0, Math.PI / 2]);

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperHex: 0x3b5978,
      upperBucket: 'cloth',
      foreHex: 0x476b8f,
      foreBucket: 'armor',
      handHex: 0x5c3a21,
      handBucket: 'leather',
      thighHex: 0x2a333d,
      thighBucket: 'cloth',
      shinHex: 0x476b8f,
      shinBucket: 'armor',
      footHex: 0x4a2c18,
      footBucket: 'leather',
      bootCuffHex: 0x5c3a21,
      bootCuffBucket: 'leather',
    });

    // Curved silver cutlass
    const cRot: [number, number, number] = [Math.PI * 0.34, 0, 0];
    addPivotPart('Weapon_R', [0, 0, 0], cRot, 'leather', gCyl(0.02, 0.022, 0.2, 6, 1), 0x5c3a21, [0, 0, 0], [Math.PI / 2, 0, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], cRot, 'armor', gTorus(0.085, 0.016, 5, 8, Math.PI), 0xd97706, [0, 0, 0.06], [0, Math.PI / 2, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], cRot, 'trim', new THREE.OctahedronGeometry(0.036, 0), 0xffffff, [0, 0, -0.11]);
    const cShape = new THREE.Shape();
    cShape.moveTo(0, -0.032);
    cShape.quadraticCurveTo(0.45, -0.05, 0.78, 0.09);
    cShape.quadraticCurveTo(0.42, 0.024, 0, 0.032);
    cShape.closePath();
    const cGeo = new THREE.ExtrudeGeometry(cShape, { depth: 0.015, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1 });
    addPivotPart('Weapon_R', [0, 0, 0], cRot, 'armor', cGeo, 0xe2e8f0, [0.008, 0, 0.1], [0, -Math.PI / 2, 0]);
    rig.sockets.weapon_base_R.position.set(0, -0.05, 0.10);
    rig.sockets.weapon_tip_R.position.set(0, -0.74, 0.52);
  } else if (cls === 'caster') {
    // CASTER (IMG_1390): Young female mage, dark espresso-black hair, deep plum-violet layered mage robe w/ gold trim & flared bell sleeves, open front skirt showing dark stockings & boots, dark-wood staff w/ golden prongs + amethyst crystal
    topo.addSculptedHeadAndFace({ h, skinHex: 0xf8dfd0, irisHex: 0x7c3aed, browHex: 0x1c1917 });
    addHairCrown(0x1c1917, [1.04, 0.98, 1.07]);
    topo.addSkinnedBackHairChain({ h, w, hex: 0x1c1917, lengthScale: 0.96, widthScale: 1.08, strands: 6 });

    for (const s of [1, -1] as const) {
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0x262220,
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
        hex: 0x1c1917,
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
      skinHex: 0xf8dfd0,
      hipsHex: 0x292524,
      hipsBucket: 'cloth',
      chestHex: 0x4c1d95,
      chestBucket: 'cloth',
      collarHex: 0xf59e0b,
      collarBucket: 'armor',
    });
    // Folded plum shoulder mantle + gold-embroidered chest sash + waist trim
    addPart('Chest', 'cloth', gCyl(0.185 * w, 0.31 * w, 0.15 * h, 8, 1), 0x5b21b6, [0, 0.16 * h, 0], undefined, [1.08, 1, 0.9]);
    addPart('Chest', 'armor', gBox(0.135 * w, 0.22 * h, 0.2 * w), 0xf59e0b, [0, 0.1 * h, 0.02]);
    addPart('Hips', 'armor', gTorus(0.16 * w, 0.018 * h, 5, 10), 0xf59e0b, [0, 0.06 * h, 0], [Math.PI / 2, 0, 0], [1.04, 0.85, 1]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.044, 0), 0xffffff, [0, 0.16 * h, 0.158 * w]);

    // Open-front plum-violet robe skirt with gold hem trim
    topo.addSkinnedBattleSkirt({ h, w, hex: 0x4c1d95, hemHex: 0xf59e0b, lengthScale: 1.34, flareScale: 1.15, sides: 14, frontSlit: true });
    for (const s of [1, -1] as const) {
      addPart(s === 1 ? 'Forearm_L' : 'Forearm_R', 'armor', gTorus(0.125 * lr, 0.018 * h, 5, 10), 0xf59e0b, [0, -0.235 * h, 0], [Math.PI / 2, 0, 0]);
    }

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperHex: 0x4c1d95,
      upperBucket: 'cloth',
      foreHex: 0x5b21b6,
      foreBucket: 'cloth',
      handHex: 0xf8dfd0,
      thighHex: 0x292524,
      thighBucket: 'cloth',
      shinHex: 0x1c1917,
      shinBucket: 'cloth',
      footHex: 0x292524,
      footBucket: 'leather',
      soleHex: 0x090d16,
      bellSleeves: true,
    });

    // Dark-wood mage staff with golden curved prongs & faceted amethyst crystal
    addPart('Weapon_R', 'leather', gCyl(0.022, 0.017, 1.78 * h, 6, 2), 0x3b2314, [0, 0, 0.02 * h], [Math.PI / 2, 0, 0]);
    addPart('Weapon_R', 'armor', gTorus(0.15 * h, 0.024 * h, 6, 12, Math.PI * 1.48), 0xf59e0b, [0, 0, 0.96 * h], [0, Math.PI / 2, Math.PI * 0.28]);
    addPart('Weapon_R', 'armor', gCone(0.03, 0.13, 5, 1), 0xf59e0b, [0, 0, -0.88 * h], [-Math.PI / 2, 0, 0]);
    addPart('Staff_Crystal', 'trim', new THREE.OctahedronGeometry(0.12 * h, 0), 0xffffff, undefined, undefined, [0.85, 1.32, 0.85]);
    rig.sockets.weapon_base_R.position.set(0, 0, 0.35 * h);
    rig.sockets.weapon_tip_R.position.set(0, 0, 1.05 * h);
  } else if (cls === 'assassin') {
    // ASSASSIN (IMG_1394): Open female face with chestnut-brown framing bangs & cheek locks (NO mask), deep charcoal-slate pointed hood & wide cape, fitted bodice w/ twin belts & pouches, long split ankle trench coat/skirt, dual reverse-grip curved dirks
    topo.addSculptedHeadAndFace({ h, skinHex: 0xf0cbb2, irisHex: 0x64748b, browHex: 0x4a2c18, narrowEyes: true });
    addHairCrown(0x5c3a21, [1.0, 0.94, 1.0]);
    for (const s of [1, -1] as const) {
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0x5c3a21,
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
        hex: 0x4a2c18,
        points: [
          { pos: [0.108 * h * s, 0.125 * h, 0.058 * h], rx: 0.03 * h, rz: 0.02 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.112 * h * s, 0.035 * h, 0.072 * h], rx: 0.022 * h, rz: 0.016 * h, weights: [{ bone: 'Head', weight: 1 }] },
          { pos: [0.098 * h * s, -0.05 * h, 0.07 * h], rx: 0.009 * h, rz: 0.007 * h, weights: [{ bone: 'Head', weight: 1 }] },
        ],
      });
    }
    // Deep charcoal-slate pointed hood framing open face
    addPart('Head', 'cloth', gSphere(0.188 * h, 14, 10), 0x1f2430, [0, 0.13 * h, -0.042 * h], [-0.12, 0, 0], [1.08, 1.05, 1.18]);
    addPart('Head', 'cloth', gCone(0.175 * h, 0.25 * h, 7, 1), 0x1f2430, [0, 0.195 * h, -0.135 * h], [-0.95, 0, 0]);

    topo.addContouredTorsoAndNeck({
      h,
      w,
      lr,
      skinHex: 0xf0cbb2,
      hipsHex: 0x1f2430,
      hipsBucket: 'cloth',
      chestHex: 0x232834,
      chestBucket: 'leather',
      collarHex: 0x141820,
      collarBucket: 'cloth',
    });
    // Twin belts, silver buckles, hip pouches, wide shoulder cape + long ankle-length split trench coat skirt
    addPart('Hips', 'leather', gBox(0.305 * w, 0.078 * h, 0.22 * w), 0x11151d, [0, 0.048 * h, 0]);
    addPart('Hips', 'armor', gBox(0.062 * w, 0.068 * h, 0.036 * w), 0x94a3b8, [0, 0.052 * h, 0.118 * w]);
    for (const s of [1, -1] as const) {
      addPart('Hips', 'leather', gBox(0.072 * w, 0.11 * h, 0.1 * w), 0x181c26, [0.17 * w * s, -0.01 * h, 0.03]);
    }
    addPart('Chest', 'cloth', gCyl(0.185 * w, 0.30 * w, 0.16 * h, 8, 1), 0x2b313f, [0, 0.155 * h, 0], [0.06, 0, -0.04], [1.06, 1, 0.92]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.035, 0), 0xffffff, [0.075 * w, 0.165 * h, 0.145 * w]);

    topo.addSkinnedCloak({ h, w, hex: 0x1f2430, trimHex: 0x141820, lengthScale: 1.05, widthScale: 1.06 });
    topo.addSkinnedBattleSkirt({ h, w, hex: 0x1f2430, hemHex: 0x11151d, lengthScale: 1.48, flareScale: 1.12, sides: 14, frontSlit: true });

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperHex: 0x232834,
      upperBucket: 'cloth',
      foreHex: 0x11151d,
      foreBucket: 'leather',
      handHex: 0x11151d,
      handBucket: 'leather',
      thighHex: 0x1a1e29,
      thighBucket: 'cloth',
      shinHex: 0x11151d,
      shinBucket: 'leather',
      footHex: 0x090d16,
      footBucket: 'leather',
      soleHex: 0x090d16,
    });

    // Twin silver-hilted reverse-grip curved dirks
    for (const boneName of ['Weapon_R', 'Weapon_L'] as const) {
      const dRot: [number, number, number] = [-Math.PI * 0.12, 0, 0];
      addPivotPart(boneName, [0, 0, 0], dRot, 'leather', gCyl(0.017, 0.017, 0.17, 6, 1), 0x0f172a, undefined, [Math.PI / 2, 0, 0]);
      addPivotPart(boneName, [0, 0, 0], dRot, 'armor', gBox(0.11, 0.025, 0.03), 0xcbd5e1, [0, 0, -0.07]);
      addPivotPart(boneName, [0, 0, 0], dRot, 'trim', gTorus(0.03, 0.007, 5, 8), 0xffffff, [0, 0, 0.09]);
      const dShape = new THREE.Shape();
      dShape.moveTo(0, -0.025);
      dShape.quadraticCurveTo(-0.27, -0.04, -0.5, 0.06);
      dShape.quadraticCurveTo(-0.22, 0.014, 0, 0.025);
      dShape.closePath();
      const dGeo = new THREE.ExtrudeGeometry(dShape, { depth: 0.013, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1 });
      addPivotPart(boneName, [0, 0, 0], dRot, 'armor', dGeo, 0xe2e8f0, [0.006, 0, -0.08], [0, -Math.PI / 2, 0]);
    }
    rig.sockets.weapon_base_R.position.set(0, 0.02, -0.08);
    rig.sockets.weapon_tip_R.position.set(0, 0.22, -0.54);
  } else {
    // BERSERKER (IMG_1395): Hulking muscular frame, long shaggy sandy-blond mane, cross-chest leather harness w/ bronze clasp, huge spiked pauldrons, tattered slate-blue battle kilt, spiked greaves, colossal double-crescent bearded battleaxe
    topo.addSculptedHeadAndFace({ h, skinHex: 0xd4a373, irisHex: 0xd97706, browHex: 0x78350f, sternBrow: true });
    addHairCrown(0xc4953f, [1.08, 0.96, 1.08]);
    topo.addSkinnedBackHairChain({ h, w, hex: 0xb48a3e, lengthScale: 1.15, widthScale: 1.38, strands: 7 });

    for (const s of [1, -1] as const) {
      topo.addFacetedRibbonChain({
        bucket: 'hair',
        boneSpace: 'Head',
        sides: 4,
        hex: 0xc4953f,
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
        hex: 0xb48a3e,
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
      skinHex: 0xd4a373,
      hipsHex: 0x5c3a21,
      hipsBucket: 'leather',
      chestHex: 0xd4a373,
      chestBucket: 'skin',
    });
    addPart('Chest', 'skin', gBox(0.3 * w, 0.14 * h, 0.21 * w), 0xd9aa7b, [0, 0.12 * h, 0.025]);
    addPart('Chest', 'leather', gBox(0.37 * w, 0.052 * h, 0.24 * w), 0x5c3a21, [0, 0.08 * h, 0.018], [0, 0, 0.52]);
    addPart('Chest', 'leather', gBox(0.37 * w, 0.052 * h, 0.24 * w), 0x5c3a21, [0, 0.08 * h, 0.018], [0, 0, -0.52]);
    addPart('Chest', 'armor', gCyl(0.068 * w, 0.068 * w, 0.03 * w, 8, 1), 0xb45309, [0, 0.08 * h, 0.145 * w], [Math.PI / 2, 0, 0]);
    addPart('Chest', 'trim', new THREE.OctahedronGeometry(0.044, 0), 0xffffff, [0, 0.08 * h, 0.16 * w]);

    // Huge spiked bronze/gunmetal pauldrons & bracers
    for (const s of [1, -1] as const) {
      const cBone: HumanoidBoneName = s === 1 ? 'Clavicle_L' : 'Clavicle_R';
      const uBone: HumanoidBoneName = s === 1 ? 'UpperArm_L' : 'UpperArm_R';
      const fBone: HumanoidBoneName = s === 1 ? 'Forearm_L' : 'Forearm_R';
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gSphere(0.13 * w, 8, 6), 0x57534e, [0.038 * w * s, 0.02 * h, 0], undefined, [1.16, 0.86, 1.1]);
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gCone(0.038 * w, 0.16 * h, 5, 1), 0x94a3b8, [0.125 * w * s, 0.1 * h, 0], [0, 0, -0.78 * s]);
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gCone(0.036 * w, 0.15 * h, 5, 1), 0x94a3b8, [0.058 * w * s, 0.14 * h, 0.048], [0.35, 0, -0.35 * s]);
      addDualPart(uBone, 0.72, cBone, 0.28, 'armor', gCone(0.036 * w, 0.15 * h, 5, 1), 0x94a3b8, [0.058 * w * s, 0.14 * h, -0.048], [-0.35, 0, -0.35 * s]);
      addPart(fBone, 'armor', gCone(0.026 * w, 0.105 * h, 5, 1), 0x94a3b8, [0.068 * lr * s, -0.1 * h, 0], [0, 0, -1.2 * s]);
      addPart(fBone, 'armor', gCone(0.026 * w, 0.105 * h, 5, 1), 0x94a3b8, [0.068 * lr * s, -0.175 * h, 0], [0, 0, -1.2 * s]);
    }

    // Tattered dark slate-blue battle kilt + leather loin panel & plated waist belt
    topo.addSkinnedBattleSkirt({ h, w, hex: 0x283447, hemHex: 0x1c2533, lengthScale: 0.78, flareScale: 1.06, sides: 10, frontSlit: true });
    addPart('Skirt_F', 'leather', gBox(0.14 * w, 0.34 * h, 0.045), 0x5c3a21, [0, -0.17 * h, 0.02 * w], [-0.1, 0, 0]);

    topo.addAnatomicalLimbs({
      h,
      lr,
      upperHex: 0xd4a373,
      upperBucket: 'skin',
      foreHex: 0x57534e,
      foreBucket: 'armor',
      handHex: 0xd4a373,
      thighHex: 0xc49262,
      thighBucket: 'skin',
      shinHex: 0x57534e,
      shinBucket: 'armor',
      footHex: 0x4a2c18,
      footBucket: 'leather',
      soleHex: 0x292524,
    });

    // Colossal bearded double-crescent iron battleaxe
    const aRot: [number, number, number] = [Math.PI * 0.28, 0.22, 0];
    addPivotPart('Weapon_R', [0, 0, 0], aRot, 'leather', gCyl(0.034, 0.03, 1.42, 7, 2), 0x3b2314, [0, 0, 0.28], [Math.PI / 2, 0, 0]);
    const axeShape = new THREE.Shape();
    axeShape.moveTo(0, -0.15);
    axeShape.lineTo(0.47, -0.38);
    axeShape.lineTo(0.62, 0);
    axeShape.lineTo(0.45, 0.39);
    axeShape.lineTo(0, 0.15);
    axeShape.closePath();
    const axeGeo = new THREE.ExtrudeGeometry(axeShape, { depth: 0.042, bevelEnabled: true, bevelThickness: 0.011, bevelSize: 0.011, bevelSegments: 1 });
    addPivotPart('Weapon_R', [0, 0, 0], aRot, 'armor', axeGeo, 0x64748b, [0.021, 0, 0.7], [0, -Math.PI / 2, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], aRot, 'armor', gCone(0.068, 0.28, 5, 1), 0x475569, [0, 0.16, 0.7]);
    addPivotPart('Weapon_R', [0, 0, 0], aRot, 'armor', gCone(0.068, 0.24, 5, 1), 0x475569, [0, -0.16, 0.7], [Math.PI, 0, 0]);
    addPivotPart('Weapon_R', [0, 0, 0], aRot, 'trim', new THREE.OctahedronGeometry(0.065, 0), 0xffffff, [0, 0, 0.7]);
    rig.sockets.weapon_base_R.position.set(0, -0.16, 0.28);
    rig.sockets.weapon_tip_R.position.set(0, -0.82, 0.68);
  }

  const { parts, totalTriangles } = topo.finalizeToRig(
    palette,
    registry,
    elementalTrimMat,
    cls === 'lancer' ? palette.charLancerArmor : undefined
  );
  applyRigRestPose(rig);
  rig.root.scale.setScalar(WORLD_RIG_SCALE);
  return { parts, totalTriangles };
}
