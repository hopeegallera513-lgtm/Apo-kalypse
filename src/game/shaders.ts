import * as THREE from 'three';

export function createWaterShaderMaterial(
  baseHex = 0x083b6e,
  foamHex = 0x67e8f9
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(baseHex) },
      uFoamColor: { value: new THREE.Color(foamHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float r = length(uv - 0.5) * 2.0;
        pos.z += (sin(r * 15.0 - uTime * 2.6) * 0.025 + cos(pos.x * 2.1 + uTime * 1.9) * 0.016) * (1.0 - r * 0.32);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uFoamColor;
      varying vec2 vUv;

      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float dist = length(c);
        if (dist > 1.0) discard;

        float angle = atan(c.y, c.x);

        // Multi-harmonic concentric sanctuary fountain ripples
        float wave1 = 0.5 + 0.5 * sin(dist * 24.0 - uTime * 3.4);
        float wave2 = 0.5 + 0.5 * sin(dist * 15.0 + uTime * 2.0 + sin(angle * 6.0) * 0.55);

        // Bioluminescent cellular fairy water caustics
        float caustA = sin(c.x * 14.0 + uTime * 1.45 + cos(c.y * 12.0 - uTime * 1.25));
        float caustB = cos(c.y * 15.0 - uTime * 1.35 + sin(c.x * 11.0 + uTime * 1.15));
        float caustics = pow(clamp(0.5 + 0.25 * (caustA + caustB), 0.0, 1.0), 2.75);

        // Specular moonlit fairy sparkles across ripples
        float glintWave = sin(c.x * 29.0 - uTime * 2.7) * cos(c.y * 31.0 + uTime * 2.3);
        float sparkle = pow(clamp(glintWave, 0.0, 1.0), 6.0);

        float edgeMask = smoothstep(1.0, 0.85, dist);
        float innerFoamRing = smoothstep(0.46, 0.20, dist) * (0.62 + 0.38 * wave1);
        float outerRimSparkle = smoothstep(0.74, 0.94, dist) * edgeMask * (0.5 + 0.5 * wave2);

        float foam = clamp(caustics * 0.72 + smoothstep(0.76, 0.98, wave1 * wave2) * 0.52 + innerFoamRing * 0.55 + outerRimSparkle * 0.5, 0.0, 1.0);
        vec3 deepSapphire = mix(uColor * 0.62, vec3(0.14, 0.11, 0.36), smoothstep(0.3, 0.95, dist) * 0.45);
        vec3 fairyGlow = mix(uFoamColor, vec3(0.76, 0.64, 1.0), 0.22 + 0.18 * sin(angle * 3.0 + uTime));
        vec3 col = mix(deepSapphire * (0.85 + 0.35 * wave2), fairyGlow * 1.25, foam * 0.84) + vec3(0.85, 0.98, 1.0) * sparkle * 0.9;

        float alpha = edgeMask * (0.52 + foam * 0.38 + sparkle * 0.1);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

export function createPlazaAuraShaderMaterial(colorHex = 0x38bdf8): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        vec2 centered = vUv - 0.5;
        float dist = length(centered) * 2.0;
        if (dist > 1.0) discard;
        float angle = atan(centered.y, centered.x);

        float outerBand = smoothstep(0.98, 0.92, dist) * smoothstep(0.83, 0.89, dist);
        float innerBand = smoothstep(0.77, 0.72, dist) * smoothstep(0.63, 0.68, dist);
        float petalRing = smoothstep(0.92, 0.86, dist) * smoothstep(0.74, 0.82, dist) * pow(0.5 + 0.5 * cos(angle * 8.0 + uTime * 0.55), 3.0);
        float runeSegments = smoothstep(0.12, 0.58, sin(angle * 8.0 + uTime * 1.05));
        float counterRunes = smoothstep(0.22, 0.65, cos(angle * 12.0 - uTime * 1.45));

        float wave = 0.58 + 0.42 * sin(dist * 18.0 - uTime * 2.7);
        float glow = outerBand * (0.55 + 0.45 * runeSegments) + innerBand * (0.45 + 0.55 * counterRunes) * wave + petalRing * 0.65;
        float halo = smoothstep(0.99, 0.56, dist) * smoothstep(0.40, 0.72, dist) * 0.28 * wave;

        vec3 fairyLavender = vec3(0.68, 0.52, 1.0);
        vec3 baseGlow = mix(uColor, fairyLavender, 0.28 + 0.22 * sin(angle * 4.0 - uTime * 0.8));
        vec3 col = mix(baseGlow, vec3(0.94, 0.99, 1.0), clamp(glow * 0.48, 0.0, 0.68));
        float alpha = clamp((glow * 0.62 + halo) * (0.86 + 0.14 * sin(uTime * 2.0)), 0.0, 0.88);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createPortalFieldShaderMaterial(
  primaryHex = 0xf59e0b,
  secondaryHex = 0xfef08a,
  opacity = 0.75
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(primaryHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: opacity },
      uActive: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uSecondaryColor;
      uniform float uOpacity;
      uniform float uActive;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        float ang = atan(p.y, p.x);

        // Swirling dimensional veil + rising energy ribbons
        float swirl = sin(r * 12.0 - uTime * 3.8 + ang * 3.0);
        float curtain = 0.5 + 0.5 * sin(vUv.y * 16.0 - uTime * 4.5 + sin(vUv.x * 12.0 + uTime * 2.2) * 0.9);
        float energy = smoothstep(-0.28, 0.9, swirl * 0.55 + curtain * 0.55);

        float edgeFade = smoothstep(1.04, 0.48, r);
        float rimGlow = smoothstep(0.45, 0.85, r) * smoothstep(1.02, 0.80, r);
        float coreBright = exp(-r * r * 2.3) * (0.45 + 0.55 * uActive);

        vec3 col = mix(uColor, uSecondaryColor, clamp(energy * 0.65 + coreBright * 0.65 + rimGlow * 0.42, 0.0, 1.0));
        float alpha = (edgeFade * (0.30 + 0.58 * energy) + rimGlow * 0.48 + coreBright * 0.36) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

export function createFireflyShaderMaterial(pixelRatio = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(2, Math.max(1, pixelRatio)) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aPhase;
      attribute vec3 aDrift;
      attribute float aSize;

      uniform float uTime;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vGlow;
      varying float vTintShift;

      void main() {
        vColor = aColor;

        float t = uTime;
        vec3 pos = position;
        // Organic gentle 3D fairy spiral & figure-eight drift
        pos.x += sin(t * aDrift.x + aPhase) * aDrift.z + cos(t * 0.42 + aPhase * 2.1) * 0.45;
        pos.y += sin(t * (aDrift.y * 1.05) + aPhase * 1.73) * (aDrift.z * 0.55) + cos(t * 0.52 + aPhase) * 0.32;
        pos.z += cos(t * (aDrift.x * 0.87) + aPhase * 1.31) * aDrift.z + sin(t * 0.38 + aPhase * 1.9) * 0.45;

        // Smooth asynchronous bioluminescent fairy pulse
        float wave = 0.5 + 0.5 * sin(t * (1.05 + aDrift.y) + aPhase * 3.7);
        float glow = 0.14 + 0.86 * pow(wave, 2.2);
        vGlow = glow;
        vTintShift = 0.5 + 0.5 * sin(t * 0.9 + aPhase * 2.3);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(aSize * uPixelRatio * (0.72 + 0.54 * glow), 3.5, 26.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vGlow;
      varying float vTintShift;

      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float dist = length(d) * 2.0;
        if (dist > 1.0) discard;

        // Soft dreamy bokeh halo + star-like fairy core
        float halo = exp(-dist * dist * 3.6) * (1.0 - smoothstep(0.62, 1.0, dist));
        float crossGlint = exp(-abs(d.x) * 18.0) * exp(-abs(d.y) * 5.0) + exp(-abs(d.y) * 18.0) * exp(-abs(d.x) * 5.0);
        float core = smoothstep(0.40, 0.02, dist);
        vec3 dreamyShift = mix(vColor, vec3(0.75, 0.65, 1.0), vTintShift * 0.25);
        vec3 col = mix(dreamyShift, vec3(0.98, 1.0, 0.96), clamp(core * 0.72 + crossGlint * 0.25, 0.0, 0.9));
        float alpha = (halo * 0.85 + core * 0.62 + crossGlint * 0.16) * vGlow;
        gl_FragColor = vec4(col * (0.90 + 0.70 * vGlow), clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

export function createFairyMistShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0x2dd4bf) },
      uColorB: { value: new THREE.Color(0x8b5cf6) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        // Soft drifting enchanted ground mist wisps around the plaza sanctuary
        float w1 = sin(p.x * 5.5 + uTime * 0.35 + cos(p.y * 4.8 - uTime * 0.28));
        float w2 = cos(p.y * 6.2 - uTime * 0.31 + sin(p.x * 5.1 + uTime * 0.22));
        float mist = smoothstep(-0.25, 0.85, 0.5 + 0.25 * (w1 + w2));

        // Stronger around lawns & terrace edge, fading smoothly at center pedestal and outer boundary
        float ringMask = smoothstep(0.16, 0.42, r) * smoothstep(1.0, 0.64, r);
        vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * sin(r * 4.0 - uTime * 0.4 + p.x * 2.0));
        float alpha = mist * ringMask * (0.14 + 0.04 * sin(uTime * 0.8 + r * 3.0));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.24));
      }
    `,
  });
}

export function createApocalypseAshShaderMaterial(pixelRatio = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(2, Math.max(1, pixelRatio)) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aColor;
      attribute float aPhase;
      attribute vec3 aDrift;
      attribute float aSize;

      uniform float uTime;
      uniform float uPixelRatio;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        float t = uTime;
        vec3 pos = position;
        // Slow windblown ash & smoldering spore drift across the dark streets
        pos.x += sin(t * aDrift.x * 0.65 + aPhase) * aDrift.z * 1.45;
        pos.y += mod(t * (0.35 + aDrift.y * 0.25) + aPhase * 1.9, 7.5) - 2.2;
        pos.z += cos(t * aDrift.x * 0.52 + aPhase * 1.4) * aDrift.z * 1.45;

        float fadeBand = smoothstep(-2.0, 0.2, pos.y) * smoothstep(6.2, 3.0, pos.y);
        float flicker = 0.55 + 0.45 * sin(t * (1.4 + aDrift.y) + aPhase * 4.1);
        vAlpha = fadeBand * flicker;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(aSize * uPixelRatio, 2.5, 13.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float dist = length(d) * 2.0;
        if (dist > 1.0) discard;
        float soft = exp(-dist * dist * 3.4) * (1.0 - smoothstep(0.6, 1.0, dist));
        gl_FragColor = vec4(vColor, clamp(soft * vAlpha * 0.68, 0.0, 0.85));
      }
    `,
  });
}

