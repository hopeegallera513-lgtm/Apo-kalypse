import * as THREE from 'three';
import { dampVector3 } from './math/cameraMath';
import {
  CAMERA_LOOKAHEAD_DIST,
  CAMERA_TRAUMA_DECAY,
  DEFAULT_GAMEPLAY_ZOOM,
  GamePhase,
  ISO_OFFSET_VEC,
  MAX_ZOOM,
  MIN_ZOOM,
  ORTHO_SIZE,
} from './constants';

export interface CameraUpdateParams {
  dt: number;
  elapsed: number;
  phase: GamePhase;
  titleViewMode: 'hero' | 'map';
  titleMapPan: { x: number; z: number };
  titleHeroTarget: { x: number; y: number; z: number };
  titleHeroCamBlend: number;
  characterFocus: boolean;
  menuTab?: string | null;
  menuOrbitBlend: number;
  menuOrbitAngle: number;
  startCameraPullTimer: number;
  playerPosition: THREE.Vector3;
  playerRotationY: number;
  playerDashing: boolean;
  moveDir: { x: number; z: number };
  facing: { x: number; z: number };
}

export interface CameraUpdateResult {
  startCameraPullTimer: number;
}

export class CameraController {
  public readonly camera: THREE.OrthographicCamera;
  public readonly target = new THREE.Vector3();

  public baseZoom = DEFAULT_GAMEPLAY_ZOOM;
  public trauma = 0;
  public zoomPunch = 0;
  public shakeStrength = 1;
  public reducedMotion = false;

  private traumaTime = 0;
  private traumaRoll = 0;
  private readonly isoOffset = new THREE.Vector3(
    ISO_OFFSET_VEC.x,
    ISO_OFFSET_VEC.y,
    ISO_OFFSET_VEC.z
  );
  private readonly lookAheadCur = new THREE.Vector3();
  private readonly lookAheadGoal = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private readonly punchOffset = new THREE.Vector3();
  private readonly punchVel = new THREE.Vector3();
  private readonly lookTargetScratch = new THREE.Vector3();

  constructor(
    width: number,
    height: number,
    initialTarget: { x: number; y: number; z: number },
    initialZoom = 3.35
  ) {
    const aspect = Math.max(1, width) / Math.max(1, height);
    this.camera = new THREE.OrthographicCamera(
      -ORTHO_SIZE * aspect,
      ORTHO_SIZE * aspect,
      ORTHO_SIZE,
      -ORTHO_SIZE,
      0.1,
      460
    );
    this.camera.zoom = initialZoom;
    this.target.set(initialTarget.x, initialTarget.y, initialTarget.z);
    this.camera.position.set(
      this.target.x + this.isoOffset.x,
      this.target.y + this.isoOffset.y * 0.56,
      this.target.z + this.isoOffset.z
    );
    this.camera.lookAt(this.target);
    this.camera.updateProjectionMatrix();
  }

  public resize(width: number, height: number): void {
    const aspect = Math.max(1, width) / Math.max(1, height);
    this.camera.left = -ORTHO_SIZE * aspect;
    this.camera.right = ORTHO_SIZE * aspect;
    this.camera.top = ORTHO_SIZE;
    this.camera.bottom = -ORTHO_SIZE;
    this.camera.updateProjectionMatrix();
  }

  public setTarget(x: number, y: number, z: number): void {
    this.target.set(x, y, z);
  }

  public setZoom(zoom: number): number {
    const nextZoom = THREE.MathUtils.clamp(zoom, MIN_ZOOM, MAX_ZOOM);
    this.baseZoom = nextZoom;
    this.zoomPunch = 0;
    this.camera.zoom = nextZoom;
    this.camera.updateProjectionMatrix();
    return nextZoom;
  }

  public resetZoom(): number {
    return this.setZoom(DEFAULT_GAMEPLAY_ZOOM);
  }

