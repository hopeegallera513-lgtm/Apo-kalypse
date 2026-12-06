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
  clips.Walk = buildGaitClip(rig, profile, 'Walk', 0.92 / profile.strideSpeedMultiplier, 0.44);
  clips.Run = buildGaitClip(rig, profile, 'Run', 0.54 / profile.strideSpeedMultiplier, 0.88);
  clips.Dash = buildDashClip(rig, profile);
  clips.HitReact = buildHitReactClip(rig);
  clips.Death = buildDeathClip(rig);

  const stepEntries = Object.values(moveset.steps);
  stepEntries.forEach((step, idx) => {
    clips[step.animClip] = buildMoveActionClip(rig, step, idx);
  });

  clips[moveset.skills.skill1.animClip] = buildSkillActionClip(rig, moveset.skills.skill1, false);
  clips[moveset.skills.skill2.animClip] = buildSkillActionClip(rig, moveset.skills.skill2, true);

  for (const c of Object.values(clips)) {
    c.optimize();
  }
  return clips;
}

function buildIdleClip(rig: CharacterRig, profile: ClassRigProportions): THREE.AnimationClip {
  const t = [0, 1.05, 2.1];
  const breathe = profile.classId === 'berserker' ? 0.05 : 0.028;
  const tracks: THREE.KeyframeTrack[] = [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, -0.018 * profile.heightScale, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [profile.torsoLeanRad, 0, 0],
      [profile.torsoLeanRad - breathe, 0.02, 0],
      [profile.torsoLeanRad, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [-0.04, 0, -0.03],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0],
      [-0.03, 0, 0.03],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, 0, 0],
      [0.025, -0.02, 0],
      [0, 0, 0],
    ]),
  ];
  return new THREE.AnimationClip('Idle', 2.1, tracks);
}

