import * as THREE from 'three';

/**
 * Serene sunlit painterly pond/fountain water shader:
 * Subdivided radial waves from waterfall cascade + 12 perimeter jet impact craters,
 * analytical wave-slope sunlit Fresnel & specular glints, cellular caustics,
 * and aerated white splash foam collars.
 */
export function createWaterShaderMaterial(
  baseHex = 0x3f9da0,
  foamHex = 0xe8faf7,
  cascadeNormR = 0.362,
  jetNormR = 0.445,
  jetCount = 12.0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(baseHex) },
      uFoamColor: { value: new THREE.Color(foamHex) },
      uCascadeR: { value: cascadeNormR },
      uJetR: { value: jetNormR },
      uJetCount: { value: jetCount },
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

      float computeWave(vec2 c) {
        float r = length(c);
        float ang = atan(c.y, c.x);

        // Outward-radiating wave train from central tier waterfall curtain
        float drCascade = r - uCascadeR;
        float cascadeWave = sin(drCascade * 26.0 - uTime * 4.4) * exp(-abs(drCascade) * 3.8) * 0.024;

        // 12-fold rhythmic jet impact ripples + radial interference
        float jetEnv = exp(-abs(r - uJetR) * 4.5);
        float jetAz = cos(ang * max(1.0, uJetCount));
        float jetWave = 0.0;
        if (uJetCount > 0.5) {
          jetWave = (sin((r - uJetR) * 30.0 - uTime * 5.2) * 0.6 + sin(uTime * 3.8 + jetAz * 2.2) * 0.4)
            * jetEnv * (0.62 + 0.38 * jetAz) * 0.022;
        }

        // Gentle organic cross-breeze basin swell (damped cleanly at stone coping rim)
        float swell = (sin(c.x * 5.2 + uTime * 1.6) * cos(c.y * 4.8 - uTime * 1.35)) * 0.012;
        float rimDamp = smoothstep(1.0, 0.82, r);
        return (cascadeWave + jetWave + swell) * rimDamp;
      }

      void main() {
        vUv = uv;
        vec2 c = (uv - 0.5) * 2.0;
        float h = computeWave(c);
        float eps = 0.025;
        float hx = computeWave(c + vec2(eps, 0.0));
        float hy = computeWave(c + vec2(0.0, eps));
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
      uniform vec3 uColor;
      uniform vec3 uFoamColor;
      uniform float uCascadeR;
      uniform float uJetR;
      uniform float uJetCount;
      varying vec2 vUv;
      varying float vWaveH;
      varying vec2 vSlope;
      varying vec3 vWorldPos;

      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float dist = length(c);
        if (dist > 1.0) discard;

        float angle = atan(c.y, c.x);

        // Micro-capillary surface normal perturbation for crisp sunlit liquid glints
        float capX = cos(c.x * 34.0 - uTime * 3.8 + sin(c.y * 20.0) * 0.6) * 0.085;
        float capY = sin(c.y * 32.0 + uTime * 3.4 + cos(c.x * 22.0) * 0.6) * 0.085;
        vec3 n = normalize(vec3(-(vSlope.x * 1.45 + capX), 1.0, -(vSlope.y * 1.45 + capY)));
        vec3 sunDir = normalize(vec3(-0.38, 0.69, -0.61));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(sunDir + viewDir);
        float sunSpec = pow(max(0.0, dot(n, halfVec)), 58.0);
        float fresnel = pow(1.0 - clamp(dot(n, viewDir), 0.0, 1.0), 3.0);

        // Outward concentric ripples from cascade & jet rings
        float wave1 = 0.5 + 0.5 * sin((dist - uCascadeR) * 26.0 - uTime * 4.4);
        float wave2 = 0.5 + 0.5 * sin(dist * 15.0 + uTime * 1.8 + sin(angle * 6.0) * 0.45);

        // Dual-layer scrolling cellular ridge caustics refracted on basin floor
        float cA1 = abs(sin(c.x * 13.0 + uTime * 1.45 + cos(c.y * 11.0 - uTime * 1.2)));
        float cA2 = abs(cos(c.y * 13.5 - uTime * 1.3 + sin(c.x * 10.5 + uTime * 1.1)));
        float ridgeA = pow(1.0 - clamp(abs(cA1 - cA2), 0.0, 1.0), 3.5);
        float cB1 = abs(sin(c.x * 21.0 - uTime * 1.9 - cos(c.y * 17.5 + uTime * 1.5)));
        float cB2 = abs(cos(c.y * 19.5 + uTime * 1.6 + sin(c.x * 16.0 - uTime * 1.4)));
        float ridgeB = pow(1.0 - clamp(abs(cB1 - cB2), 0.0, 1.0), 3.5);
        float caustics = clamp(ridgeA * 0.65 + ridgeB * 0.55, 0.0, 1.0);

        // Aerated splash foam collars around tier waterfall curtain & jet impact points
        float cascadeCollar = exp(-pow((dist - uCascadeR) / 0.055, 2.0))
          * (0.68 + 0.32 * sin(angle * 16.0 - uTime * 5.2));
        float jetCollar = 0.0;
        if (uJetCount > 0.5) {
          float petal = pow(0.5 + 0.5 * cos(angle * uJetCount), 3.0);
          float dJet = dist - uJetR;
          float crater = exp(-pow(dJet / 0.052, 2.0)) * (0.28 + 0.72 * petal);
          float pulse = 0.78 + 0.22 * sin(uTime * 6.4 + angle * uJetCount * 0.5);
          jetCollar = crater * pulse;
        }

        float edgeMask = smoothstep(1.0, 0.90, dist);
        float centerBoil = smoothstep(uCascadeR * 0.85, 0.05, dist) * (0.35 + 0.45 * wave1);
        float outerEdgeFoam = smoothstep(0.86, 0.97, dist) * edgeMask * (0.58 + 0.42 * wave2);

        float foam = clamp(
          caustics * 0.40 +
          cascadeCollar * 0.90 +
          jetCollar * 0.94 +
          centerBoil * 0.44 +
          smoothstep(0.76, 0.96, wave1 * wave2) * 0.34 +
          outerEdgeFoam * 0.62,
          0.0,
          1.0
        );

        vec3 deepTeal = mix(uColor * 0.78, vec3(0.14, 0.56, 0.64), 0.65);
        vec3 shallowAqua = vec3(0.42, 0.86, 0.88);
        vec3 skyReflect = vec3(0.84, 0.96, 1.0);
        vec3 waterBase = mix(deepTeal, shallowAqua, smoothstep(0.12, 0.92, dist) * 0.72 + clamp(vWaveH * 9.0, -0.15, 0.25));
        waterBase += vec3(0.28, 0.64, 0.66) * caustics * 0.46;
        waterBase = mix(waterBase, skyReflect, fresnel * 0.38);

        vec3 col = mix(waterBase, uFoamColor, foam * 0.82) + vec3(1.0, 0.97, 0.88) * sunSpec * 1.05;
        float alpha = edgeMask * (0.60 + foam * 0.30 + fresnel * 0.14 + sunSpec * 0.26);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  });
}

