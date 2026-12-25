// @ts-nocheck
import * as THREE from './three-shim';
import { RENDER_LAYERS, SHADOW_MAP_SIZE_LOW_RAM } from './constants';
import { MaterialPalette, ResourceRegistry } from './materials';
import { QualityTier } from './layerBloomPass';

/**
 * Realistic Daylight Lighting, Shadow & Procedural PBR Shader Module
 * Centralizes tone mapping, sun/fill rig, procedural canvas PBR maps,
 * grounding shadow pass, and animated GLSL fountain water shaders.
 */

export const REALISTIC_VISUAL_CONFIG = {
  toneMappingExposure: 1.04,
  sunColor: 0xfff3d6,
  sunIntensity: 2.38,
  // Warm Golden-Hour / Late Afternoon light from Top-Left -> Bottom-Right
  sunOffset: { x: -20, y: 36, z: -32 },
  shadowMapSize: 2048,
  shadowBias: -0.00035,
  shadowNormalBias: 0.022,
  shadowFrustumHalf: 30,
  hemiSkyColor: 0xb8e2f8,
  hemiGroundColor: 0x5c6e58,
  hemiIntensity: 0.92,
} as const;

export interface ProceduralPbrMapSet {
  travertineDiffuse: THREE.CanvasTexture;
  travertineBump: THREE.CanvasTexture;
  travertineRoughness: THREE.CanvasTexture;
  terracottaDiffuse: THREE.CanvasTexture;
  terracottaBump: THREE.CanvasTexture;
  terracottaRoughness: THREE.CanvasTexture;
  grassDiffuse: THREE.CanvasTexture;
  grassBump: THREE.CanvasTexture;
  foliageDiffuse: THREE.CanvasTexture;
  foliageBump: THREE.CanvasTexture;
  woodDiffuse: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  solarDiffuse: THREE.CanvasTexture;
  solarRoughness: THREE.CanvasTexture;
}

export interface RealisticVisualsController {
  maps: ProceduralPbrMapSet;
  applyToSubtree: (root: THREE.Object3D) => void;
  update: (elapsed: number) => void;
}

function makePrng(seedInit: number): () => number {
  let s = seedInit % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makeCanvasTexture(
  canvas: HTMLCanvasElement,
  registry: ResourceRegistry,
  isColor: boolean,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = registry.trackTex(new THREE.CanvasTexture(canvas));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, maxAniso);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function drawWrapped(
  size: number,
  x: number,
  y: number,
  drawFn: (wx: number, wy: number) => void
): void {
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      drawFn(x + ox * size, y + oy * size);
    }
  }
}

/**
 * Generates procedural travertine/limestone paver diffuse, bump, and roughness maps.
 */
function buildTravertineMaps(
  registry: ResourceRegistry,
  maxAniso: number
): Pick<ProceduralPbrMapSet, 'travertineDiffuse' | 'travertineBump' | 'travertineRoughness'> {
  const size = 512;
  const rand = makePrng(4111);

  const diffC = document.createElement('canvas');
  diffC.width = size;
  diffC.height = size;
  const dCtx = diffC.getContext('2d')!;

  const bumpC = document.createElement('canvas');
  bumpC.width = size;
  bumpC.height = size;
  const bCtx = bumpC.getContext('2d')!;

  const roughC = document.createElement('canvas');
  roughC.width = size;
  roughC.height = size;
  const rCtx = roughC.getContext('2d')!;

  // Grout base: darker recessed crevices
  dCtx.fillStyle = '#9e8d75';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#3c3c3c';
  bCtx.fillRect(0, 0, size, size);
  // Roughness 0.90 (~230) in grout
  rCtx.fillStyle = 'rgb(232, 232, 232)';
  rCtx.fillRect(0, 0, size, size);

  const grid = 4;
  const step = size / grid;
  const tileColors = ['#dfd2bc', '#d8c9b0', '#e5dac6', '#d2c2a8', '#e1d5c0'];

  for (let ty = 0; ty < grid; ty++) {
    const rowShift = (ty % 2) * (step * 0.5);
    for (let tx = -1; tx <= grid; tx++) {
      const x = tx * step + rowShift + 3;
      const y = ty * step + 3;
      const w = step - 6;
      const h = step - 6;
      const base = tileColors[Math.floor(rand() * tileColors.length)];

      // Diffuse paver
      dCtx.fillStyle = base;
      dCtx.beginPath();
      dCtx.roundRect(x, y, w, h, 6);
      dCtx.fill();

      // Subtle bevel highlight & crevice AO inside tile border
      const grad = dCtx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, 'rgba(255, 248, 234, 0.22)');
      grad.addColorStop(0.5, 'rgba(255, 248, 234, 0)');
      grad.addColorStop(1, 'rgba(110, 92, 70, 0.20)');
      dCtx.fillStyle = grad;
      dCtx.beginPath();
      dCtx.roundRect(x, y, w, h, 6);
      dCtx.fill();

      dCtx.strokeStyle = 'rgba(95, 80, 62, 0.25)';
      dCtx.lineWidth = 2;
      dCtx.beginPath();
      dCtx.roundRect(x + 1, y + 1, w - 2, h - 2, 5);
      dCtx.stroke();

      // Bump height for tile face
      const bVal = 175 + Math.floor(rand() * 35);
      bCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bCtx.beginPath();
      bCtx.roundRect(x, y, w, h, 6);
      bCtx.fill();

      // Roughness per-tile variation in 0.82 - 0.89 (209..227)
      const rVal = 210 + Math.floor(rand() * 18);
      rCtx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      rCtx.beginPath();
      rCtx.roundRect(x, y, w, h, 6);
      rCtx.fill();
    }
  }

  // Fine stone grain noise across all 3 maps
  for (let i = 0; i < 2400; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const rad = 0.8 + rand() * 2.0;
    const light = rand() > 0.5;
    dCtx.globalAlpha = 0.06 + rand() * 0.08;
    dCtx.fillStyle = light ? '#f7f1e6' : '#85735c';
    dCtx.fillRect(px, py, rad, rad);

    bCtx.globalAlpha = 0.14;
    bCtx.fillStyle = light ? '#e0e0e0' : '#707070';
    bCtx.fillRect(px, py, rad, rad);

    rCtx.globalAlpha = 0.12;
    rCtx.fillStyle = light ? 'rgb(232,232,232)' : 'rgb(206,206,206)';
    rCtx.fillRect(px, py, rad, rad);
  }
  dCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  rCtx.globalAlpha = 1;

  return {
    travertineDiffuse: makeCanvasTexture(diffC, registry, true, maxAniso, 1, 1),
    travertineBump: makeCanvasTexture(bumpC, registry, false, maxAniso, 1, 1),
    travertineRoughness: makeCanvasTexture(roughC, registry, false, maxAniso, 1, 1),
  };
}

