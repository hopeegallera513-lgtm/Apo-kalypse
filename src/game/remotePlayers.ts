// @ts-nocheck
import * as THREE from './three-shim';
import { CHARACTER_MOVESETS } from './characterMovesets';
import { buildServantClassMesh } from './characterModels';
import {
  buildHumanoidRig,
  CharacterRig,
  CharacterRigAnimator,
} from './characterRig';
import { CharacterSkinId, getCharacterTextureCache } from './characterTextures';
import { getGroundElevation, PlayZone, RENDER_LAYERS } from './constants';
import { QualityTier, setHierarchyLayer } from './layerBloomPass';
import { ELEMENTS, ElementType, ServantClass } from './loadout';
import { MaterialPalette, ResourceRegistry } from './materials';
import { FixedPointLightPool } from './pointLightPool';
import { EMOTE_LABELS, EmoteId, RemotePlayerState } from '../multiplayer/protocol';

interface RemoteAvatar {
  uid: string;
  group: THREE.Group;
  lightHex: number;
  trimMat: THREE.MeshStandardMaterial;
  bodyMat: THREE.MeshStandardMaterial;
  textureKey: string;
  skinId: CharacterSkinId;
  glowEnabled: boolean;
  rig: CharacterRig;
  animator: CharacterRigAnimator;
  servantClass: ServantClass;
  element: ElementType;
  username: string;
  level: number;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelTex: THREE.CanvasTexture;
  hitboxMesh: THREE.Mesh;
  localRegistry: ResourceRegistry;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetRotY: number;
  targetSpeed: number;
  targetDashing: boolean;
  lastEmoteSeq: number;
  activeEmote: EmoteId | null;
  emoteLabelTimer: number;
  hp: number;
  maxHp: number;
  inPvpMatch: boolean;
  hitFlashTimer: number;
}

/**
 * Mobile-optimized 3D manager for remote multiplayer characters in Kidapawan Plaza
 * and the opponent fighter inside the isolated 1v1 Floating Sky PvP Arena.
 */
export class RemotePlayerManager {
  public readonly root = new THREE.Group();
  private avatars = new Map<string, RemoteAvatar>();
  private hitboxes: THREE.Object3D[] = [];
  private sharedHitboxGeo = new THREE.CylinderGeometry(0.95, 0.95, 3.1, 8);
  private sharedHitboxMat = new THREE.MeshBasicMaterial({ visible: false });

  constructor(
    private readonly scene: THREE.Scene,
    private readonly palette: MaterialPalette,
    private readonly registry: ResourceRegistry,
    private qualityTier: QualityTier = 'high'
  ) {
    this.registry.trackGeo(this.sharedHitboxGeo);
    this.registry.trackMat(this.sharedHitboxMat);
    this.scene.add(this.root);
  }

  public setQualityTier(tier: QualityTier): void {
    if (this.qualityTier === tier) return;
    this.qualityTier = tier;
    for (const av of this.avatars.values()) {
      av.animator.setSecondaryBonesEnabled(tier !== 'low');
      const texCache = getCharacterTextureCache(av.localRegistry);
      const nextTex = texCache.acquireHeroSkin(av.servantClass, av.skinId, tier);
      if (av.textureKey === nextTex.key) {
        texCache.release(nextTex.key);
        continue;
      }
      const prevKey = av.textureKey;
      av.bodyMat.map = nextTex.albedoMap;
      av.bodyMat.normalMap = nextTex.normalMap;
      av.bodyMat.roughnessMap = nextTex.ormMap;
      av.bodyMat.metalnessMap = nextTex.ormMap;
      if (av.bodyMat.userData.surfaceMaskUniform) {
        av.bodyMat.userData.surfaceMaskUniform.value = nextTex.ormMap;
      }
      av.textureKey = nextTex.key;
      texCache.release(prevKey);
    }
  }

