import * as THREE from 'three';

/**
 * Serene sunlit painterly pond/fountain water shader:
 * Translucent jade-turquoise & cerulean water, soft creamy caustic ripples,
 * gentle floating lily-light sparkles, and subtle warm sunlit rim foam.
 */
export function createWaterShaderMaterial(
  baseHex = 0x3f9da0,
  foamHex = 0xe8faf7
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
        pos.z += (sin(r * 13.0 - uTime * 2.2) * 0.018 + cos(pos.x * 1.9 + uTime * 1.6) * 0.012) * (1.0 - r * 0.35);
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

        // Soft painterly concentric ripples
        float wave1 = 0.5 + 0.5 * sin(dist * 20.0 - uTime * 2.6);
        float wave2 = 0.5 + 0.5 * sin(dist * 12.0 + uTime * 1.5 + sin(angle * 5.0) * 0.45);

        // Gentle watercolor cellular sunlight caustics
        float caustA = sin(c.x * 11.0 + uTime * 1.15 + cos(c.y * 10.0 - uTime * 0.95));
        float caustB = cos(c.y * 12.0 - uTime * 1.05 + sin(c.x * 9.0 + uTime * 0.9));
        float caustics = pow(clamp(0.5 + 0.25 * (caustA + caustB), 0.0, 1.0), 2.4);

        // Subtle sunlit water glints
        float glintWave = sin(c.x * 24.0 - uTime * 2.1) * cos(c.y * 26.0 + uTime * 1.9);
        float sparkle = pow(clamp(glintWave, 0.0, 1.0), 7.5);

        float edgeMask = smoothstep(1.0, 0.86, dist);
        float innerFoamRing = smoothstep(0.45, 0.22, dist) * (0.55 + 0.45 * wave1);
        float outerEdgeFoam = smoothstep(0.84, 0.95, dist) * edgeMask * (0.65 + 0.35 * wave2);

        float foam = clamp(caustics * 0.52 + smoothstep(0.76, 0.96, wave1 * wave2) * 0.40 + innerFoamRing * 0.48 + outerEdgeFoam * 0.62, 0.0, 1.0);
        vec3 shallowJade = mix(uColor * 0.88, vec3(0.36, 0.72, 0.68), smoothstep(0.25, 0.95, dist) * 0.55);
        vec3 col = mix(shallowJade * (0.94 + 0.16 * wave2), uFoamColor, foam * 0.72) + vec3(1.0, 0.99, 0.92) * sparkle * 0.65;

        float alpha = edgeMask * (0.62 + foam * 0.26 + sparkle * 0.12);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
      }
    `,
  });
}

export function createPlazaAuraShaderMaterial(colorHex = 0x52c4a8): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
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

        float outerBand = smoothstep(0.98, 0.93, dist) * smoothstep(0.86, 0.91, dist);
        float petalRing = smoothstep(0.91, 0.85, dist) * smoothstep(0.75, 0.82, dist) * pow(0.5 + 0.5 * cos(angle * 8.0 + uTime * 0.42), 2.5);
        float wave = 0.65 + 0.35 * sin(dist * 14.0 - uTime * 1.9);

        float glow = outerBand * 0.55 + petalRing * 0.52 * wave;
        vec3 warmGold = vec3(0.98, 0.88, 0.58);
        vec3 col = mix(uColor, warmGold, 0.45 + 0.25 * sin(angle * 4.0 - uTime * 0.6));
        float alpha = clamp(glow * 0.42, 0.0, 0.52);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export function createPortalFieldShaderMaterial(
  primaryHex = 0xf59e0b,
  secondaryHex = 0xfef3c7,
  opacity = 0.72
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

        float swirl = sin(r * 10.0 - uTime * 3.0 + ang * 3.0);
        float curtain = 0.5 + 0.5 * sin(vUv.y * 14.0 - uTime * 3.5 + sin(vUv.x * 10.0 + uTime * 1.8) * 0.8);
        float energy = smoothstep(-0.25, 0.88, swirl * 0.5 + curtain * 0.5);

        float edgeFade = smoothstep(1.04, 0.48, r);
        float rimGlow = smoothstep(0.45, 0.85, r) * smoothstep(1.02, 0.80, r);
        float coreBright = exp(-r * r * 2.2) * (0.4 + 0.5 * uActive);

        vec3 col = mix(uColor, uSecondaryColor, clamp(energy * 0.65 + coreBright * 0.55 + rimGlow * 0.35, 0.0, 1.0));
        float alpha = (edgeFade * (0.28 + 0.52 * energy) + rimGlow * 0.42 + coreBright * 0.30) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.90));
      }
    `,
  });
}