/**
 * Generates weathered terracotta brick/tile diffuse & bump maps for walkways & circular pads.
 */
function buildTerracottaMaps(
  registry: ResourceRegistry,
  maxAniso: number
): Pick<ProceduralPbrMapSet, 'terracottaDiffuse' | 'terracottaBump' | 'terracottaRoughness'> {
  const size = 512;
  const rand = makePrng(5227);

  const diffC = document.createElement('canvas');
  diffC.width = size;
  diffC.height = size;
  const dCtx = diffC.getContext('2d')!;

  const bumpC = document.createElement('canvas');
  bumpC.width = size;
  bumpC.height = size;
  const bCtx = bumpC.getContext('2d')!;

  const roughC = document.createElement('canvas');
  roughC.width = size;
  roughC.height = size;
  const rCtx = roughC.getContext('2d')!;

  // Weathered mortar bed (matte ~0.94 roughness)
  dCtx.fillStyle = '#8b6e59';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#363636';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = 'rgb(240, 240, 240)';
  rCtx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;
  const brickPalette = ['#b46344', '#a6573b', '#bc6c4b', '#9b4f35', '#ad5d3f', '#934a31'];

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + shift + 3;
      const y = r * rowH + 3;
      const w = colW - 6;
      const h = rowH - 6;
      const fill = brickPalette[Math.floor(rand() * brickPalette.length)];

      dCtx.fillStyle = fill;
      dCtx.beginPath();
      dCtx.roundRect(x, y, w, h, 5);
      dCtx.fill();

      const grad = dCtx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, 'rgba(248, 212, 182, 0.20)');
      grad.addColorStop(0.55, 'rgba(248, 212, 182, 0)');
      grad.addColorStop(1, 'rgba(68, 30, 18, 0.28)');
      dCtx.fillStyle = grad;
      dCtx.beginPath();
      dCtx.roundRect(x, y, w, h, 5);
      dCtx.fill();

      const bVal = 170 + Math.floor(rand() * 45);
      bCtx.fillStyle = `rgb(${bVal}, ${bVal}, ${bVal})`;
      bCtx.beginPath();
      bCtx.roundRect(x, y, w, h, 5);
      bCtx.fill();

      // Kiln-fired terracotta tile satin-matte contrast (0.72..0.84 -> 184..214)
      const rVal = 184 + Math.floor(rand() * 30);
      rCtx.fillStyle = `rgb(${rVal}, ${rVal}, ${rVal})`;
      rCtx.beginPath();
      rCtx.roundRect(x, y, w, h, 5);
      rCtx.fill();
    }
  }

  // Mineral weathering & grit
  for (let i = 0; i < 2000; i++) {
    const px = rand() * size;
    const py = rand() * size;
    const s = 1 + rand() * 2.2;
    dCtx.globalAlpha = 0.08 + rand() * 0.1;
    dCtx.fillStyle = rand() > 0.5 ? '#e4b898' : '#592919';
    dCtx.fillRect(px, py, s, s);

    bCtx.globalAlpha = 0.15;
    bCtx.fillStyle = rand() > 0.5 ? '#dcdcdc' : '#585858';
    bCtx.fillRect(px, py, s, s);

    rCtx.globalAlpha = 0.14;
    rCtx.fillStyle = rand() > 0.5 ? 'rgb(228,228,228)' : 'rgb(176,176,176)';
    rCtx.fillRect(px, py, s, s);
  }
  dCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;
  rCtx.globalAlpha = 1;

  return {
    terracottaDiffuse: makeCanvasTexture(diffC, registry, true, maxAniso, 1, 1),
    terracottaBump: makeCanvasTexture(bumpC, registry, false, maxAniso, 1, 1),
    terracottaRoughness: makeCanvasTexture(roughC, registry, false, maxAniso, 1, 1),
  };
}

/**
 * Generates multi-tone organic grass noise diffuse & bump maps (olive, deep green, warm patches).
 */
function buildGrassMaps(
  registry: ResourceRegistry,
  maxAniso: number
): Pick<ProceduralPbrMapSet, 'grassDiffuse' | 'grassBump'> {
  const size = 512;
  const rand = makePrng(6337);

  const diffC = document.createElement('canvas');
  diffC.width = size;
  diffC.height = size;
  const dCtx = diffC.getContext('2d')!;

  const bumpC = document.createElement('canvas');
  bumpC.width = size;
  bumpC.height = size;
  const bCtx = bumpC.getContext('2d')!;

  // Luminous warm meadow-green base (multiplies cleanly with lush grass vertex gradients)
  dCtx.fillStyle = '#d4e6b0';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  const patches = ['#bed892', '#b0cd84', '#cce2a4', '#dfecba', '#a4c478', '#d6e8ad'];
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 18 + rand() * 44;
    const ry = 14 + rand() * 34;
    const ang = rand() * Math.PI;
    dCtx.globalAlpha = 0.24 + rand() * 0.20;
    dCtx.fillStyle = patches[Math.floor(rand() * patches.length)];
    drawWrapped(size, x, y, (wx, wy) => {
      dCtx.beginPath();
      dCtx.ellipse(wx, wy, rx, ry, ang, 0, Math.PI * 2);
      dCtx.fill();
    });
  }

  // Fine grass blades & organic bump speckles
  for (let i = 0; i < 2600; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 3 + rand() * 6;
    const tilt = (rand() - 0.5) * 3;
    const bright = rand() > 0.45;
    dCtx.globalAlpha = 0.2 + rand() * 0.22;
    dCtx.strokeStyle = bright ? '#ebf4cb' : '#80a356';
    dCtx.lineWidth = 1.2 + rand() * 0.9;
    dCtx.lineCap = 'round';
    drawWrapped(size, x, y, (wx, wy) => {
      dCtx.beginPath();
      dCtx.moveTo(wx, wy);
      dCtx.lineTo(wx + tilt, wy - len);
      dCtx.stroke();
    });

    bCtx.globalAlpha = 0.24;
    bCtx.strokeStyle = bright ? '#c8c8c8' : '#444444';
    bCtx.lineWidth = 1.3;
    drawWrapped(size, x, y, (wx, wy) => {
      bCtx.beginPath();
      bCtx.moveTo(wx, wy);
      bCtx.lineTo(wx + tilt, wy - len);
      bCtx.stroke();
    });
  }
  dCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  return {
    grassDiffuse: makeCanvasTexture(diffC, registry, true, maxAniso, 1, 1),
    grassBump: makeCanvasTexture(bumpC, registry, false, maxAniso, 1, 1),
  };
}

