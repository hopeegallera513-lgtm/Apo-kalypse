// @ts-nocheck
import * as THREE from './three-shim';
import { CHARACTER_MOVESETS, CharacterClassId } from './characterMovesets';
import {
  buildClassCombatClips,
  buildClassDashClip,
  buildClassGaitClip,
  buildClassIdleClip,
  makeRelPosTrack,
  makeRelRotTrack,
  resolveCharacterClipName,
} from './characterClipsV2';

export type HumanoidBoneName =
  | 'Root'
  | 'Hips'
  | 'Aura_Root'
  | 'Spine'
  | 'Chest'
  | 'Neck'
  | 'Head'
  | 'Hair_B_1'
  | 'Hair_B_2'
  | 'Clavicle_L'
  | 'UpperArm_L'
  | 'Forearm_L'
  | 'Hand_L'
  | 'Weapon_L'
  | 'Clavicle_R'
  | 'UpperArm_R'
  | 'Forearm_R'
  | 'Hand_R'
  | 'Weapon_R'
  | 'Back_Mount'
  | 'Cloak_L'
  | 'Cloak_L_2'
  | 'Cloak_L_3'
  | 'Cloak_R'
  | 'Cloak_R_2'
  | 'Cloak_R_3'
  | 'Cloak_B'
  | 'Cloak_B_2'
  | 'Cloak_B_3'
  | 'Skirt_L'
  | 'Skirt_L_2'
  | 'Skirt_R'
  | 'Skirt_R_2'
  | 'Skirt_B'
  | 'Skirt_B_2'
  | 'Skirt_F'
  | 'Skirt_F_2'
  | 'Staff_Crystal'
  | 'Thigh_L'
  | 'Shin_L'
  | 'Foot_L'
  | 'Toe_L'
  | 'Thigh_R'
  | 'Shin_R'
  | 'Foot_R'
  | 'Toe_R';

export interface ClassRigProportions {
  classId: CharacterClassId;
  heightScale: number;
  shoulderWidthScale: number;
  limbRadiusScale: number;
  strideSpeedMultiplier: number;
  hipSwayAmplitude: number;
  torsoLeanRad: number;
  restPose: Partial<Record<HumanoidBoneName, [number, number, number]>>;
  secondaryBones: HumanoidBoneName[];
}

export const CLASS_RIG_PROPORTIONS: Record<CharacterClassId, ClassRigProportions> = {
  saber: {
    classId: 'saber',
    heightScale: 0.96,
    shoulderWidthScale: 0.98,
    limbRadiusScale: 1.0,
    strideSpeedMultiplier: 1.0,
    hipSwayAmplitude: 0.04,
    torsoLeanRad: 0.04,
    restPose: {
      UpperArm_R: [0.22, 0.0, -0.26],
      Forearm_R: [-0.52, 0.14, 0.0],
      UpperArm_L: [0.14, 0.0, 0.24],
      Forearm_L: [-0.34, -0.1, 0.0],
    },
    secondaryBones: ['Skirt_L', 'Skirt_L_2', 'Skirt_R', 'Skirt_R_2', 'Skirt_B', 'Skirt_B_2', 'Skirt_F', 'Skirt_F_2', 'Hair_B_1', 'Hair_B_2'],
  },
  archer: {
    classId: 'archer',
    heightScale: 0.95,
    shoulderWidthScale: 0.92,
    limbRadiusScale: 0.92,
    strideSpeedMultiplier: 1.12,
    hipSwayAmplitude: 0.045,
    torsoLeanRad: 0.08,
    restPose: {
      UpperArm_L: [-0.48, 0.3, 0.28],
      Forearm_L: [-0.45, 0.0, 0.0],
      UpperArm_R: [0.18, -0.22, -0.24],
      Forearm_R: [-0.7, 0.0, 0.0],
    },
    secondaryBones: ['Cloak_L', 'Cloak_L_2', 'Cloak_L_3', 'Cloak_R', 'Cloak_R_2', 'Cloak_R_3', 'Cloak_B', 'Cloak_B_2', 'Cloak_B_3', 'Hair_B_1', 'Hair_B_2', 'Back_Mount'],
  },
  lancer: {
    classId: 'lancer',
    heightScale: 1.06,
    shoulderWidthScale: 1.06,
    limbRadiusScale: 1.04,
    strideSpeedMultiplier: 1.08,
    hipSwayAmplitude: 0.035,
    torsoLeanRad: 0.06,
    restPose: {
      UpperArm_R: [-0.32, 0.0, -0.24],
      Forearm_R: [-0.82, 0.0, 0.0],
      UpperArm_L: [0.1, 0.0, 0.22],
      Forearm_L: [-0.38, 0.0, 0.0],
    },
    secondaryBones: ['Skirt_L', 'Skirt_L_2', 'Skirt_R', 'Skirt_R_2', 'Skirt_B', 'Skirt_B_2'],
  },
  rider: {
    classId: 'rider',
    heightScale: 0.84,
    shoulderWidthScale: 0.86,
    limbRadiusScale: 0.88,
    strideSpeedMultiplier: 1.24,
    hipSwayAmplitude: 0.055,
    torsoLeanRad: 0.11,
    restPose: {
      UpperArm_R: [0.18, 0.0, -0.24],
      Forearm_R: [-0.45, 0.0, 0.0],
      UpperArm_L: [0.18, 0.0, 0.24],
      Forearm_L: [-0.45, 0.0, 0.0],
    },
    secondaryBones: ['Cloak_L', 'Cloak_L_2', 'Cloak_L_3', 'Cloak_R', 'Cloak_R_2', 'Cloak_R_3', 'Cloak_B', 'Cloak_B_2', 'Cloak_B_3', 'Skirt_L', 'Skirt_L_2', 'Skirt_R', 'Skirt_R_2', 'Skirt_B', 'Skirt_B_2', 'Back_Mount'],
  },
  caster: {
    classId: 'caster',
    heightScale: 1.0,
    shoulderWidthScale: 0.9,
    limbRadiusScale: 0.9,
    strideSpeedMultiplier: 0.95,
    hipSwayAmplitude: 0.035,
    torsoLeanRad: 0.02,
    restPose: {
      UpperArm_R: [-0.28, 0.0, -0.2],
      Forearm_R: [-0.92, 0.0, 0.0],
      UpperArm_L: [0.1, 0.0, 0.18],
      Forearm_L: [-0.28, 0.0, 0.0],
    },
    secondaryBones: ['Skirt_L', 'Skirt_L_2', 'Skirt_R', 'Skirt_R_2', 'Skirt_B', 'Skirt_B_2', 'Hair_B_1', 'Hair_B_2', 'Staff_Crystal'],
  },
  assassin: {
    classId: 'assassin',
    heightScale: 0.95,
    shoulderWidthScale: 0.94,
    limbRadiusScale: 0.92,
    strideSpeedMultiplier: 1.28,
    hipSwayAmplitude: 0.04,
    torsoLeanRad: 0.15,
    restPose: {
      UpperArm_R: [0.22, -0.2, -0.32],
      Forearm_R: [-0.68, 0.0, 0.0],
      UpperArm_L: [0.22, 0.2, 0.32],
      Forearm_L: [-0.68, 0.0, 0.0],
    },
    secondaryBones: ['Cloak_L', 'Cloak_L_2', 'Cloak_L_3', 'Cloak_R', 'Cloak_R_2', 'Cloak_R_3', 'Cloak_B', 'Cloak_B_2', 'Cloak_B_3', 'Skirt_L', 'Skirt_L_2', 'Skirt_R', 'Skirt_R_2', 'Skirt_B', 'Skirt_B_2', 'Skirt_F', 'Skirt_F_2'],
  },
  berserker: {
    classId: 'berserker',
    heightScale: 1.18,
    shoulderWidthScale: 1.38,
    limbRadiusScale: 1.45,
    strideSpeedMultiplier: 0.88,
    hipSwayAmplitude: 0.065,
    torsoLeanRad: 0.13,
    restPose: {
      UpperArm_R: [0.26, -0.15, -0.38],
      Forearm_R: [-0.58, 0.0, 0.0],
      UpperArm_L: [0.2, 0.15, 0.36],
      Forearm_L: [-0.48, 0.0, 0.0],
    },
    secondaryBones: ['Skirt_L', 'Skirt_L_2', 'Skirt_R', 'Skirt_R_2', 'Skirt_B', 'Skirt_B_2', 'Skirt_F', 'Skirt_F_2', 'Hair_B_1', 'Hair_B_2'],
  },
};

