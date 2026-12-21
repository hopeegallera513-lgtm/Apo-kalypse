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

export interface DisposableResource {
  disposeAll(): void;
}

export class ResourceRegistry {
  private geometries = new Set<THREE.BufferGeometry>();
  private materials = new Set<THREE.Material>();
  private textures = new Set<THREE.Texture>();
  private disposables = new Set<DisposableResource>();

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

  public trackDisposable<T extends DisposableResource>(res: T): T {
    this.disposables.add(res);
    return res;
  }

  public disposeAll(): void {
    this.geometries.forEach((g) => g.dispose());
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.disposables.forEach((d) => d.disposeAll());
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
    this.disposables.clear();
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
  uQualityLevel: { value: number };
  uSunDir: { value: THREE.Vector3 };
}

/**
 * Hand-Painted Storybook Daylight Diorama Shader:
 * - Warm golden afternoon sunlit upward bounce + cool-blue/violet shadow fill.
 * - Subsurface wrap lighting & golden-lime backlit canopy translucency for foliage.
 * - Subtle world-space watercolor wash + stylized edge highlight on stone & terracotta.
 * - QualityTier-scaled vertex wind flutter and fragment shading complexity.
 */
export function applyAtmosphereGrading<T extends THREE.MeshStandardMaterial>(
  mat: T,
  uniforms: AtmosphereShaderUniforms,
  opts?: { worldPaintScale?: number; sunBounce?: number; isFoliage?: boolean; swayAmp?: number }
): T {
  const paintScale = (opts?.worldPaintScale ?? 0.085).toFixed(4);
  const sunBounce = (opts?.sunBounce ?? 0.055).toFixed(3);
  const isFoliage = opts?.isFoliage ? '1.0' : '0.0';
  const swayAmp = (opts?.swayAmp ?? 0.0).toFixed(4);
  const keyTag = `${paintScale}-${sunBounce}-${isFoliage}-${swayAmp}`;

  mat.customProgramCacheKey = () => `kidapawan-painterly-diorama-v5-${keyTag}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBattleMix = uniforms.uBattleMix;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uQualityLevel = uniforms.uQualityLevel;
    shader.uniforms.uSunDir = uniforms.uSunDir;

    shader.vertexShader =
      'uniform float uTime;\nuniform float uQualityLevel;\nvarying vec3 vAtmoWorldPos;\nvarying vec3 vAtmoWorldNormal;\n' +
      shader.vertexShader
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          if (${swayAmp} > 0.0001 && uQualityLevel > 0.05) {
            vec4 swayInst = vec4( transformed, 1.0 );
            #ifdef USE_INSTANCING
              swayInst = instanceMatrix * swayInst;
            #endif
            vec3 swayWp = ( modelMatrix * swayInst ).xyz;
            float phase = swayWp.x * 0.34 + swayWp.z * 0.29 + swayWp.y * 0.18;
            float gust = sin(uTime * 1.35 + phase) + 0.45 * cos(uTime * 2.15 + phase * 1.7);
            float flutter = 0.0;
            if (${isFoliage} > 0.5 && uQualityLevel > 0.35) {
              flutter = sin(uTime * 3.8 + swayWp.x * 2.1 + swayWp.z * 1.9 + transformed.y * 2.6) * 0.32;
            }
            float heightMask = clamp((swayWp.y - 0.55) * 0.25, 0.0, 1.0);
            transformed.x += (gust + flutter) * ${swayAmp} * heightMask;
            transformed.z += (cos(uTime * 1.15 + phase * 1.2) + flutter * 0.7) * ${swayAmp} * 0.72 * heightMask;
          }`
        )
        .replace(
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
            vec3 atmoWorldN = mat3( modelMatrix ) * atmoWn;
            vAtmoWorldNormal = length( atmoWorldN ) > 1e-5 ? normalize( atmoWorldN ) : vec3( 0.0, 1.0, 0.0 );
          }`
        );

    shader.fragmentShader =
      'uniform float uBattleMix;\nuniform float uTime;\nuniform float uQualityLevel;\nuniform vec3 uSunDir;\nvarying vec3 vAtmoWorldPos;\nvarying vec3 vAtmoWorldNormal;\n' +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
        {
          vec3 col = gl_FragColor.rgb;
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          vec3 wN = length(vAtmoWorldNormal) > 1e-5 ? normalize(vAtmoWorldNormal) : vec3(0.0, 1.0, 0.0);
          vec3 sunDirN = length(uSunDir) > 1e-5 ? normalize(uSunDir) : vec3(0.0, 1.0, 0.0);

          // Soft organic world-space watercolor brush wash (skipped on low tier)
          if (uQualityLevel > 0.25) {
            float p1 = sin(vAtmoWorldPos.x * ${paintScale} + cos(vAtmoWorldPos.z * (${paintScale} * 0.87)));
            float p2 = cos(vAtmoWorldPos.z * (${paintScale} * 1.23) - sin(vAtmoWorldPos.x * (${paintScale} * 0.71)));
            float brushWash = (p1 + p2) * 0.25;
            col *= (1.0 + brushWash * 0.068);
          }

          // Vivid daylight saturation in plaza vs scorched ash in combat zone
          float satBoost = mix(1.03, 0.74, uBattleMix);
          col = max(vec3(0.0), mix(vec3(luma), col, satBoost));

          float ndl = dot(wN, sunDirN);
          float upSun = smoothstep(-0.15, 0.92, wN.y);
          float shadowMask = smoothstep(0.50, 0.06, luma);

          // Foliage subsurface wrap lighting & golden-lime backlit canopy translucency
          if (${isFoliage} > 0.5) {
            float wrapNdl = clamp((ndl + 0.52) / 1.52, 0.0, 1.0);
            col *= mix(0.84, 1.06, smoothstep(-0.55, 0.65, wN.y));
            vec3 sssTint = vec3(0.11, 0.14, 0.035) * wrapNdl * (1.0 - uBattleMix * 0.65);
            col += col * sssTint;
            if (uQualityLevel > 0.25) {
              vec3 viewDiffW = cameraPosition - vAtmoWorldPos;
              vec3 viewDirW = length(viewDiffW) > 1e-5 ? normalize(viewDiffW) : vec3(0.0, 0.0, 1.0);
              float backScatter = pow(clamp(dot(viewDirW, -sunDirN) * 0.5 + 0.5, 0.0, 1.0), 2.8);
              col += vec3(0.10, 0.125, 0.035) * backScatter * upSun * (1.0 - uBattleMix * 0.75);
            }
          }

          // Warm golden-hour sunlight upward bounce (#FFF3D6 influence)
          vec3 sunTint = mix(vec3(1.0, 0.93, 0.76), vec3(0.82, 0.88, 0.46), ${isFoliage});
          col += col * sunTint * upSun * (${sunBounce} * 0.78 + 0.032 * ${isFoliage});

          // Cool-blue/violet shadow fill in plaza vs smoky crimson-ash shadow fill in combat zone
          vec3 skyShadow = mix(vec3(0.014, 0.022, 0.048), vec3(0.012, 0.026, 0.040), ${isFoliage});
          vec3 battleShadow = vec3(0.028, 0.015, 0.022);
          col += mix(skyShadow, battleShadow, uBattleMix * 0.74) * shadowMask;

          // Apocalyptic soot contrast & charred desaturation in combat zone only
          if (uBattleMix > 0.001) {
            vec3 ashTone = col * mix(vec3(0.92, 0.84, 0.80), vec3(0.74, 0.70, 0.62), ${isFoliage});
            float sootContrast = smoothstep(0.05, 0.82, luma);
            ashTone *= mix(0.84, 1.05, sootContrast);
            col = mix(col, ashTone, uBattleMix * 0.72);
          }

          // Stylized warm bevel/edge highlight + backlit rim (skipped on low tier)
          if (uQualityLevel > 0.25) {
            vec3 viewN = length(normal) > 1e-5 ? normalize(normal) : vec3(0.0, 0.0, 1.0);
            vec3 viewV = length(vViewPosition) > 1e-5 ? normalize(vViewPosition) : vec3(0.0, 0.0, 1.0);
            float fresnel = pow(1.0 - clamp(abs(dot(viewN, viewV)), 0.0, 1.0), 3.0);
            float edgeHighlight = smoothstep(0.45, 0.86, fresnel) * smoothstep(0.05, 0.82, wN.y);
            vec3 rimColor = mix(vec3(0.058, 0.056, 0.044), vec3(0.105, 0.125, 0.048), ${isFoliage});
            rimColor = mix(rimColor, vec3(0.115, 0.048, 0.022), uBattleMix * 0.75);
            col += rimColor * (fresnel * 0.65 + edgeHighlight * 0.55) * upSun;
          }
          col *= mix(0.98, 1.0, uBattleMix);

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
  /** Enables per-pixel surface mask (R channel of surfaceMaskTex: Skin SSS / Cloth / Hair Sheen / Armor Spec) */
  useSurfaceMask?: boolean;
  surfaceMaskTex?: THREE.Texture | null;
}

/**
 * Stylized Cel-Shaded Figurine Character PBR Shader:
 * - Supports both painted UV albedo+ORM+Normal atlases and vertex-colored modular props/weapons.
 * - 3-band stepped terminator ramp (highlight / midtone / cel shadow) matching illustrated turnarounds.
 * - Per-pixel or per-material Skin SSS, Hair Sheen, and Metallic Armor Specular without splitting into 5 draw calls.
 * - Crisp Fresnel silhouette rim highlight tinted by class/elemental energy.
 */
export function applyCharacterShading<T extends THREE.MeshStandardMaterial>(
  mat: T,
  uniforms: CharacterShaderUniforms,
  opts: CharacterShadingOptions
): T {
  const sub = (opts.subsurface ?? 0).toFixed(3);
  const sheen = (opts.hairSheen ?? 0).toFixed(3);
  const specW = (opts.armorSpec ?? 0).toFixed(3);
  const rimW = (opts.rimWeight ?? 0.35).toFixed(3);
  const satB = (opts.saturationBoost ?? 1.12).toFixed(3);
  const isUndead = opts.isUndead ? '1.0' : '0.0';
  const useMask = Boolean(opts.useSurfaceMask);
  const surfaceMaskUniform: { value: THREE.Texture | null } = {
    value: opts.surfaceMaskTex ?? null,
  };
  mat.userData.surfaceMaskUniform = surfaceMaskUniform;

  mat.customProgramCacheKey = () =>
    `kidapawan-char-cel-${opts.keyId}-${useMask ? 'masked' : 'flat'}-v6`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBattleMix = uniforms.uBattleMix;
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uRimColor = uniforms.uRimColor;
    shader.uniforms.uRimStrength = uniforms.uRimStrength;
    shader.uniforms.uHitFlash = uniforms.uHitFlash;
    shader.uniforms.uSelfIllum = uniforms.uSelfIllum;
    if (useMask) {
      shader.uniforms.uSurfaceMaskMap = surfaceMaskUniform;
    }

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
      uniform float uSelfIllum;
      ${useMask ? 'uniform sampler2D uSurfaceMaskMap;' : ''}
      varying float vCharHeight;\n` +
      shader.fragmentShader
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          #if defined( USE_COLOR ) || defined( USE_MAP )
            totalEmissiveRadiance *= diffuseColor.rgb * uSelfIllum;
          #else
            totalEmissiveRadiance *= uSelfIllum;
          #endif`
        )
        .replace(
          '#include <tonemapping_fragment>',
          `
        {
          vec3 col = gl_FragColor.rgb;
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          vec3 viewN = length(normal) > 1e-5 ? normalize(normal) : vec3(0.0, 0.0, 1.0);
          vec3 viewV = length(vViewPosition) > 1e-5 ? normalize(vViewPosition) : vec3(0.0, 0.0, 1.0);

          float maskSub = ${sub};
          float maskSheen = ${sheen};
          float maskSpec = ${specW};
          ${
            useMask
              ? `#ifdef USE_MAP
                float surfId = texture2D(uSurfaceMaskMap, vMapUv).r;
                maskSub = (1.0 - smoothstep(0.18, 0.30, surfId)) * ${sub};
                maskSheen = smoothstep(0.54, 0.62, surfId) * (1.0 - smoothstep(0.74, 0.80, surfId)) * ${sheen};
                maskSpec = smoothstep(0.74, 0.86, surfId) * ${specW};
              #endif`
              : ''
          }

          // Primary key light direction in view space for crisp cel terminator
          float ndl = dot(viewN, normalize(vec3(0.28, 0.76, 0.58)));
          float bandShadow = smoothstep(-0.18, -0.06, ndl);
          float bandMid = smoothstep(0.16, 0.28, ndl);
          float bandHigh = smoothstep(0.64, 0.76, ndl);
          float celFactor = mix(0.64, 0.90, bandShadow);
          celFactor = mix(celFactor, 1.07, bandMid);
          celFactor = mix(celFactor, 1.15, bandHigh);

          if (${isUndead} < 0.5) {
            #if defined( USE_COLOR ) || defined( USE_MAP )
              // Blend physical scene radiance with crisp cel-stepped base albedo so painted details stay sharp & chromatic
              vec3 celBase = diffuseColor.rgb * celFactor;
              float envFollow = clamp(0.45 + luma * 0.85, 0.38, 1.25);
              col = mix(col, celBase * envFollow, 0.44);
            #else
              col *= mix(0.84, 1.12, bandShadow * 0.55 + bandMid * 0.45);
            #endif
          } else {
            #ifdef USE_MAP
              vec3 undeadCel = diffuseColor.rgb * mix(0.68, 1.08, bandShadow * 0.62 + bandHigh * 0.38);
              float undeadEnv = clamp(0.42 + luma * 0.9, 0.35, 1.2);
              col = mix(col, undeadCel * undeadEnv, 0.36);
            #else
              col *= mix(0.76, 1.08, bandShadow * 0.65 + bandHigh * 0.35);
            #endif
          }

          // Vivid illustrated color saturation
          float celLuma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = max(vec3(0.0), mix(vec3(celLuma), col, ${satB}));

          // Warm rose-peach SSS shadow tint on skin vs cool slate shadow shift on cloth/metal
          float shadowMask = 1.0 - bandShadow;
          vec3 warmSss = vec3(0.085, 0.026, 0.022) * maskSub;
          vec3 coolShadow = vec3(-0.015, -0.008, 0.024) * (1.0 - maskSub);
          col += (warmSss + coolShadow * col) * shadowMask;

          // Crisp anime horizontal hair sheen halo
          if (maskSheen > 0.001) {
            float haloPos = smoothstep(0.18, 0.42, viewN.y) * smoothstep(0.76, 0.48, viewN.y);
            float haloFront = smoothstep(0.05, 0.36, viewN.z);
            float crispBand = smoothstep(0.32, 0.52, haloPos * haloFront);
            col += mix(col, vec3(1.0, 0.98, 0.92), 0.35) * crispBand * maskSheen;
          }

          // Crisp stepped metallic specular band on armor plates, gauntlets & buckles
          if (maskSpec > 0.001) {
            vec3 halfRaw = normalize(vec3(0.26, 0.70, 0.66)) + viewV;
            vec3 halfVec = length(halfRaw) > 1e-5 ? normalize(halfRaw) : viewV;
            float ndh = dot(viewN, halfVec);
            float sharpSpec = smoothstep(0.76, 0.82, ndh);
            float broadSpec = smoothstep(0.48, 0.58, ndh) * 0.28;
            col += vec3(0.95, 0.98, 1.0) * (sharpSpec + broadSpec) * maskSpec;
          }

          // Grounding vertical ambient occlusion
          float groundAO = mix(0.86, 1.03, smoothstep(-0.05, 1.48, vCharHeight));
          col *= groundAO;

          // Crisp Fresnel rim highlight
          float rimRaw = 1.0 - clamp(abs(dot(viewN, viewV)), 0.0, 1.0);
          float crispRim = smoothstep(0.56, 0.78, rimRaw);
          float topBias = 0.40 + 0.60 * smoothstep(-0.22, 0.72, viewN.y);
          #if defined( USE_COLOR ) || defined( USE_MAP )
            vec3 rimHue = mix(diffuseColor.rgb * 1.15, uRimColor, 0.58);
          #else
            vec3 rimHue = uRimColor;
          #endif
          col += rimHue * crispRim * topBias * ${rimW} * (${isUndead} > 0.5 ? 0.16 : max(0.52, uRimStrength));

          // Clean hit-flash feedback
          if (${isUndead} < 0.5 && uHitFlash > 0.001) {
            col = mix(col, vec3(1.0, 0.42, 0.36), clamp(uHitFlash, 0.0, 1.0) * 0.75);
          }

          gl_FragColor.rgb = max(vec3(0.0), col);
        }
        #include <tonemapping_fragment>
        `
      );
  };
  return mat;
}

/**
 * Creates a single-draw-call unified character material driven by painted Albedo + Normal + packed ORM/Mask maps.
 */
export function createAtlasCharacterMaterial(
  uniforms: CharacterShaderUniforms,
  registry: ResourceRegistry,
  texBundle: { albedoMap: THREE.Texture; normalMap: THREE.Texture; ormMap: THREE.Texture },
  opts: {
    keyId: string;
    isUndead?: boolean;
    lowShimmer?: boolean;
  }
): THREE.MeshStandardMaterial {
  const mat = registry.trackMat(
    new THREE.MeshStandardMaterial({
      map: texBundle.albedoMap,
      normalMap: texBundle.normalMap,
      normalScale: new THREE.Vector2(opts.isUndead ? 0.65 : 0.42, opts.isUndead ? 0.65 : 0.42),
      roughnessMap: texBundle.ormMap,
      metalnessMap: texBundle.ormMap,
      roughness: 1.0,
      metalness: opts.lowShimmer ? 0.35 : 0.9,
      envMapIntensity: opts.isUndead ? 0.52 : opts.lowShimmer ? 0.32 : 0.85,
      flatShading: false,
      vertexColors: false,
      emissive: opts.isUndead ? new THREE.Color(0x000000) : new THREE.Color(0xffffff),
      emissiveIntensity: opts.isUndead ? 0 : opts.lowShimmer ? 0.9 : 2.35,
    })
  );

  return applyCharacterShading(mat, uniforms, {
    keyId: opts.keyId,
    subsurface: opts.isUndead ? 0.22 : 0.92,
    hairSheen: opts.isUndead ? 0.0 : 0.34,
    armorSpec: opts.isUndead ? 0.14 : opts.lowShimmer ? 0.12 : 0.36,
    rimWeight: opts.isUndead ? 0.18 : opts.lowShimmer ? 0.14 : 0.38,
    saturationBoost: opts.isUndead ? 1.03 : 1.1,
    isUndead: opts.isUndead,
    useSurfaceMask: true,
    surfaceMaskTex: texBundle.ormMap,
  });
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
  charLancerArmor: THREE.MeshStandardMaterial;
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
    uQualityLevel: { value: 1.0 },
    uSunDir: { value: new THREE.Vector3(-20, 36, -32).normalize() },
  };

  const characterUniforms: CharacterShaderUniforms = {
    uBattleMix: atmosphereUniforms.uBattleMix,
    uTime: atmosphereUniforms.uTime,
    uRimColor: { value: new THREE.Color(0xfff8e0) },
    uRimStrength: { value: 0.55 },
    uHitFlash: { value: 0.0 },
    uSelfIllum: { value: 0.0 },
  };

  // Faceted rough-edge clay / timber / decorative surface
  const matte = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.plasterWall,
        flatShading: true,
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
        flatShading: true,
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
        flatShading: true,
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
        flatShading: true,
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
        flatShading: true,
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
        flatShading: true,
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
        flatShading: true,
        roughness: 0.88,
        metalness: 0.02,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.06, sunBounce: 0.035 }
  );

  // Faceted painted leaf-cluster canopies & hedges
  const foliage = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.foliageLeaf,
        flatShading: true,
        roughness: 0.84,
        metalness: 0.0,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.14, sunBounce: 0.085, isFoliage: true, swayAmp: 0.045 }
  );

  // Warm sunlit flowering / orchard canopy accents
  const blossomFoliage = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.foliageLeaf,
        flatShading: true,
        roughness: 0.78,
        metalness: 0.0,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.15, sunBounce: 0.09, isFoliage: true, swayAmp: 0.038 }
  );

  // Soft painted wrought-iron, bronze & warm metallic accents
  const metal = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.42,
        metalness: 0.48,
      })
    ),
    atmosphereUniforms,
    { worldPaintScale: 0.1, sunBounce: 0.04 }
  );

  // Stylized Cel-Shaded Figurine Hero Character MeshStandardMaterials
  const charSkin = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.66,
        metalness: 0.0,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 2.35,
      })
    ),
    characterUniforms,
    { keyId: 'skin', subsurface: 0.92, rimWeight: 0.34, saturationBoost: 1.09 }
  );

  const charHair = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.50,
        metalness: 0.04,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 2.75,
      })
    ),
    characterUniforms,
    { keyId: 'hair', hairSheen: 0.34, rimWeight: 0.38, saturationBoost: 1.12 }
  );

  const charCloth = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.clothWeave,
        emissiveMap: textures.clothWeave,
        flatShading: false,
        roughness: 0.84,
        metalness: 0.0,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 2.55,
      })
    ),
    characterUniforms,
    { keyId: 'cloth', rimWeight: 0.36, saturationBoost: 1.11 }
  );

  const charLeather = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.60,
        metalness: 0.08,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 2.25,
      })
    ),
    characterUniforms,
    { keyId: 'leather', armorSpec: 0.14, rimWeight: 0.34, saturationBoost: 1.09 }
  );

  const charArmor = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.30,
        metalness: 0.56,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 2.95,
      })
    ),
    characterUniforms,
    { keyId: 'armor', armorSpec: 0.36, rimWeight: 0.44, saturationBoost: 1.08 }
  );

  // Lancer low-shimmer armor/bodysuit material: 70% reduction in reflectivity, specularity, rim & self-illum shimmer
  const charLancerArmor = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.79,
        metalness: 0.17,
        envMapIntensity: 0.30,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.89,
      })
    ),
    characterUniforms,
    { keyId: 'lancer-armor', armorSpec: 0.11, rimWeight: 0.13, saturationBoost: 1.08 }
  );

  // Faceted rough-edge enemy materials
  const zombieFlesh = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        map: textures.plasterWall,
        flatShading: true,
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
        flatShading: true,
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
        flatShading: true,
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
      flatShading: true,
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
      flatShading: true,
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
      flatShading: true,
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
        flatShading: true,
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