/**
 * Flowing aerated liquid shader for parabolic fountain arcs, central geyser plumes,
 * and tier waterfall curtains.
 * UV convention: vUv.y = 0 at nozzle/rim launch, vUv.y = 1 at water entry.
 */
export function createFountainStreamShaderMaterial(
  baseHex = 0x5ccfd6,
  foamHex = 0xf5ffff,
  flowSpeed = 2.6,
  swayAmp = 0.024
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uBaseColor: { value: new THREE.Color(baseHex) },
      uFoamColor: { value: new THREE.Color(foamHex) },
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

        // Lock launch base firmly at vUv.y == 0; allow gentle harmonic hydro-flutter down the stream
        float freeFactor = smoothstep(0.0, 0.22, uv.y);
        float beadPulse = sin(uv.y * 15.0 - uTime * uFlowSpeed * 2.25 + uv.x * 6.28318 + instPhase);

        pos += normal * (uSwayAmp * beadPulse * freeFactor);
        pos.x += sin(uTime * 2.8 + uv.y * 5.0 + instPhase) * (uSwayAmp * 0.55 * freeFactor);
        pos.z += cos(uTime * 2.4 + uv.y * 4.5 + instPhase) * (uSwayAmp * 0.55 * freeFactor);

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
      uniform vec3 uBaseColor;
      uniform vec3 uFoamColor;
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
        float sunGlint = pow(max(0.0, dot(n, sunDir)), 24.0);

        // Multi-strand flowing water ribbons scrolling down the trajectory
        float flow1 = 0.5 + 0.5 * sin(vUv.y * 19.0 - uTime * uFlowSpeed * 3.8 + sin(vUv.x * 12.566) * 0.9 + vInstPhase);
        float flow2 = 0.5 + 0.5 * sin(vUv.y * 32.0 - uTime * uFlowSpeed * 5.6 + cos(vUv.x * 25.132) * 0.7 - vInstPhase * 0.7);
        float strand = smoothstep(0.28, 0.90, flow1 * 0.62 + flow2 * 0.38);
        float droplets = pow(clamp(flow1 * 0.52 + flow2 * 0.48, 0.0, 1.0), 3.6);

        // Liquid gets more aerated & frothy near apex and splash entry
        float aeration = smoothstep(0.08, 0.82, vUv.y) * 0.55 + strand * 0.45;
        vec3 col = mix(uBaseColor, uFoamColor, clamp(aeration * 0.80 + fresnel * 0.38, 0.0, 1.0));
        col += vec3(1.0, 0.98, 0.92) * (droplets * 0.58 + sunGlint * 0.68);

        // Soft entry & nozzle taper so streams never show sharp polygon cuts
        float entryFade = smoothstep(1.0, 0.84, vUv.y);
        float launchLock = smoothstep(0.0, 0.08, vUv.y);
        float alpha = (0.48 + strand * 0.30 + droplets * 0.14 + fresnel * 0.24) * entryFade * (0.75 + 0.25 * launchLock);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.92));
      }
    `,
  });
}

/**
 * Smooth fading concentric impact ripple shader for expanding water rings (zero wrap pop).
 */
export function createFountainRippleShaderMaterial(foamHex = 0xf2fcfb): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(foamHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float life = clamp(uProgress, 0.0, 1.0);
        float fade = sin(life * 3.14159265) * (1.0 - life * 0.65);
        float ringProfile = sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265);
        float alpha = fade * ringProfile * 0.55;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/**
 * Soft sunlit splash-mist collar hovering lightly where falling water hits the basin.
 */
export function createFountainMistShaderMaterial(mistHex = 0xf4ffff): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(mistHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      uniform float uTime;
      void main() {
        vUv = uv;
        vec3 pos = position;
        pos.y += sin(uTime * 3.1 + uv.x * 18.8495) * 0.035;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float w1 = 0.5 + 0.5 * sin(vUv.x * 37.699 - uTime * 2.4 + sin(vUv.y * 8.0) * 0.8);
        float w2 = 0.5 + 0.5 * cos(vUv.x * 25.132 + uTime * 1.9 + vUv.y * 5.0);
        float radialMask = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float wisps = smoothstep(0.30, 0.90, w1 * 0.55 + w2 * 0.45);
        float alpha = radialMask * wisps * 0.34;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor, alpha);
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
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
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
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.02) discard;
        float ang = atan(p.y, p.x);

        // High-contrast counter-rotating 3-arm spiral vortex matching golden-amber plaza portal
        float arm1 = sin(ang * 3.0 + r * 11.0 - uTime * 3.6);
        float arm2 = sin(ang * 3.0 - r * 8.5 + uTime * 2.4);
        float vortex = smoothstep(-0.15, 0.85, arm1 * 0.65 + arm2 * 0.35);
        float ribbons = smoothstep(0.25, 0.92, sin(ang * 3.0 + r * 15.0 - uTime * 4.4) * 0.5 + 0.5);

        vec3 nW = normalize(vWorldNormal);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - clamp(abs(dot(nW, viewDir)), 0.0, 1.0), 2.4);

        float edgeFade = smoothstep(1.02, 0.52, r);
        float rimPulse = smoothstep(0.68, 0.90, r) * smoothstep(1.01, 0.86, r) * (0.75 + 0.25 * sin(uTime * 4.2 + ang * 6.0));
        float coreBright = exp(-r * r * 3.2) * (0.55 + 0.45 * uActive);

        vec3 darkLane = uColor * 0.28;
        vec3 midGlow = mix(darkLane, uColor * 1.15, vortex);
        vec3 col = mix(midGlow, uSecondaryColor, clamp(ribbons * 0.55 + coreBright * 0.85 + rimPulse * 0.65 + fresnel * 0.45, 0.0, 1.0));
        float alpha = (edgeFade * (0.22 + 0.62 * vortex) + rimPulse * 0.48 + coreBright * 0.40 + fresnel * 0.25) * uOpacity;
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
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
 * Apocalyptic rising glowing fire embers & drifting dark soot ash across the overrun combat zone.
 */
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
      varying float vEmber;

      void main() {
        vColor = aColor;
        float t = uTime;
        vec3 pos = position;
        // Swirling thermal updraft drift
        pos.x += sin(t * aDrift.x * 0.95 + aPhase) * aDrift.z * 2.1 + cos(t * 0.45 + aPhase * 2.3) * 0.8;
        pos.y += mod(t * (0.65 + aDrift.y * 0.55) + aPhase * 2.4, 11.5) - 1.5;
        pos.z += cos(t * aDrift.x * 0.82 + aPhase * 1.3) * aDrift.z * 2.1;

        float fadeBand = smoothstep(-1.2, 0.8, pos.y) * smoothstep(10.0, 5.5, pos.y);
        float flicker = 0.55 + 0.45 * sin(t * (3.2 + aDrift.y * 2.4) + aPhase * 4.1);
        vEmber = smoothstep(0.35, 0.85, aColor.r - aColor.b * 0.5);
        vAlpha = fadeBand * mix(0.65, flicker, vEmber);

        vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(aSize * uPixelRatio * (0.85 + 0.35 * vEmber * flicker), 2.5, 13.5);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      varying float vEmber;

      void main() {
        vec2 d = gl_PointCoord - 0.5;
        float dist = length(d) * 2.0;
        if (dist > 1.0) discard;
        float core = exp(-dist * dist * 4.2);
        float halo = (1.0 - smoothstep(0.35, 1.0, dist));
        vec3 col = mix(vColor, mix(vColor * 1.45, vec3(1.0, 0.95, 0.72), core * 0.65), vEmber);
        float alpha = (core * 0.72 + halo * 0.38) * vAlpha * mix(0.62, 0.94, vEmber);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.96));
      }
    `,
  });
}

