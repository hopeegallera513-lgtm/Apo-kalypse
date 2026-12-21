import * as THREE from 'three';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

const BLUR_DIR_X = (UnrealBloomPass as any).BlurDirectionX || new THREE.Vector2(1.0, 0.0);
const BLUR_DIR_Y = (UnrealBloomPass as any).BlurDirectionY || new THREE.Vector2(0.0, 1.0);

/**
 * Recursively enables a rendering layer bit on an Object3D and all its descendants.
 */
export function setHierarchyLayer(root: THREE.Object3D, layerChannel: number): void {
  root.layers.enable(layerChannel);
  root.traverse((child) => {
    child.layers.enable(layerChannel);
  });
}

export type QualityTier = 'low' | 'medium' | 'high';

export interface LodConfig {
  tier: QualityTier;
  maxActiveFx: number;
  particleScale: number;
  shadowDistance: number;
}

export interface InstancingHook {
  updateInstanceMatrices(count: number): void;
  setLodLevel(tier: QualityTier): void;
}

export function getLodConfigForTier(tier: QualityTier): LodConfig {
  switch (tier) {
    case 'low':
      return { tier, maxActiveFx: 12, particleScale: 0.5, shadowDistance: 18 };
    case 'medium':
      return { tier, maxActiveFx: 24, particleScale: 0.75, shadowDistance: 28 };
    case 'high':
    default:
      return { tier, maxActiveFx: 36, particleScale: 1.0, shadowDistance: 42 };
  }
}

/**
 * Selective Layer Bloom Pass:
 * Decouples bloom kernels for different scene layers (e.g. wide soft character bloom vs
 * crisp high-energy attack FX bloom) without expensive full-scene traversals or material replacements.
 *
 * Utilizes WebGL camera layer filtering to render only matching objects into an isolated
 * half-resolution target, applies the Unreal high-pass luminosity filter, blurs across 5 progressive
 * mip levels, and blends additively into the main composer buffer.
 */
export class LayerBloomPass extends UnrealBloomPass {
  public layerChannel: number;
  public targetScene: THREE.Scene;
  public targetCamera: THREE.Camera;
  public isolatedTarget: THREE.WebGLRenderTarget;
  public qualityTier: QualityTier = 'high';
  public userEnabled = true;
  private isSharedTarget: boolean;
  private lastWidth: number;
  private lastHeight: number;
  private readonly _savedClearColor = new THREE.Color();
  private readonly baseBloomFactors: number[] = [1.0, 0.8, 0.6, 0.4, 0.2];

  constructor(
    resolution: THREE.Vector2,
    strength: number,
    radius: number,
    threshold: number,
    layerChannel: number,
    scene: THREE.Scene,
    camera: THREE.Camera,
    sharedTarget?: THREE.WebGLRenderTarget,
    plainWhite = false
  ) {
    super(resolution, strength, radius, threshold);
    this.layerChannel = layerChannel;
    this.targetScene = scene;
    this.targetCamera = camera;
    this.lastWidth = resolution.x;
    this.lastHeight = resolution.y;
    const factors = this.compositeMaterial.uniforms['bloomFactors']?.value;
    if (Array.isArray(factors)) {
      for (let i = 0; i < Math.min(factors.length, this.baseBloomFactors.length); i++) {
        this.baseBloomFactors[i] = factors[i];
      }
    }

    if (plainWhite) {
      this.materialHighPassFilter.fragmentShader = this.materialHighPassFilter.fragmentShader.replace(
        'gl_FragColor = mix( outputColor, texel, alpha );',
        `float peak = max( texel.r, max( texel.g, texel.b ) );
        vec4 whiteTexel = vec4( vec3( mix( v, peak, 0.45 ) ), texel.a );
        gl_FragColor = mix( outputColor, whiteTexel, alpha );`
      );
      this.materialHighPassFilter.needsUpdate = true;
    }

    if (sharedTarget) {
      this.isolatedTarget = sharedTarget;
      this.isSharedTarget = true;
    } else {
      const resx = Math.max(16, Math.round(resolution.x / 2));
      const resy = Math.max(16, Math.round(resolution.y / 2));
      this.isolatedTarget = new THREE.WebGLRenderTarget(resx, resy, {
        type: THREE.HalfFloatType,
        depthBuffer: true,
      });
      this.isolatedTarget.texture.generateMipmaps = false;
      this.isSharedTarget = false;
    }
  }

  public setUserEnabled(enabled: boolean): void {
    this.userEnabled = enabled;
    this.enabled = enabled && this.qualityTier !== 'low';
  }

  public setQualityTier(tier: QualityTier): void {
    this.qualityTier = tier;
    this.enabled = this.userEnabled && tier !== 'low';
    const factors = this.compositeMaterial.uniforms['bloomFactors']?.value;
    if (Array.isArray(factors)) {
      const activeMips = tier === 'medium' ? Math.min(3, this.nMips) : this.nMips;
      for (let i = 0; i < factors.length; i++) {
        factors[i] = i < activeMips ? (this.baseBloomFactors[i] ?? 0.2) : 0.0;
      }
    }
    if (!this.isSharedTarget && this.enabled) {
      const divisor = tier === 'medium' ? 4 : 2;
      const resx = Math.max(16, Math.round(this.lastWidth / divisor));
      const resy = Math.max(16, Math.round(this.lastHeight / divisor));
      if (this.isolatedTarget.width !== resx || this.isolatedTarget.height !== resy) {
        this.isolatedTarget.setSize(resx, resy);
      }
    }
  }

