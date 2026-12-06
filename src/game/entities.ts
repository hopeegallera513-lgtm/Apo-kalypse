import * as THREE from 'three';
import { CHARACTER_MOVESETS } from './characterMovesets';
import {
  attachPartToBone,
  buildHumanoidRig,
  CharacterRig,
  CharacterRigAnimator,
  CLASS_RIG_PROPORTIONS,
  HumanoidBoneName,
} from './characterRig';
import { ZombieKind } from './constants';
import { ElementType, ServantClass } from './loadout';
import { colorizeGeometry, MaterialPalette, ResourceRegistry } from './materials';

export interface PlayerRig {
  group: THREE.Group;
  slashMesh: THREE.Mesh;
  slashMat: THREE.MeshBasicMaterial;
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

/**
 * Builds all 7 distinct low-poly Servant Class character models rigged to the 33-bone
 * humanoid skeleton and animated via CharacterRigAnimator:
 * - Saber: Blonde knight in silver plate cuirass, pauldrons & royal-blue battle skirt + broadsword
 * - Archer: Chestnut-haired ranger in forest-green hooded cloak, leather brigandine, quiver + bow
 * - Lancer: Spiky blue-haired spearman in sleek segmented crimson armor + long barbed crimson lance
 * - Rider: Young brown-haired scout in cropped slate-blue cape, sage tunic, pouches + curved cutlass
 * - Caster: Long dark-haired mage in regal purple & gold bell-sleeved robes + levitating crystal staff
 * - Assassin: Hooded & masked shinobi in matte-black stealth tunic, shadow cloak + dual reverse daggers
 * - Berserker: Towering blonde barbarian with bare muscular chest, spiked iron pauldrons/bracers + battleaxe
 */
export function createPlayerRig(palette: MaterialPalette, registry: ResourceRegistry): PlayerRig {
  const group = new THREE.Group();
  const bodyParts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }> = [];

  // Ground contact shadow
  const shadow = new THREE.Mesh(palette.shadowGeo, palette.contactShadow);
  shadow.position.y = 0.03;
  group.add(shadow);

  // Shared dynamic elemental accent material for gems, runes, crystals & orbiting sigils
  const elementalTrimMat = registry.trackMat(
    new THREE.MeshBasicMaterial({ color: 0xff5a36 })
  );

  const WORLD_RIG_SCALE = 1.42;

  const makeBox = (w: number, h: number, d: number, hex: number, jitter = 0.035) =>
    colorizeGeometry(new THREE.BoxGeometry(w, h, d), hex, jitter, registry);

  const makeCyl = (rt: number, rb: number, h: number, segs: number, hex: number, jitter = 0.035, open = false, ts = 0, tl = Math.PI * 2) =>
    colorizeGeometry(new THREE.CylinderGeometry(rt, rb, h, segs, 1, open, ts, tl), hex, jitter, registry);

  const makeCone = (r: number, h: number, segs: number, hex: number, jitter = 0.035) =>
    colorizeGeometry(new THREE.ConeGeometry(r, h, segs), hex, jitter, registry);

  const makeIco = (r: number, detail: number, hex: number, jitter = 0.03, disp = 0) =>
    colorizeGeometry(new THREE.IcosahedronGeometry(r, detail), hex, jitter, registry, disp);

  const eyeGeo = makeBox(0.042, 0.034, 0.03, 0x1e293b, 0.01);
  const narrowEyeGeo = makeBox(0.052, 0.022, 0.03, 0xe2e8f0, 0.01);

  const buildClassBundle = (cls: ServantClass): ClassModelBundle => {
    const rig = buildHumanoidRig(cls);
    rig.root.scale.setScalar(WORLD_RIG_SCALE);
    const prof = CLASS_RIG_PROPORTIONS[cls];
    const h = prof.heightScale;
    const w = prof.shoulderWidthScale;
    const lr = prof.limbRadiusScale;
    const parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }> = [];

