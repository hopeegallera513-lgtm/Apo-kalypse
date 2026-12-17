import * as THREE from 'three';
import {
  AttackStepDefinition,
  CHARACTER_MOVESETS,
  CharacterClassId,
  SpecialSkillDefinition,
} from './characterMovesets';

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

function makeRelRotTrack(
  rig: CharacterRig,
  boneName: HumanoidBoneName,
  times: number[],
  eulerOffsets: Array<[number, number, number]>
): THREE.QuaternionKeyframeTrack {
  const baseQ = rig.restQuaternions[boneName];
  const offsetQ = new THREE.Quaternion();
  const finalQ = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const values: number[] = [];

  for (let i = 0; i < times.length; i++) {
    const [rx, ry, rz] = eulerOffsets[i];
    euler.set(rx, ry, rz, 'XYZ');
    offsetQ.setFromEuler(euler);
    finalQ.copy(baseQ).multiply(offsetQ);
    values.push(finalQ.x, finalQ.y, finalQ.z, finalQ.w);
  }

  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, values);
}

function makeRelPosTrack(
  rig: CharacterRig,
  boneName: HumanoidBoneName,
  times: number[],
  posOffsets: Array<[number, number, number]>
): THREE.VectorKeyframeTrack {
  const baseP = rig.restPositions[boneName];
  const values: number[] = [];
  for (let i = 0; i < times.length; i++) {
    values.push(
      baseP.x + posOffsets[i][0],
      baseP.y + posOffsets[i][1],
      baseP.z + posOffsets[i][2]
    );
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, values);
}

