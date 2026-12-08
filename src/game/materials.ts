import * as THREE from 'three';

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

export class ResourceRegistry {
  private geometries = new Set<THREE.BufferGeometry>();
  private materials = new Set<THREE.Material>();
  private textures = new Set<THREE.Texture>();

  public trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
    this.geometries.add(geo);
    return geo;
  }

  public trackMat<T extends THREE.Material>(mat: T): T {
    this.materials.add(mat);
    return mat;
  }

  public trackTex<T extends THREE.Texture>(tex: T): T {
    this.textures.add(tex);
    return tex;
  }

  public disposeAll(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
  }
}

const _baseColor = new THREE.Color();

/**
 * Watertight low-poly vertex perturbation + non-indexed per-triangle facet colors.
 * Creates crisp, clean flat-shaded facets without surface cracks.
 */
const _hsl = { h: 0, s: 0, l: 0 };
const _gradeColor = new THREE.Color();

export function colorizeGeometry(
  geo: THREE.BufferGeometry,
  hexColor: number,
  jitter = 0.04,
  registry?: ResourceRegistry,
  displaceAmp = 0
): THREE.BufferGeometry {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo;
  if (nonIdx !== geo) geo.dispose();

  const pos = nonIdx.attributes.position;

  if (displaceAmp > 0) {
    const offsetMap = new Map<string, [number, number, number]>();
    for (let i = 0; i < pos.count; i++) {
      const vx = pos.getX(i);
      const vy = pos.getY(i);
      const vz = pos.getZ(i);
      const key = `${Math.round(vx * 1000)}_${Math.round(vy * 1000)}_${Math.round(vz * 1000)}`;
      let off = offsetMap.get(key);
      if (!off) {
        const h1 = Math.sin(vx * 12.9898 + vy * 78.233 + vz * 37.719) * 43758.5453;
        const h2 = Math.sin(vx * 39.346 + vy * 11.135 + vz * 83.155) * 24634.6345;
        const h3 = Math.sin(vx * 73.156 + vy * 52.235 + vz * 19.832) * 18453.2341;
        const fx = (h1 - Math.floor(h1) - 0.5) * 2 * displaceAmp;
        const fy = (h2 - Math.floor(h2) - 0.5) * 2 * displaceAmp;
        const fz = (h3 - Math.floor(h3) - 0.5) * 2 * displaceAmp;
        off = [fx, fy, fz];
        offsetMap.set(key, off);
      }
      pos.setXYZ(i, vx + off[0], vy + off[1], vz + off[2]);
    }
    pos.needsUpdate = true;
  }

  const colors = new Float32Array(pos.count * 3);
  _baseColor.setHex(hexColor);

  for (let i = 0; i < pos.count; i += 3) {
    // Art-style grade (low-poly diorama reference): richer saturation, warmer hue,
    // and strong per-facet lightness/hue variation so each triangle reads as a crisp facet.
    _baseColor.getHSL(_hsl);
    const facet = (Math.random() - 0.5) * Math.max(jitter, 0.04) * 2.4;
    const hueShift = (Math.random() - 0.5) * 0.012;
    const sat = THREE.MathUtils.clamp(_hsl.s * 1.14 + 0.02, 0, 1);
    const lit = THREE.MathUtils.clamp(_hsl.l + facet + (_hsl.l > 0.5 ? 0.015 : 0), 0, 1);
    _gradeColor.setHSL((_hsl.h + hueShift + 1) % 1, sat, lit);
    const r = _gradeColor.r;
    const g = _gradeColor.g;
    const b = _gradeColor.b;
    for (let k = 0; k < 3; k++) {
      const idx = (i + k) * 3;
      colors[idx] = r;
      colors[idx + 1] = g;
      colors[idx + 2] = b;
    }
  }

  nonIdx.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  nonIdx.computeVertexNormals();
  if (registry) registry.trackGeo(nonIdx);
  return nonIdx;
}

export interface AtmosphereShaderUniforms {
  uBattleMix: { value: number };
}

/**
 * Extends MeshStandardMaterial once via onBeforeCompile with a shared uniform:
 * - Inside Park (uBattleMix = 0): slight vibrance & saturation lift + warm magical clarity.
 * - Battle Mode / Outside Park (uBattleMix = 1): darkened nocturnal contrast so VFX & lamps pop.
 */