    const addPart = (
      boneName: HumanoidBoneName,
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      pos?: [number, number, number],
      rot?: [number, number, number],
      scale?: [number, number, number],
      trackFlash = true
    ): THREE.Mesh => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = mat !== elementalTrimMat;
      m.receiveShadow = true;
      if (scale) m.scale.set(scale[0], scale[1], scale[2]);
      attachPartToBone(
        rig,
        boneName,
        m,
        pos ? new THREE.Vector3(pos[0], pos[1], pos[2]) : undefined,
        rot ? new THREE.Euler(rot[0], rot[1], rot[2]) : undefined
      );
      if (trackFlash && mat !== elementalTrimMat) {
        parts.push({ mesh: m, defaultMat: mat });
      }
      return m;
    };

    const addSculptedFace = (skinHex: number, narrowEyes = false) => {
      const headGeo = makeIco(0.155 * h, 1, skinHex, 0.02, 0.004);
      addPart('Head', headGeo, palette.matte, [0, 0.08 * h, 0.01], undefined, [0.94, 1.06, 0.95]);
      const eGeo = narrowEyes ? narrowEyeGeo : eyeGeo;
      const eMat = narrowEyes ? palette.stone : palette.matte;
      addPart('Head', eGeo, eMat, [0.052 * h, 0.085 * h, 0.142 * h], undefined, undefined, false);
      addPart('Head', eGeo, eMat, [-0.052 * h, 0.085 * h, 0.142 * h], undefined, undefined, false);
    };

    const addLimbPair = (opts: {
      upperHex: number;
      upperMat: THREE.Material;
      foreHex: number;
      foreMat: THREE.Material;
      handHex: number;
      thighHex: number;
      thighMat: THREE.Material;
      shinHex: number;
      shinMat: THREE.Material;
      footHex: number;
      footMat: THREE.Material;
      bellSleeves?: boolean;
    }) => {
      const uArmGeo = makeCyl(0.064 * lr, 0.054 * lr, 0.27 * h, 6, opts.upperHex);
      const fArmGeo = opts.bellSleeves
        ? makeCyl(0.058 * lr, 0.135 * lr, 0.27 * h, 7, opts.foreHex)
        : makeCyl(0.058 * lr, 0.05 * lr, 0.25 * h, 6, opts.foreHex);
      const handGeo = makeIco(0.055 * lr, 0, opts.handHex, 0.02);

      addPart('UpperArm_L', uArmGeo, opts.upperMat, [0, -0.13 * h, 0]);
      addPart('UpperArm_R', uArmGeo, opts.upperMat, [0, -0.13 * h, 0]);
      addPart('Forearm_L', fArmGeo, opts.foreMat, [0, -0.125 * h, 0]);
      addPart('Forearm_R', fArmGeo, opts.foreMat, [0, -0.125 * h, 0]);
      addPart('Hand_L', handGeo, palette.matte, [0, -0.02 * h, 0]);
      addPart('Hand_R', handGeo, palette.matte, [0, -0.02 * h, 0]);

      const thighGeo = makeCyl(0.085 * lr, 0.068 * lr, 0.42 * h, 7, opts.thighHex);
      const shinGeo = makeCyl(0.072 * lr, 0.062 * lr, 0.41 * h, 7, opts.shinHex);
      const footGeo = makeBox(0.115 * lr, 0.11 * h, 0.23 * h, opts.footHex);

      addPart('Thigh_L', thighGeo, opts.thighMat, [0, -0.2 * h, 0]);
      addPart('Thigh_R', thighGeo, opts.thighMat, [0, -0.2 * h, 0]);
      addPart('Shin_L', shinGeo, opts.shinMat, [0, -0.2 * h, 0]);
      addPart('Shin_R', shinGeo, opts.shinMat, [0, -0.2 * h, 0]);
      addPart('Foot_L', footGeo, opts.footMat, [0, -0.025 * h, 0.045 * h]);
      addPart('Foot_R', footGeo, opts.footMat, [0, -0.025 * h, 0.045 * h]);
    };

    if (cls === 'saber') {
      addSculptedFace(0xfce1cc);
      // Blonde crown, bangs, cheek locks, back chignon bun & royal-blue ribbon
      addPart('Head', makeIco(0.172 * h, 1, 0xfacc15, 0.035, 0.008), palette.cloth, [0, 0.12 * h, -0.015], undefined, [1.02, 0.96, 1.05]);
      addPart('Head', makeCone(0.068 * h, 0.17 * h, 4, 0xfde047), palette.cloth, [0, 0.16 * h, 0.135 * h], [2.85, 0, 0]);
      addPart('Head', makeCone(0.052 * h, 0.22 * h, 4, 0xfacc15), palette.cloth, [0.12 * h, 0.04 * h, 0.08 * h], [2.95, 0, -0.18]);
      addPart('Head', makeCone(0.052 * h, 0.22 * h, 4, 0xfacc15), palette.cloth, [-0.12 * h, 0.04 * h, 0.08 * h], [2.95, 0, 0.18]);
      addPart('Head', makeIco(0.082 * h, 0, 0xeab308, 0.03), palette.cloth, [0, 0.09 * h, -0.175 * h]);
      addPart('Head', makeBox(0.11 * h, 0.045 * h, 0.04 * h, 0x1d4ed8), palette.cloth, [0, 0.09 * h, -0.13 * h]);

      // Royal-blue bodice + silver knight cuirass + gold collar trim
      addPart('Hips', makeCyl(0.145 * w, 0.17 * w, 0.18 * h, 8, 0x1e3a8a), palette.cloth, [0, 0.06 * h, 0]);
      addPart('Chest', makeCyl(0.19 * w, 0.145 * w, 0.34 * h, 8, 0x1e3a8a), palette.cloth, [0, 0.05 * h, 0], undefined, [1.05, 1, 0.78]);
      addPart('Chest', makeBox(0.32 * w, 0.28 * h, 0.21 * w, 0xe2e8f0), palette.metal, [0, 0.06 * h, 0.02]);
      addPart('Chest', makeBox(0.16 * w, 0.22 * h, 0.23 * w, 0xf59e0b), palette.metal, [0, 0.07 * h, 0.025]);
      addPart('Chest', makeCyl(0.09 * w, 0.12 * w, 0.08 * h, 7, 0x1d4ed8), palette.cloth, [0, 0.23 * h, 0]);

      // Layered silver pauldrons & gauntlets
      const pauldronGeo = makeBox(0.16 * w, 0.11 * h, 0.18 * w, 0xe2e8f0);
      addPart('UpperArm_L', pauldronGeo, palette.metal, [0.03 * w, 0.01 * h, 0], [0, 0, -0.25]);
      addPart('UpperArm_R', pauldronGeo, palette.metal, [-0.03 * w, 0.01 * h, 0], [0, 0, 0.25]);
      const gauntletCuffGeo = makeCyl(0.076 * lr, 0.066 * lr, 0.16 * h, 6, 0xcbd5e1);
      addPart('Forearm_L', gauntletCuffGeo, palette.metal, [0, -0.14 * h, 0]);
      addPart('Forearm_R', gauntletCuffGeo, palette.metal, [0, -0.14 * h, 0]);

      addLimbPair({
        upperHex: 0x1e3a8a,
        upperMat: palette.cloth,
        foreHex: 0xe2e8f0,
        foreMat: palette.metal,
        handHex: 0xcbd5e1,
        thighHex: 0x1e293b,
        thighMat: palette.cloth,
        shinHex: 0xdbe4ee,
        shinMat: palette.metal,
        footHex: 0xcbd5e1,
        footMat: palette.metal,
      });

      // Flared royal-blue battle skirt w/ white pleated hem + silver armored hip tassets
      addPart('Hips', makeCyl(0.17 * w, 0.39 * w, 0.62 * h, 9, 0x1d4ed8, 0.04, true), palette.cloth, [0, -0.3 * h, 0], undefined, [1.06, 1, 0.9]);
      addPart('Hips', makeCyl(0.38 * w, 0.43 * w, 0.12 * h, 9, 0xf8fafc, 0.02, true), palette.cloth, [0, -0.62 * h, 0], undefined, [1.06, 1, 0.9]);
      addPart('Hips', makeBox(0.15 * w, 0.56 * h, 0.03, 0xf8fafc), palette.cloth, [0, -0.3 * h, 0.22 * w], [-0.14, 0, 0]);
      const tassetGeo = makeBox(0.11 * w, 0.38 * h, 0.24 * w, 0xe2e8f0);
      addPart('Skirt_L', tassetGeo, palette.metal, [0.06 * w, -0.19 * h, 0], [0, 0, -0.18]);
      addPart('Skirt_R', tassetGeo, palette.metal, [-0.06 * w, -0.19 * h, 0], [0, 0, 0.18]);
      addPart('Skirt_B', makeBox(0.28 * w, 0.42 * h, 0.07 * w, 0x1e3a8a), palette.cloth, [0, -0.22 * h, -0.06 * w], [0.16, 0, 0]);

      // Excalibur-inspired silver & gold broadsword
      const swordGroup = new THREE.Group();
      swordGroup.rotation.x = Math.PI * 0.34;
      const grip = new THREE.Mesh(makeCyl(0.022, 0.022, 0.22, 6, 0x1e3a8a), palette.cloth);
      grip.rotation.x = Math.PI / 2;
      const pommel = new THREE.Mesh(makeIco(0.036, 0, 0xf59e0b), palette.metal);
      pommel.position.z = -0.12;
      const guard = new THREE.Mesh(makeBox(0.24, 0.045, 0.06, 0xf59e0b), palette.metal);
      guard.position.z = 0.11;
      const gem = new THREE.Mesh(registry.trackGeo(new THREE.OctahedronGeometry(0.042, 0)), elementalTrimMat);
      gem.position.z = 0.11;
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(0, -0.042);
      bladeShape.lineTo(0.86, -0.034);
      bladeShape.lineTo(1.04, 0);
      bladeShape.lineTo(0.86, 0.034);
      bladeShape.lineTo(0, 0.042);
      bladeShape.closePath();
      const bladeGeo = colorizeGeometry(new THREE.ExtrudeGeometry(bladeShape, { depth: 0.024, bevelEnabled: false }), 0xf8fafc, 0.02, registry);
      bladeGeo.rotateY(-Math.PI / 2);
      const blade = new THREE.Mesh(bladeGeo, palette.metal);
      blade.position.set(0.012, 0, 0.13);
      blade.castShadow = true;
      swordGroup.add(grip, pommel, guard, gem, blade);
      attachPartToBone(rig, 'Weapon_R', swordGroup);
    } else if (cls === 'archer') {
      addSculptedFace(0xf3cbb0);
      // Side-parted chestnut hair
      addPart('Head', makeIco(0.17 * h, 1, 0x6b4423, 0.04, 0.008), palette.cloth, [0, 0.11 * h, -0.02], undefined, [1.02, 0.98, 1.05]);
      addPart('Head', makeBox(0.16 * h, 0.12 * h, 0.06 * h, 0x5c3a21), palette.cloth, [-0.05 * h, 0.14 * h, 0.12 * h], [0.2, 0.25, 0.32]);
      addPart('Head', makeCone(0.065 * h, 0.24 * h, 5, 0x6b4423), palette.cloth, [-0.125 * h, 0.02 * h, 0.05 * h], [3.0, 0, 0.16]);
      addPart('Head', makeCone(0.055 * h, 0.22 * h, 5, 0x6b4423), palette.cloth, [0.12 * h, 0.03 * h, 0.04 * h], [3.0, 0, -0.16]);

      // Leather brigandine vest over forest-olive ranger tunic + green cowl
      addPart('Hips', makeCyl(0.15 * w, 0.22 * w, 0.3 * h, 7, 0x3f6212), palette.cloth, [0, -0.02 * h, 0]);
      addPart('Chest', makeCyl(0.185 * w, 0.15 * w, 0.34 * h, 7, 0x5c3a21), palette.matte, [0, 0.05 * h, 0], undefined, [1.04, 1, 0.8]);
      addPart('Chest', makeBox(0.28 * w, 0.05 * h, 0.21 * w, 0x3e2723), palette.matte, [0, -0.06 * h, 0.01]);
      addPart('Chest', makeCyl(0.22 * w, 0.26 * w, 0.14 * h, 8, 0x2d4a2b), palette.cloth, [0, 0.19 * h, -0.01], undefined, [1.05, 1, 0.92]);
      addPart('Chest', registry.trackGeo(new THREE.OctahedronGeometry(0.04, 0)), elementalTrimMat, [0, 0.19 * h, 0.16 * w], undefined, undefined, false);

      // Flowing 3-panel forest-green ranger cloak
      addPart('Cloak_B', makeBox(0.42 * w, 0.95 * h, 0.05, 0x2d4a2b, 0.045), palette.cloth, [0, -0.46 * h, -0.04]);
      addPart('Cloak_L', makeBox(0.18 * w, 0.88 * h, 0.14 * w, 0x365314, 0.045), palette.cloth, [0.05 * w, -0.42 * h, 0.02]);
      addPart('Cloak_R', makeBox(0.18 * w, 0.88 * h, 0.14 * w, 0x365314, 0.045), palette.cloth, [-0.05 * w, -0.42 * h, 0.02]);

      // Back quiver with fletched arrows
      const quiverGrp = new THREE.Group();
      quiverGrp.rotation.set(0.15, 0, -0.42);
      const qTube = new THREE.Mesh(makeCyl(0.065, 0.052, 0.48, 6, 0x4a2c18), palette.matte);
      quiverGrp.add(qTube);
      for (let i = -1; i <= 1; i++) {
        const arr = new THREE.Mesh(makeCyl(0.01, 0.01, 0.24, 4, 0xd97706), palette.matte);
        arr.position.set(i * 0.025, 0.28, 0);
        const fl = new THREE.Mesh(registry.trackGeo(new THREE.BoxGeometry(0.015, 0.07, 0.045)), elementalTrimMat);
        fl.position.set(i * 0.025, 0.37, 0);
        quiverGrp.add(arr, fl);
      }
      attachPartToBone(rig, 'Back_Mount', quiverGrp, new THREE.Vector3(-0.08 * w, 0.04 * h, -0.05));

      // Tall folded-cuff ranger boots
      const cuffGeo = makeCyl(0.088 * lr, 0.082 * lr, 0.11 * h, 7, 0x5c3a21);
      addPart('Shin_L', cuffGeo, palette.matte, [0, -0.08 * h, 0]);
      addPart('Shin_R', cuffGeo, palette.matte, [0, -0.08 * h, 0]);

      addLimbPair({
        upperHex: 0x3f6212,
        upperMat: palette.cloth,
        foreHex: 0x4a2c18,
        foreMat: palette.matte,
        handHex: 0xf3cbb0,
        thighHex: 0x365314,
        thighMat: palette.cloth,
        shinHex: 0x4a2c18,
        shinMat: palette.matte,
        footHex: 0x3e2723,
        footMat: palette.matte,
      });

      // Recurve Bow in Left Hand + Arrow in Right Hand
      const bowGroup = new THREE.Group();
      const bowArcGeo = colorizeGeometry(new THREE.TorusGeometry(0.46, 0.028, 5, 10, Math.PI * 0.86), 0x6b4423, 0.03, registry);
      bowArcGeo.rotateY(Math.PI / 2);
      bowArcGeo.rotateX(-Math.PI * 0.43);
      const bowArc = new THREE.Mesh(bowArcGeo, palette.matte);
      bowArc.position.set(0, 0, -0.18);
      const bowStr = new THREE.Mesh(makeCyl(0.007, 0.007, 0.88, 4, 0xe2e8f0), palette.cloth);
      bowStr.position.set(0, 0, -0.08);
      const bowGem = new THREE.Mesh(registry.trackGeo(new THREE.OctahedronGeometry(0.038, 0)), elementalTrimMat);
      bowGem.position.set(0, 0, 0.28);
      bowGroup.add(bowArc, bowStr, bowGem);
      attachPartToBone(rig, 'Weapon_L', bowGroup);

      const arrowGroup = new THREE.Group();
      arrowGroup.rotation.x = Math.PI * 0.25;
      const shaft = new THREE.Mesh(makeCyl(0.012, 0.012, 0.68, 4, 0xa16207), palette.matte);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.22;
      const tip = new THREE.Mesh(makeCone(0.038, 0.12, 4, 0xe2e8f0), palette.metal);
      tip.rotation.x = Math.PI / 2;
      tip.position.z = 0.58;
      const fletch = new THREE.Mesh(registry.trackGeo(new THREE.BoxGeometry(0.015, 0.065, 0.09)), elementalTrimMat);
      fletch.position.z = -0.08;
      arrowGroup.add(shaft, tip, fletch);
      attachPartToBone(rig, 'Weapon_R', arrowGroup);
    } else if (cls === 'lancer') {
      addSculptedFace(0xf3cbb0);
      // Spiky cobalt-blue hair + short back tail
      addPart('Head', makeIco(0.168 * h, 1, 0x1d4ed8, 0.04, 0.012), palette.cloth, [0, 0.115 * h, -0.015]);
      for (const [sx, sy, sz, rx, rz] of [
        [0, 0.23 * h, 0.02, -0.45, 0],
        [0.08 * h, 0.21 * h, -0.02, -0.5, -0.45],
        [-0.08 * h, 0.21 * h, -0.02, -0.5, 0.45],
        [0, 0.18 * h, -0.12 * h, -1.1, 0],
        [0, -0.02 * h, -0.16 * h, 2.75, 0],
      ]) {
        addPart('Head', makeCone(0.055 * h, 0.18 * h, 4, 0x2563eb), palette.cloth, [sx, sy, sz], [rx, 0, rz]);
      }

      // Segmented crimson-maroon battle suit + slate ribbing
      addPart('Hips', makeCyl(0.145 * w, 0.155 * w, 0.2 * h, 7, 0x4c0519), palette.metal, [0, 0.05 * h, 0]);
      addPart('Chest', makeCyl(0.2 * w, 0.145 * w, 0.36 * h, 8, 0x881337), palette.metal, [0, 0.06 * h, 0], undefined, [1.06, 1, 0.78]);
      addPart('Chest', makeBox(0.31 * w, 0.18 * h, 0.21 * w, 0x9f1239), palette.metal, [0, 0.12 * h, 0.02]);
      addPart('Chest', makeBox(0.18 * w, 0.16 * h, 0.2 * w, 0x334155), palette.matte, [0, -0.03 * h, 0.015]);

      // Angular crimson pauldrons, hip tassets & knee guards
      const lPauldron = makeBox(0.15 * w, 0.12 * h, 0.17 * w, 0x9f1239);
      addPart('UpperArm_L', lPauldron, palette.metal, [0.03 * w, 0.02 * h, 0], [0, 0, -0.32]);
      addPart('UpperArm_R', lPauldron, palette.metal, [-0.03 * w, 0.02 * h, 0], [0, 0, 0.32]);

      const lTasset = makeBox(0.095 * w, 0.28 * h, 0.21 * w, 0x9f1239);
      addPart('Skirt_L', lTasset, palette.metal, [0.04 * w, -0.13 * h, 0], [0, 0, -0.16]);
      addPart('Skirt_R', lTasset, palette.metal, [-0.04 * w, -0.13 * h, 0], [0, 0, 0.16]);

      const kneeGeo = makeCone(0.068 * lr, 0.14 * h, 4, 0xbe123c);
      addPart('Shin_L', kneeGeo, palette.metal, [0, -0.02 * h, 0.06 * lr], [0.25, 0, 0]);
      addPart('Shin_R', kneeGeo, palette.metal, [0, -0.02 * h, 0.06 * lr], [0.25, 0, 0]);

      addLimbPair({
        upperHex: 0x881337,
        upperMat: palette.metal,
        foreHex: 0x9f1239,
        foreMat: palette.metal,
        handHex: 0x4c0519,
        thighHex: 0x881337,
        thighMat: palette.metal,
        shinHex: 0x9f1239,
        shinMat: palette.metal,
        footHex: 0x475569,
        footMat: palette.metal,
      });

      // Long barbed crimson lance (Gae Bolg silhouette)
      const lanceGrp = new THREE.Group();
      lanceGrp.rotation.x = Math.PI * 0.11;
      const shaft = new THREE.Mesh(makeCyl(0.026, 0.024, 1.95, 6, 0x9f1239), palette.metal);
      shaft.rotation.x = Math.PI / 2;
      shaft.position.z = 0.25;
      const collar = new THREE.Mesh(makeCone(0.095, 0.26, 6, 0xbe123c), palette.metal);
      collar.rotation.x = Math.PI / 2;
      collar.position.z = 0.86;
      const spearHead = new THREE.Mesh(makeCone(0.085, 0.56, 4, 0xe11d48), palette.metal);
      spearHead.rotation.x = Math.PI / 2;
      spearHead.position.z = 1.24;
      spearHead.castShadow = true;
      const buttSpike = new THREE.Mesh(makeCone(0.045, 0.22, 4, 0xe11d48), elementalTrimMat);
      buttSpike.rotation.x = -Math.PI / 2;
      buttSpike.position.z = -0.78;
      lanceGrp.add(shaft, collar, spearHead, buttSpike);
      attachPartToBone(rig, 'Weapon_R', lanceGrp);
    } else if (cls === 'rider') {
      addSculptedFace(0xf5d0b5);
      // Tousled short warm-brown scout hair
      addPart('Head', makeIco(0.174 * h, 1, 0x7c4324, 0.04, 0.01), palette.cloth, [0, 0.11 * h, -0.01], undefined, [1.04, 0.98, 1.04]);
      addPart('Head', makeCone(0.065 * h, 0.16 * h, 4, 0x8b4c28), palette.cloth, [0.05 * h, 0.15 * h, 0.13 * h], [2.8, 0, -0.22]);
      addPart('Head', makeCone(0.065 * h, 0.16 * h, 4, 0x7c4324), palette.cloth, [-0.07 * h, 0.15 * h, 0.12 * h], [2.8, 0, 0.25]);

      // Pale sage-cream explorer tunic + leather belt & utility pouches
      addPart('Hips', makeCyl(0.155 * w, 0.21 * w, 0.26 * h, 7, 0xcbd5c0), palette.cloth, [0, -0.02 * h, 0]);
      addPart('Chest', makeCyl(0.18 * w, 0.155 * w, 0.32 * h, 7, 0xcbd5c0), palette.cloth, [0, 0.05 * h, 0], undefined, [1.04, 1, 0.82]);
      addPart('Hips', makeBox(0.32 * w, 0.055 * h, 0.24 * w, 0x5c3a21), palette.matte, [0, 0.04 * h, 0]);
      addPart('Hips', makeBox(0.08 * w, 0.11 * h, 0.11 * w, 0x78350f), palette.matte, [0.17 * w, 0.0 * h, 0.03]);
      addPart('Hips', makeBox(0.08 * w, 0.11 * h, 0.11 * w, 0x78350f), palette.matte, [-0.17 * w, 0.0 * h, 0.03]);

      // Cropped slate-blue hooded traveler cape + scout backpack
      addPart('Chest', makeCyl(0.22 * w, 0.29 * w, 0.18 * h, 8, 0x3b5978), palette.cloth, [0, 0.16 * h, 0], undefined, [1.08, 1, 0.94]);
      addPart('Chest', registry.trackGeo(new THREE.OctahedronGeometry(0.038, 0)), elementalTrimMat, [0, 0.18 * h, 0.16 * w], undefined, undefined, false);
      addPart('Cloak_B', makeBox(0.42 * w, 0.68 * h, 0.05, 0x3b5978, 0.04), palette.cloth, [0, -0.32 * h, -0.03]);
      addPart('Cloak_L', makeBox(0.18 * w, 0.62 * h, 0.14 * w, 0x476b8f, 0.04), palette.cloth, [0.05 * w, -0.29 * h, 0.02]);
      addPart('Cloak_R', makeBox(0.18 * w, 0.62 * h, 0.14 * w, 0x476b8f, 0.04), palette.cloth, [-0.05 * w, -0.29 * h, 0.02]);
      addPart('Back_Mount', makeBox(0.26 * w, 0.28 * h, 0.14 * w, 0x5c4033), palette.matte, [0, 0.03 * h, -0.05]);

      const bootCuff = makeCyl(0.084 * lr, 0.078 * lr, 0.09 * h, 7, 0x78350f);
      addPart('Shin_L', bootCuff, palette.matte, [0, -0.1 * h, 0]);
      addPart('Shin_R', bootCuff, palette.matte, [0, -0.1 * h, 0]);

      addLimbPair({
        upperHex: 0x3b5978,
        upperMat: palette.cloth,
        foreHex: 0xcbd5c0,
        foreMat: palette.cloth,
        handHex: 0x5c3a21,
        thighHex: 0x5c4033,
        thighMat: palette.cloth,
        shinHex: 0x4a2c18,
        shinMat: palette.matte,
        footHex: 0x3e2723,
        footMat: palette.matte,
      });

      // Curved scout cutlass
      const cutlassGrp = new THREE.Group();
      cutlassGrp.rotation.x = Math.PI * 0.34;
      const cGrip = new THREE.Mesh(makeCyl(0.022, 0.022, 0.2, 5, 0x5c3a21), palette.matte);
      cGrip.rotation.x = Math.PI / 2;
      const cGuard = new THREE.Mesh(colorizeGeometry(new THREE.TorusGeometry(0.085, 0.02, 5, 7, Math.PI), 0xf59e0b, 0.02, registry).rotateY(Math.PI / 2), palette.metal);
      cGuard.position.z = 0.06;
      const cShape = new THREE.Shape();
      cShape.moveTo(0, -0.032);
      cShape.quadraticCurveTo(0.45, -0.05, 0.76, 0.09);
      cShape.quadraticCurveTo(0.42, 0.025, 0, 0.032);
      cShape.closePath();
      const cGeo = colorizeGeometry(new THREE.ExtrudeGeometry(cShape, { depth: 0.022, bevelEnabled: false }), 0xe2e8f0, 0.02, registry);
      cGeo.rotateY(-Math.PI / 2);
      const cBlade = new THREE.Mesh(cGeo, palette.metal);
      cBlade.position.set(0.011, 0, 0.1);
      cBlade.castShadow = true;
      const cPommel = new THREE.Mesh(registry.trackGeo(new THREE.OctahedronGeometry(0.038, 0)), elementalTrimMat);
      cPommel.position.z = -0.11;
      cutlassGrp.add(cGrip, cGuard, cBlade, cPommel);
      attachPartToBone(rig, 'Weapon_R', cutlassGrp);
    } else if (cls === 'caster') {
      addSculptedFace(0xf8dfd0);
      // Long straight midnight-indigo hair cascading down back & shoulders
      addPart('Head', makeIco(0.172 * h, 1, 0x2e1065, 0.035, 0.006), palette.cloth, [0, 0.115 * h, -0.015], undefined, [1.02, 1.0, 1.05]);
      addPart('Head', makeBox(0.28 * h, 0.56 * h, 0.09 * h, 0x2e1065), palette.cloth, [0, -0.12 * h, -0.11 * h], [0.08, 0, 0]);
      addPart('Head', makeBox(0.065 * h, 0.36 * h, 0.065 * h, 0x3b0764), palette.cloth, [0.125 * h, -0.04 * h, 0.06 * h]);
      addPart('Head', makeBox(0.065 * h, 0.36 * h, 0.065 * h, 0x3b0764), palette.cloth, [-0.125 * h, -0.04 * h, 0.06 * h]);

      // Regal purple & gold-trimmed mage robes + inner lavender gown
      addPart('Hips', makeCyl(0.15 * w, 0.38 * w, 0.78 * h, 9, 0xe9d5ff), palette.cloth, [0, -0.38 * h, 0], undefined, [1.0, 1, 0.88]);
      addPart('Chest', makeCyl(0.185 * w, 0.15 * w, 0.35 * h, 8, 0x6b21a8), palette.cloth, [0, 0.06 * h, 0], undefined, [1.04, 1, 0.8]);
      // Gold-trimmed purple mantle across shoulders
      addPart('Chest', makeCyl(0.22 * w, 0.29 * w, 0.15 * h, 8, 0x7e22ce), palette.cloth, [0, 0.18 * h, 0], undefined, [1.1, 1, 0.9]);
      addPart('Chest', makeBox(0.14 * w, 0.24 * h, 0.21 * w, 0xfbbf24), palette.metal, [0, 0.1 * h, 0.02]);
      addPart('Chest', registry.trackGeo(new THREE.OctahedronGeometry(0.045, 0)), elementalTrimMat, [0, 0.16 * h, 0.16 * w], undefined, undefined, false);

      // Gold-bordered purple robe outer panels on Skirt_L/R/B
      addPart('Skirt_L', makeBox(0.16 * w, 0.72 * h, 0.24 * w, 0x6b21a8), palette.cloth, [0.06 * w, -0.36 * h, 0.01], [0, 0, -0.14]);
      addPart('Skirt_R', makeBox(0.16 * w, 0.72 * h, 0.24 * w, 0x6b21a8), palette.cloth, [-0.06 * w, -0.36 * h, 0.01], [0, 0, 0.14]);
      addPart('Skirt_L', makeBox(0.04 * w, 0.72 * h, 0.25 * w, 0xfbbf24), palette.metal, [0.13 * w, -0.36 * h, 0.02], [0, 0, -0.14]);
      addPart('Skirt_R', makeBox(0.04 * w, 0.72 * h, 0.25 * w, 0xfbbf24), palette.metal, [-0.13 * w, -0.36 * h, 0.02], [0, 0, 0.14]);
      addPart('Skirt_B', makeBox(0.32 * w, 0.74 * h, 0.08 * w, 0x581c87), palette.cloth, [0, -0.37 * h, -0.04], [0.12, 0, 0]);

      // Gold bell-sleeve cuffs
      const goldCuff = makeCyl(0.132 * lr, 0.142 * lr, 0.05 * h, 7, 0xfbbf24);
      addPart('Forearm_L', goldCuff, palette.metal, [0, -0.25 * h, 0]);
      addPart('Forearm_R', goldCuff, palette.metal, [0, -0.25 * h, 0]);

      addLimbPair({
        upperHex: 0x6b21a8,
        upperMat: palette.cloth,
        foreHex: 0x7e22ce,
        foreMat: palette.cloth,
        handHex: 0xf8dfd0,
        thighHex: 0xe9d5ff,
        thighMat: palette.cloth,
        shinHex: 0xf8dfd0,
        shinMat: palette.matte,
        footHex: 0x78350f,
        footMat: palette.matte,
        bellSleeves: true,
      });

      // Tall dark-wood & gold staff aligned along +Z so Staff_Crystal [0, 0, 0.98*h] floats inside the crown!
      const staffGrp = new THREE.Group();
      const sShaft = new THREE.Mesh(makeCyl(0.024, 0.018, 1.78 * h, 6, 0x3b2314), palette.matte);
      sShaft.rotation.x = Math.PI / 2;
      sShaft.position.z = 0.02 * h;
      const sCrown = new THREE.Mesh(
        colorizeGeometry(new THREE.TorusGeometry(0.15 * h, 0.028 * h, 5, 8, Math.PI * 1.45), 0xfbbf24, 0.02, registry),
        palette.metal
      );
      sCrown.rotation.set(0, Math.PI / 2, Math.PI * 0.28);
      sCrown.position.z = 0.96 * h;
      const sBaseSpike = new THREE.Mesh(makeCone(0.032, 0.14, 5, 0xfbbf24), palette.metal);
      sBaseSpike.rotation.x = -Math.PI / 2;
      sBaseSpike.position.z = -0.9 * h;
      staffGrp.add(sShaft, sCrown, sBaseSpike);
      attachPartToBone(rig, 'Weapon_R', staffGrp);

      // Levitating & spinning elemental crystal on Staff_Crystal bone
      const crystalMesh = new THREE.Mesh(
        registry.trackGeo(new THREE.OctahedronGeometry(0.11 * h, 0)),
        elementalTrimMat
      );
      crystalMesh.scale.set(0.75, 1.35, 0.75);
      attachPartToBone(rig, 'Staff_Crystal', crystalMesh);
    } else if (cls === 'assassin') {
      addSculptedFace(0xd6b89c, true);
      // Pointed charcoal-black shinobi hood + matte-black lower face mask
      addPart('Head', makeCone(0.2 * h, 0.34 * h, 6, 0x18181b, 0.03), palette.cloth, [0, 0.15 * h, -0.02], [-0.14, 0, 0]);
      addPart('Head', makeCyl(0.165 * h, 0.185 * h, 0.2 * h, 7, 0x18181b, 0.03, true, Math.PI * 0.35, Math.PI * 1.3), palette.cloth, [0, 0.07 * h, -0.02]);
      addPart('Head', makeBox(0.22 * h, 0.13 * h, 0.21 * h, 0x0f172a), palette.cloth, [0, 0.03 * h, 0.065 * h]);

      // Fitted matte-black shinobi tunic + waist sash + asymmetric shadow cloak
      addPart('Hips', makeCyl(0.145 * w, 0.195 * w, 0.28 * h, 7, 0x18181b), palette.cloth, [0, -0.03 * h, 0]);
      addPart('Chest', makeCyl(0.185 * w, 0.145 * w, 0.34 * h, 7, 0x18181b), palette.cloth, [0, 0.05 * h, 0], undefined, [1.04, 1, 0.78]);
      addPart('Hips', makeBox(0.31 * w, 0.065 * h, 0.23 * w, 0x0f172a), palette.matte, [0, 0.05 * h, 0]);
      addPart('Chest', makeCyl(0.23 * w, 0.31 * w, 0.2 * h, 8, 0x27272a), palette.cloth, [0, 0.16 * h, 0], [0.06, 0, -0.05], [1.08, 1, 0.92]);
      addPart('Chest', registry.trackGeo(new THREE.OctahedronGeometry(0.034, 0)), elementalTrimMat, [0.08 * w, 0.17 * h, 0.15 * w], undefined, undefined, false);

      addPart('Cloak_B', makeBox(0.42 * w, 0.88 * h, 0.045, 0x18181b, 0.035), palette.cloth, [0, -0.42 * h, -0.03]);
      addPart('Cloak_L', makeBox(0.17 * w, 0.82 * h, 0.13 * w, 0x27272a, 0.035), palette.cloth, [0.05 * w, -0.39 * h, 0.02]);
      addPart('Cloak_R', makeBox(0.17 * w, 0.82 * h, 0.13 * w, 0x27272a, 0.035), palette.cloth, [-0.05 * w, -0.39 * h, 0.02]);

      addLimbPair({
        upperHex: 0x18181b,
        upperMat: palette.cloth,
        foreHex: 0x0f172a,
        foreMat: palette.matte,
        handHex: 0x0f172a,
        thighHex: 0x18181b,
        thighMat: palette.cloth,
        shinHex: 0x0f172a,
        shinMat: palette.cloth,
        footHex: 0x090d16,
        footMat: palette.matte,
      });

      // Dual curved reverse-grip shinobi daggers
      const buildReverseDagger = () => {
        const dg = new THREE.Group();
        dg.rotation.x = -Math.PI * 0.12;
        const dGrip = new THREE.Mesh(makeCyl(0.018, 0.018, 0.17, 5, 0x0f172a), palette.matte);
        dGrip.rotation.x = Math.PI / 2;
        const dRing = new THREE.Mesh(registry.trackGeo(new THREE.TorusGeometry(0.032, 0.008, 4, 8)), elementalTrimMat);
        dRing.position.z = 0.09;
        const dShape = new THREE.Shape();
        dShape.moveTo(0, -0.026);
        dShape.quadraticCurveTo(-0.26, -0.038, -0.48, 0.055);
        dShape.quadraticCurveTo(-0.22, 0.015, 0, 0.026);
        dShape.closePath();
        const dGeo = colorizeGeometry(new THREE.ExtrudeGeometry(dShape, { depth: 0.018, bevelEnabled: false }), 0xcbd5e1, 0.02, registry);
        dGeo.rotateY(-Math.PI / 2);
        const dBlade = new THREE.Mesh(dGeo, palette.metal);
        dBlade.position.set(0.009, 0, -0.07);
        dBlade.castShadow = true;
        dg.add(dGrip, dRing, dBlade);
        return dg;
      };
      attachPartToBone(rig, 'Weapon_R', buildReverseDagger());
      attachPartToBone(rig, 'Weapon_L', buildReverseDagger());
    } else {
      // BERSERKER: Towering blonde muscular barbarian with spiked pauldrons/bracers, tattered kilt & colossal battleaxe
      addSculptedFace(0xd4a373);
      // Fierce brow + wild shoulder-length tawny-blonde mane
      addPart('Head', makeBox(0.14 * h, 0.024 * h, 0.04 * h, 0x78350f), palette.matte, [0, 0.11 * h, 0.14 * h]);
      addPart('Head', makeIco(0.178 * h, 1, 0xb48a3e, 0.045, 0.012), palette.cloth, [0, 0.12 * h, -0.02], undefined, [1.08, 0.98, 1.06]);
      addPart('Head', makeBox(0.32 * h, 0.36 * h, 0.12 * h, 0xa37a32, 0.05), palette.cloth, [0, -0.02 * h, -0.1 * h]);
      addPart('Head', makeCone(0.075 * h, 0.28 * h, 5, 0xb48a3e), palette.cloth, [0.14 * h, 0.0 * h, 0.04 * h], [3.0, 0, -0.2]);
      addPart('Head', makeCone(0.075 * h, 0.28 * h, 5, 0xb48a3e), palette.cloth, [-0.14 * h, 0.0 * h, 0.04 * h], [3.0, 0, 0.2]);

      // Broad bare muscular chest & abs + crossed leather harness
      addPart('Hips', makeCyl(0.16 * w, 0.16 * w, 0.2 * h, 8, 0x5c3a21), palette.matte, [0, 0.04 * h, 0]);
      addPart('Chest', makeCyl(0.22 * w, 0.16 * w, 0.36 * h, 8, 0xd4a373), palette.matte, [0, 0.06 * h, 0], undefined, [1.1, 1, 0.84]);
      addPart('Chest', makeBox(0.32 * w, 0.16 * h, 0.22 * w, 0xd9aa7b), palette.matte, [0, 0.12 * h, 0.03]);
      // Crossed dark-leather chest straps + iron buckle
      addPart('Chest', makeBox(0.38 * w, 0.055 * h, 0.25 * w, 0x5c3a21), palette.matte, [0, 0.08 * h, 0.02], [0, 0, 0.52]);
      addPart('Chest', makeBox(0.38 * w, 0.055 * h, 0.25 * w, 0x5c3a21), palette.matte, [0, 0.08 * h, 0.02], [0, 0, -0.52]);
      addPart('Chest', registry.trackGeo(new THREE.OctahedronGeometry(0.048, 0)), elementalTrimMat, [0, 0.08 * h, 0.16 * w], undefined, undefined, false);

      // Massive multi-spiked dark-iron pauldrons & spiked bracers
      const bPauldronGeo = makeIco(0.135 * w, 0, 0x57534e, 0.04);
      const spikeGeo = makeCone(0.038 * w, 0.16 * h, 4, 0xa8a29e);
      for (const side of [1, -1] as const) {
        const bone = side === 1 ? 'UpperArm_L' : 'UpperArm_R';
        addPart(bone, bPauldronGeo, palette.metal, [0.04 * w * side, 0.02 * h, 0], undefined, [1.15, 0.85, 1.1]);
        addPart(bone, spikeGeo, palette.metal, [0.13 * w * side, 0.1 * h, 0], [0, 0, -0.75 * side]);
        addPart(bone, spikeGeo, palette.metal, [0.06 * w * side, 0.14 * h, 0.05], [0.35, 0, -0.35 * side]);
        addPart(bone, spikeGeo, palette.metal, [0.06 * w * side, 0.14 * h, -0.05], [-0.35, 0, -0.35 * side]);

        const fBone = side === 1 ? 'Forearm_L' : 'Forearm_R';
        addPart(fBone, makeCyl(0.072 * lr, 0.065 * lr, 0.22 * h, 6, 0x57534e), palette.metal, [0, -0.13 * h, 0]);
        addPart(fBone, makeCone(0.028 * w, 0.11 * h, 4, 0xa8a29e), palette.metal, [0.07 * lr * side, -0.1 * h, 0], [0, 0, -1.2 * side]);
        addPart(fBone, makeCone(0.028 * w, 0.11 * h, 4, 0xa8a29e), palette.metal, [0.07 * lr * side, -0.18 * h, 0], [0, 0, -1.2 * side]);
      }

      // Tattered leather & dark-fur battle kilt
      addPart('Skirt_L', makeBox(0.13 * w, 0.38 * h, 0.24 * w, 0x6b4423, 0.05), palette.matte, [0.05 * w, -0.18 * h, 0], [0, 0, -0.16]);
      addPart('Skirt_R', makeBox(0.13 * w, 0.38 * h, 0.24 * w, 0x6b4423, 0.05), palette.matte, [-0.05 * w, -0.18 * h, 0], [0, 0, 0.16]);
      addPart('Skirt_B', makeBox(0.32 * w, 0.4 * h, 0.09 * w, 0x44403c, 0.05), palette.cloth, [0, -0.19 * h, -0.04], [0.15, 0, 0]);
      addPart('Hips', makeBox(0.16 * w, 0.38 * h, 0.06, 0x5c3a21, 0.05), palette.matte, [0, -0.2 * h, 0.15 * w], [-0.1, 0, 0]);

      addLimbPair({
        upperHex: 0xd4a373,
        upperMat: palette.matte,
        foreHex: 0x57534e,
        foreMat: palette.metal,
        handHex: 0xd4a373,
        thighHex: 0x44403c,
        thighMat: palette.cloth,
        shinHex: 0x57534e,
        shinMat: palette.metal,
        footHex: 0x4a2c18,
        footMat: palette.matte,
      });

      // Colossal jagged dark-iron battleaxe
      const axeGrp = new THREE.Group();
      axeGrp.rotation.set(Math.PI * 0.28, 0.22, 0);
      const haft = new THREE.Mesh(makeCyl(0.036, 0.032, 1.38, 6, 0x4a2c18), palette.matte);
      haft.rotation.x = Math.PI / 2;
      haft.position.z = 0.26;
      const axeShape = new THREE.Shape();
      axeShape.moveTo(0, -0.14);
      axeShape.lineTo(0.46, -0.36);
      axeShape.lineTo(0.62, 0);
      axeShape.lineTo(0.44, 0.38);
      axeShape.lineTo(0, 0.14);
      axeShape.closePath();
      const axeBladeGeo = colorizeGeometry(
        new THREE.ExtrudeGeometry(axeShape, { depth: 0.055, bevelEnabled: false }),
        0x64748b,
        0.035,
        registry
      );
      axeBladeGeo.rotateY(-Math.PI / 2);
      const axeHead = new THREE.Mesh(axeBladeGeo, palette.metal);
      axeHead.position.set(0.028, 0, 0.68);
      axeHead.castShadow = true;
      const backSpike = new THREE.Mesh(makeCone(0.065, 0.26, 4, 0x475569), palette.metal);
      backSpike.position.set(0, 0.16, 0.68);
      const axeRune = new THREE.Mesh(registry.trackGeo(new THREE.OctahedronGeometry(0.065, 0)), elementalTrimMat);
      axeRune.position.set(0, 0, 0.68);
      axeGrp.add(haft, axeHead, backSpike, axeRune);
      attachPartToBone(rig, 'Weapon_R', axeGrp);
    }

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

  // Element-specific orbiting sigils around the character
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

  // Melee Slash Arc Visual
  const slashGeo = registry.trackGeo(
    new THREE.RingGeometry(1.6, 5.2, 18, 1, -Math.PI * 0.48, Math.PI * 0.96).rotateX(-Math.PI / 2)
  );
  const slashMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff5a36,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const slashMesh = new THREE.Mesh(slashGeo, slashMat);
  slashMesh.position.y = 1.15;
  slashMesh.visible = false;

  group.add(slashMesh, elementalAuraGroup);

  return {
    group,
    slashMesh,
    slashMat,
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
  walker: ZombieMeshParts;
  runner: ZombieMeshParts;
  brute: ZombieMeshParts & { ring: THREE.BufferGeometry };
  spitter: ZombieMeshParts;
  exploder: ZombieMeshParts & { ring: THREE.BufferGeometry };
  boss: ZombieMeshParts & { ring: THREE.BufferGeometry };
}

