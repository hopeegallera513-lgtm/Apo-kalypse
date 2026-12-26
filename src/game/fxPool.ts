// @ts-nocheck
import type { Scene } from '@babylonjs/core/scene';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { ElementalReactionType } from './combat';
import { EnemyTier, getGroundElevation, RENDER_LAYERS, ZombieKind } from './constants';
import { getLodConfigForTier, QualityTier, setHierarchyLayer } from './layerBloomPass';
import {
  BilePoolHazard,
  createBilePoolHazard,
  createExpOrb,
  createPickupEntity,
  createProjectileEntity,
  createZombieEntity,
  ExpOrbEntity,
  ParticlePool,
  PickupEntity,
  ProjectileEntity,
  reconfigureProjectileEntity,
  reconfigureExpOrbEntity,
  reconfigureZombieEntity,
  SparkStreakPool,
  ZombieEntity,
  ZombieTemplateSet,
} from './entities';
import { ElementType, ServantClass } from './loadout';
import { MaterialPalette, ResourceRegistry } from './materials';
import {
  applyPolarArcUVs,
  createArcaneRuneCircleShaderMaterial,
  createCrystalSpireShaderMaterial,
  createEnergyBeamShaderMaterial,
  createImpactDomeShaderMaterial,
  createImpactRingShaderMaterial,
  createLightPillarShaderMaterial,
  createMagmaSpikeShaderMaterial,
  createRibbonTrailShaderMaterial,
  createShadowDomeShaderMaterial,
  createShockwaveRippleShaderMaterial,
  createSlashTrailShaderMaterial,
  createSpectralSteedShaderMaterial,
} from './shaders';

export type FxKind =
  | 'ring'
  | 'impactRing'
  | 'beam'
  | 'rune'
  | 'dome'
  | 'slashArc'
  | 'crystalSpire'
  | 'magmaSpike'
  | 'lightPillar'
  | 'shadowDome'
  | 'spectralSteed';

export const CLASS_FX_PALETTE: Record<
  ServantClass,
  { primary: number; secondary: number; core: number; accent: number }
> = {
  saber: { primary: 0x38bdf8, secondary: 0xfde047, core: 0xfef9c3, accent: 0xbae6fd },
  archer: { primary: 0x22c55e, secondary: 0x86efac, core: 0xeaffd0, accent: 0x4ade80 },
  lancer: { primary: 0xe11d48, secondary: 0xf43f5e, core: 0xfda4af, accent: 0xe879f9 },
  rider: { primary: 0x06b6d4, secondary: 0x67e8f9, core: 0xe0f2fe, accent: 0x38bdf8 },
  caster: { primary: 0x9333ea, secondary: 0xc084fc, core: 0xf5d0fe, accent: 0xa855f7 },
  assassin: { primary: 0x4c1d95, secondary: 0x9333ea, core: 0xe9d5ff, accent: 0x7c3aed },
  berserker: { primary: 0xea580c, secondary: 0xf97316, core: 0xfef08a, accent: 0xef4444 },
};

export interface FxSpawnOptions {
  kind: FxKind;
  x: number;
  y?: number;
  z: number;
  rotY?: number;
  tiltX?: number;
  tiltZ?: number;
  spinY?: number;
  s0: number;
  s1: number;
  hex: number;
  secondaryHex?: number;
  life: number;
  width?: number;
  speed?: number;
  delaySec?: number;
}

interface PooledFxSlot {
  kind: FxKind;
  mesh: Mesh;
  mat: ShaderMaterial;
  color: Color3;
  secondaryColor: Color3;
  active: boolean;
  delay: number;
  life: number;
  max: number;
  s0: number;
  s1: number;
  width: number;
  spinY: number;
  speed: number;
  baseY: number;
}

function writeHexToColor3(hex: number, out: Color3): Color3 {
  out.r = ((hex >> 16) & 0xff) / 255;
  out.g = ((hex >> 8) & 0xff) / 255;
  out.b = (hex & 0xff) / 255;
  return out;
}

function hexToColor3(hex: number): Color3 {
  return writeHexToColor3(hex, new Color3());
}

function mergeSimpleParts(parts: Mesh[], scene: Scene): Mesh {
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (!p.isVerticesDataPresent(VertexBuffer.NormalKind)) {
      p.createNormals(true);
    }
    if (p.isVerticesDataPresent(VertexBuffer.UVKind)) {
      p.removeVerticesData(VertexBuffer.UVKind);
    }
    if (p.isVerticesDataPresent(VertexBuffer.ColorKind)) {
      p.removeVerticesData(VertexBuffer.ColorKind);
    }
  }
  const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, true);
  if (!merged) {
    return MeshBuilder.CreateCylinder("fallback", { height: 1.5, diameter: 0.8 }, scene);
  }
  return merged;
}

function buildCrystalClusterGeo(scene: Scene): Mesh {
  const specs: Array<{ r: number; h: number; x: number; z: number; rx: number; rz: number }> = [
    { r: 0.24, h: 1.85, x: 0, z: 0, rx: 0.04, rz: -0.05 },
    { r: 0.17, h: 1.25, x: 0.22, z: 0.14, rx: 0.24, rz: -0.32 },
    { r: 0.15, h: 1.12, x: -0.21, z: 0.16, rx: 0.22, rz: 0.34 },
    { r: 0.16, h: 1.18, x: 0.14, z: -0.22, rx: -0.28, rz: -0.22 },
    { r: 0.13, h: 0.92, x: -0.18, z: -0.18, rx: -0.26, rz: 0.28 },
  ];
  const parts: Mesh[] = [];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const shard = MeshBuilder.CreateCylinder(`shard_${i}`, {
      diameterTop: 0,
      diameterBottom: sp.r * 2,
      height: sp.h,
      tessellation: 5,
    }, scene);
    shard.position.y = sp.h * 0.45;
    shard.rotation.x = sp.rx;
    shard.rotation.z = sp.rz;
    shard.position.x = sp.x;
    shard.position.z = sp.z;
    shard.bakeTransformIntoVertices();
    parts.push(shard);
  }
  return mergeSimpleParts(parts, scene);
}

