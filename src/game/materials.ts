import * as THREE from 'three';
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
const _hsl = { h: 0, s: 0, l: 0 };
const _gradeColor = new THREE.Color();

/**
 * Smooth painterly vertex-gradient coloring (abandons flat-shaded low-poly facets).
 * Keeps indexed smooth topology, computes smooth vertex normals, and paints a soft
 * sunlit-top / grounded-base ambient gradient for a tactile hand-painted diorama feel.
 */
export function colorizeGeometry(
  geo: THREE.BufferGeometry,
  hexColor: number,
  gradientAmp = 0.04,
  registry?: ResourceRegistry,
  _displaceAmp = 0
): THREE.BufferGeometry {
  void _displaceAmp;
  const pos = geo.attributes.position;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const minY = bb ? bb.min.y : -0.5;
  const spanY = bb ? Math.max(0.001, bb.max.y - bb.min.y) : 1;

  // Ensure smooth interpolated vertex normals on indexed geometry
  geo.computeVertexNormals();
  const norm = geo.attributes.normal;

  const colors = new Float32Array(pos.count * 3);
  _baseColor.setHex(hexColor);
  _baseColor.getHSL(_hsl);

  const amp = Math.min(0.11, Math.max(0.025, gradientAmp * 1.4));

  for (let i = 0; i < pos.count; i++) {
    const vy = pos.getY(i);
    const ny = norm ? norm.getY(i) : 0;
    const hNorm = THREE.MathUtils.clamp((vy - minY) / spanY, 0, 1);

    // Warm sunlit crown lift & soft shaded base grounding (no random triangle jitter!)
    const litShift = (hNorm - 0.42) * amp + ny * (amp * 0.48);
    // Subtle painterly hue shift: warmer golden-yellow in sunlit areas, cooler emerald/teal in base shadows
    const hueShift = (hNorm - 0.5) * -0.014;
    const sat = THREE.MathUtils.clamp(_hsl.s * 1.05 + (0.5 - hNorm) * 0.04, 0, 1);
    const lit = THREE.MathUtils.clamp(_hsl.l + litShift, 0.05, 0.96);

    _gradeColor.setHSL((_hsl.h + hueShift + 1) % 1, sat, lit);
    const idx = i * 3;
    colors[idx] = _gradeColor.r;
    colors[idx + 1] = _gradeColor.g;
    colors[idx + 2] = _gradeColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (registry) registry.trackGeo(geo);
  return geo;
}

/**
 * Scales box/plane/cylinder UVs smoothly in world-proportion units so procedural
 * hand-painted textures (grass, plaster, shingles, wood, flagstones) maintain crisp texel density.
 */
export function scaleGeometryUVs(
  geo: THREE.BufferGeometry,
  scaleU: number,
  scaleV = scaleU
): THREE.BufferGeometry {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * scaleU, uv.getY(i) * scaleV);
  }
  uv.needsUpdate = true;
  return geo;
}

export interface AtmosphereShaderUniforms {
  uBattleMix: { value: number };
  uTime: { value: number };
}

/**
 * Hand-Painted Storybook Daylight Diorama Shader:
 * - Warm golden afternoon sunlit upward bounce + airy pastel sky-teal shadow fill.
 * - Subtle low-frequency world-space painterly watercolor warmth variation so large lawns
 *   and stone terraces feel hand-brushed rather than tiled.
 * - Gentle golden-hour warmth shift in outdoor adventure streets while keeping the exact
 *   bright, crisp, high-craft painterly palette of the reference art style.
 */
