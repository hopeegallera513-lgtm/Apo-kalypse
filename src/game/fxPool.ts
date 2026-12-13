import * as THREE from 'three';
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
  PickupEntity,
  ProjectileEntity,
  reconfigureProjectileEntity,
  reconfigureExpOrbEntity,
  reconfigureZombieEntity,
  ZombieEntity,
  ZombieTemplateSet,
} from './entities';
import { ElementType } from './loadout';
import { MaterialPalette, ResourceRegistry } from './materials';
import {
  applyPolarArcUVs,
  createArcaneRuneCircleShaderMaterial,
  createEnergyBeamShaderMaterial,
  createImpactDomeShaderMaterial,
  createShockwaveRippleShaderMaterial,
  createSlashTrailShaderMaterial,
} from './shaders';

export type FxKind = 'ring' | 'beam' | 'rune' | 'dome' | 'slashArc';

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
  life: number;
  width?: number;
  delaySec?: number;
}

interface PooledFxSlot {
  kind: FxKind;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
  active: boolean;
  delay: number;
  life: number;
  max: number;
  s0: number;
  s1: number;
  width: number;
  spinY: number;
}

/**
 * Zero-Shader-Churn Visual FX Pool for shockwave ripples, plasma beams,
 * rotating arcane rune circles, impact domes, and multi-angle slash smears.
 */
export class FxPool {
  private readonly group = new THREE.Group();
  private readonly geos: Record<FxKind, THREE.BufferGeometry>;
  private readonly registry: ResourceRegistry;
  private readonly pools: Record<FxKind, PooledFxSlot[]> = {
    ring: [],
    beam: [],
    rune: [],
    dome: [],
    slashArc: [],
  };
  private readonly activeSlots: PooledFxSlot[] = [];
  private maxPerKind = 36;
  private elapsed = 0;

  public setLodLevel(tier: QualityTier): void {
    this.maxPerKind = getLodConfigForTier(tier).maxActiveFx;
  }

  constructor(scene: THREE.Scene, registry: ResourceRegistry, prewarmPerKind = 10) {
    this.registry = registry;
    const flatDisc = registry.trackGeo(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2));
    this.geos = {
      ring: flatDisc,
      rune: flatDisc,
      beam: registry.trackGeo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5)),
      dome: registry.trackGeo(new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.54)),
      slashArc: registry.trackGeo(
        applyPolarArcUVs(
          new THREE.RingGeometry(0.42, 1.05, 22, 1, -Math.PI * 0.55, Math.PI * 1.1),
          0.42,
          1.05,
          -Math.PI * 0.55,
          Math.PI * 1.1
        ).rotateX(-Math.PI / 2)
      ),
    };
    scene.add(this.group);

    for (let i = 0; i < prewarmPerKind; i++) {
      this.pools.ring.push(this.createSlot('ring'));
      this.pools.beam.push(this.createSlot('beam'));
      if (i < 6) {
        this.pools.rune.push(this.createSlot('rune'));
        this.pools.dome.push(this.createSlot('dome'));
        this.pools.slashArc.push(this.createSlot('slashArc'));
      }
    }
  }

  private createMatForKind(kind: FxKind): THREE.ShaderMaterial {
    let mat: THREE.ShaderMaterial;
    switch (kind) {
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
      default:
        mat = createShockwaveRippleShaderMaterial();
        break;
    }
    return this.registry.trackMat(mat);
  }

  private createSlot(kind: FxKind): PooledFxSlot {
    const mat = this.createMatForKind(kind);
    const mesh = new THREE.Mesh(this.geos[kind], mat);
    mesh.visible = false;
    mesh.renderOrder = kind === 'dome' || kind === 'slashArc' ? 7 : 5;
    setHierarchyLayer(mesh, RENDER_LAYERS.ATTACK_FX);
    this.group.add(mesh);
    return {
      kind,
      mesh,
      mat,
      active: false,
      delay: 0,
      life: 0,
      max: 0.4,
      s0: 1,
      s1: 1,
      width: 1,
      spinY: 0,
    };
  }

  private acquireSlot(kind: FxKind): PooledFxSlot {
    const pool = this.pools[kind];
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) return pool[i];
    }
    if (pool.length < this.maxPerKind) {
      const fresh = this.createSlot(kind);
      pool.push(fresh);
      return fresh;
    }
    let oldest = pool[0];
    for (let i = 1; i < pool.length; i++) {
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

    slot.mat.uniforms.uColor.value.setHex(opts.hex);
    slot.mat.uniforms.uProgress.value = 0;
    slot.mat.uniforms.uTime.value = this.elapsed;

    const py = opts.y ?? getGroundElevation(opts.x, opts.z) + (opts.kind === 'dome' ? 0.02 : 0.16);
    slot.mesh.position.set(opts.x, py, opts.z);
    slot.mesh.rotation.set(opts.tiltX ?? 0, opts.rotY ?? 0, opts.tiltZ ?? 0, 'YXZ');
    if (slot.width !== 1 && opts.kind === 'beam') {
      slot.mesh.scale.set(slot.width, 1, opts.s0);
    } else {
      slot.mesh.scale.setScalar(opts.s0);
    }
    slot.mesh.visible = slot.delay <= 0;
    this.activeSlots.push(slot);
  }

  public update(dt: number): void {
    this.elapsed += dt;
    for (let i = this.activeSlots.length - 1; i >= 0; i--) {
      const f = this.activeSlots[i];
      if (f.delay > 0) {
        f.delay -= dt;
        if (f.delay <= 0) {
          f.mesh.visible = true;
        } else {
          continue;
        }
      }
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        f.mesh.visible = false;
        this.activeSlots.splice(i, 1);
        continue;
      }
      const t = 1 - Math.max(0, f.life) / f.max;
      const ease = 1 - (1 - t) * (1 - t);
      const sc = f.s0 + (f.s1 - f.s0) * ease;
      if (f.width !== 1 && f.kind === 'beam') {
        f.mesh.scale.set(f.width, 1, sc);
      } else if (f.kind === 'dome') {
        f.mesh.scale.set(sc, sc * (0.85 + 0.35 * (1 - t)), sc);
      } else {
        f.mesh.scale.setScalar(sc);
      }
      if (f.spinY !== 0) {
        f.mesh.rotation.y += f.spinY * dt;
      }
      f.mat.uniforms.uTime.value = this.elapsed;
      f.mat.uniforms.uProgress.value = t;
    }
  }

  public clear(): void {
    for (let i = 0; i < this.activeSlots.length; i++) {
      this.activeSlots[i].active = false;
      this.activeSlots[i].mesh.visible = false;
    }
    this.activeSlots.length = 0;
  }

  public getStats(): { active: number; pooled: number } {
    return {
      active: this.activeSlots.length,
      pooled:
        this.pools.ring.length +
        this.pools.beam.length +
        this.pools.rune.length +
        this.pools.dome.length +
        this.pools.slashArc.length,
    };
  }
}

