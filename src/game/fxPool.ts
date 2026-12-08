import * as THREE from 'three';
import { EnemyTier, getGroundElevation, ZombieKind } from './constants';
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

interface PooledFxSlot {
  kind: 'ring' | 'beam';
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  life: number;
  max: number;
  s0: number;
  s1: number;
  width: number;
}

/**
 * Zero-Shader-Churn Visual FX Pool for shockwave rings and directional beams.
 * Eliminates mid-combat `new THREE.MeshBasicMaterial()` allocations and `.dispose()` calls.
 */
export class FxPool {
  private readonly group = new THREE.Group();
  private readonly ringGeo: THREE.BufferGeometry;
  private readonly beamGeo: THREE.BufferGeometry;
  private readonly registry: ResourceRegistry;
  private readonly ringSlots: PooledFxSlot[] = [];
  private readonly beamSlots: PooledFxSlot[] = [];
  private readonly activeSlots: PooledFxSlot[] = [];
  private readonly maxPerKind = 40;

  constructor(scene: THREE.Scene, registry: ResourceRegistry, prewarmPerKind = 12) {
    this.registry = registry;
    this.ringGeo = registry.trackGeo(new THREE.RingGeometry(0.82, 1, 48).rotateX(-Math.PI / 2));
    this.beamGeo = registry.trackGeo(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5)
    );
    scene.add(this.group);

    for (let i = 0; i < prewarmPerKind; i++) {
      this.ringSlots.push(this.createSlot('ring'));
      this.beamSlots.push(this.createSlot('beam'));
    }
  }

  private createSlot(kind: 'ring' | 'beam'): PooledFxSlot {
    const mat = this.registry.trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        toneMapped: false,
      })
    );
    const mesh = new THREE.Mesh(kind === 'ring' ? this.ringGeo : this.beamGeo, mat);
    mesh.visible = false;
    this.group.add(mesh);
    return {
      kind,
      mesh,
      mat,
      active: false,
      life: 0,
      max: 0.4,
      s0: 1,
      s1: 1,
      width: 1,
    };
  }

  private acquireSlot(kind: 'ring' | 'beam'): PooledFxSlot {
    const pool = kind === 'ring' ? this.ringSlots : this.beamSlots;
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) return pool[i];
    }
    if (pool.length < this.maxPerKind) {
      const fresh = this.createSlot(kind);
      pool.push(fresh);
      return fresh;
    }
    // Recycle oldest active slot of matching kind
    let oldest = pool[0];
    for (let i = 1; i < pool.length; i++) {
      if (pool[i].life < oldest.life) oldest = pool[i];
    }
    const activeIdx = this.activeSlots.indexOf(oldest);
    if (activeIdx >= 0) this.activeSlots.splice(activeIdx, 1);
    return oldest;
  }

  public spawn(
    kind: 'ring' | 'beam',
    x: number,
    z: number,
    rotY: number,
    s0: number,
    s1: number,
    hex: number,
    life: number,
    width = 1
  ): void {
    const slot = this.acquireSlot(kind);
    slot.active = true;
    slot.life = life;
    slot.max = Math.max(0.01, life);
    slot.s0 = s0;
    slot.s1 = s1;
    slot.width = width;

    slot.mat.color.setHex(hex);
    slot.mat.opacity = 0.85;
    slot.mesh.position.set(x, getGroundElevation(x, z) + 0.18, z);
    slot.mesh.rotation.y = rotY;
    if (width !== 1) slot.mesh.scale.set(width, 1, s0);
    else slot.mesh.scale.set(s0, 1, s0);
    slot.mesh.visible = true;

    this.activeSlots.push(slot);
  }

  public update(dt: number): void {
    for (let i = this.activeSlots.length - 1; i >= 0; i--) {
      const f = this.activeSlots[i];
      f.life -= dt;
      if (f.life <= 0) {
        f.active = false;
        f.mesh.visible = false;
        this.activeSlots.splice(i, 1);
        continue;
      }
      const t = 1 - Math.max(0, f.life) / f.max;
      const sc = f.s0 + (f.s1 - f.s0) * (1 - (1 - t) * (1 - t));
      if (f.width !== 1) f.mesh.scale.set(f.width, 1, sc);
      else f.mesh.scale.set(sc, 1, sc);
      f.mat.opacity = 0.85 * (1 - t);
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
      pooled: this.ringSlots.length + this.beamSlots.length,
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