/**
 * Sunlit floating meadow pollen, dandelion wisps & blossom petals for the Plaza.
 */
export function createFireflyShaderMaterial(pixelRatio = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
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

      void main() {
        vColor = aColor;

        float t = uTime;
        vec3 pos = position;
        pos.x += sin(t * aDrift.x * 0.72 + aPhase) * aDrift.z + cos(t * 0.35 + aPhase * 1.7) * 0.55;
        pos.y += sin(t * (aDrift.y * 0.82) + aPhase * 1.53) * (aDrift.z * 0.45) + cos(t * 0.42 + aPhase) * 0.25;
        pos.z += cos(t * (aDrift.x * 0.68) + aPhase * 1.21) * aDrift.z + sin(t * 0.31 + aPhase * 1.6) * 0.55;

        float wave = 0.5 + 0.5 * sin(t * (0.9 + aDrift.y * 0.7) + aPhase * 3.1);
        vGlow = 0.38 + 0.62 * wave;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(aSize * uPixelRatio * (0.65 + 0.35 * vGlow), 3.0, 14.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vGlow;

      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float dist = length(d) * 2.0;
        if (dist > 1.0) discard;

        // Soft sunlit dandelion/petal bokeh dot
        float soft = exp(-dist * dist * 3.2) * (1.0 - smoothstep(0.55, 1.0, dist));
        vec3 col = mix(vColor, vec3(1.0, 0.99, 0.94), smoothstep(0.45, 0.0, dist) * 0.55);
        gl_FragColor = vec4(col, clamp(soft * vGlow * 0.78, 0.0, 0.88));
      }
    `,
  });
}

/**
 * Subtle warm sunlit morning breeze shimmer over the plaza garden.
 */
export function createFairyMistShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0xfff6d8) },
      uColorB: { value: new THREE.Color(0xcff3e8) },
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

        float w1 = sin(p.x * 4.5 + uTime * 0.25 + cos(p.y * 4.2 - uTime * 0.2));
        float w2 = cos(p.y * 5.0 - uTime * 0.22 + sin(p.x * 4.6 + uTime * 0.18));
        float mist = smoothstep(-0.1, 0.85, 0.5 + 0.25 * (w1 + w2));

        float ringMask = smoothstep(0.22, 0.48, r) * smoothstep(1.0, 0.65, r);
        vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * sin(r * 3.5 - uTime * 0.3 + p.x * 1.5));
        float alpha = mist * ringMask * 0.08;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.12));
      }
    `,
  });
}

/**
 * Sunlit drifting breeze leaves & warm golden dust motes in the outdoor town streets.
 */