export function applyAtmosphereGrading<T extends THREE.MeshStandardMaterial>(
  mat: T,
  uniforms: AtmosphereShaderUniforms
): T {
  mat.customProgramCacheKey = () => 'kidapawan-atmo-grade-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBattleMix = uniforms.uBattleMix;
    shader.fragmentShader =
      'uniform float uBattleMix;\n' +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
        {
          vec3 graded = gl_FragColor.rgb;
          float luma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
          float maxC = max(graded.r, max(graded.g, graded.b));
          float minC = min(graded.r, min(graded.g, graded.b));
          float satAmt = (maxC - minC) / max(maxC, 0.001);
          float parkSatBoost = 1.12 + (1.0 - clamp(satAmt, 0.0, 1.0)) * 0.22;
          float targetSat = mix(parkSatBoost, 0.92, uBattleMix);
          graded = max(vec3(0.0), mix(vec3(luma), graded, targetSat));
          vec3 parkTint = graded * vec3(1.03, 1.02, 1.06);
          vec3 battleTint = graded * vec3(0.58, 0.61, 0.76);
          gl_FragColor.rgb = mix(parkTint, battleTint, uBattleMix);
        }
        #include <tonemapping_fragment>
        `
      );
  };
  return mat;
}

export interface MaterialPalette {
  atmosphereUniforms: AtmosphereShaderUniforms;
  matte: THREE.MeshStandardMaterial;
  cloth: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  blossomFoliage: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  fireflyMat: THREE.MeshBasicMaterial;
  roadMarking: THREE.MeshStandardMaterial;
  hitFlash: THREE.MeshStandardMaterial;
  playerFlash: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  shadowGeo: THREE.PlaneGeometry;
}

export function createMaterialPalette(registry: ResourceRegistry): MaterialPalette {
  const atmosphereUniforms: AtmosphereShaderUniforms = {
    uBattleMix: { value: 0.0 },
  };

  // Smooth stylized clay/wood/skin finish
  const matte = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.78,
        metalness: 0.03,
      })
    ),
    atmosphereUniforms
  );

  // Matte fabric for character tunics, hoodies, and awnings
  const cloth = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.88,
        metalness: 0.01,
      })
    ),
    atmosphereUniforms
  );

  // Earth, sandstone, concrete & rock strata with warm dusk tinting
  const stone = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.92,
        metalness: 0.02,
      })
    ),
    atmosphereUniforms
  );

  // Crisp low-poly foliage canopies (pine greens, acacias, bushes)
  const foliage = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.82,
        metalness: 0.02,
      })
    ),
    atmosphereUniforms
  );

  // Stylized low-poly pink fantasy/cherry blossom tree canopy
  const blossomFoliage = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.72,
        metalness: 0.01,
      })
    ),
    atmosphereUniforms
  );

  // Metallic trims, blades, lampposts & vehicle details
  const metal = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.36,
        metalness: 0.42,
      })
    ),
    atmosphereUniforms
  );

  // Clean turquoise-blue reflective fountain water
  const water = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.1,
      metalness: 0.35,
      emissive: new THREE.Color(0x0284c7),
      emissiveIntensity: 0.25,
    })
  );

  // Warm golden lantern light glass (cozy dusk lamp-posts and lanterns)
  const lanternGlow = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.22,
      metalness: 0.04,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 1.55,
    })
  );

  // Cozy warm amber lit cottage and building windows
  const windowGlow = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.25,
      metalness: 0.03,
      emissive: new THREE.Color(0xfbbf24),
      emissiveIntensity: 1.45,
    })
  );

  // Floating luminescent firefly / ember particles
  const fireflyMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const roadMarking = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.84,
        metalness: 0.02,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    atmosphereUniforms
  );

  const hitFlash = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xfef08a),
      emissiveIntensity: 0.95,
      flatShading: true,
      roughness: 0.4,
      metalness: 0.1,
    })
  );

  const playerFlash = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff4d4f,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0.9,
      flatShading: true,
      roughness: 0.45,
      metalness: 0.05,
    })
  );

  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const ctx = shadowCanvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(30, 35, 65, 0.48)');
    grad.addColorStop(0.55, 'rgba(30, 35, 65, 0.2)');
    grad.addColorStop(1, 'rgba(30, 35, 65, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const shadowTex = registry.trackTex(new THREE.CanvasTexture(shadowCanvas));
  shadowTex.colorSpace = THREE.SRGBColorSpace;

  const contactShadow = registry.trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );

  const shadowGeo = registry.trackGeo(new THREE.PlaneGeometry(2.2, 2.2));
  shadowGeo.rotateX(-Math.PI / 2);

  return {
    atmosphereUniforms,
    matte,
    cloth,
    stone,
    foliage,
    blossomFoliage,
    metal,
    water,
    lanternGlow,
    windowGlow,
    fireflyMat,
    roadMarking,
    hitFlash,
    playerFlash,
    contactShadow,
    shadowGeo,
  };
}