export function createZombieTemplates(registry: ResourceRegistry): ZombieTemplateSet {
  const ring = registry.trackGeo(new THREE.RingGeometry(1.15, 1.55, 18).rotateX(-Math.PI / 2));
  const exploderRing = registry.trackGeo(new THREE.RingGeometry(3.4, 4.2, 28).rotateX(-Math.PI / 2));
  const bossRing = registry.trackGeo(new THREE.RingGeometry(4.8, 5.8, 36).rotateX(-Math.PI / 2));

  const walkerTorso = new THREE.CylinderGeometry(0.46, 0.36, 1.05, 7);
  const runnerTorso = new THREE.CylinderGeometry(0.4, 0.3, 0.98, 7);
  const bruteTorso = new THREE.CylinderGeometry(0.76, 0.56, 1.38, 8);
  const spitterTorso = new THREE.CylinderGeometry(0.52, 0.38, 1.02, 7);
  const exploderTorso = new THREE.IcosahedronGeometry(0.68, 1);
  const bossTorso = new THREE.CylinderGeometry(1.12, 0.82, 1.85, 8);

  const makeArmGeo = (topR: number, botR: number, len: number, segs: number, hex: number) => {
    const g = new THREE.CylinderGeometry(topR, botR, len, segs);
    g.translate(0, -len * 0.45, 0);
    return colorizeGeometry(g, hex, 0.04, registry);
  };

  return {
    walker: {
      leg: colorizeGeometry(new THREE.CylinderGeometry(0.15, 0.12, 0.78, 6), 0x334155, 0.03, registry),
      boot: colorizeGeometry(new THREE.BoxGeometry(0.26, 0.18, 0.38), 0x1e293b, 0.03, registry),
      torso: colorizeGeometry(walkerTorso, 0x3f6212, 0.05, registry),
      arm: makeArmGeo(0.13, 0.1, 0.86, 6, 0x65a30d),
      head: colorizeGeometry(new THREE.IcosahedronGeometry(0.38, 1), 0x84cc16, 0.05, registry, 0.025),
      accent: colorizeGeometry(new THREE.TorusGeometry(0.32, 0.09, 5, 7), 0x713f12, 0.04, registry),
    },
    runner: {
      leg: colorizeGeometry(new THREE.CylinderGeometry(0.13, 0.1, 0.82, 6), 0x1e293b, 0.03, registry),
      boot: colorizeGeometry(new THREE.BoxGeometry(0.24, 0.16, 0.38), 0x0f172a, 0.03, registry),
      torso: colorizeGeometry(runnerTorso, 0xb91c1c, 0.05, registry),
      arm: makeArmGeo(0.11, 0.09, 0.9, 6, 0xa3e635),
      head: colorizeGeometry(new THREE.IcosahedronGeometry(0.35, 1), 0xbef264, 0.05, registry, 0.025),
      accent: colorizeGeometry(new THREE.IcosahedronGeometry(0.39, 1), 0x7f1d1d, 0.04, registry),
    },
    brute: {
      leg: colorizeGeometry(new THREE.CylinderGeometry(0.24, 0.2, 0.88, 7), 0x1f2937, 0.03, registry),
      boot: colorizeGeometry(new THREE.BoxGeometry(0.4, 0.24, 0.54), 0x0f172a, 0.03, registry),
      torso: colorizeGeometry(bruteTorso, 0xd97706, 0.05, registry),
      arm: makeArmGeo(0.22, 0.17, 1.15, 7, 0x4d7c0f),
      head: colorizeGeometry(new THREE.IcosahedronGeometry(0.46, 1), 0x65a30d, 0.05, registry, 0.03),
      accent: colorizeGeometry(new THREE.SphereGeometry(0.52, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.55), 0xfacc15, 0.03, registry),
      ring,
    },
    spitter: {
      leg: colorizeGeometry(new THREE.CylinderGeometry(0.14, 0.11, 0.76, 6), 0x1a2e1a, 0.03, registry),
      boot: colorizeGeometry(new THREE.BoxGeometry(0.25, 0.16, 0.36), 0x0f172a, 0.03, registry),
      torso: colorizeGeometry(spitterTorso, 0x1a2e1a, 0.05, registry),
      arm: makeArmGeo(0.12, 0.1, 0.88, 6, 0x365314),
      head: colorizeGeometry(new THREE.IcosahedronGeometry(0.38, 1), 0x4d7c0f, 0.04, registry, 0.025),
      accent: registry.trackGeo(new THREE.IcosahedronGeometry(0.42, 1)),
    },
    exploder: {
      leg: colorizeGeometry(new THREE.CylinderGeometry(0.15, 0.12, 0.78, 6), 0x2e1a1a, 0.03, registry),
      boot: colorizeGeometry(new THREE.BoxGeometry(0.26, 0.18, 0.38), 0x1c1917, 0.03, registry),
      torso: colorizeGeometry(exploderTorso, 0x450a0a, 0.05, registry),
      arm: makeArmGeo(0.13, 0.11, 0.82, 6, 0x7f1d1d),
      head: colorizeGeometry(new THREE.IcosahedronGeometry(0.34, 1), 0x991b1b, 0.04, registry, 0.02),
      accent: registry.trackGeo(new THREE.OctahedronGeometry(0.46, 0)),
      ring: exploderRing,
    },
    boss: {
      leg: colorizeGeometry(new THREE.CylinderGeometry(0.34, 0.28, 1.15, 8), 0x1e1b4b, 0.04, registry),
      boot: colorizeGeometry(new THREE.BoxGeometry(0.56, 0.32, 0.72), 0x090d16, 0.03, registry),
      torso: colorizeGeometry(bossTorso, 0x2e1a2e, 0.05, registry),
      arm: makeArmGeo(0.32, 0.25, 1.65, 8, 0x4a044e),
      head: colorizeGeometry(new THREE.IcosahedronGeometry(0.62, 1), 0x581c87, 0.05, registry, 0.03),
      accent: registry.trackGeo(new THREE.TorusGeometry(0.58, 0.11, 6, 12)),
      ring: bossRing,
    },
  };
}

