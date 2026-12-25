import * as THREE from './three-shim';

export function createWaterShaderMaterial(
  baseHex = 0x3f9da0,
  foamHex = 0xe8faf7,
  cascadeNormR = 0.362,
  jetNormR = 0.445,
  jetCount = 12.0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(0.2, 0.6, 0.8, 1.0); }',
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(baseHex) },
      uFoamColor: { value: new THREE.Color(foamHex) },
      uCascadeR: { value: cascadeNormR },
      uJetR: { value: jetNormR },
      uJetCount: { value: jetCount },
    },
    transparent: true,
  });
}

export function createFountainStreamShaderMaterial(colorHex = 0xa5f3fc): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(0.3, 0.8, 0.9, 1.0); }',
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    transparent: true,
  });
}

export function createFountainRippleShaderMaterial(colorHex = 0xa5f3fc): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(colorHex);
}

export function createFountainMistShaderMaterial(colorHex = 0xe0f2fe): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(colorHex);
}

export function createPlazaAuraShaderMaterial(colorHex = 0x38bdf8): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(colorHex);
}

export function createPortalFieldShaderMaterial(
  _colorHex = 0x8b5cf6,
  _secondaryHex = 0xec4899
): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(_colorHex);
}

export function createFireflyShaderMaterial(colorHex = 0xfde047): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(colorHex);
}

export function createFairyMistShaderMaterial(colorHex = 0x38bdf8): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(colorHex);
}

export function createApocalypseAshShaderMaterial(colorHex = 0x94a3b8): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(colorHex);
}

export function createApocalypticFireShaderMaterial(): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(0xff5500);
}

export function createApocalypticSmokeShaderMaterial(): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(0x333333);
}

export function createCorruptionPoolShaderMaterial(): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(0x4a0d24);
}

export function applyPolarArcUVs(_geometry: THREE.BufferGeometry): void {}

export function createSlashTrailShaderMaterial(
  _colorHex = 0x38bdf8,
  _secondaryHex = 0xffffff
): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(_colorHex);
}

export function createEnergySphereShaderMaterial(
  colorHex = 0x7dd3fc,
  secondaryHex = 0x0284c7
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(0.5, 0.8, 1.0, 1.0); }',
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uSecondaryColor: { value: new THREE.Color(secondaryHex) },
    },
    transparent: true,
  });
}

export function createStaminaCurveShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0); }',
    uniforms: {
      uTime: { value: 0 },
      uFill: { value: 1.0 },
      uExhausted: { value: 0.0 },
    },
    transparent: true,
  });
}

export function createArcaneRuneCircleShaderMaterial(colorHex = 0xc084fc): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(colorHex);
}

export function createShockwaveRippleShaderMaterial(colorHex = 0x38bdf8): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(colorHex);
}

export function createEnergyBeamShaderMaterial(colorHex = 0xfbbf24): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(colorHex);
}

export function createImpactDomeShaderMaterial(colorHex = 0xa855f7): THREE.ShaderMaterial {
  return createFountainStreamShaderMaterial(colorHex);
}

export function createCrystalSpireShaderMaterial(
  colorHex = 0x38bdf8,
  secondaryHex = 0x0284c7
): THREE.ShaderMaterial {
  return createEnergySphereShaderMaterial(colorHex, secondaryHex);
}

export function createMagmaSpikeShaderMaterial(
  colorHex = 0xf97316,
  secondaryHex = 0xfef08a
): THREE.ShaderMaterial {
  return createEnergySphereShaderMaterial(colorHex, secondaryHex);
}

export function createLightPillarShaderMaterial(
  colorHex = 0xfde047,
  secondaryHex = 0xffffff
): THREE.ShaderMaterial {
  return createEnergySphereShaderMaterial(colorHex, secondaryHex);
}

export function createShadowDomeShaderMaterial(
  colorHex = 0x7c3aed,
  secondaryHex = 0xe9d5ff
): THREE.ShaderMaterial {
  return createEnergySphereShaderMaterial(colorHex, secondaryHex);
}

export function createSpectralSteedShaderMaterial(
  colorHex = 0x22d3ee,
  secondaryHex = 0xe0f2fe
): THREE.ShaderMaterial {
  return createEnergySphereShaderMaterial(colorHex, secondaryHex);
}

export function createRollingMistOverlayShader() {
  const uniforms = {
    tDiffuse: { value: null },
    tDepth: { value: null },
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
    uMistColor: { value: (new THREE.Color() as any).setRGB(0.86, 0.94, 0.96) },
    uMistShadowColor: { value: (new THREE.Color() as any).setRGB(0.61, 0.77, 0.81) },
    uMistHighlightColor: { value: (new THREE.Color() as any).setRGB(0.97, 0.99, 1.0) },
  };
  return {
    name: 'RollingMistOverlayShader',
    uniforms,
    vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  };
}

export function createDioramaTiltShiftShader() {
  const uniforms = {
    tDiffuse: { value: null },
    uBlurAmount: { value: 0.95 },
    uFocusY: { value: 0.48 },
    uBandWidth: { value: 0.24 },
    uVignette: { value: 0.14 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
  };
  return {
    name: 'DioramaTiltShiftShader',
    uniforms,
    vertexShader: 'void main() { gl_Position = vec4(position, 1.0); }',
    fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }',
  };
}

export function createImpactRingShaderMaterial(
  colorHex = 0x38bdf8,
  secondaryHex = 0xffffff
): THREE.ShaderMaterial {
  return createEnergySphereShaderMaterial(colorHex, secondaryHex);
}

export function createTelegraphDecalShaderMaterial(
  colorHex = 0xef4444,
  isLane = false
): THREE.ShaderMaterial {
  const mat = createEnergySphereShaderMaterial(colorHex);
  mat.uniforms.uIsLane = { value: isLane ? 1.0 : 0.0 };
  return mat;
}

export function createRibbonTrailShaderMaterial(
  colorHex = 0x38bdf8,
  secondaryHex = 0xffffff
): THREE.ShaderMaterial {
  const mat = createEnergySphereShaderMaterial(colorHex, secondaryHex);
  mat.uniforms.uOpacity = { value: 0.92 };
  return mat;
}
