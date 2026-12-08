import * as THREE from 'three';

export function createWaterShaderMaterial(
  baseHex = 0x42b6e6,
  foamHex = 0xd9f7ff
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
        pos.z += sin(pos.x * 2.2 + uTime * 2.4) * 0.03 + cos(pos.y * 2.2 + uTime * 1.9) * 0.03;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform vec3 uFoamColor;
      varying vec2 vUv;
      void main() {
        vec2 centered = vUv - 0.5;
        float dist = length(centered) * 2.0;
        float ring = smoothstep(0.98, 0.88, dist) * smoothstep(0.45, 0.70, dist);
        float wave = 0.5 + 0.5 * sin(dist * 20.0 - uTime * 3.4);
        float foam = smoothstep(0.75, 0.96, wave) * ring;
        vec3 col = mix(uColor, uFoamColor, foam * 0.85);
        float alpha = ring * (0.35 + 0.25 * wave);
        gl_FragColor = vec4(col, alpha);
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
        float edge = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
        float fade = (1.0 - uProgress) * edge;
        float streak = 0.7 + 0.3 * sin(vUv.y * 16.0 - uTime * 12.0);
        gl_FragColor = vec4(uColor * streak * 1.35, fade * 0.85);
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
        float wave = 0.5 + 0.5 * sin(vLocalPos.y * 5.2 - uTime * 2.6 + vLocalPos.x * 2.1);
        float spec = smoothstep(0.55, 0.92, dot(n, normalize(vec3(-0.35, 0.65, 0.67))));
        vec3 rimColor = mix(uBaseColor, uAccentColor, 0.35 + 0.25 * wave);
        vec3 col = mix(rimColor, vec3(1.0), spec * 0.55);
        float baseAlpha = 0.06 + fresnel * 0.68 + spec * 0.22 + fresnel * wave * 0.14;
        if (uBurstProgress > 0.001) {
          col = mix(col, mix(uAccentColor, vec3(1.0), 0.45), uBurstProgress);
          baseAlpha *= (1.0 - smoothstep(0.18, 1.0, uBurstProgress));
        }
        gl_FragColor = vec4(col, clamp(baseAlpha, 0.0, 0.95));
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

        // Progress sweeps 0.0 -> 1.0 along the energy curve
        float progress = clamp((halfSpan - rel) / (2.0 * halfSpan), 0.0, 1.0);
        float clampedFill = clamp(uFill, 0.0, 1.0);
        float fillMask = clampedFill > 0.004
          ? (1.0 - smoothstep(clampedFill - 0.018, clampedFill + 0.004, progress))
          : 0.0;

        // Crisp glowing leading edge at stamina tip
        float tipDist = abs(progress - clampedFill);
        float tipGlow = (clampedFill > 0.02 && clampedFill < 0.99)
          ? smoothstep(0.045, 0.0, tipDist)
          : 0.0;

        vec3 tealCol = vec3(0.18, 0.88, 0.78);
        vec3 lowCol = vec3(0.98, 0.62, 0.14);
        vec3 exhCol = vec3(0.96, 0.24, 0.24) * (0.78 + 0.22 * sin(uTime * 11.0));
        vec3 energyCol = uExhausted > 0.5
          ? exhCol
          : mix(lowCol, tealCol, smoothstep(0.22, 0.48, clampedFill));

        // Subtle energy pulse shimmer along active arc
        float shimmer = 0.92 + 0.08 * sin(progress * 18.0 - uTime * 5.0);
        vec3 activeCol = mix(energyCol * shimmer, vec3(1.0), tipGlow * 0.75);

        vec3 trackCol = vec3(0.06, 0.08, 0.12);
        vec3 finalCol = mix(trackCol, activeCol, fillMask);

        float trackAlpha = 0.50;
        float fillAlpha = 0.96;
        float baseAlpha = mix(trackAlpha, fillAlpha, fillMask);
        float idleFade = (clampedFill >= 0.995 && uExhausted < 0.5) ? 0.58 : 1.0;

        gl_FragColor = vec4(finalCol, band * baseAlpha * idleFade);
      }
    `,
  });
}