export interface ZombieEntity {
  id: number;
  kind: ZombieKind;
  eliteElement?: ElementType;
  bossName?: string;
  bossChargeDir?: THREE.Vector3;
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
  telegraphRing: THREE.Mesh | null;
  flashMeshes: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  radius: number;
  scoreValue: number;
  primedElement?: string | null;
  primedTimer?: number;
  telegraphTimer?: number;
  behaviorRole?: 'rusher' | 'zoner' | 'bruiser' | 'flanker';
  state: 'wander' | 'chase' | 'windup' | 'attack' | 'charge';
  wanderAngle: number;
  wanderTimer: number;
  attackCd: number;
  windupTimer: number;
  hitFlash: number;
  walkPhase: number;
}

let nextZombieId = 1;

interface EntitySharedCache {
  bruteRingMat: THREE.MeshBasicMaterial;
  exploderRingMat: THREE.MeshBasicMaterial;
  bossRingMat: THREE.MeshBasicMaterial;
  acidEmissiveMat: THREE.MeshBasicMaterial;
  volatileEmissiveMat: THREE.MeshBasicMaterial;
  plagueBoilMat: THREE.MeshBasicMaterial;
  goldCrownMat: THREE.MeshBasicMaterial;
  eliteCrownGeo: THREE.BufferGeometry;
  bossHornGeo: THREE.BufferGeometry;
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
  projMats: Map<number, THREE.MeshBasicMaterial>;
}