export function compileCharacterAnimationClips(
  rig: CharacterRig
): Record<string, THREE.AnimationClip> {
  const clips: Record<string, THREE.AnimationClip> = {};
  const profile = CLASS_RIG_PROPORTIONS[rig.classId];
  const moveset = CHARACTER_MOVESETS[rig.classId];

  clips.Idle = buildIdleClip(rig, profile);
  clips.Walk = buildGaitClip(rig, profile, 'Walk', 0.88 / profile.strideSpeedMultiplier, 0.46);
  clips.Run = buildGaitClip(rig, profile, 'Run', 0.52 / profile.strideSpeedMultiplier, 0.92);
  clips.Dash = buildDashClip(rig, profile);
  clips.HitReact = buildHitReactClip(rig, profile);
  clips.Death = buildDeathClip(rig);
  clips.finisher = buildFinisherClip(rig, profile);

  const stepEntries = Object.values(moveset.steps);
  stepEntries.forEach((step, idx) => {
    clips[step.animClip] = buildMoveActionClip(rig, step, idx);
  });

  clips[moveset.skills.skill1.animClip] = buildSkillActionClip(rig, moveset.skills.skill1, false);
  clips[moveset.skills.skill2.animClip] = buildSkillActionClip(rig, moveset.skills.skill2, true);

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

function buildIdleClip(rig: CharacterRig, profile: ClassRigProportions): THREE.AnimationClip {
  const d = 2.4;
  const t = [0, 0.6, 1.2, 1.8, d];
  const cls = profile.classId;
  const h = profile.heightScale;

  const isCaster = cls === 'caster';
  const hipDip = cls === 'berserker' ? 0.032 * h : cls === 'assassin' ? 0.028 * h : isCaster ? -0.055 * h : 0.018 * h;
  const chestPitch = cls === 'berserker' ? 0.085 : isCaster ? 0.032 : 0.042;
  const headScanY = cls === 'archer' ? 0.11 : cls === 'assassin' ? 0.09 : cls === 'rider' ? 0.075 : 0.035;
  const stanceSquat = cls === 'assassin' ? -0.09 * h : cls === 'berserker' ? -0.045 * h : isCaster ? 0.12 * h : 0;

  // Class-distinct upper-body idle poses matching turnarounds
  const chestYaw = cls === 'archer' ? -0.18 : cls === 'lancer' ? -0.22 : cls === 'saber' ? -0.08 : cls === 'assassin' ? 0.12 : 0;
  const armRIdle: Array<[number, number, number]> =
    cls === 'saber'
      ? [[-0.22, -0.12, -0.08], [-0.26, -0.1, -0.11], [-0.30, -0.08, -0.13], [-0.25, -0.1, -0.1], [-0.22, -0.12, -0.08]]
      : cls === 'lancer'
      ? [[0.14, -0.18, -0.12], [0.1, -0.14, -0.14], [0.06, -0.12, -0.16], [0.11, -0.14, -0.14], [0.14, -0.18, -0.12]]
      : cls === 'berserker'
      ? [[0.08, -0.1, -0.14], [-0.01, -0.05, -0.18], [-0.06, 0, -0.2], [0.01, -0.06, -0.16], [0.08, -0.1, -0.14]]
      : cls === 'assassin'
      ? [[0.12, -0.18, -0.16], [0.08, -0.15, -0.2], [0.06, -0.12, -0.22], [0.1, -0.16, -0.18], [0.12, -0.18, -0.16]]
      : isCaster
      ? [[-0.14, 0, -0.06], [-0.2, 0.05, -0.09], [-0.16, 0.02, -0.08], [-0.12, -0.03, -0.05], [-0.14, 0, -0.06]]
      : [[0, 0, 0], [-0.04, 0, -0.025], [-0.07, 0.02, -0.045], [-0.03, 0, -0.02], [0, 0, 0]];

  const armLIdle: Array<[number, number, number]> =
    isCaster
      ? [[-0.32, 0.2, 0.16], [-0.46, 0.3, 0.22], [-0.34, 0.14, 0.18], [-0.24, 0.24, 0.12], [-0.32, 0.2, 0.16]]
      : cls === 'archer'
      ? [[-0.22, 0.12, 0.08], [-0.28, 0.15, 0.1], [-0.25, 0.12, 0.09], [-0.2, 0.1, 0.07], [-0.22, 0.12, 0.08]]
      : cls === 'assassin'
      ? [[0.12, 0.18, 0.16], [0.08, 0.15, 0.2], [0.06, 0.12, 0.22], [0.1, 0.16, 0.18], [0.12, 0.18, 0.16]]
      : cls === 'saber'
      ? [[-0.08, 0.06, 0.05], [-0.11, 0.08, 0.07], [-0.14, 0.05, 0.08], [-0.1, 0.06, 0.06], [-0.08, 0.06, 0.05]]
      : [[0, 0, 0], [-0.035, 0, 0.025], [-0.06, -0.02, 0.04], [-0.025, 0, 0.02], [0, 0, 0]];

  const tracks: THREE.KeyframeTrack[] = [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, stanceSquat, 0],
      [0, stanceSquat - hipDip * 0.55, 0],
      [0, stanceSquat - hipDip, 0],
      [0, stanceSquat - hipDip * 0.45, 0],
      [0, stanceSquat, 0],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [profile.torsoLeanRad * 0.45, chestYaw * 0.4, 0],
      [profile.torsoLeanRad * 0.45 + chestPitch * 0.3, chestYaw * 0.4 + 0.018, 0],
      [profile.torsoLeanRad * 0.45 - chestPitch * 0.4, chestYaw * 0.4, 0],
      [profile.torsoLeanRad * 0.45 - chestPitch * 0.2, chestYaw * 0.4 - 0.018, 0],
      [profile.torsoLeanRad * 0.45, chestYaw * 0.4, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [profile.torsoLeanRad * 0.55, chestYaw * 0.6, 0],
      [profile.torsoLeanRad * 0.55 - chestPitch * 0.5, chestYaw * 0.6 + 0.026, 0],
      [profile.torsoLeanRad * 0.55 - chestPitch, chestYaw * 0.6, 0],
      [profile.torsoLeanRad * 0.55 - chestPitch * 0.4, chestYaw * 0.6 - 0.026, 0],
      [profile.torsoLeanRad * 0.55, chestYaw * 0.6, 0],
    ]),
    makeRelRotTrack(rig, 'Neck', t, [
      [-profile.torsoLeanRad * 0.4, -chestYaw * 0.35, 0],
      [-profile.torsoLeanRad * 0.4 + 0.015, -chestYaw * 0.35 + headScanY * 0.5, 0],
      [-profile.torsoLeanRad * 0.4 + 0.025, -chestYaw * 0.35, 0],
      [-profile.torsoLeanRad * 0.4 + 0.012, -chestYaw * 0.35 - headScanY * 0.5, 0],
      [-profile.torsoLeanRad * 0.4, -chestYaw * 0.35, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, -chestYaw * 0.45, 0],
      [0.02, -chestYaw * 0.45 + headScanY, 0.025],
      [0.032, -chestYaw * 0.45, 0],
      [0.018, -chestYaw * 0.45 - headScanY, -0.025],
      [0, -chestYaw * 0.45, 0],
    ]),
    makeRelRotTrack(rig, 'Clavicle_L', t, [
      [0, 0, 0],
      [0, 0, 0.028],
      [0, 0, 0.055],
      [0, 0, 0.024],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Clavicle_R', t, [
      [0, 0, 0],
      [0, 0, -0.028],
      [0, 0, -0.055],
      [0, 0, -0.024],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, armRIdle),
    makeRelRotTrack(rig, 'UpperArm_L', t, armLIdle),
    makeRelRotTrack(rig, 'Forearm_R', t, [
      [0, 0, 0],
      [-0.06, 0, 0],
      [-0.11, 0, 0],
      [-0.05, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Forearm_L', t, [
      [0, 0, 0],
      isCaster ? [-0.24, -0.12, 0.06] : [-0.04, 0, 0],
      isCaster ? [-0.36, -0.18, 0.12] : [-0.08, 0, 0],
      isCaster ? [-0.18, -0.08, 0.04] : [-0.03, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Hand_R', t, [
      [0, 0, 0],
      [0.04, 0.05, 0],
      [0.07, 0, 0],
      [0.03, -0.05, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Hand_L', t, [
      [0, 0, 0],
      [0.04, -0.06, 0],
      [0.08, 0, 0.05],
      [0.03, 0.06, 0],
      [0, 0, 0],
    ]),
  ];

  if (cls === 'assassin' || cls === 'rider') {
    const sq = cls === 'assassin' ? 1.1 : 0.65;
    tracks.push(
      makeRelRotTrack(rig, 'Thigh_L', t, [[-0.18 * sq, 0, 0.07], [-0.22 * sq, 0, 0.07], [-0.25 * sq, 0, 0.07], [-0.2 * sq, 0, 0.07], [-0.18 * sq, 0, 0.07]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0.28 * sq, 0, 0], [0.35 * sq, 0, 0], [0.4 * sq, 0, 0], [0.32 * sq, 0, 0], [0.28 * sq, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_R', t, [[-0.12 * sq, 0, -0.07], [-0.16 * sq, 0, -0.07], [-0.19 * sq, 0, -0.07], [-0.15 * sq, 0, -0.07], [-0.12 * sq, 0, -0.07]]),
      makeRelRotTrack(rig, 'Shin_R', t, [[0.22 * sq, 0, 0], [0.28 * sq, 0, 0], [0.32 * sq, 0, 0], [0.25 * sq, 0, 0], [0.22 * sq, 0, 0]])
    );
  } else if (isCaster) {
    tracks.push(
      makeRelRotTrack(rig, 'Thigh_L', t, [[-0.08, 0, 0.04], [-0.14, 0, 0.05], [-0.1, 0, 0.04], [-0.06, 0, 0.03], [-0.08, 0, 0.04]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0.22, 0, 0], [0.3, 0, 0], [0.24, 0, 0], [0.18, 0, 0], [0.22, 0, 0]]),
      makeRelRotTrack(rig, 'Foot_L', t, [[0.28, 0, 0], [0.34, 0, 0], [0.3, 0, 0], [0.24, 0, 0], [0.28, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_R', t, [[0.06, 0, -0.04], [0.02, 0, -0.05], [0.08, 0, -0.04], [0.1, 0, -0.03], [0.06, 0, -0.04]]),
      makeRelRotTrack(rig, 'Shin_R', t, [[0.14, 0, 0], [0.18, 0, 0], [0.12, 0, 0], [0.1, 0, 0], [0.14, 0, 0]]),
      makeRelRotTrack(rig, 'Foot_R', t, [[0.24, 0, 0], [0.3, 0, 0], [0.26, 0, 0], [0.22, 0, 0], [0.24, 0, 0]])
    );
  } else if (cls === 'saber' || cls === 'lancer' || cls === 'berserker') {
    const wide = cls === 'berserker' ? 0.16 : 0.09;
    tracks.push(
      makeRelRotTrack(rig, 'Thigh_L', t, [[-0.1, 0.06, wide], [-0.12, 0.06, wide], [-0.14, 0.06, wide], [-0.11, 0.06, wide], [-0.1, 0.06, wide]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0.16, 0, 0], [0.2, 0, 0], [0.22, 0, 0], [0.18, 0, 0], [0.16, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_R', t, [[0.12, -0.08, -wide], [0.14, -0.08, -wide], [0.15, -0.08, -wide], [0.13, -0.08, -wide], [0.12, -0.08, -wide]]),
      makeRelRotTrack(rig, 'Shin_R', t, [[0.08, 0, 0], [0.1, 0, 0], [0.12, 0, 0], [0.09, 0, 0], [0.08, 0, 0]])
    );
  }

  return new THREE.AnimationClip('Idle', d, tracks);
}

function buildGaitClip(
  rig: CharacterRig,
  profile: ClassRigProportions,
  name: string,
  duration: number,
  strideAmp: number
): THREE.AnimationClip {
  const s1 = duration / 6;
  const s2 = (duration * 2) / 6;
  const s3 = duration * 0.5;
  const s4 = (duration * 4) / 6;
  const s5 = (duration * 5) / 6;
  const t = [0, s1, s2, s3, s4, s5, duration];

  const cls = profile.classId;
  const isRun = strideAmp > 0.6;
  const isCaster = cls === 'caster';
  const h = profile.heightScale;
  const bounce = (isRun ? (isCaster ? 0.036 : 0.074) : isCaster ? 0.02 : 0.034) * h;
  const hoverBias = isCaster ? (isRun ? 0.12 : 0.08) * h : cls === 'assassin' && isRun ? -0.09 * h : 0;
  const sway = profile.hipSwayAmplitude;
  const lean =
    profile.torsoLeanRad +
    (isRun
      ? cls === 'assassin'
        ? 0.38
        : cls === 'lancer'
        ? 0.28
        : cls === 'berserker'
        ? 0.24
        : cls === 'rider'
        ? 0.26
        : 0.16
      : 0.05);
  const armSwing =
    cls === 'archer' || isCaster
      ? strideAmp * 0.26
      : cls === 'assassin' && isRun
      ? strideAmp * 0.22
      : cls === 'lancer' && isRun
      ? strideAmp * 0.28
      : strideAmp * 0.84;
  const backArmBiasR =
    cls === 'assassin' && isRun
      ? 1.05
      : cls === 'lancer' && isRun
      ? 0.45
      : cls === 'saber' && isRun
      ? 0.34
      : isCaster && isRun
      ? -0.35
      : 0;
  const backArmBiasL =
    cls === 'assassin' && isRun
      ? 1.05
      : cls === 'archer' && isRun
      ? -0.28
      : isCaster && isRun
      ? 0.22
      : 0;

  const tracks: THREE.KeyframeTrack[] = [
    makeRelPosTrack(rig, 'Hips', t, [
      [-sway * 0.7, hoverBias - bounce * 0.45, 0],
      [-sway * 0.3, hoverBias + bounce * 0.85, 0],
      [sway * 0.35, hoverBias + bounce * 0.35, 0],
      [sway * 0.7, hoverBias - bounce * 0.45, 0],
      [sway * 0.3, hoverBias + bounce * 0.85, 0],
      [-sway * 0.35, hoverBias + bounce * 0.35, 0],
      [-sway * 0.7, hoverBias - bounce * 0.45, 0],
    ]),
    makeRelRotTrack(rig, 'Hips', t, [
      [0, 0.1, -sway * 0.6],
      [0, 0.038, 0],
      [0, -0.042, sway * 0.38],
      [0, -0.1, sway * 0.6],
      [0, -0.038, 0],
      [0, 0.042, -sway * 0.38],
      [0, 0.1, -sway * 0.6],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [lean * 0.44, -0.06, sway * 0.22],
      [lean * 0.44 - 0.022, -0.022, 0],
      [lean * 0.44, 0.032, -sway * 0.16],
      [lean * 0.44, 0.06, -sway * 0.22],
      [lean * 0.44 - 0.022, 0.022, 0],
      [lean * 0.44, -0.032, sway * 0.16],
      [lean * 0.44, -0.06, sway * 0.22],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [lean * 0.6, -0.095, 0],
      [lean * 0.6 - 0.028, -0.028, 0],
      [lean * 0.6, 0.045, 0],
      [lean * 0.6, 0.095, 0],
      [lean * 0.6 - 0.028, 0.028, 0],
      [lean * 0.6, -0.045, 0],
      [lean * 0.6, -0.095, 0],
    ]),
    makeRelRotTrack(rig, 'Neck', t, [
      [-lean * 0.46, 0.04, 0],
      [-lean * 0.46, 0.01, 0],
      [-lean * 0.46, -0.02, 0],
      [-lean * 0.46, -0.04, 0],
      [-lean * 0.46, -0.01, 0],
      [-lean * 0.46, 0.02, 0],
      [-lean * 0.46, 0.04, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [-lean * 0.46, 0.05, 0],
      [-lean * 0.46 + 0.02, 0.015, 0],
      [-lean * 0.46, -0.022, 0],
      [-lean * 0.46, -0.05, 0],
      [-lean * 0.46 + 0.02, -0.015, 0],
      [-lean * 0.46, 0.022, 0],
      [-lean * 0.46, 0.05, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [
      [-strideAmp * (isCaster ? 0.56 : 1.02), 0, 0],
      [-strideAmp * (isCaster ? 0.18 : 0.28), 0, 0],
      [strideAmp * (isCaster ? 0.42 : 0.56), 0, 0],
      [strideAmp * (isCaster ? 0.64 : 0.92), 0, 0],
      [strideAmp * 0.15, 0, 0],
      [-strideAmp * (isCaster ? 0.46 : 0.76), 0, 0],
      [-strideAmp * (isCaster ? 0.56 : 1.02), 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_L', t, [
      [0.14, 0, 0],
      [0.24, 0, 0],
      [0.18, 0, 0],
      [0.44, 0, 0],
      [strideAmp * 1.15, 0, 0],
      [0.46, 0, 0],
      [0.14, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Foot_L', t, [
      [isCaster ? 0.14 : -0.22, 0, 0],
      [0.06, 0, 0],
      [0.18, 0, 0],
      [0.36, 0, 0],
      [-0.14, 0, 0],
      [-0.24, 0, 0],
      [isCaster ? 0.14 : -0.22, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Toe_L', t, [
      [0.08, 0, 0],
      [0, 0, 0],
      [-0.18, 0, 0],
      [-0.42, 0, 0],
      [0.05, 0, 0],
      [0.12, 0, 0],
      [0.08, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_R', t, [
      [strideAmp * (isCaster ? 0.64 : 0.92), 0, 0],
      [strideAmp * 0.15, 0, 0],
      [-strideAmp * (isCaster ? 0.46 : 0.76), 0, 0],
      [-strideAmp * (isCaster ? 0.56 : 1.02), 0, 0],
      [-strideAmp * (isCaster ? 0.18 : 0.28), 0, 0],
      [strideAmp * (isCaster ? 0.42 : 0.56), 0, 0],
      [strideAmp * (isCaster ? 0.64 : 0.92), 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_R', t, [
      [0.44, 0, 0],
      [strideAmp * 1.15, 0, 0],
      [0.46, 0, 0],
      [0.14, 0, 0],
      [0.24, 0, 0],
      [0.18, 0, 0],
      [0.44, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Foot_R', t, [
      [0.36, 0, 0],
      [-0.14, 0, 0],
      [-0.24, 0, 0],
      [isCaster ? 0.14 : -0.22, 0, 0],
      [0.06, 0, 0],
      [0.18, 0, 0],
      [0.36, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Toe_R', t, [
      [-0.42, 0, 0],
      [0.05, 0, 0],
      [0.12, 0, 0],
      [0.08, 0, 0],
      [0, 0, 0],
      [-0.18, 0, 0],
      [-0.42, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Clavicle_L', t, [
      [0, -0.065, 0],
      [0, -0.02, 0.025],
      [0, 0.032, 0],
      [0, 0.065, 0],
      [0, 0.02, 0.025],
      [0, -0.032, 0],
      [0, -0.065, 0],
    ]),
    makeRelRotTrack(rig, 'Clavicle_R', t, [
      [0, 0.065, 0],
      [0, 0.02, -0.025],
      [0, -0.032, 0],
      [0, -0.065, 0],
      [0, -0.02, -0.025],
      [0, 0.032, 0],
      [0, 0.065, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [armSwing + backArmBiasL, 0, 0.05],
      [armSwing * 0.3 + backArmBiasL, 0, 0.03],
      [-armSwing * 0.45 + backArmBiasL, 0, 0.01],
      [-armSwing + backArmBiasL, 0, 0.05],
      [-armSwing * 0.3 + backArmBiasL, 0, 0.03],
      [armSwing * 0.45 + backArmBiasL, 0, 0.01],
      [armSwing + backArmBiasL, 0, 0.05],
    ]),
    makeRelRotTrack(rig, 'Forearm_L', t, [
      [-0.16, 0, 0],
      [-0.26, 0, 0],
      [-0.38, 0, 0],
      [-0.44, 0, 0],
      [-0.3, 0, 0],
      [-0.2, 0, 0],
      [-0.16, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [-armSwing * 0.78 + backArmBiasR, 0, -0.05],
      [-armSwing * 0.25 + backArmBiasR, 0, -0.03],
      [armSwing * 0.35 + backArmBiasR, 0, -0.01],
      [armSwing * 0.78 + backArmBiasR, 0, -0.05],
      [armSwing * 0.25 + backArmBiasR, 0, -0.03],
      [-armSwing * 0.35 + backArmBiasR, 0, -0.01],
      [-armSwing * 0.78 + backArmBiasR, 0, -0.05],
    ]),
    makeRelRotTrack(rig, 'Forearm_R', t, [
      [-0.34, 0, 0],
      [-0.24, 0, 0],
      [-0.14, 0, 0],
      [-0.12, 0, 0],
      [-0.22, 0, 0],
      [-0.3, 0, 0],
      [-0.34, 0, 0],
    ]),
  ];

  return new THREE.AnimationClip(name, duration, tracks);
}

function buildDashClip(rig: CharacterRig, profile: ClassRigProportions): THREE.AnimationClip {
  const d = 0.26;
  const t = [0, 0.05, 0.14, 0.21, d];
  const h = profile.heightScale;
  const cls = profile.classId;
  const isCaster = cls === 'caster';
  const lowCrouch = cls === 'assassin' || cls === 'rider';
  const leanChest = isCaster ? 0.26 : lowCrouch ? 0.52 : 0.38;
  const hipDrop = isCaster ? 0.14 * h : lowCrouch ? -0.24 * h : -0.16 * h;

  return new THREE.AnimationClip('Dash', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, hipDrop, 0.08],
      [0, hipDrop * 0.85, 0.15],
      [0, hipDrop * 0.4, 0.07],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [0, 0, 0],
      [leanChest * 0.65, 0, 0],
      [leanChest * 0.75, 0, 0],
      [leanChest * 0.35, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [leanChest, 0, 0],
      [leanChest * 1.08, 0, 0],
      [leanChest * 0.42, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, 0, 0],
      [-leanChest * 0.9, 0, 0],
      [-leanChest, 0, 0],
      [-leanChest * 0.45, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [
      [0, 0, 0],
      [isCaster ? 0.24 : -0.95, 0, 0],
      [isCaster ? 0.3 : -0.78, 0, 0],
      [isCaster ? 0.14 : -0.35, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_L', t, [
      [0, 0, 0],
      [isCaster ? 0.42 : 0.95, 0, 0],
      [isCaster ? 0.48 : 0.72, 0, 0],
      [0.24, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Foot_L', t, [[0, 0, 0], [0.28, 0, 0], [0.24, 0, 0], [0.1, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Thigh_R', t, [
      [0, 0, 0],
      [isCaster ? 0.36 : 0.85, 0, 0],
      [isCaster ? 0.42 : 0.72, 0, 0],
      [0.28, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_R', t, [[0, 0, 0], [0.35, 0, 0], [0.42, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0],
      [cls === 'assassin' ? 0.95 : 0.68, 0, 0.24],
      [cls === 'assassin' ? 1.05 : 0.78, 0, 0.28],
      [0.36, 0, 0.12],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [cls === 'lancer' ? -0.45 : cls === 'assassin' ? 0.95 : 0.68, 0, -0.24],
      [cls === 'lancer' ? -0.55 : cls === 'assassin' ? 1.05 : 0.78, 0, -0.28],
      [0.32, 0, -0.12],
      [0, 0, 0],
    ]),
  ]);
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

function buildFinisherClip(rig: CharacterRig, profile: ClassRigProportions): THREE.AnimationClip {
  const d = 0.38;
  const t = [0, 0.11, 0.22, 0.3, d];
  const h = profile.heightScale;
  return new THREE.AnimationClip('finisher', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, 0.22 * h, -0.06],
      [0, -0.18 * h, 0.24],
      [0, -0.1 * h, 0.14],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [0, 0, 0],
      [-0.34, -0.25, 0],
      [0.48, 0.32, 0],
      [0.26, 0.16, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [-0.42, -0.35, 0],
      [0.62, 0.45, 0],
      [0.32, 0.22, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [-2.55, -0.2, 0.24],
      [-0.25, 0.42, -0.25],
      [-0.18, 0.25, -0.15],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Forearm_R', t, [
      [0, 0, 0],
      [-0.35, 0, 0],
      [0.28, 0, 0],
      [0.14, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0],
      [-2.15, 0.2, -0.24],
      [-0.25, -0.42, 0.25],
      [-0.18, -0.25, 0.15],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [0.22, 0, 0], [-0.72, 0, 0], [-0.4, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.24, 0, 0], [0.76, 0, 0], [0.4, 0, 0], [0, 0, 0]]),
  ]);
}

function buildMoveActionClip(
  rig: CharacterRig,
  step: AttackStepDefinition,
  stepIndex: number
): THREE.AnimationClip {
  const totalSec = Math.max(0.2, (step.windupMs + step.activeMs + step.recoveryMs) / 1000);
  const wT = Math.min(totalSec * 0.3, Math.max(0.035, step.windupMs / 1000));
  const peakT = Math.min(totalSec * 0.56, wT + Math.max(0.03, (step.activeMs * 0.5) / 1000));
  const aT = Math.min(totalSec * 0.78, wT + Math.max(0.06, step.activeMs / 1000));
  const t = [0, wT, peakT, aT, totalSec];

  const cls = rig.classId;
  const clipName = step.animClip;
  const kind = step.hitbox.kind;
  const alt = stepIndex % 2 === 1 ? -1 : 1;

  // ARCHER: Crisp draw, TwinShot double-pulse, 360° BackflipShot somersault, FanSpread arc, deep ChargedPierce
  if (cls === 'archer') {
    if (clipName.includes('Backflip')) {
      const ft = [0, totalSec * 0.18, totalSec * 0.42, totalSec * 0.65, totalSec * 0.84, totalSec];
      return new THREE.AnimationClip(clipName, totalSec, [
        makeRelPosTrack(rig, 'Hips', ft, [
          [0, 0, 0],
          [0, -0.1, 0.04],
          [0, 0.46, -0.1],
          [0, 0.34, -0.18],
          [0, 0.06, -0.08],
          [0, 0, 0],
        ]),
        makeRelRotTrack(rig, 'Hips', ft, [
          [0, 0, 0],
          [-0.55, 0, 0],
          [-2.6, 0, 0],
          [-4.7, 0, 0],
          [-5.95, 0, 0],
          [-6.283, 0, 0],
        ]),
        makeRelRotTrack(rig, 'UpperArm_L', ft, [
          [0, 0, 0],
          [-1.05, 0.35, 0.15],
          [-1.45, 0.3, 0.1],
          [-1.25, 0.28, 0.1],
          [-0.7, 0.15, 0.05],
          [0, 0, 0],
        ]),
        makeRelRotTrack(rig, 'UpperArm_R', ft, [
          [0, 0, 0],
          [-1.15, -0.42, -0.22],
          [-0.65, 0.25, -0.35],
          [-0.45, 0.15, -0.25],
          [-0.25, 0.08, -0.12],
          [0, 0, 0],
        ]),
        makeRelRotTrack(rig, 'Thigh_L', ft, [[0, 0, 0], [-0.45, 0, 0], [-1.15, 0, 0], [-0.9, 0, 0], [-0.3, 0, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Shin_L', ft, [[0, 0, 0], [0.55, 0, 0], [1.35, 0, 0], [1.05, 0, 0], [0.35, 0, 0], [0, 0, 0]]),
      ]);
    }

    const isCharged = clipName.includes('Charged');
    const isTwin = clipName.includes('Twin');
    const drawY = isCharged ? -0.68 : -0.5;
    if (isTwin) {
      const tt = [0, totalSec * 0.2, totalSec * 0.42, totalSec * 0.62, totalSec * 0.82, totalSec];
      return new THREE.AnimationClip(clipName, totalSec, [
        makeRelPosTrack(rig, 'Hips', tt, [[0, 0, 0], [0, -0.05, -0.04], [0, -0.02, 0.04], [0, -0.06, -0.03], [0, -0.02, 0.03], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', tt, [[0, 0, 0], [0.06, -0.45, 0], [0.04, -0.35, 0], [0.08, -0.52, 0], [0.04, -0.3, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Head', tt, [[0, 0, 0], [0, 0.4, 0], [0, 0.3, 0], [0, 0.45, 0], [0, 0.25, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', tt, [[0, 0, 0], [-0.95, 0.4, 0.1], [-0.92, 0.38, 0.1], [-0.98, 0.42, 0.1], [-0.82, 0.3, 0.08], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', tt, [[0, 0, 0], [-1.15, -0.48, -0.25], [-0.45, 0.18, -0.35], [-1.18, -0.45, -0.25], [-0.4, 0.15, -0.28], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Forearm_R', tt, [[0, 0, 0], [-0.95, 0, 0], [-0.15, 0, 0], [-0.95, 0, 0], [-0.12, 0, 0], [0, 0, 0]]),
      ]);
    }

    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.06, -0.05], [0, -0.03, 0.05], [0, -0.02, 0.02], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [0.04, -0.22, 0], [0.06, -0.16, 0], [0.03, -0.1, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.06, drawY, 0], [0.08, drawY * 0.85, 0], [0.04, drawY * 0.4, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [0, -drawY * 0.8, 0], [0.05, -drawY * 0.65, 0], [0, -drawY * 0.3, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.96, 0.44, 0.12], [-1.0, 0.42, 0.12], [-0.78, 0.3, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_L', t, [[0, 0, 0], [0.12, 0, 0], [0.14, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.18, -0.48, -0.25], [-0.45, 0.22, -0.38], [-0.35, 0.15, -0.25], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.98, 0, 0], [-0.1, 0, 0], [-0.18, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-0.26, 0, 0], [-0.36, 0, 0], [-0.2, 0, 0], [0, 0, 0]]),
    ]);
  }

  // CASTER: Bolt flick, TwinOrbs weave, StaffPulse hover thrust, upright Staff Slam PillarDetonate
  if (cls === 'caster') {
    const isPillar = clipName.includes('Pillar');
    const isPulse = clipName.includes('Pulse');
    if (isPillar) {
      return new THREE.AnimationClip(clipName, totalSec, [
        makeRelPosTrack(rig, 'Hips', t, [[0, 0.08, 0], [0, 0.22, -0.04], [0, -0.06, 0.06], [0, 0.02, 0.02], [0, 0.08, 0]]),
        makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.18, -0.15, 0], [0.22, 0.15, 0], [0.1, 0.06, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.15, -0.15, -0.18], [-0.65, 0.1, 0.08], [-0.45, 0.05, 0.04], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.35, 0, 0], [0.15, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.55, 0.2, 0.25], [-0.95, -0.15, 0.3], [-0.6, 0, 0.15], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Staff_Crystal', t, [[0, 0, 0], [0, 1.6, 0], [0, 4.2, 0], [0, 5.5, 0], [0, 6.283, 0]]),
      ]);
    }
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0.06, 0],
        [0, isPulse ? 0.12 : 0.04, -0.04],
        [0, isPulse ? -0.04 : 0.09, 0.06],
        [0, 0.03, 0.03],
        [0, 0.06, 0],
      ]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.1, -0.16 * alt, 0], [0.18, 0.2 * alt, 0], [0.1, 0.1 * alt, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.16, -0.3 * alt, 0], [0.24, 0.34 * alt, 0], [0.12, 0.14 * alt, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Clavicle_R', t, [[0, 0, 0], [0, 0, -0.18], [0, 0, 0.06], [0, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.68, -0.22, -0.18], [-0.65, 0.28, 0.14], [-0.5, 0.15, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.45, 0, 0], [0.25, 0, 0], [0.1, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Hand_R', t, [[0, 0, 0], [-0.25, 0, 0], [0.45, 0.2, 0], [0.2, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.92, 0.28, 0.22], [-1.32, -0.18, 0.06], [-0.8, 0, 0.05], [0, 0, 0]]),
    ]);
  }

  // WHIRLWIND (Berserker 360° spin) / RIDER CLOAK WHIP (360° whip spin) / ASSASSIN EVISCERATE (360° shadow sweep)
  if (clipName.includes('Whirlwind') || clipName.includes('CloakWhip') || clipName.includes('Eviscerate')) {
    const isLow = clipName.includes('Eviscerate');
    const st = [0, totalSec * 0.2, totalSec * 0.45, totalSec * 0.72, totalSec];
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', st, [
        [0, 0, 0],
        [0, isLow ? -0.18 : -0.08, -0.04],
        [0, isLow ? -0.22 : -0.04, 0.08],
        [0, isLow ? -0.12 : -0.06, 0.05],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Hips', st, [
        [0, 0, 0],
        [0, -0.95, 0],
        [0, 2.1, 0],
        [0, 4.4, 0],
        [0, 6.283, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', st, [[0, 0, 0], [0.22, -0.45, 0], [0.3, 0.45, 0], [0.2, 0.2, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', st, [[0, 0, 0], [-1.15, -0.3, -0.68], [-1.28, 0.3, -0.88], [-1.0, 0.2, -0.52], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', st, [[0, 0, 0], [-0.95, 0.4, 0.58], [-1.15, 0.3, 0.75], [-0.85, 0.2, 0.4], [0, 0, 0]]),
    ]);
  }

  // ASSASSIN 4-HIT SCISSOR FLURRY / DUAL X-SLASH
  if (cls === 'assassin' && (clipName.includes('Flurry') || clipName.includes('Cross'))) {
    if (clipName.includes('Flurry')) {
      const ft = [0, totalSec * 0.16, totalSec * 0.34, totalSec * 0.52, totalSec * 0.72, totalSec];
      return new THREE.AnimationClip(clipName, totalSec, [
        makeRelPosTrack(rig, 'Hips', ft, [[0, 0, 0], [0, -0.1, 0.06], [0, -0.12, 0.12], [0, -0.1, 0.16], [0, -0.06, 0.08], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', ft, [[0, 0, 0], [0.24, -0.5, 0], [0.28, 0.52, 0], [0.28, -0.52, 0], [0.22, 0.45, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', ft, [[0, 0, 0], [-1.25, -0.65, -0.35], [-0.8, 0.85, -0.3], [-1.3, -0.65, -0.35], [-0.75, 0.75, -0.25], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_L', ft, [[0, 0, 0], [-0.8, -0.85, 0.3], [-1.25, 0.65, 0.35], [-0.75, -0.85, 0.3], [-1.25, 0.65, 0.35], [0, 0, 0]]),
      ]);
    }
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.12, -0.04], [0, -0.1, 0.14], [0, -0.06, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.18, 0, 0], [0.34, 0, 0], [0.2, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.15, -0.88, -0.45], [-0.88, 0.92, 0.32], [-0.45, 0.45, 0.15], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.15, 0.88, 0.45], [-0.88, -0.92, -0.32], [-0.45, -0.45, -0.15], [0, 0, 0]]),
    ]);
  }

  // LANCER TRIPLE JAB & SPIRAL PIERCE
  if (cls === 'lancer' && (clipName.includes('TripleJab') || clipName.includes('SpiralPierce'))) {
    if (clipName.includes('TripleJab')) {
      const jt = [0, totalSec * 0.18, totalSec * 0.35, totalSec * 0.52, totalSec * 0.7, totalSec * 0.86, totalSec];
      return new THREE.AnimationClip(clipName, totalSec, [
        makeRelPosTrack(rig, 'Hips', jt, [[0, 0, 0], [0, -0.08, -0.06], [0, -0.1, 0.14], [0, -0.08, 0.06], [0, -0.1, 0.18], [0, -0.06, 0.1], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', jt, [[0, 0, 0], [0.1, -0.35, 0], [0.28, 0.38, 0], [0.14, -0.25, 0], [0.32, 0.42, 0], [0.16, 0.2, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', jt, [[0, 0, 0], [0.6, -0.22, -0.2], [-1.55, 0.2, 0.12], [0.45, -0.18, -0.15], [-1.62, 0.22, 0.14], [-0.8, 0.1, 0.06], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Forearm_R', jt, [[0, 0, 0], [-0.75, 0, 0], [0.42, 0, 0], [-0.65, 0, 0], [0.45, 0, 0], [0.15, 0, 0], [0, 0, 0]]),
      ]);
    }
    const ct = [0, totalSec * 0.22, totalSec * 0.5, totalSec * 0.76, totalSec];
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', ct, [[0, 0, 0], [0, 0.16, -0.08], [0, 0.22, 0.26], [0, -0.05, 0.14], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Hips', ct, [[0, 0, 0], [0.35, 0, 0.5], [0.55, 0, 3.14], [0.28, 0, 5.4], [0, 0, 6.283]]),
      makeRelRotTrack(rig, 'UpperArm_R', ct, [[0, 0, 0], [-1.25, 0.15, -0.12], [-1.62, 0.18, 0.08], [-1.2, 0.12, 0.04], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', ct, [[0, 0, 0], [0.35, 0, 0], [0.48, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
    ]);
  }

  // THRUST / GAUNTLET BASH / LOW SLIDE / VAULT KNEE
  if (kind === 'thrust') {
    const isLowSlide = clipName.includes('LowSlide');
    const isVault = clipName.includes('VaultKnee');
    const isGauntlet = clipName.includes('Gauntlet');
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, isLowSlide ? -0.24 : -0.08, -0.1],
        [0, isVault ? 0.22 : isLowSlide ? -0.38 : -0.1, 0.24],
        [0, isLowSlide ? -0.24 : -0.06, 0.15],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Spine', t, [
        [0, 0, 0],
        [-0.1, -0.22, 0],
        [isLowSlide ? -0.38 : 0.26, isGauntlet ? -0.28 : 0.28, 0],
        [0.14, 0.16, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [
        [0, 0, 0],
        [-0.12, -0.4, 0],
        [isLowSlide ? -0.32 : 0.34, isGauntlet ? -0.44 : 0.42, 0],
        [0.18, 0.24, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [0.08, 0.28, 0], [-0.22, -0.28, 0], [-0.12, -0.14, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Clavicle_R', t, [[0, 0, 0], [0, -0.22, 0], [0, 0.28, 0], [0, 0.16, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [0.65, -0.22, -0.22],
        isGauntlet ? [0.45, -0.25, -0.32] : [-1.58, 0.18, 0.12],
        [-1.12, 0.12, 0.06],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.75, 0, 0], [0.42, 0, 0], [0.24, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.15, 0, 0], [0.34, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [
        [0, 0, 0],
        [-0.35, 0.2, 0.2],
        isGauntlet ? [-1.52, -0.32, 0.18] : cls === 'assassin' ? [-1.45, -0.18, -0.1] : [0.55, -0.25, 0.32],
        isGauntlet ? [-1.05, -0.18, 0.1] : cls === 'assassin' ? [-1.1, -0.1, 0] : [0.32, -0.12, 0.18],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [0.24, 0, 0], [isVault ? -1.18 : isLowSlide ? -0.95 : -0.72, 0, 0], [-0.45, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.2, 0, 0], [isVault ? 1.28 : 0.68, 0, 0], [0.42, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_R', t, [[0, 0, 0], [-0.18, 0, 0], [0.65, 0, 0], [0.38, 0, 0], [0, 0, 0]]),
    ]);
  }

  // OVERHEAD CLEAVE / SLAM / EARTHSHATTER / POUCH DETONATE / OVERHEAD SLAM
  if (kind === 'aoe') {
    const isLeapSlam = clipName.includes('Earthshatter') || clipName.includes('Overhead');
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, isLeapSlam ? 0.28 : 0.14, -0.06],
        [0, isLeapSlam ? -0.2 : -0.14, 0.18],
        [0, -0.12, 0.12],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.26, -0.12, 0], [0.36, 0.12, 0], [0.22, 0.08, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.32, -0.18, 0], [0.46, 0.18, 0], [0.28, 0.1, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Clavicle_R', t, [[0, 0, 0], [0, 0, -0.24], [0, 0, 0.14], [0, 0, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Clavicle_L', t, [[0, 0, 0], [0, 0, 0.24], [0, 0, -0.14], [0, 0, -0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.55, -0.18, 0.18], [-0.22, 0.24, -0.18], [-0.32, 0.14, -0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.45, 0, 0], [0.22, 0, 0], [0.1, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.22, 0, 0], [0.35, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-2.35, 0.18, -0.18], [-0.25, -0.24, 0.18], [-0.32, -0.14, 0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-0.25, 0, 0], [-0.56, 0, 0.08], [-0.35, 0, 0.04], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.28, 0, 0], [0.68, 0, 0], [0.42, 0, 0], [0, 0, 0]]),
    ]);
  }

  // WIDE HORIZONTAL / DIAGONAL / UPPERCUT SLASHES
  const isUppercut = clipName.includes('Uppercut') || clipName.includes('Up');
  const startPitch = isUppercut ? 0.35 : -1.25;
  const endPitch = isUppercut ? -2.05 : -0.78;
  return new THREE.AnimationClip(clipName, totalSec, [
    makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.05, -0.04], [0, -0.06, 0.1], [0, -0.03, 0.06], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.06, -0.28 * alt, 0], [0.16, 0.34 * alt, 0], [0.1, 0.22 * alt, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.08, -0.45 * alt, 0], [0.24, 0.56 * alt, 0], [0.14, 0.35 * alt, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [0.04, 0.32 * alt, 0], [-0.12, -0.35 * alt, 0], [-0.06, -0.2 * alt, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Clavicle_R', t, [[0, 0, 0], [0, -0.2 * alt, -0.08], [0, 0.24 * alt, 0.05], [0, 0.14 * alt, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [startPitch, -0.72 * alt, -0.42],
      [endPitch, 0.88 * alt, 0.28],
      [endPitch * 0.8, 0.55 * alt, 0.14],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.52, 0, 0], [0.28, 0, 0], [0.12, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Hand_R', t, [[0, 0, 0], [0, -0.25 * alt, -0.22], [0, 0.35 * alt, 0.25], [0, 0.18 * alt, 0.1], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0],
      cls === 'assassin' ? [-1.15, 0.72 * alt, 0.38] : [-0.3, 0.25 * alt, 0.22],
      cls === 'assassin' ? [-0.82, -0.85 * alt, -0.28] : [0.38, -0.32 * alt, 0.28],
      cls === 'assassin' ? [-0.45, -0.45 * alt, -0.14] : [0.2, -0.16 * alt, 0.14],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [0.15, 0, 0], [-0.42, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.15, 0, 0], [0.38, 0, 0], [0.2, 0, 0], [0, 0, 0]]),
  ]);
}

function buildSkillActionClip(
  rig: CharacterRig,
  skill: SpecialSkillDefinition,
  isUltimate: boolean
): THREE.AnimationClip {
  const d = isUltimate ? 0.54 : 0.38;
  const t = [0, d * 0.24, d * 0.52, d * 0.78, d];
  const tag = skill.mechanicTag;

  if (tag === 'parry_riposte') {
    // Saber: cross-guard brace -> explosive golden counter riposte lunge
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, -0.09, -0.06], [0, -0.04, 0.18], [0, -0.03, 0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.1, 0.48, -0.08], [0.24, -0.56, 0.08], [0.12, -0.28, 0.04], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.42, 0.72, 0.4], [-1.08, -0.82, -0.28], [-0.55, -0.35, -0.1], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.96, -0.4, 0.35], [0.46, 0.24, 0.3], [0.22, 0.12, 0.14], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.25, 0, 0.15], [0.32, 0, -0.1], [0.14, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (tag === 'wave_cleave') {
    // Saber Ult: two-handed Sovereign Excalibur skyward raise with apex hold -> radiant ground-cleave slam
    const st = [0, d * 0.22, d * 0.44, d * 0.68, d];
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', st, [[0, 0, 0], [0, 0.18, -0.08], [0, 0.24, -0.04], [0, -0.16, 0.24], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', st, [[0, 0, 0], [-0.28, 0, 0], [-0.32, 0, 0], [0.38, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', st, [[0, 0, 0], [-0.36, 0, 0], [-0.4, 0, 0], [0.54, 0.2, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', st, [[0, 0, 0], [-2.8, 0.18, -0.14], [-2.85, 0.18, -0.14], [-0.42, 0.26, -0.12], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', st, [[0, 0, 0], [-2.65, -0.18, 0.14], [-2.7, -0.18, 0.14], [-0.46, -0.24, 0.12], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', st, [[0, 0, 0], [-0.24, 0, 0], [-0.24, 0, 0], [0.44, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (tag === 'arrow_volley' || tag === 'starfall_rail') {
    // Archer: skyward volley draw OR soaring leap-shot downward canopy starfall
    const isStarfall = tag === 'starfall_rail';
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, isStarfall ? 0.34 : -0.06, -0.05],
        [0, isStarfall ? 0.44 : 0.12, isStarfall ? -0.12 : 0.03],
        [0, -0.05, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.36, -0.48, 0], [isStarfall ? 0.28 : -0.24, -0.42, 0], [0.06, -0.16, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-2.05, 0.32, 0.12], [isStarfall ? -0.65 : -1.85, 0.3, 0.1], [-0.95, 0.2, 0.05], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.82, -0.45, -0.22], [-0.85, 0.24, -0.42], [-0.42, 0.12, -0.2], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-1.15, 0, 0], [-0.1, 0, 0], [-0.15, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-0.3, 0, 0], [isStarfall ? -0.85 : -0.2, 0, 0], [-0.2, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (tag === 'rapid_thrust_barrage' || tag === 'meteor_lunge') {
    const isMeteor = tag === 'meteor_lunge';
    if (!isMeteor) {
      const bt = [0, d * 0.16, d * 0.34, d * 0.52, d * 0.72, d];
      return new THREE.AnimationClip(skill.animClip, d, [
        makeRelPosTrack(rig, 'Hips', bt, [[0, 0, 0], [0, -0.1, -0.06], [0, -0.08, 0.18], [0, -0.1, 0.08], [0, -0.08, 0.22], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Chest', bt, [[0, 0, 0], [-0.2, -0.45, 0], [0.38, 0.48, 0], [0.16, -0.35, 0], [0.42, 0.52, 0], [0, 0, 0]]),
        makeRelRotTrack(rig, 'UpperArm_R', bt, [[0, 0, 0], [0.7, -0.22, -0.18], [-1.62, 0.22, 0.12], [0.55, -0.2, -0.16], [-1.68, 0.26, 0.14], [0, 0, 0]]),
        makeRelRotTrack(rig, 'Forearm_R', bt, [[0, 0, 0], [-0.8, 0, 0], [0.46, 0, 0], [-0.7, 0, 0], [0.48, 0, 0], [0, 0, 0]]),
      ]);
    }
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, 0.46, -0.08], [0, -0.16, 0.28], [0, -0.08, 0.16], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.26, -0.28, 0], [0.46, 0.3, 0], [0.22, 0.16, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.3, -0.48, 0], [0.62, 0.52, 0], [0.28, 0.28, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.45, -0.24, -0.18], [-1.62, 0.26, 0.14], [-1.3, 0.14, 0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.18, 0, 0], [0.36, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [0.25, 0, 0], [-0.88, 0, 0], [-0.46, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.3, 0, 0], [0.92, 0, 0], [0.45, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (tag === 'grapple_tether' || tag === 'spectral_stampede') {
    const isStampede = tag === 'spectral_stampede';
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, -0.14, -0.06],
        [0, isStampede ? 0.18 : -0.08, 0.26],
        [0, -0.06, 0.14],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [0.22, -0.32, 0], [0.42, 0.36, 0], [0.2, 0.18, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.28, -0.45, 0], [0.52, 0.48, 0], [0.24, 0.24, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.35, 0.35, 0.2], [-1.62, -0.25, 0.12], [-0.9, -0.1, 0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [0.55, -0.2, -0.24], [-1.25, 0.3, -0.25], [-0.6, 0.16, -0.14], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-0.4, 0, 0], [-0.95, 0, 0], [-0.5, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.45, 0, 0], [0.95, 0, 0], [0.48, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (tag === 'runic_prime_field' || tag === 'astral_vortex') {
    const isNova = tag === 'astral_vortex';
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0.08, 0],
        [0, isNova ? 0.42 : 0.24, -0.04],
        [0, isNova ? 0.3 : 0.16, 0.04],
        [0, 0.14, 0],
        [0, 0.08, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.26, 0, 0], [0.2, 0, 0], [0.08, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [-0.3, 0, 0], [0.12, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.35, -0.25, -0.35], [-1.35, 0.3, -0.62], [-0.85, 0.18, -0.32], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-2.25, 0.25, 0.35], [-1.25, -0.3, 0.62], [-0.75, -0.18, 0.32], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Staff_Crystal', t, [[0, 0, 0], [0, 2.2, 0], [0, 4.6, 0], [0, 5.8, 0], [0, 6.283, 0]]),
    ]);
  }

  if (tag === 'shadow_blink' || tag === 'phantom_zigzag') {
    const isPhantom = tag === 'phantom_zigzag';
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, -0.18, -0.08],
        [0, isPhantom ? 0.14 : -0.12, 0.28],
        [0, -0.08, 0.14],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, -0.55, 0],
        [0, isPhantom ? 3.14 : 0.45, 0],
        [0, isPhantom ? 5.2 : 0.22, 0],
        [0, isPhantom ? 6.283 : 0, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.28, -0.4, 0], [0.38, 0.48, 0], [0.18, 0.24, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-0.9, -0.5, -0.4], [-1.45, 0.72, -0.65], [-0.75, 0.36, -0.32], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.9, 0.5, 0.4], [-1.45, -0.72, 0.65], [-0.75, -0.36, 0.32], [0, 0, 0]]),
    ]);
  }

  // Berserker: Warcry roar (bloodlust_frenzy) or Cataclysmic Earthshatter leap-slam (seismic_cone)
  const isRoar = tag === 'bloodlust_frenzy';
  return new THREE.AnimationClip(skill.animClip, d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, isRoar ? -0.14 : 0.36, -0.07],
      [0, isRoar ? 0.06 : -0.24, isRoar ? 0.06 : 0.26],
      [0, -0.1, 0.12],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [isRoar ? 0.28 : -0.44, 0, 0],
      [isRoar ? -0.54 : 0.68, 0, 0],
      [isRoar ? -0.24 : 0.36, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [0.18, 0, 0], [isRoar ? -0.64 : 0.12, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [isRoar ? 0.44 : -2.72, -0.28, -0.34],
      [isRoar ? 0.52 : -0.18, 0.22, isRoar ? -0.98 : -0.15],
      [0.22, 0.12, -0.42],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0],
      [isRoar ? 0.44 : -2.55, 0.28, 0.34],
      [isRoar ? 0.52 : -0.18, -0.22, isRoar ? 0.98 : 0.15],
      [0.22, -0.12, 0.42],
      [0, 0, 0],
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

export class CharacterRigAnimator {
  public readonly rig: CharacterRig;
  public readonly mixer: THREE.AnimationMixer;
  private activeAction: THREE.AnimationAction | null = null;
  private activeClipName = '';
  private oneShotRemaining = 0;
  private loopingEmote: string | null = null;
  private showcasePose: 'idle' | 'weapon' | 'runes' | null = null;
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
    if (this.activeClipName === clipName && loop) {
      if (this.activeAction) this.activeAction.timeScale = timeScale;
      return;
    }
    const clip = this.rig.clips[clipName];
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
    this.activeClipName = clipName;
    if (!loop) {
      this.oneShotRemaining = Math.max(0.08, clip.duration / Math.max(0.25, timeScale));
    }
  }

  public playOneShot(clipName: string, targetDurationSec?: number): void {
    this.loopingEmote = null;
    this.showcasePose = null;
    const clip = this.rig.clips[clipName];
    if (!clip) return;
    this.combatPulse = 1.0;
    const scale =
      targetDurationSec && targetDurationSec > 0.04 ? clip.duration / targetDurationSec : 1;
    this.play(clipName, 0.035, false, THREE.MathUtils.clamp(scale, 0.55, 2.8));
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
