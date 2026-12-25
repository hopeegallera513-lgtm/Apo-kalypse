import * as THREE from './three-shim';
import { ZombieKind } from './constants';
import { QualityTier } from './layerBloomPass';
import { ServantClass } from './loadout';
import { ResourceRegistry } from './materials';

/**
 * Non-overlapping normalized [0..1] UV1 atlas rectangles shared between
 * CharacterTopologyBuilder geometry UV generation and Canvas2D atlas painting.
 * Note: Three.js CanvasTexture uses flipY = true, so v = 1 maps to canvas y = 0.
 */
export interface AtlasRect {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

export const CHAR_UV_ATLAS: Record<'face' | 'hair' | 'torso' | 'limbs', AtlasRect> = {
  // ~38% effective visual focus for facial expression & hair fidelity
  face: { u0: 0.02, u1: 0.46, v0: 0.54, v1: 0.98 },
  hair: { u0: 0.52, u1: 0.98, v0: 0.54, v1: 0.98 },
  // Chest, armor cuirass, tunic folds, belt, cloak, skirt hem
  torso: { u0: 0.02, u1: 0.58, v0: 0.17, v1: 0.49 },
  // Sleeves, gauntlets, hands, thighs, greaves, boots, soles
  limbs: { u0: 0.62, u1: 0.98, v0: 0.03, v1: 0.49 },
};

export const ENEMY_UV_ATLAS: Record<'head' | 'torso' | 'limbs' | 'accent', AtlasRect> = {
  head: { u0: 0.02, u1: 0.46, v0: 0.54, v1: 0.98 },
  accent: { u0: 0.52, u1: 0.98, v0: 0.54, v1: 0.98 },
  torso: { u0: 0.02, u1: 0.58, v0: 0.04, v1: 0.49 },
  limbs: { u0: 0.62, u1: 0.98, v0: 0.04, v1: 0.49 },
};

export type CharacterSkinId = 'default' | 'obsidian' | 'radiant' | 'verdant' | 'crimson';

export interface HeroAtlasPalette {
  skinBase: string;
  skinShadow: string;
  blush: string;
  irisTop: string;
  irisBottom: string;
  brow: string;
  lip: string;
  sternEyes: boolean;
  narrowEyes: boolean;
  hairBase: string;
  hairShadow: string;
  hairHighlight: string;
  clothPrimary: string;
  clothSecondary: string;
  clothTrim: string;
  beltColor: string;
  buckleColor: string;
  armorPrimary: string;
  armorTrim: string;
  armorMetalness: number;
  armorRoughness: number;
  bootColor: string;
  soleColor: string;
  gloveColor: string;
  bareChest: boolean;
  lowShimmer: boolean;
}

const BASE_HERO_PALETTES: Record<ServantClass, HeroAtlasPalette> = {
  saber: {
    skinBase: '#fce1cc',
    skinShadow: '#e8b89b',
    blush: '#f59e96',
    irisTop: '#047857',
    irisBottom: '#34d399',
    brow: '#b47b1c',
    lip: '#d4847a',
    sternEyes: false,
    narrowEyes: false,
    hairBase: '#f5cf47',
    hairShadow: '#ca8a04',
    hairHighlight: '#fef08a',
    clothPrimary: '#1e3a8a',
    clothSecondary: '#f8fafc',
    clothTrim: '#f59e0b',
    beltColor: '#172554',
    buckleColor: '#fbbf24',
    armorPrimary: '#e2e8f0',
    armorTrim: '#f59e0b',
    armorMetalness: 0.56,
    armorRoughness: 0.28,
    bootColor: '#cbd5e1',
    soleColor: '#334155',
    gloveColor: '#cbd5e1',
    bareChest: false,
    lowShimmer: false,
  },
  archer: {
    skinBase: '#f3cbb0',
    skinShadow: '#d49f80',
    blush: '#e89080',
    irisTop: '#3f6212',
    irisBottom: '#a3e635',
    brow: '#5c3a21',
    lip: '#c57b6e',
    sternEyes: false,
    narrowEyes: false,
    hairBase: '#6b4423',
    hairShadow: '#3f2412',
    hairHighlight: '#9a683a',
    clothPrimary: '#3f6212',
    clothSecondary: '#2d4a2b',
    clothTrim: '#84cc16',
    beltColor: '#4a2c18',
    buckleColor: '#d97706',
    armorPrimary: '#5c3a21',
    armorTrim: '#d97706',
    armorMetalness: 0.14,
    armorRoughness: 0.56,
    bootColor: '#4a2c18',
    soleColor: '#292524',
    gloveColor: '#f3cbb0',
    bareChest: false,
    lowShimmer: false,
  },
  lancer: {
    skinBase: '#f3cbb0',
    skinShadow: '#d5a082',
    blush: '#e58d82',
    irisTop: '#991b1b',
    irisBottom: '#f87171',
    brow: '#1e3a8a',
    lip: '#be756d',
    sternEyes: true,
    narrowEyes: false,
    hairBase: '#2563eb',
    hairShadow: '#1e3a8a',
    hairHighlight: '#60a5fa',
    clothPrimary: '#6b0f2b',
    clothSecondary: '#9f1239',
    clothTrim: '#f59e0b',
    beltColor: '#4c0519',
    buckleColor: '#f59e0b',
    armorPrimary: '#881337',
    armorTrim: '#f59e0b',
    armorMetalness: 0.18,
    armorRoughness: 0.72,
    bootColor: '#4c0519',
    soleColor: '#1e293b',
    gloveColor: '#4c0519',
    bareChest: false,
    lowShimmer: true,
  },
  rider: {
    skinBase: '#f5d0b5',
    skinShadow: '#d7a584',
    blush: '#eb9688',
    irisTop: '#78350f',
    irisBottom: '#f59e0b',
    brow: '#5c341b',
    lip: '#cc7f72',
    sternEyes: false,
    narrowEyes: false,
    hairBase: '#6b3e22',
    hairShadow: '#432512',
    hairHighlight: '#9c623d',
    clothPrimary: '#3b5978',
    clothSecondary: '#c2b280',
    clothTrim: '#6b4423',
    beltColor: '#5c3a21',
    buckleColor: '#d97706',
    armorPrimary: '#476b8f',
    armorTrim: '#d97706',
    armorMetalness: 0.42,
    armorRoughness: 0.36,
    bootColor: '#4a2c18',
    soleColor: '#1e293b',
    gloveColor: '#5c3a21',
    bareChest: false,
    lowShimmer: false,
  },
  caster: {
    skinBase: '#f8dfd0',
    skinShadow: '#dfb49c',
    blush: '#f29b98',
    irisTop: '#4c1d95',
    irisBottom: '#c084fc',
    brow: '#1c1917',
    lip: '#d67e82',
    sternEyes: false,
    narrowEyes: false,
    hairBase: '#1c1917',
    hairShadow: '#09090b',
    hairHighlight: '#44403c',
    clothPrimary: '#4c1d95',
    clothSecondary: '#292524',
    clothTrim: '#f59e0b',
    beltColor: '#3b0764',
    buckleColor: '#fbbf24',
    armorPrimary: '#f59e0b',
    armorTrim: '#fde68a',
    armorMetalness: 0.58,
    armorRoughness: 0.3,
    bootColor: '#292524',
    soleColor: '#090d16',
    gloveColor: '#f8dfd0',
    bareChest: false,
    lowShimmer: false,
  },
  assassin: {
    skinBase: '#f0cbb2',
    skinShadow: '#cf9b7c',
    blush: '#df8884',
    irisTop: '#334155',
    irisBottom: '#94a3b8',
    brow: '#4a2c18',
    lip: '#be706f',
    sternEyes: false,
    narrowEyes: true,
    hairBase: '#5c3a21',
    hairShadow: '#362011',
    hairHighlight: '#855836',
    clothPrimary: '#1f2430',
    clothSecondary: '#2b313f',
    clothTrim: '#94a3b8',
    beltColor: '#11151d',
    buckleColor: '#cbd5e1',
    armorPrimary: '#232834',
    armorTrim: '#94a3b8',
    armorMetalness: 0.25,
    armorRoughness: 0.48,
    bootColor: '#090d16',
    soleColor: '#090d16',
    gloveColor: '#11151d',
    bareChest: false,
    lowShimmer: false,
  },
  berserker: {
    skinBase: '#d4a373',
    skinShadow: '#b07b4d',
    blush: '#c9785d',
    irisTop: '#92400e',
    irisBottom: '#fbbf24',
    brow: '#78350f',
    lip: '#b0705e',
    sternEyes: true,
    narrowEyes: false,
    hairBase: '#c4953f',
    hairShadow: '#8c641d',
    hairHighlight: '#fde047',
    clothPrimary: '#283447',
    clothSecondary: '#5c3a21',
    clothTrim: '#b45309',
    beltColor: '#452815',
    buckleColor: '#d97706',
    armorPrimary: '#57534e',
    armorTrim: '#94a3b8',
    armorMetalness: 0.54,
    armorRoughness: 0.34,
    bootColor: '#4a2c18',
    soleColor: '#292524',
    gloveColor: '#d4a373',
    bareChest: true,
    lowShimmer: false,
  },
};

function applySkinOverride(base: HeroAtlasPalette, skinId: CharacterSkinId): HeroAtlasPalette {
  if (skinId === 'default') return base;
  if (skinId === 'obsidian') {
    return {
      ...base,
      clothPrimary: '#1e1b2e',
      clothSecondary: '#312e4a',
      clothTrim: '#a855f7',
      armorPrimary: '#3f3f46',
      armorTrim: '#c084fc',
      buckleColor: '#c084fc',
    };
  }
  if (skinId === 'radiant') {
    return {
      ...base,
      clothPrimary: '#f8fafc',
      clothSecondary: '#e0f2fe',
      clothTrim: '#f59e0b',
      armorPrimary: '#fef3c7',
      armorTrim: '#f59e0b',
      buckleColor: '#fbbf24',
    };
  }
  if (skinId === 'verdant') {
    return {
      ...base,
      clothPrimary: '#14532d',
      clothSecondary: '#ecfdf5',
      clothTrim: '#34d399',
      armorPrimary: '#94a3b8',
      armorTrim: '#34d399',
      buckleColor: '#34d399',
    };
  }
  // crimson
  return {
    ...base,
    clothPrimary: '#7f1d1d',
    clothSecondary: '#1f2937',
    clothTrim: '#fbbf24',
    armorPrimary: '#991b1b',
    armorTrim: '#fbbf24',
    buckleColor: '#fbbf24',
  };
}

export interface CharacterTextureBundle {
  key: string;
  resolution: number;
  albedoMap: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  ormMap: THREE.CanvasTexture;
}

interface CachedTextureEntry {
  bundle: CharacterTextureBundle;
  refCount: number;
}

const makeCanvas = (size: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
};

/** Converts normalized UV rect to Canvas2D pixel box (accounting for Three.js flipY = true). */
function rectToPx(rect: AtlasRect, size: number) {
  const x = rect.u0 * size;
  const w = (rect.u1 - rect.u0) * size;
  const y = (1 - rect.v1) * size;
  const h = (rect.v1 - rect.v0) * size;
  return { x, y, w, h, cx: x + w * 0.5, cy: y + h * 0.5 };
}

function finalizeAtlasTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas) as any;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a Sobel tangent-space normal map from an offscreen grayscale height canvas.
 * Keeps flat/skin regions at (128, 128, 255) so painted faces stay smooth without facet wobble.
 */