function buildMagmaSpikeClusterGeo(scene: Scene): Mesh {
  const specs: Array<{ r: number; h: number; x: number; z: number; rx: number; rz: number; ry: number }> = [
    { r: 0.34, h: 1.75, x: 0, z: 0, rx: 0.08, rz: -0.06, ry: 0.3 },
    { r: 0.26, h: 1.25, x: 0.28, z: 0.16, rx: 0.28, rz: -0.36, ry: 1.1 },
    { r: 0.24, h: 1.12, x: -0.26, z: 0.2, rx: 0.26, rz: 0.35, ry: 2.1 },
    { r: 0.22, h: 0.95, x: -0.1, z: -0.28, rx: -0.32, rz: 0.14, ry: 0.7 },
  ];
  const parts: Mesh[] = [];
  for (let i = 0; i < specs.length; i++) {
    const sp = specs[i];
    const spike = MeshBuilder.CreateCylinder(`spike_${i}`, {
      diameterTop: 0,
      diameterBottom: sp.r * 2,
      height: sp.h,
      tessellation: 4,
    }, scene);
    spike.position.y = sp.h * 0.42;
    spike.rotation.y = sp.ry;
    spike.rotation.x = sp.rx;
    spike.rotation.z = sp.rz;
    spike.position.x = sp.x;
    spike.position.z = sp.z;
    spike.bakeTransformIntoVertices();
    parts.push(spike);
  }
  return mergeSimpleParts(parts, scene);
}

function buildSpectralSteedGeo(scene: Scene): Mesh {
  const parts: Mesh[] = [];
  const addPart = (
    g: Mesh,
    px: number,
    py: number,
    pz: number,
    rx = 0,
    ry = 0,
    rz = 0,
    sx = 1,
    sy = 1,
    sz = 1
  ) => {
    g.scaling.set(sx, sy, sz);
    g.rotation.set(rx, ry, rz);
    g.position.set(px, py, pz);
    g.bakeTransformIntoVertices();
    parts.push(g);
  };

  addPart(MeshBuilder.CreateBox("torso", { width: 0.46, height: 0.48, depth: 1.15 }, scene), 0, 1.05, 0, -0.06);
  addPart(MeshBuilder.CreateSphere("chest", { diameter: 0.64, segments: 8 }, scene), 0, 1.12, 0.48, 0, 0, 0, 0.9, 1.05, 1.0);
  addPart(MeshBuilder.CreateBox("neck", { width: 0.24, height: 0.62, depth: 0.3 }, scene), 0, 1.48, 0.68, 0.48);
  addPart(MeshBuilder.CreateCylinder("head", { diameterTop: 0, diameterBottom: 0.34, height: 0.56, tessellation: 6 }, scene), 0, 1.72, 0.98, Math.PI * 0.62);
  addPart(MeshBuilder.CreateCylinder("ear1", { diameterTop: 0, diameterBottom: 0.1, height: 0.18, tessellation: 4 }, scene), -0.09, 1.88, 0.80, -0.15, 0, 0.12);
  addPart(MeshBuilder.CreateCylinder("ear2", { diameterTop: 0, diameterBottom: 0.1, height: 0.18, tessellation: 4 }, scene), 0.09, 1.88, 0.80, -0.15, 0, -0.12);
  addPart(MeshBuilder.CreateBox("mane", { width: 0.08, height: 0.52, depth: 0.24 }, scene), 0, 1.56, 0.52, 0.58);
  addPart(MeshBuilder.CreateBox("leg1", { width: 0.11, height: 0.68, depth: 0.13 }, scene), -0.17, 0.68, 0.54, 0.62);
  addPart(MeshBuilder.CreateBox("leg2", { width: 0.11, height: 0.68, depth: 0.13 }, scene), 0.17, 0.66, 0.44, 0.42);
  addPart(MeshBuilder.CreateBox("leg3", { width: 0.12, height: 0.72, depth: 0.14 }, scene), -0.17, 0.66, -0.52, -0.58);
  addPart(MeshBuilder.CreateBox("leg4", { width: 0.12, height: 0.72, depth: 0.14 }, scene), 0.17, 0.68, -0.42, -0.44);
  addPart(MeshBuilder.CreateCylinder("tail", { diameterTop: 0, diameterBottom: 0.44, height: 0.95, tessellation: 6 }, scene), 0, 1.12, -0.95, -Math.PI * 0.44);

  return mergeSimpleParts(parts, scene);
}

/**
 * Zero-Shader-Churn Visual FX Pool for shockwave ripples, plasma beams,
 * rotating arcane rune circles, impact domes, and multi-angle slash smears.
 */
export class FxPool {
  private readonly group = new TransformNode("fxPoolGroup", null as unknown as Scene);
  private readonly geos: Record<FxKind, Mesh>;
  private readonly registry: ResourceRegistry;
  private readonly pools: Record<FxKind, PooledFxSlot[]> = {
    ring: [],
    impactRing: [],
    beam: [],
    rune: [],
    dome: [],
    slashArc: [],
    crystalSpire: [],
    magmaSpike: [],
    lightPillar: [],
    shadowDome: [],
    spectralSteed: [],
  };
  private readonly activeSlots: PooledFxSlot[] = [];
  private readonly secondaryColorCapCache: Partial<Record<FxKind, boolean>> = {};
  private slotSeq = 0;
  private baseMaxPerKind = 36;
  private failsafeScale = 1;
  private maxPerKind = 36;
  private elapsed = 0;
  private scene: Scene;

  private recomputeMaxPerKind(): void {
    this.maxPerKind = Math.max(4, Math.round(this.baseMaxPerKind * this.failsafeScale));
  }

  public setLodLevel(tier: QualityTier): void {
    this.baseMaxPerKind = getLodConfigForTier(tier).maxActiveFx;
    this.recomputeMaxPerKind();
  }

  public setFailsafeScale(scale: number): void {
    this.failsafeScale = Math.max(0.2, Math.min(1, scale));
    this.recomputeMaxPerKind();
  }