/**
 * Reusable Combat Entity Pools (Zombies per archetype, Projectiles, EXP Orbs, Bile Pools, Pickups).
 * Keeps pooled Object3D hierarchies alive in the scene with `visible = false` to avoid GC spikes
 * and scene-graph array reallocations during intense wave spawns.
 */
export class CombatEntityPools {
  private readonly scene: THREE.Scene;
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
    scene: THREE.Scene,
    templates: ZombieTemplateSet,
    palette: MaterialPalette,
    registry: ResourceRegistry
  ) {
    this.scene = scene;
    this.templates = templates;
    this.palette = palette;
    this.registry = registry;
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
      pooled.group.visible = true;
      if (!pooled.group.parent) this.scene.add(pooled.group);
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
    this.scene.add(fresh.group);
    return fresh;
  }

  public releaseZombie(z: ZombieEntity): void {
    z.group.visible = false;
    if (z.telegraphRing) z.telegraphRing.visible = false;
    if (z.overheadBars) z.overheadBars.visible = false;
    z.staggerHalo.visible = false;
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
    } else if (z.group.parent) {
      z.group.parent.remove(z.group);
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
      pooled.group.visible = true;
      if (!pooled.group.parent) this.scene.add(pooled.group);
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
    this.scene.add(fresh.group);
    return fresh;
  }

  public releaseProjectile(p: ProjectileEntity): void {
    p.group.visible = false;
    p.hitZombieIds.clear();
    if (this.projectileFree.length < 56) {
      this.projectileFree.push(p);
    } else if (p.group.parent) {
      p.group.parent.remove(p.group);
    }
  }

  public acquireExpOrb(x: number, z: number, value: number): ExpOrbEntity {
    const pooled = this.expOrbFree.pop();
    if (pooled) {
      reconfigureExpOrbEntity(pooled, x, z, value, this.registry);
      pooled.group.visible = true;
      if (!pooled.group.parent) this.scene.add(pooled.group);
      return pooled;
    }
    const fresh = createExpOrb(x, z, value, this.palette, this.registry);
    this.scene.add(fresh.group);
    return fresh;
  }

  public releaseExpOrb(o: ExpOrbEntity): void {
    o.group.visible = false;
    if (this.expOrbFree.length < 64) {
      this.expOrbFree.push(o);
    } else if (o.group.parent) {
      o.group.parent.remove(o.group);
    }
  }

  public acquireBilePool(x: number, y: number, z: number, damage: number): BilePoolHazard {
    const pooled = this.bilePoolFree.pop();
    if (pooled) {
      pooled.x = x;
      pooled.z = z;
      pooled.radius = 2.6;
      pooled.life = 4.5;
      pooled.maxLife = 4.5;
      pooled.tickCd = 0.2;
      pooled.damage = Math.max(4, Math.round(damage * 0.35));
      pooled.mesh.position.set(x, y + 0.05, z);
      pooled.mesh.scale.setScalar(1);
      pooled.mesh.visible = true;
      if (!pooled.mesh.parent) this.scene.add(pooled.mesh);
      return pooled;
    }
    const fresh = createBilePoolHazard(x, y, z, damage, this.registry);
    this.scene.add(fresh.mesh);
    return fresh;
  }

  public releaseBilePool(b: BilePoolHazard): void {
    b.mesh.visible = false;
    if (this.bilePoolFree.length < 10) {
      this.bilePoolFree.push(b);
    } else if (b.mesh.parent) {
      b.mesh.parent.remove(b.mesh);
    }
  }

  public acquirePickup(kind: 'medkit' | 'overdrive', x: number, y: number, z: number): PickupEntity {
    const pooled = this.pickupFree[kind].pop();
    if (pooled) {
      pooled.x = x;
      pooled.z = z;
      pooled.phase = Math.random() * Math.PI * 2;
      pooled.group.position.set(x, y, z);
      pooled.group.rotation.set(0, 0, 0);
      pooled.group.visible = true;
      if (!pooled.group.parent) this.scene.add(pooled.group);
      return pooled;
    }
    const fresh = createPickupEntity(kind, x, z, this.palette, this.registry);
    fresh.group.position.y = y;
    this.scene.add(fresh.group);
    return fresh;
  }

  public releasePickup(p: PickupEntity): void {
    p.group.visible = false;
    const freeList = this.pickupFree[p.kind];
    if (freeList.length < 8) {
      freeList.push(p);
    } else if (p.group.parent) {
      p.group.parent.remove(p.group);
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