function buildNormalFromHeightCanvas(
  heightCanvas: HTMLCanvasElement,
  strength = 1.85
): HTMLCanvasElement {
  const size = heightCanvas.width;
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, size, size).data;

  const outCanvas = makeCanvas(size);
  const oCtx = outCanvas.getContext('2d')!;
  const outImg = oCtx.createImageData(size, size);
  const dst = outImg.data;

  const sampleH = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(size - 1, x));
    const cy = Math.max(0, Math.min(size - 1, y));
    return src[(cy * size + cx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const nx = -dx;
      const ny = dy;
      const nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);

      const o = (y * size + x) * 4;
      dst[o] = Math.round(((nx * invLen) * 0.5 + 0.5) * 255);
      dst[o + 1] = Math.round(((ny * invLen) * 0.5 + 0.5) * 255);
      dst[o + 2] = Math.round(((nz * invLen) * 0.5 + 0.5) * 255);
      dst[o + 3] = 255;
    }
  }
  oCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

function packOrmColor(maskId: number, roughness: number, metalness: number): string {
  const r = Math.round(THREE.MathUtils.clamp(maskId, 0, 1) * 255);
  const g = Math.round(THREE.MathUtils.clamp(roughness, 0.04, 1) * 255);
  const b = Math.round(THREE.MathUtils.clamp(metalness, 0, 1) * 255);
  return `rgb(${r},${g},${b})`;
}