  public syncPlazaPlayers(
    players: RemotePlayerState[],
    selfUid: string | null,
    activeZone: PlayZone,
    pvpOpponentUid: string | null
  ): void {
    const visibleIds = new Set<string>();

    for (const p of players) {
      if (p.uid === selfUid) continue;
      if (activeZone === 'combat_zone') continue;
      if (activeZone === 'park_lobby' && p.status !== 'plaza') continue;
      if (activeZone === 'pvp_arena' && p.uid !== pvpOpponentUid) continue;

      visibleIds.add(p.uid);
      let av = this.avatars.get(p.uid);
      if (av && (av.servantClass !== p.servantClass || av.element !== p.element)) {
        this.removeAvatar(p.uid);
        av = undefined;
      }
      const glowEnabled = activeZone !== 'park_lobby';
      if (!av) {
        av = this.createAvatar(p, glowEnabled);
        this.avatars.set(p.uid, av);
        this.root.add(av.group);
        this.rebuildHitboxList();
      } else if (av.glowEnabled !== glowEnabled) {
        this.applyAvatarGlow(av, glowEnabled);
      }

      if (activeZone === 'park_lobby') {
        av.targetX = p.x;
        av.targetY = getGroundElevation(p.x, p.z);
        av.targetZ = p.z;
        av.targetRotY = p.rotY;
        av.targetSpeed = p.speed;
        av.targetDashing = p.isDashing;
        av.inPvpMatch = false;
      }

      const labelChanged =
        av.username !== p.username || av.level !== p.level || av.hp !== p.hp || av.maxHp !== p.maxHp;
      av.username = p.username;
      av.level = p.level;
      av.hp = p.hp;
      av.maxHp = p.maxHp;

      if (p.emote && p.emoteSeq !== av.lastEmoteSeq) {
        av.lastEmoteSeq = p.emoteSeq;
        av.activeEmote = p.emote;
        av.emoteLabelTimer = p.emote === 'sit' || p.emote === 'dance' ? 999 : 2.6;
        av.animator.playEmote(p.emote);
        this.redrawNameplate(av);
      } else if (labelChanged) {
        this.redrawNameplate(av);
      }
    }

    for (const uid of Array.from(this.avatars.keys())) {
      if (!visibleIds.has(uid)) {
        this.removeAvatar(uid);
      }
    }
  }

  public syncPvpOpponent(
    opponent: {
      uid: string;
      username: string;
      servantClass: ServantClass;
      element: ElementType;
      x: number;
      z: number;
      rotY: number;
      hp: number;
      maxHp: number;
      isDashing: boolean;
      animState: string;
    } | null
  ): void {
    if (!opponent) return;
    let av = this.avatars.get(opponent.uid);
    if (av && (av.servantClass !== opponent.servantClass || av.element !== opponent.element)) {
      this.removeAvatar(opponent.uid);
      av = undefined;
    }
    if (!av) {
      av = this.createAvatar({
        uid: opponent.uid,
        username: opponent.username,
        servantClass: opponent.servantClass,
        element: opponent.element,
        level: 1,
        x: opponent.x,
        y: 0,
        z: opponent.z,
        rotY: opponent.rotY,
        speed: 0,
        isDashing: opponent.isDashing,
        animState: 'idle',
        emote: null,
        emoteSeq: 0,
        hp: opponent.hp,
        maxHp: opponent.maxHp,
        status: 'in_pvp',
        pvpRating: 400,
        pvpWins: 0,
        pvpLosses: 0,
        partyId: null,
        equipment: {
          weaponName: '',
          weaponRarity: 1,
          weaponLevel: 1,
          artifactCount: 0,
          artifactSummary: [],
          atk: 80,
          hp: 1000,
          def: 30,
          critRate: 0.1,
        },
        online: true,
      }, true);
      this.avatars.set(opponent.uid, av);
      this.root.add(av.group);
      this.rebuildHitboxList();
    } else if (!av.glowEnabled) {
      this.applyAvatarGlow(av, true);
    }

    const dx = opponent.x - av.targetX;
    const dz = opponent.z - av.targetZ;
    const stepSpeed = Math.hypot(dx, dz) * 16;

    av.targetX = opponent.x;
    av.targetY = 0;
    av.targetZ = opponent.z;
    av.targetRotY = opponent.rotY;
    av.targetSpeed = Math.min(18, stepSpeed);
    av.targetDashing = opponent.isDashing;
    av.inPvpMatch = true;

    const hpChanged = av.hp !== opponent.hp || av.maxHp !== opponent.maxHp;
    av.hp = opponent.hp;
    av.maxHp = opponent.maxHp;
    if (hpChanged) this.redrawNameplate(av);
  }

  public triggerRemoteEmote(uid: string, emote: EmoteId, emoteSeq: number): void {
    const av = this.avatars.get(uid);
    if (!av || av.lastEmoteSeq === emoteSeq) return;
    av.lastEmoteSeq = emoteSeq;
    av.activeEmote = emote;
    av.emoteLabelTimer = emote === 'sit' || emote === 'dance' ? 999 : 2.6;
    av.animator.playEmote(emote);
    this.redrawNameplate(av);
  }