  constructor(scene: Scene, registry: ResourceRegistry, prewarmPerKind = 10) {
    this.scene = scene;
    this.registry = registry;
    this.group.parent = null;

    const flatDisc = registry.trackGeo(
      MeshBuilder.CreatePlane("flatDisc", { width: 2, height: 2 }, scene)
    );
    flatDisc.rotation.x = -Math.PI / 2;
    flatDisc.bakeTransformIntoVertices();

    const domeGeo = registry.trackGeo(
      MeshBuilder.CreateSphere("dome", { diameter: 2, segments: 20, slice: 0.54 }, scene)
    );

    const beamMesh = MeshBuilder.CreatePlane("beam", { width: 1, height: 1 }, scene);
    beamMesh.position.z = 0.5;
    beamMesh.rotation.x = -Math.PI / 2;
    beamMesh.bakeTransformIntoVertices();
    const beamGeo = registry.trackGeo(beamMesh);

    const slashMesh = MeshBuilder.CreateGround("slash", { width: 2, height: 2 }, scene);
    slashMesh.rotation.x = -Math.PI / 2;
    slashMesh.bakeTransformIntoVertices();
    const slashArcGeo = registry.trackGeo(slashMesh);

    const cylinderPillar = MeshBuilder.CreateCylinder("cylinderPillar", {
      diameterTop: 0.84,
      diameterBottom: 1.84,
      height: 1.0,
      tessellation: 14,
      enclose: true,
    }, scene);
    cylinderPillar.position.y = 0.5;
    cylinderPillar.bakeTransformIntoVertices();
    const lightPillarGeo = registry.trackGeo(cylinderPillar);

    this.geos = {
      ring: flatDisc,
      impactRing: flatDisc,
      rune: flatDisc,
      beam: beamGeo,
      dome: domeGeo,
      slashArc: slashArcGeo,
      crystalSpire: registry.trackGeo(buildCrystalClusterGeo(scene)),
      magmaSpike: registry.trackGeo(buildMagmaSpikeClusterGeo(scene)),
      lightPillar: lightPillarGeo,
      shadowDome: domeGeo,
      spectralSteed: registry.trackGeo(buildSpectralSteedGeo(scene)),
    };

    for (let i = 0; i < prewarmPerKind; i++) {
      this.pools.ring.push(this.createSlot('ring'));
      this.pools.beam.push(this.createSlot('beam'));
      if (i < 8) {
        this.pools.impactRing.push(this.createSlot('impactRing'));
      }
      if (i < 6) {
        this.pools.rune.push(this.createSlot('rune'));
        this.pools.dome.push(this.createSlot('dome'));
        this.pools.slashArc.push(this.createSlot('slashArc'));
      }
      if (i < 4) {
        this.pools.crystalSpire.push(this.createSlot('crystalSpire'));
        this.pools.magmaSpike.push(this.createSlot('magmaSpike'));
        this.pools.lightPillar.push(this.createSlot('lightPillar'));
      }
      if (i < 3) {
        this.pools.spectralSteed.push(this.createSlot('spectralSteed'));
      }
      if (i < 2) {
        this.pools.shadowDome.push(this.createSlot('shadowDome'));
      }
    }
  }

  private createMatForKind(kind: FxKind): ShaderMaterial {
    let mat: ShaderMaterial;
    switch (kind) {
      case 'impactRing':
        mat = createImpactRingShaderMaterial();
        break;
      case 'rune':
        mat = createArcaneRuneCircleShaderMaterial();
        break;
      case 'beam':
        mat = createEnergyBeamShaderMaterial();
        break;
      case 'dome':
        mat = createImpactDomeShaderMaterial();
        break;
      case 'slashArc':
        mat = createSlashTrailShaderMaterial();
        break;
      case 'crystalSpire':
        mat = createCrystalSpireShaderMaterial();
        break;
      case 'magmaSpike':
        mat = createMagmaSpikeShaderMaterial();
        break;
      case 'lightPillar':
        mat = createLightPillarShaderMaterial();
        break;
      case 'shadowDome':
        mat = createShadowDomeShaderMaterial();
        break;
      case 'spectralSteed':
        mat = createSpectralSteedShaderMaterial();
        break;
      default:
        mat = createShockwaveRippleShaderMaterial();
        break;
    }
    return this.registry.trackMat(mat);
  }

  private supportsSecondaryColor(kind: FxKind, mat: ShaderMaterial): boolean {
    const cached = this.secondaryColorCapCache[kind];
    if (cached !== undefined) return cached;
    const effect = mat.getEffect?.();
    if (!effect) return false;
    const uniformNames = effect.getUniformNames?.();
    if (!uniformNames || uniformNames.length === 0) return false;
    const supported = uniformNames.includes("uSecondaryColor");
    if (typeof effect.isReady !== 'function' || effect.isReady()) {
      this.secondaryColorCapCache[kind] = supported;
    }
    return supported;
  }

  private createSlot(kind: FxKind): PooledFxSlot {
    const mat = this.createMatForKind(kind);
    const mesh = this.geos[kind].clone(`fx_${kind}_${this.slotSeq++}`);
    mesh.material = mat;
    mesh.isPickable = false;
    mesh.setEnabled(false);
    mesh.renderingGroupId =
      kind === 'dome' || kind === 'slashArc' || kind === 'shadowDome' || kind === 'lightPillar'
        ? 2
        : 1;
    setHierarchyLayer(mesh, RENDER_LAYERS.ATTACK_FX);
    mesh.parent = this.group;
    return {
      kind,
      mesh,
      mat,
      color: new Color3(1, 1, 1),
      secondaryColor: new Color3(1, 1, 1),
      active: false,
      delay: 0,
      life: 0,
      max: 0.4,
      s0: 1,
      s1: 1,
      width: 1,
      spinY: 0,
      speed: 0,
      baseY: 0,
    };
  }

  private acquireSlot(kind: FxKind): PooledFxSlot {
    const pool = this.pools[kind];
    const limit = Math.min(pool.length, this.maxPerKind);
    for (let i = 0; i < limit; i++) {
      if (!pool[i].active) return pool[i];
    }
    if (pool.length < this.maxPerKind) {
      const fresh = this.createSlot(kind);
      pool.push(fresh);
      return fresh;
    }
    let oldest = pool[0];
    for (let i = 1; i < limit; i++) {
      if (pool[i].life < oldest.life) oldest = pool[i];
    }
    const activeIdx = this.activeSlots.indexOf(oldest);
    if (activeIdx >= 0) this.activeSlots.splice(activeIdx, 1);
    return oldest;
  }

  public spawn(
    kind: FxKind,
    x: number,
    z: number,
    rotY: number,
    s0: number,
    s1: number,
    hex: number,
    life: number,
    width = 1
  ): void {
    this.spawnExt({ kind, x, z, rotY, s0, s1, hex, life, width });
  }

