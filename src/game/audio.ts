// 100% procedural Web Audio API sound effects + adaptive background music (zero external audio dependencies)

export type MusicMode = 'title' | 'lobby' | 'combat' | 'paused' | 'gameover';

import { ZombieKind } from './constants';

// MIDI note -> Hz
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Combat theme chord roots (D minor: Dm - Bb - Gm - A7)
const COMBAT_CHORDS = [
  { root: 38, bass: [38, 38, 50, 38, 38, 50, 45, 50], arp: [62, 65, 69, 74, 72, 69, 65, 62] }, // Dm
  { root: 34, bass: [34, 34, 46, 34, 34, 46, 41, 46], arp: [58, 62, 65, 70, 69, 65, 62, 58] }, // Bb
  { root: 43, bass: [43, 43, 55, 43, 43, 55, 50, 55], arp: [62, 67, 70, 74, 72, 70, 67, 62] }, // Gm
  { root: 45, bass: [45, 45, 57, 45, 45, 57, 52, 57], arp: [61, 64, 69, 73, 76, 73, 69, 64] }, // A7
];

// Combat lead melody (16th-step offsets within 2-bar 32-step phrase; -1 = rest)
const COMBAT_LEAD_PATTERN = [
  74, -1, 77, -1, 76, -1, 74, 72,
  74, -1, -1, 77, 81, -1, 79, -1,
  77, -1, 74, -1, 72, -1, 70, 72,
  74, -1, 76, -1, 73, -1, 69, -1,
];

// Park sanctuary / Title chords (A minor9 - Fmaj7 - Dm9 - E7sus4)
const LOBBY_CHORDS = [
  [57, 64, 67, 71, 76], // Am9
  [53, 60, 64, 69, 72], // Fmaj7
  [50, 57, 60, 64, 69], // Dm9
  [52, 59, 64, 69, 71], // E7sus4
];