/**
 * Instanced GPU-animated volumetric-style apocalyptic flame shader (crossed vertical flame cards).
 * Supports USE_INSTANCING with automatic per-instance flicker phase derived from world translation.
 */
export function createApocalypticFireShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vPhase;
      uniform float uTime;

      void main() {
        vUv = uv;
        float phase = 0.0;
        #ifdef USE_INSTANCING
          phase = instanceMatrix[3][0] * 0.73 + instanceMatrix[3][2] * 1.19;
        #endif
        vPhase = phase;

        vec3 pos = position;
        // Billowing flame-tip sway anchored firmly at base (uv.y == 0)
        float tip = pow(clamp(uv.y, 0.0, 1.0), 1.35);
        pos.x += sin(uTime * 5.8 + uv.y * 5.2 + phase) * 0.14 * tip;
        pos.z += cos(uTime * 4.9 + uv.y * 4.6 + phase * 1.3) * 0.14 * tip;

        vec4 localPos = vec4(pos, 1.0);
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * localPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime * 2.9 + vPhase;
        float xDist = abs(uv.x - 0.5) * 2.0;

        // Multi-octave upward-scrolling flame turbulence
        float n1 = vnoise(vec2(uv.x * 4.2 + sin(t * 0.7) * 0.25, uv.y * 3.6 - t * 1.55));
        float n2 = vnoise(vec2(uv.x * 8.5 - cos(t * 0.9) * 0.2, uv.y * 7.2 - t * 2.65));
        float turb = n1 * 0.65 + n2 * 0.35;

        // Teardrop silhouette tapering sharply toward licking tongues at top
        float widthAtY = mix(0.92, 0.12, pow(uv.y, 0.85));
        float flameEdge = widthAtY - (1.0 - turb) * (0.28 + 0.58 * uv.y);
        float mask = smoothstep(flameEdge + 0.14, flameEdge - 0.22, xDist);
        mask *= smoothstep(0.0, 0.14, uv.y) * smoothstep(1.0, 0.62, uv.y + (0.45 - turb) * 0.32);

        if (mask < 0.02) discard;

        // White-yellow hot core -> rich fiery orange -> deep crimson outer licks
        float heat = clamp(mask * (1.18 - uv.y * 0.72) + turb * 0.28, 0.0, 1.0);
        vec3 deepRed = vec3(0.88, 0.14, 0.03);
        vec3 hotOrange = vec3(1.0, 0.48, 0.06);
        vec3 whiteGold = vec3(1.0, 0.94, 0.68);
        vec3 col = mix(deepRed, hotOrange, smoothstep(0.18, 0.58, heat));
        col = mix(col, whiteGold, smoothstep(0.62, 0.96, heat));

        float flicker = 0.88 + 0.12 * sin(uTime * 11.5 + vPhase * 3.1);
        gl_FragColor = vec4(col * 1.35 * flicker, clamp(mask * 0.92, 0.0, 0.95));
      }
    `,
  });
}

/**
 * Instanced rising dark soot & ember-underlit billowing smoke plume shader.
 */
export function createApocalypticSmokeShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vPhase;
      uniform float uTime;

      void main() {
        vUv = uv;
        float phase = 0.0;
        #ifdef USE_INSTANCING
          phase = instanceMatrix[3][0] * 0.41 + instanceMatrix[3][2] * 0.83;
        #endif
        vPhase = phase;

        vec3 pos = position;
        float h = clamp(uv.y, 0.0, 1.0);
        // Gentle wind shear drifting smoke plume across the ruined skyline
        pos.x += h * 0.55 + sin(uTime * 1.15 + h * 3.4 + phase) * 0.26 * h;
        pos.z += h * 0.35 + cos(uTime * 0.95 + h * 2.9 + phase) * 0.22 * h;

        vec4 localPos = vec4(pos, 1.0);
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * localPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase;

      float hash2(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash2(i), hash2(i + vec2(1.0, 0.0)), u.x),
          mix(hash2(i + vec2(0.0, 1.0)), hash2(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec2 uv = vUv;
        float t = uTime * 0.58 + vPhase;
        float xDist = abs(uv.x - 0.5) * 2.0;

        float n1 = vnoise(vec2(uv.x * 3.2, uv.y * 3.0 - t));
        float n2 = vnoise(vec2(uv.x * 6.4 + 1.3, uv.y * 5.5 - t * 1.45));
        float puffs = n1 * 0.62 + n2 * 0.38;

        // Narrow near fire base, billowing wider as it rises
        float colWidth = mix(0.42, 0.96, pow(uv.y, 0.65));
        float radial = smoothstep(colWidth, colWidth * 0.18, xDist + (0.48 - puffs) * 0.36);
        float vertical = smoothstep(0.0, 0.18, uv.y) * smoothstep(1.0, 0.42, uv.y);
        float alpha = radial * vertical * smoothstep(0.24, 0.82, puffs) * 0.56;
        if (alpha < 0.012) discard;

        // Charcoal soot illuminated warmly from below by firelight
        vec3 darkSoot = vec3(0.09, 0.08, 0.09);
        vec3 ashGrey = vec3(0.22, 0.19, 0.20);
        vec3 underGlow = vec3(0.88, 0.32, 0.08);
        vec3 col = mix(darkSoot, ashGrey, puffs * 0.72);
        float baseLight = smoothstep(0.45, 0.02, uv.y) * (0.45 + 0.55 * puffs);
        col = mix(col, underGlow, baseLight * 0.48);

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.62));
      }
    `,
  });
}

/**
 * Instanced pulsing monster corruption / bio-ichor ground fissures beneath overrun hives & craters.
 */