export interface RigSockets {
  weapon_R: THREE.Object3D;
  weapon_L: THREE.Object3D;
  back_mount: THREE.Object3D;
  aura_root: THREE.Object3D;
  weapon_base_R: THREE.Object3D;
  weapon_tip_R: THREE.Object3D;
}

export interface CharacterRig {
  classId: CharacterClassId;
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: Record<HumanoidBoneName, THREE.Bone>;
  sockets: RigSockets;
  restQuaternions: Record<HumanoidBoneName, THREE.Quaternion>;
  restPositions: Record<HumanoidBoneName, THREE.Vector3>;
  clips: Record<string, THREE.AnimationClip>;
}

export function buildHumanoidRig(classId: CharacterClassId): CharacterRig {
  const profile = CLASS_RIG_PROPORTIONS[classId];
  const h = profile.heightScale;
  const w = profile.shoulderWidthScale;

  const bones = {} as Record<HumanoidBoneName, THREE.Bone>;
  const restQuaternions = {} as Record<HumanoidBoneName, THREE.Quaternion>;
  const restPositions = {} as Record<HumanoidBoneName, THREE.Vector3>;

  const createBone = (
    name: HumanoidBoneName,
    parent: THREE.Bone | null,
    pos: [number, number, number],
    rotEuler?: [number, number, number]
  ): THREE.Bone => {
    const bone = new THREE.Bone();
    bone.name = name;
    bone.position.set(pos[0], pos[1], pos[2]);
    if (rotEuler) {
      bone.rotation.set(rotEuler[0], rotEuler[1], rotEuler[2]);
    }
    if (parent) {
      parent.add(bone);
    }
    bones[name] = bone;
    return bone;
  };

  const rootBone = createBone('Root', null, [0, 0, 0]);
  const hips = createBone('Hips', rootBone, [0, 0.92 * h, 0]);
  const auraRootBone = createBone('Aura_Root', hips, [0, 0, 0]);
  const spine = createBone('Spine', hips, [0, 0.14 * h, 0]);
  const chest = createBone('Chest', spine, [0, 0.22 * h, 0]);
  const neck = createBone('Neck', chest, [0, 0.22 * h, 0]);
  const head = createBone('Head', neck, [0, 0.1 * h, 0]);
  const hairB1 = createBone('Hair_B_1', head, [0, 0.06 * h, -0.105 * w]);
  createBone('Hair_B_2', hairB1, [0, -0.19 * h, -0.025 * w]);

  const clavL = createBone('Clavicle_L', chest, [0.06 * w, 0.18 * h, 0]);
  const upperArmL = createBone('UpperArm_L', clavL, [0.13 * w, 0, 0]);
  const forearmL = createBone('Forearm_L', upperArmL, [0, -0.26 * h, 0]);
  const handL = createBone('Hand_L', forearmL, [0, -0.24 * h, 0]);
  const weaponL = createBone('Weapon_L', handL, [0, -0.06 * h, 0.04]);

  const clavR = createBone('Clavicle_R', chest, [-0.06 * w, 0.18 * h, 0]);
  const upperArmR = createBone('UpperArm_R', clavR, [-0.13 * w, 0, 0]);
  const forearmR = createBone('Forearm_R', upperArmR, [0, -0.26 * h, 0]);
  const handR = createBone('Hand_R', forearmR, [0, -0.24 * h, 0]);
  const weaponR = createBone('Weapon_R', handR, [0, -0.06 * h, 0.04]);

  createBone('Staff_Crystal', weaponR, [0, 0.0, 0.98 * h]);
  const backMountBone = createBone('Back_Mount', chest, [0, 0.1 * h, -0.15 * w]);

  const cloakL1 = createBone('Cloak_L', chest, [0.16 * w, 0.16 * h, -0.1 * w]);
  const cloakL2 = createBone('Cloak_L_2', cloakL1, [0.04 * w, -0.29 * h, -0.04 * w]);
  createBone('Cloak_L_3', cloakL2, [0.04 * w, -0.30 * h, -0.04 * w]);

  const cloakR1 = createBone('Cloak_R', chest, [-0.16 * w, 0.16 * h, -0.1 * w]);
  const cloakR2 = createBone('Cloak_R_2', cloakR1, [-0.04 * w, -0.29 * h, -0.04 * w]);
  createBone('Cloak_R_3', cloakR2, [-0.04 * w, -0.30 * h, -0.04 * w]);

  const cloakB1 = createBone('Cloak_B', chest, [0, 0.16 * h, -0.15 * w]);
  const cloakB2 = createBone('Cloak_B_2', cloakB1, [0, -0.29 * h, -0.05 * w]);
  createBone('Cloak_B_3', cloakB2, [0, -0.30 * h, -0.05 * w]);

  const skirtL1 = createBone('Skirt_L', hips, [0.15 * w, -0.02 * h, 0]);
  createBone('Skirt_L_2', skirtL1, [0.04 * w, -0.28 * h, 0]);

  const skirtR1 = createBone('Skirt_R', hips, [-0.15 * w, -0.02 * h, 0]);
  createBone('Skirt_R_2', skirtR1, [-0.04 * w, -0.28 * h, 0]);

  const skirtB1 = createBone('Skirt_B', hips, [0, -0.02 * h, -0.14 * w]);
  createBone('Skirt_B_2', skirtB1, [0, -0.28 * h, -0.04 * w]);

  const skirtF1 = createBone('Skirt_F', hips, [0, -0.02 * h, 0.13 * w]);
  createBone('Skirt_F_2', skirtF1, [0, -0.28 * h, 0.03 * w]);

  const thighL = createBone('Thigh_L', hips, [0.105 * w, -0.04 * h, 0]);
  const shinL = createBone('Shin_L', thighL, [0, -0.4 * h, 0]);
  const footL = createBone('Foot_L', shinL, [0, -0.4 * h, 0]);
  createBone('Toe_L', footL, [0, -0.06 * h, 0.12 * h]);

  const thighR = createBone('Thigh_R', hips, [-0.105 * w, -0.04 * h, 0]);
  const shinR = createBone('Shin_R', thighR, [0, -0.4 * h, 0]);
  const footR = createBone('Foot_R', shinR, [0, -0.4 * h, 0]);
  createBone('Toe_R', footR, [0, -0.06 * h, 0.12 * h]);

  // Compute clean neutral T/A bind-pose inverses BEFORE applying profile.restPose
  const root = new THREE.Group();
  root.name = `RigRoot_${classId}`;
  root.add(rootBone);
  root.updateMatrixWorld(true);

  const boneList = Object.values(bones);
  const skeleton = new THREE.Skeleton(boneList);
  skeleton.calculateInverses();

  const tmpEuler = new THREE.Euler();
  for (const b of boneList) {
    const key = b.name as HumanoidBoneName;
    const euler = profile.restPose[key];
    if (euler) {
      tmpEuler.set(euler[0], euler[1], euler[2]);
      restQuaternions[key] = new THREE.Quaternion().setFromEuler(tmpEuler);
    } else {
      restQuaternions[key] = b.quaternion.clone();
    }
    restPositions[key] = b.position.clone();
  }

  const makeSocket = (socketName: string, parent: THREE.Object3D): THREE.Object3D => {
    const anchor = new THREE.Object3D();
    anchor.name = socketName;
    parent.add(anchor);
    return anchor;
  };
  const weapon_R = makeSocket('socket_weapon_R', weaponR);
  const weapon_L = makeSocket('socket_weapon_L', weaponL);
  const back_mount = makeSocket('socket_back_mount', backMountBone);
  const aura_root = makeSocket('socket_aura_root', auraRootBone);
  const weapon_base_R = makeSocket('socket_weapon_base_R', weapon_R);
  const weapon_tip_R = makeSocket('socket_weapon_tip_R', weapon_R);
  weapon_tip_R.position.set(0, 0, 1.0 * h);

  const rig: CharacterRig = {
    classId,
    root,
    skeleton,
    bones,
    sockets: {
      weapon_R,
      weapon_L,
      back_mount,
      aura_root,
      weapon_base_R,
      weapon_tip_R,
    },
    restQuaternions,
    restPositions,
    clips: {},
  };
  rig.clips = compileCharacterAnimationClips(rig);
  return rig;
}

