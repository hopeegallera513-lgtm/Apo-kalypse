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
  | 'Spine'
  | 'Chest'
  | 'Neck'
  | 'Head'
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
  | 'Cloak_R'
  | 'Cloak_B'
  | 'Skirt_L'
  | 'Skirt_R'
  | 'Skirt_B'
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
    secondaryBones: ['Skirt_L', 'Skirt_R', 'Skirt_B'],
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
    secondaryBones: ['Cloak_L', 'Cloak_R', 'Cloak_B', 'Back_Mount'],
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
    secondaryBones: ['Skirt_L', 'Skirt_R'],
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
    secondaryBones: ['Cloak_L', 'Cloak_R', 'Cloak_B', 'Back_Mount'],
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
    secondaryBones: ['Skirt_L', 'Skirt_R', 'Skirt_B', 'Staff_Crystal'],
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
    secondaryBones: ['Cloak_L', 'Cloak_R', 'Cloak_B'],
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
    secondaryBones: ['Skirt_L', 'Skirt_R', 'Skirt_B'],
  },
};

export interface CharacterRig {
  classId: CharacterClassId;
  root: THREE.Group;
  skeleton: THREE.Skeleton;
  bones: Record<HumanoidBoneName, THREE.Bone>;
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
  const spine = createBone('Spine', hips, [0, 0.14 * h, 0]);
  const chest = createBone('Chest', spine, [0, 0.22 * h, 0]);
  const neck = createBone('Neck', chest, [0, 0.22 * h, 0]);
  createBone('Head', neck, [0, 0.1 * h, 0]);

  const clavL = createBone('Clavicle_L', chest, [0.06 * w, 0.18 * h, 0]);
  const upperArmL = createBone('UpperArm_L', clavL, [0.13 * w, 0, 0]);
  const forearmL = createBone('Forearm_L', upperArmL, [0, -0.26 * h, 0]);
  const handL = createBone('Hand_L', forearmL, [0, -0.24 * h, 0]);
  createBone('Weapon_L', handL, [0, -0.06 * h, 0.04]);

  const clavR = createBone('Clavicle_R', chest, [-0.06 * w, 0.18 * h, 0]);
  const upperArmR = createBone('UpperArm_R', clavR, [-0.13 * w, 0, 0]);
  const forearmR = createBone('Forearm_R', upperArmR, [0, -0.26 * h, 0]);
  const handR = createBone('Hand_R', forearmR, [0, -0.24 * h, 0]);
  const weaponR = createBone('Weapon_R', handR, [0, -0.06 * h, 0.04]);

  createBone('Staff_Crystal', weaponR, [0, 0.0, 0.98 * h]);
  createBone('Back_Mount', chest, [0, 0.1 * h, -0.15 * w]);
  createBone('Cloak_L', chest, [0.16 * w, 0.16 * h, -0.1 * w]);
  createBone('Cloak_R', chest, [-0.16 * w, 0.16 * h, -0.1 * w]);
  createBone('Cloak_B', chest, [0, 0.16 * h, -0.15 * w]);

  createBone('Skirt_L', hips, [0.15 * w, -0.02 * h, 0]);
  createBone('Skirt_R', hips, [-0.15 * w, -0.02 * h, 0]);
  createBone('Skirt_B', hips, [0, -0.02 * h, -0.14 * w]);

  const thighL = createBone('Thigh_L', hips, [0.105 * w, -0.04 * h, 0]);
  const shinL = createBone('Shin_L', thighL, [0, -0.4 * h, 0]);
  const footL = createBone('Foot_L', shinL, [0, -0.4 * h, 0]);
  createBone('Toe_L', footL, [0, -0.06 * h, 0.12 * h]);

  const thighR = createBone('Thigh_R', hips, [-0.105 * w, -0.04 * h, 0]);
  const shinR = createBone('Shin_R', thighR, [0, -0.4 * h, 0]);
  const footR = createBone('Foot_R', shinR, [0, -0.4 * h, 0]);
  createBone('Toe_R', footR, [0, -0.06 * h, 0.12 * h]);

  for (const [boneKey, euler] of Object.entries(profile.restPose)) {
    const b = bones[boneKey as HumanoidBoneName];
    if (b && euler) {
      b.rotation.set(euler[0], euler[1], euler[2]);
    }
  }

  const boneList = Object.values(bones);
  for (const b of boneList) {
    const key = b.name as HumanoidBoneName;
    restQuaternions[key] = b.quaternion.clone();
    restPositions[key] = b.position.clone();
  }

  const root = new THREE.Group();
  root.name = `RigRoot_${classId}`;
  root.add(rootBone);
  root.updateMatrixWorld(true);