export function createCorruptionPoolShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        float phase = 0.0;
        #ifdef USE_INSTANCING
          phase = instanceMatrix[3][0] * 0.31 + instanceMatrix[3][2] * 0.53;
        #endif
        vPhase = phase;
        vec4 localPos = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * localPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      varying float vPhase;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        float ang = atan(p.y, p.x);

        // Organic irregular creeping bio-tendril perimeter
        float warp = 0.18 * sin(ang * 5.0 + vPhase) + 0.11 * cos(ang * 9.0 - vPhase * 1.7);
        float rad = r + warp * smoothstep(0.15, 0.9, r);
        if (rad > 1.0) discard;

        // Pulsing necrotic veins radiating from center
        float veinA = 0.5 + 0.5 * sin(ang * 7.0 + sin(r * 9.0 - uTime * 1.4 + vPhase) * 1.6);
        float veinB = 0.5 + 0.5 * cos(r * 13.0 - uTime * 2.1 + cos(ang * 4.0) * 1.2 + vPhase);
        float veins = pow(clamp(veinA * veinB, 0.0, 1.0), 2.4);
        float pulse = 0.72 + 0.28 * sin(uTime * 2.4 + vPhase * 2.0 - r * 3.5);

        vec3 tarDark = vec3(0.08, 0.03, 0.07);
        vec3 necroticCrimson = vec3(0.68, 0.10, 0.24);
        vec3 bioViolet = vec3(0.55, 0.14, 0.62);
        vec3 glowCol = mix(necroticCrimson, bioViolet, 0.45 + 0.35 * sin(ang * 3.0 + vPhase));

        vec3 col = mix(tarDark, glowCol * (1.25 * pulse), clamp(veins * 0.95 + exp(-r * r * 4.5) * 0.45, 0.0, 1.0));
        float edgeAlpha = smoothstep(1.0, 0.58, rad);
        gl_FragColor = vec4(col, clamp(edgeAlpha * 0.86, 0.0, 0.90));
      }
    `,
  });
}

export function applyPolarArcUVs(
  geo: THREE.BufferGeometry,
  innerRadius: number,
  outerRadius: number,
  thetaStart: number,
  thetaLength: number
): THREE.BufferGeometry {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  if (!pos || !uv) return geo;
  const rSpan = Math.max(0.0001, outerRadius - innerRadius);
  const tSpan = Math.max(0.0001, thetaLength);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const r = Math.hypot(x, y);
    let ang = Math.atan2(y, x);
    while (ang < thetaStart - 0.001) ang += Math.PI * 2;
    while (ang > thetaStart + tSpan + 0.001) ang -= Math.PI * 2;
    const u = Math.min(1, Math.max(0, (ang - thetaStart) / tSpan));
    const v = Math.min(1, Math.max(0, (r - innerRadius) / rSpan));
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
  return geo;
}

export function createSlashTrailShaderMaterial(
  colorHex = 0xfbbf24,
  secondaryHex = 0xffffff
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
      uProgress: { value: 0 },
      uOpacity: { value: 1.0 },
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
      uniform float uOpacity;
      uniform vec3 uColor;
      uniform vec3 uSecondaryColor;
      varying vec2 vUv;
      void main() {
        float arcFade = smoothstep(0.0, 0.20, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
        float bladeProfile = smoothstep(0.0, 0.56, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
        float leadingCore = smoothstep(0.56, 0.92, vUv.y) * arcFade;
        float streak = 0.74 + 0.26 * sin(vUv.y * 22.0 - uTime * 16.0 + vUv.x * 7.5);
        float fade = (1.0 - uProgress * 0.85) * arcFade * bladeProfile * uOpacity;
        if (fade <= 0.004) discard;
        vec3 col = mix(uColor * streak * 1.48, uSecondaryColor * 1.25, clamp(leadingCore * 0.74, 0.0, 0.95));
        gl_FragColor = vec4(col, clamp(fade * 0.95, 0.0, 1.0));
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

/**
 * Rotating arcane magic circle with concentric rune rings, geometric star filigree, and radial ticks.
 */
export function createArcaneRuneCircleShaderMaterial(colorHex = 0xc084fc): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOpacity: { value: 1.0 },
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
      uniform float uProgress;
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0) discard;

        float ang = atan(p.y, p.x);
        float rotA = ang + uTime * 2.4;
        float rotB = ang - uTime * 3.1;

        float outerRing = smoothstep(0.032, 0.0, abs(r - 0.92));
        float midRing = smoothstep(0.022, 0.0, abs(r - 0.72));
        float innerRing = smoothstep(0.024, 0.0, abs(r - 0.42));

        // 12 radial rune ticks between outer and mid ring
        float tickMask = smoothstep(0.73, 0.76, r) * smoothstep(0.91, 0.88, r);
        float ticks = pow(max(0.0, cos(rotA * 6.0)), 14.0) * tickMask;

        // Hexagram star geometry inside mid ring
        float starA = abs(cos(rotB * 3.0));
        float hexLine = smoothstep(0.045, 0.0, abs(r - (0.42 + 0.28 * starA))) * step(0.35, r) * step(r, 0.72);

        // Soft arcane center glow
        float coreGlow = exp(-r * r * 5.2) * 0.65;

        float pattern = clamp(outerRing + midRing * 0.85 + innerRing * 0.85 + ticks * 0.9 + hexLine * 0.7 + coreGlow, 0.0, 1.0);
        float fadeIn = smoothstep(0.0, 0.14, uProgress);
        float fadeOut = 1.0 - smoothstep(0.55, 1.0, uProgress);
        float alpha = pattern * fadeIn * fadeOut * uOpacity;
        if (alpha <= 0.004) discard;

        vec3 col = mix(uColor * 1.35, vec3(1.0), clamp(outerRing * 0.55 + coreGlow * 0.6, 0.0, 0.85));
        gl_FragColor = vec4(col, clamp(alpha * 0.95, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Expanding ground shockwave with hot white leading crest and turbulent elemental wake.
 */
export function createShockwaveRippleShaderMaterial(colorHex = 0x38bdf8): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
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
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0 || r < 0.38) discard;

        float ang = atan(p.y, p.x);
        float radialRays = 0.72 + 0.28 * sin(ang * 14.0 + uTime * 6.0) * cos(ang * 9.0 - uTime * 4.0);
        float crest = smoothstep(0.68, 0.91, r) * smoothstep(1.0, 0.93, r);
        float wake = smoothstep(0.42, 0.86, r) * smoothstep(0.95, 0.76, r) * 0.55 * radialRays;
        float hotEdge = smoothstep(0.86, 0.93, r) * smoothstep(0.99, 0.93, r);

        float fade = (1.0 - smoothstep(0.25, 1.0, uProgress));
        float alpha = (crest + wake) * fade;
        if (alpha <= 0.004) discard;

        vec3 col = mix(uColor * 1.45, vec3(1.0), hotEdge * 0.72);
        gl_FragColor = vec4(col, clamp(alpha * 0.95, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Flowing directional energy beam / wave slice with white-hot core and feathered aura edges.
 */
export function createEnergyBeamShaderMaterial(colorHex = 0xfbbf24): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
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
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        float lat = abs(vUv.x - 0.5) * 2.0;
        float core = exp(-lat * lat * 18.0);
        float aura = smoothstep(1.0, 0.15, lat);
        float along = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
        float plasma = 0.78 + 0.22 * sin(vUv.y * 20.0 - uTime * 22.0 + sin(vUv.x * 12.0));
        float fade = 1.0 - smoothstep(0.3, 1.0, uProgress);

        float alpha = (core * 1.15 + aura * 0.45 * plasma) * along * fade;
        if (alpha <= 0.004) discard;

        vec3 col = mix(uColor * 1.4, vec3(1.0), clamp(core * 0.85, 0.0, 0.95));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Fresnel energy burst dome for elemental detonations, meteor plunges, and Noble Phantasms.
 */
export function createImpactDomeShaderMaterial(colorHex = 0xa855f7): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec3 vNormalView;
      varying vec2 vUv;

      void main() {
        float fresnel = pow(1.0 - clamp(abs(vNormalView.z), 0.0, 1.0), 1.75);
        float bands = 0.75 + 0.25 * sin(vUv.y * 24.0 - uTime * 16.0);
        float fade = (1.0 - smoothstep(0.22, 1.0, uProgress));
        float alpha = (0.18 + fresnel * 0.85) * bands * fade;
        if (alpha <= 0.004) discard;

        vec3 col = mix(uColor * 1.45, vec3(1.0), fresnel * 0.55);
        gl_FragColor = vec4(col, clamp(alpha * 0.92, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Faceted translucent amethyst crystal spire shader for Caster crystal detonations & sigils.
 */
export function createCrystalSpireShaderMaterial(
  colorHex = 0xc084fc,
  secondaryHex = 0xf5d0fe
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColor;
      uniform vec3 uSecondaryColor;
      varying vec3 vNormalView;
      varying vec3 vLocalPos;

      void main() {
        vec3 n = normalize(vNormalView);
        float fresnel = pow(1.0 - clamp(abs(n.z), 0.0, 1.0), 1.55);
        float facetLit = smoothstep(-0.2, 0.9, dot(n, normalize(vec3(0.4, 0.72, 0.55))));
        float baseGlow = smoothstep(1.2, 0.0, vLocalPos.y);
        float shimmer = 0.88 + 0.12 * sin(vLocalPos.y * 8.0 - uTime * 9.0);
        float fade = (1.0 - smoothstep(0.68, 1.0, uProgress));
        if (fade <= 0.01) discard;

        vec3 deepViolet = uColor * 0.52;
        vec3 col = mix(deepViolet, uColor * 1.35, facetLit * 0.7 + baseGlow * 0.45);
        col = mix(col, uSecondaryColor * 1.4, clamp(fresnel * 0.78 + baseGlow * 0.25, 0.0, 0.95)) * shimmer;
        gl_FragColor = vec4(col, clamp((0.72 + fresnel * 0.24) * fade, 0.0, 0.94));
      }
    `,
  });
}