  public override setSize(width: number, height: number): void {
    this.lastWidth = width;
    this.lastHeight = height;
    if (this.qualityTier === 'low') {
      return;
    }
    super.setSize(width, height);
    if (!this.isSharedTarget) {
      const divisor = this.qualityTier === 'medium' ? 4 : 2;
      const resx = Math.max(16, Math.round(width / divisor));
      const resy = Math.max(16, Math.round(height / divisor));
      if (this.isolatedTarget.width !== resx || this.isolatedTarget.height !== resy) {
        this.isolatedTarget.setSize(resx, resy);
      }
    }
  }

  public updateSharedTargetSize(width: number, height: number): void {
    const divisor = this.qualityTier === 'medium' ? 4 : 2;
    const resx = Math.max(16, Math.round(width / divisor));
    const resy = Math.max(16, Math.round(height / divisor));
    if (this.isolatedTarget.width !== resx || this.isolatedTarget.height !== resy) {
      this.isolatedTarget.setSize(resx, resy);
    }
  }

  public override render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    _deltaTime: number,
    maskActive: boolean
  ): void {
    if (!this.enabled || !this.userEnabled || this.qualityTier === 'low' || this.strength <= 0.001) return;
    if (renderer.getContext().isContextLost()) return;

    const oldAutoClear = renderer.autoClear;
    const oldShadowAutoUpdate = renderer.shadowMap.autoUpdate;
    renderer.getClearColor(this._savedClearColor);
    const oldClearAlpha = renderer.getClearAlpha();

    // Prevent isolated bloom render from re-rendering the directional shadow map
    renderer.shadowMap.autoUpdate = false;

    // 1. Isolate the target layer into the half-res render target with black background
    const prevBg = this.targetScene.background;
    const prevFog = this.targetScene.fog;
    this.targetScene.background = null;
    this.targetScene.fog = null;

    const prevMask = this.targetCamera.layers.mask;
    this.targetCamera.layers.set(this.layerChannel);

    renderer.setRenderTarget(this.isolatedTarget);
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.render(this.targetScene, this.targetCamera);

    // Restore camera layer mask, background, fog, and shadow autoUpdate immediately
    this.targetCamera.layers.mask = prevMask;
    this.targetScene.background = prevBg;
    this.targetScene.fog = prevFog;
    renderer.shadowMap.autoUpdate = oldShadowAutoUpdate;

    renderer.autoClear = false;
    if (maskActive) renderer.state.buffers.stencil.setTest(false);

    // 2. Extract bright areas from isolatedTarget into renderTargetBright (opaque shader overwrites full buffer)
    const highPassUniforms = (this as any).highPassUniforms;
    highPassUniforms['tDiffuse'].value = this.isolatedTarget.texture;
    highPassUniforms['luminosityThreshold'].value = this.threshold;
    const fsQuad = (this as any)._fsQuad;
    fsQuad.material = this.materialHighPassFilter;

    renderer.setRenderTarget(this.renderTargetBright);
    fsQuad.render(renderer);

    // 3. Blur active mips progressively (unused mips remain zeroed via bloomFactors)
    let inputRenderTarget = this.renderTargetBright;
    const mipCount = this.qualityTier === 'medium' ? Math.min(3, this.nMips) : this.nMips;
    for (let i = 0; i < mipCount; i++) {
      fsQuad.material = this.separableBlurMaterials[i];
      this.separableBlurMaterials[i].uniforms['colorTexture'].value = inputRenderTarget.texture;
      this.separableBlurMaterials[i].uniforms['direction'].value = BLUR_DIR_X;
      renderer.setRenderTarget(this.renderTargetsHorizontal[i]);
      fsQuad.render(renderer);

      this.separableBlurMaterials[i].uniforms['colorTexture'].value = this.renderTargetsHorizontal[i].texture;
      this.separableBlurMaterials[i].uniforms['direction'].value = BLUR_DIR_Y;
      renderer.setRenderTarget(this.renderTargetsVertical[i]);
      fsQuad.render(renderer);

      inputRenderTarget = this.renderTargetsVertical[i];
    }

    // 4. Composite active mips
    fsQuad.material = this.compositeMaterial;
    this.compositeMaterial.uniforms['bloomStrength'].value = this.strength;
    this.compositeMaterial.uniforms['bloomRadius'].value = this.radius;
    this.compositeMaterial.uniforms['bloomTintColors'].value = this.bloomTintColors;

    renderer.setRenderTarget(this.renderTargetsHorizontal[0]);
    fsQuad.render(renderer);

    // 5. Blend additively over the main readBuffer
    fsQuad.material = this.blendMaterial;
    (this as any).copyUniforms['tDiffuse'].value = this.renderTargetsHorizontal[0].texture;

    if (maskActive) renderer.state.buffers.stencil.setTest(true);

    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      fsQuad.render(renderer);
    } else {
      renderer.setRenderTarget(readBuffer);
      fsQuad.render(renderer);
    }

    // Restore renderer clear state
    renderer.setClearColor(this._savedClearColor, oldClearAlpha);
    renderer.autoClear = oldAutoClear;
  }

  public override dispose(): void {
    super.dispose();
    if (!this.isSharedTarget) {
      this.isolatedTarget.dispose();
    }
  }
}