  const skeleton = new THREE.Skeleton(boneList);
  skeleton.calculateInverses();

  const rig: CharacterRig = {
    classId,
    root,
    skeleton,
    bones,
    restQuaternions,
    restPositions,
    clips: {},
  };
  rig.clips = compileCharacterAnimationClips(rig);
  return rig;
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
  const hipDip = cls === 'berserker' ? 0.032 * h : cls === 'assassin' ? 0.026 * h : isCaster ? -0.055 * h : 0.018 * h;
  const chestPitch = cls === 'berserker' ? 0.082 : isCaster ? 0.032 : 0.042;
  const headScanY = cls === 'archer' ? 0.11 : cls === 'assassin' ? 0.08 : cls === 'rider' ? 0.065 : 0.035;
  const stanceSquat = cls === 'assassin' ? -0.075 * h : cls === 'berserker' ? -0.03 * h : isCaster ? 0.11 * h : 0;

  // Class-distinct upper-body idle poses
  const chestYaw = cls === 'archer' ? -0.14 : cls === 'lancer' ? -0.18 : cls === 'saber' ? -0.08 : 0;
  const armRIdle: Array<[number, number, number]> =
    cls === 'saber'
      ? [[-0.24, -0.12, -0.08], [-0.28, -0.1, -0.11], [-0.32, -0.08, -0.13], [-0.27, -0.1, -0.1], [-0.24, -0.12, -0.08]]
      : cls === 'lancer'
      ? [[0.14, -0.16, -0.12], [0.1, -0.14, -0.14], [0.06, -0.12, -0.16], [0.11, -0.14, -0.14], [0.14, -0.16, -0.12]]
      : cls === 'berserker'
      ? [[0.06, -0.08, -0.12], [-0.02, -0.04, -0.16], [-0.08, 0, -0.19], [-0.01, -0.05, -0.15], [0.06, -0.08, -0.12]]
      : isCaster
      ? [[-0.12, 0, -0.06], [-0.18, 0.05, -0.09], [-0.15, 0.02, -0.08], [-0.1, -0.03, -0.05], [-0.12, 0, -0.06]]
      : [[0, 0, 0], [-0.04, 0, -0.025], [-0.07, 0.02, -0.045], [-0.03, 0, -0.02], [0, 0, 0]];

