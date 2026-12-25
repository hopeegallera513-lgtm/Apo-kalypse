import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene as BabylonScene } from '@babylonjs/core/scene';
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin';
import HavokPhysics from '@babylonjs/havok';
import { Vector3 as BBVector3 } from '@babylonjs/core/Maths/math.vector';

export class Vector2 {
  constructor(public x = 0, public y = 0) {}
  set(x: number, y: number) { this.x = x; this.y = y; return this; }
  copy(v: { x: number; y: number }) { this.x = v.x; this.y = v.y; return this; }
  clone() { return new Vector2(this.x, this.y); }
  add(v: { x: number; y: number }) { this.x += v.x; this.y += v.y; return this; }
  sub(v: { x: number; y: number }) { this.x -= v.x; this.y -= v.y; return this; }
  multiplyScalar(s: number) { this.x *= s; this.y *= s; return this; }
  length() { return Math.sqrt(this.x * this.x + this.y * this.y); }
  normalize() { const l = this.length(); if (l > 0) { this.x /= l; this.y /= l; } return this; }
  dot(v: { x: number; y: number }) { return this.x * v.x + this.y * v.y; }
}

export class Vector3 {
  constructor(public x = 0, public y = 0, public z = 0) {}
  set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v: { x: number; y: number; z: number }) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v: { x: number; y: number; z: number }) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  addVectors(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
    this.x = a.x + b.x; this.y = a.y + b.y; this.z = a.z + b.z; return this;
  }
  sub(v: { x: number; y: number; z: number }) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  subVectors(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
    this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this;
  }
  multiplyScalar(s: number) { this.x *= s; this.y *= s; this.z *= s; return this; }
  length() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  normalize() { const l = this.length(); if (l > 0) { this.x /= l; this.y /= l; this.z /= l; } return this; }
  dot(v: { x: number; y: number; z: number }) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  cross(v: { x: number; y: number; z: number }) {
    const ax = this.x, ay = this.y, az = this.z;
    this.x = ay * v.z - az * v.y;
    this.y = az * v.x - ax * v.z;
    this.z = ax * v.y - ay * v.x;
    return this;
  }
  crossVectors(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) {
    this.x = a.y * b.z - a.z * b.y;
    this.y = a.z * b.x - a.x * b.z;
    this.z = a.x * b.y - a.y * b.x;
    return this;
  }
  distanceTo(v: { x: number; y: number; z: number }) {
    const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  lerp(v: { x: number; y: number; z: number }, alpha: number) {
    this.x += (v.x - this.x) * alpha;
    this.y += (v.y - this.y) * alpha;
    this.z += (v.z - this.z) * alpha;
    return this;
  }
  applyMatrix4(_m: any) { return this; }
  setFromMatrixPosition(_m: any) { return this; }
  setFromMatrixScale(_m: any) { return this; }
}

export class Vector4 {
  constructor(public x = 0, public y = 0, public z = 0, public w = 1) {}
  set(x: number, y: number, z: number, w: number) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  clone() { return new Vector4(this.x, this.y, this.z, this.w); }
}

export class Matrix4 {
  elements = new Float32Array(16);
  constructor() { this.identity(); }
  identity() { this.elements.set([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]); return this; }
  copy(_m: any) { return this; }
  multiply(_m: any) { return this; }
  invert() { return this; }
  makeRotationX(_theta: number) { return this; }
  makeRotationY(_theta: number) { return this; }
  makeRotationZ(_theta: number) { return this; }
  makeTranslation(_x: number, _y: number, _z: number) { return this; }
}

export class Color {
  r = 1; g = 1; b = 1;
  constructor(color?: string | number | { r: number; g: number; b: number }) {
    if (typeof color === 'number') this.setHex(color);
    else if (typeof color === 'string') this.setStyle(color);
    else if (color && typeof color === 'object') this.set(color);
  }
  setHex(hex: number) {
    this.r = ((hex >> 16) & 255) / 255;
    this.g = ((hex >> 8) & 255) / 255;
    this.b = (hex & 255) / 255;
    return this;
  }
  setStyle(_style: string) { return this; }
  set(c: { r: number; g: number; b: number }) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  clone() { const c = new Color(); c.r = this.r; c.g = this.g; c.b = this.b; return c; }
  getHex() {
    return (Math.round(this.r * 255) << 16) | (Math.round(this.g * 255) << 8) | Math.round(this.b * 255);
  }
}