function buildGaitClip(
  rig: CharacterRig,
  profile: ClassRigProportions,
  name: string,
  duration: number,
  strideAmp: number
): THREE.AnimationClip {
  const q1 = duration * 0.25;
  const half = duration * 0.5;
  const q3 = duration * 0.75;
  const t = [0, q1, half, q3, duration];

  const isRun = strideAmp > 0.6;
  const bounce = (isRun ? 0.058 : 0.026) * profile.heightScale;
  const sway = profile.hipSwayAmplitude;
  const lean = profile.torsoLeanRad + (isRun ? 0.14 : 0.05);
  const armSwing =
    profile.classId === 'archer' || profile.classId === 'caster'
      ? strideAmp * 0.35
      : strideAmp * 0.72;

  const tracks: THREE.KeyframeTrack[] = [
    makeRelPosTrack(rig, 'Hips', t, [
      [-sway, -bounce * 0.35, 0],
      [0, bounce, 0],
      [sway, -bounce * 0.35, 0],
      [0, bounce, 0],
      [-sway, -bounce * 0.35, 0],
    ]),
    makeRelRotTrack(rig, 'Hips', t, [
      [0, 0.08, -sway * 0.5],
      [0, 0, 0],
      [0, -0.08, sway * 0.5],
      [0, 0, 0],
      [0, 0.08, -sway * 0.5],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [lean, -0.11, 0],
      [lean - 0.02, 0, 0],
      [lean, 0.11, 0],
      [lean - 0.02, 0, 0],
      [lean, -0.11, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [-lean * 0.45, 0.06, 0],
      [-lean * 0.45, 0, 0],
      [-lean * 0.45, -0.06, 0],
      [-lean * 0.45, 0, 0],
      [-lean * 0.45, 0.06, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [
      [-strideAmp, 0, 0],
      [0.08, 0, 0],
      [strideAmp * 0.85, 0, 0],
      [-0.18, 0, 0],
      [-strideAmp, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_L', t, [
      [0.14, 0, 0],
      [0.2, 0, 0],
      [0.42, 0, 0],
      [strideAmp * 1.05, 0, 0],
      [0.14, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_R', t, [
      [strideAmp * 0.85, 0, 0],
      [-0.18, 0, 0],
      [-strideAmp, 0, 0],
      [0.08, 0, 0],
      [strideAmp * 0.85, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_R', t, [
      [0.42, 0, 0],
      [strideAmp * 1.05, 0, 0],
      [0.14, 0, 0],
      [0.2, 0, 0],
      [0.42, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [armSwing, 0, 0],
      [0, 0, 0],
      [-armSwing, 0, 0],
      [0, 0, 0],
      [armSwing, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [-armSwing * 0.75, 0, 0],
      [0, 0, 0],
      [armSwing * 0.75, 0, 0],
      [0, 0, 0],
      [-armSwing * 0.75, 0, 0],
    ]),
  ];
  return new THREE.AnimationClip(name, duration, tracks);
}

function buildDashClip(rig: CharacterRig, profile: ClassRigProportions): THREE.AnimationClip {
  const d = 0.24;
  const t = [0, 0.07, 0.17, d];
  return new THREE.AnimationClip('Dash', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, -0.14 * profile.heightScale, 0.1],
      [0, -0.1 * profile.heightScale, 0.06],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [0.46, 0, 0],
      [0.36, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_L', t, [
      [0, 0, 0],
      [-0.85, 0, 0],
      [-0.65, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Shin_L', t, [
      [0, 0, 0],
      [0.75, 0, 0],
      [0.55, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Thigh_R', t, [
      [0, 0, 0],
      [0.75, 0, 0],
      [0.55, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0],
      [0.55, 0, 0.2],
      [0.45, 0, 0.15],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [0.55, 0, -0.2],
      [0.45, 0, -0.15],
      [0, 0, 0],
    ]),
  ]);
}

function buildHitReactClip(rig: CharacterRig): THREE.AnimationClip {
  const d = 0.24;
  const t = [0, 0.06, 0.15, d];
  return new THREE.AnimationClip('HitReact', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, -0.05, -0.08],
      [0, -0.02, -0.04],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [-0.32, 0.14, 0],
      [-0.14, 0.06, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Head', t, [
      [0, 0, 0],
      [-0.26, -0.1, 0],
      [-0.1, -0.04, 0],
      [0, 0, 0],
    ]),
  ]);
}

function buildDeathClip(rig: CharacterRig): THREE.AnimationClip {
  const d = 0.65;
  const t = [0, 0.25, d];
  return new THREE.AnimationClip('Death', d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, -0.35, -0.12],
      [0, -0.78, -0.32],
    ]),
    makeRelRotTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [-0.55, 0, 0],
      [-1.35, 0.12, 0],
    ]),
  ]);
}