  const armLIdle: Array<[number, number, number]> =
    isCaster
      ? [[-0.28, 0.18, 0.14], [-0.42, 0.28, 0.2], [-0.32, 0.12, 0.16], [-0.22, 0.22, 0.1], [-0.28, 0.18, 0.14]]
      : cls === 'archer'
      ? [[-0.18, 0.08, 0.06], [-0.24, 0.12, 0.09], [-0.22, 0.1, 0.08], [-0.16, 0.06, 0.05], [-0.18, 0.08, 0.06]]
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
    const sq = cls === 'assassin' ? 1.0 : 0.65;
    tracks.push(
      makeRelRotTrack(rig, 'Thigh_L', t, [[-0.16 * sq, 0, 0.06], [-0.2 * sq, 0, 0.06], [-0.23 * sq, 0, 0.06], [-0.19 * sq, 0, 0.06], [-0.16 * sq, 0, 0.06]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0.26 * sq, 0, 0], [0.33 * sq, 0, 0], [0.38 * sq, 0, 0], [0.31 * sq, 0, 0], [0.26 * sq, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_R', t, [[-0.11 * sq, 0, -0.06], [-0.15 * sq, 0, -0.06], [-0.18 * sq, 0, -0.06], [-0.14 * sq, 0, -0.06], [-0.11 * sq, 0, -0.06]]),
      makeRelRotTrack(rig, 'Shin_R', t, [[0.2 * sq, 0, 0], [0.26 * sq, 0, 0], [0.3 * sq, 0, 0], [0.24 * sq, 0, 0], [0.2 * sq, 0, 0]])
    );
  } else if (isCaster) {
    // Graceful floating hover legs slightly trailing in air
    tracks.push(
      makeRelRotTrack(rig, 'Thigh_L', t, [[-0.08, 0, 0.04], [-0.14, 0, 0.05], [-0.1, 0, 0.04], [-0.06, 0, 0.03], [-0.08, 0, 0.04]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0.22, 0, 0], [0.3, 0, 0], [0.24, 0, 0], [0.18, 0, 0], [0.22, 0, 0]]),
      makeRelRotTrack(rig, 'Foot_L', t, [[0.28, 0, 0], [0.34, 0, 0], [0.3, 0, 0], [0.24, 0, 0], [0.28, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_R', t, [[0.06, 0, -0.04], [0.02, 0, -0.05], [0.08, 0, -0.04], [0.1, 0, -0.03], [0.06, 0, -0.04]]),
      makeRelRotTrack(rig, 'Shin_R', t, [[0.14, 0, 0], [0.18, 0, 0], [0.12, 0, 0], [0.1, 0, 0], [0.14, 0, 0]]),
      makeRelRotTrack(rig, 'Foot_R', t, [[0.24, 0, 0], [0.3, 0, 0], [0.26, 0, 0], [0.22, 0, 0], [0.24, 0, 0]])
    );
  } else if (cls === 'saber' || cls === 'lancer' || cls === 'berserker') {
    // Planted martial/combat stance with asymmetric front/back foot bracing
    const wide = cls === 'berserker' ? 0.14 : 0.08;
    tracks.push(
      makeRelRotTrack(rig, 'Thigh_L', t, [[-0.1, 0.06, wide], [-0.12, 0.06, wide], [-0.14, 0.06, wide], [-0.11, 0.06, wide], [-0.1, 0.06, wide]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0.14, 0, 0], [0.18, 0, 0], [0.2, 0, 0], [0.16, 0, 0], [0.14, 0, 0]]),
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
  const bounce = (isRun ? (isCaster ? 0.036 : 0.072) : isCaster ? 0.02 : 0.032) * h;
  const hoverBias = isCaster ? (isRun ? 0.1 : 0.08) * h : 0;
  const sway = profile.hipSwayAmplitude;
  const lean =
    profile.torsoLeanRad +
    (isRun
      ? cls === 'assassin'
        ? 0.34
        : cls === 'lancer'
        ? 0.24
        : cls === 'berserker'
        ? 0.2
        : 0.16
      : 0.05);
  const armSwing =
    cls === 'archer' || isCaster
      ? strideAmp * 0.28
      : cls === 'assassin' && isRun
      ? strideAmp * 0.2
      : cls === 'lancer' && isRun
      ? strideAmp * 0.32
      : strideAmp * 0.82;
  const backArmBiasR =
    cls === 'assassin' && isRun
      ? 0.96
      : cls === 'lancer' && isRun
      ? 0.42
      : cls === 'saber' && isRun
      ? 0.28
      : isCaster && isRun
      ? -0.35
      : 0;
  const backArmBiasL =
    cls === 'assassin' && isRun
      ? 0.96
      : cls === 'archer' && isRun
      ? -0.25
      : isCaster && isRun
      ? 0.22
      : 0;

  const tracks: THREE.KeyframeTrack[] = [
    // Hips vertical contact-rebound-passing-peak cycle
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
    // Spine + Chest counter-rotation against hips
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
    // Left Leg
    makeRelRotTrack(rig, 'Thigh_L', t, [
      [-strideAmp * (isCaster ? 0.62 : 1.0), 0, 0],
      [-strideAmp * (isCaster ? 0.2 : 0.28), 0, 0],
      [strideAmp * (isCaster ? 0.45 : 0.54), 0, 0],
      [strideAmp * (isCaster ? 0.66 : 0.9), 0, 0],
      [strideAmp * 0.15, 0, 0],
      [-strideAmp * (isCaster ? 0.48 : 0.74), 0, 0],
      [-strideAmp * (isCaster ? 0.62 : 1.0), 0, 0],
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
      [isCaster ? 0.12 : -0.22, 0, 0],
      [0.06, 0, 0],
      [0.18, 0, 0],
      [0.36, 0, 0],
      [-0.14, 0, 0],
      [-0.24, 0, 0],
      [isCaster ? 0.12 : -0.22, 0, 0],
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
    // Right Leg (half-cycle offset)
    makeRelRotTrack(rig, 'Thigh_R', t, [
      [strideAmp * (isCaster ? 0.66 : 0.9), 0, 0],
      [strideAmp * 0.15, 0, 0],
      [-strideAmp * (isCaster ? 0.48 : 0.74), 0, 0],
      [-strideAmp * (isCaster ? 0.62 : 1.0), 0, 0],
      [-strideAmp * (isCaster ? 0.2 : 0.28), 0, 0],
      [strideAmp * (isCaster ? 0.45 : 0.54), 0, 0],
      [strideAmp * (isCaster ? 0.66 : 0.9), 0, 0],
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
      [isCaster ? 0.12 : -0.22, 0, 0],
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
    // Shoulders & Arms counter-swing with class weapon posture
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
  return new THREE.AnimationClip('Dash', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, -0.16 * h, 0.06],
      [0, -0.12 * h, 0.14],
      [0, -0.05 * h, 0.06],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [0, 0, 0],
      [0.24, 0, 0],
      [0.28, 0, 0],
      [0.12, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [0.32, 0, 0],
      [0.36, 0, 0],
      [0.14, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, 0, 0],
      [-0.35, 0, 0],
      [-0.4, 0, 0],
      [-0.18, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [
      [0, 0, 0],
      [-0.95, 0, 0],
      [-0.78, 0, 0],
      [-0.35, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_L', t, [
      [0, 0, 0],
      [0.95, 0, 0],
      [0.72, 0, 0],
      [0.25, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Foot_L', t, [[0, 0, 0], [0.25, 0, 0], [0.2, 0, 0], [0.08, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'Thigh_R', t, [
      [0, 0, 0],
      [0.85, 0, 0],
      [0.72, 0, 0],
      [0.28, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_R', t, [[0, 0, 0], [0.35, 0, 0], [0.42, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0],
      [0.68, 0, 0.22],
      [0.76, 0, 0.26],
      [0.35, 0, 0.12],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [0.68, 0, -0.22],
      [0.76, 0, -0.26],
      [0.35, 0, -0.12],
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

  // ARCHER: Crisp draw, twin snap, backflip vault shot, fan spread, piercing full-draw
  if (cls === 'archer') {
    const isBackflip = clipName.includes('Backflip');
    const isCharged = clipName.includes('Charged');
    const drawY = isCharged ? -0.62 : -0.48;
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, -0.05, isBackflip ? 0.08 : -0.04],
        [0, isBackflip ? 0.24 : -0.03, isBackflip ? -0.18 : 0.04],
        [0, isBackflip ? 0.06 : -0.02, isBackflip ? -0.1 : 0.02],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Spine', t, [
        [0, 0, 0],
        [0.04, -0.2, 0],
        [isBackflip ? -0.35 : 0.06, -0.16, 0],
        [0.03, -0.1, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [
        [0, 0, 0],
        [0.05, drawY, 0],
        [isBackflip ? -0.3 : 0.06, drawY * 0.85, 0],
        [0.04, drawY * 0.4, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Head', t, [
        [0, 0, 0],
        [0, -drawY * 0.8, 0],
        [0.05, -drawY * 0.65, 0],
        [0, -drawY * 0.3, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [
        [0, 0, 0],
        [-0.95, 0.42, 0.12],
        [-0.98, 0.42, 0.12],
        [-0.78, 0.3, 0.08],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Forearm_L', t, [
        [0, 0, 0],
        [0.12, 0, 0],
        [0.14, 0, 0],
        [0.05, 0, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [-1.12, -0.45, -0.25],
        [-0.45, 0.2, -0.38],
        [-0.35, 0.15, -0.25],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Forearm_R', t, [
        [0, 0, 0],
        [-0.95, 0, 0],
        [-0.1, 0, 0],
        [-0.18, 0, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Thigh_L', t, [
        [0, 0, 0],
        [-0.25, 0, 0],
        [isBackflip ? -0.85 : -0.35, 0, 0],
        [-0.2, 0, 0],
        [0, 0, 0],
      ]),
    ]);
  }

  // CASTER: Graceful staff arc, orb weave, and pillar detonation
  if (cls === 'caster') {
    const isSlam = clipName.includes('Pulse') || clipName.includes('Pillar');
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, isSlam ? 0.08 : -0.02, -0.04],
        [0, isSlam ? -0.1 : 0.03, 0.06],
        [0, -0.04, 0.03],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Spine', t, [
        [0, 0, 0],
        [-0.1, -0.15 * alt, 0],
        [0.18, 0.18 * alt, 0],
        [0.1, 0.1 * alt, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [
        [0, 0, 0],
        [-0.16, -0.28 * alt, 0],
        [0.24, 0.3 * alt, 0],
        [0.12, 0.14 * alt, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Clavicle_R', t, [
        [0, 0, 0],
        [0, 0, -0.18],
        [0, 0, 0.06],
        [0, 0, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [-1.65, -0.22, -0.18],
        [-0.65, 0.25, 0.14],
        [-0.5, 0.15, 0.08],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Forearm_R', t, [
        [0, 0, 0],
        [-0.45, 0, 0],
        [0.25, 0, 0],
        [0.1, 0, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Hand_R', t, [
        [0, 0, 0],
        [-0.25, 0, 0],
        [0.45, 0.2, 0],
        [0.2, 0, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [
        [0, 0, 0],
        [-0.85, 0.25, 0.22],
        [-1.25, -0.15, 0.06],
        [-0.8, 0, 0.05],
        [0, 0, 0],
      ]),
    ]);
  }

  // WHIRLWIND (Berserker 360 full-body axe spin!)
  if (clipName.includes('Whirlwind')) {
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, -0.08, -0.05],
        [0, -0.04, 0.08],
        [0, -0.06, 0.05],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, -0.9, 0],
        [0, 1.9, 0],
        [0, 4.2, 0],
        [0, 6.283, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [
        [0, 0, 0],
        [0.18, -0.45, 0],
        [0.26, 0.45, 0],
        [0.2, 0.2, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [-1.1, -0.3, -0.65],
        [-1.25, 0.3, -0.85],
        [-1.1, 0.2, -0.55],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [
        [0, 0, 0],
        [-0.95, 0.4, 0.55],
        [-1.1, 0.3, 0.7],
        [-0.85, 0.2, 0.4],
        [0, 0, 0],
      ]),
    ]);
  }

  // THRUST / LUNGE / VAULT / SLIDE / EVISCERATE
  if (kind === 'thrust') {
    const isLowSlide = clipName.includes('LowSlide');
    const isVault = clipName.includes('VaultKnee');
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, isLowSlide ? -0.22 : -0.07, -0.1],
        [0, isVault ? 0.16 : isLowSlide ? -0.34 : -0.1, 0.24],
        [0, isLowSlide ? -0.24 : -0.06, 0.15],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Spine', t, [
        [0, 0, 0],
        [-0.1, -0.22, 0],
        [isLowSlide ? -0.3 : 0.24, 0.28, 0],
        [0.14, 0.16, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [
        [0, 0, 0],
        [-0.12, -0.4, 0],
        [isLowSlide ? -0.24 : 0.32, 0.42, 0],
        [0.18, 0.24, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Head', t, [
        [0, 0, 0],
        [0.08, 0.28, 0],
        [-0.22, -0.28, 0],
        [-0.12, -0.14, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Clavicle_R', t, [
        [0, 0, 0],
        [0, -0.22, 0],
        [0, 0.28, 0],
        [0, 0.16, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [0.65, -0.22, -0.22],
        [-1.55, 0.18, 0.12],
        [-1.32, 0.12, 0.06],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Forearm_R', t, [
        [0, 0, 0],
        [-0.75, 0, 0],
        [0.42, 0, 0],
        [0.24, 0, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Weapon_R', t, [
        [0, 0, 0],
        [-0.15, 0, 0],
        [0.32, 0, 0],
        [0.18, 0, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [
        [0, 0, 0],
        [-0.35, 0.2, 0.2],
        cls === 'assassin' ? [-1.45, -0.18, -0.1] : [0.55, -0.25, 0.32],
        cls === 'assassin' ? [-1.1, -0.1, 0] : [0.32, -0.12, 0.18],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Thigh_L', t, [
        [0, 0, 0],
        [0.24, 0, 0],
        [isVault ? -1.15 : -0.72, 0, 0],
        [-0.45, 0, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Shin_L', t, [
        [0, 0, 0],
        [0.2, 0, 0],
        [isVault ? 1.25 : 0.68, 0, 0],
        [0.42, 0, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Thigh_R', t, [
        [0, 0, 0],
        [-0.18, 0, 0],
        [0.65, 0, 0],
        [0.38, 0, 0],
        [0, 0, 0],
      ]),
    ]);
  }

  // OVERHEAD CLEAVE / SLAM / EARTHSHATTER / POUCH DETONATE
  if (kind === 'aoe') {
    return new THREE.AnimationClip(clipName, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, 0.14, -0.06],
        [0, -0.16, 0.16],
        [0, -0.12, 0.12],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Spine', t, [
        [0, 0, 0],
        [-0.22, -0.12, 0],
        [0.32, 0.12, 0],
        [0.22, 0.08, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [
        [0, 0, 0],
        [-0.28, -0.18, 0],
        [0.42, 0.18, 0],
        [0.28, 0.1, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Clavicle_R', t, [[0, 0, 0], [0, 0, -0.24], [0, 0, 0.14], [0, 0, 0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Clavicle_L', t, [[0, 0, 0], [0, 0, 0.24], [0, 0, -0.14], [0, 0, -0.08], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [-2.48, -0.18, 0.18],
        [-0.22, 0.24, -0.18],
        [-0.32, 0.14, -0.1],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-0.45, 0, 0], [0.22, 0, 0], [0.1, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.22, 0, 0], [0.35, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [
        [0, 0, 0],
        [-2.25, 0.18, -0.18],
        [-0.25, -0.24, 0.18],
        [-0.32, -0.14, 0.1],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-0.2, 0, 0], [-0.52, 0, 0.08], [-0.35, 0, 0.04], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.22, 0, 0], [0.65, 0, 0], [0.42, 0, 0], [0, 0, 0]]),
    ]);
  }

  // WIDE HORIZONTAL / DIAGONAL / UPPERCUT SLASHES (with alternating body twist + wrist follow-through)
  const isUppercut = clipName.includes('Uppercut') || clipName.includes('Up');
  const startPitch = isUppercut ? 0.35 : -1.25;
  const endPitch = isUppercut ? -2.05 : -0.78;
  return new THREE.AnimationClip(clipName, totalSec, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, -0.05, -0.04],
      [0, -0.06, 0.1],
      [0, -0.03, 0.06],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Spine', t, [
      [0, 0, 0],
      [-0.06, -0.28 * alt, 0],
      [0.16, 0.34 * alt, 0],
      [0.1, 0.22 * alt, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [-0.08, -0.45 * alt, 0],
      [0.24, 0.56 * alt, 0],
      [0.14, 0.35 * alt, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, 0, 0],
      [0.04, 0.32 * alt, 0],
      [-0.12, -0.35 * alt, 0],
      [-0.06, -0.2 * alt, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Clavicle_R', t, [
      [0, 0, 0],
      [0, -0.2 * alt, -0.08],
      [0, 0.24 * alt, 0.05],
      [0, 0.14 * alt, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [startPitch, -0.72 * alt, -0.42],
      [endPitch, 0.88 * alt, 0.28],
      [endPitch * 0.8, 0.55 * alt, 0.14],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Forearm_R', t, [
      [0, 0, 0],
      [-0.52, 0, 0],
      [0.28, 0, 0],
      [0.12, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Hand_R', t, [
      [0, 0, 0],
      [0, -0.25 * alt, -0.22],
      [0, 0.35 * alt, 0.25],
      [0, 0.18 * alt, 0.1],
      [0, 0, 0],
    ]),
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
    // Saber Ult: two-handed Sovereign Excalibur skyward raise -> radiant ground-cleave slam
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [[0, 0, 0], [0, 0.18, -0.08], [0, -0.14, 0.22], [0, -0.08, 0.14], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.28, 0, 0], [0.36, 0, 0], [0.2, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.36, 0, 0], [0.52, 0.2, 0], [0.28, 0.1, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.75, 0.22, -0.18], [-0.42, 0.26, -0.12], [-0.28, 0.14, -0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-2.55, -0.22, 0.18], [-0.46, -0.24, 0.12], [-0.28, -0.14, 0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.2, 0, 0], [0.42, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (tag === 'arrow_volley' || tag === 'starfall_rail') {
    // Archer: skyward volley draw & agile leap-release
    const isStarfall = tag === 'starfall_rail';
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, isStarfall ? 0.26 : -0.06, -0.05],
        [0, isStarfall ? 0.34 : 0.08, isStarfall ? -0.12 : 0.03],
        [0, -0.05, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.36, -0.48, 0], [-0.22, -0.38, 0], [0.06, -0.16, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-2.05, 0.32, 0.12], [-1.85, 0.3, 0.1], [-0.95, 0.2, 0.05], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-1.82, -0.45, -0.22], [-0.9, 0.24, -0.42], [-0.42, 0.12, -0.2], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Forearm_R', t, [[0, 0, 0], [-1.15, 0, 0], [-0.1, 0, 0], [-0.15, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-0.3, 0, 0], [isStarfall ? -0.75 : -0.2, 0, 0], [-0.2, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (tag === 'rapid_thrust_barrage' || tag === 'meteor_lunge') {
    // Lancer: rapid lightning thrust flurry or soaring meteor plunge
    const isMeteor = tag === 'meteor_lunge';
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, isMeteor ? 0.38 : -0.1, -0.08],
        [0, isMeteor ? -0.16 : -0.06, 0.26],
        [0, -0.08, 0.16],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [-0.24, -0.28, 0], [0.36, 0.3, 0], [0.2, 0.16, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.26, -0.48, 0], [0.46, 0.52, 0], [0.26, 0.28, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [isMeteor ? -2.35 : 0.72, -0.24, -0.18],
        [-1.62, 0.26, 0.14],
        [-1.3, 0.14, 0.06],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Weapon_R', t, [[0, 0, 0], [-0.18, 0, 0], [0.36, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [0.25, 0, 0], [-0.88, 0, 0], [-0.46, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.3, 0, 0], [0.92, 0, 0], [0.45, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (tag === 'grapple_tether' || tag === 'spectral_stampede') {
    // Rider: low aerodynamic slipstream hook snap or full-tilt vanguard mount surge
    const isStampede = tag === 'spectral_stampede';
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, -0.14, -0.06],
        [0, isStampede ? 0.12 : -0.08, 0.24],
        [0, -0.06, 0.14],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Spine', t, [[0, 0, 0], [0.22, -0.32, 0], [0.38, 0.36, 0], [0.2, 0.18, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.28, -0.45, 0], [0.48, 0.48, 0], [0.24, 0.24, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-1.35, 0.35, 0.2], [-1.62, -0.25, 0.12], [-0.9, -0.1, 0.06], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [0.55, -0.2, -0.24], [-1.15, 0.3, -0.25], [-0.6, 0.16, -0.14], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Thigh_L', t, [[0, 0, 0], [-0.4, 0, 0], [-0.95, 0, 0], [-0.5, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Shin_L', t, [[0, 0, 0], [0.45, 0, 0], [0.95, 0, 0], [0.48, 0, 0], [0, 0, 0]]),
    ]);
  }

  if (tag === 'runic_prime_field' || tag === 'astral_vortex') {
    // Caster: ascending levitation + dual-arm mystic convergence gesture
    const isNova = tag === 'astral_vortex';
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0.08, 0],
        [0, isNova ? 0.36 : 0.22, -0.04],
        [0, isNova ? 0.26 : 0.14, 0.04],
        [0, 0.14, 0],
        [0, 0.08, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [-0.24, 0, 0], [0.18, 0, 0], [0.08, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Head', t, [[0, 0, 0], [-0.28, 0, 0], [0.12, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-2.25, -0.25, -0.35], [-1.35, 0.3, -0.58], [-0.85, 0.18, -0.32], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-2.15, 0.25, 0.35], [-1.25, -0.3, 0.58], [-0.75, -0.18, 0.32], [0, 0, 0]]),
      makeRelRotTrack(rig, 'Staff_Crystal', t, [[0, 0, 0], [0, 2.2, 0], [0, 4.6, 0], [0, 5.8, 0], [0, 6.283, 0]]),
    ]);
  }

  if (tag === 'shadow_blink' || tag === 'phantom_zigzag') {
    // Assassin: vanished shadow-spin & crisscrossing twin-dagger execution
    const isPhantom = tag === 'phantom_zigzag';
    return new THREE.AnimationClip(skill.animClip, d, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, -0.18, -0.08],
        [0, isPhantom ? 0.12 : -0.12, 0.26],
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
      makeRelRotTrack(rig, 'Chest', t, [[0, 0, 0], [0.28, -0.4, 0], [0.36, 0.48, 0], [0.18, 0.24, 0], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [[0, 0, 0], [-0.9, -0.5, -0.4], [-1.45, 0.72, -0.65], [-0.75, 0.36, -0.32], [0, 0, 0]]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [[0, 0, 0], [-0.9, 0.5, 0.4], [-1.45, -0.72, 0.65], [-0.75, -0.36, 0.32], [0, 0, 0]]),
    ]);
  }

  // Berserker: bloodlust_frenzy or seismic_cone
  const isRoar = tag === 'bloodlust_frenzy';
  return new THREE.AnimationClip(skill.animClip, d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, isRoar ? -0.12 : 0.24, -0.07],
      [0, isRoar ? 0.05 : -0.22, isRoar ? 0.06 : 0.22],
      [0, -0.1, 0.12],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [isRoar ? 0.26 : -0.42, 0, 0],
      [isRoar ? -0.48 : 0.62, 0, 0],
      [isRoar ? -0.24 : 0.36, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, 0, 0],
      [0.18, 0, 0],
      [isRoar ? -0.58 : 0.12, 0, 0],
      [-0.24, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [isRoar ? 0.4 : -2.65, -0.28, -0.34],
      [isRoar ? 0.48 : -0.18, 0.22, isRoar ? -0.92 : -0.15],
      [0.22, 0.12, -0.42],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0],
      [isRoar ? 0.4 : -2.45, 0.28, 0.34],
      [isRoar ? 0.48 : -0.18, -0.22, isRoar ? 0.92 : 0.15],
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

export class CharacterRigAnimator {
  public readonly rig: CharacterRig;
  public readonly mixer: THREE.AnimationMixer;
  private activeAction: THREE.AnimationAction | null = null;
  private activeClipName = '';
  private oneShotRemaining = 0;
  private loopingEmote: string | null = null;
  private elapsed = 0;
  private smoothBankZ = 0;
  private smoothSpeedNorm = 0;
  private combatPulse = 0;

  constructor(rig: CharacterRig) {
    this.rig = rig;
    this.mixer = new THREE.AnimationMixer(rig.root);
    this.play('Idle', 0.1, true);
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
    const clip = this.rig.clips[clipName];
    if (!clip) return;
    this.combatPulse = 1.0;
    const scale =
      targetDurationSec && targetDurationSec > 0.04 ? clip.duration / targetDurationSec : 1;
    this.play(clipName, 0.035, false, THREE.MathUtils.clamp(scale, 0.55, 2.8));
  }

  public playEmote(emote: string): void {
    const clipName = `Emote_${emote}`;
    const clip = this.rig.clips[clipName];
    if (!clip) return;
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

  public update(deltaSec: number, planarSpeed = 0, isDashing = false, yawDeltaRad = 0): void {
    this.elapsed += deltaSec;
    if (this.combatPulse > 0) {
      this.combatPulse = Math.max(0, this.combatPulse - deltaSec * 2.8);
    }

    if (planarSpeed > 0.55 || isDashing) {
      this.loopingEmote = null;
    }

    if (this.oneShotRemaining > 0) {
      this.oneShotRemaining -= deltaSec;
    }

    if (this.oneShotRemaining <= 0 && !this.loopingEmote) {
      if (isDashing) {
        this.play('Dash', 0.05, true, 1.0);
      } else if (planarSpeed > 5.8) {
        const runScale = THREE.MathUtils.clamp(planarSpeed / 11.5, 0.78, 1.32);
        this.play('Run', 0.12, true, runScale);
      } else if (planarSpeed > 0.45) {
        this.play('Walk', 0.14, true, 0.92);
      } else {
        this.play('Idle', 0.16, true, 1.0);
      }
    }

    this.mixer.update(deltaSec);

    // Smooth procedural turn banking & inertia lean on Hips
    const rawSpeedNorm = isDashing ? 1.15 : Math.min(1, planarSpeed / 11.5);
    this.smoothSpeedNorm = THREE.MathUtils.damp(this.smoothSpeedNorm, rawSpeedNorm, 10, deltaSec);
    const turnRate = deltaSec > 0.0001 ? THREE.MathUtils.clamp(yawDeltaRad / deltaSec, -12, 12) : 0;
    const targetBank = -turnRate * 0.022 * (0.35 + this.smoothSpeedNorm * 0.65);
    this.smoothBankZ = THREE.MathUtils.damp(this.smoothBankZ, targetBank, 12, deltaSec);

    const hips = this.rig.bones.Hips;
    if (hips && Math.abs(this.smoothBankZ) > 0.0005 && !this.loopingEmote) {
      hips.rotation.z += this.smoothBankZ;
    }

    this.updateSecondaryBones(this.smoothSpeedNorm, isDashing);
  }

  private updateSecondaryBones(speedNorm: number, isDashing: boolean): void {
    const burstSnap = this.combatPulse * 0.36;
    const freq = 2.8 + speedNorm * 4.6 + this.combatPulse * 4.0;
    const windPitch =
      speedNorm * 0.4 +
      burstSnap +
      Math.sin(this.elapsed * freq) * (0.04 + speedNorm * 0.095 + this.combatPulse * 0.08);
    const swayZ = Math.cos(this.elapsed * 2.2) * (0.03 + speedNorm * 0.06) + this.smoothBankZ * 1.4;

    const cloakB = this.rig.bones.Cloak_B;
    const cloakL = this.rig.bones.Cloak_L;
    const cloakR = this.rig.bones.Cloak_R;
    if (cloakB) cloakB.rotation.set(windPitch, 0, swayZ * 0.48);
    if (cloakL) cloakL.rotation.set(windPitch * 0.85, 0, 0.12 + speedNorm * 0.16 + swayZ);
    if (cloakR) cloakR.rotation.set(windPitch * 0.85, 0, -0.12 - speedNorm * 0.16 + swayZ);

    const thighL = this.rig.bones.Thigh_L;
    const thighR = this.rig.bones.Thigh_R;
    const legLiftL = thighL ? Math.max(0, -thighL.rotation.x) : 0;
    const legLiftR = thighR ? Math.max(0, -thighR.rotation.x) : 0;

    const skirtB = this.rig.bones.Skirt_B;
    const skirtL = this.rig.bones.Skirt_L;
    const skirtR = this.rig.bones.Skirt_R;
    if (skirtB) skirtB.rotation.set(windPitch * 0.62, 0, swayZ * 0.28);
    if (skirtL) skirtL.rotation.set(windPitch * 0.34 - legLiftL * 0.28, 0, 0.07 + speedNorm * 0.11 + legLiftL * 0.2);
    if (skirtR) skirtR.rotation.set(windPitch * 0.34 - legLiftR * 0.28, 0, -0.07 - speedNorm * 0.11 - legLiftR * 0.2);

    const backMount = this.rig.bones.Back_Mount;
    if (backMount) {
      const baseM = this.rig.restPositions.Back_Mount;
      const packBounce = (isDashing ? 1 : speedNorm) * Math.abs(Math.sin(this.elapsed * freq * 0.5)) * 0.036;
      backMount.position.set(baseM.x, baseM.y + packBounce, baseM.z);
      backMount.rotation.set(-speedNorm * 0.09 + swayZ * 0.28, 0, swayZ * 0.38);
    }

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