function paintHeroAtlasCanvases(
  cls: ServantClass,
  skinId: CharacterSkinId,
  size: number
): { albedo: HTMLCanvasElement; normal: HTMLCanvasElement; orm: HTMLCanvasElement } {
  const p = applySkinOverride(BASE_HERO_PALETTES[cls], skinId);
  const albedo = makeCanvas(size);
  const orm = makeCanvas(size);
  const height = makeCanvas(size);

  const a = albedo.getContext('2d')!;
  const o = orm.getContext('2d')!;
  const h = height.getContext('2d')!;

  // Base clear backgrounds (prevents mipmap edge bleeding across gutters)
  a.fillStyle = p.clothPrimary;
  a.fillRect(0, 0, size, size);
  o.fillStyle = packOrmColor(0.4, 0.8, 0.0);
  o.fillRect(0, 0, size, size);
  // Neutral mid-height 128 on heightmap so face/skin has zero facet distortion
  h.fillStyle = 'rgb(128,128,128)';
  h.fillRect(0, 0, size, size);

  const pad = Math.max(6, Math.round(size * 0.015));

  // =========================================================================
  // 1. FACE / HEAD REGION (Smooth skin gradient + crisp painted eyes/brows/lips)
  // =========================================================================
  const fRect = rectToPx(CHAR_UV_ATLAS.face, size);
  a.save();
  a.beginPath();
  a.rect(fRect.x - pad, fRect.y - pad, fRect.w + pad * 2, fRect.h + pad * 2);
  a.clip();

  const skinGrad = a.createRadialGradient(
    fRect.cx,
    fRect.y + fRect.h * 0.45,
    fRect.w * 0.06,
    fRect.cx,
    fRect.y + fRect.h * 0.5,
    fRect.w * 0.58
  );
  skinGrad.addColorStop(0, p.skinBase);
  skinGrad.addColorStop(0.7, p.skinBase);
  skinGrad.addColorStop(1, p.skinShadow);
  a.fillStyle = skinGrad;
  a.fillRect(fRect.x - pad, fRect.y - pad, fRect.w + pad * 2, fRect.h + pad * 2);

  // Soft chin & jaw shadow at bottom of face island
  const jawGrad = a.createLinearGradient(0, fRect.y + fRect.h * 0.72, 0, fRect.y + fRect.h);
  jawGrad.addColorStop(0, 'rgba(0,0,0,0)');
  jawGrad.addColorStop(1, p.skinShadow);
  a.fillStyle = jawGrad;
  a.fillRect(fRect.x - pad, fRect.y + fRect.h * 0.72, fRect.w + pad * 2, fRect.h * 0.28 + pad);

  // Subtle blush under eyes + bridge of nose
  for (const dir of [-1, 1]) {
    const bx = fRect.cx + dir * fRect.w * 0.125;
    const by = fRect.y + fRect.h * 0.625;
    const blushG = a.createRadialGradient(bx, by, 0, bx, by, fRect.w * 0.085);
    blushG.addColorStop(0, p.blush + '66');
    blushG.addColorStop(1, p.blush + '00');
    a.fillStyle = blushG;
    a.beginPath();
    a.arc(bx, by, fRect.w * 0.085, 0, Math.PI * 2);
    a.fill();
  }

  // Soft painted nose shadow & highlight
  a.fillStyle = 'rgba(130, 72, 52, 0.22)';
  a.beginPath();
  a.ellipse(fRect.cx, fRect.y + fRect.h * 0.645, fRect.w * 0.02, fRect.h * 0.024, 0, 0, Math.PI * 2);
  a.fill();
  a.fillStyle = 'rgba(255, 248, 240, 0.35)';
  a.beginPath();
  a.ellipse(fRect.cx, fRect.y + fRect.h * 0.59, fRect.w * 0.011, fRect.h * 0.045, 0, 0, Math.PI * 2);
  a.fill();

  // Stylized painted eyes (sclera + iris gradient + pupil + catchlights + crisp upper lash)
  const eyeY = fRect.y + fRect.h * 0.555;
  const eyeHalfX = fRect.w * 0.105;
  const eyeW = fRect.w * 0.072;
  const eyeH = fRect.h * (p.narrowEyes ? 0.038 : 0.056);

  for (const dir of [-1, 1]) {
    const ex = fRect.cx + dir * eyeHalfX;
    a.save();
    a.translate(ex, eyeY);
    if (p.narrowEyes || p.sternEyes) {
      a.rotate(dir * (p.narrowEyes ? -0.09 : -0.07));
    }

    // Eye socket tint
    a.fillStyle = 'rgba(92, 52, 42, 0.18)';
    a.beginPath();
    a.ellipse(0, -eyeH * 0.15, eyeW * 1.16, eyeH * 1.15, 0, 0, Math.PI * 2);
    a.fill();

    // Sclera
    a.fillStyle = '#f8fafc';
    a.beginPath();
    a.ellipse(0, 0, eyeW, eyeH * 0.86, 0, 0, Math.PI * 2);
    a.fill();

    // Clip iris inside sclera
    a.save();
    a.beginPath();
    a.ellipse(0, 0, eyeW, eyeH * 0.86, 0, 0, Math.PI * 2);
    a.clip();

    const irisR = eyeH * 0.82;
    const irisGrad = a.createLinearGradient(0, -irisR, 0, irisR);
    irisGrad.addColorStop(0, p.irisTop);
    irisGrad.addColorStop(1, p.irisBottom);
    a.fillStyle = irisGrad;
    a.beginPath();
    a.ellipse(-dir * eyeW * 0.06, eyeH * 0.05, irisR * 0.88, irisR, 0, 0, Math.PI * 2);
    a.fill();

    // Dark pupil center
    a.fillStyle = '#0f172a';
    a.beginPath();
    a.ellipse(-dir * eyeW * 0.06, eyeH * 0.05, irisR * 0.4, irisR * 0.48, 0, 0, Math.PI * 2);
    a.fill();

    // Specular catchlights
    a.fillStyle = '#ffffff';
    a.beginPath();
    a.arc(-eyeW * 0.22, -eyeH * 0.26, irisR * 0.26, 0, Math.PI * 2);
    a.fill();
    a.beginPath();
    a.arc(eyeW * 0.18, eyeH * 0.28, irisR * 0.13, 0, Math.PI * 2);
    a.fill();
    a.restore();

    // Crisp upper lash line with subtle wing
    a.strokeStyle = '#18181b';
    a.lineWidth = Math.max(2, size * 0.0046);
    a.lineCap = 'round';
    a.beginPath();
    a.moveTo(-eyeW * 1.12, eyeH * 0.1);
    a.quadraticCurveTo(0, -eyeH * 1.05, eyeW * 1.14, eyeH * 0.04);
    a.stroke();

    // Subtle lower lash hint
    a.strokeStyle = 'rgba(24, 24, 27, 0.45)';
    a.lineWidth = Math.max(1, size * 0.002);
    a.beginPath();
    a.moveTo(-eyeW * 0.72, eyeH * 0.82);
    a.quadraticCurveTo(0, eyeH * 1.0, eyeW * 0.72, eyeH * 0.82);
    a.stroke();

    a.restore();

    // Painted expressive eyebrows
    const brX = fRect.cx + dir * eyeHalfX * 0.98;
    const brY = fRect.y + fRect.h * 0.455;
    a.save();
    a.translate(brX, brY);
    a.rotate(dir * (p.sternEyes ? -0.22 : p.narrowEyes ? -0.14 : 0.06));
    a.strokeStyle = p.brow;
    a.lineWidth = Math.max(2, size * 0.0058);
    a.lineCap = 'round';
    a.beginPath();
    a.moveTo(-eyeW * 1.0, 0);
    a.quadraticCurveTo(0, -eyeH * 0.35, eyeW * 1.0, eyeH * 0.15);
    a.stroke();
    a.restore();
  }

  // Painted mouth / lips
  const lipY = fRect.y + fRect.h * 0.755;
  a.strokeStyle = p.lip;
  a.lineWidth = Math.max(1.5, size * 0.004);
  a.lineCap = 'round';
  a.beginPath();
  a.moveTo(fRect.cx - fRect.w * 0.055, lipY);
  a.quadraticCurveTo(fRect.cx, lipY + fRect.h * (p.sternEyes ? -0.006 : 0.012), fRect.cx + fRect.w * 0.055, lipY);
  a.stroke();
  a.restore();

  // Face ORM: Skin SSS mask (0.12), soft satin roughness (0.64), zero metal
  o.fillStyle = packOrmColor(0.12, 0.64, 0.0);
  o.fillRect(fRect.x - pad, fRect.y - pad, fRect.w + pad * 2, fRect.h + pad * 2);

  // =========================================================================
  // 2. HAIR REGION (Root-to-tip painterly strands + sheen band)
  // =========================================================================
  const hRect = rectToPx(CHAR_UV_ATLAS.hair, size);
  const hairGrad = a.createLinearGradient(0, hRect.y, 0, hRect.y + hRect.h);
  hairGrad.addColorStop(0, p.hairShadow);
  hairGrad.addColorStop(0.28, p.hairBase);
  hairGrad.addColorStop(0.46, p.hairHighlight);
  hairGrad.addColorStop(0.68, p.hairBase);
  hairGrad.addColorStop(1, p.hairShadow);
  a.fillStyle = hairGrad;
  a.fillRect(hRect.x - pad, hRect.y - pad, hRect.w + pad * 2, hRect.h + pad * 2);

  // Vertical hand-painted strand streaks (albedo + height grooves)
  const strandCount = 34;
  for (let i = 0; i < strandCount; i++) {
    const sx = hRect.x + (i / strandCount) * hRect.w;
    const sw = hRect.w / strandCount;
    a.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)';
    a.fillRect(sx, hRect.y, sw * 0.48, hRect.h);
    h.fillStyle = i % 2 === 0 ? 'rgb(154,154,154)' : 'rgb(106,106,106)';
    h.fillRect(sx, hRect.y, sw * 0.5, hRect.h);
  }
  o.fillStyle = packOrmColor(0.68, 0.48, 0.04);
  o.fillRect(hRect.x - pad, hRect.y - pad, hRect.w + pad * 2, hRect.h + pad * 2);

  // =========================================================================
  // 3. TORSO / GARMENT / ARMOR / BELT / SKIRT REGION
  // =========================================================================
  const tRect = rectToPx(CHAR_UV_ATLAS.torso, size);
  a.save();
  a.beginPath();
  a.rect(tRect.x - pad, tRect.y - pad, tRect.w + pad * 2, tRect.h + pad * 2);
  a.clip();

  // Horizontal layout inside torso island:
  // Top 18%: Collar / shoulders
  // Upper 35%: Chest / Cuirass (or bare chest skin for Berserker)
  // Middle 14%: Waist Belt & Buckle + Cross straps
  // Lower 33%: Skirt / Gown / Trench Coat + decorative hem trim
  const collarH = tRect.h * 0.16;
  const chestH = tRect.h * 0.38;
  const beltH = tRect.h * 0.13;
  const skirtH = tRect.h * 0.33;

  // Base cloth/chest fill
  a.fillStyle = p.bareChest ? p.skinBase : p.clothPrimary;
  a.fillRect(tRect.x - pad, tRect.y - pad, tRect.w + pad * 2, tRect.h + pad * 2);

  // Collar band at top
  a.fillStyle = p.clothSecondary;
  a.fillRect(tRect.x - pad, tRect.y - pad, tRect.w + pad * 2, collarH + pad);
  a.fillStyle = p.clothTrim;
  a.fillRect(tRect.x - pad, tRect.y + collarH - size * 0.01, tRect.w + pad * 2, size * 0.01);

  // Chest armor plate / quilted stitching detail
  const chestTop = tRect.y + collarH;
  if (!p.bareChest) {
    // Stylized vertical cloth pleats & fold shading
    for (let i = 0; i < 12; i++) {
      const fx = tRect.x + (i / 12) * tRect.w;
      const g = a.createLinearGradient(fx, 0, fx + tRect.w / 12, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.06)');
      g.addColorStop(0.5, 'rgba(0,0,0,0.0)');
      g.addColorStop(1, 'rgba(0,0,0,0.14)');
      a.fillStyle = g;
      a.fillRect(fx, chestTop, tRect.w / 12, tRect.h - collarH);
    }

    // Center front armored chest / filigree emblem
    const frontX = tRect.cx - tRect.w * 0.22;
    const frontW = tRect.w * 0.44;
    if (cls === 'saber' || cls === 'lancer') {
      a.fillStyle = p.armorPrimary;
      a.fillRect(frontX, chestTop + chestH * 0.08, frontW, chestH * 0.84);
      a.strokeStyle = p.armorTrim;
      a.lineWidth = Math.max(2, size * 0.006);
      a.strokeRect(frontX + 4, chestTop + chestH * 0.12, frontW - 8, chestH * 0.76);
      // Center filigree crest
      a.fillStyle = p.armorTrim;
      a.fillRect(tRect.cx - frontW * 0.09, chestTop + chestH * 0.16, frontW * 0.18, chestH * 0.68);
    } else if (cls === 'caster') {
      a.strokeStyle = p.clothTrim;
      a.lineWidth = Math.max(2, size * 0.006);
      a.strokeRect(frontX + 4, chestTop + chestH * 0.1, frontW - 8, chestH * 0.8);
    } else {
      // Leather cross-strap & quilted diamond stitching for Archer / Rider / Assassin
      a.strokeStyle = p.beltColor;
      a.lineWidth = Math.max(4, size * 0.016);
      a.beginPath();
      a.moveTo(tRect.x, chestTop);
      a.lineTo(tRect.x + tRect.w, chestTop + chestH);
      a.stroke();
      a.strokeStyle = 'rgba(255,255,255,0.2)';
      a.lineWidth = Math.max(1, size * 0.0025);
      a.setLineDash([4, 4]);
      a.stroke();
      a.setLineDash([]);
    }
  } else {
    // Berserker chest muscle shading + diagonal harness strap
    a.fillStyle = p.skinShadow + '55';
    a.fillRect(tRect.cx - tRect.w * 0.012, chestTop + chestH * 0.15, tRect.w * 0.024, chestH * 0.75);
    a.strokeStyle = p.beltColor;
    a.lineWidth = Math.max(5, size * 0.022);
    a.beginPath();
    a.moveTo(tRect.x, chestTop);
    a.lineTo(tRect.x + tRect.w, chestTop + chestH);
    a.moveTo(tRect.x + tRect.w, chestTop);
    a.lineTo(tRect.x, chestTop + chestH);
    a.stroke();
  }

  // Waist belt + clasp buckle
  const beltY = chestTop + chestH;
  a.fillStyle = p.beltColor;
  a.fillRect(tRect.x - pad, beltY, tRect.w + pad * 2, beltH);
  // Belt stitching
  a.strokeStyle = 'rgba(255,245,220,0.35)';
  a.lineWidth = Math.max(1, size * 0.0025);
  a.setLineDash([size * 0.007, size * 0.005]);
  a.beginPath();
  a.moveTo(tRect.x, beltY + beltH * 0.2);
  a.lineTo(tRect.x + tRect.w, beltY + beltH * 0.2);
  a.moveTo(tRect.x, beltY + beltH * 0.8);
  a.lineTo(tRect.x + tRect.w, beltY + beltH * 0.8);
  a.stroke();
  a.setLineDash([]);
  // Buckle at center front
  const bkW = tRect.w * 0.11;
  a.fillStyle = p.buckleColor;
  a.fillRect(tRect.cx - bkW * 0.5, beltY - 2, bkW, beltH + 4);
  a.fillStyle = p.beltColor;
  a.fillRect(tRect.cx - bkW * 0.24, beltY + beltH * 0.25, bkW * 0.48, beltH * 0.5);

  // Skirt / Lower tunic + hem trim band
  const skirtY = beltY + beltH;
  a.fillStyle = cls === 'rider' ? p.clothSecondary : p.clothPrimary;
  a.fillRect(tRect.x - pad, skirtY, tRect.w + pad * 2, skirtH + pad);
  // Hem band
  const hemH = skirtH * 0.28;
  a.fillStyle = cls === 'saber' ? '#f8fafc' : p.clothTrim;
  a.fillRect(tRect.x - pad, skirtY + skirtH - hemH, tRect.w + pad * 2, hemH + pad);
  a.restore();

  // Torso ORM & heightmap (armor plate bevels, belt groove, fabric folds)
  o.fillStyle = packOrmColor(0.42, 0.82, 0.0);
  o.fillRect(tRect.x - pad, tRect.y - pad, tRect.w + pad * 2, tRect.h + pad * 2);
  if (p.bareChest) {
    o.fillStyle = packOrmColor(0.12, 0.64, 0.0);
    o.fillRect(tRect.x - pad, chestTop, tRect.w + pad * 2, chestH);
  } else if (cls === 'saber' || cls === 'lancer') {
    o.fillStyle = packOrmColor(
      p.lowShimmer ? 0.52 : 0.96,
      p.armorRoughness,
      p.armorMetalness
    );
    o.fillRect(tRect.cx - tRect.w * 0.22, chestTop + chestH * 0.08, tRect.w * 0.44, chestH * 0.84);
  }
  // Belt leather ORM + buckle metal ORM
  o.fillStyle = packOrmColor(0.82, 0.54, 0.08);
  o.fillRect(tRect.x - pad, beltY, tRect.w + pad * 2, beltH);
  o.fillStyle = packOrmColor(0.96, 0.26, 0.72);
  o.fillRect(tRect.cx - tRect.w * 0.055, beltY - 2, tRect.w * 0.11, beltH + 4);

  // Heightmap ridges on torso: belt raised bevel, pleats, hem seam
  h.fillStyle = 'rgb(168,168,168)';
  h.fillRect(tRect.x, beltY, tRect.w, beltH);
  h.fillStyle = 'rgb(198,198,198)';
  h.fillRect(tRect.cx - tRect.w * 0.055, beltY, tRect.w * 0.11, beltH);
  for (let i = 0; i < 12; i++) {
    const fx = tRect.x + (i / 12) * tRect.w;
    h.fillStyle = i % 2 === 0 ? 'rgb(148,148,148)' : 'rgb(112,112,112)';
    h.fillRect(fx, skirtY, tRect.w / 24, skirtH);
  }

  // =========================================================================
  // 4. LIMBS & BOOTS REGION (Stacked vertical bands: sleeves -> gloves -> greaves -> boots -> soles)
  // =========================================================================
  const lRect = rectToPx(CHAR_UV_ATLAS.limbs, size);
  const bandDefs = [
    { top: 0.0, h: 0.2, color: p.bareChest ? p.skinBase : p.clothPrimary, mask: p.bareChest ? 0.12 : 0.42, rough: p.bareChest ? 0.64 : 0.82, metal: 0.0 },
    { top: 0.2, h: 0.2, color: cls === 'lancer' || cls === 'saber' || cls === 'rider' ? p.armorPrimary : p.clothSecondary, mask: cls === 'caster' || cls === 'archer' ? 0.45 : 0.92, rough: cls === 'caster' ? 0.78 : p.armorRoughness, metal: cls === 'caster' ? 0.0 : p.armorMetalness },
    { top: 0.4, h: 0.14, color: p.gloveColor, mask: p.gloveColor === p.skinBase ? 0.12 : 0.82, rough: 0.56, metal: 0.08 },
    { top: 0.54, h: 0.22, color: p.armorPrimary, mask: 0.92, rough: p.armorRoughness, metal: p.armorMetalness },
    { top: 0.76, h: 0.14, color: p.bootColor, mask: 0.82, rough: 0.52, metal: 0.12 },
    { top: 0.9, h: 0.1, color: p.soleColor, mask: 0.4, rough: 0.88, metal: 0.0 },
  ];
  for (const band of bandDefs) {
    const by = lRect.y + band.top * lRect.h;
    const bh = band.h * lRect.h;
    a.fillStyle = band.color;
    a.fillRect(lRect.x - pad, by, lRect.w + pad * 2, bh + 2);
    // Subtle wrap seam highlight
    a.fillStyle = 'rgba(255,255,255,0.12)';
    a.fillRect(lRect.x - pad, by, lRect.w + pad * 2, Math.max(2, size * 0.004));
    h.fillStyle = 'rgb(154,154,154)';
    h.fillRect(lRect.x, by, lRect.w, Math.max(2, size * 0.006));
    o.fillStyle = packOrmColor(band.mask, band.rough, band.metal);
    o.fillRect(lRect.x - pad, by, lRect.w + pad * 2, bh + 2);
  }
  // Painted boot cuff trim & strap accent
  a.fillStyle = p.clothTrim;
  a.fillRect(lRect.x - pad, lRect.y + lRect.h * 0.75, lRect.w + pad * 2, Math.max(3, size * 0.008));

  return {
    albedo,
    normal: buildNormalFromHeightCanvas(height, 1.85),
    orm,
  };
}

