// @ts-nocheck
import { Camera } from '@babylonjs/core/Cameras/camera';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scalar } from '@babylonjs/core/Maths/math.scalar';
import { ISO_OFFSET_VEC, ORTHO_SIZE } from './constants';

export interface CameraUpdateParams {
  target: { x: number; y: number; z: number };
  lookAhead?: { x: number; z: number };
  dt: number;
}

export interface CameraUpdateResult {
  camX: number;
  camY: number;
  camZ: number;
}

export class CameraController {
  public readonly camera: FreeCamera;
  public readonly target = new Vector3(0, 0, 0);

  public baseZoom = 3.35;
  private _zoom = 3.35;
  public trauma = 0;
  public zoomPunch = 0;
  public shakeStrength = 1;
  public reducedMotion = false;

  private traumaTime = 0;
  private readonly isoOffset = new Vector3(
    ISO_OFFSET_VEC.x,
    ISO_OFFSET_VEC.y,
    ISO_OFFSET_VEC.z
  );
  private readonly lookAheadCur = new Vector3();
  private readonly lookAheadGoal = new Vector3();
  private readonly desiredTarget = new Vector3();
  private readonly punchOffset = new Vector3();
  private readonly punchVel = new Vector3();
  private readonly lookTargetScratch = new Vector3();
  private currentAspect = 16 / 9;

  constructor(
    width: number,
    height: number,
    initialTarget: { x: number; y: number; z: number },
    initialZoom = 3.35
  ) {
    this.currentAspect = Math.max(1, width) / Math.max(1, height);
    this.baseZoom = initialZoom;
    this._zoom = initialZoom;

    this.target.set(initialTarget.x, initialTarget.y, initialTarget.z);

    this.camera = new FreeCamera('isoOrthoCamera', new Vector3(0, 0, 0), null as any);
    this.camera.mode = Camera.ORTHOGRAPHIC_CAMERA;
    this.camera.minZ = 0.1;
    this.camera.maxZ = 460;
    this.updateOrthoProjection();

    const camPos = this.target.clone().add(this.isoOffset);
    this.camera.position.copy(camPos);
    this.camera.setTarget(this.target);
  }

  public get zoom(): number {
    return this._zoom;
  }

  public set zoom(val: number) {
    this._zoom = val;
    this.updateOrthoProjection();
  }

  private updateOrthoProjection(): void {
    const halfU = (ORTHO_SIZE * this.currentAspect) / this._zoom;
    const halfV = ORTHO_SIZE / this._zoom;
    this.camera.orthoLeft = -halfU;
    this.camera.orthoRight = halfU;
    this.camera.orthoTop = halfV;
    this.camera.orthoBottom = -halfV;
  }

  public resize(width: number, height: number): void {
    this.currentAspect = Math.max(1, width) / Math.max(1, height);
    this.updateOrthoProjection();
  }

  public setTarget(x: number, y: number, z: number): void {
    this.target.set(x, y, z);
  }

  public addTrauma(amount: number): void {
    if (this.reducedMotion) return;
    this.trauma = Scalar.Clamp(this.trauma + amount * this.shakeStrength, 0, 1.0);
  }

  public addZoomPunch(amount: number): void {
    if (this.reducedMotion) return;
    this.zoomPunch = Scalar.Clamp(this.zoomPunch + amount * this.shakeStrength, -0.6, 0.6);
  }

  public addDirectionalPunch(dirX: number, dirZ: number, amount: number): void {
    if (this.reducedMotion) return;
    this.punchVel.x += dirX * amount * 1.8 * this.shakeStrength;
    this.punchVel.z += dirZ * amount * 1.8 * this.shakeStrength;
  }

  public resetEffects(): void {
    this.trauma = 0;
    this.zoomPunch = 0;
    this.punchOffset.set(0, 0, 0);
    this.punchVel.set(0, 0, 0);
  }

  public resetZoom(): number {
    this._zoom = this.baseZoom;
    this.updateOrthoProjection();
    return this._zoom;
  }

  public toggleZoom(): number {
    const steps = [this.baseZoom, this.baseZoom * 0.78, this.baseZoom * 1.22];
    const idx = steps.findIndex((s) => Math.abs(s - this._zoom) < 0.05);
    this._zoom = steps[(idx + 1) % steps.length];
    this.updateOrthoProjection();
    return this._zoom;
  }

  public setZoom(targetZoom: number): number {
    this._zoom = Scalar.Clamp(targetZoom, 1.2, 8.0);
    this.updateOrthoProjection();
    return this._zoom;
  }

  public update(params: CameraUpdateParams): CameraUpdateResult {
    const { target, lookAhead, dt } = params;

    this.desiredTarget.set(target.x, target.y, target.z);
    this.target.lerpInPlace(this.desiredTarget, Scalar.Clamp(dt * 12.0, 0, 1));

    if (lookAhead) {
      this.lookAheadGoal.set(lookAhead.x * 2.2, 0, lookAhead.z * 2.2);
    } else {
      this.lookAheadGoal.set(0, 0, 0);
    }
    this.lookAheadCur.lerpInPlace(this.lookAheadGoal, Scalar.Clamp(dt * 6.0, 0, 1));

    this.punchVel.scaleInPlace(Math.max(0, 1 - dt * 14.0));
    this.punchOffset.addInPlace(this.punchVel.scale(dt));
    this.punchOffset.scaleInPlace(Math.max(0, 1 - dt * 10.0));

    if (this.trauma > 0) {
      this.traumaTime += dt * 38.0;
      this.trauma = Math.max(0, this.trauma - dt * 1.65);
    }

    const shakeFactor = this.trauma * this.trauma;
    const shakeX = Math.sin(this.traumaTime * 1.7) * shakeFactor * 0.45;
    const shakeY = Math.cos(this.traumaTime * 2.1) * shakeFactor * 0.45;
    const shakeZ = Math.sin(this.traumaTime * 1.3) * shakeFactor * 0.35;

    this.zoomPunch *= Math.max(0, 1 - dt * 8.0);
    const effectiveZoom = Scalar.Clamp(this._zoom + this.zoomPunch, 1.0, 9.0);
    if (Math.abs(effectiveZoom - this._zoom) > 0.001) {
      const halfU = (ORTHO_SIZE * this.currentAspect) / effectiveZoom;
      const halfV = ORTHO_SIZE / effectiveZoom;
      this.camera.orthoLeft = -halfU;
      this.camera.orthoRight = halfU;
      this.camera.orthoTop = halfV;
      this.camera.orthoBottom = -halfV;
    }

    this.lookTargetScratch.copy(this.target).add(this.lookAheadCur);
    const finalCamPos = this.lookTargetScratch.clone()
      .add(this.isoOffset)
      .add(new Vector3(shakeX + this.punchOffset.x, shakeY, shakeZ + this.punchOffset.z));

    this.camera.position.copy(finalCamPos);
    this.camera.setTarget(this.lookTargetScratch);

    return {
      camX: finalCamPos.x,
      camY: finalCamPos.y,
      camZ: finalCamPos.z,
    };
  }
}
