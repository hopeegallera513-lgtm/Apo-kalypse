// @ts-nocheck
import * as THREE from './three-shim';
import { mergeGeometries } from './three-shim';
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
import { buildServantClassMesh, BuiltServantMesh, WORLD_RIG_SCALE } from './characterModels';
import { CHARACTER_MOVESETS } from './characterMovesets';
import {
  AttackAnimPhase,
  buildHumanoidRig,
  CharacterRig,
  CharacterRigAnimator,
  CombatLoopState,
  RigSockets,
} from './characterRig';
import {
  AtlasRect,
  CharacterSkinId,
  ENEMY_UV_ATLAS,
  getCharacterTextureCache,
} from './characterTextures';
import { countObjectTriangles } from './characterTopology';
import {
  ENEMY_TIER_MODS,
  EnemyTier,
  getGroundElevation,
  POISE_BREAK_DURATION_SEC,
  RENDER_LAYERS,
  ZombieKind,
} from './constants';
import { getLodConfigForTier, QualityTier, setHierarchyLayer } from './layerBloomPass';
import { ElementType, ServantClass } from './loadout';
import type { TalentSlot } from './talents';
import {
  colorizeGeometry,
  createAtlasCharacterMaterial,
  MaterialPalette,
  ResourceRegistry,
} from './materials';
import {
  applyPolarArcUVs,
  createArcaneRuneCircleShaderMaterial,
  createSlashTrailShaderMaterial,
  createTelegraphDecalShaderMaterial,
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

export type { CombatLoopState };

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
  getActiveSockets: () => RigSockets;
  setWeaponClass: (cls: ServantClass, elementHex: number, element?: ElementType) => void;
  setOutfitSkin: (skinId: CharacterSkinId) => void;
  setQualityTier: (tier: QualityTier) => void;
  getActiveSkinId: () => CharacterSkinId;
  setGlowEnabled: (enabled: boolean) => void;
  playAttackClip: (clipName: string, durationSec?: number) => void;
  playClip: (clipName: string, durationSec?: number) => void;
  setCombatLoopState: (state: CombatLoopState) => void;
  playExecCounter: (durationSec?: number) => void;
  setAttackPhase: (phase: AttackAnimPhase, progress: number) => void;
  playSkillClip: (slot: 'skill1' | 'skill2', overrideClip?: string, durationSec?: number) => void;
  playHitReact: () => void;
  playEmote: (emote: string) => void;
  setShowcasePose: (pose: 'idle' | 'weapon' | 'runes' | null) => void;
  updateAnimation: (dt: number, planarSpeed: number, isDashing: boolean, yawDeltaRad?: number) => void;
}

interface ClassModelBundle {
  rig: CharacterRig;
  animator: CharacterRigAnimator;
  parts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }>;
  bodyMesh: THREE.SkinnedMesh;
  bodyMat: THREE.MeshStandardMaterial;
  skinId: CharacterSkinId;
  qualityTier: QualityTier;
  textureKey: string | null;
  triangleCount: number;
}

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
  // Recompute flat per-triangle normals on non-indexed accent geometry
  merged.computeVertexNormals();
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