function paintEnemyAtlasCanvases(
  kind: ZombieKind,
  size: number
): { albedo: HTMLCanvasElement; normal: HTMLCanvasElement; orm: HTMLCanvasElement } {
  const albedo = makeCanvas(size);
  const orm = makeCanvas(size);
  const height = makeCanvas(size);

  const a = albedo.getContext('2d')!;
  const o = orm.getContext('2d')!;
  const h = height.getContext('2d')!;

  const palettes: Record<
    ZombieKind,
    {
      flesh: string;
      fleshDark: string;
      cloth: string;
      clothDark: string;
      bone: string;
      eye: string;
      accent: string;
      boneMetal: number;
    }
  > = {
    shambler: {
      flesh: '#8fa086',
      fleshDark: '#5b6953',
      cloth: '#566048',
      clothDark: '#3f4735',
      bone: '#8f3232',
      eye: '#e2e8f0',
      accent: '#7c3636',
      boneMetal: 0.02,
    },
    stalker: {
      flesh: '#695d53',
      fleshDark: '#3f3731',
      cloth: '#4b4037',
      clothDark: '#2c2520',
      bone: '#292524',
      eye: '#fbbf24',
      accent: '#92400e',
      boneMetal: 0.08,
    },
    bloat: {
      flesh: '#67875b',
      fleshDark: '#475e40',
      cloth: '#624e66',
      clothDark: '#433547',
      bone: '#84cc16',
      eye: '#bef264',
      accent: '#a3e635',
      boneMetal: 0.04,
    },
    husk: {
      flesh: '#6b5c50',
      fleshDark: '#463b33',
      cloth: '#5c4e44',
      clothDark: '#455568',
      bone: '#d8c9a5',
      eye: '#f97316',
      accent: '#e8dcc0',
      boneMetal: 0.14,
    },
    shrieker: {
      flesh: '#dce4ed',
      fleshDark: '#94a3b8',
      cloth: '#384f57',
      clothDark: '#26363c',
      bone: '#a8b6c7',
      eye: '#c084fc',
      accent: '#9333ea',
      boneMetal: 0.06,
    },
    boss: {
      flesh: '#5c4e44',
      fleshDark: '#3b302a',
      cloth: '#b03a36',
      clothDark: '#455568',
      bone: '#e2d3ae',
      eye: '#ff2a6d',
      accent: '#fbbf24',
      boneMetal: 0.42,
    },
  };

  const ep = palettes[kind];
  const pad = Math.max(4, Math.round(size * 0.015));

  a.fillStyle = ep.cloth;
  a.fillRect(0, 0, size, size);
  o.fillStyle = packOrmColor(0.4, 0.84, 0.0);
  o.fillRect(0, 0, size, size);
  h.fillStyle = 'rgb(128,128,128)';
  h.fillRect(0, 0, size, size);

  // 1. Head region: hollow undead skull shading + glowing eyes + ragged jaw
  const hd = rectToPx(ENEMY_UV_ATLAS.head, size);
  const hGrad = a.createRadialGradient(hd.cx, hd.cy, hd.w * 0.08, hd.cx, hd.cy, hd.w * 0.56);
  hGrad.addColorStop(0, kind === 'husk' || kind === 'boss' ? ep.bone : ep.flesh);
  hGrad.addColorStop(1, ep.fleshDark);
  a.fillStyle = hGrad;
  a.fillRect(hd.x - pad, hd.y - pad, hd.w + pad * 2, hd.h + pad * 2);

  // Hollow eye sockets + glowing undead eyes
  for (const dir of [-1, 1]) {
    const ex = hd.cx + dir * hd.w * 0.12;
    const ey = hd.y + hd.h * 0.52;
    a.fillStyle = 'rgba(15, 12, 18, 0.72)';
    a.beginPath();
    a.ellipse(ex, ey, hd.w * 0.078, hd.h * 0.068, dir * -0.18, 0, Math.PI * 2);
    a.fill();

    a.fillStyle = ep.eye;
    a.beginPath();
    a.arc(ex, ey, hd.w * 0.036, 0, Math.PI * 2);
    a.fill();
  }
  // Ragged grimacing mouth & teeth ticks
  const my = hd.y + hd.h * 0.76;
  a.fillStyle = '#1e1018';
  a.fillRect(hd.cx - hd.w * 0.14, my - hd.h * 0.035, hd.w * 0.28, hd.h * 0.075);
  a.fillStyle = '#e5dcc5';
  for (let t = -2; t <= 2; t++) {
    a.fillRect(hd.cx + t * hd.w * 0.045 - 2, my - hd.h * 0.032, 3, hd.h * 0.028);
  }
  o.fillStyle = packOrmColor(kind === 'husk' || kind === 'boss' ? 0.7 : 0.25, 0.76, ep.boneMetal);
  o.fillRect(hd.x - pad, hd.y - pad, hd.w + pad * 2, hd.h + pad * 2);

  // 2. Accent / Bone Armor / Spores region
  const ac = rectToPx(ENEMY_UV_ATLAS.accent, size);
  a.fillStyle = ep.bone;
  a.fillRect(ac.x - pad, ac.y - pad, ac.w + pad * 2, ac.h + pad * 2);
  a.strokeStyle = ep.accent;
  a.lineWidth = Math.max(3, size * 0.012);
  a.strokeRect(ac.x + 4, ac.y + 4, ac.w - 8, ac.h - 8);
  o.fillStyle = packOrmColor(0.85, kind === 'boss' ? 0.42 : 0.64, ep.boneMetal);
  o.fillRect(ac.x - pad, ac.y - pad, ac.w + pad * 2, ac.h + pad * 2);

  // 3. Torso region (tattered ribs, scars, pustule veins or armor trim)
  const tr = rectToPx(ENEMY_UV_ATLAS.torso, size);
  a.fillStyle = ep.cloth;
  a.fillRect(tr.x - pad, tr.y - pad, tr.w + pad * 2, tr.h + pad * 2);
  for (let r = 0; r < 6; r++) {
    const ry = tr.y + tr.h * (0.2 + r * 0.12);
    a.fillStyle = ep.clothDark;
    a.fillRect(tr.x, ry, tr.w, tr.h * 0.03);
    h.fillStyle = 'rgb(166,166,166)';
    h.fillRect(tr.x, ry, tr.w, tr.h * 0.03);
  }
  if (kind === 'shambler' || kind === 'bloat') {
    a.fillStyle = ep.accent;
    a.beginPath();
    a.ellipse(tr.cx, tr.cy - tr.h * 0.06, tr.w * 0.16, tr.h * 0.18, 0, 0, Math.PI * 2);
    a.fill();
  } else if (kind === 'husk' || kind === 'boss') {
    a.fillStyle = ep.bone;
    a.fillRect(tr.cx - tr.w * 0.28, tr.y + tr.h * 0.12, tr.w * 0.56, tr.h * 0.52);
    a.strokeStyle = ep.accent;
    a.lineWidth = Math.max(3, size * 0.01);
    a.strokeRect(tr.cx - tr.w * 0.28, tr.y + tr.h * 0.12, tr.w * 0.56, tr.h * 0.52);
  }
  o.fillStyle = packOrmColor(0.4, 0.86, ep.boneMetal);
  o.fillRect(tr.x - pad, tr.y - pad, tr.w + pad * 2, tr.h + pad * 2);

  // 4. Limbs & claws
  const lb = rectToPx(ENEMY_UV_ATLAS.limbs, size);
  a.fillStyle = ep.flesh;
  a.fillRect(lb.x - pad, lb.y - pad, lb.w + pad * 2, lb.h * 0.55);
  a.fillStyle = ep.clothDark;
  a.fillRect(lb.x - pad, lb.y + lb.h * 0.55, lb.w + pad * 2, lb.h * 0.35);
  a.fillStyle = ep.bone;
  a.fillRect(lb.x - pad, lb.y + lb.h * 0.88, lb.w + pad * 2, lb.h * 0.12 + pad);
  o.fillStyle = packOrmColor(0.32, 0.8, 0.05);
  o.fillRect(lb.x - pad, lb.y - pad, lb.w + pad * 2, lb.h + pad * 2);

  return {
    albedo: albedo,
    normal: buildNormalFromHeightCanvas(height, 1.5),
    orm,
  };
}