  public triggerRemoteCombatAnim(uid: string, kind: 'attack' | 'skill' | 'burst' | 'hit'): void {
    const av = this.avatars.get(uid);
    if (!av) return;
    if (kind === 'hit') {
      av.animator.playOneShot('HitReact', 0.22);
      av.hitFlashTimer = 0.16;
    } else if (kind === 'burst') {
      av.animator.playOneShot(CHARACTER_MOVESETS[av.servantClass].skills.skill2.animClip, 0.48);
    } else if (kind === 'skill') {
      av.animator.playOneShot(CHARACTER_MOVESETS[av.servantClass].skills.skill1.animClip, 0.36);
    } else {
      const ms = CHARACTER_MOVESETS[av.servantClass];
      av.animator.playOneShot(ms.steps[ms.lightRootStepId].animClip, 0.3);
    }
  }

  public getAvatarPosition(uid: string): THREE.Vector3 | null {
    return this.avatars.get(uid)?.group.position ?? null;
  }

  public clearAll(): void {
    for (const uid of Array.from(this.avatars.keys())) {
      this.removeAvatar(uid);
    }
  }

  public pickRemotePlayer(raycaster: THREE.Raycaster): string | null {
    if (this.hitboxes.length === 0) return null;
    const hits = raycaster.intersectObjects(this.hitboxes, false);
    if (hits.length === 0) return null;
    const uid = hits[0].object.userData?.remoteUid;
    return typeof uid === 'string' ? uid : null;
  }

  public update(dt: number): void {
    const posLerp = Math.min(1, dt * 13.5);
    const rotLerp = Math.min(1, dt * 15);

    for (const av of this.avatars.values()) {
      const pos = av.group.position;
      const dist = Math.hypot(av.targetX - pos.x, av.targetZ - pos.z);
      if (dist > 14) {
        pos.set(av.targetX, av.targetY, av.targetZ);
      } else {
        pos.x += (av.targetX - pos.x) * posLerp;
        pos.y += (av.targetY - pos.y) * posLerp;
        pos.z += (av.targetZ - pos.z) * posLerp;
      }

      // Shortest angular interpolation
      let dRot = av.targetRotY - av.group.rotation.y;
      while (dRot > Math.PI) dRot -= Math.PI * 2;
      while (dRot < -Math.PI) dRot += Math.PI * 2;
      av.group.rotation.y += dRot * rotLerp;

      if (av.emoteLabelTimer > 0 && av.emoteLabelTimer < 500) {
        av.emoteLabelTimer -= dt;
        if (av.emoteLabelTimer <= 0) {
          av.activeEmote = null;
          this.redrawNameplate(av);
        }
      }
      if (av.targetSpeed > 0.6 && av.activeEmote) {
        av.activeEmote = null;
        av.emoteLabelTimer = 0;
        av.animator.clearEmote();
        this.redrawNameplate(av);
      }

      const animSpeed = Math.max(av.targetSpeed, dist > 0.08 ? Math.min(14, dist * 7) : 0);
      av.animator.update(dt, animSpeed, av.targetDashing, dRot * rotLerp);

      if (av.hitFlashTimer > 0) {
        av.hitFlashTimer -= dt;
        const s = 1 + Math.max(0, av.hitFlashTimer) * 0.45;
        av.group.scale.set(s, 1 / Math.sqrt(s), s);
      } else {
        av.group.scale.set(1, 1, 1);
      }
    }
  }

  public submitGlowLights(pool: FixedPointLightPool): void {
    for (const av of this.avatars.values()) {
      if (!av.glowEnabled) continue;
      pool.submit(
        av.group.position.x,
        av.group.position.y + 1.45,
        av.group.position.z + 0.15,
        av.lightHex,
        24,
        12,
        2.0,
        1
      );
    }
  }

  private applyAvatarGlow(av: RemoteAvatar, enabled: boolean): void {
    av.glowEnabled = enabled;
    av.trimMat.emissiveIntensity = enabled ? 2.4 : 0;
  }