export class Quaternion {
  x = 0; y = 0; z = 0; w = 1;
  constructor(x = 0, y = 0, z = 0, w = 1) { this.set(x, y, z, w); }
  set(x: number, y: number, z: number, w: number) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  identity() { this.x = 0; this.y = 0; this.z = 0; this.w = 1; return this; }
  copy(q: Quaternion) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
  clone() { return new Quaternion(this.x, this.y, this.z, this.w); }
  slerp(_q: Quaternion, _t: number) { return this; }
  setFromEuler(_e: Euler) { return this; }
  setFromAxisAngle(_axis: Vector3, _angle: number) { return this; }
  multiply(_q: Quaternion) { return this; }
  static Identity() { return new Quaternion(0, 0, 0, 1); }
}

export class Euler {
  constructor(public x = 0, public y = 0, public z = 0, public order = 'XYZ') {}
  set(x: number, y: number, z: number, order = 'XYZ') { this.x = x; this.y = y; this.z = z; this.order = order; return this; }
  copy(e: Euler) { this.x = e.x; this.y = e.y; this.z = e.z; this.order = e.order; return this; }
  clone() { return new Euler(this.x, this.y, this.z, this.order); }
  setFromQuaternion(_q: Quaternion) { return this; }
}

export class Object3D {
  position = new Vector3();
  rotation = new Euler();
  scale = new Vector3(1, 1, 1);
  quaternion = new Quaternion();
  parent: Object3D | null = null;
  children: Object3D[] = [];
  visible = true;
  name = '';
  userData: Record<string, any> = {};
  add(obj: Object3D) {
    if (obj.parent) obj.parent.remove(obj);
    obj.parent = this;
    this.children.push(obj);
    return this;
  }
  remove(obj: Object3D) {
    const idx = this.children.indexOf(obj);
    if (idx !== -1) {
      obj.parent = null;
      this.children.splice(idx, 1);
    }
    return this;
  }
  traverse(callback: (obj: Object3D) => void) {
    callback(this);
    for (const c of this.children) c.traverse(callback);
  }
  lookAt(_x: number | Vector3, _y?: number, _z?: number) {}
  updateMatrix() {}
  updateMatrixWorld(_force?: boolean) {}
  setEnabled(enabled: boolean) { this.visible = enabled; }
}

export class Group extends Object3D {}
export class Mesh extends Object3D {
  constructor(public geometry?: any, public material?: any) { super(); }
}
export class SkinnedMesh extends Mesh {}
export class Points extends Mesh {}
export class Sprite extends Object3D {
  constructor(public material?: any) { super(); }
}
export class InstancedMesh extends Mesh {
  instanceMatrix = { setUsage: (_u: number) => {} };
  constructor(geometry: any, material: any, public count: number) { super(geometry, material); }
  setMatrixAt(_index: number, _matrix: Matrix4) {}
}

export class Scene extends Object3D {
  background: any = null;
  fog: any = null;
}

export class Camera extends Object3D {
  matrixWorldInverse = new Matrix4();
  projectionMatrix = new Matrix4();
  projectionMatrixInverse = new Matrix4();
  updateProjectionMatrix() {}
}

export class PerspectiveCamera extends Camera {
  constructor(public fov = 50, public aspect = 1, public near = 0.1, public far = 1000) { super(); }
}

export class OrthographicCamera extends Camera {
  constructor(public left = -1, public right = 1, public top = 1, public bottom = -1, public near = 0.1, public far = 1000) { super(); }
}

export class Light extends Object3D {
  color = new Color();
  intensity = 1;
}
export class DirectionalLight extends Light {
  castShadow = false;
  shadow = { mapSize: { width: 1024, height: 1024, x: 1024, y: 1024 } };
  target = new Object3D();
}
export class PointLight extends Light {
  distance = 0;
  decay = 1;
}
export class AmbientLight extends Light {}
export class HemisphereLight extends Light {
  constructor(public skyColor = 0xffffff, public groundColor = 0x444444, public intensity = 1) { super(); }
}
export class SpotLight extends Light {
  constructor(colorVal: any = 0xffffff, public intensity = 1, public distance = 0, public angle = Math.PI/3, public penumbra = 0, public decay = 1) {
    super();
    this.color = new Color(colorVal);
  }
}