/**
 * Generates dense leafy foliage diffuse & bump maps for fountain hedges & trees.
 */
function buildFoliageMaps(
  registry: ResourceRegistry,
  maxAniso: number
): Pick<ProceduralPbrMapSet, 'foliageDiffuse' | 'foliageBump'> {
  const size = 256;
  const rand = makePrng(7447);

  const diffC = document.createElement('canvas');
  diffC.width = size;
  diffC.height = size;
  const dCtx = diffC.getContext('2d')!;

  const bumpC = document.createElement('canvas');
  bumpC.width = size;
  bumpC.height = size;
  const bCtx = bumpC.getContext('2d')!;

  dCtx.fillStyle = '#a4c082';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#3a3a3a';
  bCtx.fillRect(0, 0, size, size);

  const layers = [
    { count: 160, dCol: '#85a562', bCol: '#585858', rMin: 9, rMax: 18, alpha: 0.6 },
    { count: 210, dCol: '#a9c983', bCol: '#989898', rMin: 7, rMax: 15, alpha: 0.65 },
    { count: 190, dCol: '#cce2a4', bCol: '#cfcfcf', rMin: 5, rMax: 11, alpha: 0.65 },
    { count: 110, dCol: '#e5f2c4', bCol: '#f0f0f0', rMin: 4, rMax: 8, alpha: 0.55 },
  ];

  for (const l of layers) {
    for (let i = 0; i < l.count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = l.rMin + rand() * (l.rMax - l.rMin);
      const ry = rx * (0.58 + rand() * 0.34);
      const ang = rand() * Math.PI;

      dCtx.globalAlpha = l.alpha;
      dCtx.fillStyle = l.dCol;
      bCtx.globalAlpha = l.alpha;
      bCtx.fillStyle = l.bCol;

      drawWrapped(size, x, y, (wx, wy) => {
        dCtx.beginPath();
        dCtx.ellipse(wx, wy, rx, ry, ang, 0, Math.PI * 2);
        dCtx.fill();

        bCtx.beginPath();
        bCtx.ellipse(wx, wy, rx, ry, ang, 0, Math.PI * 2);
        bCtx.fill();
      });
    }
  }
  dCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  return {
    foliageDiffuse: makeCanvasTexture(diffC, registry, true, maxAniso, 1.5, 1.5),
    foliageBump: makeCanvasTexture(bumpC, registry, false, maxAniso, 1.5, 1.5),
  };
}

/**
 * Generates warm dark brown wood grain diffuse & bump maps for benches & timber.
 */
function buildWoodMaps(
  registry: ResourceRegistry,
  maxAniso: number
): Pick<ProceduralPbrMapSet, 'woodDiffuse' | 'woodBump'> {
  const size = 256;
  const rand = makePrng(8557);

  const diffC = document.createElement('canvas');
  diffC.width = size;
  diffC.height = size;
  const dCtx = diffC.getContext('2d')!;

  const bumpC = document.createElement('canvas');
  bumpC.width = size;
  bumpC.height = size;
  const bCtx = bumpC.getContext('2d')!;

  dCtx.fillStyle = '#8b6244';
  dCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#828282';
  bCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const w = 2 + rand() * 7;
    const dark = rand() > 0.45;
    dCtx.globalAlpha = 0.22 + rand() * 0.22;
    dCtx.fillStyle = dark ? '#5a3a24' : '#a77a56';
    bCtx.globalAlpha = 0.25;
    bCtx.fillStyle = dark ? '#5c5c5c' : '#b2b2b2';
    drawWrapped(size, x, 0, (wx) => {
      dCtx.fillRect(wx, 0, w, size);
      bCtx.fillRect(wx, 0, w, size);
    });
  }

  for (let i = 0; i < 65; i++) {
    const x = rand() * size;
    const y = rand() * size;
    dCtx.globalAlpha = 0.24;
    dCtx.strokeStyle = '#472c1a';
    dCtx.lineWidth = 1.5;
    bCtx.globalAlpha = 0.3;
    bCtx.strokeStyle = '#444444';
    bCtx.lineWidth = 1.5;
    drawWrapped(size, x, y, (wx, wy) => {
      dCtx.beginPath();
      dCtx.moveTo(wx, wy);
      dCtx.bezierCurveTo(wx + 3, wy + 16, wx - 3, wy + 32, wx, wy + 48);
      dCtx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(wx, wy);
      bCtx.bezierCurveTo(wx + 3, wy + 16, wx - 3, wy + 32, wx, wy + 48);
      bCtx.stroke();
    });
  }
  dCtx.globalAlpha = 1;
  bCtx.globalAlpha = 1;

  return {
    woodDiffuse: makeCanvasTexture(diffC, registry, true, maxAniso, 1, 1),
    woodBump: makeCanvasTexture(bumpC, registry, false, maxAniso, 1, 1),
  };
}

