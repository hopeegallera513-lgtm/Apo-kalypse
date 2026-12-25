export class EffectComposer {
  constructor(..._args: any[]) {}
  setPixelRatio(_r: number) {}
  setSize(_w: number, _h: number) {}
  addPass(_pass: any) {}
  render() {}
  dispose() {}
  renderTarget1 = { depthTexture: null };
  renderTarget2 = { depthTexture: null };
}

export class RenderPass {
  constructor(..._args: any[]) { this.camera = null; }
  camera: any;
  dispose() {}
}

export class ShaderPass {
  constructor(..._args: any[]) {
    this.uniforms = {
      uResolution: { value: { set: (_w: number, _h: number) => {} } },
      uBlurAmount: { value: 0 },
      uFocusY: { value: 0 },
      uStrength: { value: 0 },
    };
    this.enabled = true;
  }
  uniforms: any;
  enabled = true;
  dispose() {}
}

export class OutputPass {
  constructor(..._args: any[]) {}
  dispose() {}
}
