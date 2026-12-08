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
  uTime: { value: number };
}

/**
 * Extends MeshStandardMaterial once via onBeforeCompile with spatial + zone uniforms:
 * - Inside Kidapawan Plaza (park_lobby): dark twilight fairy sanctuary — deep velvet indigo shadows,
 *   luminous cyan fountain bounce, subtle shimmer, and lavender-aqua rim light.
 * - Outside Plaza / Combat Zone: dark zombie apocalypse — desaturated cold ash & bruised slate
 *   contrast, gritty shadow crush, and eerie wet/moonlit silhouette rim.
 */
export function applyAtmosphereGrading<T extends THREE.MeshStandardMaterial>(
  mat: T,
  uniforms: AtmosphereShaderUniforms
): T {
  mat.customProgramCacheKey = () => 'kidapawan-atmo-grade-v2';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uBattleMix = uniforms.uBattleMix;
    shader.uniforms.uTime = uniforms.uTime;

    shader.vertexShader =
      'varying vec3 vAtmoWorldPos;\n' +
      shader.vertexShader.replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        {
          vec4 atmoWp = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            atmoWp = instanceMatrix * atmoWp;
          #endif
          vAtmoWorldPos = ( modelMatrix * atmoWp ).xyz;
        }`
      );

    shader.fragmentShader =
      'uniform float uBattleMix;\nuniform float uTime;\nvarying vec3 vAtmoWorldPos;\n' +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
        {
          vec3 graded = gl_FragColor.rgb;
          float luma = dot(graded, vec3(0.2126, 0.7152, 0.0722));
          float maxC = max(graded.r, max(graded.g, graded.b));
          float minC = min(graded.r, min(graded.g, graded.b));
          float satAmt = (maxC - minC) / max(maxC, 0.001);

          // Spatial plaza sanctuary SDF (box: x in [-52, 56], z in [-49.5, 49.5])
          vec2 dBox = abs(vAtmoWorldPos.xz - vec2(2.0, 0.0)) - vec2(54.0, 49.5);
          float plazaSdf = length(max(dBox, 0.0)) + min(max(dBox.x, dBox.y), 0.0);
          float plazaMask = 1.0 - smoothstep(-5.5, 4.5, plazaSdf);
          float apocMix = clamp(max(uBattleMix, 1.0 - plazaMask), 0.0, 1.0);

          vec3 viewN = normalize(normal);
          vec3 viewV = normalize(vViewPosition);
          float fresnel = pow(1.0 - clamp(abs(dot(viewN, viewV)), 0.0, 1.0), 2.35);

          // 1) Dark & Dreamy Fairy Plaza Sanctuary
          float fairySat = 1.18 + (1.0 - clamp(satAmt, 0.0, 1.0)) * 0.24;
          vec3 fairyCol = max(vec3(0.0), mix(vec3(luma), graded, fairySat));
          float fairyShadow = smoothstep(0.46, 0.02, luma);
          fairyCol = mix(
            fairyCol * vec3(0.88, 0.90, 1.04),
            fairyCol * vec3(0.64, 0.58, 0.96) + vec3(0.012, 0.008, 0.032),
            fairyShadow * 0.62
          );
          float fountainDist = length(vAtmoWorldPos.xz);
          float fountainBounce = exp(-fountainDist * 0.045);
          float shimmer = 0.5 + 0.5 * sin(vAtmoWorldPos.x * 0.65 + uTime * 1.15) * cos(vAtmoWorldPos.z * 0.65 - uTime * 0.9);
          fairyCol += vec3(0.025, 0.095, 0.145) * fountainBounce * (0.75 + 0.25 * shimmer);
          vec3 fairyRim = mix(vec3(0.22, 0.34, 0.78), vec3(0.22, 0.78, 0.92), fountainBounce);
          fairyCol += fairyRim * fresnel * (0.14 + 0.18 * fountainBounce);

          // 2) Dark Zombie Apocalypse Streets
          vec3 apocCol = max(vec3(0.0), mix(vec3(luma), graded, 0.56));
          float apocShadow = smoothstep(0.44, 0.02, luma);
          apocCol = mix(
            apocCol * vec3(0.72, 0.74, 0.76),
            apocCol * vec3(0.42, 0.44, 0.50) + vec3(0.004, 0.005, 0.008),
            apocShadow * 0.70
          );
          apocCol += vec3(0.10, 0.13, 0.17) * fresnel * 0.20;

          gl_FragColor.rgb = mix(fairyCol, apocCol, apocMix);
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
 * Stylized low-poly character PBR extension:
 * - Preserves crisp flat-shaded triangle facets (via view-space flat normals).
 * - Keeps hero colors vibrant and readable even inside the dark apocalypse combat zone.
 * - Adds warm skin subsurface shadow bounce, anisotropic-like hair sheen band,
 *   vertical crease grounding, and an element-attuned Fresnel silhouette rim.
 */
export function applyCharacterShading<T extends THREE.MeshStandardMaterial>(
  mat: T,
  uniforms: CharacterShaderUniforms,
  opts: CharacterShadingOptions
): T {
  const sub = (opts.subsurface ?? 0).toFixed(3);
  const sheen = (opts.hairSheen ?? 0).toFixed(3);
  const rimW = (opts.rimWeight ?? 0.55).toFixed(3);
  const satB = (opts.saturationBoost ?? 1.12).toFixed(3);
  const isUndead = opts.isUndead ? '1.0' : '0.0';

  mat.customProgramCacheKey = () => `kidapawan-char-pbr-${opts.keyId}-v1`;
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

          // Preserve vivid hero readability across both twilight plaza and dark streets
          float satMult = mix(${satB}, ${satB} * 0.94, uBattleMix * (0.35 + 0.45 * ${isUndead}));
          col = max(vec3(0.0), mix(vec3(luma), col, satMult));

          // Warm/Cool stylized shadow tint + subtle skin subsurface wrap
          float shadowMask = smoothstep(0.45, 0.02, luma);
          vec3 coolShadowTint = mix(vec3(0.018, 0.014, 0.044), vec3(0.004, 0.008, 0.012), ${isUndead});
          vec3 warmSssTint = vec3(0.068, 0.024, 0.016) * ${sub};
          col += (coolShadowTint * (1.0 - ${sub} * 0.72) + warmSssTint) * shadowMask;

          // Hero-exclusive studio upper-front bounce lift vs gritty undead shadow crush
          vec3 viewN = normalize(normal);
          vec3 viewV = normalize(vViewPosition);
          if (${isUndead} < 0.5) {
            float heroStudioLift = 0.5 + 0.5 * clamp(dot(viewN, normalize(vec3(0.24, 0.72, 0.65))), -1.0, 1.0);
            col += col * heroStudioLift * 0.14 + vec3(0.018, 0.016, 0.022) * heroStudioLift;
          } else {
            // Raw weathered undead shadow depth so enemies feel rougher and less polished
            col *= mix(0.82, 0.98, smoothstep(0.04, 0.55, luma));
          }

          // Hair/crown directional sheen band across upper-facing hair facets
          if (${sheen} > 0.001) {
            float halfBand = pow(clamp(dot(viewN, normalize(vec3(0.18, 0.84, 0.51))), 0.0, 1.0), 9.0);
            float microBand = pow(clamp(dot(viewN, normalize(vec3(-0.22, 0.78, 0.58))), 0.0, 1.0), 18.0);
            col += col * halfBand * ${sheen} * 1.65 + vec3(0.16, 0.14, 0.19) * (halfBand + microBand * 0.65) * ${sheen};
          }

          // Vertical crease & boot grounding gradient (subtle AO from soles up to head)
          float groundAO = mix(${isUndead} > 0.5 ? 0.78 : 0.86, ${isUndead} > 0.5 ? 1.0 : 1.06, smoothstep(-0.05, 1.55, vCharHeight));
          col *= groundAO;

          // Element-attuned hero silhouette rim light (crisp hero separation vs muted cold undead edge)
          float fresnel = pow(1.0 - clamp(abs(dot(viewN, viewV)), 0.0, 1.0), ${isUndead} > 0.5 ? 2.9 : 2.35);
          float topBias = 0.42 + 0.58 * smoothstep(-0.35, 0.75, viewN.y);
          vec3 rimHue = mix(uRimColor, vec3(0.55, 0.68, 0.82), ${isUndead} * 0.9);
          float rimIntensity = ${isUndead} > 0.5 ? 0.16 : uRimStrength;
          col += rimHue * fresnel * topBias * ${rimW} * rimIntensity;

          // Smooth shader hit-flash feedback without stripping PBR material identity
          if (${isUndead} < 0.5 && uHitFlash > 0.001) {
            col = mix(col, vec3(1.0, 0.36, 0.32), clamp(uHitFlash, 0.0, 1.0) * 0.78);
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
  atmosphereUniforms: AtmosphereShaderUniforms;
  characterUniforms: CharacterShaderUniforms;
  matte: THREE.MeshStandardMaterial;
  cloth: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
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
  const atmosphereUniforms: AtmosphereShaderUniforms = {
    uBattleMix: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const characterUniforms: CharacterShaderUniforms = {
    uBattleMix: atmosphereUniforms.uBattleMix,
    uTime: atmosphereUniforms.uTime,
    uRimColor: { value: new THREE.Color(0x38bdf8) },
    uRimStrength: { value: 0.62 },
    uHitFlash: { value: 0.0 },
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

  // Matte fabric for props & awnings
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

  // Earth, sandstone, concrete & rock strata with dusk/nocturnal tinting
  const stone = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.90,
        metalness: 0.03,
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
        roughness: 0.70,
        metalness: 0.02,
      })
    ),
    atmosphereUniforms
  );

  // Metallic trims, lampposts & vehicle details
  const metal = applyAtmosphereGrading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.34,
        metalness: 0.45,
      })
    ),
    atmosphereUniforms
  );

  // Dedicated Hero Character Physical PBR Materials (smooth skin/cloth + lacquered armor/hair contrast)
  const charSkin = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.54,
        metalness: 0.0,
        clearcoat: 0.08,
        clearcoatRoughness: 0.65,
        sheen: 0.28,
        sheenRoughness: 0.72,
        sheenColor: new THREE.Color(0xffe4d6),
        envMapIntensity: 0.95,
      })
    ),
    characterUniforms,
    { keyId: 'skin', subsurface: 1.0, rimWeight: 0.45, saturationBoost: 1.08 }
  );

  const charHair = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.36,
        metalness: 0.14,
        clearcoat: 0.46,
        clearcoatRoughness: 0.28,
        envMapIntensity: 1.25,
      })
    ),
    characterUniforms,
    { keyId: 'hair', hairSheen: 0.42, rimWeight: 0.68, saturationBoost: 1.16 }
  );

  const charCloth = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        flatShading: false,
        roughness: 0.84,
        metalness: 0.0,
        sheen: 0.68,
        sheenRoughness: 0.56,
        sheenColor: new THREE.Color(0xe2e8f0),
        envMapIntensity: 0.85,
      })
    ),
    characterUniforms,
    { keyId: 'cloth', rimWeight: 0.60, saturationBoost: 1.17 }
  );

  const charLeather = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.44,
        metalness: 0.14,
        clearcoat: 0.34,
        clearcoatRoughness: 0.36,
        envMapIntensity: 1.20,
      })
    ),
    characterUniforms,
    { keyId: 'leather', rimWeight: 0.55, saturationBoost: 1.12 }
  );

  const charArmor = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.18,
        metalness: 0.86,
        clearcoat: 0.68,
        clearcoatRoughness: 0.14,
        envMapIntensity: 1.75,
      })
    ),
    characterUniforms,
    { keyId: 'armor', rimWeight: 0.90, saturationBoost: 1.10 }
  );

  // Dedicated Undead Character Materials (intentionally raw, matte, and flat-faceted vs hero polish)
  const zombieFlesh = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.80,
        metalness: 0.02,
        envMapIntensity: 0.48,
      })
    ),
    characterUniforms,
    { keyId: 'zflesh', subsurface: 0.12, rimWeight: 0.40, saturationBoost: 0.96, isUndead: true }
  );

  const zombieCloth = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.96,
        metalness: 0.0,
        envMapIntensity: 0.35,
      })
    ),
    characterUniforms,
    { keyId: 'zcloth', rimWeight: 0.35, saturationBoost: 0.94, isUndead: true }
  );

  const zombieBone = applyCharacterShading(
    registry.trackMat(
      new THREE.MeshStandardMaterial({
        vertexColors: true,
        flatShading: true,
        roughness: 0.62,
        metalness: 0.16,
        envMapIntensity: 0.55,
      })
    ),
    characterUniforms,
    { keyId: 'zbone', rimWeight: 0.52, saturationBoost: 0.98, isUndead: true }
  );

  // Bioluminescent deep sapphire-aqua fountain water
  const water = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.08,
      metalness: 0.38,
      emissive: new THREE.Color(0x0ea5e9),
      emissiveIntensity: 0.42,
    })
  );

  // Warm golden lantern light glass (fairy lamps inside plaza, stark survival lamps outside)
  const lanternGlow = registry.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.22,
      metalness: 0.04,
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 1.75,
    })
  );

  // Warm amber lit windows (dimmed in outbreak zone)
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
      opacity: 0.78,
    })
  );

  const heroShadowCanvas = document.createElement('canvas');
  heroShadowCanvas.width = 64;
  heroShadowCanvas.height = 64;
  const hCtx = heroShadowCanvas.getContext('2d');
  if (hCtx) {
    const grad = hCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, 'rgba(8, 10, 24, 0.76)');
    grad.addColorStop(0.45, 'rgba(14, 18, 40, 0.42)');
    grad.addColorStop(0.8, 'rgba(18, 22, 48, 0.12)');
    grad.addColorStop(1, 'rgba(18, 22, 48, 0)');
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
      opacity: 0.92,
    })
  );

  const shadowGeo = registry.trackGeo(new THREE.PlaneGeometry(2.2, 2.2));
  shadowGeo.rotateX(-Math.PI / 2);

  return {
    atmosphereUniforms,
    characterUniforms,
    matte,
    cloth,
    stone,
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