export function createSlashTrailShaderMaterial(colorHex = 0xfbbf24): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uProgress: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;
      void main() {
        float arcFade = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
        float bladeProfile = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        float leadingCore = smoothstep(0.55, 0.92, vUv.y) * arcFade;
        float streak = 0.74 + 0.26 * sin(vUv.y * 18.0 - uTime * 14.0 + vUv.x * 6.0);
        float fade = (1.0 - uProgress) * arcFade * bladeProfile;
        vec3 col = mix(uColor * streak * 1.45, vec3(1.0), leadingCore * 0.55);
        gl_FragColor = vec4(col, clamp(fade * 0.92, 0.0, 1.0));
      }
    `,
  });
}

export function createEnergySphereShaderMaterial(
  baseHex = 0x7dd3fc,
  accentHex = 0xef4444
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseHex) },
      uAccentColor: { value: new THREE.Color(accentHex) },
      uBurstProgress: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vViewNormal;
      varying vec3 vLocalPos;
      void main() {
        vViewNormal = normalize(normalMatrix * normal);
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uBaseColor;
      uniform vec3 uAccentColor;
      uniform float uBurstProgress;
      varying vec3 vViewNormal;
      varying vec3 vLocalPos;
      void main() {
        vec3 n = normalize(vViewNormal);
        float fresnel = pow(1.0 - clamp(abs(n.z), 0.0, 1.0), 2.05);
        float waveA = 0.5 + 0.5 * sin(vLocalPos.y * 5.6 - uTime * 2.8 + vLocalPos.x * 2.4);
        float waveB = 0.5 + 0.5 * cos(vLocalPos.z * 4.8 + uTime * 2.1 - vLocalPos.y * 3.1);
        float plasma = smoothstep(0.45, 0.92, waveA * 0.6 + waveB * 0.4);
        float spec = smoothstep(0.54, 0.92, dot(n, normalize(vec3(-0.35, 0.65, 0.67))));

        vec3 rimColor = mix(uBaseColor, uAccentColor, 0.32 + 0.38 * waveA);
        vec3 col = mix(rimColor, vec3(1.0), spec * 0.62 + plasma * fresnel * 0.32);
        float baseAlpha = 0.05 + fresnel * 0.72 + spec * 0.24 + fresnel * plasma * 0.18;
        if (uBurstProgress > 0.001) {
          col = mix(col, mix(uAccentColor, vec3(1.0), 0.55), uBurstProgress);
          baseAlpha *= (1.0 - smoothstep(0.16, 1.0, uBurstProgress));
        }
        gl_FragColor = vec4(col, clamp(baseAlpha, 0.0, 0.96));
      }
    `,
  });
}