  private createAvatar(p: RemotePlayerState, glowEnabled: boolean): RemoteAvatar {
    const group = new THREE.Group();
    group.position.set(p.x, p.y, p.z);
    group.rotation.y = p.rotY;

    const localRegistry = new ResourceRegistry();

    const shadow = new THREE.Mesh(this.palette.shadowGeo, this.palette.contactShadowHero);
    shadow.position.y = 0.025;
    group.add(shadow);

    const rig = buildHumanoidRig(p.servantClass);
    const elemHex = ELEMENTS[p.element]?.hex ?? 0x38bdf8;

    const trimMat = localRegistry.trackMat(
      new THREE.MeshStandardMaterial({
        color: elemHex,
        emissive: elemHex,
        emissiveIntensity: glowEnabled ? 2.4 : 0,
        roughness: 0.2,
        metalness: 0.1,
      })
    );

    const built = buildServantClassMesh(
      p.servantClass,
      rig,
      this.palette,
      localRegistry,
      trimMat,
      'default',
      this.qualityTier
    );
    setHierarchyLayer(rig.root, RENDER_LAYERS.CHARACTERS);
    group.add(rig.root);

    // Invisible tap/click hitbox for Player Interaction Menu
    const hitboxMesh = new THREE.Mesh(this.sharedHitboxGeo, this.sharedHitboxMat);
    hitboxMesh.position.y = 1.65;
    hitboxMesh.userData.remoteUid = p.uid;
    group.add(hitboxMesh);

    // Floating crisp CanvasTexture nameplate sprite (username + Lv + optional emote/HP)
    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 320;
    labelCanvas.height = 84;
    const labelTex = localRegistry.trackTex(new THREE.CanvasTexture(labelCanvas));
    labelTex.colorSpace = THREE.SRGBColorSpace;
    const labelMat = localRegistry.trackMat(
      new THREE.SpriteMaterial({
        map: labelTex,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      })
    );
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.position.set(0, 3.65, 0);
    labelSprite.scale.set(3.9, 1.02, 1);
    labelSprite.renderOrder = 20;
    group.add(labelSprite);

    const animator = new CharacterRigAnimator(rig);
    animator.setSecondaryBonesEnabled(this.qualityTier !== 'low');

    const avatar: RemoteAvatar = {
      uid: p.uid,
      group,
      lightHex: elemHex,
      trimMat,
      bodyMat: built.bodyMat,
      textureKey: built.textureKey,
      skinId: built.skinId,
      glowEnabled,
      rig,
      animator,
      servantClass: p.servantClass,
      element: p.element,
      username: p.username,
      level: p.level,
      labelSprite,
      labelCanvas,
      labelTex,
      hitboxMesh,
      localRegistry,
      targetX: p.x,
      targetY: p.y,
      targetZ: p.z,
      targetRotY: p.rotY,
      targetSpeed: p.speed,
      targetDashing: p.isDashing,
      lastEmoteSeq: p.emoteSeq,
      activeEmote: p.emote,
      emoteLabelTimer: 0,
      hp: p.hp,
      maxHp: p.maxHp,
      inPvpMatch: p.status === 'in_pvp',
      hitFlashTimer: 0,
    };

    this.redrawNameplate(avatar);
    return avatar;
  }

  private redrawNameplate(av: RemoteAvatar): void {
    const ctx = av.labelCanvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 320, 84);

    // Emote pill above name if active
    if (av.activeEmote) {
      const label = EMOTE_LABELS[av.activeEmote] ?? av.activeEmote;
      ctx.fillStyle = 'rgba(245, 158, 11, 0.92)';
      this.roundRect(ctx, 98, 4, 124, 24, 10);
      ctx.fill();
      ctx.font = '700 13px system-ui, sans-serif';
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.fillText(`★ ${label.toUpperCase()}`, 160, 21);
    }

    // Username backdrop
    ctx.fillStyle = av.inPvpMatch ? 'rgba(69, 10, 10, 0.86)' : 'rgba(15, 23, 42, 0.78)';
    this.roundRect(ctx, 26, 32, 268, 30, 8);
    ctx.fill();
    ctx.strokeStyle = av.inPvpMatch ? 'rgba(251, 113, 133, 0.85)' : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.font = '700 16px system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    const text = av.inPvpMatch ? av.username : `Lv.${av.level} ${av.username}`;
    ctx.fillText(text.slice(0, 22), 160, 52);

    // HP bar during 1v1 PvP Sky Arena matches
    if (av.inPvpMatch) {
      const ratio = Math.max(0, Math.min(1, av.hp / Math.max(1, av.maxHp)));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      this.roundRect(ctx, 56, 66, 208, 11, 4);
      ctx.fill();
      ctx.fillStyle = ratio > 0.35 ? '#fb7185' : '#ef4444';
      this.roundRect(ctx, 58, 68, Math.round(204 * ratio), 7, 3);
      ctx.fill();
    }

    av.labelTex.needsUpdate = true;
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private removeAvatar(uid: string): void {
    const av = this.avatars.get(uid);
    if (!av) return;
    this.root.remove(av.group);
    av.localRegistry.disposeAll();
    this.avatars.delete(uid);
    this.rebuildHitboxList();
  }

  private rebuildHitboxList(): void {
    this.hitboxes = [];
    for (const av of this.avatars.values()) {
      this.hitboxes.push(av.hitboxMesh);
    }
  }

  public dispose(): void {
    this.clearAll();
    this.scene.remove(this.root);
  }
}