const entityCacheMap = new WeakMap<ResourceRegistry, EntitySharedCache>();

function getEntityCache(registry: ResourceRegistry): EntitySharedCache {
  let c = entityCacheMap.get(registry);
  if (c) return c;
  c = {
    bruteRingMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    exploderRingMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff3100,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    bossRingMat: registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xff0055,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    ),
    acidEmissiveMat: registry.trackMat(new THREE.MeshBasicMaterial({ color: 0x39ff14 })),
    volatileEmissiveMat: registry.trackMat(new THREE.MeshBasicMaterial({ color: 0xff3100 })),
    plagueBoilMat: registry.trackMat(new THREE.MeshBasicMaterial({ color: 0xff0055 })),
    goldCrownMat: registry.trackMat(new THREE.MeshBasicMaterial({ color: 0xfbbf24 })),
    eliteCrownGeo: registry.trackGeo(new THREE.TorusGeometry(0.42, 0.06, 5, 10).rotateX(Math.PI / 2)),
    bossHornGeo: registry.trackGeo(new THREE.ConeGeometry(0.22, 0.75, 5)),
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
    projAcidGeo: registry.trackGeo(new THREE.DodecahedronGeometry(0.28, 0)),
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
  eliteElement?: ElementType,
  elementHex?: number,
  bossName?: string
): ZombieEntity {
  const tpl = templates[kind];
  const cache = getEntityCache(registry);
  const group = new THREE.Group();
  group.position.set(x, 0, z);

  const isBoss = kind === 'boss';
  const isBrute = kind === 'brute';

  const shadow = new THREE.Mesh(palette.shadowGeo, palette.contactShadow);
  shadow.position.y = 0.03;
  if (isBoss) shadow.scale.setScalar(2.35);
  else if (isBrute) shadow.scale.setScalar(1.45);
  else if (kind === 'exploder') shadow.scale.setScalar(1.2);
  group.add(shadow);

  const legSpread = isBoss ? 0.62 : isBrute ? 0.4 : 0.22;
  const legTopY = isBoss ? 1.15 : isBrute ? 0.88 : 0.78;
  const torsoY = isBoss ? 2.05 : isBrute ? 1.56 : 1.26;
  const armY = isBoss ? 2.55 : isBrute ? 1.86 : 1.52;
  const armSpread = isBoss ? 1.32 : isBrute ? 0.86 : 0.52;
  const headY = isBoss ? 3.35 : isBrute ? 2.58 : 2.08;

  const makeZLeg = (ox: number) => {
    const lg = new THREE.Group();
    lg.position.set(ox, legTopY, 0);
    const lMesh = new THREE.Mesh(tpl.leg, palette.cloth);
    lMesh.position.y = -legTopY * 0.5;
    lMesh.castShadow = true;
    const bMesh = new THREE.Mesh(tpl.boot, palette.matte);
    bMesh.position.set(0, -legTopY + 0.09, 0.06);
    bMesh.castShadow = true;
    lg.add(lMesh, bMesh);
    return { lg, lMesh };
  };

  const { lg: leftLeg, lMesh: lLegMesh } = makeZLeg(-legSpread);
  const { lg: rightLeg, lMesh: rLegMesh } = makeZLeg(legSpread);

  const torso = new THREE.Mesh(tpl.torso, palette.cloth);
  torso.position.set(0, torsoY, 0);
  torso.scale.set(kind === 'exploder' ? 1.18 : 1, 1, kind === 'exploder' ? 1.18 : 0.78);
  torso.castShadow = true;

  const leftArm = new THREE.Mesh(tpl.arm, palette.matte);
  leftArm.rotation.x = -Math.PI / 2;
  leftArm.position.set(-armSpread, armY, 0.08);
  leftArm.castShadow = true;

  const rightArm = new THREE.Mesh(tpl.arm, palette.matte);
  rightArm.rotation.x = -Math.PI / 2;
  rightArm.position.set(armSpread, armY, 0.08);
  rightArm.castShadow = true;

  const head = new THREE.Mesh(tpl.head, palette.matte);
  head.position.set(0, headY, kind === 'spitter' ? 0.22 : 0.08);
  head.castShadow = true;

  const accentMat =
    kind === 'spitter'
      ? cache.acidEmissiveMat
      : kind === 'exploder'
      ? cache.volatileEmissiveMat
      : isBoss
      ? cache.goldCrownMat
      : isBrute
      ? palette.metal
      : palette.cloth;
  const accent = new THREE.Mesh(tpl.accent, accentMat);
  if (kind === 'walker') {
    accent.rotation.x = Math.PI / 2;
    accent.position.set(0, torsoY + 0.48, 0.02);
  } else if (kind === 'runner') {
    accent.position.set(0, headY + 0.04, -0.04);
  } else if (kind === 'spitter') {
    // Glowing toxic dorsal venom sac + throat pouch
    accent.position.set(0, torsoY + 0.28, -0.32);
    accent.scale.set(1.1, 1.25, 1.1);
    const throatSac = new THREE.Mesh(cache.projAcidGeo, cache.acidEmissiveMat);
    throatSac.position.set(0, headY - 0.16, 0.34);
    group.add(throatSac);
  } else if (kind === 'exploder') {
    // Pulsing magma core erupting out of chest
    accent.position.set(0, torsoY + 0.08, 0.32);
    accent.scale.setScalar(1.15);
  } else if (isBoss) {
    // Plague Titan golden crown + twin horns + glowing plague boils
    accent.rotation.x = Math.PI / 2;
    accent.position.set(0, headY + 0.46, 0);
    const hornL = new THREE.Mesh(cache.bossHornGeo, cache.goldCrownMat);
    hornL.position.set(-0.55, headY + 0.55, 0.05);
    hornL.rotation.z = 0.48;
    const hornR = new THREE.Mesh(cache.bossHornGeo, cache.goldCrownMat);
    hornR.position.set(0.55, headY + 0.55, 0.05);
    hornR.rotation.z = -0.48;
    const boilChest = new THREE.Mesh(cache.projOrbGeo, cache.plagueBoilMat);
    boilChest.position.set(0, torsoY + 0.2, 0.72);
    boilChest.scale.setScalar(1.35);
    const boilShoulderL = new THREE.Mesh(cache.projOrbGeo, cache.plagueBoilMat);
    boilShoulderL.position.set(-1.12, armY + 0.35, 0);
    const boilShoulderR = new THREE.Mesh(cache.projOrbGeo, cache.plagueBoilMat);
    boilShoulderR.position.set(1.12, armY + 0.35, 0);
    group.add(hornL, hornR, boilChest, boilShoulderL, boilShoulderR);
  } else {
    accent.position.set(0, headY + 0.14, 0.08);
  }
  accent.castShadow = !isBoss && kind !== 'spitter' && kind !== 'exploder';

  let telegraphRing: THREE.Mesh | null = null;
  if (isBrute || kind === 'exploder' || isBoss) {
    const ringGeo = isBoss ? templates.boss.ring : kind === 'exploder' ? templates.exploder.ring : templates.brute.ring;
    const ringMat = isBoss ? cache.bossRingMat : kind === 'exploder' ? cache.exploderRingMat : cache.bruteRingMat;
    telegraphRing = new THREE.Mesh(ringGeo, ringMat);
    telegraphRing.position.y = 0.08;
    telegraphRing.visible = false;
    group.add(telegraphRing);
  }

  let eliteCrown: THREE.Group | undefined;
  if (eliteElement && elementHex !== undefined) {
    eliteCrown = new THREE.Group();
    eliteCrown.position.set(0, headY + (isBoss ? 0.92 : 0.58), 0);
    let elMat = cache.projMats.get(elementHex);
    if (!elMat) {
      elMat = registry.trackMat(new THREE.MeshBasicMaterial({ color: elementHex }));
      cache.projMats.set(elementHex, elMat);
    }
    const halo = new THREE.Mesh(cache.eliteCrownGeo, cache.goldCrownMat);
    const gem = new THREE.Mesh(cache.orbGeoSm, elMat);
    gem.position.y = 0.22;
    eliteCrown.add(halo, gem);
    if (isBoss) eliteCrown.scale.setScalar(1.65);
    group.add(eliteCrown);
  }

  group.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, accent);

  const baseStats =
    kind === 'runner'
      ? { hp: 24, speed: 12.6, damage: 10, radius: 0.68, scoreValue: 150 }
      : isBrute
      ? { hp: 78, speed: 6.2, damage: 22, radius: 1.15, scoreValue: 300 }
      : kind === 'spitter'
      ? { hp: 32, speed: 7.4, damage: 14, radius: 0.78, scoreValue: 220 }
      : kind === 'exploder'
      ? { hp: 28, speed: 13.4, damage: 30, radius: 0.85, scoreValue: 240 }
      : isBoss
      ? { hp: 520, speed: 7.2, damage: 28, radius: 1.85, scoreValue: 1500 }
      : { hp: 36, speed: 8.6, damage: 12, radius: 0.76, scoreValue: 100 };

  const eliteMult = eliteElement && !isBoss ? 1.85 : 1;
  if (eliteElement && !isBoss) {
    group.scale.setScalar(1.18);
  }

  return {
    id: nextZombieId++,
    kind,
    eliteElement,
    bossName,
    bossChargeDir: isBoss ? new THREE.Vector3(0, 0, 1) : undefined,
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
    telegraphRing,
    flashMeshes: [
      { mesh: torso, defaultMat: palette.cloth },
      { mesh: head, defaultMat: palette.matte },
      { mesh: leftArm, defaultMat: palette.matte },
      { mesh: rightArm, defaultMat: palette.matte },
      { mesh: lLegMesh, defaultMat: palette.cloth },
      { mesh: rLegMesh, defaultMat: palette.cloth },
    ],
    hp: Math.round(baseStats.hp * eliteMult),
    maxHp: Math.round(baseStats.hp * eliteMult),
    speed: baseStats.speed * (eliteElement && !isBoss ? 1.12 : 1),
    damage: Math.round(baseStats.damage * (eliteElement && !isBoss ? 1.2 : 1)),
    radius: baseStats.radius * (eliteElement && !isBoss ? 1.15 : 1),
    scoreValue: Math.round(baseStats.scoreValue * (eliteElement && !isBoss ? 2 : 1)),
    state: 'wander',
    wanderAngle: Math.random() * Math.PI * 2,
    wanderTimer: 1 + Math.random() * 2,
    attackCd: 0,
    windupTimer: 0,
    hitFlash: 0,
    walkPhase: Math.random() * Math.PI * 2,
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
  kind: 'arrow' | 'orb' | 'wave' | 'acid';
  fromEnemy?: boolean;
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
  kind: 'arrow' | 'orb' | 'wave' | 'acid',
  colorHex: number,
  registry: ResourceRegistry,
  fromEnemy = false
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
    life = 1.65;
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
  };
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

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  scale: number;
  rx: number;
  ry: number;
}