  public spawnExt(opts: FxSpawnOptions): void {
    const slot = this.acquireSlot(opts.kind);
    slot.active = true;
    slot.delay = Math.max(0, opts.delaySec ?? 0);
    slot.life = Math.max(0.02, opts.life);
    slot.max = slot.life;
    slot.s0 = opts.s0;
    slot.s1 = opts.s1;
    slot.width = opts.width ?? 1;
    slot.spinY = opts.spinY ?? (opts.kind === 'rune' ? 1.8 : 0);
    slot.speed = opts.speed ?? 0;

    writeHexToColor3(opts.hex, slot.color);
    slot.mat.setColor3("uColor", slot.color);
    if (this.supportsSecondaryColor(opts.kind, slot.mat)) {
      writeHexToColor3(opts.secondaryHex ?? 0xffffff, slot.secondaryColor);
      slot.mat.setColor3("uSecondaryColor", slot.secondaryColor);
    }
    slot.mat.setFloat("uProgress", 0);
    slot.mat.setFloat("uTime", this.elapsed);

    const defaultYOffset =
      opts.kind === 'dome' || opts.kind === 'shadowDome'
        ? 0.02
        : opts.kind === 'crystalSpire' || opts.kind === 'magmaSpike' || opts.kind === 'lightPillar' || opts.kind === 'spectralSteed'
          ? 0.0
          : 0.16;
    const py = opts.y ?? getGroundElevation(opts.x, opts.z) + defaultYOffset;
    slot.baseY = py;
    slot.mesh.position.set(opts.x, py, opts.z);
    slot.mesh.rotation.set(opts.tiltX ?? 0, opts.rotY ?? 0, opts.tiltZ ?? 0);
    if (slot.width !== 1 && opts.kind === 'beam') {
      slot.mesh.scaling.set(slot.width, 1, opts.s0);
    } else if (opts.kind === 'lightPillar') {
      slot.mesh.scaling.set(slot.width, Math.max(0.2, opts.s0), slot.width);
    } else if (opts.kind === 'crystalSpire' || opts.kind === 'magmaSpike') {
      slot.mesh.scaling.set(slot.width, Math.max(0.15, opts.s0), slot.width);
    } else {
      slot.mesh.scaling.setAll(opts.s0);
    }
    slot.mesh.setEnabled(slot.delay <= 0);
    this.activeSlots.push(slot);
  }