// Pentatonic dopamine hit chime pitches (D minor pentatonic across 2 octaves)
const DOPAMINE_SCALE = [587.33, 659.25, 698.46, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;

  private muted = false;
  private musicMuted = false;
  private sfxVolume = 1;
  private musicVolume = 1;
  private noiseBuffer: AudioBuffer | null = null;

  private musicMode: MusicMode = 'title';
  private musicIntensity = 0.2; // 0..1 scales drum density & lead layers
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private lastSfxTime: Record<string, number> = {};

  public isMuted(): boolean {
    return this.muted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public getSfxVolume(): number {
    return this.muted ? 0 : this.sfxVolume;
  }

  public getMusicVolume(): number {
    return this.musicMuted ? 0 : this.musicVolume;
  }

  public setSfxVolume(vol: number): void {
    const v = Math.max(0, Math.min(1, vol));
    this.sfxVolume = v;
    this.muted = v <= 0.001;
    this.syncOutputGains();
  }

  public setMusicVolume(vol: number): void {
    const v = Math.max(0, Math.min(1, vol));
    this.musicVolume = v;
    this.musicMuted = v <= 0.001;
    this.syncOutputGains();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (!muted && this.sfxVolume <= 0.001) this.sfxVolume = 1;
    this.syncOutputGains();
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (!this.muted && this.sfxVolume <= 0.001) this.sfxVolume = 1;
    this.syncOutputGains();
    return this.muted;
  }

  public toggleMusicMute(): boolean {
    this.musicMuted = !this.musicMuted;
    if (!this.musicMuted && this.musicVolume <= 0.001) this.musicVolume = 1;
    this.syncOutputGains();
    return this.musicMuted;
  }

  public setMusicState(mode: MusicMode, intensity = 0.25): void {
    const modeChanged = this.musicMode !== mode;
    this.musicMode = mode;
    this.musicIntensity = Math.max(0, Math.min(1, intensity));
    if (modeChanged && this.ctx) {
      this.stepIndex = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.04;
    }
    this.syncOutputGains();
  }

  private syncOutputGains(): void {
    if (!this.ctx || !this.sfxGain || !this.musicGain || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const sfxTarget = this.muted || this.sfxVolume <= 0.001 ? 0.0001 : 0.92 * this.sfxVolume;
    this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.03);

    let musicTarget = 0.34;
    let cutoff = 3200;
    if (this.muted || this.musicMuted || this.musicVolume <= 0.001) {
      musicTarget = 0.0001;
    } else if (this.musicMode === 'paused') {
      musicTarget = 0.08 * this.musicVolume;
      cutoff = 520;
    } else if (this.musicMode === 'gameover') {
      musicTarget = 0.12 * this.musicVolume;
      cutoff = 680;
    } else if (this.musicMode === 'combat') {
      musicTarget = (0.32 + this.musicIntensity * 0.1) * this.musicVolume;
      cutoff = 2400 + this.musicIntensity * 3400;
    } else {
      musicTarget = 0.22 * this.musicVolume;
      cutoff = 1800;
    }

    this.musicGain.gain.setTargetAtTime(musicTarget, now, 0.14);
    this.musicFilter.frequency.setTargetAtTime(cutoff, now, 0.18);
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.masterComp = this.ctx.createDynamicsCompressor();
      this.masterComp.threshold.value = -14;
      this.masterComp.knee.value = 18;
      this.masterComp.ratio.value = 5;
      this.masterComp.attack.value = 0.004;
      this.masterComp.release.value = 0.14;
      this.masterComp.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.muted ? 0.0001 : 0.92;
      this.sfxGain.connect(this.masterComp);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 2600;
      this.musicFilter.Q.value = 0.7;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.muted || this.musicMuted ? 0.0001 : 0.24;

      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.masterComp);

      this.createNoiseBuffer();
      this.startMusicScheduler();
      this.syncOutputGains();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        if (this.ctx) {
          this.nextNoteTime = Math.max(this.nextNoteTime, this.ctx.currentTime + 0.05);
          this.syncOutputGains();
        }
      }).catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.35);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private startMusicScheduler(): void {
    if (this.schedulerId !== null || typeof window === 'undefined') return;
    if (this.ctx) {
      this.nextNoteTime = this.ctx.currentTime + 0.08;
    }
    this.schedulerId = window.setInterval(() => this.tickMusicScheduler(), 45);
  }

  private tickMusicScheduler(): void {
    if (!this.ctx || !this.musicFilter || this.ctx.state !== 'running') return;
    if (this.muted || this.musicMuted) {
      this.nextNoteTime = this.ctx.currentTime + 0.1;
      return;
    }

    const lookahead = 0.16;
    const now = this.ctx.currentTime;
    if (this.nextNoteTime < now - 0.15) {
      this.nextNoteTime = now + 0.05;
    }

    while (this.nextNoteTime < now + lookahead) {
      const stepDur = this.scheduleMusicStep(this.stepIndex, this.nextNoteTime);
      this.nextNoteTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 64;
    }
  }

  private scheduleMusicStep(step: number, time: number): number {
    if (!this.ctx || !this.musicFilter) return 0.125;

    if (this.musicMode === 'combat') {
      // 138 BPM driving battle synth-action groove (16th note = ~0.1087s)
      const stepDur = 60 / 138 / 4;
      const bar = Math.floor(step / 16) % COMBAT_CHORDS.length;
      const s = step % 16;
      const chord = COMBAT_CHORDS[bar];

      // 1. Punchy Kick (4-on-floor + syncopated adrenaline kick at high intensity)
      if (s === 0 || s === 4 || s === 8 || s === 12 || (this.musicIntensity > 0.55 && (s === 10 || s === 14))) {
        this.schedKick(time, s % 4 === 0 ? 0.52 : 0.34);
      }

      // 2. Snappy Battle Snare on beats 2 & 4
      if (s === 4 || s === 12) {
        this.schedSnare(time, 0.28);
      }

      // 3. Driving Hi-Hats (off-beat 8ths baseline, full 16ths when intensity rises)
      if (s % 2 === 1 || (this.musicIntensity > 0.42 && s % 2 === 0)) {
        this.schedHat(time, s % 4 === 2 ? 0.13 : 0.075);
      }

      // 4. Driving 16th-note Bassline
      const bassNote = chord.bass[Math.floor(s / 2)];
      if (s % 2 === 0 || this.musicIntensity > 0.3) {
        const accent = s % 4 === 0 ? 0.24 : 0.16;
        this.schedBass(time, midiToFreq(bassNote), stepDur * 0.9, accent);
      }

      // 5. Shimmering Battle Arpeggio (8th notes, louder as intensity climbs)
      if (s % 2 === 0) {
        const arpMidi = chord.arp[s / 2];
        this.schedArp(time, midiToFreq(arpMidi), stepDur * 1.65, 0.085 + this.musicIntensity * 0.06, 'triangle');
      }

      // 6. Heroic Lead Synth Riff (kicks in with combat intensity / combos / boss)
      const leadMidi = COMBAT_LEAD_PATTERN[step % COMBAT_LEAD_PATTERN.length];
      if (leadMidi > 0 && (this.musicIntensity >= 0.22 || step % 32 < 16)) {
        const vol = 0.075 + this.musicIntensity * 0.085;
        this.schedLead(time, midiToFreq(leadMidi), stepDur * 1.9, vol);
        if (this.musicIntensity > 0.72) {
          this.schedArp(time, midiToFreq(leadMidi + 12), stepDur * 1.3, 0.05, 'sine');
        }
      }

      return stepDur;
    }

    // Lobby / Title / Paused / Gameover: 92 BPM atmospheric sanctuary theme
    const stepDur = 60 / 92 / 4;
    const bar = Math.floor(step / 16) % LOBBY_CHORDS.length;
    const s = step % 16;
    const chord = LOBBY_CHORDS[bar];

    // Warm sustained pad at start of each bar
    if (s === 0) {
      this.schedBass(time, midiToFreq(chord[0] - 12), stepDur * 14, 0.18);
      for (let i = 0; i < 3; i++) {
        this.schedPad(time, midiToFreq(chord[i]), stepDur * 15, 0.055);
      }
    }

    // Gentle celesta / fountain chime arpeggio
    if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14) {
      const note = chord[(s + bar) % chord.length] + (s >= 8 ? 12 : 0);
      this.schedArp(time, midiToFreq(note), stepDur * 2.8, 0.085, 'sine');
    }

    return stepDur;
  }

  private schedKick(time: number, vol: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.09);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

    osc.connect(g);
    g.connect(this.musicFilter);
    osc.start(time);
    osc.stop(time + 0.15);
  }

  private schedSnare(time: number, vol: number): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1900, time);
    filter.Q.value = 1.1;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    src.start(time);
    src.stop(time + 0.13);

    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(195, time);
    body.frequency.exponentialRampToValueAtTime(95, time + 0.07);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(vol * 0.55, time);
    bg.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    body.connect(bg);
    bg.connect(this.musicFilter);
    body.start(time);
    body.stop(time + 0.09);
  }

  private schedHat(time: number, vol: number): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6200, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    src.start(time);
    src.stop(time + 0.05);
  }

  private schedBass(time: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(720, time);
    filter.frequency.exponentialRampToValueAtTime(180, time + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    osc.start(time);
    osc.stop(time + dur + 0.015);
  }

  private schedArp(time: number, freq: number, dur: number, vol: number, type: OscillatorType): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(g);
    g.connect(this.musicFilter);
    osc.start(time);
    osc.stop(time + dur + 0.015);
  }

  private schedLead(time: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2800, time);
    filter.frequency.exponentialRampToValueAtTime(950, time + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private schedPad(time: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(g);
    g.connect(this.musicFilter);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private ensureReady(channel?: string, minGapSec = 0.028): { ctx: AudioContext; out: AudioNode } | null {
    if (this.muted) return null;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return null;
    if (channel) {
      const now = this.ctx.currentTime;
      const last = this.lastSfxTime[channel] ?? -1;
      if (now - last < minGapSec) return null;
      this.lastSfxTime[channel] = now;
    }
    return { ctx: this.ctx, out: this.sfxGain ?? this.ctx.destination };
  }

  public playSlash(chainIndex = 0): void {
    const ready = this.ensureReady('slash', 0.032);
    if (!ready || !this.noiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const pitchBoost = 1 + Math.min(4, chainIndex) * 0.14;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1050 * pitchBoost, now);
    filter.frequency.exponentialRampToValueAtTime(300 * pitchBoost, now + 0.14);
    filter.Q.value = 1.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(now);
    src.stop(now + 0.16);
  }

  public playHit(heavy = false, crit = false, combo = 0): void {
    const ready = this.ensureReady(heavy || crit ? 'hitHeavy' : 'hit', 0.026);
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    // Punchy low-mid meat impact
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 235, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 45 : 64, now + 0.11);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.28 : 0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(out);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.13);

    // Dopamine harmonic snap on crits or heavy hits (escalates up pentatonic scale with combo)
    if (crit || heavy) {
      const noteFreq = DOPAMINE_SCALE[Math.min(DOPAMINE_SCALE.length - 1, Math.floor(combo / 3))];
      const ping = ctx.createOscillator();
      ping.type = crit ? 'sine' : 'triangle';
      ping.frequency.setValueAtTime(crit ? noteFreq * 1.25 : noteFreq, now);
      ping.frequency.exponentialRampToValueAtTime(crit ? noteFreq * 1.5 : noteFreq * 1.12, now + 0.09);

      const pg = ctx.createGain();
      pg.gain.setValueAtTime(crit ? 0.16 : 0.1, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      ping.connect(pg);
      pg.connect(out);
      ping.onended = () => {
        ping.disconnect();
        pg.disconnect();
      };
      ping.start(now);
      ping.stop(now + 0.13);
    }
  }

  public playKill(combo = 0): void {
    const ready = this.ensureReady('kill', 0.032);
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const noteFreq = DOPAMINE_SCALE[Math.min(DOPAMINE_SCALE.length - 1, combo % DOPAMINE_SCALE.length)];
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(noteFreq, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(210, now + 0.2);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1800;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + 0.22);

    // Crisp crystalline confirm bell
    const chime = ctx.createOscillator();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(noteFreq, now + 0.02);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.11, now + 0.02);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    chime.connect(cg);
    cg.connect(out);
    chime.onended = () => {
      chime.disconnect();
      cg.disconnect();
    };
    chime.start(now + 0.02);
    chime.stop(now + 0.2);
  }

  public playRankUp(rankIndex: number): void {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const base = 523.25 * Math.pow(1.06, Math.min(8, rankIndex));
    [base, base * 1.25, base * 1.5].forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.13, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playPerfectDodge(): void {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    // Time-warp sub drop
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(240, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.24, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    sub.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + 0.32);

    // High crystalline shimmer
    [987.77, 1318.51].forEach((freq, idx) => {
      const t = now + idx * 0.05;
      const bell = ctx.createOscillator();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(freq, t);
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.14, t);
      bg.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      bell.connect(bg);
      bg.connect(out);
      bell.start(t);
      bell.stop(t + 0.28);
    });
  }

  public playOverdrive(): void {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    [293.66, 440, 587.33, 880].forEach((freq, idx) => {
      const t = now + idx * 0.035;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.28);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(2400, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
      osc.connect(f);
      f.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playPlayerHurt(): void {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.18);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 600;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playDash(): void {
    const ready = this.ensureReady();
    if (!ready || !this.noiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(550, now);
    filter.frequency.exponentialRampToValueAtTime(2100, now + 0.12);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + 0.15);
  }

  public playPickup(): void {
    const ready = this.ensureReady('pickup', 0.045);
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.045;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);

      osc.connect(gain);
      gain.connect(out);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(t);
      osc.stop(t + 0.15);
    });
  }

  public playLevelUp(): void {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const t = now + idx * 0.075;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.19, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38);

      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public playFinisher(): void {
    const ready = this.ensureReady();
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.3);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(200, now + 0.3);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.34);

    const chime = ctx.createOscillator();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(880, now);
    chime.frequency.exponentialRampToValueAtTime(1760, now + 0.11);
    const chimeGain = ctx.createGain();
    chimeGain.gain.setValueAtTime(0.14, now);
    chimeGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    chime.connect(chimeGain);
    chimeGain.connect(out);
    chime.start(now);
    chime.stop(now + 0.26);
  }

  public playMonsterSound(kind: ZombieKind): void {
    const ready = this.ensureReady(`monster_${kind}`, 0.12);
    if (!ready || !this.noiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    if (kind === 'shambler') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(118, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.35);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 350;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.4);
    } else if (kind === 'stalker') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2600, now);
      filter.frequency.exponentialRampToValueAtTime(4200, now + 0.12);
      filter.Q.value = 2.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.15, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      src.start(now);
      src.stop(now + 0.15);
    } else if (kind === 'bloat') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(85, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.32);
    } else if (kind === 'husk') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(650, now);
      filter.Q.value = 3.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      src.start(now);
      src.stop(now + 0.16);
    } else if (kind === 'shrieker') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.linearRampToValueAtTime(1760, now + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.26);
    } else {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(75, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + 0.55);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 450;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.35, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.6);
    }
  }

  public dispose(): void {
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterComp = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.noiseBuffer = null;
  }
}
