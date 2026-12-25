import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Scalar } from '@babylonjs/core/Maths/math.scalar';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Material } from '@babylonjs/core/Materials/material';
import { createPainterlyTextures, PainterlyTextureSet } from './painterlyTextures';

export function detectSoftwareGlFromContext(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined
): boolean {
  if (!gl) return true;
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    if (/SwiftShader|llvmpipe|softpipe|Software|Basic Render|Mesa OffScreen|Subzero/i.test(gpu)) {
      return true;
    }
    const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) ?? 0);
    return maxTex > 0 && maxTex < 2048;
  } catch {
    return true;
  }
}

export interface DisposableResource {
  disposeAll(): void;
}

export class ResourceRegistry {
  private meshes = new Set<Mesh>();
  private materials = new Set<Material>();
  private textures = new Set<BaseTexture>();
  private disposables = new Set<DisposableResource>();

  public trackGeo<T extends Mesh>(geo: T): T {
    this.meshes.add(geo);
    return geo;
  }

  public trackMat<T extends Material>(mat: T): T {
    this.materials.add(mat);
    return mat;
  }

  public trackTex<T extends BaseTexture>(tex: T): T {
    this.textures.add(tex);
    return tex;
  }

  public trackDisposable<T extends DisposableResource>(res: T): T {
    this.disposables.add(res);
    return res;
  }