export function getHeroResolutionForTier(tier: QualityTier): number {
  return tier === 'low' ? 512 : 1024;
}

export function getEnemyResolutionForTier(kind: ZombieKind, tier: QualityTier): number {
  if (tier === 'low') return kind === 'boss' ? 512 : 256;
  return 512;
}

/**
 * Reference-counted GPU texture atlas cache for heroes (supporting skin/outfit swaps
 * without duplicating geometry or leaking GPU textures) and enemies.
 */
export class CharacterTextureCache {
  private entries = new Map<string, CachedTextureEntry>();

  public acquireHeroSkin(
    cls: ServantClass,
    skinId: CharacterSkinId = 'default',
    tier: QualityTier = 'high'
  ): CharacterTextureBundle {
    const res = getHeroResolutionForTier(tier);
    const key = `hero:${cls}:${skinId}:${res}`;
    const existing = this.entries.get(key);
    if (existing) {
      existing.refCount++;
      return existing.bundle;
    }

    const canvases = paintHeroAtlasCanvases(cls, skinId, res);
    const bundle: CharacterTextureBundle = {
      key,
      resolution: res,
      albedoMap: finalizeAtlasTexture(canvases.albedo, true),
      normalMap: finalizeAtlasTexture(canvases.normal, false),
      ormMap: finalizeAtlasTexture(canvases.orm, false),
    };
    this.entries.set(key, { bundle, refCount: 1 });
    return bundle;
  }