/** Applies each class's initial stance pose AFTER neutral-pose skinning/binding completes. */
export function applyRigRestPose(rig: CharacterRig): void {
  for (const [key, b] of Object.entries(rig.bones)) {
    const q = rig.restQuaternions[key as HumanoidBoneName];
    if (b && q) {
      b.quaternion.copy(q);
    }
  }
  rig.root.updateMatrixWorld(true);
}

export function attachPartToBone(
  rig: CharacterRig,
  boneName: HumanoidBoneName,
  part: THREE.Object3D,
  localOffset?: THREE.Vector3,
  localEuler?: THREE.Euler
): void {
  const bone = rig.bones[boneName];
  if (!bone) return;
  if (localOffset) part.position.copy(localOffset);
  if (localEuler) part.rotation.copy(localEuler);
  bone.add(part);
}

export function compileCharacterAnimationClips(
  rig: CharacterRig
): Record<string, THREE.AnimationClip> {
  const clips: Record<string, THREE.AnimationClip> = {};
  const profile = CLASS_RIG_PROPORTIONS[rig.classId];

  clips.Idle = buildClassIdleClip(rig, profile);
  clips.Walk = buildClassGaitClip(rig, profile, 'Walk', 0.88 / profile.strideSpeedMultiplier, 0.46);
  clips.Run = buildClassGaitClip(rig, profile, 'Run', 0.52 / profile.strideSpeedMultiplier, 0.92);
  clips.Dash = buildClassDashClip(rig, profile);
  clips.HitReact = buildHitReactClip(rig, profile);
  clips.Death = buildDeathClip(rig);

  Object.assign(clips, buildClassCombatClips(rig, profile));

  // Social Plaza Emotes (8 distinct procedural character animations)
  clips.Emote_wave = buildEmoteWaveClip(rig);
  clips.Emote_dance = buildEmoteDanceClip(rig);
  clips.Emote_sit = buildEmoteSitClip(rig);
  clips.Emote_laugh = buildEmoteLaughClip(rig);
  clips.Emote_clap = buildEmoteClapClip(rig);
  clips.Emote_cheer = buildEmoteCheerClip(rig);
  clips.Emote_bow = buildEmoteBowClip(rig);
  clips.Emote_point = buildEmotePointClip(rig);

  // Character Menu Showcase Poses
  clips.Showcase_weapon = buildShowcaseWeaponClip(rig, profile);
  clips.Showcase_runes = buildShowcaseRunesClip(rig, profile);

  for (const c of Object.values(clips)) {
    c.optimize();
  }
  return clips;
}

function buildHitReactClip(rig: CharacterRig, profile: ClassRigProportions): THREE.AnimationClip {
  const d = 0.24;
  const t = [0, 0.05, 0.14, d];
  const h = profile.heightScale;
  return new THREE.AnimationClip('HitReact', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, -0.06 * h, -0.09],
      [0, -0.025 * h, -0.04],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.18, 0.08, 0], [-0.08, 0.03, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.26, 0.14, 0], [-0.1, 0.05, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Neck', t, [[0, 0, 0], [-0.15, -0.06, 0], [-0.06, -0.02, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [-0.22, -0.1, 0.06], [-0.08, -0.04, 0.02], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.45, 0.15, 0.25], [-0.2, 0.05, 0.1], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [0.25, -0.1, -0.25], [0.1, 0, -0.1], [0, 0, 0]]),
  ]);
}

function buildDeathClip(rig: CharacterRig): THREE.AnimationClip {
  const d = 0.7;
  const t = [0, 0.18, 0.42, d];
  return new THREE.AnimationClip('Death', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, -0.2, -0.06],
      [0, -0.52, -0.2],
      [0, -0.82, -0.34],
    ]),
    makeRelRotTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [-0.32, 0, 0.06],
      [-0.95, 0.08, 0.12],
      [-1.42, 0.14, 0.15],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [0.2, 0, 0],
      [-0.18, 0.12, 0],
      [-0.28, 0.18, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, 0, 0],
      [0.25, 0, 0],
      [-0.15, -0.2, 0],
      [-0.3, -0.28, 0],
    ]),
  ]);
}



function buildEmoteWaveClip(rig: CharacterRig): THREE.AnimationClip {
  const t = [0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.55];
  return new THREE.AnimationClip('Emote_wave', 1.55, [
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0], [-2.5, 0, -0.35], [-2.6, 0, -0.15], [-2.5, 0, -0.45], [-2.6, 0, -0.15], [-2.5, 0, -0.35], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Forearm_R', t, [
      [0, 0, 0], [-0.45, 0, -0.32], [-0.45, 0, 0.36], [-0.45, 0, -0.34], [-0.45, 0, 0.34], [-0.45, 0, -0.2], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, 0, 0], [-0.05, 0.08, -0.1], [-0.05, 0.08, 0.08], [-0.05, 0.08, -0.1], [-0.05, 0.08, 0.08], [0, 0, 0], [0, 0, 0],
    ]),
  ]);
}

function buildEmoteDanceClip(rig: CharacterRig): THREE.AnimationClip {
  const t = [0, 0.28, 0.56, 0.84, 1.12];
  return new THREE.AnimationClip('Emote_dance', 1.12, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0], [-0.06, -0.08, 0], [0, 0.04, 0], [0.06, -0.08, 0], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Hips', t, [
      [0, 0, 0], [0, 0.24, 0.08], [0, 0, 0], [0, -0.24, -0.08], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0], [0.06, -0.2, -0.08], [-0.05, 0, 0], [0.06, 0.2, 0.08], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [-0.6, 0, 0.3], [-1.75, 0, 0.45], [-0.8, 0, 0.2], [-1.35, 0, 0.5], [-0.6, 0, 0.3],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [-1.35, 0, -0.5], [-0.8, 0, -0.2], [-1.75, 0, -0.45], [-0.6, 0, -0.3], [-1.35, 0, -0.5],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-0.36, 0, 0.08], [0, 0, 0], [-0.12, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Thigh_R', t, [[0, 0, 0], [-0.12, 0, 0], [0, 0, 0], [-0.36, 0, -0.08], [0, 0, 0]]),
  ]);
}