  public update(dt: number): void {
    this.elapsed += dt;
    for (let i = this.activeSlots.length - 1; i >= 0; i--) {
      const f = this.activeSlots[i];
      if (f.delay > 0) {
        f.delay -= dt;
        if (f.delay <= 0) {
          f.mesh.setEnabled(true);
        } else {
          continue;
        }
      }
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        f.mesh.setEnabled(false);
        this.activeSlots.splice(i, 1);
        continue;
      }
      const t = 1 - Math.max(0, f.life) / f.max;
      const ease = 1 - (1 - t) * (1 - t);
      const sc = f.s0 + (f.s1 - f.s0) * ease;
      if (f.width !== 1 && f.kind === 'beam') {
        f.mesh.scaling.set(f.width, 1, sc);
      } else if (f.kind === 'dome' || f.kind === 'shadowDome') {
        f.mesh.scaling.set(sc, sc * (0.85 + 0.35 * (1 - t)), sc);
      } else if (f.kind === 'crystalSpire' || f.kind === 'magmaSpike') {
        const emerge = Math.min(1, t * 5.0);
        const settle = t > 0.72 ? 1 - (t - 0.72) / 0.28 : 1;
        const hScale = f.s0 + (f.s1 - f.s0) * (1 - (1 - emerge) * (1 - emerge));
        f.mesh.scaling.set(f.width, hScale * Math.max(0.05, settle), f.width);
      } else if (f.kind === 'lightPillar') {
        const pulseW = f.width * (0.72 + Math.sin(t * Math.PI) * 0.42);
        f.mesh.scaling.set(pulseW, sc, pulseW);
      } else if (f.kind === 'spectralSteed') {
        if (f.speed !== 0) {
          const ry = f.mesh.rotation.y;
          f.mesh.position.x += Math.sin(ry) * f.speed * dt;
          f.mesh.position.z += Math.cos(ry) * f.speed * dt;
        }
        const gallopPhase = t * Math.PI * 5.0;
        f.mesh.position.y = f.baseY + Math.abs(Math.sin(gallopPhase)) * 0.28;
        f.mesh.rotation.x = Math.cos(gallopPhase) * 0.12;
        f.mesh.scaling.setAll(sc);
      } else {
        f.mesh.scaling.setAll(sc);
      }
      if (f.spinY !== 0) {
        f.mesh.rotation.y += f.spinY * dt;
      }
      f.mat.setFloat("uTime", this.elapsed);
      f.mat.setFloat("uProgress", t);
    }
  }

  public setAllVisibleForPrewarm(visible: boolean): void {
    for (const kind of Object.keys(this.pools) as FxKind[]) {
      const list = this.pools[kind];
      for (let i = 0; i < list.length; i++) {
        const slot = list[i];
        slot.mesh.setEnabled(visible ? true : slot.active && slot.delay <= 0);
      }
    }
  }

  public clear(): void {
    for (let i = 0; i < this.activeSlots.length; i++) {
      this.activeSlots[i].active = false;
      this.activeSlots[i].mesh.setEnabled(false);
    }
    this.activeSlots.length = 0;
  }

  public spawnElementalReactionVfx(
    reaction: ElementalReactionType,
    x: number,
    y: number,
    z: number,
    particles?: ParticlePool,
    sparkStreaks?: SparkStreakPool,
    targetX?: number,
    targetZ?: number
  ): void {
    switch (reaction) {
      case 'vaporize':
        this.spawnExt({ kind: 'impactRing', x, z, s0: 0.45, s1: 3.4, hex: 0x38bdf8, secondaryHex: 0xfef08a, life: 0.34 });
        this.spawnExt({ kind: 'dome', x, z, s0: 0.5, s1: 2.3, hex: 0xfef3c7, life: 0.3 });
        particles?.burst(x, y, z, 0xe0f2fe, 14, 9.5);
        sparkStreaks?.burstRadial(x, y, z, 0xfbbf24, 14, 14, 0.28, -6);
        break;
      case 'overload':
        this.spawnExt({ kind: 'impactRing', x, z, s0: 0.65, s1: 4.5, hex: 0xf97316, secondaryHex: 0xfef08a, life: 0.4 });
        this.spawnExt({ kind: 'dome', x, z, s0: 0.6, s1: 3.1, hex: 0xea580c, life: 0.34 });
        this.spawnExt({ kind: 'magmaSpike', x, z, s0: 0.4, s1: 1.35, width: 1.15, hex: 0xf43f5e, secondaryHex: 0xfef08a, life: 0.45 });
        particles?.burst(x, y, z, 0xf97316, 18, 12);
        sparkStreaks?.burstRadial(x, y, z, 0xfb7185, 22, 18, 0.32, -8);
        break;
      case 'superconduct':
        this.spawnExt({ kind: 'impactRing', x, z, s0: 0.5, s1: 4.0, hex: 0x67e8f9, secondaryHex: 0xc084fc, life: 0.36 });
        this.spawnExt({ kind: 'rune', x, z, s0: 0.8, s1: 3.2, hex: 0xa855f7, life: 0.48, spinY: 3.2 });
        this.spawnExt({ kind: 'crystalSpire', x, z, s0: 0.3, s1: 1.05, width: 0.9, hex: 0xa5f3fc, secondaryHex: 0xe9d5ff, life: 0.42 });
        particles?.burst(x, y, z, 0xa5f3fc, 14, 10.5);
        sparkStreaks?.burstRadial(x, y, z, 0xc084fc, 16, 16, 0.3, -4);
        break;
      case 'shatter':
        this.spawnExt({ kind: 'impactRing', x, z, s0: 0.55, s1: 3.8, hex: 0xe0f2fe, secondaryHex: 0xfbbf24, life: 0.36 });
        this.spawnExt({ kind: 'crystalSpire', x: x + 0.3, z, rotY: 0.5, s0: 0.35, s1: 1.25, width: 0.95, hex: 0xbae6fd, secondaryHex: 0xffffff, life: 0.46 });
        this.spawnExt({ kind: 'crystalSpire', x: x - 0.3, z, rotY: -0.7, s0: 0.3, s1: 1.1, width: 0.85, hex: 0xd97706, secondaryHex: 0xfef3c7, life: 0.44, delaySec: 0.03 });
        particles?.burst(x, y, z, 0xbae6fd, 18, 11);
        sparkStreaks?.burstRadial(x, y, z, 0xfde047, 16, 15, 0.3, -12);
        break;
      case 'bloom':
        this.spawnExt({ kind: 'impactRing', x, z, s0: 0.5, s1: 3.8, hex: 0x22c55e, secondaryHex: 0x86efac, life: 0.4 });
        this.spawnExt({ kind: 'rune', x, z, s0: 0.85, s1: 3.2, hex: 0x10b981, life: 0.54, spinY: 2.2 });
        this.spawnExt({ kind: 'dome', x, z, s0: 0.5, s1: 2.5, hex: 0x34d399, life: 0.36 });
        particles?.burst(x, y, z, 0x4ade80, 16, 9);
        sparkStreaks?.burstRadial(x, y, z, 0x86efac, 14, 12, 0.34, -4);
        break;
      case 'wildfire':
        this.spawnExt({ kind: 'impactRing', x, z, s0: 0.6, s1: 4.4, hex: 0xef4444, secondaryHex: 0x84cc16, life: 0.4 });
        this.spawnExt({ kind: 'magmaSpike', x, z, s0: 0.35, s1: 1.2, width: 1.0, hex: 0xf97316, secondaryHex: 0xfef08a, life: 0.46 });
        this.spawnExt({ kind: 'lightPillar', x, z, s0: 0.9, s1: 3.6, width: 0.65, hex: 0xfbbf24, secondaryHex: 0xfef08a, life: 0.36 });
        particles?.burst(x, y, z, 0xfb923c, 18, 11.5);
        sparkStreaks?.burstRadial(x, y, z, 0xa3e635, 18, 16, 0.32, -5);
        break;
      case 'electro_charged':
        this.spawnExt({ kind: 'impactRing', x, z, s0: 0.45, s1: 3.6, hex: 0xa855f7, secondaryHex: 0x38bdf8, life: 0.34 });
        this.spawnExt({ kind: 'rune', x, z, s0: 0.7, s1: 2.8, hex: 0x818cf8, life: 0.44, spinY: -3.6 });
        particles?.burst(x, y, z, 0xc084fc, 14, 10);
        sparkStreaks?.burstRadial(x, y, z, 0x38bdf8, 16, 17, 0.28, -4);
        if (targetX !== undefined && targetZ !== undefined) {
          const dx = targetX - x;
          const dz = targetZ - z;
          const dist = Math.hypot(dx, dz);
          if (dist > 0.3) {
            const rotY = Math.atan2(dx, dz);
            const nx = -dz / dist;
            const nz = dx / dist;
            this.spawnExt({
              kind: 'beam',
              x: x + nx * 0.14,
              y,
              z: z + nz * 0.14,
              rotY,
              s0: dist,
              s1: dist,
              width: 0.58,
              hex: 0xa855f7,
              secondaryHex: 0xe0f2fe,
              life: 0.24,
            });
            this.spawnExt({
              kind: 'beam',
              x: x - nx * 0.14,
              y: y + 0.12,
              z: z - nz * 0.14,
              rotY: rotY + 0.04,
              s0: dist * 0.96,
              s1: dist,
              width: 0.38,
              hex: 0x38bdf8,
              secondaryHex: 0xffffff,
              life: 0.22,
              delaySec: 0.03,
            });
            this.spawnExt({ kind: 'impactRing', x: targetX, z: targetZ, s0: 0.35, s1: 2.3, hex: 0xc084fc, secondaryHex: 0xe0f2fe, life: 0.26, delaySec: 0.03 });
          }
        }
        break;
      case 'swirl':
        this.spawnExt({ kind: 'impactRing', x, z, s0: 0.55, s1: 4.2, hex: 0x5eead4, secondaryHex: 0xffffff, life: 0.38 });
        this.spawnExt({ kind: 'rune', x, z, s0: 0.8, s1: 3.4, hex: 0x2dd4bf, life: 0.46, spinY: 4.8 });
        sparkStreaks?.burstImplode(x, y, z, 3.0, 0x99f6e4, 12, 0.24);
        particles?.burst(x, y, z, 0x5eead4, 16, 11);
        break;
    }
  }

  public getStats(): { active: number; pooled: number } {
    return {
      active: this.activeSlots.length,
      pooled:
        this.pools.ring.length +
        this.pools.impactRing.length +
        this.pools.beam.length +
        this.pools.rune.length +
        this.pools.dome.length +
        this.pools.slashArc.length +
        this.pools.crystalSpire.length +
        this.pools.magmaSpike.length +
        this.pools.lightPillar.length +
        this.pools.shadowDome.length +
        this.pools.spectralSteed.length,
    };
  }
}

