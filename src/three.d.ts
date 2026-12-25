declare module 'three' {
  export class Vector2 {
    constructor(x?: number, y?: number);
    x: number;
    y: number;
    set(x: number, y: number): this;
    copy(v: any): this;
    clone(): Vector2;
    add(v: any): this;
    sub(v: any): this;
    multiplyScalar(s: number): this;
    length(): number;
    normalize(): this;
    dot(v: any): number;
    static BlurDirectionX: Vector2;
    static BlurDirectionY: Vector2;
  }

  export class Vector3 {
    constructor(x?: number, y?: number, z?: number);
    x: number;
    y: number;
    z: number;
    set(x: number, y: number, z: number): this;
    setScalar(s: number): this;
    copy(v: any): this;
    clone(): Vector3;
    add(v: any): this;
    sub(v: any): this;
    multiplyScalar(s: number): this;
    length(): number;
    lengthSq(): number;
    normalize(): this;
    dot(v: any): number;
    cross(v: any): this;
    crossVectors(a: any, b: any): this;
    distanceTo(v: any): number;
    lerp(v: any, alpha: number): this;
    applyMatrix4(m: any): this;
    setFromMatrixPosition(m: any): this;
    setFromMatrixScale(m: any): this;
  }

  export class Vector4 {
    constructor(x?: number, y?: number, z?: number, w?: number);
    x: number;
    y: number;
    z: number;
    w: number;
    set(x: number, y: number, z: number, w: number): this;
    clone(): Vector4;
  }

  export class Matrix4 {
    elements: Float32Array;
    identity(): this;
    copy(m: any): this;
    clone(): Matrix4;
    multiply(m: any): this;
    invert(): this;
    makeRotationX(t: number): this;
    makeRotationY(t: number): this;
    makeRotationZ(t: number): this;
    makeTranslation(x: number, y: number, z: number): this;
    compose(position: Vector3, quaternion: Quaternion, scale: Vector3): this;
  }

  export class Color {
    r: number;
    g: number;
    b: number;
    constructor(r?: any, g?: number, b?: number);
    setHex(h: number): this;
    setStyle(s: string): this;
    set(c: any): this;
    copy(c: Color): this;
    clone(): Color;
    getHex(): number;
    getHSL(target: { h: number; s: number; l: number }): { h: number; s: number; l: number };
    setHSL(h: number, s: number, l: number): this;
    lerp(c: Color, alpha: number): this;
  }

  export class Quaternion {
    x: number;
    y: number;
    z: number;
    w: number;
    constructor(x?: number, y?: number, z?: number, w?: number);
    set(x: number, y: number, z: number, w: number): this;
    identity(): this;
    copy(q: any): this;
    clone(): Quaternion;
    slerp(q: any, t: number): this;
    setFromEuler(e: any): this;
    setFromAxisAngle(a: any, angle: number): this;
    setFromUnitVectors(vFrom: Vector3, vTo: Vector3): this;
    multiply(q: any): this;
    invert(): this;
    static Identity(): Quaternion;
  }

  export class Euler {
    x: number;
    y: number;
    z: number;
    order: string;
    constructor(x?: number, y?: number, z?: number, order?: string);
    set(x: number, y: number, z: number, order?: string): this;
    copy(e: any): this;
    clone(): Euler;
    setFromQuaternion(q: any): this;
  }

  export class Object3D {
    position: Vector3;
    rotation: Euler;
    scale: Vector3;
    quaternion: Quaternion;
    parent: Object3D | null;
    children: Object3D[];
    visible: boolean;
    name: string;
    castShadow: boolean;
    receiveShadow: boolean;
    renderOrder: number;
    isMesh: boolean;
    frustumCulled: boolean;
    matrix: Matrix4;
    matrixWorld: Matrix4;
    layers: Layers;
    userData: Record<string, any>;
    add(obj: Object3D): this;
    remove(obj: Object3D): this;
    traverse(cb: (obj: Object3D) => void): this;
    lookAt(...args: any[]): void;
    updateMatrix(): void;
    updateMatrixWorld(force?: boolean): void;
  }

  export class Group extends Object3D {}
  export class Mesh extends Object3D {
    geometry: any;
    material: any;
    constructor(geometry?: any, material?: any);
  }
  export class SkinnedMesh extends Mesh {
    isSkinnedMesh: boolean;
    bind(skeleton: Skeleton, matrix?: Matrix4): void;
  }
  export class InstancedMesh extends Mesh {
    count: number;
    instanceMatrix: any;
    instanceColor: any;
    constructor(geometry?: any, material?: any, count?: number);
    setMatrixAt(index: number, matrix: Matrix4): void;
    getMatrixAt(index: number, matrix: Matrix4): void;
    setColorAt(index: number, color: Color): void;
    computeBoundingSphere(): void;
  }
  export class Points extends Mesh {}
  export class Sprite extends Object3D {
    material: any;
    constructor(material?: any);
  }

  export class Scene extends Object3D {
    background: any;
    fog: any;
  }

  export class Camera extends Object3D {
    matrixWorldInverse: Matrix4;
    projectionMatrix: Matrix4;
    projectionMatrixInverse: Matrix4;
    updateProjectionMatrix(): void;
  }

  export class PerspectiveCamera extends Camera {
    fov: number;
    aspect: number;
    near: number;
    far: number;
    constructor(fov?: number, aspect?: number, near?: number, far?: number);
  }

  export class OrthographicCamera extends Camera {
    left: number;
    right: number;
    top: number;
    bottom: number;
    near: number;
    far: number;
    constructor(l?: number, r?: number, t?: number, b?: number, near?: number, far?: number);
  }

  export class WebGLRenderer {
    domElement: HTMLCanvasElement;
    info: any;
    shadowMap: any;
    outputColorSpace: string;
    toneMapping: number;
    toneMappingExposure: number;
    autoClear: boolean;
    state: any;
    constructor(params?: any);
    setSize(w: number, h: number, updateStyle?: boolean): void;
    setPixelRatio(r: number): void;
    getPixelRatio(): number;
    setRenderTarget(target: any): void;
    getClearColor(target: Color): Color;
    getClearAlpha(): number;
    clear(): void;
    render(scene: any, camera: any): void;
    dispose(): void;
    setClearColor(c: any, a?: number): void;
    getContext(): any;
    capabilities: any;
  }

  export class WebGLRenderTarget {
    texture: any;
    depthTexture: any;
    width: number;
    height: number;
    constructor(w?: number, h?: number, options?: any);
    setSize(w: number, h: number): void;
    dispose(): void;
  }

  export class BufferGeometry {
    attributes: Record<string, any>;
    index: any;
    boundingBox: any;
    boundingSphere: any;
    setAttribute(name: string, attr: any): this;
    getAttribute(name: string): any;
    deleteAttribute(name: string): this;
    setIndex(idx: any): this;
    setDrawRange(start: number, count: number): void;
    toNonIndexed(): this;
    dispose(): void;
    computeVertexNormals(): void;
    computeTangents(): void;
    computeBoundingBox(): void;
    computeBoundingSphere(): void;
    translate(x: number, y: number, z: number): this;
    rotateX(angle: number): this;
    rotateY(angle: number): this;
    rotateZ(angle: number): this;
    scale(x: number, y: number, z: number): this;
  }

  export class BufferAttribute {
    array: ArrayBufferView;
    itemSize: number;
    normalized: boolean;
    needsUpdate: boolean;
    count: number;
    constructor(array: ArrayBufferView, itemSize: number, normalized?: boolean);
    setUsage(usage: number): this;
    getX(index: number): number;
    getY(index: number): number;
    getZ(index: number): number;
    getW(index: number): number;
  }

  export class InstancedBufferAttribute extends BufferAttribute {}
  export class Float32BufferAttribute extends BufferAttribute {
    constructor(array: any, itemSize: number, normalized?: boolean);
  }
  export class Uint16BufferAttribute extends BufferAttribute {
    constructor(array: any, itemSize: number, normalized?: boolean);
  }

  export class BoxGeometry extends BufferGeometry {
    constructor(w?: number, h?: number, d?: number, ws?: number, hs?: number, ds?: number);
  }
  export class SphereGeometry extends BufferGeometry {
    constructor(r?: number, ws?: number, hs?: number);
  }
  export class CylinderGeometry extends BufferGeometry {
    constructor(rt?: number, rb?: number, h?: number, rs?: number, hs?: number, open?: boolean);
  }
  export class PlaneGeometry extends BufferGeometry {
    constructor(w?: number, h?: number, ws?: number, hs?: number);
  }
  export class RingGeometry extends BufferGeometry {
    constructor(inner?: number, outer?: number, thetaSegments?: number);
  }
  export class ConeGeometry extends CylinderGeometry {
    constructor(r?: number, h?: number, rs?: number);
  }
  export class CapsuleGeometry extends BufferGeometry {
    constructor(radius?: number, length?: number, capSubdivisions?: number, radialSegments?: number);
  }
  export class DodecahedronGeometry extends BufferGeometry {
    constructor(radius?: number, detail?: number);
  }
  export class OctahedronGeometry extends BufferGeometry {
    constructor(radius?: number, detail?: number);
  }
  export class CircleGeometry extends BufferGeometry {
    constructor(radius?: number, segments?: number);
  }
  export class ExtrudeGeometry extends BufferGeometry {
    constructor(shapes?: any, options?: any);
  }
  export class TorusGeometry extends BufferGeometry {
    constructor(radius?: number, tube?: number, radialSegments?: number, tubularSegments?: number, arc?: number);
  }
  export class TubeGeometry extends BufferGeometry {
    constructor(path?: any, tubularSegments?: number, radius?: number, radialSegments?: number, closed?: boolean);
  }
  export class LatheGeometry extends BufferGeometry {
    constructor(points?: any[], segments?: number, phiStart?: number, phiLength?: number);
  }
  export class CatmullRomCurve3 {
    points: any[];
    constructor(points?: any[]);
  }
  export class Shape {
    constructor(points?: any[]);
    moveTo(x: number, y: number): this;
    lineTo(x: number, y: number): this;
    closePath(): this;
  }
  export type ExtrudeGeometryOptions = any;

  export const BufferGeometryUtils: {
    toNonIndexed(geometry: BufferGeometry): BufferGeometry;
    mergeGeometries(geometries: BufferGeometry[], useGroups?: boolean): BufferGeometry;
  };

  export class Material {
    name: string;
    opacity: number;
    transparent: boolean;
    visible: boolean;
    bumpScale: number;
    needsUpdate: boolean;
    emissiveIntensity: number;
    envMapIntensity: number;
    color: Color;
    emissive: Color;
    roughness: number;
    metalness: number;
    map: any;
    bumpMap: any;
    roughnessMap: any;
    metalnessMap: any;
    normalMap: any;
    alphaMap: any;
    userData: Record<string, any>;
    onBeforeCompile: (shader: any, renderer: any) => void;
    customProgramCacheKey: () => string;
    dispose(): void;
    clone(): this;
  }

  export class MeshStandardMaterial extends Material {
    color: Color;
    emissive: Color;
    roughness: number;
    metalness: number;
    map: any;
    alphaMap: any;
    roughnessMap: any;
    metalnessMap: any;
    bumpMap: any;
    normalMap: any;
    isMeshStandardMaterial: boolean;
    constructor(params?: any);
  }

  export class MeshBasicMaterial extends Material {
    color: Color;
    map: any;
    wireframe: boolean;
    constructor(params?: any);
  }

  export class SpriteMaterial extends Material {
    color: Color;
    map: any;
    constructor(params?: any);
  }

  export class Texture {
    image: any;
    wrapS: number;
    wrapT: number;
    colorSpace: string;
    minFilter: number;
    magFilter: number;
    repeat: Vector2;
    anisotropy: number;
    generateMipmaps: boolean;
    dispose(): void;
  }

  export class CanvasTexture extends Texture {
    canvas: any;
    needsUpdate: boolean;
    constructor(canvas: any);
  }

  export class TextureLoader {
    load(url: string, onLoad?: (tex: Texture) => void): Texture;
  }

  export class DataTexture extends Texture {
    constructor(data?: any, width?: number, height?: number);
  }

  export class DepthTexture extends Texture {
    format: number;
    type: number;
    constructor(width?: number, height?: number, options?: any);
  }

  export class Raycaster {
    setFromCamera(coords: any, camera: any): void;
    intersectObjects(objects: any[], recursive?: boolean, target?: any[]): any[];
  }

  export class Bone extends Object3D {}
  export class Skeleton {
    bones: Bone[];
    boneInverses: Matrix4[];
    constructor(bones?: Bone[]);
    calculateInverses(): void;
  }

  export class KeyframeTrack {
    name: string;
    times: number[];
    values: number[];
    constructor(name: string, times: number[], values: number[]);
  }

  export class AnimationClip {
    name: string;
    duration: number;
    tracks: KeyframeTrack[];
    constructor(name?: string, duration?: number, tracks?: KeyframeTrack[]);
  }

  export class AnimationMixer {
    root: Object3D;
    constructor(root: Object3D);
    update(dt: number): void;
    clipAction(clip: AnimationClip): AnimationAction;
    uncacheRoot(root: Object3D): void;
  }

  export class AnimationAction {
    play(): this;
    stop(): this;
    setLoop(loop: number, repetitions?: number): this;
    setEffectiveTimeScale(scale: number): this;
    setEffectiveWeight(weight: number): this;
    fadeIn(duration: number): this;
    fadeOut(duration: number): this;
    reset(): this;
    crossFadeTo(action: AnimationAction, duration: number, warp?: boolean): this;
  }

  export class ShaderMaterial extends Material {
    uniforms: Record<string, { value: any }>;
    vertexShader: string;
    fragmentShader: string;
    constructor(params?: any);
  }

  export class LOD extends Object3D {
    levels: Array<{ distance: number; object: Object3D }>;
    addLevel(obj: Object3D, distance?: number): this;
    update(camera: any): void;
  }

  export class Layers {
    mask: number;
    set(channel: number): void;
    test(layers: Layers): boolean;
    enable(channel: number): void;
    disable(channel: number): void;
  }

  export class PointLight extends Object3D {
    color: Color;
    intensity: number;
    distance: number;
    decay: number;
    layers: Layers;
    constructor(color?: any, intensity?: number, distance?: number, decay?: number);
  }

  export class SpotLight extends PointLight {
    angle: number;
    penumbra: number;
    target: Object3D;
    constructor(color?: any, intensity?: number, distance?: number, angle?: number, penumbra?: number, decay?: number);
  }

  export class DirectionalLight extends Object3D {
    color: Color;
    intensity: number;
    shadow: any;
    constructor(color?: any, intensity?: number);
  }

  export class HemisphereLight extends Object3D {
    color: Color;
    groundColor: Color;
    intensity: number;
    constructor(skyColor?: any, groundColor?: any, intensity?: number);
  }

  export class PMREMGenerator {
    renderer: any;
    constructor(renderer: any);
    fromScene(scene: any, smooth?: number): WebGLRenderTarget;
    dispose(): void;
  }

  export const MathUtils: {
    clamp(v: number, min: number, max: number): number;
    damp(a: number, b: number, lambda: number, dt: number): number;
    lerp(a: number, b: number, t: number): number;
    degToRad(d: number): number;
    radToDeg(r: number): number;
  };

  export const SRGBColorSpace: string;
  export const NoColorSpace: string;
  export const LinearFilter: number;
  export const LinearMipmapLinearFilter: number;
  export const RepeatWrapping: number;
  export const ClampToEdgeWrapping: number;
  export const DoubleSide: number;
  export const BackSide: number;
  export const AdditiveBlending: number;
  export const LoopRepeat: number;
  export const LoopOnce: number;
  export const PCFShadowMap: number;
  export const ACESFilmicToneMapping: number;
  export const HalfFloatType: number;
  export const UnsignedIntType: number;
  export const DepthFormat: number;
  export const RGBAFormat: number;
  export const DynamicDrawUsage: number;

  export function mergeGeometries(geometries: any[]): BufferGeometry;

  export class EffectComposer {
    constructor(...args: any[]);
    setPixelRatio(r: number): void;
    setSize(w: number, h: number): void;
    addPass(pass: any): void;
    render(): void;
    dispose(): void;
    renderTarget1: any;
    renderTarget2: any;
  }

  export class Pass {
    enabled: boolean;
    renderToScreen: boolean;
    needsSwap: boolean;
    isFullscreen: boolean;
    clear: boolean;
    setSize(w: number, h: number): void;
    render(renderer: any, writeBuffer: any, readBuffer: any, deltaTime: number, maskActive: boolean): void;
    dispose(): void;
  }

  export class RenderPass extends Pass {
    camera: any;
    constructor(...args: any[]);
  }

  export class ShaderPass extends Pass {
    uniforms: any;
    constructor(...args: any[]);
  }

  export class OutputPass extends Pass {
    constructor(...args: any[]);
  }

  export class UnrealBloomPass extends Pass {
    strength: number;
    radius: number;
    threshold: number;
    nMips: number;
    bloomTintColors: any[];
    compositeMaterial: any;
    materialHighPassFilter: any;
    renderTargetBright: any;
    separableBlurMaterials: any[];
    renderTargetsHorizontal: any[];
    renderTargetsVertical: any[];
    blendMaterial: any;
    highPassUniforms: any;
    _fsQuad: any;
    copyUniforms: any;
    constructor(...args: any[]);
    setSize(w: number, h: number): void;
  }
}

declare module 'three/examples/jsm/utils/BufferGeometryUtils.js' {
  export function toNonIndexed(geometry: any): any;
  export function mergeGeometries(geometries: any[], useGroups?: boolean): any;
}

declare module 'three/examples/jsm/postprocessing/UnrealBloomPass.js' {
  export { UnrealBloomPass } from './three-shim';
}