export class Fog {
  constructor(public color = 0, public near = 1, public far = 1000) {}
}

export class Timer {
  getDelta() { return 0.016; }
  update() {}
}

export class WebGLRenderer {
  domElement: HTMLCanvasElement;
  engine: Engine | null = null;
  babylonScene: BabylonScene | null = null;
  toneMapping = 0;
  shadowMap = { enabled: false, type: 0 };
  info = { render: { calls: 0, triangles: 0, points: 0, lines: 0 } };

  constructor(params?: { canvas?: HTMLCanvasElement; context?: WebGLRenderingContext; [key: string]: any }) {
    this.domElement = params?.canvas || (typeof document !== 'undefined' ? document.createElement('canvas') : {} as any);
    try {
      this.engine = new Engine(this.domElement, true, {
        preserveDrawingBuffer: false,
        stencil: false,
      });
      this.babylonScene = new BabylonScene(this.engine);
      this.babylonScene.useRightHandedSystem = true;

      Promise.race([
        HavokPhysics(),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Havok load timeout')), 2000))
      ]).then((havokInstance: any) => {
        const havokPlugin = new HavokPlugin(true, havokInstance);
        this.babylonScene?.enablePhysics(new BBVector3(0, -9.81, 0), havokPlugin);
      }).catch((e) => {
        console.warn('Havok physics bypassed/fallback:', e);
      });

      this.engine.runRenderLoop(() => {
        this.babylonScene?.render();
      });
    } catch (e) {
      console.error('Babylon Engine init error in shim:', e);
    }
  }
  setSize(w: number, h: number, _updateStyle?: boolean) {
    this.engine?.setSize(w, h);
  }
  setPixelRatio(ratio: number) {
    this.engine?.setHardwareScalingLevel(1 / ratio);
  }
  getPixelRatio() {
    return this.engine ? 1 / this.engine.getHardwareScalingLevel() : 1;
  }
  setRenderTarget(_target: any) {}
  getSize(target: { width: number; height: number }) {
    target.width = this.domElement.clientWidth || 800;
    target.height = this.domElement.clientHeight || 600;
    return target;
  }
  render(_scene: any, _camera: any) {}
  dispose() {
    this.engine?.dispose();
  }
  setClearColor(_color: any, _alpha?: number) {}
  getContext() { return { canvas: this.domElement }; }
  capabilities = { isWebGL2: true };
}

export class WebGLRenderTarget {
  texture = { name: '', dispose: () => {} };
  depthTexture: any = null;
  constructor(public width = 512, public height = 512, public options?: any) {}
  setSize(_w: number, _h: number) {}
  dispose() {}
}

export class BufferGeometry {
  attributes: Record<string, any> = {};
  index: any = null;
  setAttribute(name: string, attribute: any) { this.attributes[name] = attribute; return this; }
  setIndex(index: any) { this.index = index; return this; }
  dispose() {}
  computeVertexNormals() {}
  translate(_x: number, _y: number, _z: number) { return this; }
  rotateX(_angle: number) { return this; }
  rotateY(_angle: number) { return this; }
  rotateZ(_angle: number) { return this; }
  scale(_x: number, _y: number, _z: number) { return this; }
}

export class BufferAttribute {
  constructor(public array: ArrayBufferView, public itemSize: number, public normalized = false) {}
}
export class InstancedBufferAttribute extends BufferAttribute {}
export class Float32BufferAttribute extends BufferAttribute {}
export class Uint16BufferAttribute extends BufferAttribute {}