function gLimbLathe(rTop: number, rMid: number, rBot: number, height: number, radial = 8): THREE.BufferGeometry {
  const hh = height * 0.5;
  return gLathe(
    [
      [0, -hh],
      [rBot, -hh + height * 0.10],
      [rMid * 1.03, -hh * 0.15],
      [rMid, hh * 0.25],
      [rTop, hh - height * 0.10],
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
export function createPlayerRig(
  palette: MaterialPalette,
  registry: ResourceRegistry,
  initialQualityTier: QualityTier = 'high'
): PlayerRig {
  const group = new THREE.Group();
  const bodyParts: Array<{ mesh: THREE.Mesh; defaultMat: THREE.Material }> = [];
  const texCache = getCharacterTextureCache(registry);

  const shadow = new THREE.Mesh(palette.shadowGeo, palette.contactShadowHero);
  shadow.position.y = 0.025;
  group.add(shadow);

  // Dedicated real PointLight: always kept visible (intensity=0 when off) so NUM_POINT_LIGHTS never recompiles shaders
  const charLight = new THREE.PointLight(0xff5a36, 0, 14, 2.0);
  charLight.position.set(0, 1.45, 0.15);
  charLight.castShadow = false;
  charLight.visible = true;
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

  // Lightweight 1x1 placeholder texture for offscreen inactive classes so they hold 0 atlas RAM until equipped
  const placeholderTex = registry.trackTex(
    new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1, THREE.RGBAFormat)
  );
  placeholderTex.needsUpdate = true;

  let activeClass: ServantClass = 'saber';
  let activeSkinId: CharacterSkinId = 'default';
  let activeQualityTier: QualityTier = initialQualityTier;

  const buildClassBundle = (cls: ServantClass): ClassModelBundle => {
    const rig = buildHumanoidRig(cls);
    const built: BuiltServantMesh = buildServantClassMesh(
      cls,
      rig,
      palette,
      registry,
      elementalTrimMat,
      activeSkinId,
      activeQualityTier
    );
    const animator = new CharacterRigAnimator(rig);
    animator.setSecondaryBonesEnabled(activeQualityTier !== 'low');
    group.add(rig.root);

    // Release offscreen classes' initial textures until selected so only 1 hero atlas stays resident
    if (cls !== 'saber') {
      const oldKey = built.textureKey;
      built.bodyMat.map = placeholderTex;
      built.bodyMat.normalMap = placeholderTex;
      built.bodyMat.roughnessMap = placeholderTex;
      built.bodyMat.metalnessMap = placeholderTex;
      if (built.bodyMat.userData.surfaceMaskUniform) {
        built.bodyMat.userData.surfaceMaskUniform.value = placeholderTex;
      }
      texCache.release(oldKey);
      return {
        rig,
        animator,
        parts: built.parts,
        bodyMesh: built.bodyMesh,
        bodyMat: built.bodyMat,
        skinId: activeSkinId,
        qualityTier: activeQualityTier,
        textureKey: null,
        triangleCount: built.totalTriangles,
      };
    }

    return {
      rig,
      animator,
      parts: built.parts,
      bodyMesh: built.bodyMesh,
      bodyMat: built.bodyMat,
      skinId: built.skinId,
      qualityTier: built.qualityTier,
      textureKey: built.textureKey,
      triangleCount: built.totalTriangles,
    };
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
  elementalAuraGroup.position.y = 0.08;
  elementalAuraGroup.visible = false;
  const elementOrbMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const orb = new THREE.Mesh(registry.trackGeo(new THREE.SphereGeometry(0.11, 14, 10)), elementalTrimMat);
    const angle = (i * Math.PI * 2) / 3;
    orb.position.set(Math.cos(angle) * 0.96, 0, Math.sin(angle) * 0.96);
    elementalAuraGroup.add(orb);
    elementOrbMeshes.push(orb);
  }

  let glowEnabled = false;
  let activeShowcasePose: 'idle' | 'weapon' | 'runes' | null = null;

  const syncBundleTexture = (cls: ServantClass, bundle: ClassModelBundle, parkUnused: boolean): void => {
    if (parkUnused) {
      if (bundle.textureKey !== null) {
        const prevKey = bundle.textureKey;
        bundle.bodyMat.map = placeholderTex;
        bundle.bodyMat.normalMap = placeholderTex;
        bundle.bodyMat.roughnessMap = placeholderTex;
        bundle.bodyMat.metalnessMap = placeholderTex;
        if (bundle.bodyMat.userData.surfaceMaskUniform) {
          bundle.bodyMat.userData.surfaceMaskUniform.value = placeholderTex;
        }
        bundle.textureKey = null;
        texCache.release(prevKey);
      }
      return;
    }

    const nextTex = texCache.acquireHeroSkin(cls, activeSkinId, activeQualityTier);
    if (bundle.textureKey === nextTex.key) {
      // Balance refCount since acquireHeroSkin incremented it on hit
      texCache.release(nextTex.key);
      return;
    }
    const prevKey = bundle.textureKey;
    bundle.bodyMat.map = nextTex.albedoMap;
    bundle.bodyMat.normalMap = nextTex.normalMap;
    bundle.bodyMat.roughnessMap = nextTex.ormMap;
    bundle.bodyMat.metalnessMap = nextTex.ormMap;
    if (bundle.bodyMat.userData.surfaceMaskUniform) {
      bundle.bodyMat.userData.surfaceMaskUniform.value = nextTex.ormMap;
    }
    bundle.textureKey = nextTex.key;
    bundle.skinId = activeSkinId;
    bundle.qualityTier = activeQualityTier;
    texCache.release(prevKey);
  };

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
      charLight.visible = true;
      charLight.intensity = enabled ? (activeClass === 'berserker' ? 36 : 28) : 0;
      elementalTrimMat.emissiveIntensity = enabled ? 3.8 : 0;
      elementalAuraGroup.visible = enabled;
    },
    getActiveSockets: () => classBundles[activeClass].rig.sockets,
    getActiveSkinId: () => activeSkinId,
    setOutfitSkin: (skinId: CharacterSkinId) => {
      if (activeSkinId === skinId) return;
      activeSkinId = skinId;
      syncBundleTexture(activeClass, classBundles[activeClass], false);
    },
    setQualityTier: (tier: QualityTier) => {
      if (activeQualityTier === tier) return;
      activeQualityTier = tier;
      for (const [key, bundle] of Object.entries(classBundles) as Array<[ServantClass, ClassModelBundle]>) {
        bundle.animator.setSecondaryBonesEnabled(tier !== 'low');
        if (key === activeClass) {
          syncBundleTexture(key, bundle, false);
        }
      }
    },
    setWeaponClass: (cls: ServantClass, elementHex: number, element?: ElementType) => {
      activeClass = cls;
      elementalTrimMat.color.setHex(elementHex);
      elementalTrimMat.emissive.setHex(elementHex);
      palette.characterUniforms.uRimColor.value.setHex(elementHex);
      charLight.color.setHex(elementHex);
      charLight.visible = true;
      charLight.intensity = glowEnabled ? (cls === 'berserker' ? 36 : 28) : 0;
      charLight.distance = 14;
      result.triangleCount = classTriangleCounts[cls];

      for (const [key, bundle] of Object.entries(classBundles) as Array<[ServantClass, ClassModelBundle]>) {
        const isActive = key === cls;
        bundle.rig.root.visible = isActive;
        syncBundleTexture(key, bundle, !isActive);
        if (isActive) {
          bundle.animator.setSecondaryBonesEnabled(activeQualityTier !== 'low');
          bodyParts.length = 0;
          bodyParts.push(...bundle.parts);
          bundle.animator.setShowcasePose(activeShowcasePose);
          bundle.rig.sockets.aura_root.add(elementalAuraGroup);
          elementalAuraGroup.scale.setScalar(1 / WORLD_RIG_SCALE);
          elementalAuraGroup.position.set(0, 0.08, 0);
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
    playClip: (clipName: string, durationSec?: number) => {
      classBundles[activeClass].animator.playOneShot(clipName, durationSec);
    },
    setCombatLoopState: (state: CombatLoopState) => {
      classBundles[activeClass].animator.setCombatLoopState(state);
    },
    playExecCounter: (durationSec?: number) => {
      const counterClip = CHARACTER_MOVESETS[activeClass].execCounterClip;
      classBundles[activeClass].animator.playOneShot(counterClip, durationSec ?? 0.38);
    },
    setAttackPhase: (phase: AttackAnimPhase, progress: number) => {
      classBundles[activeClass].animator.setAttackPhase(phase, progress);
    },
    playSkillClip: (slot: 'skill1' | 'skill2', overrideClip?: string, durationSec?: number) => {
      const clipName = overrideClip ?? CHARACTER_MOVESETS[activeClass].skills[slot].animClip;
      classBundles[activeClass].animator.playOneShot(
        clipName,
        durationSec ?? (slot === 'skill2' ? 0.54 : 0.38)
      );
    },
    playHitReact: () => {
      classBundles[activeClass].animator.playOneShot('HitReact', 0.22);
    },
    playEmote: (emote: string) => {
      classBundles[activeClass].animator.playEmote(emote);
    },
    setShowcasePose: (pose: 'idle' | 'weapon' | 'runes' | null) => {
      activeShowcasePose = pose;
      classBundles[activeClass].animator.setShowcasePose(pose);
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

  group.add(slashMesh, battleAuraMesh);

  return {
    ...result,
    slashMesh,
    slashMat,
    slashCoreMat,
    battleAuraMesh,
    battleAuraMat,
  };
}

export interface ZombieRigSpec {
  legSpread: number;
  legTopY: number;
  torsoY: number;
  armY: number;
  armSpread: number;
  headY: number;
  headZ: number;
  baseHipsY: number;
  hoverOffset: number;
  restTorsoRotX: number;
  restArmRotX: number;
}

export interface ZombieMeshParts {
  bodyGeo: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  rigSpec: ZombieRigSpec;
  boneInverses: THREE.Matrix4[];
  triangleCount: number;
  textureKey: string;
  qualityTier: QualityTier;
  accent?: THREE.BufferGeometry;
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

type EnemyBoneNodes = {
  bones: THREE.Bone[];
  hips: THREE.Bone;
  hipL: THREE.Bone;
  leftLeg: THREE.Bone;
  hipR: THREE.Bone;
  rightLeg: THREE.Bone;
  torso: THREE.Bone;
  shoulderL: THREE.Bone;
  leftArm: THREE.Bone;
  shoulderR: THREE.Bone;
  rightArm: THREE.Bone;
  head: THREE.Bone;
};

function buildZombieSkeletonNodes(spec: ZombieRigSpec): EnemyBoneNodes {
  const hips = new THREE.Bone();
  hips.position.set(0, spec.baseHipsY, 0);

  const hipL = new THREE.Bone();
  hipL.position.set(-spec.legSpread, 0, 0);
  const leftLeg = new THREE.Bone();
  hipL.add(leftLeg);

  const hipR = new THREE.Bone();
  hipR.position.set(spec.legSpread, 0, 0);
  const rightLeg = new THREE.Bone();
  hipR.add(rightLeg);

  const torso = new THREE.Bone();
  torso.position.set(0, spec.torsoY - spec.baseHipsY, 0);

  const shoulderL = new THREE.Bone();
  shoulderL.position.set(-spec.armSpread, spec.armY - spec.torsoY, 0.1);
  const leftArm = new THREE.Bone();
  shoulderL.add(leftArm);

  const shoulderR = new THREE.Bone();
  shoulderR.position.set(spec.armSpread, spec.armY - spec.torsoY, 0.1);
  const rightArm = new THREE.Bone();
  shoulderR.add(rightArm);

  const head = new THREE.Bone();
  head.position.set(0, spec.headY - spec.torsoY, spec.headZ);

  hips.add(hipL, hipR, torso);
  torso.add(shoulderL, shoulderR, head);

  return {
    bones: [hips, hipL, leftLeg, hipR, rightLeg, torso, shoulderL, leftArm, shoulderR, rightArm, head],
    hips,
    hipL,
    leftLeg,
    hipR,
    rightLeg,
    torso,
    shoulderL,
    leftArm,
    shoulderR,
    rightArm,
    head,
  };
}

const ENEMY_CREASE_COS = [
  -0.45, // 0: flesh / skull / robe (smooth shaded so painted eyes & jaws stay crisp)
  0.05,  // 1: ragged leather / shoulder wraps
  0.42,  // 2: bone plates / armor horns / claws
];

class EnemySkinnedBuilder {
  private readonly nodes: EnemyBoneNodes;
  private readonly positions: number[] = [];
  private readonly uvs: number[] = [];
  private readonly bucketIds: number[] = [];
  private readonly skinIndices: number[] = [];
  private readonly skinWeights: number[] = [];

  constructor(spec: ZombieRigSpec) {
    this.nodes = buildZombieSkeletonNodes(spec);
    const neutralRoot = new THREE.Group();
    neutralRoot.add(this.nodes.hips);
    neutralRoot.updateMatrixWorld(true);
  }

  public addPart(
    boneIdx: number,
    geo: THREE.BufferGeometry,
    uvRegion: keyof typeof ENEMY_UV_ATLAS,
    opts?: {
      bucket?: 0 | 1 | 2;
      pos?: [number, number, number];
      rot?: [number, number, number];
      scale?: [number, number, number];
      uvVRange?: [number, number];
      frontHead?: boolean;
    }
  ): void {
    const bucket = opts?.bucket ?? 0;
    applyPartTransform(geo, opts?.pos, opts?.rot, opts?.scale);

    const nonIdx = geo.index ? geo.toNonIndexed() : geo;
    if (nonIdx !== geo) geo.dispose();

    const posAttr = nonIdx.getAttribute('position') as THREE.BufferAttribute | undefined;
    if (!posAttr || posAttr.count < 3) {
      nonIdx.dispose();
      return;
    }

    let minY = Infinity;
    let maxY = -Infinity;
    let maxX = 0.05;
    for (let i = 0; i < posAttr.count; i++) {
      const lx = posAttr.getX(i);
      const ly = posAttr.getY(i);
      if (ly < minY) minY = ly;
      if (ly > maxY) maxY = ly;
      const ax = Math.abs(lx);
      if (ax > maxX) maxX = ax;
    }
    const spanY = Math.max(0.02, maxY - minY);
    const rect: AtlasRect = ENEMY_UV_ATLAS[uvRegion];
    const [vLo, vHi] = opts?.uvVRange ?? [0.06, 0.94];
    const boneMat = this.nodes.bones[boneIdx].matrixWorld;
    const vTmp = new THREE.Vector3();

    const triVerts = Math.floor(posAttr.count / 3) * 3;
    for (let i = 0; i < triVerts; i++) {
      const lx = posAttr.getX(i);
      const ly = posAttr.getY(i);
      const lz = posAttr.getZ(i);

      let uNorm: number;
      if (opts?.frontHead) {
        if (lz >= 0) {
          uNorm = 0.5 + THREE.MathUtils.clamp(lx / maxX, -1, 1) * 0.28;
        } else {
          uNorm = lx >= 0 ? THREE.MathUtils.lerp(0.78, 0.96, -lz / maxX) : THREE.MathUtils.lerp(0.22, 0.04, -lz / maxX);
        }
      } else {
        uNorm = 0.5 + Math.atan2(lx, lz) / (Math.PI * 2);
      }
      const vNorm = THREE.MathUtils.lerp(vLo, vHi, (ly - minY) / spanY);
      const u = THREE.MathUtils.lerp(rect.u0, rect.u1, THREE.MathUtils.clamp(uNorm, 0.01, 0.99));
      const v = THREE.MathUtils.lerp(rect.v0, rect.v1, THREE.MathUtils.clamp(vNorm, 0.01, 0.99));

      vTmp.set(lx, ly, lz).applyMatrix4(boneMat);
      this.positions.push(vTmp.x, vTmp.y, vTmp.z);
      this.uvs.push(u, v);
      this.bucketIds.push(bucket);
      this.skinIndices.push(boneIdx, 0, 0, 0);
      this.skinWeights.push(1, 0, 0, 0);
    }

    nonIdx.dispose();
  }

  public finalize(registry: ResourceRegistry): {
    bodyGeo: THREE.BufferGeometry;
    boneInverses: THREE.Matrix4[];
    triangleCount: number;
  } {
    const skel = new THREE.Skeleton(this.nodes.bones);
    skel.calculateInverses();
    const boneInverses = skel.boneInverses.map((m) => m.clone());

    const vertCount = this.positions.length / 3;
    const triCount = Math.floor(vertCount / 3);
    const faceNormals = new Float32Array(triCount * 3);
    const posToTris = new Map<string, number[]>();

    for (let t = 0; t < triCount; t++) {
      const i0 = t * 9;
      const ax = this.positions[i0];
      const ay = this.positions[i0 + 1];
      const az = this.positions[i0 + 2];
      const abx = this.positions[i0 + 3] - ax;
      const aby = this.positions[i0 + 4] - ay;
      const abz = this.positions[i0 + 5] - az;
      const acx = this.positions[i0 + 6] - ax;
      const acy = this.positions[i0 + 7] - ay;
      const acz = this.positions[i0 + 8] - az;
      faceNormals[t * 3] = aby * acz - abz * acy;
      faceNormals[t * 3 + 1] = abz * acx - abx * acz;
      faceNormals[t * 3 + 2] = abx * acy - aby * acx;

      for (let k = 0; k < 3; k++) {
        const vOff = i0 + k * 3;
        const pKey = `${Math.round(this.positions[vOff] * 4000)}_${Math.round(this.positions[vOff + 1] * 4000)}_${Math.round(this.positions[vOff + 2] * 4000)}`;
        let list = posToTris.get(pKey);
        if (!list) {
          list = [];
          posToTris.set(pKey, list);
        }
        list.push(t);
      }
    }

    const weldedPos: number[] = [];
    const weldedNorm: number[] = [];
    const weldedUv: number[] = [];
    const weldedSkinIdx: number[] = [];
    const weldedSkinW: number[] = [];
    const indices: number[] = [];
    const weldMap = new Map<string, number>();

    for (let t = 0; t < triCount; t++) {
      const no = t * 3;
      const fnx = faceNormals[no];
      const fny = faceNormals[no + 1];
      const fnz = faceNormals[no + 2];
      const fLen = Math.hypot(fnx, fny, fnz) || 1;
      const ux = fnx / fLen;
      const uy = fny / fLen;
      const uz = fnz / fLen;

      for (let k = 0; k < 3; k++) {
        const vIdx = t * 3 + k;
        const vOff = vIdx * 3;
        const uvOff = vIdx * 2;
        const sOff = vIdx * 4;
        const bId = this.bucketIds[vIdx];
        const creaseCos = ENEMY_CREASE_COS[bId] ?? 0.05;
        const pKey = `${Math.round(this.positions[vOff] * 4000)}_${Math.round(this.positions[vOff + 1] * 4000)}_${Math.round(this.positions[vOff + 2] * 4000)}`;
        const neighbors = posToTris.get(pKey);
        let sx = 0;
        let sy = 0;
        let sz = 0;
        if (neighbors) {
          for (let n = 0; n < neighbors.length; n++) {
            const nt = neighbors[n];
            if (this.bucketIds[nt * 3] !== bId) continue;
            const nno = nt * 3;
            const nnx = faceNormals[nno];
            const nny = faceNormals[nno + 1];
            const nnz = faceNormals[nno + 2];
            const nLen = Math.hypot(nnx, nny, nnz) || 1;
            if ((ux * nnx + uy * nny + uz * nnz) / nLen >= creaseCos) {
              sx += nnx;
              sy += nny;
              sz += nnz;
            }
          }
        }
        const sLen = Math.hypot(sx, sy, sz);
        const nx = sLen > 1e-8 ? sx / sLen : ux;
        const ny = sLen > 1e-8 ? sy / sLen : uy;
        const nz = sLen > 1e-8 ? sz / sLen : uz;

        const u = this.uvs[uvOff];
        const v = this.uvs[uvOff + 1];
        const wKey = `${pKey}|${bId}|${Math.round(nx * 500)}_${Math.round(ny * 500)}_${Math.round(nz * 500)}|${Math.round(u * 2000)}_${Math.round(v * 2000)}|${this.skinIndices[sOff]}`;
        let outIdx = weldMap.get(wKey);
        if (outIdx === undefined) {
          outIdx = weldedPos.length / 3;
          weldMap.set(wKey, outIdx);
          weldedPos.push(this.positions[vOff], this.positions[vOff + 1], this.positions[vOff + 2]);
          weldedNorm.push(nx, ny, nz);
          weldedUv.push(u, v);
          weldedSkinIdx.push(this.skinIndices[sOff], 0, 0, 0);
          weldedSkinW.push(1, 0, 0, 0);
        }
        indices.push(outIdx);
      }
    }

    const bodyGeo = new THREE.BufferGeometry();
    bodyGeo.setAttribute('position', new THREE.Float32BufferAttribute(weldedPos, 3));
    bodyGeo.setAttribute('normal', new THREE.Float32BufferAttribute(weldedNorm, 3));
    bodyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(weldedUv, 2));
    bodyGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(weldedSkinIdx, 4));
    bodyGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weldedSkinW, 4));
    bodyGeo.setIndex(indices);
    bodyGeo.computeTangents();
    bodyGeo.computeBoundingSphere();

    return {
      bodyGeo: registry.trackGeo(bodyGeo),
      boneInverses,
      triangleCount: triCount,
    };
  }
}

export function createZombieTemplates(
  registry: ResourceRegistry,
  palette?: MaterialPalette,
  qualityTier: QualityTier = 'high'
): ZombieTemplateSet {
  const texCache = getCharacterTextureCache(registry);
  const huskRing = registry.trackGeo(new THREE.PlaneGeometry(6.4, 6.4).rotateX(-Math.PI / 2));
  const bloatRing = registry.trackGeo(new THREE.PlaneGeometry(8.2, 8.2).rotateX(-Math.PI / 2));
  const wailRing = registry.trackGeo(new THREE.PlaneGeometry(11.0, 11.0).rotateX(-Math.PI / 2));
  const bossRing = registry.trackGeo(new THREE.RingGeometry(4.8, 5.8, 20).rotateX(-Math.PI / 2));

  const createEnemyMat = (kind: ZombieKind): { material: THREE.MeshStandardMaterial; textureKey: string } => {
    const tex = texCache.acquireEnemyAtlas(kind, qualityTier);
    const mat = palette
      ? createAtlasCharacterMaterial(palette.characterUniforms, registry, tex, {
          keyId: `enemy-${kind}`,
          isUndead: true,
        })
      : registry.trackMat(
          new THREE.MeshStandardMaterial({
            map: tex.albedoMap,
            normalMap: tex.normalMap,
            roughnessMap: tex.ormMap,
            metalnessMap: tex.ormMap,
            roughness: 1.0,
            metalness: 0.9,
            flatShading: false,
          })
        );
    return { material: mat, textureKey: tex.key };
  };

  // Bone indices: 2=leftLeg, 4=rightLeg, 5=torso, 7=leftArm, 9=rightArm, 10=head
  // 1. SHAMBLER (~1,000 tris single SkinnedMesh)
  const shamblerSpec: ZombieRigSpec = {
    legSpread: 0.21,
    legTopY: 0.72,
    torsoY: 1.24,
    armY: 1.54,
    armSpread: 0.48,
    headY: 2.02,
    headZ: 0.08,
    hoverOffset: 0,
    baseHipsY: 0.72,
    restTorsoRotX: 0.16,
    restArmRotX: -1.35,
  };
  const shB = new EnemySkinnedBuilder(shamblerSpec);
  shB.addPart(5, gLimbLathe(0.39, 0.34, 0.28, 0.96, 12), 'torso', { bucket: 0, scale: [1.05, 1, 0.78] });
  shB.addPart(5, gBox(0.34, 0.44, 0.14), 'torso', { bucket: 1, pos: [0, 0.06, 0.22], uvVRange: [0.35, 0.78] });
  shB.addPart(5, gBox(0.22, 0.86, 0.42), 'torso', { bucket: 1, pos: [-0.25, -0.02, -0.04], rot: [0, 0, 0.08] });
  shB.addPart(5, gBox(0.22, 0.86, 0.42), 'torso', { bucket: 1, pos: [0.25, -0.02, -0.04], rot: [0, 0, -0.08] });
  shB.addPart(5, gTorus(0.28, 0.072, 5, 10), 'accent', { bucket: 1, pos: [0, 0.44, 0.04], rot: [Math.PI / 2, 0, 0] });
  shB.addPart(10, gSphere(0.29, 12, 8), 'head', { bucket: 0, scale: [0.94, 1.12, 1.05], frontHead: true });
  shB.addPart(10, gBox(0.32, 0.07, 0.14), 'head', { bucket: 1, pos: [0, 0.14, 0.2], uvVRange: [0.58, 0.72] });
  for (const [armBone, s] of [[7, -1], [9, 1]] as const) {
    shB.addPart(armBone, gLimbLathe(0.13, 0.11, 0.08, 0.78, 8), 'limbs', { bucket: 0, pos: [0, -0.4, 0], uvVRange: [0.46, 0.96] });
    shB.addPart(armBone, gCone(0.042, 0.19, 4, 1), 'limbs', { bucket: 2, pos: [-0.04 * s, -0.84, 0.02], rot: [Math.PI, 0, 0.15 * s], uvVRange: [0.02, 0.11] });
    shB.addPart(armBone, gCone(0.042, 0.19, 4, 1), 'limbs', { bucket: 2, pos: [0.04 * s, -0.84, 0.02], rot: [Math.PI, 0, -0.15 * s], uvVRange: [0.02, 0.11] });
  }
  for (const legBone of [2, 4] as const) {
    shB.addPart(legBone, gLimbLathe(0.15, 0.13, 0.105, 0.72, 8), 'limbs', { bucket: 1, pos: [0, -0.36, 0], uvVRange: [0.14, 0.44] });
    shB.addPart(legBone, gSphere(0.13, 6, 4), 'limbs', { bucket: 1, pos: [0, -0.64, 0.06], scale: [0.95, 0.72, 1.45], uvVRange: [0.04, 0.22] });
  }
  const shBuilt = shB.finalize(registry);
  const shMat = createEnemyMat('shambler');
  const shambler: ZombieMeshParts = {
    bodyGeo: shBuilt.bodyGeo,
    material: shMat.material,
    rigSpec: shamblerSpec,
    boneInverses: shBuilt.boneInverses,
    triangleCount: shBuilt.triangleCount,
    textureKey: shMat.textureKey,
    qualityTier,
  };

  // 2. STALKER (~970 tris single SkinnedMesh)
  const stalkerSpec: ZombieRigSpec = {
    legSpread: 0.21,
    legTopY: 0.80,
    torsoY: 1.24,
    armY: 1.54,
    armSpread: 0.48,
    headY: 2.02,
    headZ: 0.22,
    hoverOffset: 0,
    baseHipsY: 0.80,
    restTorsoRotX: 0.28,
    restArmRotX: -1.1,
  };
  const stB = new EnemySkinnedBuilder(stalkerSpec);
  stB.addPart(5, gLimbLathe(0.35, 0.31, 0.24, 0.94, 12), 'torso', { bucket: 0, scale: [1, 1, 0.72] });
  stB.addPart(5, gBox(0.46, 0.32, 0.34), 'torso', { bucket: 1, pos: [0, -0.42, 0], uvVRange: [0.06, 0.34] });
  stB.addPart(5, gCone(0.08, 0.26, 5, 1), 'accent', { bucket: 2, pos: [0, 0.28, -0.25], rot: [-0.6, 0, 0] });
  stB.addPart(5, gCone(0.07, 0.24, 5, 1), 'accent', { bucket: 2, pos: [0, 0.05, -0.25], rot: [-0.6, 0, 0] });
  stB.addPart(10, gSphere(0.27, 12, 8), 'head', { bucket: 0, scale: [0.94, 1.06, 1.12], frontHead: true });
  stB.addPart(10, gCone(0.14, 0.44, 5, 1), 'accent', { bucket: 2, pos: [0, 0.22, -0.12], rot: [-0.75, 0, 0] });
  stB.addPart(10, gCone(0.11, 0.36, 5, 1), 'accent', { bucket: 2, pos: [-0.12, 0.18, -0.16], rot: [-0.85, 0, 0.25] });
  stB.addPart(10, gCone(0.11, 0.36, 5, 1), 'accent', { bucket: 2, pos: [0.12, 0.18, -0.16], rot: [-0.85, 0, -0.25] });
  for (const armBone of [7, 9] as const) {
    stB.addPart(armBone, gLimbLathe(0.105, 0.09, 0.075, 0.84, 8), 'limbs', { bucket: 0, pos: [0, -0.38, 0], uvVRange: [0.46, 0.96] });
    stB.addPart(armBone, gCone(0.045, 0.34, 4, 1), 'limbs', { bucket: 2, pos: [-0.06, -0.92, 0.04], rot: [Math.PI + 0.15, 0, 0.18], uvVRange: [0.02, 0.11] });
    stB.addPart(armBone, gCone(0.045, 0.38, 4, 1), 'limbs', { bucket: 2, pos: [0, -0.95, 0.05], rot: [Math.PI + 0.15, 0, 0], uvVRange: [0.02, 0.11] });
    stB.addPart(armBone, gCone(0.045, 0.34, 4, 1), 'limbs', { bucket: 2, pos: [0.06, -0.92, 0.04], rot: [Math.PI + 0.15, 0, -0.18], uvVRange: [0.02, 0.11] });
  }
  for (const legBone of [2, 4] as const) {
    stB.addPart(legBone, gLimbLathe(0.13, 0.11, 0.088, 0.8, 8), 'limbs', { bucket: 1, pos: [0, -0.4, 0], uvVRange: [0.16, 0.45] });
    stB.addPart(legBone, gSphere(0.11, 6, 4), 'limbs', { bucket: 1, pos: [0, -0.72, 0.06], scale: [0.92, 0.72, 1.5], uvVRange: [0.04, 0.2] });
    stB.addPart(legBone, gCone(0.04, 0.18, 4, 1), 'limbs', { bucket: 2, pos: [0, -0.74, 0.24], rot: [Math.PI / 2, 0, 0], uvVRange: [0.02, 0.1] });
  }
  const stBuilt = stB.finalize(registry);
  const stMat = createEnemyMat('stalker');
  const stalker: ZombieMeshParts = {
    bodyGeo: stBuilt.bodyGeo,
    material: stMat.material,
    rigSpec: stalkerSpec,
    boneInverses: stBuilt.boneInverses,
    triangleCount: stBuilt.triangleCount,
    textureKey: stMat.textureKey,
    qualityTier,
  };

  // 3. PUSTULE BLOAT (~1,120 body tris + pulsing acid pustule accent)
  const bloatSpec: ZombieRigSpec = {
    legSpread: 0.34,
    legTopY: 0.72,
    torsoY: 1.38,
    armY: 1.66,
    armSpread: 0.74,
    headY: 2.26,
    headZ: 0.16,
    hoverOffset: 0,
    baseHipsY: 0.72,
    restTorsoRotX: 0,
    restArmRotX: -1.35,
  };
  const blB = new EnemySkinnedBuilder(bloatSpec);
  blB.addPart(5, gSphere(0.76, 14, 9), 'torso', { bucket: 0, pos: [0, 0.02, 0.06], scale: [1.08, 1.04, 1.12] });
  blB.addPart(5, gSphere(0.56, 10, 7), 'torso', { bucket: 0, pos: [0, -0.22, 0.34], scale: [1.05, 0.92, 0.95] });
  blB.addPart(5, gCyl(0.6, 0.68, 0.36, 10, 1), 'torso', { bucket: 1, pos: [0, -0.58, 0], uvVRange: [0.04, 0.28] });
  blB.addPart(10, gSphere(0.36, 12, 8), 'head', { bucket: 0, frontHead: true });
  for (const armBone of [7, 9] as const) {
    blB.addPart(armBone, gLimbLathe(0.2, 0.17, 0.14, 0.96, 8), 'limbs', { bucket: 0, pos: [0, -0.44, 0], uvVRange: [0.46, 0.96] });
    blB.addPart(armBone, gSphere(0.18, 8, 5), 'accent', { bucket: 0, pos: [0, -0.88, 0] });
  }
  for (const legBone of [2, 4] as const) {
    blB.addPart(legBone, gLimbLathe(0.22, 0.19, 0.17, 0.72, 8), 'limbs', { bucket: 1, pos: [0, -0.36, 0], uvVRange: [0.16, 0.45] });
    blB.addPart(legBone, gSphere(0.17, 6, 4), 'limbs', { bucket: 1, pos: [0, -0.64, 0.06], scale: [1.0, 0.75, 1.4], uvVRange: [0.04, 0.22] });
  }
  const blBuilt = blB.finalize(registry);
  const blMat = createEnemyMat('bloat');
  const bloat: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    bodyGeo: blBuilt.bodyGeo,
    material: blMat.material,
    rigSpec: bloatSpec,
    boneInverses: blBuilt.boneInverses,
    triangleCount: blBuilt.triangleCount,
    textureKey: blMat.textureKey,
    qualityTier,
    accent: mergeColorizedParts(
      [
        { geo: new THREE.SphereGeometry(0.16, 6, 4), hex: 0x84cc16, pos: [-0.28, -0.1, 0.64] },
        { geo: new THREE.SphereGeometry(0.2, 6, 4), hex: 0xa3e635, pos: [0.2, -0.22, 0.68] },
        { geo: new THREE.SphereGeometry(0.14, 6, 4), hex: 0x84cc16, pos: [0.02, 0.18, 0.62] },
        { geo: new THREE.SphereGeometry(0.19, 6, 4), hex: 0x84cc16, pos: [-0.62, 0.36, 0.12] },
        { geo: new THREE.SphereGeometry(0.17, 6, 4), hex: 0xa3e635, pos: [0.62, 0.32, 0.08] },
        { geo: new THREE.SphereGeometry(0.21, 6, 4), hex: 0x84cc16, pos: [-0.22, 0.28, -0.6] },
      ],
      registry
    ),
    ring: bloatRing,
  };

  // 4. IRONCLAD HUSK & BOSS (~1,220 - 1,280 body tris + Boss crown halo)
  const buildHuskBody = (isBossVariant: boolean): { built: ReturnType<EnemySkinnedBuilder['finalize']>; spec: ZombieRigSpec } => {
    const spec: ZombieRigSpec = {
      legSpread: 0.4,
      legTopY: 0.88,
      torsoY: 1.56,
      armY: 1.92,
      armSpread: 0.92,
      headY: 2.55,
      headZ: 0.08,
      hoverOffset: 0,
      baseHipsY: 0.88,
      restTorsoRotX: 0,
      restArmRotX: -1.35,
    };
    const hb = new EnemySkinnedBuilder(spec);
    hb.addPart(5, gCyl(0.74, 0.52, 1.32, 10, 2), 'torso', { bucket: 0, pos: [0, 0, 0] });
    hb.addPart(5, gBox(1.18, 0.72, 0.86), 'accent', { bucket: 2, pos: [0, 0.22, 0.04] });
    hb.addPart(5, gBox(0.82, 0.44, 0.78), 'accent', { bucket: 2, pos: [0, -0.28, 0.02] });
    hb.addPart(5, gSphere(0.46, 8, 6), 'accent', { bucket: 2, pos: [-0.76, 0.48, 0], scale: [1.1, 0.95, 1.05] });
    hb.addPart(5, gSphere(0.46, 8, 6), 'accent', { bucket: 2, pos: [0.76, 0.48, 0], scale: [1.1, 0.95, 1.05] });
    hb.addPart(5, gCone(0.18, 0.56, 6, 1), 'accent', { bucket: 2, pos: [-0.84, 0.86, -0.04], rot: [0, 0, 0.38] });
    hb.addPart(5, gCone(0.18, 0.56, 6, 1), 'accent', { bucket: 2, pos: [0.84, 0.86, -0.04], rot: [0, 0, -0.38] });
    hb.addPart(5, gCone(0.16, 0.45, 5, 1), 'accent', { bucket: 2, pos: [-0.36, 0.22, -0.35], rot: [-0.5, 0, 0.2] });
    hb.addPart(5, gCone(0.16, 0.45, 5, 1), 'accent', { bucket: 2, pos: [0.36, 0.22, -0.35], rot: [-0.5, 0, -0.2] });
    hb.addPart(5, gCyl(0.56, 0.66, 0.42, 10, 1), 'torso', { bucket: 1, pos: [0, -0.68, 0], uvVRange: [0.04, 0.28] });
    if (isBossVariant) {
      hb.addPart(5, gBox(0.62, 0.52, 0.94), 'torso', { bucket: 1, pos: [0, 0.26, 0.08], uvVRange: [0.3, 0.72] });
      hb.addPart(5, gCone(0.2, 0.72, 6, 1), 'accent', { bucket: 2, pos: [-0.95, 0.95, 0], rot: [0, 0, 0.52] });
      hb.addPart(5, gCone(0.2, 0.72, 6, 1), 'accent', { bucket: 2, pos: [0.95, 0.95, 0], rot: [0, 0, -0.52] });
    }
    hb.addPart(10, gSphere(0.44, 12, 8), 'head', { bucket: 0, frontHead: true });
    hb.addPart(10, gBox(0.38, 0.2, 0.3), 'head', { bucket: 2, pos: [0, -0.22, 0.14], uvVRange: [0.12, 0.34] });
    hb.addPart(10, gCone(0.12, 0.38, 6, 1), 'accent', { bucket: 2, pos: [-0.24, 0.38, 0], rot: [0, 0, 0.35] });
    hb.addPart(10, gCone(0.12, 0.38, 6, 1), 'accent', { bucket: 2, pos: [0.24, 0.38, 0], rot: [0, 0, -0.35] });
    if (isBossVariant) {
      hb.addPart(10, gCone(0.16, 0.65, 6, 1), 'accent', { bucket: 2, pos: [-0.34, 0.52, 0], rot: [0, 0, 0.48] });
      hb.addPart(10, gCone(0.16, 0.65, 6, 1), 'accent', { bucket: 2, pos: [0.34, 0.52, 0], rot: [0, 0, -0.48] });
    }
    for (const armBone of [7, 9] as const) {
      hb.addPart(armBone, gLimbLathe(0.22, 0.2, 0.18, 0.54, 8), 'limbs', { bucket: 0, pos: [0, -0.22, 0], uvVRange: [0.5, 0.96] });
      hb.addPart(armBone, gLimbLathe(0.24, 0.23, 0.21, 0.52, 8), 'limbs', { bucket: 1, pos: [0, -0.7, 0], uvVRange: [0.16, 0.46] });
      hb.addPart(armBone, gSphere(0.26, 8, 5), 'accent', { bucket: 2, pos: [0, -1.04, 0] });
    }
    for (const legBone of [2, 4] as const) {
      hb.addPart(legBone, gLimbLathe(0.24, 0.22, 0.2, 0.48, 8), 'limbs', { bucket: 1, pos: [0, -0.28, 0], uvVRange: [0.18, 0.45] });
      hb.addPart(legBone, gBox(0.36, 0.48, 0.38), 'accent', { bucket: 2, pos: [0, -0.62, 0.04] });
      hb.addPart(legBone, gSphere(0.19, 8, 5), 'limbs', { bucket: 1, pos: [0, -0.8, 0.06], scale: [1.0, 0.72, 1.4], uvVRange: [0.04, 0.22] });
    }
    return { built: hb.finalize(registry), spec };
  };

  const huskBuilt = buildHuskBody(false);
  const huskMat = createEnemyMat('husk');
  const husk: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    bodyGeo: huskBuilt.built.bodyGeo,
    material: huskMat.material,
    rigSpec: huskBuilt.spec,
    boneInverses: huskBuilt.built.boneInverses,
    triangleCount: huskBuilt.built.triangleCount,
    textureKey: huskMat.textureKey,
    qualityTier,
    ring: huskRing,
  };

  const bossBuilt = buildHuskBody(true);
  const bossMat = createEnemyMat('boss');
  const boss: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    bodyGeo: bossBuilt.built.bodyGeo,
    material: bossMat.material,
    rigSpec: bossBuilt.spec,
    boneInverses: bossBuilt.built.boneInverses,
    triangleCount: bossBuilt.built.triangleCount,
    textureKey: bossMat.textureKey,
    qualityTier,
    accent: registry.trackGeo(new THREE.TorusGeometry(0.54, 0.09, 6, 14)),
    ring: bossRing,
  };

  // 5. WRAITH SHRIEKER (~880 body tris + spinning wail halo accent)
  const shriekerSpec: ZombieRigSpec = {
    legSpread: 0.24,
    legTopY: 0.88,
    torsoY: 1.48,
    armY: 1.82,
    armSpread: 0.5,
    headY: 2.38,
    headZ: 0.08,
    hoverOffset: 0.55,
    baseHipsY: 1.43,
    restTorsoRotX: 0,
    restArmRotX: -0.95,
  };
  const srB = new EnemySkinnedBuilder(shriekerSpec);
  srB.addPart(5, gCyl(0.32, 0.58, 1.15, 14, 4), 'torso', { bucket: 0, pos: [0, -0.05, 0] });
  srB.addPart(5, gBox(0.84, 0.42, 0.44, 2, 2, 1), 'torso', { bucket: 1, pos: [0, 0.36, -0.04], uvVRange: [0.45, 0.88] });
  srB.addPart(5, gCone(0.28, 0.75, 10, 3), 'torso', { bucket: 0, pos: [0, -0.42, -0.26], rot: [Math.PI - 0.3, 0, 0] });
  srB.addPart(10, gCone(0.42, 0.78, 14, 3), 'torso', { bucket: 1, pos: [0, 0.16, -0.06], rot: [-0.28, 0, 0], uvVRange: [0.4, 0.9] });
  srB.addPart(10, gSphere(0.25, 12, 8), 'head', { bucket: 0, pos: [0, 0.02, 0.12], frontHead: true });
  for (const [armBone, s] of [[7, -1], [9, 1]] as const) {
    srB.addPart(armBone, gCyl(0.14, 0.24, 0.48, 8, 2), 'torso', { bucket: 0, pos: [0, -0.2, 0], uvVRange: [0.3, 0.8] });
    srB.addPart(armBone, gCyl(0.06, 0.05, 0.44, 8, 1), 'limbs', { bucket: 0, pos: [0, -0.58, 0], uvVRange: [0.48, 0.94] });
    srB.addPart(armBone, gCone(0.04, 0.24, 5, 1), 'limbs', { bucket: 2, pos: [-0.04 * s, -0.84, 0.02], rot: [Math.PI, 0, 0.14 * s], uvVRange: [0.02, 0.11] });
    srB.addPart(armBone, gCone(0.04, 0.24, 5, 1), 'limbs', { bucket: 2, pos: [0.04 * s, -0.84, 0.02], rot: [Math.PI, 0, -0.14 * s], uvVRange: [0.02, 0.11] });
  }
  for (const legBone of [2, 4] as const) {
    srB.addPart(legBone, gCone(0.22, 0.85, 10, 3), 'torso', { bucket: 0, pos: [0, -0.44, 0], rot: [Math.PI, 0, 0], uvVRange: [0.08, 0.6] });
    srB.addPart(legBone, gCone(0.14, 0.55, 6, 2), 'torso', { bucket: 0, pos: [0.08, -0.64, -0.1], rot: [Math.PI - 0.15, 0, 0], uvVRange: [0.04, 0.4] });
    srB.addPart(legBone, gSphere(0.09, 6, 4), 'accent', { bucket: 2, pos: [0, -0.78, 0] });
  }
  const srBuilt = srB.finalize(registry);
  const srMat = createEnemyMat('shrieker');
  const shrieker: ZombieMeshParts & { ring: THREE.BufferGeometry } = {
    bodyGeo: srBuilt.bodyGeo,
    material: srMat.material,
    rigSpec: shriekerSpec,
    boneInverses: srBuilt.boneInverses,
    triangleCount: srBuilt.triangleCount,
    textureKey: srMat.textureKey,
    qualityTier,
    accent: registry.trackGeo(new THREE.TorusGeometry(0.46, 0.065, 6, 14)),
    ring: wailRing,
  };

  return { shambler, stalker, bloat, husk, shrieker, boss };
}