/**
 * Generates glossy dark-blue photovoltaic solar panel diffuse & roughness maps.
 */
function buildSolarMaps(
  registry: ResourceRegistry,
  maxAniso: number
): Pick<ProceduralPbrMapSet, 'solarDiffuse' | 'solarRoughness'> {
  const size = 256;
  const diffC = document.createElement('canvas');
  diffC.width = size;
  diffC.height = size;
  const dCtx = diffC.getContext('2d')!;

  const roughC = document.createElement('canvas');
  roughC.width = size;
  roughC.height = size;
  const rCtx = roughC.getContext('2d')!;

  const grad = dCtx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#0f2b54');
  grad.addColorStop(0.5, '#14386e');
  grad.addColorStop(1, '#0b1e3b');
  dCtx.fillStyle = grad;
  dCtx.fillRect(0, 0, size, size);

  // Glossy cells (roughness ~0.14 = 36/255)
  rCtx.fillStyle = 'rgb(36, 36, 36)';
  rCtx.fillRect(0, 0, size, size);

  // Subtle metallic cell grid lines
  dCtx.strokeStyle = '#94a3b8';
  dCtx.lineWidth = 2;
  rCtx.strokeStyle = 'rgb(110, 110, 110)';
  rCtx.lineWidth = 2;
  for (let i = 0; i <= size; i += 32) {
    dCtx.beginPath();
    dCtx.moveTo(i, 0);
    dCtx.lineTo(i, size);
    dCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(i, 0);
    rCtx.lineTo(i, size);
    rCtx.stroke();
  }
  for (let j = 0; j <= size; j += 64) {
    dCtx.beginPath();
    dCtx.moveTo(0, j);
    dCtx.lineTo(size, j);
    dCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(0, j);
    rCtx.lineTo(size, j);
    rCtx.stroke();
  }

  return {
    solarDiffuse: makeCanvasTexture(diffC, registry, true, maxAniso, 1, 1),
    solarRoughness: makeCanvasTexture(roughC, registry, false, maxAniso, 1, 1),
  };
}

/**
 * Generates and caches all procedural PBR canvas maps.
 */
export function createProceduralPbrMaps(
  renderer: THREE.WebGLRenderer,
  registry: ResourceRegistry
): ProceduralPbrMapSet {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  return {
    ...buildTravertineMaps(registry, maxAniso),
    ...buildTerracottaMaps(registry, maxAniso),
    ...buildGrassMaps(registry, maxAniso),
    ...buildFoliageMaps(registry, maxAniso),
    ...buildWoodMaps(registry, maxAniso),
    ...buildSolarMaps(registry, maxAniso),
  };
}

/**
 * Generates a warm golden-hour outdoor sky-dome & ground-bounce environment map
 * via PMREMGenerator so water, bronze, armor, and weapons pick up natural daylight sheen
 * instead of neutral indoor studio reflections.
 */
export function createOutdoorDioramaEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();

  const skyGeo = new THREE.SphereGeometry(24, 24, 16);
  const pos = skyGeo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const zenithCol = new THREE.Color(0x9fd6f5);
  const horizonCol = new THREE.Color(0xfff3d6);
  const groundCol = new THREE.Color(0x5c6e58);
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const ny = THREE.MathUtils.clamp(pos.getY(i) / 24, -1, 1);
    if (ny >= 0) {
      cTmp.copy(horizonCol).lerp(zenithCol, Math.pow(ny, 0.72));
    } else {
      cTmp.copy(horizonCol).lerp(groundCol, Math.min(1, Math.pow(-ny, 0.55) * 1.25));
    }
    cols[i * 3] = cTmp.r;
    cols[i * 3 + 1] = cTmp.g;
    cols[i * 3 + 2] = cTmp.b;
  }
  skyGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  const skyMat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.BackSide,
    toneMapped: false,
  });
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  envScene.add(skyDome);

  // Golden-hour sun disc aligned with REALISTIC_VISUAL_CONFIG.sunOffset
  const sunGeo = new THREE.SphereGeometry(3.2, 12, 10);
  const sunMat = new THREE.MeshBasicMaterial({ color: 0xfff6dd, toneMapped: false });
  const sunMesh = new THREE.Mesh(sunGeo, sunMat);
  sunMesh.position.set(-20, 36, -32).normalize().multiplyScalar(19);
  envScene.add(sunMesh);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(envScene, 0.045);

  skyGeo.dispose();
  skyMat.dispose();
  sunGeo.dispose();
  sunMat.dispose();
  pmrem.dispose();

  return target;
}

/**
 * Adjusts directional shadow map resolution, frustum bounds, and filter radius for QualityTier.
 * Returns the updated world-space shadow texel size for texel-snapping anti-crawl.
 */
export function updateShadowQualityForTier(
  keyLight: THREE.DirectionalLight,
  tier: QualityTier,
  useShadows: boolean,
  lowMemory = false
): number {
  const highSize = lowMemory ? SHADOW_MAP_SIZE_LOW_RAM : 2048;
  const mapSize = tier === 'high' ? highSize : tier === 'medium' ? SHADOW_MAP_SIZE_LOW_RAM : 512;
  const frustumHalf = tier === 'high' ? 30 : tier === 'medium' ? 24 : 18;
  const radius = tier === 'high' ? 2.6 : tier === 'medium' ? 2.0 : 1.4;

  const shouldCast = useShadows && tier !== 'low';
  keyLight.castShadow = shouldCast;
  if (!shouldCast) {
    return 1;
  }

  if (keyLight.shadow.mapSize.x !== mapSize || keyLight.shadow.mapSize.y !== mapSize) {
    keyLight.shadow.map?.dispose();
    keyLight.shadow.map = null;
    keyLight.shadow.mapSize.set(mapSize, mapSize);
  }
  keyLight.shadow.camera.left = -frustumHalf;
  keyLight.shadow.camera.right = frustumHalf;
  keyLight.shadow.camera.top = frustumHalf;
  keyLight.shadow.camera.bottom = -frustumHalf;
  keyLight.shadow.camera.near = 4;
  keyLight.shadow.camera.far = 110;
  keyLight.shadow.radius = radius;
  keyLight.shadow.camera.updateProjectionMatrix();

  return (frustumHalf * 2) / mapSize;
}