export class BoxGeometry extends BufferGeometry { constructor(_w = 1, _h = 1, _d = 1, _ws = 1, _hs = 1, _ds = 1) { super(); } }
export class SphereGeometry extends BufferGeometry { constructor(_r = 1, _w = 8, _h = 6) { super(); } }
export class CylinderGeometry extends BufferGeometry { constructor(_rt = 1, _rb = 1, _h = 1, _rs = 8, _hs = 1, _open = false) { super(); } }
export class PlaneGeometry extends BufferGeometry { constructor(_w = 1, _h = 1, _ws = 1, _hs = 1) { super(); } }
export class RingGeometry extends BufferGeometry { constructor(_inner = 0.5, _outer = 1, _thetaSegments = 8) { super(); } }
export class ConeGeometry extends CylinderGeometry { constructor(_r = 1, _h = 1, _rs = 8) { super(0, _r, _h, _rs); } }
export class CapsuleGeometry extends BufferGeometry { constructor(_radius = 1, _length = 1, _capSubdivisions = 4, _radialSegments = 8) { super(); } }
export class LatheGeometry extends BufferGeometry { constructor(_points: any[], _segments = 12) { super(); } }
export class OctahedronGeometry extends BufferGeometry { constructor(_radius = 1, _detail = 0) { super(); } }
export class DodecahedronGeometry extends BufferGeometry { constructor(_radius = 1, _detail = 0) { super(); } }
export class CircleGeometry extends BufferGeometry { constructor(_radius = 1, _segments = 8) { super(); } }
export class TorusGeometry extends BufferGeometry { constructor(_radius = 1, _tube = 0.4, _radialSegments = 8, _tubularSegments = 6) { super(); } }
export class TubeGeometry extends BufferGeometry { constructor(_path: any, _tubularSegments = 64, _radius = 1, _radialSegments = 8, _closed = false) { super(); } }
export class CatmullRomCurve3 {
  constructor(public points: any[] = []) {}
}

export class Shape {
  constructor(public points: any[] = []) {}
}
export class ExtrudeGeometry extends BufferGeometry { constructor(_shape: any, _options?: any) { super(); } }
export class LOD extends Object3D {
  addLevel(_object: Object3D, _distance = 0) { return this; }
}

export class Material {
  name = '';
  opacity = 1;
  transparent = false;
  visible = true;
  needsUpdate = false;
  color = new Color();
  emissive = new Color(0);
  roughness = 0.5;
  metalness = 0.1;
  map: any = null;
  bumpMap: any = null;
  roughnessMap: any = null;
  metalnessMap: any = null;
  normalMap: any = null;
  alphaMap: any = null;
  dispose() {}
}

export class MeshStandardMaterial extends Material {
  color = new Color();
  emissive = new Color(0);
  roughness = 0.5;
  metalness = 0.1;
  map: any = null;
  alphaMap: any = null;
  roughnessMap: any = null;
  metalnessMap: any = null;
  bumpMap: any = null;
  normalMap: any = null;
  constructor(params?: any) {
    super();
    if (params) Object.assign(this, params);
  }
}

export class MeshBasicMaterial extends Material {
  color = new Color();
  map: any = null;
  wireframe = false;
  constructor(params?: any) {
    super();
    if (params) Object.assign(this, params);
  }
}

export class SpriteMaterial extends Material {
  color = new Color();
  map: any = null;
  constructor(params?: any) { super(); if (params) Object.assign(this, params); }
}

export class ShaderMaterial extends Material {
  uniforms: Record<string, any> = {};
  vertexShader = '';
  fragmentShader = '';
  constructor(params?: any) { super(); if (params) Object.assign(this, params); }
}

export class Texture {
  image: any = null;
  wrapS = 1000;
  wrapT = 1000;
  colorSpace = '';
  minFilter = 1006;
  magFilter = 1006;
  dispose() {}
}

export class CanvasTexture extends Texture {
  constructor(public canvas: any) { super(); this.image = canvas; }
  needsUpdate = false;
}

export class DataTexture extends Texture {
  needsUpdate = false;
  constructor(public data?: any, public width = 1, public height = 1, public format = 1023, public type = 1012) { super(); }
}

export class DepthTexture extends Texture {
  format = 1023;
  type = 1014;
  constructor(public width = 512, public height = 512) { super(); }
}

export class TextureLoader {
  load(url: string, onLoad?: (tex: any) => void) {
    const t = new Texture();
    t.image = { src: url };
    if (onLoad) onLoad(t);
    return t;
  }
}