  public disposeAll(): void {
    this.meshes.forEach((m) => m.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.disposables.forEach((d) => d.disposeAll());
    this.meshes.clear();
    this.materials.clear();
    this.textures.clear();
    this.disposables.clear();
  }
}

const _baseColor = new Color3();
const _gradeColor = new Color3();

/**
 * Smooth painterly vertex-gradient coloring for meshes.
 */
export function colorizeGeometry(
  mesh: any,
  hexColor: number,
  gradientAmp = 0.04,
  registry?: ResourceRegistry,
  _displaceAmp = 0
): any {
  void _displaceAmp;
  if (!mesh || typeof mesh.computeWorldMatrix !== 'function') {
    return mesh;
  }
  mesh.computeWorldMatrix(true);
  const bb = mesh.getBoundingInfo().boundingBox;
  const minY = bb.minimumWorld.y;
  const spanY = Math.max(0.001, bb.maximumWorld.y - bb.minimumWorld.y);

  const positions = mesh.getVerticesData(VertexBuffer.PositionKind);
  const normals = mesh.getVerticesData(VertexBuffer.NormalKind);
  if (!positions) return mesh;

  const colors = new Float32Array((positions.length / 3) * 4);
  _baseColor.r = ((hexColor >> 16) & 255) / 255;
  _baseColor.g = ((hexColor >> 8) & 255) / 255;
  _baseColor.b = (hexColor & 255) / 255;
  const amp = Math.min(0.11, Math.max(0.025, gradientAmp * 1.4));

  for (let i = 0; i < positions.length / 3; i++) {
    const vy = positions[i * 3 + 1];
    const ny = normals ? normals[i * 3 + 1] : 0;
    const hNorm = Scalar.Clamp((vy - minY) / spanY, 0, 1);

    const litShift = (hNorm - 0.42) * amp + ny * (amp * 0.48);
    const lit = Scalar.Clamp(_baseColor.r + litShift, 0.05, 0.96);

    _gradeColor.set(lit, lit, lit);
    const idx = i * 4;
    colors[idx] = Scalar.Clamp(_baseColor.r + litShift, 0, 1);
    colors[idx + 1] = Scalar.Clamp(_baseColor.g + litShift, 0, 1);
    colors[idx + 2] = Scalar.Clamp(_baseColor.b + litShift, 0, 1);
    colors[idx + 3] = 1.0;
  }

  mesh.setVerticesData(VertexBuffer.ColorKind, colors, true);
  if (registry && typeof registry.trackGeo === 'function') registry.trackGeo(mesh);
  return mesh;
}

/**
 * Scales mesh UVs smoothly in world-proportion units.
 */
export function scaleGeometryUVs(
  mesh: any,
  scaleU: number,
  scaleV = scaleU
): any {
  if (!mesh || typeof mesh.getVerticesData !== 'function') {
    return mesh;
  }
  const uvs = mesh.getVerticesData(VertexBuffer.UVKind);
  if (!uvs) return mesh;
  for (let i = 0; i < uvs.length / 2; i++) {
    uvs[i * 2] *= scaleU;
    uvs[i * 2 + 1] *= scaleV;
  }
  mesh.setVerticesData(VertexBuffer.UVKind, uvs, true);
  return mesh;
}

export interface AtmosphereShaderUniforms {
  uBattleMix: { value: number };
  uTime: { value: number };
  uQualityLevel: { value: number };
  uSunDir: { value: Vector3 };
}

export function applyAtmosphereGrading<T extends StandardMaterial>(
  mat: T,
  _uniforms: AtmosphereShaderUniforms,
  _opts?: { worldPaintScale?: number; sunBounce?: number; isFoliage?: boolean; swayAmp?: number }
): T {
  return mat;
}

export interface CharacterShaderUniforms {
  uBattleMix: { value: number };
  uTime: { value: number };
  uRimColor: { value: Color3 };
  uRimStrength: { value: number };
  uHitFlash: { value: number };
  uSelfIllum: { value: number };
}

export interface CharacterShadingOptions {
  keyId: string;
  subsurface?: number;
  hairSheen?: number;
  armorSpec?: number;
  rimWeight?: number;
  saturationBoost?: number;
  isUndead?: boolean;
  useSurfaceMask?: boolean;
  surfaceMaskTex?: BaseTexture | null;
}

export function applyCharacterShading<T extends StandardMaterial>(
  mat: T,
  _uniforms: CharacterShaderUniforms,
  _opts: CharacterShadingOptions
): T {
  return mat;
}

export function createAtlasCharacterMaterial(
  uniforms: CharacterShaderUniforms,
  registry: ResourceRegistry,
  texBundle: { albedoMap: BaseTexture; normalMap: BaseTexture; ormMap: BaseTexture },
  opts: {
    keyId: string;
    isUndead?: boolean;
    lowShimmer?: boolean;
  }
): StandardMaterial {
  const mat = registry.trackMat(
    new StandardMaterial(opts.keyId, null as any)
  );
  mat.diffuseTexture = texBundle.albedoMap;
  mat.bumpTexture = texBundle.normalMap;
  mat.specularPower = opts.isUndead ? 16 : 32;
  return mat;
}

export interface MaterialPalette {
  textures: PainterlyTextureSet;
  atmosphereUniforms: AtmosphereShaderUniforms;
  characterUniforms: CharacterShaderUniforms;
  matte: StandardMaterial;
  cloth: StandardMaterial;
  stone: StandardMaterial;
  grass: StandardMaterial;
  roof: StandardMaterial;
  wood: StandardMaterial;
  road: StandardMaterial;
  foliage: StandardMaterial;
  blossomFoliage: StandardMaterial;
  metal: StandardMaterial;
  charSkin: StandardMaterial;
  charHair: StandardMaterial;
  charCloth: StandardMaterial;
  charLeather: StandardMaterial;
  charArmor: StandardMaterial;
  charLancerArmor: StandardMaterial;
  zombieFlesh: StandardMaterial;
  zombieCloth: StandardMaterial;
  zombieBone: StandardMaterial;
  water: StandardMaterial;
  lanternGlow: StandardMaterial;
  windowGlow: StandardMaterial;
  fireflyMat: StandardMaterial;
  roadMarking: StandardMaterial;
  hitFlash: StandardMaterial;
  playerFlash: StandardMaterial;
  contactShadow: StandardMaterial;
  contactShadowHero: StandardMaterial;
  shadowGeo: Mesh;
}

export function createMaterialPalette(registry: ResourceRegistry): MaterialPalette {
  const textures = createPainterlyTextures(registry);

  const atmosphereUniforms: AtmosphereShaderUniforms = {
    uBattleMix: { value: 0.0 },
    uTime: { value: 0.0 },
    uQualityLevel: { value: 1.0 },
    uSunDir: { value: new Vector3(-20, 36, -32).normalize() },
  };

  const characterUniforms: CharacterShaderUniforms = {
    uBattleMix: atmosphereUniforms.uBattleMix,
    uTime: atmosphereUniforms.uTime,
    uRimColor: { value: new Color3(1, 0.97, 0.88) },
    uRimStrength: { value: 0.55 },
    uHitFlash: { value: 0.0 },
    uSelfIllum: { value: 0.0 },
  };

  const matte = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('matte', null as any)),
    atmosphereUniforms
  );
  const cloth = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('cloth', null as any)),
    atmosphereUniforms
  );
  const stone = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('stone', null as any)),
    atmosphereUniforms
  );
  const grass = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('grass', null as any)),
    atmosphereUniforms
  );
  const roof = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('roof', null as any)),
    atmosphereUniforms
  );
  const wood = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('wood', null as any)),
    atmosphereUniforms
  );
  const road = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('road', null as any)),
    atmosphereUniforms
  );
  const foliage = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('foliage', null as any)),
    atmosphereUniforms
  );
  const blossomFoliage = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('blossomFoliage', null as any)),
    atmosphereUniforms
  );
  const metal = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('metal', null as any)),
    atmosphereUniforms
  );

  const charSkin = applyCharacterShading(
    registry.trackMat(new StandardMaterial('charSkin', null as any)),
    characterUniforms,
    { keyId: 'skin', subsurface: 0.92, rimWeight: 0.34, saturationBoost: 1.09 }
  );
  const charHair = applyCharacterShading(
    registry.trackMat(new StandardMaterial('charHair', null as any)),
    characterUniforms,
    { keyId: 'hair', hairSheen: 0.34, rimWeight: 0.38, saturationBoost: 1.12 }
  );
  const charCloth = applyCharacterShading(
    registry.trackMat(new StandardMaterial('charCloth', null as any)),
    characterUniforms,
    { keyId: 'cloth', rimWeight: 0.36, saturationBoost: 1.11 }
  );
  const charLeather = applyCharacterShading(
    registry.trackMat(new StandardMaterial('charLeather', null as any)),
    characterUniforms,
    { keyId: 'leather', armorSpec: 0.14, rimWeight: 0.34, saturationBoost: 1.09 }
  );
  const charArmor = applyCharacterShading(
    registry.trackMat(new StandardMaterial('charArmor', null as any)),
    characterUniforms,
    { keyId: 'armor', armorSpec: 0.36, rimWeight: 0.44, saturationBoost: 1.08 }
  );
  const charLancerArmor = applyCharacterShading(
    registry.trackMat(new StandardMaterial('charLancerArmor', null as any)),
    characterUniforms,
    { keyId: 'lancer-armor', armorSpec: 0.11, rimWeight: 0.13, saturationBoost: 1.08 }
  );

  const zombieFlesh = applyCharacterShading(
    registry.trackMat(new StandardMaterial('zombieFlesh', null as any)),
    characterUniforms,
    { keyId: 'zflesh', subsurface: 0.22, rimWeight: 0.18, saturationBoost: 1.02, isUndead: true }
  );
  const zombieCloth = applyCharacterShading(
    registry.trackMat(new StandardMaterial('zombieCloth', null as any)),
    characterUniforms,
    { keyId: 'zcloth', rimWeight: 0.16, saturationBoost: 1.02, isUndead: true }
  );
  const zombieBone = applyCharacterShading(
    registry.trackMat(new StandardMaterial('zombieBone', null as any)),
    characterUniforms,
    { keyId: 'zbone', rimWeight: 0.22, saturationBoost: 1.04, isUndead: true }
  );

  const water = registry.trackMat(new StandardMaterial('water', null as any));
  const lanternGlow = registry.trackMat(new StandardMaterial('lanternGlow', null as any));
  const windowGlow = registry.trackMat(new StandardMaterial('windowGlow', null as any));
  const fireflyMat = registry.trackMat(new StandardMaterial('fireflyMat', null as any));
  const roadMarking = applyAtmosphereGrading(
    registry.trackMat(new StandardMaterial('roadMarking', null as any)),
    atmosphereUniforms
  );
  const hitFlash = registry.trackMat(new StandardMaterial('hitFlash', null as any));
  const playerFlash = registry.trackMat(new StandardMaterial('playerFlash', null as any));
  const contactShadow = registry.trackMat(new StandardMaterial('contactShadow', null as any));
  const contactShadowHero = registry.trackMat(new StandardMaterial('contactShadowHero', null as any));

  const shadowGeo = registry.trackGeo(MeshBuilder.CreatePlane('shadowPlane', { size: 2.2 }, null as any));
  shadowGeo.rotation.x = Math.PI / 2;

  return {
    textures,
    atmosphereUniforms,
    characterUniforms,
    matte,
    cloth,
    stone,
    grass,
    roof,
    wood,
    road,
    foliage,
    blossomFoliage,
    metal,
    charSkin,
    charHair,
    charCloth,
    charLeather,
    charArmor,
    charLancerArmor,
    zombieFlesh,
    zombieCloth,
    zombieBone,
    water,
    lanternGlow,
    windowGlow,
    fireflyMat,
    roadMarking,
    hitFlash,
    playerFlash,
    contactShadow,
    contactShadowHero,
    shadowGeo,
  };
}