/**
 * Configures ACES Filmic tone mapping, sRGB color space, soft shadows, and the
 * afternoon directional sun + hemisphere fill rig.
 */
export function configureRealisticRendererAndLighting(
  renderer: THREE.WebGLRenderer,
  keyLight: THREE.DirectionalLight,
  hemiLight: THREE.HemisphereLight,
  useShadows: boolean
): void {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = REALISTIC_VISUAL_CONFIG.toneMappingExposure;
  renderer.shadowMap.enabled = useShadows;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  keyLight.color.setHex(REALISTIC_VISUAL_CONFIG.sunColor);
  keyLight.intensity = REALISTIC_VISUAL_CONFIG.sunIntensity;
  keyLight.position.set(
    REALISTIC_VISUAL_CONFIG.sunOffset.x,
    REALISTIC_VISUAL_CONFIG.sunOffset.y,
    REALISTIC_VISUAL_CONFIG.sunOffset.z
  );
  keyLight.shadow.bias = REALISTIC_VISUAL_CONFIG.shadowBias;
  keyLight.shadow.normalBias = REALISTIC_VISUAL_CONFIG.shadowNormalBias;
  updateShadowQualityForTier(keyLight, 'high', useShadows);

  hemiLight.color.setHex(REALISTIC_VISUAL_CONFIG.hemiSkyColor);
  hemiLight.groundColor.setHex(REALISTIC_VISUAL_CONFIG.hemiGroundColor);
  hemiLight.intensity = REALISTIC_VISUAL_CONFIG.hemiIntensity;
}

/**
 * Lightweight GLSL fountain basin water shader:
 * - Overlapping scrolling sine/noise caustics on water surface & basin floor
 * - Deep turquoise-teal center gradient -> lighter translucent cyan near stone rim
 * - Sunlit Fresnel/specular glints + animated soft white splash foam rings
 */