/**
 * Jagged dark basalt & glowing incandescent magma fissure spike shader for Berserker Earthshatter/Cataclysm.
 */
export function createMagmaSpikeShaderMaterial(
  colorHex = 0xf97316,
  secondaryHex = 0xfef08a
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.FrontSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColor;
      uniform vec3 uSecondaryColor;
      varying vec3 vNormalView;
      varying vec3 vLocalPos;

      void main() {
        vec3 n = normalize(vNormalView);
        float rim = pow(1.0 - clamp(abs(n.z), 0.0, 1.0), 2.1);
        float vein = 0.5 + 0.5 * sin(vLocalPos.x * 11.0 + vLocalPos.y * 7.5 + vLocalPos.z * 9.0);
        float baseHeat = smoothstep(1.35, 0.08, vLocalPos.y);
        float crack = smoothstep(0.66, 0.94, vein * 0.65 + baseHeat * 0.65);
        float pulse = 0.85 + 0.15 * sin(uTime * 12.0 + vLocalPos.y * 4.0);
        float fade = 1.0 - smoothstep(0.70, 1.0, uProgress);
        if (fade <= 0.01) discard;

        vec3 basalt = vec3(0.11, 0.09, 0.10) + uColor * (0.12 + rim * 0.35);
        vec3 magma = mix(uColor * 1.65, uSecondaryColor * 1.4, baseHeat * 0.72) * pulse;
        vec3 col = mix(basalt, magma, clamp(crack + baseHeat * 0.55, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(fade, 0.0, 0.98));
      }
    `,
  });
}

/**
 * Tall additive vertical light shaft shader for Saber Sovereign Radiant Wave & holy bursts.
 */
export function createLightPillarShaderMaterial(
  colorHex = 0xfde047,
  secondaryHex = 0xffffff
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColor;
      uniform vec3 uSecondaryColor;
      varying vec2 vUv;
      varying vec3 vNormalView;

      void main() {
        float facing = abs(normalize(vNormalView).z);
        float spine = pow(facing, 1.65);
        float ribbon = 0.65 + 0.35 * sin(vUv.x * 31.4159 - uTime * 8.0 + vUv.y * 6.0);
        float vert = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.25, vUv.y);
        float fade = sin(clamp(uProgress, 0.0, 1.0) * 3.14159265) * (1.0 - uProgress * 0.45);
        float alpha = (spine * 0.95 + 0.25) * ribbon * vert * fade;
        if (alpha <= 0.005) discard;

        vec3 col = mix(uColor * 1.45, uSecondaryColor * 1.25, clamp(spine * 0.8 + (1.0 - vUv.y) * 0.35, 0.0, 0.95));
        gl_FragColor = vec4(col, clamp(alpha * 0.88, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Translucent obsidian-indigo shadow hemisphere with glowing violet veins for Assassin Phantom Guillotine.
 */
export function createShadowDomeShaderMaterial(
  colorHex = 0x7c3aed,
  secondaryHex = 0xe9d5ff
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColor;
      uniform vec3 uSecondaryColor;
      varying vec3 vNormalView;
      varying vec2 vUv;

      void main() {
        float fresnel = pow(1.0 - clamp(abs(vNormalView.z), 0.0, 1.0), 1.75);
        float swirl = smoothstep(0.35, 0.95, 0.5 + 0.5 * sin(vUv.x * 25.13 - uTime * 9.0 + vUv.y * 10.0));
        float fadeIn = smoothstep(0.0, 0.14, uProgress);
        float fadeOut = 1.0 - smoothstep(0.55, 1.0, uProgress);
        float alpha = (0.48 + fresnel * 0.42) * fadeIn * fadeOut;
        if (alpha <= 0.01) discard;

        vec3 abyss = vec3(0.05, 0.03, 0.11);
        vec3 rim = mix(uColor * 1.4, uSecondaryColor * 1.25, fresnel * 0.55);
        vec3 col = mix(abyss, rim, clamp(fresnel * 0.82 + swirl * 0.24, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.90));
      }
    `,
  });
}