export function createApocalypseAshShaderMaterial(pixelRatio = 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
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
        pos.x += sin(t * aDrift.x * 0.6 + aPhase) * aDrift.z * 1.5;
        pos.y += mod(t * (0.3 + aDrift.y * 0.22) + aPhase * 1.8, 7.2) - 2.0;
        pos.z += cos(t * aDrift.x * 0.5 + aPhase * 1.3) * aDrift.z * 1.5;

        float fadeBand = smoothstep(-1.8, 0.3, pos.y) * smoothstep(6.0, 3.0, pos.y);
        float shimmer = 0.6 + 0.4 * sin(t * (1.2 + aDrift.y) + aPhase * 3.5);
        vAlpha = fadeBand * shimmer;

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(aSize * uPixelRatio, 2.5, 11.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float dist = length(d) * 2.0;
        if (dist > 1.0) discard;
        float soft = exp(-dist * dist * 3.2) * (1.0 - smoothstep(0.55, 1.0, dist));
        gl_FragColor = vec4(vColor, clamp(soft * vAlpha * 0.65, 0.0, 0.80));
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
  accentHex = 0xf59e0b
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
        float fresnel = pow(1.0 - clamp(abs(n.z), 0.0, 1.0), 2.15);
        float waveA = 0.5 + 0.5 * sin(vLocalPos.y * 5.2 - uTime * 2.4 + vLocalPos.x * 2.2);
        float waveB = 0.5 + 0.5 * cos(vLocalPos.z * 4.4 + uTime * 1.9 - vLocalPos.y * 2.8);
        float plasma = smoothstep(0.45, 0.92, waveA * 0.6 + waveB * 0.4);
        float spec = smoothstep(0.54, 0.92, dot(n, normalize(vec3(-0.35, 0.65, 0.67))));

        vec3 rimColor = mix(uBaseColor, uAccentColor, 0.30 + 0.35 * waveA);
        vec3 col = mix(rimColor, vec3(1.0), spec * 0.65 + plasma * fresnel * 0.28);
        float baseAlpha = 0.04 + fresnel * 0.62 + spec * 0.24 + fresnel * plasma * 0.14;
        if (uBurstProgress > 0.001) {
          col = mix(col, mix(uAccentColor, vec3(1.0), 0.55), uBurstProgress);
          baseAlpha *= (1.0 - smoothstep(0.16, 1.0, uBurstProgress));
        }
        gl_FragColor = vec4(col, clamp(baseAlpha, 0.0, 0.92));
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
        vec2 p = vec2(vUv.x - 0.5, 0.5 - vUv.y) * 2.0;

        float centerAngle = 2.007;
        float halfSpan = 1.66;
        float rMid = 0.78;
        float halfW = 0.056;

        float a = atan(p.y, p.x);
        float rel = mod(a - centerAngle + 3.14159265, 6.2831853) - 3.14159265;
        float cRel = clamp(rel, -halfSpan, halfSpan);
        vec2 closest = rMid * vec2(cos(centerAngle + cRel), sin(centerAngle + cRel));
        float distToArc = length(p - closest);

        float band = 1.0 - smoothstep(halfW - 0.015, halfW + 0.015, distToArc);
        if (band <= 0.002) discard;

        float innerCore = 1.0 - smoothstep(0.008, halfW * 0.48, distToArc);
        float progress = clamp((halfSpan - rel) / (2.0 * halfSpan), 0.0, 1.0);
        float clampedFill = clamp(uFill, 0.0, 1.0);
        float fillMask = clampedFill > 0.004
          ? (1.0 - smoothstep(clampedFill - 0.018, clampedFill + 0.004, progress))
          : 0.0;

        float tipDist = abs(progress - clampedFill);
        float tipGlow = (clampedFill > 0.02 && clampedFill < 0.99)
          ? smoothstep(0.05, 0.0, tipDist)
          : 0.0;

        vec3 tealCol = vec3(0.24, 0.86, 0.68);
        vec3 lowCol = vec3(0.99, 0.66, 0.22);
        vec3 exhCol = vec3(0.95, 0.28, 0.28) * (0.80 + 0.20 * sin(uTime * 11.0));
        vec3 energyCol = uExhausted > 0.5
          ? exhCol
          : mix(lowCol, tealCol, smoothstep(0.22, 0.48, clampedFill));

        float shimmer = 0.94 + 0.06 * sin(progress * 16.0 - uTime * 4.5);
        vec3 activeCol = mix(energyCol * shimmer, vec3(1.0), clamp(innerCore * 0.26 + tipGlow * 0.72, 0.0, 0.88));
        vec3 trackCol = vec3(0.16, 0.22, 0.20);
        vec3 finalCol = mix(trackCol, activeCol, fillMask);

        float trackAlpha = 0.42;
        float fillAlpha = 0.95;
        float baseAlpha = mix(trackAlpha, fillAlpha, fillMask);
        float idleFade = (clampedFill >= 0.995 && uExhausted < 0.5) ? 0.54 : 1.0;

        gl_FragColor = vec4(finalCol, band * baseAlpha * idleFade);
      }
    `,
  });
}