interface RibbonSlice {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  life: number;
  maxLife: number;
}

/**
 * Zero-GC pooled tapered ribbon mesh for weapon swing arcs and dash trails.
 */
export class TaperedRibbonTrail {
  public readonly mesh: Mesh;
  public readonly mat: ShaderMaterial;
  private readonly geo: Mesh;
  private readonly positions: Float32Array;
  private readonly uvs: Float32Array;
  private readonly maxPoints: number;
  private effectiveMaxPoints: number;
  private tierScale = 1;
  private failsafeScale = 1;
  private readonly slices: RibbonSlice[] = [];
  private activeCount = 0;
  private elapsed = 0;
  private lastCenterX = 0;
  private lastCenterZ = 0;
  private hasLastCenter = false;

  constructor(
    scene: Scene,
    registry: ResourceRegistry,
    maxSegments = 20,
    colorHex = 0x38bdf8,
    secondaryHex = 0xffffff
  ) {
    this.maxPoints = Math.max(4, maxSegments + 1);
    this.effectiveMaxPoints = this.maxPoints;
    const vertCount = this.maxPoints * 2;
    this.positions = new Float32Array(vertCount * 3);
    this.uvs = new Float32Array(vertCount * 2);

    const indices: number[] = [];
    for (let i = 0; i < this.maxPoints - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = i * 2 + 2;
      const d = i * 2 + 3;
      indices.push(a, b, c, b, d, c);
    }

    this.geo = registry.trackGeo(new Mesh("ribbonTrailGeo", scene));
    const vertexData = new VertexData();
    vertexData.positions = this.positions;
    vertexData.uvs = this.uvs;
    vertexData.indices = indices;
    vertexData.applyToMesh(this.geo, true);

    this.mat = registry.trackMat(createRibbonTrailShaderMaterial(colorHex, secondaryHex));
    this.mesh = this.geo;
    this.mesh.isPickable = false;
    this.mesh.renderingGroupId = 2;
    this.mesh.setEnabled(false);
    setHierarchyLayer(this.mesh, RENDER_LAYERS.ATTACK_FX);

    for (let i = 0; i < this.maxPoints; i++) {
      this.slices.push({ ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, life: 0, maxLife: 0.16 });
    }
  }

  public setColors(primaryHex: number, secondaryHex = 0xffffff): void {
    this.mat.setColor3("uColor", hexToColor3(primaryHex));
    this.mat.setColor3("uSecondaryColor", hexToColor3(secondaryHex));
  }

  private recomputeEffectiveMaxPoints(): void {
    const scale = Math.max(0.2, Math.min(1, this.tierScale * this.failsafeScale));
    this.effectiveMaxPoints = Math.max(4, Math.min(this.maxPoints, Math.round(this.maxPoints * scale)));
    if (this.activeCount > this.effectiveMaxPoints) {
      this.activeCount = this.effectiveMaxPoints;
    }
  }

  public setLodLevel(tier: QualityTier): void {
    this.tierScale = getLodConfigForTier(tier).particleScale;
    this.recomputeEffectiveMaxPoints();
  }

  public setFailsafeScale(scale: number): void {
    this.failsafeScale = Math.max(0.2, Math.min(1, scale));
    this.recomputeEffectiveMaxPoints();
  }

  public pushEdge(base: Vector3, tip: Vector3, lifeSec = 0.16): void {
    const maxLife = Math.max(0.04, lifeSec);
    if (this.activeCount > 0) {
      const head = this.slices[0];
      const db = Math.hypot(base.x - head.ax, base.y - head.ay, base.z - head.az);
      const dt = Math.hypot(tip.x - head.bx, tip.y - head.by, tip.z - head.bz);
      if (db < 0.03 && dt < 0.03) {
        head.life = maxLife;
        return;
      }
    }

    const cap = Math.min(this.activeCount, this.effectiveMaxPoints - 1);
    const tail = this.slices[cap];
    for (let i = cap; i > 0; i--) {
      this.slices[i] = this.slices[i - 1];
    }
    tail.ax = base.x;
    tail.ay = base.y;
    tail.az = base.z;
    tail.bx = tip.x;
    tail.by = tip.y;
    tail.bz = tip.z;
    tail.life = maxLife;
    tail.maxLife = maxLife;
    this.slices[0] = tail;
    if (this.activeCount < this.effectiveMaxPoints) {
      this.activeCount++;
    }
  }

  public pushCenter(pos: Vector3, halfWidth = 0.42, lifeSec = 0.22): void {
    let dirX = 0;
    let dirZ = 1;
    if (this.hasLastCenter) {
      const dx = pos.x - this.lastCenterX;
      const dz = pos.z - this.lastCenterZ;
      const d = Math.hypot(dx, dz);
      if (d > 0.02) {
        dirX = dx / d;
        dirZ = dz / d;
      }
    }
    this.lastCenterX = pos.x;
    this.lastCenterZ = pos.z;
    this.hasLastCenter = true;
    const px = -dirZ * halfWidth;
    const pz = dirX * halfWidth;

    const maxLife = Math.max(0.04, lifeSec);
    const cap = Math.min(this.activeCount, this.effectiveMaxPoints - 1);
    const tail = this.slices[cap];
    for (let i = cap; i > 0; i--) {
      this.slices[i] = this.slices[i - 1];
    }
    tail.ax = pos.x - px;
    tail.ay = pos.y;
    tail.az = pos.z - pz;
    tail.bx = pos.x + px;
    tail.by = pos.y;
    tail.bz = pos.z + pz;
    tail.life = maxLife;
    tail.maxLife = maxLife;
    this.slices[0] = tail;
    if (this.activeCount < this.effectiveMaxPoints) {
      this.activeCount++;
    }
  }