export class PMREMGenerator {
  constructor(_renderer: any) {}
  fromScene(_scene: any) { return { texture: new Texture(), dispose: () => {} }; }
  dispose() {}
}

export class Raycaster {
  setFromCamera(_coords: Vector2, _camera: Camera) {}
  intersectObjects(_objects: Object3D[], _recursive = false, _target?: any[]) { return []; }
}

export class Bone extends Object3D {}
export class Skeleton {
  constructor(public bones: Bone[] = []) {}
}

export class KeyframeTrack {
  constructor(public name: string, public times: number[], public values: number[]) {}
}
export class QuaternionKeyframeTrack extends KeyframeTrack {}
export class VectorKeyframeTrack extends KeyframeTrack {}

export class AnimationClip {
  constructor(public name = '', public duration = 0, public tracks: KeyframeTrack[] = []) {}
  optimize() { return this; }
}

export class AnimationMixer {
  constructor(public root: Object3D) {}
  update(_dt: number) {}
  clipAction(_clip: AnimationClip) { return new AnimationAction(); }
  uncacheRoot(_root: Object3D) {}
}

export class AnimationAction {
  timeScale = 1;
  clampWhenFinished = false;
  play() { return this; }
  stop() { return this; }
  setLoop(_loop: number, _repetitions?: number) { return this; }
  setEffectiveTimeScale(_scale: number) { this.timeScale = _scale; return this; }
  setEffectiveWeight(_weight: number) { return this; }
  fadeIn(_duration: number) { return this; }
  fadeOut(_duration: number) { return this; }
  reset() { return this; }
  crossFadeTo(_fadeOutAction: AnimationAction, _duration: number, _warp?: boolean) { return this; }
}

export const MathUtils = {
  clamp: (v: number, min: number, max: number) => Math.max(min, Math.min(max, v)),
  damp: (a: number, b: number, lambda: number, dt: number) => a + (b - a) * (1 - Math.exp(-lambda * dt)),
  lerp: (a: number, b: number, t: number) => a + (b - a) * t,
  degToRad: (d: number) => (d * Math.PI) / 180,
  radToDeg: (r: number) => (r * 180) / Math.PI,
};

export const SRGBColorSpace = 'srgb';
export const NoColorSpace = 'no-color-space';
export const LinearFilter = 1006;
export const LinearMipmapLinearFilter = 1008;
export const RepeatWrapping = 1000;
export const ClampToEdgeWrapping = 1001;
export const DoubleSide = 2;
export const BackSide = 1;
export const LoopRepeat = 2201;
export const LoopOnce = 2200;
export const DynamicDrawUsage = 3504;
export const AdditiveBlending = 2;
export const ACESFilmicToneMapping = 3;
export const PCFShadowMap = 2;
export const HalfFloatType = 1016;
export const DepthFormat = 1023;
export const UnsignedIntType = 1014;
export const RGBAFormat = 1023;

// Addons & Postprocessing stubs
export class EffectComposer {
  constructor(..._args: any[]) {}
  setPixelRatio(_r: number) {}
  setSize(_w: number, _h: number) {}
  addPass(_pass: any) {}
  render() {}
  dispose() {}
  renderTarget1 = { depthTexture: null };
  renderTarget2 = { depthTexture: null };
}

export class RenderPass {
  constructor(..._args: any[]) { this.camera = null; }
  camera: any;
  dispose() {}
}

export class ShaderPass {
  constructor(..._args: any[]) {
    this.uniforms = {
      uResolution: { value: { set: (_w: number, _h: number) => {} } },
      uBlurAmount: { value: 0 },
      uFocusY: { value: 0 },
      uStrength: { value: 0 },
    };
    this.enabled = true;
  }
  uniforms: any;
  enabled = true;
  dispose() {}
}

export class OutputPass {
  constructor(..._args: any[]) {}
  dispose() {}
}

export class UnrealBloomPass {
  constructor(..._args: any[]) {
    this.strength = 0;
    this.radius = 0;
    this.threshold = 0;
  }
  strength: number;
  radius: number;
  threshold: number;
  dispose() {}
}

export function mergeGeometries(geometries: any[]) {
  return geometries[0] || new BufferGeometry();
}