export function createRealisticWaterShaderMaterial(
  cascadeNormR = 0.362,
  jetNormR = 0.445,
  jetCount = 12.0,
  isStarBasin = false
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uCascadeR: { value: cascadeNormR },
      uJetR: { value: jetNormR },
      uJetCount: { value: jetCount },
      uIsStarBasin: { value: isStarBasin ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vWaveH;
      varying vec2 vSlope;
      varying vec3 vWorldPos;
      uniform float uTime;
      uniform float uCascadeR;
      uniform float uJetR;
      uniform float uJetCount;

      float computeWaterHeight(vec2 c) {
        float r = length(c);
        float ang = atan(c.y, c.x);

        float drCas = r - uCascadeR;
        float casW = sin(drCas * 28.0 - uTime * 4.2) * exp(-abs(drCas) * 4.2) * 0.022;

        float jetW = 0.0;
        if (uJetCount > 0.5) {
          float jetAz = cos(ang * max(1.0, uJetCount));
          float jetEnv = exp(-abs(r - uJetR) * 5.0);
          jetW = (sin((r - uJetR) * 32.0 - uTime * 5.0) * 0.65 + sin(uTime * 3.6 + jetAz * 2.1) * 0.35)
            * jetEnv * (0.6 + 0.4 * jetAz) * 0.02;
        }

        float breeze = sin(c.x * 5.8 + uTime * 1.4) * cos(c.y * 5.2 - uTime * 1.2) * 0.01;
        float rimDamp = smoothstep(1.02, 0.80, r);
        return (casW + jetW + breeze) * rimDamp;
      }

      void main() {
        vUv = uv;
        vec2 c = (uv - 0.5) * 2.0;
        float h = computeWaterHeight(c);
        float eps = 0.025;
        float hx = computeWaterHeight(c + vec2(eps, 0.0));
        float hy = computeWaterHeight(c + vec2(0.0, eps));
        vWaveH = h;
        vSlope = vec2((hx - h) / eps, (hy - h) / eps);

        vec3 pos = position;
        if (abs(normal.y) > 0.5) {
          pos.y += h;
        } else {
          pos.z += h;
        }
        vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uCascadeR;
      uniform float uJetR;
      uniform float uJetCount;
      uniform float uIsStarBasin;
      varying vec2 vUv;
      varying float vWaveH;
      varying vec2 vSlope;
      varying vec3 vWorldPos;

      // Normalized distance (0 at center -> 1 at rim) for the 8-point / 16-wall star fountain pool
      float starPoolNormDist(vec2 c) {
        float r = length(c);
        float wedge = 0.3926990817; // pi / 8 (22.5 deg)
        float sec = mod(atan(c.y, c.x) + 6.283185307, wedge * 2.0);
        float theta = wedge - abs(sec - wedge); // 0 at outward point, wedge at notch
        vec2 p = vec2(cos(theta), sin(theta)) * r;
        vec2 A = vec2(1.0, 0.0);
        vec2 B = vec2(cos(wedge), sin(wedge)) * 0.839;
        vec2 e = B - A;
        vec2 nOut = normalize(vec2(e.y, -e.x));
        float planeDist = dot(p, nOut);
        float edgeDist = dot(A, nOut);
        return clamp(planeDist / max(0.001, edgeDist), 0.0, 1.2);
      }

      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float dist = length(c);
        float edgeNorm = uIsStarBasin > 0.5 ? starPoolNormDist(c) : dist;
        if (uIsStarBasin < 0.5 && dist > 1.0) discard;
        float angle = atan(c.y, c.x);

        // Dual-layer scrolling cellular ridge caustics
        float patA = sin(c.x * 16.0 + uTime * 1.35 + cos(c.y * 13.5 - uTime * 1.15));
        float patB = cos(c.y * 15.5 - uTime * 1.25 + sin(c.x * 12.5 + uTime * 1.45));
        float ridge1 = pow(1.0 - clamp(abs(abs(patA) - abs(patB)), 0.0, 1.0), 3.5);
        float patC = sin(c.x * 23.0 - uTime * 1.8 - cos(c.y * 19.0 + uTime * 1.4));
        float patD = cos(c.y * 21.5 + uTime * 1.5 + sin(c.x * 18.0 - uTime * 1.3));
        float ridge2 = pow(1.0 - clamp(abs(abs(patC) - abs(patD)), 0.0, 1.0), 3.5);
        float caustics = clamp(ridge1 * 0.65 + ridge2 * 0.52, 0.0, 1.0);

        // Fine ripple micro-normals aligned with top-left golden afternoon sunlight
        float capX = cos(c.x * 36.0 - uTime * 3.6 + patA * 0.8) * 0.09;
        float capY = sin(c.y * 34.0 + uTime * 3.2 + patB * 0.8) * 0.09;
        vec3 n = normalize(vec3(-(vSlope.x * 1.5 + capX), 1.0, -(vSlope.y * 1.5 + capY)));
        vec3 sunDir = normalize(vec3(-0.38, 0.69, -0.61));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(sunDir + viewDir);
        float sunSpec = pow(max(0.0, dot(n, halfVec)), 68.0);
        float fresnel = pow(1.0 - clamp(dot(n, viewDir), 0.0, 1.0), 3.0);

        // Concentric splash ripples + impact foam rings where arcs hit the basin
        float ringWave = 0.5 + 0.5 * sin((edgeNorm - uCascadeR) * 26.0 - uTime * 4.4);
        float casFoam = exp(-pow((dist - uCascadeR) / 0.052, 2.0)) * (0.68 + 0.32 * sin(angle * 16.0 - uTime * 5.0));

        float jetFoam = 0.0;
        if (uJetCount > 0.5) {
          float petal = pow(0.5 + 0.5 * cos(angle * uJetCount), 3.0);
          float crater = exp(-pow((dist - uJetR) / 0.055, 2.0)) * (0.30 + 0.70 * petal);
          float impactPulse = 0.74 + 0.26 * sin(uTime * 6.2 + angle * uJetCount * 0.5);
          jetFoam = crater * impactPulse;
        }

        float rimMask = uIsStarBasin > 0.5 ? 1.0 : smoothstep(1.0, 0.90, dist);
        float outerFoam = smoothstep(0.86, 0.985, edgeNorm) * (0.58 + 0.42 * ringWave);
        float foam = clamp(caustics * 0.40 + casFoam * 0.88 + jetFoam * 0.94 + outerFoam * 0.66, 0.0, 1.0);

        // Luminous turquoise-aqua pool matching stylized plaza reference
        vec3 deepTeal = vec3(0.14, 0.56, 0.64);
        vec3 shallowAqua = vec3(0.42, 0.86, 0.88);
        vec3 skyTint = vec3(0.82, 0.95, 1.0);
        vec3 baseWater = mix(deepTeal, shallowAqua, smoothstep(0.12, 0.92, edgeNorm) * 0.78 + clamp(vWaveH * 8.0, -0.1, 0.2));
        baseWater = mix(baseWater, skyTint, fresnel * 0.42);
        baseWater += vec3(0.28, 0.64, 0.66) * caustics * 0.52;

        vec3 col = mix(baseWater, vec3(0.97, 0.995, 1.0), foam * 0.82) + vec3(1.0, 0.96, 0.86) * sunSpec * 1.15;
        float depthAlpha = mix(0.84, 0.64, smoothstep(0.18, 0.94, edgeNorm));
        float alpha = rimMask * (depthAlpha + foam * 0.24 + fresnel * 0.14 + sunSpec * 0.30);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

/**
 * Semi-transparent aerated water jet / stream / cascade shader with soft white mist
 * and sunlit droplet sparkles rather than opaque solid lines.
 */
export function createRealisticWaterStreamShaderMaterial(
  flowSpeed = 2.6,
  swayAmp = 0.022
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uFlowSpeed: { value: flowSpeed },
      uSwayAmp: { value: swayAmp },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewPos;
      varying float vInstPhase;
      uniform float uTime;
      uniform float uFlowSpeed;
      uniform float uSwayAmp;

      void main() {
        vUv = uv;
        vec3 pos = position;
        float instPhase = 0.0;
        #ifdef USE_INSTANCING
          instPhase = atan(instanceMatrix[2][0], instanceMatrix[0][0]) * 1.7 + instanceMatrix[3][0] * 0.35;
        #endif
        vInstPhase = instPhase;

        float freeFactor = smoothstep(0.0, 0.22, uv.y);
        float beadPulse = sin(uv.y * 16.0 - uTime * uFlowSpeed * 2.2 + uv.x * 6.28318 + instPhase);
        pos += normal * (uSwayAmp * beadPulse * freeFactor);
        pos.x += sin(uTime * 2.6 + uv.y * 5.0 + instPhase) * (uSwayAmp * 0.5 * freeFactor);
        pos.z += cos(uTime * 2.2 + uv.y * 4.5 + instPhase) * (uSwayAmp * 0.5 * freeFactor);

        vec4 localPos = vec4(pos, 1.0);
        vec3 localNorm = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          localNorm = mat3(instanceMatrix) * localNorm;
        #endif

        vec4 mvPos = modelViewMatrix * localPos;
        vViewPos = mvPos.xyz;
        vViewNormal = normalize(normalMatrix * localNorm);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uFlowSpeed;
      varying vec2 vUv;
      varying vec3 vViewNormal;
      varying vec3 vViewPos;
      varying float vInstPhase;

      void main() {
        vec3 n = normalize(vViewNormal);
        vec3 viewDir = normalize(-vViewPos);
        float fresnel = pow(1.0 - clamp(abs(dot(n, viewDir)), 0.0, 1.0), 2.0);
        vec3 sunDir = normalize(vec3(-0.38, 0.69, -0.61));
        float sunGlint = pow(max(0.0, dot(n, sunDir)), 26.0);

        float flow1 = 0.5 + 0.5 * sin(vUv.y * 20.0 - uTime * uFlowSpeed * 4.0 + sin(vUv.x * 12.566) * 0.9 + vInstPhase);
        float flow2 = 0.5 + 0.5 * sin(vUv.y * 34.0 - uTime * uFlowSpeed * 5.8 + cos(vUv.x * 25.132) * 0.7 - vInstPhase * 0.7);
        float droplets = pow(clamp(flow1 * 0.52 + flow2 * 0.48, 0.0, 1.0), 3.4);
        float mist = smoothstep(0.24, 0.90, flow1 * 0.64 + flow2 * 0.36);

        vec3 streamCol = mix(vec3(0.36, 0.82, 0.88), vec3(0.96, 0.99, 1.0), clamp(mist * 0.68 + fresnel * 0.36, 0.0, 1.0));
        streamCol += vec3(1.0, 0.98, 0.94) * (droplets * 0.72 + sunGlint * 0.82);

        float endFade = smoothstep(1.0, 0.80, vUv.y);
        float startFade = smoothstep(0.0, 0.06, vUv.y);
        float alpha = (0.34 + mist * 0.28 + droplets * 0.26 + fresnel * 0.22) * endFade * (0.68 + 0.32 * startFade);
        gl_FragColor = vec4(streamCol, clamp(alpha, 0.0, 0.82));
      }
    `,
  });
}

/**
 * Adds subtle darker ambient occlusion shading along stair risers and crevices
 * to a cloned travertine MeshStandardMaterial.
 */
function createStairRiserAOMaterial(
  baseStone: THREE.MeshStandardMaterial,
  maps: ProceduralPbrMapSet,
  registry: ResourceRegistry
): THREE.MeshStandardMaterial {
  const mat = registry.trackMat(baseStone.clone());
  mat.map = maps.travertineDiffuse;
  mat.bumpMap = maps.travertineBump;
  mat.bumpScale = 0.03;
  mat.roughnessMap = maps.travertineRoughness;
  mat.roughness = 0.88;
  mat.metalness = 0.02;
  mat.color.setHex(0xeae0cf);

  const prevCompile = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => 'kidapawan-stair-crevice-ao-v2';
  mat.onBeforeCompile = (shader, renderer) => {
    if (prevCompile) prevCompile(shader, renderer);
    shader.vertexShader =
      'varying vec2 vStairUv;\nvarying vec3 vStairNormal;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        #ifdef USE_UV
          vStairUv = uv;
        #else
          vStairUv = vec2(0.0);
        #endif
        vStairNormal = normal;`
      );
    shader.fragmentShader =
      'varying vec2 vStairUv;\nvarying vec3 vStairNormal;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Subtle crevice AO along stair risers and bottom step corners
        float isRiser = 1.0 - smoothstep(0.35, 0.85, abs(vStairNormal.y));
        float riserCrevice = smoothstep(0.0, 0.45, vStairUv.y);
        float aoFactor = mix(1.0, 0.74 + 0.26 * riserCrevice, isRiser);
        diffuseColor.rgb *= aoFactor;`
      );
  };
  return mat;
}

/**
 * Traverses the scene and upgrades PBR materials, procedural maps, shadow casting/receiving,
 * and animated fountain water shaders.
 */
export function applyRealisticSceneVisuals(params: {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  palette: MaterialPalette;
  registry: ResourceRegistry;
  lowMemory?: boolean;
}): RealisticVisualsController {
  const { scene, renderer, palette, registry, lowMemory = false } = params;
  const maxAniso = Math.max(1, Math.min(lowMemory ? 4 : 16, renderer.capabilities.getMaxAnisotropy()));
  const maps = createProceduralPbrMaps(renderer, registry);
  const animatedWaterShaders: THREE.ShaderMaterial[] = [];

  // Enforce trilinear mipmapping & hardware anisotropic filtering without forcing redundant pixel re-uploads
  Object.values(palette.textures).forEach((tex) => {
    tex.anisotropy = maxAniso;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
  });

  // 1. Upgrade shared palette materials with procedural PBR textures & luminous painterly calibration
  palette.grass.map = maps.grassDiffuse;
  palette.grass.bumpMap = maps.grassBump;
  palette.grass.bumpScale = 0.025;
  palette.grass.roughness = 0.92;
  palette.grass.metalness = 0.0;
  palette.grass.color.setHex(0xd8e8c2);
  palette.grass.needsUpdate = true;

  palette.foliage.map = maps.foliageDiffuse;
  palette.foliage.bumpMap = maps.foliageBump;
  palette.foliage.bumpScale = 0.04;
  palette.foliage.roughness = 0.85;
  palette.foliage.metalness = 0.0;
  palette.foliage.color.setHex(0xd2e2bc);
  palette.foliage.needsUpdate = true;

  palette.blossomFoliage.map = maps.foliageDiffuse;
  palette.blossomFoliage.bumpMap = maps.foliageBump;
  palette.blossomFoliage.bumpScale = 0.035;
  palette.blossomFoliage.roughness = 0.80;
  palette.blossomFoliage.metalness = 0.0;
  palette.blossomFoliage.color.setHex(0xebe8dc);
  palette.blossomFoliage.needsUpdate = true;

  palette.stone.map = maps.travertineDiffuse;
  palette.stone.bumpMap = maps.travertineBump;
  palette.stone.bumpScale = 0.026;
  palette.stone.roughnessMap = maps.travertineRoughness;
  palette.stone.roughness = 0.84;
  palette.stone.metalness = 0.02;
  palette.stone.color.setHex(0xf4ead8);
  palette.stone.needsUpdate = true;

  palette.wood.map = maps.woodDiffuse;
  palette.wood.bumpMap = maps.woodBump;
  palette.wood.bumpScale = 0.026;
  palette.wood.roughness = 0.74;
  palette.wood.metalness = 0.02;
  palette.wood.color.setHex(0xc8ab92);
  palette.wood.needsUpdate = true;

  palette.metal.roughness = 0.42;
  palette.metal.metalness = 0.34;
  palette.metal.needsUpdate = true;

  palette.roof.roughnessMap = maps.terracottaRoughness;
  palette.roof.roughness = 0.96;
  palette.roof.color.setHex(0xf2e4d6);
  palette.roof.needsUpdate = true;

  const stairStoneMat = createStairRiserAOMaterial(palette.stone, maps, registry);
  stairStoneMat.color.setHex(0xf5ece0);
  const upgradedMatSet = new Set<THREE.Material>([
    palette.grass,
    palette.foliage,
    palette.blossomFoliage,
    palette.stone,
    palette.wood,
    palette.metal,
    palette.roof,
    stairStoneMat,
  ]);

  const realisticLowerWaterMat = registry.trackMat(
    createRealisticWaterShaderMaterial(0.625, 0.43, 16.0, true)
  );
  const realisticMidWaterMat = registry.trackMat(
    createRealisticWaterShaderMaterial(0.61, 0.56, 12.0, false)
  );
  const realisticUpperWaterMat = registry.trackMat(
    createRealisticWaterShaderMaterial(0.56, 0.18, 0.0, false)
  );
  const realisticStreamCurtainMat = registry.trackMat(
    createRealisticWaterStreamShaderMaterial(2.25, 0.016)
  );
  const realisticStreamJetMat = registry.trackMat(
    createRealisticWaterStreamShaderMaterial(2.75, 0.022)
  );
  const realisticStreamPlumeMat = registry.trackMat(
    createRealisticWaterStreamShaderMaterial(3.15, 0.022)
  );
  animatedWaterShaders.push(
    realisticLowerWaterMat,
    realisticMidWaterMat,
    realisticUpperWaterMat,
    realisticStreamCurtainMat,
    realisticStreamJetMat,
    realisticStreamPlumeMat
  );

  const applyToSubtree = (root: THREE.Object3D): void => {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || mesh.userData.__realisticApplied) return;
      mesh.userData.__realisticApplied = true;

      const name = mesh.name || '';

      // Upgrade Fountain Water & Jets (preserving across zone rebuilds)
      if (name === 'fountain_water_surface') {
        mesh.material = realisticLowerWaterMat;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        return;
      }
      if (name === 'fountain_mid_water') {
        mesh.material = realisticMidWaterMat;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        return;
      }
      if (name === 'fountain_upper_water') {
        mesh.material = realisticUpperWaterMat;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        return;
      }
      if (name === 'fountain_stream_curtain') {
        mesh.material = realisticStreamCurtainMat;
        mesh.castShadow = false;
        return;
      }
      if (name === 'fountain_stream_jet') {
        mesh.material = realisticStreamJetMat;
        mesh.layers.enable(RENDER_LAYERS.ATTACK_FX);
        mesh.castShadow = false;
        return;
      }
      if (name === 'fountain_stream_plume' || name === 'fountain_stream_crown') {
        mesh.material = realisticStreamPlumeMat;
        mesh.layers.enable(RENDER_LAYERS.ATTACK_FX);
        mesh.castShadow = false;
        return;
      }
      if (name === 'stair_step') {
        mesh.material = stairStoneMat;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        return;
      }

      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat && mat.isMeshStandardMaterial && !upgradedMatSet.has(mat)) {
        const mName = mat.name || '';
        if (mName === 'plaza_paving' || mat.map === palette.textures.courtyardTile) {
          mat.map = maps.travertineDiffuse;
          mat.bumpMap = maps.travertineBump;
          mat.bumpScale = 0.028;
          mat.roughnessMap = maps.travertineRoughness;
          mat.roughness = 0.84;
          mat.metalness = 0.02;
          mat.color.setHex(0xf4ead8);
          mat.needsUpdate = true;
          upgradedMatSet.add(mat);
        } else if (mName === 'terracotta_walk' || mat.map === palette.textures.terracottaPath) {
          mat.map = maps.terracottaDiffuse;
          mat.bumpMap = maps.terracottaBump;
          mat.bumpScale = 0.032;
          mat.roughnessMap = maps.terracottaRoughness;
          mat.roughness = 0.96;
          mat.metalness = 0.02;
          mat.color.setHex(0xf5e5d6);
          mat.needsUpdate = true;
          upgradedMatSet.add(mat);
        } else if (mName === 'solar_panel') {
          mat.map = maps.solarDiffuse;
          mat.roughnessMap = maps.solarRoughness;
          mat.roughness = 0.14;
          mat.metalness = 0.58;
          mat.envMapIntensity = 1.4;
          mat.needsUpdate = true;
          upgradedMatSet.add(mat);
        } else if (mName === 'statue_bronze') {
          mat.roughness = 0.44;
          mat.metalness = 0.36;
          mat.needsUpdate = true;
          upgradedMatSet.add(mat);
        }
      }

      // Shadow grounding pass across props, foliage, plaza surfaces & character
      if (
        name === 'fountain_rim' ||
        name === 'fountain_hedge' ||
        name === 'plaza_bench' ||
        name === 'lamp_post' ||
        name === 'flagpole' ||
        name === 'flagpole_prop' ||
        name === 'statue_prop' ||
        name === 'tree_trunk' ||
        name === 'tree_foliage' ||
        name === 'palm_tree' ||
        name === 'palm_prop' ||
        name === 'solar_panel' ||
        (mesh as THREE.SkinnedMesh).isSkinnedMesh
      ) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      } else if (
        name === 'ground_surface' ||
        name === 'plaza_tile' ||
        mat === palette.grass ||
        mat === palette.stone ||
        mat?.name === 'plaza_paving' ||
        mat?.name === 'terracotta_walk'
      ) {
        mesh.receiveShadow = true;
      }
    });
  };

  // 2. Apply initial upgrades across current scene
  applyToSubtree(scene);

  return {
    maps,
    applyToSubtree,
    update(elapsed: number) {
      for (let i = 0; i < animatedWaterShaders.length; i++) {
        animatedWaterShaders[i].uniforms.uTime.value = elapsed;
      }
    },
  };
}