  public update(dt: number): void {
    this.elapsed += dt;
    this.mat.setFloat("uTime", this.elapsed);

    let writeIdx = 0;
    for (let i = 0; i < this.activeCount; i++) {
      const s = this.slices[i];
      s.life -= dt;
      if (s.life > 0) {
        writeIdx = i + 1;
      }
    }
    this.activeCount = writeIdx;

    if (this.activeCount < 2) {
      this.mesh.setEnabled(false);
      if (this.mesh.subMeshes && this.mesh.subMeshes[0]) {
        this.mesh.subMeshes[0].indexCount = 0;
      }
      return;
    }

    const denom = Math.max(1, this.activeCount - 1);
    for (let i = 0; i < this.activeCount; i++) {
      const s = this.slices[i];
      const u = i / denom;
      const lifeRatio = Math.max(0, Math.min(1, s.life / s.maxLife));
      const widthScale = (1.0 - 0.85 * u) * (0.25 + 0.75 * lifeRatio);
      const mx = (s.ax + s.bx) * 0.5;
      const my = (s.ay + s.by) * 0.5;
      const mz = (s.az + s.bz) * 0.5;
      const hx = (s.bx - mx) * widthScale;
      const hy = (s.by - my) * widthScale;
      const hz = (s.bz - mz) * widthScale;

      const v = i * 2;
      this.positions[v * 3] = mx - hx;
      this.positions[v * 3 + 1] = my - hy;
      this.positions[v * 3 + 2] = mz - hz;
      this.positions[(v + 1) * 3] = mx + hx;
      this.positions[(v + 1) * 3 + 1] = my + hy;
      this.positions[(v + 1) * 3 + 2] = mz + hz;

      this.uvs[v * 2] = u;
      this.uvs[v * 2 + 1] = 0;
      this.uvs[(v + 1) * 2] = u;
      this.uvs[(v + 1) * 2 + 1] = 1;
    }

    this.mesh.updateVerticesData(VertexBuffer.PositionKind, this.positions, true, false);
    this.mesh.updateVerticesData(VertexBuffer.UVKind, this.uvs, true, false);
    if (this.mesh.subMeshes && this.mesh.subMeshes[0]) {
      this.mesh.subMeshes[0].indexCount = (this.activeCount - 1) * 6;
    }
    this.mesh.setEnabled(true);
  }

  public clear(): void {
    this.activeCount = 0;
    this.hasLastCenter = false;
    this.mesh.setEnabled(false);
    if (this.mesh.subMeshes && this.mesh.subMeshes[0]) {
      this.mesh.subMeshes[0].indexCount = 0;
    }
  }
}

/**
 * Reusable Combat Entity Pools (Zombies per archetype, Projectiles, EXP Orbs, Bile Pools, Pickups).
 * Keeps pooled Object3D hierarchies alive in the scene with `visible = false` to avoid GC spikes
 * and scene-graph array reallocations during intense wave spawns.
 */
export class CombatEntityPools {
  private readonly scene: Scene;
  private readonly registry: ResourceRegistry;
  private readonly palette: MaterialPalette;
  private readonly templates: ZombieTemplateSet;

  private readonly zombieFree: Record<ZombieKind, ZombieEntity[]> = {
    shambler: [],
    stalker: [],
    bloat: [],
    husk: [],
    shrieker: [],
    boss: [],
  };
  private readonly projectileFree: ProjectileEntity[] = [];
  private readonly expOrbFree: ExpOrbEntity[] = [];
  private readonly bilePoolFree: BilePoolHazard[] = [];
  private readonly pickupFree: Record<'medkit' | 'overdrive', PickupEntity[]> = {
    medkit: [],
    overdrive: [],
  };

  constructor(
    scene: Scene,
    templates: ZombieTemplateSet,
    palette: MaterialPalette,
    registry: ResourceRegistry
  ) {
    this.scene = scene;
    this.templates = templates;
    this.palette = palette;
    this.registry = registry;
  }

  /**
   * Prewarms all combat pools during load / zone-switch to eliminate mid-wave allocation stalls.
   */
  public prewarm(): void {
    const counts: Record<ZombieKind, number> = {
      shambler: 8,
      stalker: 4,
      bloat: 3,
      husk: 2,
      shrieker: 2,
      boss: 1,
    };
    (Object.keys(counts) as ZombieKind[]).forEach((kind) => {
      const target = counts[kind];
      const list = this.zombieFree[kind];
      while (list.length < target) {
        const z = createZombieEntity(
          kind,
          0,
          0,
          this.templates,
          this.palette,
          this.registry,
          'standard'
        );
        z.group.setEnabled(false);
        list.push(z);
      }
    });

    while (this.projectileFree.length < 24) {
      const p = createProjectileEntity(
        0,
        0,
        0,
        0,
        1,
        10,
        10,
        'arrow',
        0x38bdf8,
        this.registry,
        false
      );
      p.group.setEnabled(false);
      this.projectileFree.push(p);
    }

    while (this.expOrbFree.length < 24) {
      const o = createExpOrb(0, 0, 10, this.palette, this.registry);
      o.group.setEnabled(false);
      this.expOrbFree.push(o);
    }

    while (this.bilePoolFree.length < 4) {
      const b = createBilePoolHazard(0, this.palette, this.registry, this.scene);
      b.mesh.setEnabled(false);
      this.bilePoolFree.push(b);
    }

    while (this.pickupFree.medkit.length < 2) {
      const pk = createPickupEntity(0, this.palette, this.registry, this.scene);
      pk.mesh.setEnabled(false);
      this.pickupFree.medkit.push(pk);
    }
    while (this.pickupFree.overdrive.length < 2) {
      const pk = createPickupEntity(0, this.palette, this.registry, this.scene);
      pk.mesh.setEnabled(false);
      this.pickupFree.overdrive.push(pk);
    }
  }

  public setPrewarmVisible(visible: boolean): void {
    for (const kind of Object.keys(this.zombieFree) as ZombieKind[]) {
      const list = this.zombieFree[kind];
      if (list.length > 0) {
        const z = list[0];
        z.group.setEnabled(visible);
        if (z.telegraphRing) z.telegraphRing.setEnabled(visible);
        if (z.overheadBars) z.overheadBars.setEnabled(visible);
        z.staggerHalo.setEnabled(visible);
      }
    }
    for (let i = 0; i < Math.min(2, this.projectileFree.length); i++) {
      this.projectileFree[i].group.setEnabled(visible);
    }
    for (let i = 0; i < Math.min(2, this.expOrbFree.length); i++) {
      this.expOrbFree[i].group.setEnabled(visible);
    }
    if (this.bilePoolFree.length > 0) {
      this.bilePoolFree[0].mesh.setEnabled(visible);
    }
    if (this.pickupFree.medkit.length > 0) {
      this.pickupFree.medkit[0].mesh.setEnabled(visible);
    }
    if (this.pickupFree.overdrive.length > 0) {
      this.pickupFree.overdrive[0].mesh.setEnabled(visible);
    }
  }

