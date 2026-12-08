import * as THREE from 'three';
import { ResourceRegistry } from './materials';

export interface PainterlyTextureSet {
  grass: THREE.CanvasTexture;
  terracottaPath: THREE.CanvasTexture;
  courtyardTile: THREE.CanvasTexture;
  plasterWall: THREE.CanvasTexture;
  roofShingle: THREE.CanvasTexture;
  foliageLeaf: THREE.CanvasTexture;
  woodGrain: THREE.CanvasTexture;
  roadStone: THREE.CanvasTexture;
  clothWeave: THREE.CanvasTexture;
}

function makePrng(seedInit: number): () => number {
  let s = seedInit % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function finishTexture(
  canvas: HTMLCanvasElement,
  registry: ResourceRegistry,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = registry.trackTex(new THREE.CanvasTexture(canvas));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

/** Draws a callback across 3x3 wrapped offsets so brush strokes tile seamlessly */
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

function createGrassTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makePrng(1013);

  // Neutral-warm white-tinted painterly grass luminance base (multiplies cleanly with vertex color)
  ctx.fillStyle = '#e7f2d6';
  ctx.fillRect(0, 0, size, size);

  // Soft watercolor meadow mottling
  const blotches = ['#d7eab9', '#f3f9e3', '#c8e0a4', '#eef7dc', '#cde5ad'];
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 14 + rand() * 34;
    const ry = 10 + rand() * 24;
    const col = blotches[Math.floor(rand() * blotches.length)];
    ctx.globalAlpha = 0.24 + rand() * 0.22;
    ctx.fillStyle = col;
    drawWrapped(size, x, y, (wx, wy) => {
      ctx.beginPath();
      ctx.ellipse(wx, wy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Soft hand-painted grass blade clusters & clover flecks
  for (let i = 0; i < 240; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 5 + rand() * 8;
    const tilt = (rand() - 0.5) * 4;
    ctx.globalAlpha = 0.22 + rand() * 0.25;
    ctx.strokeStyle = rand() > 0.48 ? '#f8fce9' : '#9fc274';
    ctx.lineWidth = 1.4 + rand() * 1.1;
    ctx.lineCap = 'round';
    drawWrapped(size, x, y, (wx, wy) => {
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.quadraticCurveTo(wx + tilt * 0.5, wy - len * 0.6, wx + tilt, wy - len);
      ctx.stroke();
    });
  }
  ctx.globalAlpha = 1;

  return finishTexture(c, registry, 1, 1);
}

function createTerracottaWalkwayTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makePrng(2027);

  // Warm cream-sand mortar bed
  ctx.fillStyle = '#dec09f';
  ctx.fillRect(0, 0, size, size);

  // Irregular cozy terracotta & sandstone flagstones (matching the reference path)
  const rows = 4;
  const rowH = size / rows;
  const stonePalette = ['#c97e5c', '#d58c68', '#bf7152', '#d99974', '#c57859', '#cf8461'];

  for (let r = 0; r < rows; r++) {
    const cols = r % 2 === 0 ? 4 : 3;
    const colW = size / cols;
    const offset = r % 2 === 0 ? 0 : colW * 0.45;

    for (let col = 0; col < cols; col++) {
      const x = (col * colW + offset) % size;
      const y = r * rowH;
      const w = colW - 6;
      const h = rowH - 6;
      const fillCol = stonePalette[Math.floor(rand() * stonePalette.length)];
      const rad = 7;

      drawWrapped(size, x + 3, y + 3, (wx, wy) => {
        // Soft bottom-right drop shadow inside mortar seam
        ctx.fillStyle = 'rgba(116, 62, 42, 0.34)';
        ctx.beginPath();
        ctx.roundRect(wx + 2, wy + 2, w, h, rad);
        ctx.fill();

        // Main rounded flagstone body
        ctx.fillStyle = fillCol;
        ctx.beginPath();
        ctx.roundRect(wx, wy, w, h, rad);
        ctx.fill();

        // Warm sunlit top-left bevel glaze
        const grad = ctx.createLinearGradient(wx, wy, wx + w, wy + h);
        grad.addColorStop(0, 'rgba(255, 240, 214, 0.32)');
        grad.addColorStop(0.55, 'rgba(255, 240, 214, 0.0)');
        grad.addColorStop(1, 'rgba(120, 56, 36, 0.22)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(wx, wy, w, h, rad);
        ctx.fill();
      });
    }
  }

  // Subtle hand-painted mineral speckles & brush warmth
  for (let i = 0; i < 190; i++) {
    ctx.globalAlpha = 0.08 + rand() * 0.12;
    ctx.fillStyle = rand() > 0.5 ? '#fff3de' : '#7a3f28';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 1.2 + rand() * 2.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  return finishTexture(c, registry, 8, 8);
}

function createPlazaCourtyardTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makePrng(3037);

  // Soft warm sandstone grout
  ctx.fillStyle = '#cfa984';
  ctx.fillRect(0, 0, size, size);

  const tile = 64;
  const tiles = ['#ecd6b8', '#e5cba9', '#f2dfc4', '#e8cfa9'];
  for (let ty = 0; ty < 4; ty++) {
    for (let tx = 0; tx < 4; tx++) {
      const x = tx * tile + 2.5;
      const y = ty * tile + 2.5;
      const s = tile - 5;
      const base = tiles[(tx + ty * 2 + Math.floor(rand() * 2)) % tiles.length];

      ctx.fillStyle = base;
      ctx.beginPath();
      ctx.roundRect(x, y, s, s, 6);
      ctx.fill();

      // Sunlit warm ceramic bevel
      const g = ctx.createLinearGradient(x, y, x + s, y + s);
      g.addColorStop(0, 'rgba(255, 250, 238, 0.42)');
      g.addColorStop(0.5, 'rgba(255, 250, 238, 0)');
      g.addColorStop(1, 'rgba(166, 118, 78, 0.22)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.roundRect(x, y, s, s, 6);
      ctx.fill();

      // Inner decorative cozy hairline border on alternate tiles
      if ((tx + ty) % 2 === 0) {
        ctx.strokeStyle = 'rgba(182, 134, 92, 0.22)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(x + 6, y + 6, s - 12, s - 12, 4);
        ctx.stroke();
      }
    }
  }

  // Painterly stone flecks
  for (let i = 0; i < 160; i++) {
    ctx.globalAlpha = 0.08 + rand() * 0.1;
    ctx.fillStyle = rand() > 0.5 ? '#fffaf0' : '#a87d56';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 1 + rand() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  return finishTexture(c, registry, 10, 10);
}

function createPlasterWallTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makePrng(4049);

  // Bright warm neutral stucco so vertex colors stay rich and clean
  ctx.fillStyle = '#f5f1e8';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 140; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 10 + rand() * 26;
    ctx.globalAlpha = 0.14 + rand() * 0.14;
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#dfd4c1';
    drawWrapped(size, x, y, (wx, wy) => {
      ctx.beginPath();
      ctx.ellipse(wx, wy, r, r * 0.7, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Subtle horizontal plaster trowel strokes
  for (let i = 0; i < 90; i++) {
    ctx.globalAlpha = 0.09;
    ctx.strokeStyle = rand() > 0.5 ? '#fffdf8' : '#cabaa1';
    ctx.lineWidth = 2 + rand() * 3;
    const y = rand() * size;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y + (rand() - 0.5) * 6);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  return finishTexture(c, registry, 1, 1);
}

function createRoofShingleTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makePrng(5059);

  // Neutral-bright luminance map so tinted roof colors show cozy scalloped wooden/clay shingles
  ctx.fillStyle = '#d9d3c8';
  ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 8;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + offset;
      const y = r * rowH;
      const shade = 228 + Math.floor((rand() - 0.5) * 28);
      const fill = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;

      // Soft shadow beneath scallop
      ctx.fillStyle = 'rgba(72, 54, 42, 0.28)';
      ctx.beginPath();
      ctx.roundRect(x + 1, y + 3, colW - 2, rowH + 2, [2, 2, colW * 0.45, colW * 0.45]);
      ctx.fill();

      // Scalloped shingle tile
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.roundRect(x + 1, y, colW - 2, rowH + 1, [2, 2, colW * 0.45, colW * 0.45]);
      ctx.fill();

      // Sunlit upper lip
      ctx.strokeStyle = 'rgba(255, 252, 244, 0.38)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 3);
      ctx.lineTo(x + colW - 4, y + 3);
      ctx.stroke();
    }
  }

  return finishTexture(c, registry, 2, 2);
}

function createFoliageCanopyTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makePrng(6067);

  // Neutral-bright warm leaf cluster texture (multiplied by lush vertex gradients!)
  ctx.fillStyle = '#dce8c8';
  ctx.fillRect(0, 0, size, size);

  // Overlapping hand-painted leaf puffs (dark recessed pockets -> mid leaves -> sunlit leaf tips)
  const layers: Array<{ count: number; color: string; rMin: number; rMax: number; alpha: number }> = [
    { count: 140, color: '#a5bd8a', rMin: 12, rMax: 24, alpha: 0.48 },
    { count: 180, color: '#cfe0b6', rMin: 10, rMax: 20, alpha: 0.55 },
    { count: 170, color: '#eef6dc', rMin: 7, rMax: 15, alpha: 0.62 },
    { count: 95, color: '#fcffe9', rMin: 5, rMax: 10, alpha: 0.5 },
  ];

  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.globalAlpha = layer.alpha;
    for (let i = 0; i < layer.count; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const rx = layer.rMin + rand() * (layer.rMax - layer.rMin);
      const ry = rx * (0.65 + rand() * 0.35);
      const ang = rand() * Math.PI;
      drawWrapped(size, x, y, (wx, wy) => {
        ctx.beginPath();
        ctx.ellipse(wx, wy, rx, ry, ang, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }
  ctx.globalAlpha = 1;

  return finishTexture(c, registry, 1.5, 1.5);
}

function createWoodBarkTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makePrng(7079);

  ctx.fillStyle = '#e6d7c3';
  ctx.fillRect(0, 0, size, size);

  // Soft vertical painterly wood grain ribbons
  for (let i = 0; i < 85; i++) {
    const x = rand() * size;
    const w = 3 + rand() * 9;
    ctx.globalAlpha = 0.16 + rand() * 0.2;
    ctx.fillStyle = rand() > 0.48 ? '#bfa588' : '#f7ecdc';
    drawWrapped(size, x, 0, (wx) => {
      ctx.fillRect(wx, 0, w, size);
    });
  }

  // Gentle organic wood knots & bark grooves
  for (let i = 0; i < 45; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.globalAlpha = 0.18;
    ctx.strokeStyle = '#9e8164';
    ctx.lineWidth = 1.6;
    drawWrapped(size, x, y, (wx, wy) => {
      ctx.beginPath();
      ctx.moveTo(wx, wy);
      ctx.bezierCurveTo(wx + 3, wy + 14, wx - 3, wy + 28, wx, wy + 44);
      ctx.stroke();
    });
  }
  ctx.globalAlpha = 1;

  return finishTexture(c, registry, 1, 1);
}

function createPaintedRoadTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makePrng(8087);

  // Warm sunlit painterly slate-stone street base
  ctx.fillStyle = '#dde3e6';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 160; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 8 + rand() * 24;
    ctx.globalAlpha = 0.14 + rand() * 0.14;
    ctx.fillStyle = rand() > 0.5 ? '#eef2f2' : '#c0cacf';
    drawWrapped(size, x, y, (wx, wy) => {
      ctx.beginPath();
      ctx.ellipse(wx, wy, r, r * 0.75, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Soft pebble stipple
  for (let i = 0; i < 220; i++) {
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#9aa6ad';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 1 + rand() * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  return finishTexture(c, registry, 4, 4);
}

function createClothFabricTexture(registry: ResourceRegistry): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const rand = makePrng(9091);

  ctx.fillStyle = '#f3eee6';
  ctx.fillRect(0, 0, size, size);

  ctx.globalAlpha = 0.14;
  for (let i = 0; i < size; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? '#ffffff' : '#d5c9b8';
    ctx.fillRect(i, 0, 2, size);
    ctx.fillRect(0, i, size, 2);
  }
  for (let i = 0; i < 40; i++) {
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#c5b7a5';
    ctx.beginPath();
    ctx.arc(rand() * size, rand() * size, 4 + rand() * 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  return finishTexture(c, registry, 2, 2);
}

export function createPainterlyTextures(registry: ResourceRegistry): PainterlyTextureSet {
  return {
    grass: createGrassTexture(registry),
    terracottaPath: createTerracottaWalkwayTexture(registry),
    courtyardTile: createPlazaCourtyardTexture(registry),
    plasterWall: createPlasterWallTexture(registry),
    roofShingle: createRoofShingleTexture(registry),
    foliageLeaf: createFoliageCanopyTexture(registry),
    woodGrain: createWoodBarkTexture(registry),
    roadStone: createPaintedRoadTexture(registry),
    clothWeave: createClothFabricTexture(registry),
  };
}