  public toggleZoom(): number {
    const presets = [DEFAULT_GAMEPLAY_ZOOM, 1.22, 2.15];
    let nearestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < presets.length; i++) {
      const d = Math.abs(this.baseZoom - presets[i]);
      if (d < bestDist) {
        bestDist = d;
        nearestIdx = i;
      }
    }
    return this.setZoom(presets[(nearestIdx + 1) % presets.length]);
  }

  public setZoomInstant(zoom: number): void {
    this.camera.zoom = zoom;
    this.camera.updateProjectionMatrix();
  }

  public addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  public addZoomPunch(amount: number): void {
    if (!this.reducedMotion) {
      this.zoomPunch = Math.max(this.zoomPunch, amount);
    }
  }

  public addDirectionalPunch(dx: number, dz: number, strength: number): void {
    if (this.reducedMotion || strength <= 0) return;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) return;
    const nx = dx / len;
    const nz = dz / len;
    const impulse = Math.min(1.4, strength) * this.shakeStrength;
    this.punchVel.x = THREE.MathUtils.clamp(this.punchVel.x + nx * impulse * 9.5, -14, 14);
    this.punchVel.z = THREE.MathUtils.clamp(this.punchVel.z + nz * impulse * 9.5, -14, 14);
    this.punchOffset.x = THREE.MathUtils.clamp(this.punchOffset.x + nx * impulse * 0.16, -0.9, 0.9);
    this.punchOffset.z = THREE.MathUtils.clamp(this.punchOffset.z + nz * impulse * 0.16, -0.9, 0.9);
  }

  public resetEffects(): void {
    this.trauma = 0;
    this.zoomPunch = 0;
    this.traumaRoll = 0;
    this.punchOffset.set(0, 0, 0);
    this.punchVel.set(0, 0, 0);
  }

  public update(params: CameraUpdateParams): CameraUpdateResult {
    const { dt, elapsed, phase } = params;
    let startCameraPullTimer = params.startCameraPullTimer;

    // Tab-specific portrait framing (zoom & chest/eye look height) for Character Menu
    const menuTab = params.menuTab;
    let portraitZoom = 7.4;
    let portraitLookY = 1.15;
    if (menuTab === 'bag' || menuTab === 'weapon') {
      portraitZoom = 8.9;
      portraitLookY = 1.28;
    } else if (menuTab === 'artifacts' || menuTab === 'runes') {
      portraitZoom = 10.6;
      portraitLookY = 1.48;
    } else if (menuTab === 'skills' || menuTab === 'settings' || menuTab === 'items') {
      portraitZoom = 7.6;
      portraitLookY = 1.18;
    }

    if (phase === 'title') {
      const heroMode = params.titleViewMode === 'hero';
      const targetTitleZoom = heroMode
        ? 3.35
        : THREE.MathUtils.clamp(this.baseZoom * 0.48, MIN_ZOOM, MAX_ZOOM);
      const nextTitleZoom = THREE.MathUtils.damp(this.camera.zoom, targetTitleZoom, 7.5, dt);
      if (Math.abs(this.camera.zoom - nextTitleZoom) > 0.0005) {
        this.camera.zoom = nextTitleZoom;
        this.camera.updateProjectionMatrix();
      }
    } else if (params.characterFocus || params.menuOrbitBlend > 0.002) {
      const targetMenuZoom = params.characterFocus ? portraitZoom : this.baseZoom;
      const zoomLambda = this.reducedMotion ? 30 : 8.5;
      const nextMenuZoom = THREE.MathUtils.damp(this.camera.zoom, targetMenuZoom, zoomLambda, dt);
      if (Math.abs(this.camera.zoom - nextMenuZoom) > 0.0005) {
        this.camera.zoom = nextMenuZoom;
        this.camera.updateProjectionMatrix();
      }
    } else if (startCameraPullTimer > 0) {
      startCameraPullTimer = Math.max(0, startCameraPullTimer - dt);
      const pulledZoom = THREE.MathUtils.damp(this.camera.zoom, this.baseZoom, 4.2, dt);
      if (Math.abs(this.camera.zoom - pulledZoom) > 0.0005) {
        this.camera.zoom = pulledZoom;
        this.camera.updateProjectionMatrix();
      } else {
        this.camera.zoom = this.baseZoom;
        this.camera.updateProjectionMatrix();
        startCameraPullTimer = 0;
      }
    } else if (this.zoomPunch > 0.001) {
      // Dynamic zoom punch recovery (real-time exponential decay)
      this.zoomPunch *= Math.exp(-9 * dt);
      const effZoom = THREE.MathUtils.clamp(
        this.baseZoom + (this.reducedMotion ? 0 : this.zoomPunch),
        MIN_ZOOM,
        MAX_ZOOM + 0.2
      );
      if (Math.abs(this.camera.zoom - effZoom) > 0.0005) {
        this.camera.zoom = effZoom;
        this.camera.updateProjectionMatrix();
      }
    } else if (this.zoomPunch !== 0) {
      this.zoomPunch = 0;
      if (this.camera.zoom !== this.baseZoom) {
        this.camera.zoom = this.baseZoom;
        this.camera.updateProjectionMatrix();
      }
    }

    // Static front-facing portrait basis (no continuous orbit/rotation around character)
    const frontYaw = params.playerRotationY;
    const fwdX = Math.sin(frontYaw);
    const fwdZ = Math.cos(frontYaw);
    // Horizontal screen-right vector when looking from character.position + fwd*dist toward character
    const camRightX = fwdZ;
    const camRightZ = -fwdX;

    if (phase === 'title') {
      if (params.titleViewMode === 'hero') {
        this.desiredTarget.set(
          params.titleHeroTarget.x,
          params.titleHeroTarget.y,
          params.titleHeroTarget.z
        );
      } else {
        this.desiredTarget.set(
          params.titleMapPan.x + Math.sin(elapsed * 0.16) * 14,
          0.8,
          params.titleMapPan.z + Math.cos(elapsed * 0.16) * 12
        );
      }
      dampVector3(this.target, this.desiredTarget, 8.5, dt);
    } else if (params.characterFocus) {
      // Shift lookAt slightly right in screen space so hero stands cleanly between left tabs & right panel
      const visibleWorldW = (this.camera.right - this.camera.left) / Math.max(0.5, this.camera.zoom);
      const rightOffset = visibleWorldW * 0.115;
      this.desiredTarget.set(
        params.playerPosition.x + camRightX * rightOffset,
        params.playerPosition.y + portraitLookY,
        params.playerPosition.z + camRightZ * rightOffset
      );
      dampVector3(this.target, this.desiredTarget, this.reducedMotion ? 30 : 8.5, dt);
    } else {
      // Exponential smoothed velocity + locked-target look-ahead (camera-systems Pattern 2 & 3)
      if (this.reducedMotion || params.playerDashing) {
        this.lookAheadGoal.set(0, 0, 0);
      } else {
        this.lookAheadGoal.set(
          params.moveDir.x * CAMERA_LOOKAHEAD_DIST * 0.65 +
            params.facing.x * CAMERA_LOOKAHEAD_DIST * 0.35,
          0,
          params.moveDir.z * CAMERA_LOOKAHEAD_DIST * 0.65 +
            params.facing.z * CAMERA_LOOKAHEAD_DIST * 0.35
        );
      }
      dampVector3(this.lookAheadCur, this.lookAheadGoal, 5.5, dt);
      this.desiredTarget.copy(params.playerPosition).add(this.lookAheadCur);
      dampVector3(this.target, this.desiredTarget, 8.5, dt);
    }

    if (this.reducedMotion) {
      this.punchOffset.set(0, 0, 0);
      this.punchVel.set(0, 0, 0);
      this.traumaRoll = 0;
    } else if (
      this.punchOffset.lengthSq() > 1e-8 ||
      this.punchVel.lengthSq() > 1e-8
    ) {
      const clampedDt = Math.min(0.05, Math.max(0.0001, dt));
      const subDt = clampedDt * 0.5;
      const stiffness = 190;
      const damping = 22;
      for (let s = 0; s < 2; s++) {
        const ax = -this.punchOffset.x * stiffness - this.punchVel.x * damping;
        const az = -this.punchOffset.z * stiffness - this.punchVel.z * damping;
        this.punchVel.x += ax * subDt;
        this.punchVel.z += az * subDt;
        this.punchOffset.x += this.punchVel.x * subDt;
        this.punchOffset.z += this.punchVel.z * subDt;
      }
      if (this.punchOffset.lengthSq() < 1e-8 && this.punchVel.lengthSq() < 1e-6) {
        this.punchOffset.set(0, 0, 0);
        this.punchVel.set(0, 0, 0);
      }
    }

    if (params.menuOrbitBlend > 0.001 && phase !== 'title') {
      // Static front-facing portrait offset at chest/eye height (gentle downward portrait pitch)
      const portraitHorizDist = 11.5;
      const portraitOffsetY = 1.85;
      const orbX = fwdX * portraitHorizDist;
      const orbZ = fwdZ * portraitHorizDist;
      const ox = THREE.MathUtils.lerp(this.isoOffset.x, orbX, params.menuOrbitBlend);
      const oy = THREE.MathUtils.lerp(this.isoOffset.y, portraitOffsetY, params.menuOrbitBlend);
      const oz = THREE.MathUtils.lerp(this.isoOffset.z, orbZ, params.menuOrbitBlend);
      this.camera.position.set(this.target.x + ox, this.target.y + oy, this.target.z + oz);
    } else {
      const camY = THREE.MathUtils.lerp(
        this.isoOffset.y,
        this.isoOffset.y * 0.56,
        params.titleHeroCamBlend
      );
      this.camera.position.set(
        this.target.x + this.isoOffset.x + this.punchOffset.x,
        this.target.y + camY,
        this.target.z + this.isoOffset.z + this.punchOffset.z
      );
    }

    // Decaying trauma^2 multi-sine shake in real dt (game-feel Pattern 1)
    if (this.trauma > 0.001) {
      this.trauma = Math.max(0, this.trauma - CAMERA_TRAUMA_DECAY * dt);
      this.traumaTime += dt * 32;
      if (!this.reducedMotion) {
        const shake = this.trauma * this.trauma * this.shakeStrength * 1.45;
        this.camera.position.x += Math.sin(this.traumaTime * 1.7) * shake;
        this.camera.position.y += Math.sin(this.traumaTime * 2.3) * shake * 0.55;
        this.camera.position.z += Math.cos(this.traumaTime * 1.3) * shake;
      }
    } else {
      this.trauma = 0;
    }

    this.lookTargetScratch.set(
      this.target.x + this.punchOffset.x * 0.85,
      this.target.y,
      this.target.z + this.punchOffset.z * 0.85
    );
    this.camera.lookAt(this.lookTargetScratch);
    if (!this.reducedMotion && phase === 'playing' && !params.characterFocus && this.trauma > 0.001) {
      this.traumaRoll = Math.sin(this.traumaTime * 2.9) * this.trauma * this.trauma * this.shakeStrength * 0.018;
      this.camera.rotateZ(this.traumaRoll);
    } else {
      this.traumaRoll = 0;
    }
    this.camera.updateMatrixWorld();

    return { startCameraPullTimer };
  }
}