function buildEmoteSitClip(rig: CharacterRig): THREE.AnimationClip {
  const t = [0, 0.8, 1.6];
  return new THREE.AnimationClip('Emote_sit', 1.6, [
    makeRelPosTrack(rig, 'Hips', t, [[0, -0.44, 0], [0, -0.46, 0], [0, -0.44, 0]]),
    makeRelRotTrack(rig, 'Spine', t, [[0.08, 0, 0], [0.11, 0, 0], [0.08, 0, 0]]),
    makeRelRotTrack(rig, 'Thigh_L', t, [[-1.35, 0.16, 0.12], [-1.35, 0.16, 0.12], [-1.35, 0.16, 0.12]]),
    makeRelRotTrack(rig, 'Shin_L', t, [[1.15, 0, 0], [1.15, 0, 0], [1.15, 0, 0]]),
    makeRelRotTrack(rig, 'Thigh_R', t, [[-1.35, -0.16, -0.12], [-1.35, -0.16, -0.12], [-1.35, -0.16, -0.12]]),
    makeRelRotTrack(rig, 'Shin_R', t, [[1.15, 0, 0], [1.15, 0, 0], [1.15, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [[-0.45, 0, 0.12], [-0.42, 0, 0.12], [-0.45, 0, 0.12]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[-0.45, 0, -0.12], [-0.42, 0, -0.12], [-0.45, 0, -0.12]]),
  ]);
}

function buildEmoteLaughClip(rig: CharacterRig): THREE.AnimationClip {
  const t = [0, 0.2, 0.4, 0.6, 0.8, 1.0, 1.25];
  return new THREE.AnimationClip('Emote_laugh', 1.25, [
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0], [-0.22, 0, 0], [0.08, 0, 0], [-0.24, 0, 0], [0.06, 0, 0], [-0.18, 0, 0], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, 0, 0], [-0.28, 0, 0.06], [0.06, 0, -0.05], [-0.26, 0, -0.06], [0.05, 0, 0.05], [-0.18, 0, 0], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0], [-0.55, 0.4, 0.2], [-0.45, 0.35, 0.18], [-0.55, 0.4, 0.2], [-0.45, 0.35, 0.18], [0, 0, 0], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0], [-0.55, -0.4, -0.2], [-0.45, -0.35, -0.18], [-0.55, -0.4, -0.2], [-0.45, -0.35, -0.18], [0, 0, 0], [0, 0, 0],
    ]),
  ]);
}

function buildEmoteClapClip(rig: CharacterRig): THREE.AnimationClip {
  const t = [0, 0.18, 0.36, 0.54, 0.72, 0.9, 1.08, 1.3];
  return new THREE.AnimationClip('Emote_clap', 1.3, [
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0], [-0.95, 0.42, 0.18], [-0.95, 0.12, 0.32], [-0.95, 0.42, 0.18], [-0.95, 0.12, 0.32], [-0.95, 0.42, 0.18], [-0.95, 0.12, 0.32], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0], [-0.95, -0.42, -0.18], [-0.95, -0.12, -0.32], [-0.95, -0.42, -0.18], [-0.95, -0.12, -0.32], [-0.95, -0.42, -0.18], [-0.95, -0.12, -0.32], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Forearm_L', t, [
      [0, 0, 0], [-0.75, 0.45, 0], [-0.65, 0.15, 0], [-0.75, 0.45, 0], [-0.65, 0.15, 0], [-0.75, 0.45, 0], [-0.65, 0.15, 0], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Forearm_R', t, [
      [0, 0, 0], [-0.75, -0.45, 0], [-0.65, -0.15, 0], [-0.75, -0.45, 0], [-0.65, -0.15, 0], [-0.75, -0.45, 0], [-0.65, -0.15, 0], [0, 0, 0],
    ]),
  ]);
}

function buildEmoteCheerClip(rig: CharacterRig): THREE.AnimationClip {
  const t = [0, 0.24, 0.52, 0.8, 1.08, 1.4];
  return new THREE.AnimationClip('Emote_cheer', 1.4, [
    makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, 0.16, 0], [0, 0, 0], [0, 0.14, 0], [0, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0], [-2.75, 0, 0.28], [-2.4, 0, 0.18], [-2.8, 0, 0.32], [-2.35, 0, 0.16], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0], [-2.75, 0, -0.28], [-2.4, 0, -0.18], [-2.8, 0, -0.32], [-2.35, 0, -0.16], [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [-0.2, 0, 0], [-0.1, 0, 0], [-0.22, 0, 0], [0, 0, 0], [0, 0, 0]]),
  ]);
}

function buildEmoteBowClip(rig: CharacterRig): THREE.AnimationClip {
  const t = [0, 0.35, 0.95, 1.45];
  return new THREE.AnimationClip('Emote_bow', 1.45, [
    makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [0.52, 0, 0], [0.52, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.44, 0, 0], [0.44, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [0.24, 0, 0], [0.24, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-0.45, -0.55, -0.15], [-0.45, -0.55, -0.15], [0, 0, 0]]),
  ]);
}

function buildEmotePointClip(rig: CharacterRig): THREE.AnimationClip {
  const t = [0, 0.22, 0.95, 1.3];
  return new THREE.AnimationClip('Emote_point', 1.3, [
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.06, -0.16, 0], [0.06, -0.16, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.52, -0.08, -0.04], [-1.52, -0.08, -0.04], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.08, 0, 0], [-0.08, 0, 0], [0, 0, 0]]),
  ]);
}