function buildMoveActionClip(
  rig: CharacterRig,
  step: AttackStepDefinition,
  stepIndex: number
): THREE.AnimationClip {
  const totalSec = Math.max(0.18, (step.windupMs + step.activeMs + step.recoveryMs) / 1000);
  const wT = Math.min(totalSec * 0.34, Math.max(0.04, step.windupMs / 1000));
  const aT = Math.min(totalSec * 0.76, wT + Math.max(0.06, step.activeMs / 1000));
  const t = [0, wT, aT, totalSec];

  const cls = rig.classId;
  const kind = step.hitbox.kind;
  const alt = stepIndex % 2 === 1 ? -1 : 1;

  if (cls === 'archer') {
    // Bow draw & crisp release
    return new THREE.AnimationClip(step.animClip, totalSec, [
      makeRelRotTrack(rig, 'Chest', t, [
        [0, 0, 0],
        [0.05, -0.45, 0],
        [0.08, -0.35, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [
        [0, 0, 0],
        [-0.95, 0.35, 0.1],
        [-0.95, 0.35, 0.1],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [-1.05, -0.35, -0.25],
        [-0.55, 0.1, -0.35],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Forearm_R', t, [
        [0, 0, 0],
        [-0.85, 0, 0],
        [-0.15, 0, 0],
        [0, 0, 0],
      ]),
    ]);
  }

  if (cls === 'caster') {
    // Staff raise & arcane projection
    return new THREE.AnimationClip(step.animClip, totalSec, [
      makeRelRotTrack(rig, 'Chest', t, [
        [0, 0, 0],
        [-0.14, -0.25 * alt, 0],
        [0.24, 0.28 * alt, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [-1.45, -0.2, -0.15],
        [-0.75, 0.25, 0.1],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [
        [0, 0, 0],
        [-0.65, 0.2, 0.2],
        [-1.1, -0.15, 0.05],
        [0, 0, 0],
      ]),
    ]);
  }

  if (kind === 'thrust') {
    // Deep piercing lunge (Lancer, Saber thrust, Assassin scissor/eviscerate, Rider vault)
    return new THREE.AnimationClip(step.animClip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, -0.06, -0.08],
        [0, -0.08, 0.18],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [
        [0, 0, 0],
        [-0.12, -0.38, 0],
        [0.34, 0.42, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [0.55, -0.2, -0.2],
        [-1.45, 0.15, 0.1],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Forearm_R', t, [
        [0, 0, 0],
        [-0.65, 0, 0],
        [0.35, 0, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [
        [0, 0, 0],
        [-0.35, 0.2, 0.2],
        cls === 'assassin' ? [-1.35, -0.15, -0.1] : [0.45, -0.2, 0.3],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Thigh_L', t, [
        [0, 0, 0],
        [0.2, 0, 0],
        [-0.65, 0, 0],
        [0, 0, 0],
      ]),
    ]);
  }

  if (kind === 'aoe') {
    // Overhead cleave / slam / whirlwind
    const isSpin = step.animClip.includes('Whirlwind');
    return new THREE.AnimationClip(step.animClip, totalSec, [
      makeRelPosTrack(rig, 'Hips', t, [
        [0, 0, 0],
        [0, 0.1, -0.05],
        [0, -0.14, 0.14],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'Chest', t, [
        [0, 0, 0],
        [-0.32, isSpin ? -1.2 : -0.15, 0],
        [0.48, isSpin ? 1.8 : 0.15, 0],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_R', t, [
        [0, 0, 0],
        [-2.35, -0.15, 0.15],
        [-0.35, 0.2, -0.15],
        [0, 0, 0],
      ]),
      makeRelRotTrack(rig, 'UpperArm_L', t, [
        [0, 0, 0],
        [-2.15, 0.15, -0.15],
        [-0.35, -0.2, 0.15],
        [0, 0, 0],
      ]),
    ]);
  }

  // Default wide horizontal / diagonal melee slash (alternating R->L and L->R)
  return new THREE.AnimationClip(step.animClip, totalSec, [
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [-0.08, -0.45 * alt, 0],
      [0.24, 0.52 * alt, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [-1.15, -0.65 * alt, -0.35],
      [-0.85, 0.78 * alt, 0.25],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Forearm_R', t, [
      [0, 0, 0],
      [-0.45, 0, 0],
      [0.2, 0, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0],
      cls === 'assassin' ? [-1.05, 0.65 * alt, 0.35] : [-0.25, 0.2 * alt, 0.2],
      cls === 'assassin' ? [-0.85, -0.78 * alt, -0.25] : [0.3, -0.25 * alt, 0.25],
      [0, 0, 0],
    ]),
  ]);
}

function buildSkillActionClip(
  rig: CharacterRig,
  skill: SpecialSkillDefinition,
  isUltimate: boolean
): THREE.AnimationClip {
  const d = isUltimate ? 0.48 : 0.34;
  const t = [0, d * 0.32, d * 0.68, d];
  return new THREE.AnimationClip(skill.animClip, d, [
    makeRelPosTrack(rig, 'Hips', t, [
      [0, 0, 0],
      [0, isUltimate ? 0.14 : -0.06, -0.06],
      [0, -0.12, 0.16],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'Chest', t, [
      [0, 0, 0],
      [-0.28, -0.35, 0],
      [0.42, 0.45, 0],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_R', t, [
      [0, 0, 0],
      [-2.2, -0.25, 0.1],
      [-0.55, 0.35, -0.15],
      [0, 0, 0],
    ]),
    makeRelRotTrack(rig, 'UpperArm_L', t, [
      [0, 0, 0],
      [-1.85, 0.25, -0.1],
      [-0.55, -0.35, 0.15],
      [0, 0, 0],
    ]),
  ]);
}

export class CharacterRigAnimator {
  public readonly rig: CharacterRig;
  public readonly mixer: THREE.AnimationMixer;
  private activeAction: THREE.AnimationAction | null = null;
  private activeClipName = '';
  private oneShotRemaining = 0;
  private elapsed = 0;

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
    const clip = this.rig.clips[clipName];
    if (!clip) return;
    const scale =
      targetDurationSec && targetDurationSec > 0.04 ? clip.duration / targetDurationSec : 1;
    this.play(clipName, 0.05, false, THREE.MathUtils.clamp(scale, 0.55, 2.6));
  }

  public update(deltaSec: number, planarSpeed = 0, isDashing = false): void {
    this.elapsed += deltaSec;

    if (this.oneShotRemaining > 0) {
      this.oneShotRemaining -= deltaSec;
    }

    if (this.oneShotRemaining <= 0) {
      if (isDashing) {
        this.play('Dash', 0.05, true, 1.15);
      } else if (planarSpeed > 9.5) {
        const runScale = THREE.MathUtils.clamp(planarSpeed / 18, 0.85, 1.45);
        this.play('Run', 0.12, true, runScale);
      } else if (planarSpeed > 0.6) {
        this.play('Walk', 0.14, true, 1.05);
      } else {
        this.play('Idle', 0.16, true, 1.0);
      }
    }

    this.mixer.update(deltaSec);
    this.updateSecondaryBones(planarSpeed);
  }

  private updateSecondaryBones(planarSpeed: number): void {
    const speedNorm = Math.min(1, planarSpeed / 18);
    const windPitch = speedNorm * 0.34 + Math.sin(this.elapsed * (3.2 + speedNorm * 5.0)) * (0.04 + speedNorm * 0.08);
    const swayZ = Math.cos(this.elapsed * 2.7) * (0.03 + speedNorm * 0.05);

    const cloakB = this.rig.bones.Cloak_B;
    const cloakL = this.rig.bones.Cloak_L;
    const cloakR = this.rig.bones.Cloak_R;
    if (cloakB) cloakB.rotation.set(windPitch, 0, swayZ * 0.4);
    if (cloakL) cloakL.rotation.set(windPitch * 0.8, 0, 0.1 + speedNorm * 0.12 + swayZ);
    if (cloakR) cloakR.rotation.set(windPitch * 0.8, 0, -0.1 - speedNorm * 0.12 + swayZ);

    const skirtB = this.rig.bones.Skirt_B;
    const skirtL = this.rig.bones.Skirt_L;
    const skirtR = this.rig.bones.Skirt_R;
    if (skirtB) skirtB.rotation.set(windPitch * 0.55, 0, 0);
    if (skirtL) skirtL.rotation.set(windPitch * 0.35, 0, 0.06 + speedNorm * 0.08);
    if (skirtR) skirtR.rotation.set(windPitch * 0.35, 0, -0.06 - speedNorm * 0.08);

    const crystal = this.rig.bones.Staff_Crystal;
    if (crystal) {
      const baseP = this.rig.restPositions.Staff_Crystal;
      crystal.position.set(baseP.x, baseP.y + Math.sin(this.elapsed * 3.4) * 0.035, baseP.z);
      crystal.rotation.y = this.elapsed * 1.9;
    }
  }
}