export function applyAtmosphereGrading<T extends THREE.MeshStandardMaterial>(
  mat: T,
  uniforms: AtmosphereShaderUniforms,
  opts?: { worldPaintScale?: number; sunBounce?: number; isFoliage?: boolean }
): T {
  const paintScale = (opts?.worldPaintScale ?? 0.085).toFixed(4);
  const sunBounce = (opts?.sunBounce ?? 0.055).toFixed(3);
  const isFoliage = opts?.isFoliage ? '1.0' : '0.0';
  const keyTag = `${paintScale}-${sunBounce}-${isFoliage}`;

  mat.customProgramCacheKey = () => `kidapawan-painterly-diorama-v3-${keyTag}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBattleMix = uniforms.uBattleMix;
    shader.uniforms.uTime = uniforms.uTime;

    shader.vertexShader =
      'varying vec3 vAtmoWorldPos;\nvarying vec3 vAtmoWorldNormal;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        {
          vec4 atmoWp = vec4( transformed, 1.0 );
          vec3 atmoWn = objectNormal;
          #ifdef USE_INSTANCING
            atmoWp = instanceMatrix * atmoWp;
            atmoWn = mat3( instanceMatrix ) * atmoWn;
          #endif
          vAtmoWorldPos = ( modelMatrix * atmoWp ).xyz;
          vAtmoWorldNormal = normalize( mat3( modelMatrix ) * atmoWn );
        }`
      );

    shader.fragmentShader =
      'uniform float uBattleMix;\nuniform float uTime;\nvarying vec3 vAtmoWorldPos;\nvarying vec3 vAtmoWorldNormal;\n' +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
        {
          vec3 col = gl_FragColor.rgb;
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));

          // Soft organic world-space watercolor brush wash (breaks tiling naturally)
          float p1 = sin(vAtmoWorldPos.x * ${paintScale} + cos(vAtmoWorldPos.z * (${paintScale} * 0.87)));
          float p2 = cos(vAtmoWorldPos.z * (${paintScale} * 1.23) - sin(vAtmoWorldPos.x * (${paintScale} * 0.71)));
          float brushWash = (p1 + p2) * 0.25; // -0.5..0.5
          col *= (1.0 + brushWash * 0.065);

          // Rich sunlit painterly saturation & velvety tone
          float satBoost = mix(1.10, 1.07, uBattleMix);
          col = max(vec3(0.0), mix(vec3(luma), col, satBoost));

          // World-normal sunlit top warmth vs airy pastel sky-teal shadow fill
          vec3 wN = normalize(vAtmoWorldNormal);
          float upSun = smoothstep(-0.15, 0.92, wN.y);
          float shadowMask = smoothstep(0.48, 0.06, luma);

          // Warm golden-sunlight top bounce (stronger golden-lime translucency on plump foliage)
          vec3 sunTint = mix(vec3(0.95, 0.86, 0.56), vec3(0.84, 0.96, 0.34), ${isFoliage});
          col += col * sunTint * upSun * (${sunBounce} + 0.045 * ${isFoliage});

          // Clean pastel turquoise-sky shadow bounce (eliminates dark muddy shadows!)
          vec3 skyShadow = mix(vec3(0.022, 0.048, 0.062), vec3(0.018, 0.056, 0.052), ${isFoliage});
          vec3 battleShadow = vec3(0.032, 0.036, 0.058);
          col += mix(skyShadow, battleShadow, uBattleMix * 0.65) * shadowMask;

          // Subtle golden-hour adventure mood outside plaza (warm honey highlights + crisp contrast)
          if (uBattleMix > 0.001) {
            vec3 goldenHour = col * vec3(1.03, 0.99, 0.93);
            col = mix(col, goldenHour, uBattleMix * 0.55);
          }

          // Gentle sunlit edge wrap for tactile soft-clay diorama separation
          vec3 viewN = normalize(normal);
          vec3 viewV = normalize(vViewPosition);
          float fresnel = pow(1.0 - clamp(abs(dot(viewN, viewV)), 0.0, 1.0), 3.0);
          col += vec3(0.048, 0.052, 0.042) * fresnel * upSun;

          gl_FragColor.rgb = col;
        }
        #include <tonemapping_fragment>
        `
      );
  };
  return mat;
}

export interface CharacterShaderUniforms {
  uBattleMix: { value: number };
  uTime: { value: number };
  uRimColor: { value: THREE.Color };
  uRimStrength: { value: number };
  uHitFlash: { value: number };
}

export interface CharacterShadingOptions {
  keyId: string;
  subsurface?: number;
  hairSheen?: number;
  rimWeight?: number;
  saturationBoost?: number;
  isUndead?: boolean;
}

/**
 * Smooth Painterly Figurine Character PBR Shader:
 * - Velvety hand-painted studio lighting with warm peach skin subsurface scattering.
 * - Clean sky-tinted shadow bounce so characters harmonize seamlessly with the sunlit diorama.
 * - Soft directional hair silk sheen without harsh faceted crystal highlights.
 */
export function applyCharacterShading<T extends THREE.MeshStandardMaterial>(
  mat: T,
  uniforms: CharacterShaderUniforms,
  opts: CharacterShadingOptions
): T {
  const sub = (opts.subsurface ?? 0).toFixed(3);
  const sheen = (opts.hairSheen ?? 0).toFixed(3);
  const rimW = (opts.rimWeight ?? 0.25).toFixed(3);
  const satB = (opts.saturationBoost ?? 1.08).toFixed(3);
  const isUndead = opts.isUndead ? '1.0' : '0.0';

  mat.customProgramCacheKey = () => `kidapawan-char-painterly-${opts.keyId}-v3`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBattleMix = uniforms.uBattleMix;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uRimColor = uniforms.uRimColor;
    shader.uniforms.uRimStrength = uniforms.uRimStrength;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;

    shader.vertexShader =
      'varying float vCharHeight;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vCharHeight = transformed.y;`
      );

    shader.fragmentShader =
      `uniform float uBattleMix;
      uniform float uTime;
      uniform vec3 uRimColor;
      uniform float uRimStrength;
      uniform float uHitFlash;
      varying float vCharHeight;\n` +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
        {
          vec3 col = gl_FragColor.rgb;
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));

          col = max(vec3(0.0), mix(vec3(luma), col, ${satB}));

          // Warm peach subsurface wrap for human skin + airy sky shadow fill
          float shadowMask = smoothstep(0.52, 0.04, luma);
          vec3 skyBounce = mix(vec3(0.028, 0.044, 0.056), vec3(0.022, 0.032, 0.044), ${isUndead});
          vec3 warmSss = vec3(0.095, 0.038, 0.024) * ${sub};
          col += (skyBounce * (1.0 - ${sub} * 0.65) + warmSss) * shadowMask;

          // Velvety daylight upper-front lift so faces and outfits read with soft storybook clarity
          vec3 viewN = normalize(normal);
          vec3 viewV = normalize(vViewPosition);
          if (${isUndead} < 0.5) {
            float softLift = 0.5 + 0.5 * clamp(dot(viewN, normalize(vec3(0.22, 0.78, 0.58))), -1.0, 1.0);
            col += col * softLift * 0.11 + vec3(0.020, 0.018, 0.014) * softLift;
          } else {
            float mobLift = 0.5 + 0.5 * clamp(dot(viewN, normalize(vec3(0.18, 0.72, 0.62))), -1.0, 1.0);
            col += col * mobLift * 0.05;
          }

          // Soft silky hair highlight band (gentle curved halo, never metallic)
          if (${sheen} > 0.001) {
            float band = pow(clamp(dot(viewN, normalize(vec3(0.18, 0.84, 0.51))), 0.0, 1.0), 10.0);
            col += (col * 0.75 + vec3(0.18, 0.16, 0.12)) * band * ${sheen};
          }

          // Gentle vertical grounding AO from boots up to face
          float groundAO = mix(0.88, 1.04, smoothstep(-0.05, 1.55, vCharHeight));
          col *= groundAO;

          // Very soft daylight rim kiss (no glowing crystal outline!)
          float fresnel = pow(1.0 - clamp(abs(dot(viewN, viewV)), 0.0, 1.0), 3.1);
          float topBias = 0.45 + 0.55 * smoothstep(-0.25, 0.75, viewN.y);
          vec3 rimHue = mix(vec3(1.0, 0.96, 0.86), uRimColor, 0.25);
          col += rimHue * fresnel * topBias * ${rimW} * (${isUndead} > 0.5 ? 0.12 : clamp(uRimStrength, 0.15, 0.42));

          // Clean hit-flash feedback
          if (${isUndead} < 0.5 && uHitFlash > 0.001) {
            col = mix(col, vec3(1.0, 0.42, 0.36), clamp(uHitFlash, 0.0, 1.0) * 0.72);
          }

          gl_FragColor.rgb = col;
        }
        #include <tonemapping_fragment>
        `
      );
  };
  return mat;
}

export interface MaterialPalette {
  textures: PainterlyTextureSet;
  atmosphereUniforms: AtmosphereShaderUniforms;
  characterUniforms: CharacterShaderUniforms;
  matte: THREE.MeshStandardMaterial;
  cloth: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  road: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  blossomFoliage: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  charSkin: THREE.MeshStandardMaterial;
  charHair: THREE.MeshStandardMaterial;
  charCloth: THREE.MeshStandardMaterial;
  charLeather: THREE.MeshStandardMaterial;
  charArmor: THREE.MeshStandardMaterial;
  zombieFlesh: THREE.MeshStandardMaterial;
  zombieCloth: THREE.MeshStandardMaterial;
  zombieBone: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  lanternGlow: THREE.MeshStandardMaterial;
  windowGlow: THREE.MeshStandardMaterial;
  fireflyMat: THREE.MeshBasicMaterial;
  roadMarking: THREE.MeshStandardMaterial;
  hitFlash: THREE.MeshStandardMaterial;
  playerFlash: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  contactShadowHero: THREE.MeshBasicMaterial;
  shadowGeo: THREE.PlaneGeometry;
}

export function createMaterialPalette(registry: ResourceRegistry): MaterialPalette {
  const textures = createPainterlyTextures(registry);

  const atmosphereUniforms: AtmosphereShaderUniforms = {
    uBattleMix: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const characterUniforms: CharacterShaderUniforms = {
    uBattleMix: atmosphereUniforms.uBattleMix,
    uTime: atmosphereUniforms.uTime,
    uRimColor: { value: new THREE.Color(0xfff4d6) },
    uRimStrength: { value: 0.28 },
    uHitFlash: { value: 0.0 },
  };

  // Smooth hand-painted clay / timber / decorative surface
  const matte = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.plasterWall,
        flatShading: false,
        roughness: 0.80,
        metalness: 0.02,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.075, sunBounce: 0.05 }
  );

  // Soft woven linen fabric for awnings, parasols, stalls & banners
  const cloth = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.clothWeave,
        flatShading: false,
        roughness: 0.90,
        metalness: 0.0,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.12, sunBounce: 0.06 }
  );

  // Warm painted stucco, plaster walls, stonework & curbs
  const stone = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.plasterWall,
        flatShading: false,
        roughness: 0.86,
        metalness: 0.02,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.065, sunBounce: 0.045 }
  );

  // Velvety hand-painted meadow grass turf
  const grass = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.grass,
        flatShading: false,
        roughness: 0.92,
        metalness: 0.0,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.055, sunBounce: 0.065, isFoliage: true }
  );

  // Scalloped cottage roof shingles
  const roof = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.roofShingle,
        flatShading: false,
        roughness: 0.78,
        metalness: 0.04,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.09, sunBounce: 0.06 }
  );

  // Warm carved timber, trunks, fences & benches
  const wood = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.woodGrain,
        flatShading: false,
        roughness: 0.84,
        metalness: 0.02,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.11, sunBounce: 0.04 }
  );

  // Sunlit painted stone-slate street surface
  const road = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.roadStone,
        flatShading: false,
        roughness: 0.88,
        metalness: 0.02,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.06, sunBounce: 0.035 }
  );

  // Lush plump painted leaf-cluster canopies & hedges
  const foliage = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.foliageLeaf,
        flatShading: false,
        roughness: 0.84,
        metalness: 0.0,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.14, sunBounce: 0.085, isFoliage: true }
  );

  // Warm sunlit flowering / orchard canopy accents
  const blossomFoliage = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.foliageLeaf,
        flatShading: false,
        roughness: 0.78,
        metalness: 0.0,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.15, sunBounce: 0.09, isFoliage: true }
  );

  // Soft painted wrought-iron, bronze & warm metallic accents
  const metal = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.42,
        metalness: 0.48,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.1, sunBounce: 0.04 }
  );

  // Smooth Painterly Figurine Hero Character PBR Materials
  const charSkin = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.68,
        metalness: 0.0,
        clearcoat: 0.02,
        envMapIntensity: 0.65,
      })
    ),
    characterUniforms,
    { keyId: 'skin', subsurface: 0.9, rimWeight: 0.22, saturationBoost: 1.06 }
  );

  const charHair = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.56,
        metalness: 0.02,
        clearcoat: 0.10,
        clearcoatRoughness: 0.52,
        envMapIntensity: 0.72,
      })
    ),
    characterUniforms,
    { keyId: 'hair', hairSheen: 0.22, rimWeight: 0.24, saturationBoost: 1.09 }
  );

  const charCloth = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        map: textures.clothWeave,
        flatShading: false,
        roughness: 0.88,
        metalness: 0.0,
        sheen: 0.35,
        sheenRoughness: 0.68,
        envMapIntensity: 0.6,
      })
    ),
    characterUniforms,
    { keyId: 'cloth', rimWeight: 0.20, saturationBoost: 1.08 }
  );

  const charLeather = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.68,
        metalness: 0.05,
        clearcoat: 0.08,
        envMapIntensity: 0.72,
      })
    ),
    characterUniforms,
    { keyId: 'leather', rimWeight: 0.20, saturationBoost: 1.06 }
  );

  const charArmor = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.38,
        metalness: 0.45,
        clearcoat: 0.24,
        clearcoatRoughness: 0.3,
        envMapIntensity: 0.95,
      })
    ),
    characterUniforms,
    { keyId: 'armor', rimWeight: 0.26, saturationBoost: 1.05 }
  );

  // Smooth Stylized Painterly Enemy Materials (zero flat-shaded low-poly chunks!)
  const zombieFlesh = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.plasterWall,
        flatShading: false,
        roughness: 0.82,
        metalness: 0.0,
        envMapIntensity: 0.55,
      })
    ),
    characterUniforms,
    { keyId: 'zflesh', subsurface: 0.22, rimWeight: 0.18, saturationBoost: 1.02, isUndead: true }
  );

  const zombieCloth = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.clothWeave,
        flatShading: false,
        roughness: 0.92,
        metalness: 0.0,
        envMapIntensity: 0.45,
      })
    ),
    characterUniforms,
    { keyId: 'zcloth', rimWeight: 0.16, saturationBoost: 1.02, isUndead: true }
  );

  const zombieBone = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.plasterWall,
        flatShading: false,
        roughness: 0.64,
        metalness: 0.08,
        envMapIntensity: 0.65,
      })
    ),
    characterUniforms,
    { keyId: 'zbone', rimWeight: 0.22, saturationBoost: 1.04, isUndead: true }
  );

  // Serene sunlit turquoise-jade fountain & canal water
  const water = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: false,
      roughness: 0.16,
      metalness: 0.12,
      emissive: new THREE.Color(0x2ea7b8),
      emissiveIntensity: 0.18,
    })
  );

  // Cozy sunlit cream-gold lamp glass
  const lanternGlow = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: false,
      roughness: 0.3,
      metalness: 0.02,
      emissive: new THREE.Color(0xfbbf24),
      emissiveIntensity: 0.85,
    })
  );

  // Cozy sunlit cottage windowpanes (soft cream-sky tint with warm glow)
  const windowGlow = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: false,
      roughness: 0.22,
      metalness: 0.08,
      emissive: new THREE.Color(0xfde68a),
      emissiveIntensity: 0.45,
    })
  );

  // Soft sunlit floating pollen / firefly motes
  const fireflyMat = registry.trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xfff8c6,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const roadMarking = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.86,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.06, sunBounce: 0.03 }
  );

  const hitFlash = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xfef08a),
      emissiveIntensity: 0.9,
      flatShading: false,
      roughness: 0.45,
      metalness: 0.05,
    })
  );

  const playerFlash = registry.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xff6b6b,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 0.8,
      flatShading: false,
      roughness: 0.45,
      metalness: 0.05,
    })
  );

  // Clean sunlit teal-olive contact shadows (matches daylight diorama shadows in reference)
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const ctx = shadowCanvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(34, 58, 54, 0.36)');
    grad.addColorStop(0.55, 'rgba(38, 64, 58, 0.16)');
    grad.addColorStop(1, 'rgba(38, 64, 58, 0)');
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
      opacity: 0.72,
    })
  );

  const heroShadowCanvas = document.createElement('canvas');
  heroShadowCanvas.width = 64;
  heroShadowCanvas.height = 64;
  const hCtx = heroShadowCanvas.getContext('2d');
  if (hCtx) {
    const grad = hCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(28, 50, 48, 0.48)');
    grad.addColorStop(0.45, 'rgba(34, 60, 56, 0.24)');
    grad.addColorStop(0.8, 'rgba(38, 64, 60, 0.08)');
    grad.addColorStop(1, 'rgba(38, 64, 60, 0)');
    hCtx.fillStyle = grad;
    hCtx.fillRect(0, 0, 64, 64);
  }
  const heroShadowTex = registry.trackTex(new THREE.CanvasTexture(heroShadowCanvas));
  heroShadowTex.colorSpace = THREE.SRGBColorSpace;

  const contactShadowHero = registry.trackMat(
    new THREE.MeshBasicMaterial({
      map: heroShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.85,
    })
  );

  const shadowGeo = registry.trackGeo(new THREE.PlaneGeometry(2.2, 2.2));
  shadowGeo.rotateX(-Math.PI / 2);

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