function buildShowcaseWeaponClip(
  rig: CharacterRig,
  profile: ClassRigProportions
): THREE.AnimationClip {
  const d = 2.8;
  const t = [0, 0.7, 1.4, 2.1, d];
  const cls = profile.classId;
  const isCaster = cls === 'caster';
  const isBow = cls === 'archer';

  // Present primary weapon clearly beside character at shoulder/chest height
  const armR: Array<[number, number, number]> = isBow
    ? [[-0.42, -0.18, -0.36], [-0.45, -0.16, -0.39], [-0.47, -0.15, -0.41], [-0.44, -0.17, -0.38], [-0.42, -0.18, -0.36]]
    : [[-0.62, -0.24, -0.38], [-0.66, -0.22, -0.41], [-0.69, -0.20, -0.43], [-0.65, -0.23, -0.40], [-0.62, -0.24, -0.38]];
  const forearmR: Array<[number, number, number]> = isCaster
    ? [[-0.78, -0.18, 0.14], [-0.82, -0.16, 0.16], [-0.84, -0.14, 0.18], [-0.80, -0.17, 0.15], [-0.78, -0.18, 0.14]]
    : [[-0.64, -0.20, 0.12], [-0.68, -0.18, 0.14], [-0.71, -0.16, 0.16], [-0.66, -0.19, 0.13], [-0.64, -0.20, 0.12]];
  const armL: Array<[number, number, number]> = isBow
    ? [[-0.68, 0.34, 0.24], [-0.71, 0.36, 0.26], [-0.73, 0.38, 0.28], [-0.70, 0.35, 0.25], [-0.68, 0.34, 0.24]]
    : [[0.14, 0.10, 0.18], [0.12, 0.12, 0.20], [0.10, 0.13, 0.22], [0.12, 0.11, 0.19], [0.14, 0.10, 0.18]];

  return new THREE.AnimationClip('Showcase_weapon', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, isCaster ? 0.08 : -0.02, 0],
      [0, isCaster ? 0.10 : -0.03, 0],
      [0, isCaster ? 0.09 : -0.04, 0],
      [0, isCaster ? 0.07 : -0.03, 0],
      [0, isCaster ? 0.08 : -0.02, 0],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [0.02, -0.08, 0],
      [0.01, -0.07, 0],
      [0.0, -0.08, 0],
      [0.01, -0.09, 0],
      [0.02, -0.08, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0.02, -0.14, 0],
      [0.0, -0.13, 0],
      [-0.02, -0.14, 0],
      [0.0, -0.15, 0],
      [0.02, -0.14, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0.02, 0.14, -0.02],
      [0.03, 0.15, -0.01],
      [0.04, 0.14, -0.02],
      [0.03, 0.13, -0.03],
      [0.02, 0.14, -0.02],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, armR),
    makeRelRotTrack(rig, 'Forearm_R', t, forearmR),
    makeRelRotTrack(rig, 'Hand_R', t, [
      [0.08, -0.14, 0.06],
      [0.10, -0.12, 0.08],
      [0.12, -0.14, 0.08],
      [0.09, -0.16, 0.06],
      [0.08, -0.14, 0.06],
    ]),
    makeRelRotTrack(rig, 'Weapon_R', t, [
      [0.14, 0.10, -0.08],
      [0.16, 0.11, -0.09],
      [0.18, 0.10, -0.10],
      [0.15, 0.09, -0.08],
      [0.14, 0.10, -0.08],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, armL),
    makeRelRotTrack(rig, 'Forearm_L', t, [
      [-0.28, 0.08, 0],
      [-0.31, 0.10, 0.02],
      [-0.34, 0.09, 0.03],
      [-0.30, 0.08, 0.01],
      [-0.28, 0.08, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [[-0.08, 0.06, 0.08], [-0.09, 0.06, 0.08], [-0.10, 0.06, 0.08], [-0.09, 0.06, 0.08], [-0.08, 0.06, 0.08]]),
    makeRelRotTrack(rig, 'Shin_L', t, [[0.14, 0, 0], [0.16, 0, 0], [0.18, 0, 0], [0.15, 0, 0], [0.14, 0, 0]]),
    makeRelRotTrack(rig, 'Thigh_R', t, [[0.10, -0.08, -0.08], [0.11, -0.08, -0.08], [0.12, -0.08, -0.08], [0.11, -0.08, -0.08], [0.10, -0.08, -0.08]]),
    makeRelRotTrack(rig, 'Shin_R', t, [[0.08, 0, 0], [0.09, 0, 0], [0.10, 0, 0], [0.09, 0, 0], [0.08, 0, 0]]),
  ]);
}

function buildShowcaseRunesClip(
  rig: CharacterRig,
  profile: ClassRigProportions
): THREE.AnimationClip {
  const d = 3.0;
  const t = [0, 0.75, 1.5, 2.25, d];
  const isCaster = profile.classId === 'caster';

  // Contemplative poised upper-body stance framing floating rune ring cleanly
  return new THREE.AnimationClip('Showcase_runes', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, isCaster ? 0.10 : 0, 0],
      [0, isCaster ? 0.12 : -0.015, 0],
      [0, isCaster ? 0.10 : -0.025, 0],
      [0, isCaster ? 0.09 : -0.012, 0],
      [0, isCaster ? 0.10 : 0, 0],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [-0.02, 0.05, 0],
      [-0.03, 0.06, 0],
      [-0.04, 0.05, 0],
      [-0.03, 0.04, 0],
      [-0.02, 0.05, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [-0.03, 0.08, 0],
      [-0.05, 0.09, 0],
      [-0.06, 0.08, 0],
      [-0.04, 0.07, 0],
      [-0.03, 0.08, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0.05, -0.06, 0.03],
      [0.06, -0.05, 0.04],
      [0.07, -0.06, 0.03],
      [0.06, -0.07, 0.02],
      [0.05, -0.06, 0.03],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [-0.46, -0.28, -0.18],
      [-0.50, -0.30, -0.20],
      [-0.53, -0.29, -0.21],
      [-0.49, -0.27, -0.19],
      [-0.46, -0.28, -0.18],
    ]),
    makeRelRotTrack(rig, 'Forearm_R', t, [
      [-0.96, 0.24, 0.18],
      [-1.02, 0.26, 0.20],
      [-1.06, 0.25, 0.22],
      [-1.00, 0.23, 0.19],
      [-0.96, 0.24, 0.18],
    ]),
    makeRelRotTrack(rig, 'Hand_R', t, [
      [-0.20, 0.14, 0],
      [-0.24, 0.16, 0.04],
      [-0.26, 0.15, 0.05],
      [-0.22, 0.13, 0.02],
      [-0.20, 0.14, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [-0.18, 0.16, 0.16],
      [-0.21, 0.18, 0.18],
      [-0.24, 0.17, 0.19],
      [-0.20, 0.15, 0.17],
      [-0.18, 0.16, 0.16],
    ]),
    makeRelRotTrack(rig, 'Forearm_L', t, [
      [-0.36, -0.08, 0],
      [-0.40, -0.10, 0.03],
      [-0.43, -0.09, 0.04],
      [-0.39, -0.07, 0.02],
      [-0.36, -0.08, 0],
    ]),
  ]);
}

// Fixed spring-node indices (zero runtime allocation)
const SPRING_NODE_COUNT = 19;
const SN_CLOAK_B1 = 0;
const SN_CLOAK_B2 = 1;
const SN_CLOAK_B3 = 2;
const SN_CLOAK_L1 = 3;
const SN_CLOAK_L2 = 4;
const SN_CLOAK_L3 = 5;
const SN_CLOAK_R1 = 6;
const SN_CLOAK_R2 = 7;
const SN_CLOAK_R3 = 8;
const SN_SKIRT_B1 = 9;
const SN_SKIRT_B2 = 10;
const SN_SKIRT_L1 = 11;
const SN_SKIRT_L2 = 12;
const SN_SKIRT_R1 = 13;
const SN_SKIRT_R2 = 14;
const SN_SKIRT_F1 = 15;
const SN_SKIRT_F2 = 16;
const SN_HAIR_1 = 17;
const SN_HAIR_2 = 18;

export type AttackAnimPhase = 'none' | 'windup' | 'active' | 'recovery';
export type CombatLoopState = 'none' | 'charge_hold' | 'channel' | 'parry_stance';

export class CharacterRigAnimator {
  public readonly rig: CharacterRig;
  public readonly mixer: THREE.AnimationMixer;
  private activeAction: THREE.AnimationAction | null = null;
  private activeClipName = '';
  private oneShotRemaining = 0;
  private loopingEmote: string | null = null;
  private showcasePose: 'idle' | 'weapon' | 'runes' | null = null;
  private combatLoopState: CombatLoopState = 'none';
  private elapsed = 0;
  private smoothBankZ = 0;
  private smoothSpeedNorm = 0;
  private smoothTurnYaw = 0;
  private combatPulse = 0;
  private attackPhase: AttackAnimPhase = 'none';
  private attackPhaseProgress = 0;
  private prevHipsY = 0;
  private smoothHipVelY = 0;

  // Contiguous typed buffers for zero-GC multi-segment cloth & hair damped spring physics
  private readonly springPitch = new Float32Array(SPRING_NODE_COUNT);
  private readonly springPitchVel = new Float32Array(SPRING_NODE_COUNT);
  private readonly springRoll = new Float32Array(SPRING_NODE_COUNT);
  private readonly springRollVel = new Float32Array(SPRING_NODE_COUNT);
  private readonly activeSecondarySet: Set<HumanoidBoneName>;
  private secondaryBonesEnabled = true;