  public acquireEnemyAtlas(kind: ZombieKind, tier: QualityTier = 'high'): CharacterTextureBundle {
    const res = getEnemyResolutionForTier(kind, tier);
    const key = `enemy:${kind}:${res}`;
    const existing = this.entries.get(key);
    if (existing) {
      existing.refCount++;
      return existing.bundle;
    }

    const canvases = paintEnemyAtlasCanvases(kind, res);
    const bundle: CharacterTextureBundle = {
      key,
      resolution: res,
      albedoMap: finalizeAtlasTexture(canvases.albedo, true),
      normalMap: finalizeAtlasTexture(canvases.normal, false),
      ormMap: finalizeAtlasTexture(canvases.orm, false),
    };
    this.entries.set(key, { bundle, refCount: 1 });
    return bundle;
  }

  public release(key: string | null | undefined): void {
    if (!key) return;
    const entry = this.entries.get(key);
    if (!entry) return;
    entry.refCount--;
    if (entry.refCount <= 0) {
      entry.bundle.albedoMap.dispose();
      entry.bundle.normalMap.dispose();
      entry.bundle.ormMap.dispose();
      this.entries.delete(key);
    }
  }

  public disposeAll(): void {
    for (const entry of this.entries.values()) {
      entry.bundle.albedoMap.dispose();
      entry.bundle.normalMap.dispose();
      entry.bundle.ormMap.dispose();
    }
    this.entries.clear();
  }
}

const cacheByRegistry = new WeakMap<ResourceRegistry, CharacterTextureCache>();

export function getCharacterTextureCache(registry: ResourceRegistry): CharacterTextureCache {
  let cache = cacheByRegistry.get(registry);
  if (!cache) {
    cache = new CharacterTextureCache();
    cacheByRegistry.set(registry, cache);
    registry.trackDisposable(cache);
  }
  return cache;
}
