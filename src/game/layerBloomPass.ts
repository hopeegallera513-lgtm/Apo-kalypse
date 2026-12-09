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
  private isSharedTarget: boolean;
  private readonly _savedClearColor = new THREE.Color();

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

  public override setSize(width: number, height: number): void {
    super.setSize(width, height);
    if (!this.isSharedTarget) {
      const resx = Math.max(16, Math.round(width / 2));
      const resy = Math.max(16, Math.round(height / 2));
      this.isolatedTarget.setSize(resx, resy);
    }
  }

  public updateSharedTargetSize(width: number, height: number): void {
    const resx = Math.max(16, Math.round(width / 2));
    const resy = Math.max(16, Math.round(height / 2));
    this.isolatedTarget.setSize(resx, resy);
  }

  public override render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
    _deltaTime: number,
    maskActive: boolean
  ): void {
    const oldAutoClear = renderer.autoClear;
    renderer.getClearColor(this._savedClearColor);
    const oldClearAlpha = renderer.getClearAlpha();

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

    // Restore camera layer mask, background, and fog immediately
    this.targetCamera.layers.mask = prevMask;
    this.targetScene.background = prevBg;
    this.targetScene.fog = prevFog;

    renderer.autoClear = false;
    if (maskActive) renderer.state.buffers.stencil.setTest(false);

    // 2. Extract bright areas from isolatedTarget into renderTargetBright
    const highPassUniforms = (this as any).highPassUniforms;
    highPassUniforms['tDiffuse'].value = this.isolatedTarget.texture;
    highPassUniforms['luminosityThreshold'].value = this.threshold;
    const fsQuad = (this as any)._fsQuad;
    fsQuad.material = this.materialHighPassFilter;

    renderer.setRenderTarget(this.renderTargetBright);
    renderer.clear();
    fsQuad.render(renderer);

    // 3. Blur all mips progressively
    let inputRenderTarget = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      fsQuad.material = this.separableBlurMaterials[i];
      this.separableBlurMaterials[i].uniforms['colorTexture'].value = inputRenderTarget.texture;
      this.separableBlurMaterials[i].uniforms['direction'].value = BLUR_DIR_X;
      renderer.setRenderTarget(this.renderTargetsHorizontal[i]);
      renderer.clear();
      fsQuad.render(renderer);

      this.separableBlurMaterials[i].uniforms['colorTexture'].value = this.renderTargetsHorizontal[i].texture;
      this.separableBlurMaterials[i].uniforms['direction'].value = BLUR_DIR_Y;
      renderer.setRenderTarget(this.renderTargetsVertical[i]);
      renderer.clear();
      fsQuad.render(renderer);

      inputRenderTarget = this.renderTargetsVertical[i];
    }

    // 4. Composite all mips
    fsQuad.material = this.compositeMaterial;
    this.compositeMaterial.uniforms['bloomStrength'].value = this.strength;
    this.compositeMaterial.uniforms['bloomRadius'].value = this.radius;
    this.compositeMaterial.uniforms['bloomTintColors'].value = this.bloomTintColors;

    renderer.setRenderTarget(this.renderTargetsHorizontal[0]);
    renderer.clear();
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