  constructor(rig: CharacterRig) {
    this.rig = rig;
    this.activeSecondarySet = new Set<HumanoidBoneName>(CLASS_RIG_PROPORTIONS[rig.classId].secondaryBones);
    this.mixer = new THREE.AnimationMixer(rig.root);
    this.prevHipsY = rig.bones.Hips ? rig.bones.Hips.position.y : 0;
    this.play('Idle', 0.1, true);
  }

  public resolveClip(rawName: string): string | null {
    return resolveCharacterClipName(this.rig.classId, rawName, this.rig.clips);
  }

  public setCombatLoopState(state: CombatLoopState): void {
    this.combatLoopState = state;
    if (state !== 'none') {
      this.loopingEmote = null;
      this.showcasePose = null;
      this.oneShotRemaining = 0;
    }
  }

  public setSecondaryBonesEnabled(enabled: boolean): void {
    if (this.secondaryBonesEnabled === enabled) return;
    this.secondaryBonesEnabled = enabled;
    if (!enabled) {
      for (const boneName of this.activeSecondarySet) {
        const bone = this.rig.bones[boneName];
        const q = this.rig.restQuaternions[boneName];
        const p = this.rig.restPositions[boneName];
        if (bone && q) bone.quaternion.copy(q);
        if (bone && p) bone.position.copy(p);
      }
      this.springPitch.fill(0);
      this.springPitchVel.fill(0);
      this.springRoll.fill(0);
      this.springRollVel.fill(0);
    }
  }

  public play(clipName: string, fadeDuration = 0.12, loop = true, timeScale = 1): void {
    const resolvedName = this.resolveClip(clipName);
    if (!resolvedName) return;
    if (this.activeClipName === resolvedName && loop) {
      if (this.activeAction) this.activeAction.timeScale = timeScale;
      return;
    }
    const clip = this.rig.clips[resolvedName];
    if (!clip) return;

    const nextAction = this.mixer.clipAction(clip);
    nextAction.reset();
    nextAction.timeScale = timeScale;
    nextAction.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, loop ? Infinity : 1);
    nextAction.clampWhenFinished = false;

    if (this.activeAction && this.activeAction !== nextAction && fadeDuration > 0) {
      nextAction.fadeIn(fadeDuration);
      this.activeAction.fadeOut(fadeDuration);
    }