  public acquireZombie(
    kind: ZombieKind,
    x: number,
    z: number,
    tier: EnemyTier = 'standard',
    eliteElement?: ElementType,
    elementHex?: number,
    bossName?: string
  ): ZombieEntity {
    const freeList = this.zombieFree[kind];
    const pooled = freeList.pop();
    if (pooled) {
      reconfigureZombieEntity(
        pooled,
        x,
        z,
        this.palette,
        this.registry,
        tier,
        eliteElement,
        elementHex,
        bossName
      );
      pooled.group.setEnabled(true);
      return pooled;
    }

    const fresh = createZombieEntity(
      kind,
      x,
      z,
      this.templates,
      this.palette,
      this.registry,
      tier,
      eliteElement,
      elementHex,
      bossName
    );
    return fresh;
  }

  public releaseZombie(z: ZombieEntity): void {
    z.group.setEnabled(false);
    if (z.telegraphRing) z.telegraphRing.setEnabled(false);
    if (z.overheadBars) z.overheadBars.setEnabled(false);
    z.staggerHalo.setEnabled(false);
    if (z.hitFlash > 0) {
      z.hitFlash = 0;
      for (let i = 0; i < z.flashMeshes.length; i++) {
        const fm = z.flashMeshes[i];
        fm.mesh.material = fm.defaultMat;
      }
    }
    const freeList = this.zombieFree[z.kind];
    if (freeList.length < (z.kind === 'boss' ? 3 : 24)) {
      freeList.push(z);
    }
  }

  public acquireProjectile(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    speed: number,
    damage: number,
    kind: 'arrow' | 'orb' | 'wave' | 'acid' | 'bone_shard',
    colorHex: number,
    fromEnemy = false,
    spawnBilePool = false
  ): ProjectileEntity {
    const pooled = this.projectileFree.pop();
    if (pooled) {
      reconfigureProjectileEntity(
        pooled,
        x,
        y,
        z,
        dirX,
        dirZ,
        speed,
        damage,
        kind,
        colorHex,
        this.registry,
        fromEnemy,
        spawnBilePool
      );
      pooled.group.setEnabled(true);
      return pooled;
    }
    const fresh = createProjectileEntity(
      x,
      y,
      z,
      dirX,
      dirZ,
      speed,
      damage,
      kind,
      colorHex,
      this.registry,
      fromEnemy,
      spawnBilePool
    );
    return fresh;
  }

  public releaseProjectile(p: ProjectileEntity): void {
    p.group.setEnabled(false);
    p.group.scaling.setAll(1);
    p.hitZombieIds.clear();
    p.autoTarget = false;
    p.targetZombieId = -1;
    p.originSlot = undefined;
    p.age = 0;
    p.launchVy = 0;
    p.baseSpeed = undefined;
    p.maxSpeed = undefined;
    p.missileCurve = 0;
    if (this.projectileFree.length < 56) {
      this.projectileFree.push(p);
    }
  }

  public acquireExpOrb(x: number, z: number, value: number): ExpOrbEntity {
    const pooled = this.expOrbFree.pop();
    if (pooled) {
      reconfigureExpOrbEntity(pooled, x, z, value, this.registry);
      pooled.group.setEnabled(true);
      return pooled;
    }
    const fresh = createExpOrb(x, z, value, this.palette, this.registry);
    return fresh;
  }

  public releaseExpOrb(o: ExpOrbEntity): void {
    o.group.setEnabled(false);
    if (this.expOrbFree.length < 64) {
      this.expOrbFree.push(o);
    }
  }

  public acquireBilePool(x: number, y: number, z: number, damage: number): BilePoolHazard {
    const pooled = this.bilePoolFree.pop();
    if (pooled) {
      pooled.x = x;
      pooled.z = z;
      pooled.radius = 2.6;
      pooled.life = 4.5;
      pooled.mesh.position.set(x, y + 0.05, z);
      pooled.mesh.scaling.setAll(1);
      pooled.mesh.setEnabled(true);
      return pooled;
    }
    const fresh = createBilePoolHazard(0, this.palette, this.registry, this.scene);
    fresh.x = x;
    fresh.z = z;
    fresh.radius = 2.6;
    fresh.life = 4.5;
    fresh.mesh.position.set(x, y + 0.05, z);
    fresh.mesh.setEnabled(true);
    return fresh;
  }

  public releaseBilePool(b: BilePoolHazard): void {
    b.mesh.setEnabled(false);
    if (this.bilePoolFree.length < 10) {
      this.bilePoolFree.push(b);
    }
  }

  public acquirePickup(kind: 'medkit' | 'overdrive', x: number, y: number, z: number): PickupEntity {
    const freeList = this.pickupFree[kind];
    const pooled = freeList.pop();
    if (pooled) {
      pooled.x = x;
      pooled.y = y;
      pooled.z = z;
      pooled.kind = kind;
      pooled.mesh.position.set(x, y, z);
      pooled.mesh.setEnabled(true);
      return pooled;
    }
    const fresh = createPickupEntity(0, this.palette, this.registry, this.scene);
    fresh.x = x;
    fresh.y = y;
    fresh.z = z;
    fresh.kind = kind;
    fresh.mesh.position.set(x, y, z);
    fresh.mesh.setEnabled(true);
    return fresh;
  }

  public releasePickup(p: PickupEntity): void {
    p.mesh.setEnabled(false);
    const freeList = this.pickupFree[p.kind as 'medkit' | 'overdrive'] || this.pickupFree.medkit;
    if (freeList.length < 8) {
      freeList.push(p);
    }
  }

  public getPooledCount(): number {
    return (
      this.zombieFree.shambler.length +
      this.zombieFree.stalker.length +
      this.zombieFree.bloat.length +
      this.zombieFree.husk.length +
      this.zombieFree.shrieker.length +
      this.zombieFree.boss.length +
      this.projectileFree.length +
      this.expOrbFree.length +
      this.bilePoolFree.length +
      this.pickupFree.medkit.length +
      this.pickupFree.overdrive.length
    );
  }
}