export function updateZombieTemplatesQuality(
  templates: ZombieTemplateSet,
  registry: ResourceRegistry,
  tier: QualityTier
): void {
  const texCache = getCharacterTextureCache(registry);
  for (const kind of Object.keys(templates) as ZombieKind[]) {
    const tpl = templates[kind];
    if (tpl.qualityTier === tier) continue;
    const nextTex = texCache.acquireEnemyAtlas(kind, tier);
    if (tpl.textureKey === nextTex.key) {
      texCache.release(nextTex.key);
      tpl.qualityTier = tier;
      continue;
    }
    const prevKey = tpl.textureKey;
    tpl.material.map = nextTex.albedoMap;
    tpl.material.normalMap = nextTex.normalMap;
    tpl.material.roughnessMap = nextTex.ormMap;
    tpl.material.metalnessMap = nextTex.ormMap;
    if (tpl.material.userData.surfaceMaskUniform) {
      tpl.material.userData.surfaceMaskUniform.value = nextTex.ormMap;
    }
    tpl.material.needsUpdate = true;
    tpl.textureKey = nextTex.key;
    tpl.qualityTier = tier;
    texCache.release(prevKey);
  }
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
  bodyMesh: THREE.SkinnedMesh;
  triangleCount: number;
  hips: THREE.Object3D;
  baseHipsY: number;
  hipL: THREE.Object3D;
  hipR: THREE.Object3D;
  shoulderL: THREE.Object3D;
  shoulderR: THREE.Object3D;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  torso: THREE.Object3D;
  head: THREE.Object3D;
  accent: THREE.Object3D;
  eliteCrown?: THREE.Group;
  eliteCrownGem?: THREE.Mesh;
  eliteLightHex?: number;
  eliteLightIntensity?: number;
  eliteLightDistance?: number;
  eliteLightOffsetY?: number;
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
  stalkerLaneGeo: THREE.BufferGeometry;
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
  projHaloGeo: THREE.BufferGeometry;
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
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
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
    stalkerLaneGeo: registry.trackGeo(new THREE.PlaneGeometry(1.7, 5.2).rotateX(-Math.PI / 2).translate(0, 0, 2.6)),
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
    projArrowGeo: (() => {
      const tip = gCone(0.18, 0.42, 6, 1);
      tip.rotateX(Math.PI / 2);
      tip.translate(0, 0, 0.42);
      const shaft = gCone(0.08, 0.96, 6, 1);
      shaft.rotateX(-Math.PI / 2);
      shaft.translate(0, 0, -0.08);
      const finH = gBox(0.34, 0.03, 0.28);
      finH.translate(0, 0, -0.44);
      const finV = gBox(0.03, 0.34, 0.28);
      finV.translate(0, 0, -0.44);
      const parts = [tip, shaft, finH, finV].map((p) => {
        if (!p.attributes.normal) p.computeVertexNormals();
        const ni = p.index ? p.toNonIndexed() : p;
        if (ni !== p) p.dispose();
        if (ni.attributes.uv) ni.deleteAttribute('uv');
        return ni;
      });
      const merged = mergeGeometries(parts, false) ?? new THREE.ConeGeometry(0.15, 0.96, 10).rotateX(Math.PI / 2);
      for (const p of parts) p.dispose();
      return registry.trackGeo(merged);
    })(),
    projOrbGeo: registry.trackGeo(new THREE.SphereGeometry(0.36, 14, 10)),
    projHaloGeo: registry.trackGeo(new THREE.TorusGeometry(0.56, 0.04, 6, 18)),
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

function shouldZombieCastShadow(
  isBoss: boolean,
  qualityTier: QualityTier,
  castShadows?: boolean
): boolean {
  if (isBoss) return castShadows ?? true;
  if (castShadows !== undefined) return castShadows;
  if (qualityTier === 'low') return false;
  if (typeof navigator !== 'undefined') {
    const nav = navigator as Navigator & { deviceMemory?: number };
    if (nav.maxTouchPoints > 0) return false;
    if (typeof nav.deviceMemory === 'number' && nav.deviceMemory > 0 && nav.deviceMemory <= 4) {
      return false;
    }
  }
  return true;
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
  bossName?: string,
  castShadows?: boolean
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
  const spec = tpl.rigSpec;
  const hoverOffset = spec.hoverOffset;
  const headY = spec.headY;
  const baseHipsY = spec.baseHipsY;

  const shadow = new THREE.Mesh(palette.shadowGeo, palette.contactShadow);
  shadow.position.y = 0.03;
  if (isHusk) shadow.scale.setScalar(1.45);
  else if (isBloat) shadow.scale.setScalar(1.3);
  else if (isShrieker) shadow.scale.setScalar(0.95);
  group.add(shadow);

  // Build lightweight 11-bone hierarchy in neutral bind pose, bind single SkinnedMesh, then apply initial pose
  const nodes = buildZombieSkeletonNodes(spec);
  const skeleton = new THREE.Skeleton(nodes.bones, tpl.boneInverses);
  const bodyMesh = new THREE.SkinnedMesh(tpl.bodyGeo, tpl.material);
  bodyMesh.castShadow = shouldZombieCastShadow(isBoss, tpl.qualityTier, castShadows);
  bodyMesh.receiveShadow = true;
  bodyMesh.frustumCulled = false;

  group.add(nodes.hips, bodyMesh);
  bodyMesh.bind(skeleton, new THREE.Matrix4());

  nodes.torso.rotation.x = spec.restTorsoRotX;
  nodes.leftArm.rotation.x = spec.restArmRotX;
  nodes.rightArm.rotation.x = spec.restArmRotX;

  let accent: THREE.Object3D;
  if (tpl.accent && (isBloat || isShrieker || isBoss)) {
    const accentMat = isBloat
      ? cache.acidEmissiveMat
      : isShrieker
      ? cache.wailEmissiveMat
      : cache.goldCrownMat;
    const accentMesh = new THREE.Mesh(tpl.accent, accentMat);
    if (isShrieker) {
      accentMesh.position.set(0, spec.armY - 0.12 - spec.torsoY, 0.85);
    } else if (isBoss) {
      accentMesh.rotation.x = Math.PI / 2;
      accentMesh.position.set(0, headY + 0.45 - spec.torsoY, 0);
    }
    accentMesh.castShadow = false;
    nodes.torso.add(accentMesh);
    accent = accentMesh;
  } else {
    accent = new THREE.Object3D();
    nodes.torso.add(accent);
  }

  let telegraphRing: THREE.Mesh | null = null;
  if (isHusk || isBloat || isShrieker || isStalker) {
    const ringGeo = isBoss
      ? cache.telegraphDecalGeo
      : isStalker
      ? cache.stalkerLaneGeo
      : isBloat
      ? templates.bloat.ring
      : isShrieker
      ? templates.shrieker.ring
      : templates.husk.ring;
    const ringMat = isBoss
      ? cache.bossSlamDecalMat
      : registry.trackMat(
          createTelegraphDecalShaderMaterial(
            isStalker ? 0xf97316 : isBloat ? 0x84cc16 : isShrieker ? 0xa855f7 : 0xef4444,
            isStalker
          )
        );
    telegraphRing = new THREE.Mesh(ringGeo, ringMat);
    telegraphRing.position.y = isBoss ? 0.09 : 0.08;
    telegraphRing.renderOrder = 2;
    setHierarchyLayer(telegraphRing, RENDER_LAYERS.ATTACK_FX);
    telegraphRing.visible = false;
    group.add(telegraphRing);
  }

  const staggerHalo = new THREE.Mesh(cache.staggerHaloGeo, cache.staggerHaloMat);
  staggerHalo.position.set(0, headY + 0.56, 0);
  staggerHalo.visible = false;
  group.add(staggerHalo);

  let eliteCrown: THREE.Group | undefined;
  let eliteCrownGem: THREE.Mesh | undefined;
  let eliteLightHex: number | undefined;
  let eliteLightIntensity: number | undefined;
  let eliteLightDistance: number | undefined;
  let eliteLightOffsetY: number | undefined;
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

    eliteLightHex = elementHex;
    eliteLightIntensity = isBoss ? 32 : 18;
    eliteLightDistance = isBoss ? 15 : 9;
    eliteLightOffsetY = (headY + 0.25) * baseScale;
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

  setHierarchyLayer(bodyMesh, RENDER_LAYERS.CHARACTERS);
  setHierarchyLayer(nodes.hips, RENDER_LAYERS.CHARACTERS);
  setHierarchyLayer(staggerHalo, RENDER_LAYERS.ATTACK_FX);

  group.scale.setScalar(baseScale);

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
    bodyMesh,
    triangleCount: tpl.triangleCount + countObjectTriangles(accent),
    hips: nodes.hips,
    baseHipsY,
    hipL: nodes.hipL,
    hipR: nodes.hipR,
    shoulderL: nodes.shoulderL,
    shoulderR: nodes.shoulderR,
    leftLeg: nodes.leftLeg,
    rightLeg: nodes.rightLeg,
    leftArm: nodes.leftArm,
    rightArm: nodes.rightArm,
    torso: nodes.torso,
    head: nodes.head,
    accent,
    eliteCrown,
    eliteCrownGem,
    eliteLightHex,
    eliteLightIntensity,
    eliteLightDistance,
    eliteLightOffsetY,
    telegraphRing,
    staggerHalo,
    overheadBars,
    overheadHpFill,
    overheadHpFillMat,
    overheadPoiseFill,
    overheadPoiseFillMat,
    overheadBarWidth,
    flashMeshes: [{ mesh: bodyMesh, defaultMat: tpl.material }],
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
  z.hips.position.set(0, z.baseHipsY, 0);
  z.hips.rotation.set(0, 0, 0);
  z.torso.scale.setScalar(1);
  z.torso.rotation.set(isStalker ? 0.28 : kind === 'shambler' ? 0.16 : 0, 0, 0);
  z.accent.scale.setScalar(1);
  z.head.rotation.set(0, 0, 0);
  z.shoulderL.rotation.set(0, 0, 0);
  z.shoulderR.rotation.set(0, 0, 0);
  z.leftLeg.rotation.set(0, 0, 0);
  z.rightLeg.rotation.set(0, 0, 0);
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
    z.eliteLightHex = elementHex;
    z.eliteLightIntensity = isBoss ? 32 : 18;
    z.eliteLightDistance = isBoss ? 15 : 9;
    z.eliteLightOffsetY = (headY + 0.25) * baseScale;
  } else {
    if (z.eliteCrown) z.eliteCrown.visible = false;
    z.eliteLightIntensity = 0;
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
  z.head.rotation.y = 0;
  z.hips.position.y = z.baseHipsY;
  z.hips.rotation.set(0, 0, 0);
  z.shoulderL.rotation.set(0, 0, 0);
  z.shoulderR.rotation.set(0, 0, 0);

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
    if (z.eliteLightHex !== undefined) {
      z.eliteLightHex = phaseCfg.auraHex;
      z.eliteLightIntensity = 40 + Math.sin(elapsed * 20) * 14;
    }
    return;
  }

  if (isBoss) {
    z.accent.scale.setScalar(1);
    z.accent.rotation.z = elapsed * (bossPhase >= 2 ? 2.4 * bossCadence : 1.2);
    if (z.eliteCrown) z.eliteCrown.scale.setScalar(1.35);
    if (z.eliteLightHex !== undefined && bossPhase >= 2) {
      z.eliteLightHex = BOSS_PHASE_CONFIGS[bossPhase].auraHex;
      z.eliteLightIntensity = 34 + bossPhase * 4;
    }
  }

  // Spectral hover & shroud ribbon wave for Wraith Shrieker
  if (isShrieker) {
    const hoverWave = Math.sin(elapsed * 2.4 + z.id) * 0.14;
    z.hips.position.y = z.baseHipsY + hoverWave;
    z.accent.rotation.z = elapsed * 1.8;
    z.leftLeg.rotation.x = 0.28 + Math.sin(elapsed * 2.8 + z.id) * 0.2;
    z.rightLeg.rotation.x = 0.28 + Math.cos(elapsed * 2.8 + z.id) * 0.2;
    if (z.state === 'windup') {
      z.leftArm.rotation.x = -2.45;
      z.rightArm.rotation.x = -2.45;
      z.shoulderL.rotation.z = 0.24;
      z.shoulderR.rotation.z = -0.24;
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
    z.hips.position.y = z.baseHipsY - 0.085;
    z.torso.rotation.y = -0.22;
    z.shoulderL.rotation.z = 0.24;
    z.shoulderR.rotation.z = -0.24;
    z.head.rotation.x = 0.16;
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
    z.hips.position.y = z.baseHipsY + 0.055;
    z.shoulderR.rotation.x = -0.32;
    if (isStalker) {
      // Mid-air stretched talon leap
      z.torso.rotation.x = 0.65;
      z.torso.rotation.y = 0.32;
      z.leftArm.rotation.x = -2.15;
      z.rightArm.rotation.x = -2.15;
      z.leftLeg.rotation.x = 0.7;
      z.rightLeg.rotation.x = 0.55;
    } else if (isHusk) {
      // Heavy shoulder-check ram
      if (isBoss) z.torso.scale.setScalar(1);
      z.torso.rotation.x = 0.35;
      z.torso.rotation.y = 0.32;
      z.leftArm.rotation.x = -1.6;
      z.rightArm.rotation.x = -0.4;
    } else {
      z.torso.rotation.y = 0.32;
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

    const strideBob = Math.abs(Math.sin(z.walkPhase)) * (isStalker ? 0.09 : isHusk ? 0.065 : 0.055);
    z.hips.position.y = z.baseHipsY + strideBob - 0.03;
    z.hips.rotation.y = Math.sin(z.walkPhase) * 0.11;
    z.hips.rotation.z = Math.cos(z.walkPhase) * 0.05;
    z.head.rotation.y = -z.hips.rotation.y * 0.6;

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

    const breath = Math.sin(elapsed * 2.4 + z.id);
    z.hips.position.y = z.baseHipsY + breath * 0.026;
    z.torso.scale.set(1 + breath * 0.018, 1 + breath * 0.034, 1 + breath * 0.018);
    z.shoulderL.rotation.z = breath * 0.05;
    z.shoulderR.rotation.z = -breath * 0.05;
    z.head.rotation.y = Math.sin(elapsed * 1.3 + z.id) * 0.14;
  }

  if (z.state === 'recovery') {
    z.hips.position.y -= 0.05;
    z.torso.rotation.x += 0.14;
    z.shoulderL.rotation.x += 0.14;
    z.shoulderR.rotation.x += 0.14;
  }

  // Smoothly recover squash/stretch and apply visceral hit recoil snap
  const restScale = z.baseScale;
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
    z.hips.rotation.x -= 0.16 * recoil;
    z.torso.rotation.x -= 0.46 * recoil;
    z.torso.rotation.z += 0.24 * recoil * dir;
    z.shoulderL.rotation.x -= 0.28 * recoil;
    z.shoulderR.rotation.x -= 0.28 * recoil;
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

  const crystalGeo = value >= 24 ? cache.orbGeoLg : cache.orbGeoSm;
  const crystalMat =
    value >= 24 ? cache.orbCrystalMats.high : value >= 16 ? cache.orbCrystalMats.mid : cache.orbCrystalMats.low;
  const mesh = new THREE.Mesh(crystalGeo, crystalMat);

  const glowMesh = new THREE.Mesh(
    cache.orbRingGeo,
    value >= 24 ? cache.orbRingMats.high : cache.orbRingMats.std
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
  orb.mesh.geometry = value >= 24 ? cache.orbGeoLg : cache.orbGeoSm;
  orb.mesh.material =
    value >= 24 ? cache.orbCrystalMats.high : value >= 16 ? cache.orbCrystalMats.mid : cache.orbCrystalMats.low;
  orb.glowMesh.material = value >= 24 ? cache.orbRingMats.high : cache.orbRingMats.std;
}

export interface ProjectileEntity {
  id: number;
  group: THREE.Group;
  mesh: THREE.Mesh;
  coreMesh: THREE.Mesh;
  haloMesh: THREE.Mesh;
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
  speed: number;
  autoTarget: boolean;
  targetZombieId: number;
  homingRate: number;
  fromEnemy?: boolean;
  spawnBilePool?: boolean;
  element?: ElementType | null;
  originSlot?: TalentSlot;
  age?: number;
  launchVy?: number;
  baseSpeed?: number;
  maxSpeed?: number;
  missileCurve?: number;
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
  const haloMesh = new THREE.Mesh(cache.projHaloGeo, mat);
  haloMesh.renderOrder = 7;
  haloMesh.visible = kind === 'orb';
  group.add(mesh, coreMesh, haloMesh);
  setHierarchyLayer(group, RENDER_LAYERS.ATTACK_FX);

  return {
    id: nextProjId++,
    group,
    mesh,
    coreMesh,
    haloMesh,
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
    speed,
    autoTarget: false,
    targetZombieId: -1,
    homingRate: 14,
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
  proj.speed = speed;
  proj.autoTarget = false;
  proj.targetZombieId = -1;
  proj.homingRate = 14;
  proj.fromEnemy = fromEnemy;
  proj.spawnBilePool = spawnBilePool;
  proj.element = undefined;
  proj.originSlot = undefined;
  proj.age = 0;
  proj.launchVy = 0;
  proj.baseSpeed = undefined;
  proj.maxSpeed = undefined;
  proj.missileCurve = 0;

  proj.group.position.set(x, y, z);
  proj.group.rotation.set(0, Math.atan2(dirX, dirZ), 0);
  proj.group.scale.setScalar(1);
  proj.mesh.rotation.set(0, 0, 0);
  proj.mesh.geometry = geo;
  proj.mesh.material = mat;
  proj.coreMesh.geometry = geo;
  proj.coreMesh.scale.set(coreScale[0], coreScale[1], coreScale[2]);
  proj.haloMesh.material = mat;
  proj.haloMesh.visible = kind === 'orb';
  proj.haloMesh.rotation.set(0, 0, 0);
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
  private effectiveCapacity = 240;
  private tierScale = 1;
  private failsafeScale = 1;
  private particleScale = 1;
  private activeCount = 0;
  private readonly colorScratch = new THREE.Color();

  private recomputeBudget(): void {
    this.particleScale = Math.max(0.15, Math.min(1, this.tierScale * this.failsafeScale));
    this.effectiveCapacity = Math.max(12, Math.floor(this.capacity * this.particleScale));
  }

  public setLodLevel(tier: QualityTier): void {
    this.tierScale = getLodConfigForTier(tier).particleScale;
    this.recomputeBudget();
  }

  public setFailsafeScale(scale: number): void {
    this.failsafeScale = Math.max(0.2, Math.min(1, scale));
    this.recomputeBudget();
  }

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
    const targetCount = Math.max(1, Math.round(count * this.particleScale));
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
    for (let i = 0; i < this.effectiveCapacity && spawned < targetCount; i++) {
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
    const targetCount = Math.max(1, Math.round(count * this.particleScale));
    let spawned = 0;
    const { pActive, pLife, pMaxLife, pX, pY, pZ, pVx, pVy, pVz, pScale, pRx, pRy } = wasmKernels;
    const baseAngle = Math.atan2(dirZ, dirX);
    this.colorScratch.setHex(colorHex);
    for (let i = 0; i < this.effectiveCapacity && spawned < targetCount; i++) {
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
    for (let i = 0; i < this.effectiveCapacity; i++) {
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

  public burstImplode(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    colorHex: number,
    count = 8,
    life = 0.28,
    scale = 0.52
  ): void {
    const targetCount = Math.max(1, Math.round(count * this.particleScale));
    const safeLife = Math.max(0.14, life);
    const invT = 1 / safeLife;
    let spawned = 0;
    const { pActive, pLife, pMaxLife, pX, pY, pZ, pVx, pVy, pVz, pScale, pRx, pRy } = wasmKernels;
    this.colorScratch.setHex(colorHex);
    for (let i = 0; i < this.effectiveCapacity && spawned < targetCount; i++) {
      if (pActive[i] === 0) {
        pActive[i] = 1;
        this.activeCount++;
        const a = Math.random() * Math.PI * 2;
        const elev = (Math.random() - 0.35) * radius * 0.85;
        const r = radius * (0.7 + Math.random() * 0.5);
        const sx = cx + Math.cos(a) * r;
        const sy = Math.max(0.25, cy + elev);
        const sz = cz + Math.sin(a) * r;
        const sw = 0.22;
        pLife[i] = safeLife;
        pMaxLife[i] = safeLife;
        pX[i] = sx;
        pY[i] = sy;
        pZ[i] = sz;
        pVx[i] = (cx - sx - Math.sin(a) * r * sw) * invT;
        pVy[i] = (cy - sy) * invT + 9 * safeLife;
        pVz[i] = (cz - sz + Math.cos(a) * r * sw) * invT;
        pScale[i] = scale * (0.75 + Math.random() * 0.5);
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
  private effectiveCapacity = 128;
  private tierScale = 1;
  private failsafeScale = 1;
  private particleScale = 1;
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

  private recomputeBudget(): void {
    this.particleScale = Math.max(0.15, Math.min(1, this.tierScale * this.failsafeScale));
    this.effectiveCapacity = Math.max(12, Math.floor(this.capacity * this.particleScale));
  }

  public setLodLevel(tier: QualityTier): void {
    this.tierScale = getLodConfigForTier(tier).particleScale;
    this.recomputeBudget();
  }

  public setFailsafeScale(scale: number): void {
    this.failsafeScale = Math.max(0.2, Math.min(1, scale));
    this.recomputeBudget();
  }

  private acquireSlot(): number {
    let oldestIdx = 0;
    let lowestLife = Infinity;
    for (let i = 0; i < this.effectiveCapacity; i++) {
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
    const effCount = Math.max(1, Math.round(count * this.particleScale));
    const baseAngle = Math.atan2(dirZ, dirX);
    this.colorScratch.setHex(colorHex);
    for (let k = 0; k < effCount; k++) {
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
    const effCount = Math.max(1, Math.round(count * this.particleScale));
    this.colorScratch.setHex(colorHex);
    for (let k = 0; k < effCount; k++) {
      const idx = this.acquireSlot();
      const s = this.slots[idx];
      if (!s.active) this.activeCount++;
      const a = (k / effCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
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
    const effCount = Math.max(1, Math.round(count * this.particleScale));
    this.colorScratch.setHex(colorHex);
    for (let k = 0; k < effCount; k++) {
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
    const effCount = Math.max(1, Math.round(count * this.particleScale));
    this.colorScratch.setHex(colorHex);
    for (let k = 0; k < effCount; k++) {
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
  private effectiveCapacity = 16;
  private particleScale = 1;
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

  private tierScale = 1;
  private failsafeScale = 1;

  private recomputeBudget(): void {
    this.particleScale = Math.max(0.15, Math.min(1, this.tierScale * this.failsafeScale));
    this.effectiveCapacity = Math.max(2, Math.floor(this.capacity * this.particleScale));
  }

  public setLodLevel(tier: QualityTier): void {
    this.tierScale = getLodConfigForTier(tier).particleScale;
    this.recomputeBudget();
  }

  public setFailsafeScale(scale: number): void {
    this.failsafeScale = Math.max(0.2, Math.min(1, scale));
    this.recomputeBudget();
  }

  public spawn(x: number, y: number, z: number, yaw: number, hex: number, scale = 1.0, life = 0.26): void {
    let slotIdx = -1;
    let lowestLife = Infinity;
    for (let i = 0; i < this.effectiveCapacity; i++) {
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