/**
 * Glowing cyan/turquoise Fresnel spectral steed shader for Rider Zephyr Vanguard Stampede.
 */
export function createSpectralSteedShaderMaterial(
  colorHex = 0x22d3ee,
  secondaryHex = 0xe0f2fe
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalView;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uProgress;
      uniform vec3 uColor;
      uniform vec3 uSecondaryColor;
      varying vec3 vNormalView;
      varying vec3 vLocalPos;

      void main() {
        float fresnel = pow(1.0 - clamp(abs(vNormalView.z), 0.0, 1.0), 1.45);
        float slipstream = 0.72 + 0.28 * sin(vLocalPos.z * 9.0 + uTime * 18.0 + vLocalPos.y * 4.0);
        float fadeIn = smoothstep(0.0, 0.12, uProgress);
        float fadeOut = 1.0 - smoothstep(0.68, 1.0, uProgress);
        float alpha = (0.36 + fresnel * 0.64) * slipstream * fadeIn * fadeOut;
        if (alpha <= 0.006) discard;

        vec3 col = mix(uColor * 1.45, uSecondaryColor * 1.3, clamp(fresnel * 0.75 + 0.2, 0.0, 0.95));
        gl_FragColor = vec4(col, clamp(alpha * 0.92, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Full-screen ShaderPass overlay creating a dense rolling mist cloud ring around the
 * 0.7x view perimeter so unloaded chunks outside the streamed window are seamlessly veiled.
 * Operates in linear color space (placed before OutputPass in EffectComposer).
 */
export function createRollingMistOverlayShader() {
  return {
    name: 'RollingMistOverlayShader',
    uniforms: {
      tDiffuse: { value: null as THREE.Texture | null },
      tDepth: { value: null as THREE.Texture | null },
      uHasDepth: { value: 0.0 },
      uTime: { value: 0 },
      uAspect: { value: 16 / 9 },
      uZoom: { value: 0.7 },
      uOrthoSize: { value: 18 },
      uCamOffset: { value: new THREE.Vector2(0, 0) },
      uCamPos: { value: new THREE.Vector3(0, 48, 48) },
      uCamRight: { value: new THREE.Vector3(Math.SQRT1_2, 0, Math.SQRT1_2) },
      uCamUp: { value: new THREE.Vector3(1 / Math.sqrt(6), 2 / Math.sqrt(6), -1 / Math.sqrt(6)) },
      uCamFwd: { value: new THREE.Vector3(1 / Math.sqrt(3), -1 / Math.sqrt(3), -1 / Math.sqrt(3)) },
      uCamNear: { value: 0.15 },
      uCamFar: { value: 460.0 },
      uPlazaMode: { value: 1.0 },
      uPlazaBounds: { value: new THREE.Vector4(-52.4, 57.8, -51.2, 50.2) },
      uMapEdgeBounds: { value: new THREE.Vector4(-71.0, 71.0, -71.0, 71.0) },
      uPerspTanHalfFov: { value: 0.0 },
      uMistStrength: { value: 1.0 },
      uMistColor: { value: new THREE.Color(0xdcf0f4) },
      uMistShadowColor: { value: new THREE.Color(0x9bc4cf) },
      uMistHighlightColor: { value: new THREE.Color(0xf8fdff) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform sampler2D tDepth;
      uniform float uHasDepth;
      uniform float uTime;
      uniform float uAspect;
      uniform float uZoom;
      uniform float uOrthoSize;
      uniform vec2 uCamOffset;
      uniform vec3 uCamPos;
      uniform vec3 uCamRight;
      uniform vec3 uCamUp;
      uniform vec3 uCamFwd;
      uniform float uCamNear;
      uniform float uCamFar;
      uniform float uPlazaMode;
      uniform vec4 uPlazaBounds;
      uniform vec4 uMapEdgeBounds;
      uniform float uPerspTanHalfFov;
      uniform float uMistStrength;
      uniform vec3 uMistColor;
      uniform vec3 uMistShadowColor;
      uniform vec3 uMistHighlightColor;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm2(vec2 p) {
        float v = 0.62 * vnoise(p);
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        p = rot * p * 2.04 + vec2(11.3, 7.1);
        return v + 0.38 * vnoise(p);
      }

      float fbm4(vec2 p) {
        float v = 0.0;
        float a = 0.52;
        mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
        for (int i = 0; i < 4; i++) {
          v += a * vnoise(p);
          p = rot * p * 2.04 + vec2(11.3, 7.1);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec4 base = texture2D(tDiffuse, vUv);
        if (uMistStrength <= 0.002) {
          gl_FragColor = base;
          return;
        }

        float safeZoom = max(0.35, uZoom);
        float mistAlpha = 0.0;
        float billow = 0.5;
        float nB = 0.5;

        if (uPlazaMode > 0.5) {
          bool isPersp = uPerspTanHalfFov > 0.001;

          if (isPersp) {
            // 3D perspective mode: real depth-buffer occlusion + faint distant haze only beyond map edges
            vec2 ndc = (vUv - 0.5) * 2.0;
            vec3 viewRayUnnorm =
              uCamFwd +
              uCamRight * (ndc.x * uAspect * uPerspTanHalfFov) +
              uCamUp * (ndc.y * uPerspTanHalfFov);
            vec3 rayDir = normalize(viewRayUnnorm);

            float rawDepth = uHasDepth > 0.5 ? texture2D(tDepth, vUv).r : 1.0;
            vec2 worldXZ = vec2(0.0);
            float perspDist = 0.0;
            float horizonFade = 1.0;
            float edgeOutside = 0.0;

            if (uHasDepth > 0.5 && rawDepth < 0.9998) {
              // Pixel hit 3D scene geometry: reconstruct world coordinates from linearized depth
              float zNdc = 2.0 * rawDepth - 1.0;
              float denom = max(0.0001, uCamFar + uCamNear - zNdc * (uCamFar - uCamNear));
              float viewZ = (2.0 * uCamNear * uCamFar) / denom;
              vec3 sceneWorldPos = uCamPos + viewRayUnnorm * viewZ;

              float edx = max(uMapEdgeBounds.x - sceneWorldPos.x, sceneWorldPos.x - uMapEdgeBounds.y);
              float edz = max(uMapEdgeBounds.z - sceneWorldPos.z, sceneWorldPos.z - uMapEdgeBounds.w);
              edgeOutside = length(max(vec2(edx, edz), 0.0));

              // Keep all trees, canopies, fences, buildings, and raised props completely clear of mist
              float heightClear = 1.0 - smoothstep(0.65, 1.35, sceneWorldPos.y);
              if (edgeOutside <= 0.001 || heightClear <= 0.001) {
                gl_FragColor = base;
                return;
              }
              worldXZ = sceneWorldPos.xz;
              perspDist = length(sceneWorldPos - uCamPos);
              horizonFade = heightClear;
            } else {
              // Background sky / void beyond loaded map terrain (occluded cleanly behind all 3D trees)
              if (rayDir.y >= 0.024) {
                gl_FragColor = base;
                return;
              }
              perspDist = rayDir.y < -0.004
                ? clamp((0.5 - uCamPos.y) / rayDir.y, 0.0, 220.0)
                : 185.0;
              worldXZ = (uCamPos + rayDir * perspDist).xz;

              float edx = max(uMapEdgeBounds.x - worldXZ.x, worldXZ.x - uMapEdgeBounds.y);
              float edz = max(uMapEdgeBounds.z - worldXZ.y, worldXZ.y - uMapEdgeBounds.w);
              edgeOutside = length(max(vec2(edx, edz), 0.0));
              if (edgeOutside <= 0.001) {
                gl_FragColor = base;
                return;
              }
              horizonFade = smoothstep(0.024, -0.032, rayDir.y);
            }

            float distSoften = 1.0 - smoothstep(48.0, 140.0, perspDist);
            vec2 mistUv = worldXZ * 0.038;
            float nA = fbm2(mistUv + vec2(uTime * 0.028, -uTime * 0.018));
            billow = mix(0.50, clamp(nA, 0.0, 1.0), distSoften);
            nB = mix(0.48, clamp(nA * 1.10 - 0.04, 0.0, 1.0), distSoften);

            float edgeRamp = smoothstep(0.0, 26.0, edgeOutside + (billow - 0.5) * 4.5);
            float farHaze = smoothstep(6.0, 48.0, edgeOutside);
            mistAlpha = clamp(
              max(edgeRamp * 0.24, farHaze * 0.30) * (0.86 + 0.14 * nB) * horizonFade * uMistStrength,
              0.0,
              0.30
            );
          } else {
            // Exact orthographic pixel-to-plaza-ground intersection so fog stays strictly outside plaza gates
            vec2 orthoOffset = (vUv - 0.5) * vec2(uAspect, 1.0) * (2.0 * uOrthoSize / safeZoom);
            vec3 rayOrigin = uCamPos + uCamRight * orthoOffset.x + uCamUp * orthoOffset.y;
            float fwdY = abs(uCamFwd.y) > 0.05 ? uCamFwd.y : -0.57735;
            float tGround = (0.5 - rayOrigin.y) / fwdY;
            vec2 worldXZ = (rayOrigin + uCamFwd * tGround).xz;

            float dxOut = max(uPlazaBounds.x - worldXZ.x, worldXZ.x - uPlazaBounds.y);
            float dzOut = max(uPlazaBounds.z - worldXZ.y, worldXZ.y - uPlazaBounds.w);
            float boxOutside = length(max(vec2(dxOut, dzOut), 0.0));

            if (boxOutside <= 0.001) {
              gl_FragColor = base;
              return;
            }

            vec2 mistUv = worldXZ * 0.072;
            float nA = fbm4(mistUv + vec2(uTime * 0.045, -uTime * 0.032));
            nB = fbm4(mistUv * 1.65 - vec2(uTime * 0.062, uTime * 0.038) + nA * 0.65);
            billow = clamp(nA * 0.56 + nB * 0.44, 0.0, 1.0);

            float gateRamp = smoothstep(0.0, 2.4, boxOutside);
            float densityRamp = smoothstep(0.2, 12.5, boxOutside + (billow - 0.45) * 4.0);
            float borderSeal = smoothstep(10.5, 13.8, boxOutside);
            mistAlpha = clamp(max(gateRamp * densityRamp * (0.88 + 0.12 * nB), borderSeal) * uMistStrength, 0.0, 1.0);
          }
        } else {
          // Combat & PvP zones: world-anchored rolling mist cloud ring around the 0.7x view edge
          vec2 d = abs(vUv - 0.5) * 2.0;
          float boxDist = max(d.x, d.y);
          float radialDist = length(d);
          float ringCoord = mix(boxDist, radialDist * 0.84, 0.24);

          float zoomScale = clamp(safeZoom / 0.7, 0.76, 1.24);
          float innerEdge = 0.66 * zoomScale;
          float outerEdge = 0.94 * zoomScale;

          // billow is strictly in [0.0, 1.0], so perturbation bounds are exact:
          // perturbedRing <= ringCoord + 0.1296 and borderSeal arg <= boxDist + 0.03
          if (ringCoord + 0.135 < innerEdge && boxDist + 0.035 < 0.91 * zoomScale) {
            gl_FragColor = base;
            return;
          }

          vec2 worldSpan = (vUv - 0.5) * vec2(uAspect, 1.0) * (2.0 * uOrthoSize / safeZoom);
          vec2 worldMeters = worldSpan + uCamOffset;
          vec2 mistUv = worldMeters * 0.068;

          float nA = fbm4(mistUv + vec2(uTime * 0.045, -uTime * 0.032));
          nB = fbm4(mistUv * 1.65 - vec2(uTime * 0.062, uTime * 0.038) + nA * 0.65);
          billow = clamp(nA * 0.56 + nB * 0.44, 0.0, 1.0);

          float perturbedRing = ringCoord + (billow - 0.46) * 0.24;
          float ringMask = smoothstep(innerEdge, outerEdge, perturbedRing);
          float borderSeal = smoothstep(0.91 * zoomScale, 0.995 * zoomScale, boxDist + (billow - 0.5) * 0.06);
          mistAlpha = clamp(max(ringMask * (0.86 + 0.14 * nB), borderSeal) * uMistStrength, 0.0, 1.0);
        }

        vec3 cloudCol = mix(uMistShadowColor, uMistColor, smoothstep(0.22, 0.68, billow));
        cloudCol = mix(cloudCol, uMistHighlightColor, smoothstep(0.62, 0.95, nB) * 0.72);

        gl_FragColor = vec4(mix(base.rgb, cloudCol, mistAlpha), base.a);
      }
    `,
  };
}

/**
 * Lightweight single-pass diorama tilt-shift & depth framing ShaderPass.
 * Applies a subtle 5-tap bokeh micro-blur in the upper/lower diorama bands plus a
 * gentle sunlit-diorama edge vignette while preserving razor-sharp center gameplay readability.
 */
export function createDioramaTiltShiftShader() {
  return {
    name: 'DioramaTiltShiftShader',
    uniforms: {
      tDiffuse: { value: null as THREE.Texture | null },
      uBlurAmount: { value: 0.95 },
      uFocusY: { value: 0.48 },
      uBandWidth: { value: 0.24 },
      uVignette: { value: 0.14 },
      uResolution: { value: new THREE.Vector2(1280, 720) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uBlurAmount;
      uniform float uFocusY;
      uniform float uBandWidth;
      uniform float uVignette;
      uniform vec2 uResolution;
      varying vec2 vUv;

      void main() {
        vec4 center = texture2D(tDiffuse, vUv);
        float distY = abs(vUv.y - uFocusY);
        float blurMask = smoothstep(uBandWidth * 0.55, uBandWidth * 1.95, distY) * uBlurAmount;

        vec3 rgb = center.rgb;
        if (blurMask > 0.01) {
          vec2 texel = (1.65 * blurMask) / max(uResolution, vec2(1.0));
          vec3 s1 = texture2D(tDiffuse, clamp(vUv + vec2(texel.x * 0.7, texel.y), vec2(0.001), vec2(0.999))).rgb;
          vec3 s2 = texture2D(tDiffuse, clamp(vUv + vec2(-texel.x * 0.7, texel.y), vec2(0.001), vec2(0.999))).rgb;
          vec3 s3 = texture2D(tDiffuse, clamp(vUv + vec2(texel.x * 0.7, -texel.y), vec2(0.001), vec2(0.999))).rgb;
          vec3 s4 = texture2D(tDiffuse, clamp(vUv + vec2(-texel.x * 0.7, -texel.y), vec2(0.001), vec2(0.999))).rgb;
          vec3 blurred = (rgb + s1 + s2 + s3 + s4) * 0.2;
          rgb = mix(rgb, blurred, clamp(blurMask * 0.72, 0.0, 0.78));
        }

        if (uVignette > 0.001) {
          vec2 p = vUv - 0.5;
          float vig = smoothstep(0.32, 0.86, dot(p, p) * 1.85);
          // Warm-to-cool diorama perimeter framing (never muddy black)
          vec3 edgeTint = vec3(0.84, 0.89, 0.96);
          rgb = mix(rgb, rgb * edgeTint, vig * uVignette);
        }

        gl_FragColor = vec4(rgb, center.a);
      }
    `,
  };
}

/**
 * Stylized crisp alpha-cutout expanding impact ring with starburst radial notches.
 */
export function createImpactRingShaderMaterial(
  colorHex = 0x38bdf8,
  secondaryHex = 0xffffff
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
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
      uniform vec3 uSecondaryColor;
      varying vec2 vUv;

      void main() {
        vec2 p = (vUv - 0.5) * 2.0;
        float r = length(p);
        if (r > 1.0 || r < 0.25) discard;
        float ang = atan(p.y, p.x);

        float notches = 0.055 * cos(ang * 12.0 + uProgress * 4.5 + uTime * 2.5);
        float innerEdge = mix(0.46, 0.72, uProgress) + notches * (1.0 - uProgress * 0.5);
        float outerEdge = mix(0.84, 0.99, uProgress) + notches * 0.6;
        float ringMask = smoothstep(innerEdge - 0.03, innerEdge + 0.03, r)
          * smoothstep(outerEdge + 0.03, outerEdge - 0.03, r);
        float coreBand = smoothstep(innerEdge + 0.01, (innerEdge + outerEdge) * 0.5, r)
          * smoothstep(outerEdge - 0.01, (innerEdge + outerEdge) * 0.5, r);

        float fade = 1.0 - smoothstep(0.35, 1.0, uProgress);
        float alpha = ringMask * fade;
        if (alpha < 0.08) discard;

        vec3 col = mix(uColor * 1.45, uSecondaryColor, clamp(coreBand * 0.85, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}

/**
 * Grounded enemy attack telegraph shader with polygonOffset, fill sweep (uProgress),
 * and pulsing perimeter warning danger ring or lane rails.
 */
export function createTelegraphDecalShaderMaterial(
  colorHex = 0xef4444,
  isLane = false
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uIsLane: { value: isLane ? 1.0 : 0.0 },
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
      uniform float uIsLane;
      varying vec2 vUv;

      void main() {
        float prog = clamp(uProgress, 0.0, 1.0);
        float urgency = smoothstep(0.76, 1.0, prog);
        float strobe = 0.82 + 0.18 * sin(uTime * mix(10.0, 26.0, urgency));

        float fill = 0.0;
        float border = 0.0;
        float lead = 0.0;

        if (uIsLane > 0.5) {
          float xDist = abs(vUv.x - 0.5) * 2.0;
          if (xDist > 1.0) discard;
          border = smoothstep(0.80, 0.90, xDist) * smoothstep(1.0, 0.93, xDist);
          float topCap = smoothstep(0.92, 0.97, vUv.y);
          border = max(border, topCap * 0.85);
          fill = smoothstep(prog + 0.02, max(0.0, prog - 0.05), vUv.y) * smoothstep(0.92, 0.78, xDist);
          lead = exp(-pow((vUv.y - prog) / 0.05, 2.0)) * smoothstep(0.92, 0.75, xDist);
        } else {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 1.0) discard;
          border = smoothstep(0.87, 0.93, r) * smoothstep(1.0, 0.95, r);
          fill = smoothstep(prog + 0.02, max(0.0, prog - 0.05), r) * smoothstep(0.96, 0.88, r);
          lead = exp(-pow((r - prog) / 0.045, 2.0));
        }

        vec3 baseCol = mix(uColor, vec3(1.0, 0.92, 0.65), clamp(lead * 0.75 + urgency * 0.35, 0.0, 1.0));
        float alpha = (fill * (0.18 + 0.18 * prog) + border * 0.78 + lead * 0.42) * strobe;
        if (alpha < 0.03) discard;
        gl_FragColor = vec4(baseCol * 1.35, clamp(alpha, 0.0, 0.88));
      }
    `,
  });
}

/**
 * Tapered weapon slash / dash / portal helix ribbon trail shader with bright center core
 * and clean alpha-cutout edges.
 */
export function createRibbonTrailShaderMaterial(
  colorHex = 0x38bdf8,
  secondaryHex = 0xffffff
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
      uOpacity: { value: 0.92 },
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
      varying vec2 vUv;

      void main() {
        float across = abs(vUv.y * 2.0 - 1.0);
        float edgeMask = smoothstep(1.0, 0.28, across);
        float core = pow(clamp(1.0 - across, 0.0, 1.0), 2.8);
        float tailFade = pow(clamp(1.0 - vUv.x, 0.0, 1.0), 1.35);
        float headTaper = smoothstep(0.0, 0.08, vUv.x);
        float streak = 0.68 + 0.32 * sin(vUv.x * 16.0 - uTime * 12.0 + vUv.y * 4.0);

        float alpha = edgeMask * tailFade * (0.65 + 0.35 * headTaper) * streak * uOpacity;
        if (alpha < 0.04) discard;

        vec3 col = mix(uColor * 1.35, uSecondaryColor, clamp(core * 0.85, 0.0, 1.0));
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
  });
}