export function createStaminaCurveShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uFill: { value: 1.0 },
      uExhausted: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uFill;
      uniform float uExhausted;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        // World XZ coordinates on rotated plane (-PI/2 around X)
        vec2 p = vec2(vUv.x - 0.5, 0.5 - vUv.y) * 2.0;

        float centerAngle = 2.007; // ~115 deg (front-right arc facing isometric camera)
        float halfSpan = 1.66;     // ~190 deg total sweep around character
        float rMid = 0.78;
        float halfW = 0.056;

        float a = atan(p.y, p.x);
        float rel = mod(a - centerAngle + 3.14159265, 6.2831853) - 3.14159265;
        float cRel = clamp(rel, -halfSpan, halfSpan);
        vec2 closest = rMid * vec2(cos(centerAngle + cRel), sin(centerAngle + cRel));
        float distToArc = length(p - closest);

        float band = 1.0 - smoothstep(halfW - 0.015, halfW + 0.015, distToArc);
        if (band <= 0.002) discard;

        // Luminous inner filament core along the arc centerline
        float innerCore = 1.0 - smoothstep(0.008, halfW * 0.48, distToArc);

        // Progress sweeps 0.0 -> 1.0 along the energy curve
        float progress = clamp((halfSpan - rel) / (2.0 * halfSpan), 0.0, 1.0);
        float clampedFill = clamp(uFill, 0.0, 1.0);
        float fillMask = clampedFill > 0.004
          ? (1.0 - smoothstep(clampedFill - 0.018, clampedFill + 0.004, progress))
          : 0.0;

        // Crisp glowing leading edge at stamina tip
        float tipDist = abs(progress - clampedFill);
        float tipGlow = (clampedFill > 0.02 && clampedFill < 0.99)
          ? smoothstep(0.05, 0.0, tipDist)
          : 0.0;

        vec3 tealCol = vec3(0.2, 0.92, 0.82);
        vec3 lowCol = vec3(0.99, 0.64, 0.16);
        vec3 exhCol = vec3(0.98, 0.25, 0.25) * (0.78 + 0.22 * sin(uTime * 11.0));
        vec3 energyCol = uExhausted > 0.5
          ? exhCol
          : mix(lowCol, tealCol, smoothstep(0.22, 0.48, clampedFill));

        // Subtle energy pulse shimmer along active arc + hot inner core filament
        float shimmer = 0.92 + 0.08 * sin(progress * 18.0 - uTime * 5.0);
        vec3 activeCol = mix(energyCol * shimmer, vec3(1.0), clamp(innerCore * 0.28 + tipGlow * 0.78, 0.0, 0.9));

        vec3 trackCol = vec3(0.06, 0.08, 0.12);
        vec3 finalCol = mix(trackCol, activeCol, fillMask);

        float trackAlpha = 0.48;
        float fillAlpha = 0.97;
        float baseAlpha = mix(trackAlpha, fillAlpha, fillMask);
        float idleFade = (clampedFill >= 0.995 && uExhausted < 0.5) ? 0.58 : 1.0;

        gl_FragColor = vec4(finalCol, band * baseAlpha * idleFade);
      }
    `,
  });
}