    nextAction.play();
    this.activeAction = nextAction;
    this.activeClipName = resolvedName;
    if (!loop) {
      this.oneShotRemaining = Math.max(0.08, clip.duration / Math.max(0.25, timeScale));
    }
  }

  public playOneShot(clipName: string, targetDurationSec?: number): void {
    this.loopingEmote = null;
    this.showcasePose = null;
    this.combatLoopState = 'none';
    const resolvedName = this.resolveClip(clipName);
    if (!resolvedName) return;
    const clip = this.rig.clips[resolvedName];
    if (!clip) return;
    this.combatPulse = 1.0;
    const scale =
      targetDurationSec && targetDurationSec > 0.04 ? clip.duration / targetDurationSec : 1;
    this.play(resolvedName, 0.035, false, THREE.MathUtils.clamp(scale, 0.55, 2.8));
  }

  public setAttackPhase(phase: AttackAnimPhase, progress: number): void {
    this.attackPhase = phase;
    this.attackPhaseProgress = THREE.MathUtils.clamp(progress, 0, 1);
  }

  public playEmote(emote: string): void {
    const clipName = `Emote_${emote}`;
    const clip = this.rig.clips[clipName];
    if (!clip) return;
    this.showcasePose = null;
    this.combatLoopState = 'none';
    if (emote === 'sit' || emote === 'dance') {
      this.loopingEmote = clipName;
      this.oneShotRemaining = 0;
      this.play(clipName, 0.14, true, 1.0);
    } else {
      this.loopingEmote = null;
      this.play(clipName, 0.1, false, 1.0);
    }
  }

  public clearEmote(): void {
    this.loopingEmote = null;
  }

  public setShowcasePose(pose: 'idle' | 'weapon' | 'runes' | null): void {
    this.showcasePose = pose;
    if (pose !== null) {
      this.loopingEmote = null;
      this.combatLoopState = 'none';
      this.oneShotRemaining = 0;
    }
  }

  private stepSpring(
    idx: number,
    targetPitch: number,
    targetRoll: number,
    stiffness: number,
    damping: number,
    dt: number
  ): void {
    const clampedDt = Math.min(0.05, Math.max(0.0001, dt));
    const subDt = clampedDt * 0.5;
    for (let s = 0; s < 2; s++) {
      const pForce = (targetPitch - this.springPitch[idx]) * stiffness - this.springPitchVel[idx] * damping;
      this.springPitchVel[idx] = THREE.MathUtils.clamp(this.springPitchVel[idx] + pForce * subDt, -18, 18);
      this.springPitch[idx] = THREE.MathUtils.clamp(this.springPitch[idx] + this.springPitchVel[idx] * subDt, -1.25, 1.45);

      const rForce = (targetRoll - this.springRoll[idx]) * stiffness - this.springRollVel[idx] * damping;
      this.springRollVel[idx] = THREE.MathUtils.clamp(this.springRollVel[idx] + rForce * subDt, -18, 18);
      this.springRoll[idx] = THREE.MathUtils.clamp(this.springRoll[idx] + this.springRollVel[idx] * subDt, -1.15, 1.15);
    }
  }

  public update(deltaSec: number, planarSpeed = 0, isDashing = false, yawDeltaRad = 0): void {
    const dt = Math.min(0.05, Math.max(0.0001, deltaSec));
    this.elapsed += dt;
    if (this.combatPulse > 0) {
      this.combatPulse = Math.max(0, this.combatPulse - dt * 2.8);
    }

    if (planarSpeed > 0.55 || isDashing) {
      this.loopingEmote = null;
      this.showcasePose = null;
      if (isDashing) {
        this.combatLoopState = 'none';
      }
    }

    if (this.oneShotRemaining > 0) {
      this.oneShotRemaining -= dt;
    } else if (this.attackPhase !== 'none') {
      this.attackPhase = 'none';
      this.attackPhaseProgress = 0;
    }

    if (this.oneShotRemaining <= 0 && !this.loopingEmote) {
      if (isDashing) {
        this.play('Dash', 0.05, true, 1.0);
      } else if (this.combatLoopState === 'parry_stance') {
        const parryClip = CHARACTER_MOVESETS[this.rig.classId].skills.skill1.animClip;
        this.play(parryClip, 0.05, true, 1.0);
      } else if (this.combatLoopState === 'charge_hold' || this.combatLoopState === 'channel') {
        const holdClip = CHARACTER_MOVESETS[this.rig.classId].chargeHoldClip;
        this.play(holdClip, 0.06, true, this.combatLoopState === 'channel' ? 1.15 : 1.0);
      } else if (planarSpeed > 5.8) {
        const runScale = THREE.MathUtils.clamp(planarSpeed / 11.5, 0.78, 1.32);
        this.play('Run', 0.12, true, runScale);
      } else if (planarSpeed > 0.45) {
        this.play('Walk', 0.14, true, 0.92);
      } else if (this.showcasePose === 'weapon') {
        this.play('Showcase_weapon', 0.22, true, 1.0);
      } else if (this.showcasePose === 'runes') {
        this.play('Showcase_runes', 0.22, true, 1.0);
      } else {
        this.play('Idle', 0.16, true, 1.0);
      }
    }

    this.mixer.update(dt);

    // Smooth procedural turn banking, weighted run bounce, idle breathing & attack phase articulation
    const rawSpeedNorm = isDashing ? 1.18 : Math.min(1, planarSpeed / 11.5);
    this.smoothSpeedNorm = THREE.MathUtils.damp(this.smoothSpeedNorm, rawSpeedNorm, 10, dt);
    const turnRate = THREE.MathUtils.clamp(yawDeltaRad / dt, -12, 12);
    const targetBank = -turnRate * 0.022 * (0.35 + this.smoothSpeedNorm * 0.65);
    this.smoothBankZ = THREE.MathUtils.damp(this.smoothBankZ, targetBank, 12, dt);
    this.smoothTurnYaw = THREE.MathUtils.damp(
      this.smoothTurnYaw,
      THREE.MathUtils.clamp(turnRate * 0.032, -0.26, 0.26),
      12,
      dt
    );

    const hips = this.rig.bones.Hips;
    const spine = this.rig.bones.Spine;
    const chest = this.rig.bones.Chest;
    const head = this.rig.bones.Head;
    const upperArmR = this.rig.bones.UpperArm_R;
    const clavL = this.rig.bones.Clavicle_L;
    const clavR = this.rig.bones.Clavicle_R;

    if (hips) {
      if (!this.loopingEmote) {
        if (this.smoothSpeedNorm > 0.15 && !isDashing) {
          hips.position.y -= Math.abs(Math.sin(this.elapsed * 11.5)) * 0.024 * this.smoothSpeedNorm;
          if (spine) {
            spine.rotation.x += 0.075 * this.smoothSpeedNorm;
            spine.rotation.z += this.smoothBankZ * 0.72;
          }
          if (chest) chest.rotation.z += this.smoothBankZ * 0.48;
          if (head) {
            head.rotation.z -= this.smoothBankZ * 1.15;
            head.rotation.y += this.smoothTurnYaw;
          }
        } else if (this.smoothSpeedNorm <= 0.15 && this.oneShotRemaining <= 0) {
          const breath = Math.sin(this.elapsed * 2.35);
          if (chest) chest.rotation.x -= 0.026 * breath;
          if (clavL) clavL.rotation.z += 0.022 * breath;
          if (clavR) clavR.rotation.z -= 0.022 * breath;
          if (head) head.rotation.x += 0.016 * breath;
        }

        if (this.attackPhase !== 'none') {
          const p = this.attackPhaseProgress;
          if (this.attackPhase === 'windup') {
            const c = p * p;
            hips.position.y -= 0.048 * c;
            if (spine) spine.rotation.y -= 0.22 * c;
            if (chest) {
              chest.rotation.y -= 0.28 * c;
              chest.rotation.x -= 0.12 * c;
            }
            if (upperArmR) upperArmR.rotation.x -= 0.24 * c;
          } else if (this.attackPhase === 'active') {
            const s = Math.sin(p * Math.PI);
            hips.position.z += 0.055 * s;
            if (spine) spine.rotation.y += 0.28 * s;
            if (chest) {
              chest.rotation.y += 0.36 * s;
              chest.rotation.x += 0.18 * s;
            }
            if (upperArmR) upperArmR.rotation.x += 0.26 * s;
          } else if (this.attackPhase === 'recovery') {
            const r = (1 - p) * (1 - p);
            if (spine) spine.rotation.y += 0.14 * r;
            if (chest) chest.rotation.x += 0.09 * r;
          }
        }

        hips.rotation.z = Math.abs(this.smoothBankZ) > 0.0005 ? this.smoothBankZ : 0;
      }

      const hipY = hips.position.y;
      const rawHipVelY = THREE.MathUtils.clamp((hipY - this.prevHipsY) / dt, -6, 6);
      this.prevHipsY = hipY;
      this.smoothHipVelY = THREE.MathUtils.damp(this.smoothHipVelY, rawHipVelY, 16, dt);
    }

    this.updateSecondaryBones(dt, this.smoothSpeedNorm, isDashing, turnRate);
  }

  private updateSecondaryBones(dt: number, speedNorm: number, isDashing: boolean, turnRate: number): void {
    if (!this.secondaryBonesEnabled || this.activeSecondarySet.size === 0) return;
    const burstSnap = this.combatPulse * 0.34;
    const freq = 3.2 + speedNorm * 5.2 + this.combatPulse * 4.5;
    const gust = Math.sin(this.elapsed * freq) * (0.045 + speedNorm * 0.105 + this.combatPulse * 0.09);
    const windPitch = speedNorm * 0.42 + burstSnap + gust - Math.min(0.24, Math.max(-0.24, this.smoothHipVelY * 0.08));
    const turnRoll = -turnRate * 0.048 * (0.4 + speedNorm * 0.6);
    const swayZ = Math.cos(this.elapsed * 2.4) * (0.03 + speedNorm * 0.065) + this.smoothBankZ * 1.55 + turnRoll;

    // 3-tier back cloak damped spring wave
    if (this.activeSecondarySet.has('Cloak_B')) {
      this.stepSpring(SN_CLOAK_B1, windPitch, swayZ * 0.55, 88, 12.5, dt);
      this.stepSpring(SN_CLOAK_B2, this.springPitch[SN_CLOAK_B1] * 0.62 + gust * 1.15, swayZ * 0.72, 64, 10.0, dt);
      this.stepSpring(SN_CLOAK_B3, this.springPitch[SN_CLOAK_B2] * 0.58 - gust * 0.95, swayZ * 0.85, 48, 8.2, dt);

      const cloakB1 = this.rig.bones.Cloak_B;
      const cloakB2 = this.rig.bones.Cloak_B_2;
      const cloakB3 = this.rig.bones.Cloak_B_3;
      if (cloakB1) cloakB1.rotation.set(this.springPitch[SN_CLOAK_B1], 0, this.springRoll[SN_CLOAK_B1]);
      if (cloakB2) cloakB2.rotation.set(this.springPitch[SN_CLOAK_B2], 0, this.springRoll[SN_CLOAK_B2]);
      if (cloakB3) cloakB3.rotation.set(this.springPitch[SN_CLOAK_B3], 0, this.springRoll[SN_CLOAK_B3]);
    }

    // 3-tier left/right cloak flares
    const sideFlare = 0.11 + speedNorm * 0.18 + this.combatPulse * 0.12;
    if (this.activeSecondarySet.has('Cloak_L')) {
      this.stepSpring(SN_CLOAK_L1, windPitch * 0.85, sideFlare + swayZ, 86, 12.5, dt);
      this.stepSpring(SN_CLOAK_L2, this.springPitch[SN_CLOAK_L1] * 0.55 + gust * 0.9, sideFlare * 0.45 + swayZ * 0.65, 62, 10.0, dt);
      this.stepSpring(SN_CLOAK_L3, this.springPitch[SN_CLOAK_L2] * 0.5 - gust * 0.75, sideFlare * 0.25 + swayZ * 0.7, 46, 8.0, dt);
      const cloakL1 = this.rig.bones.Cloak_L;
      const cloakL2 = this.rig.bones.Cloak_L_2;
      const cloakL3 = this.rig.bones.Cloak_L_3;
      if (cloakL1) cloakL1.rotation.set(this.springPitch[SN_CLOAK_L1], 0, this.springRoll[SN_CLOAK_L1]);
      if (cloakL2) cloakL2.rotation.set(this.springPitch[SN_CLOAK_L2], 0, this.springRoll[SN_CLOAK_L2]);
      if (cloakL3) cloakL3.rotation.set(this.springPitch[SN_CLOAK_L3], 0, this.springRoll[SN_CLOAK_L3]);
    }

    if (this.activeSecondarySet.has('Cloak_R')) {
      this.stepSpring(SN_CLOAK_R1, windPitch * 0.85, -sideFlare + swayZ, 86, 12.5, dt);
      this.stepSpring(SN_CLOAK_R2, this.springPitch[SN_CLOAK_R1] * 0.55 + gust * 0.9, -sideFlare * 0.45 + swayZ * 0.65, 62, 10.0, dt);
      this.stepSpring(SN_CLOAK_R3, this.springPitch[SN_CLOAK_R2] * 0.5 - gust * 0.75, -sideFlare * 0.25 + swayZ * 0.7, 46, 8.0, dt);
      const cloakR1 = this.rig.bones.Cloak_R;
      const cloakR2 = this.rig.bones.Cloak_R_2;
      const cloakR3 = this.rig.bones.Cloak_R_3;
      if (cloakR1) cloakR1.rotation.set(this.springPitch[SN_CLOAK_R1], 0, this.springRoll[SN_CLOAK_R1]);
      if (cloakR2) cloakR2.rotation.set(this.springPitch[SN_CLOAK_R2], 0, this.springRoll[SN_CLOAK_R2]);
      if (cloakR3) cloakR3.rotation.set(this.springPitch[SN_CLOAK_R3], 0, this.springRoll[SN_CLOAK_R3]);
    }

    // 2-tier skirt & trench-coat spring chains with thigh clearance
    const thighL = this.rig.bones.Thigh_L;
    const thighR = this.rig.bones.Thigh_R;
    const legLiftL = thighL ? Math.max(0, -thighL.rotation.x) : 0;
    const legLiftR = thighR ? Math.max(0, -thighR.rotation.x) : 0;
    const maxLegLift = Math.max(legLiftL, legLiftR);

    if (this.activeSecondarySet.has('Skirt_B')) {
      this.stepSpring(SN_SKIRT_B1, windPitch * 0.65, swayZ * 0.35, 96, 13.5, dt);
      this.stepSpring(SN_SKIRT_B2, this.springPitch[SN_SKIRT_B1] * 0.52 + gust * 0.75, swayZ * 0.45, 70, 10.8, dt);
      const skirtB1 = this.rig.bones.Skirt_B;
      const skirtB2 = this.rig.bones.Skirt_B_2;
      if (skirtB1) skirtB1.rotation.set(this.springPitch[SN_SKIRT_B1], 0, this.springRoll[SN_SKIRT_B1]);
      if (skirtB2) skirtB2.rotation.set(this.springPitch[SN_SKIRT_B2], 0, this.springRoll[SN_SKIRT_B2]);
    }

    if (this.activeSecondarySet.has('Skirt_L')) {
      this.stepSpring(SN_SKIRT_L1, windPitch * 0.35 - legLiftL * 0.25, 0.08 + speedNorm * 0.12 + legLiftL * 0.28 + swayZ * 0.3, 102, 14.0, dt);
      this.stepSpring(SN_SKIRT_L2, this.springPitch[SN_SKIRT_L1] * 0.48, 0.05 + legLiftL * 0.16 + swayZ * 0.35, 72, 11.0, dt);
      const skirtL1 = this.rig.bones.Skirt_L;
      const skirtL2 = this.rig.bones.Skirt_L_2;
      if (skirtL1) skirtL1.rotation.set(this.springPitch[SN_SKIRT_L1], 0, this.springRoll[SN_SKIRT_L1]);
      if (skirtL2) skirtL2.rotation.set(this.springPitch[SN_SKIRT_L2], 0, this.springRoll[SN_SKIRT_L2]);
    }

    if (this.activeSecondarySet.has('Skirt_R')) {
      this.stepSpring(SN_SKIRT_R1, windPitch * 0.35 - legLiftR * 0.25, -0.08 - speedNorm * 0.12 - legLiftR * 0.28 + swayZ * 0.3, 102, 14.0, dt);
      this.stepSpring(SN_SKIRT_R2, this.springPitch[SN_SKIRT_R1] * 0.48, -0.05 - legLiftR * 0.16 + swayZ * 0.35, 72, 11.0, dt);
      const skirtR1 = this.rig.bones.Skirt_R;
      const skirtR2 = this.rig.bones.Skirt_R_2;
      if (skirtR1) skirtR1.rotation.set(this.springPitch[SN_SKIRT_R1], 0, this.springRoll[SN_SKIRT_R1]);
      if (skirtR2) skirtR2.rotation.set(this.springPitch[SN_SKIRT_R2], 0, this.springRoll[SN_SKIRT_R2]);
    }

    if (this.activeSecondarySet.has('Skirt_F')) {
      this.stepSpring(SN_SKIRT_F1, -maxLegLift * 0.62 - speedNorm * 0.08, swayZ * 0.2, 110, 14.5, dt);
      this.stepSpring(SN_SKIRT_F2, -maxLegLift * 0.35 + gust * 0.5, swayZ * 0.3, 76, 11.0, dt);
      const skirtF1 = this.rig.bones.Skirt_F;
      const skirtF2 = this.rig.bones.Skirt_F_2;
      if (skirtF1) skirtF1.rotation.set(this.springPitch[SN_SKIRT_F1], 0, this.springRoll[SN_SKIRT_F1]);
      if (skirtF2) skirtF2.rotation.set(this.springPitch[SN_SKIRT_F2], 0, this.springRoll[SN_SKIRT_F2]);
    }

    // 2-tier rear hair / ribbon / mane spring chain
    if (this.activeSecondarySet.has('Hair_B_1')) {
      const hairTargetPitch = speedNorm * 0.34 + burstSnap * 0.72 + gust * 0.85 - Math.min(0.28, Math.max(-0.28, this.smoothHipVelY * 0.09));
      this.stepSpring(SN_HAIR_1, hairTargetPitch, swayZ * 0.55, 115, 13.5, dt);
      this.stepSpring(SN_HAIR_2, this.springPitch[SN_HAIR_1] * 0.65 - gust * 0.65, swayZ * 0.75, 78, 10.5, dt);

      const hair1 = this.rig.bones.Hair_B_1;
      const hair2 = this.rig.bones.Hair_B_2;
      if (hair1) hair1.rotation.set(this.springPitch[SN_HAIR_1], 0, this.springRoll[SN_HAIR_1]);
      if (hair2) hair2.rotation.set(this.springPitch[SN_HAIR_2], 0, this.springRoll[SN_HAIR_2]);
    }

    if (this.activeSecondarySet.has('Back_Mount')) {
      const backMount = this.rig.bones.Back_Mount;
      if (backMount) {
        const baseM = this.rig.restPositions.Back_Mount;
        const packBounce = (isDashing ? 1 : speedNorm) * Math.abs(Math.sin(this.elapsed * freq * 0.5)) * 0.036;
        backMount.position.set(baseM.x, baseM.y + packBounce, baseM.z);
        backMount.rotation.set(-speedNorm * 0.09 + swayZ * 0.28, 0, swayZ * 0.38);
      }
    }

    if (this.activeSecondarySet.has('Staff_Crystal')) {
      const crystal = this.rig.bones.Staff_Crystal;
      if (crystal) {
        const baseP = this.rig.restPositions.Staff_Crystal;
        const orbAmp = 0.045 + this.combatPulse * 0.06;
        crystal.position.set(baseP.x, baseP.y + Math.sin(this.elapsed * 3.8) * orbAmp, baseP.z);
        const spinSpeed = 2.3 + this.combatPulse * 6.5;
        crystal.rotation.set(Math.sin(this.elapsed * 1.9) * 0.16, this.elapsed * spinSpeed, Math.cos(this.elapsed * 1.6) * 0.12);
      }
    }
  }
}