export class ParticlePool {
  public readonly mesh: THREE.InstancedMesh;
  private slots: ParticleSlot[] = [];
  private readonly capacity = 140;
  private readonly dummy = new THREE.Object3D();
  private readonly colorScratch = new THREE.Color();

  constructor(scene: THREE.Scene, registry: ResourceRegistry) {
    const geo = registry.trackGeo(new THREE.IcosahedronGeometry(0.22, 0));
    const mat = registry.trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        flatShading: true,
        roughness: 0.65,
        metalness: 0.05,
      })
    );
    this.mesh = new THREE.InstancedMesh(geo, mat, this.capacity);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < this.capacity; i++) {
      this.slots.push({
        active: false,
        life: 0,
        maxLife: 0.5,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        scale: 0,
        rx: 0,
        ry: 0,
      });
      this.dummy.position.set(0, -50, 0);
      this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      this.mesh.setColorAt(i, this.colorScratch.setHex(0x84cc16));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    scene.add(this.mesh);
  }

  public burst(x: number, y: number, z: number, colorHex: number, count = 10, speed = 7): void {
    let spawned = 0;
    this.colorScratch.setHex(colorHex);
    for (let i = 0; i < this.capacity && spawned < count; i++) {
      const s = this.slots[i];
      if (!s.active) {
        s.active = true;
        s.life = 0.28 + Math.random() * 0.28;
        s.maxLife = s.life;
        s.x = x + (Math.random() - 0.5) * 0.5;
        s.y = y + (Math.random() - 0.5) * 0.4;
        s.z = z + (Math.random() - 0.5) * 0.5;
        const a = Math.random() * Math.PI * 2;
        const spd = (0.4 + Math.random() * 0.8) * speed;
        s.vx = Math.cos(a) * spd;
        s.vy = 2.5 + Math.random() * speed * 0.7;
        s.vz = Math.sin(a) * spd;
        s.scale = 0.65 + Math.random() * 0.85;
        s.rx = Math.random() * 6;
        s.ry = Math.random() * 6;
        this.mesh.setColorAt(i, this.colorScratch);
        spawned++;
      }
    }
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
      s.vy -= 18 * dt;
      s.x += s.vx * dt;
      s.y = Math.max(0.15, s.y + s.vy * dt);
      s.z += s.vz * dt;
      s.rx += 8 * dt;
      s.ry += 6 * dt;

      const t = s.life / s.maxLife;
      this.dummy.position.set(s.x, s.y, s.z);
      this.dummy.rotation.set(s.rx, s.ry, 0);
      this.dummy.scale.setScalar(s.scale * t);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
