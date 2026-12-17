// 100% procedural Web Audio API sound effects + adaptive background music (zero external audio dependencies)

import { ZombieKind } from './constants';
import { ElementType } from './loadout';

export type MusicMode = 'title' | 'lobby' | 'combat' | 'paused' | 'gameover';
export type MonsterSfxAction = 'spawn' | 'windup' | 'attack' | 'hurt' | 'death' | 'roar';

export const MAX_MONSTER_SFX_LAYERS = 4;
const MAX_MONSTER_AUDIBLE_DIST = 34;

export const MONSTER_ACTION_PRIORITY: Record<MonsterSfxAction, number> = {
  roar: 5,
  attack: 4,
  windup: 3,
  death: 2,
  hurt: 1,
  spawn: 1,
};

const MONSTER_ACTION_COOLDOWN: Record<MonsterSfxAction, number> = {
  roar: 0.35,
  attack: 0.11,
  windup: 0.18,
  death: 0.09,
  hurt: 0.12,
  spawn: 0.2,
};

interface ActiveMonsterVoice {
  endTime: number;
  kind: ZombieKind;
  action: MonsterSfxAction;
  priority: number;
}

/**
 * Pure fixed-capacity polyphony gate for monster SFX.
 * Caps simultaneous monster audio layers at `MAX_MONSTER_SFX_LAYERS` (4) and
 * drops incoming lower-priority cues whenever all 4 layers are occupied until a slot opens.
 */
export class MonsterVoiceLimiter {
  private readonly maxLayers: number;
  private readonly activeVoices: ActiveMonsterVoice[] = [];
  private readonly lastTriggerByKey = new Map<string, number>();

  constructor(maxLayers = MAX_MONSTER_SFX_LAYERS) {
    this.maxLayers = Math.max(1, Math.floor(maxLayers));
  }

  public prune(nowSec: number): void {
    for (let i = this.activeVoices.length - 1; i >= 0; i--) {
      if (this.activeVoices[i].endTime <= nowSec) {
        this.activeVoices.splice(i, 1);
      }
    }
  }

  public getActiveCount(nowSec?: number): number {
    if (typeof nowSec === 'number') {
      this.prune(nowSec);
    }
    return this.activeVoices.length;
  }

  public getMaxLayers(): number {
    return this.maxLayers;
  }

  public reset(): void {
    this.activeVoices.length = 0;
    this.lastTriggerByKey.clear();
  }

  public tryAcquire(
    nowSec: number,
    kind: ZombieKind,
    action: MonsterSfxAction,
    durationSec: number,
    distance = 6
  ): boolean {
    if (!Number.isFinite(nowSec) || !Number.isFinite(durationSec) || durationSec <= 0) {
      return false;
    }

    this.prune(nowSec);

    if (kind !== 'boss' && Number.isFinite(distance) && distance > MAX_MONSTER_AUDIBLE_DIST) {
      return false;
    }

    const key = `${kind}_${action}`;
    const minGap = MONSTER_ACTION_COOLDOWN[action] ?? 0.12;
    const prev = this.lastTriggerByKey.get(key);
    if (prev !== undefined && nowSec - prev < minGap) {
      return false;
    }

    // Strict 4-layer cap: drop incoming sounds cleanly until an active layer completes
    if (this.activeVoices.length >= this.maxLayers) {
      return false;
    }

    const priority = MONSTER_ACTION_PRIORITY[action] + (kind === 'boss' ? 2 : 0);
    this.activeVoices.push({
      endTime: nowSec + durationSec,
      kind,
      action,
      priority,
    });
    this.lastTriggerByKey.set(key, nowSec);
    return true;
  }
}

// MIDI note -> Hz
function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Combat theme chord roots (D minor: Dm - Bb - Gm - A7)
const COMBAT_CHORDS = [
  { root: 38, fifth: 45, bass: [38, 38, 50, 38, 38, 50, 45, 50], arp: [62, 65, 69, 74, 72, 69, 65, 62] }, // Dm
  { root: 34, fifth: 41, bass: [34, 34, 46, 34, 34, 46, 41, 46], arp: [58, 62, 65, 70, 69, 65, 62, 58] }, // Bb
  { root: 43, fifth: 50, bass: [43, 43, 55, 43, 43, 55, 50, 55], arp: [62, 67, 70, 74, 72, 70, 67, 62] }, // Gm
  { root: 45, fifth: 52, bass: [45, 45, 57, 45, 45, 57, 52, 57], arp: [61, 64, 69, 73, 76, 73, 69, 64] }, // A7
];

// Combat 4-bar heroic lead melody (64 16th-steps; -1 = rest)
const COMBAT_LEAD_PATTERN = [
  74, -1, 77, -1, 76, -1, 74, 72, 74, -1, -1, 77, 81, -1, 79, -1,
  77, -1, 74, -1, 72, -1, 70, 72, 74, -1, 76, -1, 73, -1, 69, -1,
  74, -1, 81, -1, 79, -1, 77, 76, 77, -1, 79, -1, 82, -1, 81, -1,
  79, -1, 77, 76, 74, -1, 73, -1, 76, -1, 79, -1, 81, -1, 76, -1,
];

// Title prelude chords (78 BPM: Dm9 - Bbmaj7 - Gm9 - A7sus4)
const TITLE_CHORDS = [
  [50, 57, 60, 64, 69], // Dm9
  [46, 53, 57, 60, 65], // Bbmaj7
  [43, 50, 53, 58, 62], // Gm9
  [45, 52, 57, 62, 64], // A7sus4
];
const TITLE_MOTIF = [74, -1, -1, 76, 77, -1, 81, -1, 79, -1, 74, -1, 72, -1, -1, -1];

// Kidapawan Park sanctuary chords (92 BPM: Am9 - Fmaj7 - Dm9 - E7sus4)
const LOBBY_CHORDS = [
  [57, 64, 67, 71, 76], // Am9
  [53, 60, 64, 69, 72], // Fmaj7
  [50, 57, 60, 64, 69], // Dm9
  [52, 59, 64, 69, 71], // E7sus4
];

// Game Over solemn descending cadence (66 BPM: Dm - C6 - Bbmaj7 - Asus4/A7)
const GAMEOVER_CHORDS = [
  [50, 57, 62, 65], // Dm
  [48, 55, 60, 64], // C
  [46, 53, 58, 62], // Bb
  [45, 52, 57, 61], // A
];

// Pentatonic dopamine hit chime pitches (D minor pentatonic across 2 octaves)
const DOPAMINE_SCALE = [587.33, 659.25, 698.46, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

function disconnectOnEnded(triggerNode: AudioScheduledSourceNode, nodes: AudioNode[]): void {
  triggerNode.onended = () => {
    for (let i = 0; i < nodes.length; i++) {
      try {
        nodes[i].disconnect();
      } catch {
        // Ignore already disconnected node
      }
    }
  };
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterComp: DynamicsCompressorNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;
  private musicEchoSend: GainNode | null = null;
  private musicEchoDelay: DelayNode | null = null;
  private musicEchoFilter: BiquadFilterNode | null = null;
  private musicEchoFeedback: GainNode | null = null;

  private muted = false;
  private musicMuted = false;
  private sfxVolume = 1;
  private musicVolume = 1;
  private noiseBuffer: AudioBuffer | null = null;

  private musicMode: MusicMode = 'title';
  private musicIntensity = 0.2; // 0..1 scales drum density & lead layers
  private bossActive = false;
  private schedulerId: number | null = null;
  private nextNoteTime = 0;
  private stepIndex = 0;
  private lastSfxTime: Record<string, number> = {};
  private readonly monsterLimiter = new MonsterVoiceLimiter(MAX_MONSTER_SFX_LAYERS);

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

  public getActiveMonsterLayerCount(): number {
    const now = this.ctx ? this.ctx.currentTime : 0;
    return this.monsterLimiter.getActiveCount(now);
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

  public setMusicState(mode: MusicMode, intensity = 0.25, bossActive = false): void {
    const modeChanged = this.musicMode !== mode;
    this.musicMode = mode;
    this.musicIntensity = Math.max(0, Math.min(1, intensity));
    this.bossActive = mode === 'combat' && bossActive;
    if (modeChanged && this.ctx) {
      this.stepIndex = 0;
      this.nextNoteTime = this.ctx.currentTime + 0.04;
    }
    this.syncOutputGains();
  }

  private syncOutputGains(): void {
    if (!this.ctx || !this.sfxGain || !this.musicGain || !this.musicFilter) return;
    const now = this.ctx.currentTime;
    const sfxTarget = this.muted || this.sfxVolume <= 0.001 ? 0.0001 : 0.94 * this.sfxVolume;
    this.sfxGain.gain.setTargetAtTime(sfxTarget, now, 0.03);

    let musicTarget = 0.24;
    let cutoff = 2400;
    if (this.muted || this.musicMuted || this.musicVolume <= 0.001) {
      musicTarget = 0.0001;
    } else if (this.musicMode === 'paused') {
      musicTarget = 0.08 * this.musicVolume;
      cutoff = 460;
    } else if (this.musicMode === 'gameover') {
      musicTarget = 0.16 * this.musicVolume;
      cutoff = 1150;
    } else if (this.musicMode === 'combat') {
      const bossBoost = this.bossActive ? 0.06 : 0;
      musicTarget = (0.33 + this.musicIntensity * 0.1 + bossBoost) * this.musicVolume;
      cutoff = 2500 + this.musicIntensity * 3400 + (this.bossActive ? 900 : 0);
    } else if (this.musicMode === 'title') {
      musicTarget = 0.22 * this.musicVolume;
      cutoff = 2050;
    } else {
      // lobby
      musicTarget = 0.23 * this.musicVolume;
      cutoff = 1950;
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
      this.masterComp.threshold.value = -13;
      this.masterComp.knee.value = 18;
      this.masterComp.ratio.value = 5.5;
      this.masterComp.attack.value = 0.003;
      this.masterComp.release.value = 0.14;
      this.masterComp.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.muted ? 0.0001 : 0.94;
      this.sfxGain.connect(this.masterComp);

      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 2600;
      this.musicFilter.Q.value = 0.7;

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.muted || this.musicMuted ? 0.0001 : 0.24;

      // Lightweight shared BGM echo bus (zero per-note delay allocation)
      this.musicEchoSend = this.ctx.createGain();
      this.musicEchoSend.gain.value = 0.24;
      this.musicEchoDelay = this.ctx.createDelay(0.5);
      this.musicEchoDelay.delayTime.value = 0.24;
      this.musicEchoFilter = this.ctx.createBiquadFilter();
      this.musicEchoFilter.type = 'lowpass';
      this.musicEchoFilter.frequency.value = 1650;
      this.musicEchoFeedback = this.ctx.createGain();
      this.musicEchoFeedback.gain.value = 0.28;

      this.musicEchoSend.connect(this.musicEchoDelay);
      this.musicEchoDelay.connect(this.musicEchoFilter);
      this.musicEchoFilter.connect(this.musicEchoFeedback);
      this.musicEchoFeedback.connect(this.musicEchoDelay);
      this.musicEchoFilter.connect(this.musicFilter);

      this.musicFilter.connect(this.musicGain);
      this.musicGain.connect(this.masterComp);

      this.createNoiseBuffer();
      this.startMusicScheduler();
      this.syncOutputGains();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx
        .resume()
        .then(() => {
          if (this.ctx) {
            this.nextNoteTime = Math.max(this.nextNoteTime, this.ctx.currentTime + 0.05);
            this.syncOutputGains();
          }
        })
        .catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * 0.45);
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
      const boss = this.bossActive;

      // 1. Punchy Kick (tight click + sub body, double-kick fills when boss is active)
      if (
        s === 0 ||
        s === 4 ||
        s === 8 ||
        s === 12 ||
        (this.musicIntensity > 0.55 && (s === 10 || s === 14)) ||
        (boss && (s === 3 || s === 15))
      ) {
        this.schedKick(time, s % 4 === 0 ? 0.55 : boss ? 0.42 : 0.34);
      }

      // 2. Snappy Battle Snare + bar-4 turnaround tom/snare fill
      if (s === 4 || s === 12) {
        this.schedSnare(time, 0.3);
      } else if (bar === 3 && (s === 14 || s === 15)) {
        this.schedSnare(time, s === 14 ? 0.2 : 0.27);
      }

      // 3. Driving Hi-Hats (open-hat accent on beat 4-and when energetic)
      if (s % 2 === 1 || (this.musicIntensity > 0.38 && s % 2 === 0)) {
        const isOpenAccent = s === 14 && (this.musicIntensity > 0.35 || boss);
        this.schedHat(time, isOpenAccent ? 0.15 : s % 4 === 2 ? 0.12 : 0.072, isOpenAccent);
      }

      // 4. Driving 16th-note Filtered Bassline
      const bassNote = chord.bass[Math.floor(s / 2)];
      if (s % 2 === 0 || this.musicIntensity > 0.28 || boss) {
        const accent = s % 4 === 0 ? 0.26 : 0.17;
        this.schedBass(time, midiToFreq(bassNote), stepDur * 0.9, accent, boss ? 960 : 760);
      }

      // 5. Reactive Boss Battle Brass Stab & Sub-Octave Pulse
      if (boss) {
        if (s === 0 || s === 6 || s === 12) {
          this.schedBossStab(time, midiToFreq(chord.root + 12), stepDur * 2.2, 0.11);
          this.schedBossStab(time, midiToFreq(chord.fifth + 12), stepDur * 2.0, 0.085);
        }
        if (s === 0 || s === 8) {
          this.schedPad(time, midiToFreq(chord.root - 12), stepDur * 7.5, 0.11);
        }
      }

      // 6. Shimmering Battle Arpeggio (with subtle ambient echo send)
      if (s % 2 === 0) {
        const arpMidi = chord.arp[s / 2];
        this.schedArp(
          time,
          midiToFreq(arpMidi),
          stepDur * 1.65,
          0.08 + this.musicIntensity * 0.06,
          'triangle',
          true
        );
      }

      // 7. Heroic 4-Bar Lead Synth Riff (octave harmony layer at high intensity / boss)
      const leadMidi = COMBAT_LEAD_PATTERN[step % COMBAT_LEAD_PATTERN.length];
      if (leadMidi > 0 && (this.musicIntensity >= 0.2 || boss || step % 32 < 16)) {
        const vol = 0.08 + this.musicIntensity * 0.08 + (boss ? 0.025 : 0);
        this.schedLead(time, midiToFreq(leadMidi), stepDur * 1.85, vol, true);
        if (this.musicIntensity > 0.68 || boss) {
          this.schedArp(time, midiToFreq(leadMidi + 12), stepDur * 1.35, 0.052, 'sine', true);
        }
      }

      return stepDur;
    }

    if (this.musicMode === 'title') {
      // Title Prelude: 78 BPM atmospheric twilight theme
      const stepDur = 60 / 78 / 4;
      const bar = Math.floor(step / 16) % TITLE_CHORDS.length;
      const s = step % 16;
      const chord = TITLE_CHORDS[bar];

      if (s === 0) {
        this.schedPad(time, midiToFreq(chord[0] - 12), stepDur * 15, 0.14);
        for (let i = 0; i < 4; i++) {
          this.schedPad(time, midiToFreq(chord[i]), stepDur * 15.5, 0.048);
        }
      }
      if (s % 4 === 0) {
        const arpNote = chord[(s / 4 + bar) % chord.length] + 12;
        this.schedArp(time, midiToFreq(arpNote), stepDur * 3.8, 0.065, 'sine', true);
      }
      const motif = TITLE_MOTIF[s];
      if (motif > 0 && bar % 2 === 1) {
        this.schedLead(time, midiToFreq(motif), stepDur * 3.2, 0.045, true);
      }
      return stepDur;
    }

    if (this.musicMode === 'gameover') {
      // Game Over: 66 BPM somber descending cadence
      const stepDur = 60 / 66 / 4;
      const bar = Math.floor(step / 16) % GAMEOVER_CHORDS.length;
      const s = step % 16;
      const chord = GAMEOVER_CHORDS[bar];

      if (s === 0) {
        this.schedPad(time, midiToFreq(chord[0] - 12), stepDur * 15, 0.13);
        for (let i = 0; i < chord.length; i++) {
          this.schedPad(time, midiToFreq(chord[i]), stepDur * 14.5, 0.042);
        }
      }
      if (s === 0 || s === 6 || s === 12) {
        const bell = chord[Math.max(0, chord.length - 1 - Math.floor(s / 6))] + 12;
        this.schedArp(time, midiToFreq(bell), stepDur * 4.5, 0.06, 'sine', true);
      }
      return stepDur;
    }

    if (this.musicMode === 'paused') {
      // Paused: soft warm underwater harmonic drone
      const stepDur = 60 / 80 / 4;
      const bar = Math.floor(step / 16) % LOBBY_CHORDS.length;
      const s = step % 16;
      const chord = LOBBY_CHORDS[bar];
      if (s === 0) {
        this.schedPad(time, midiToFreq(chord[0] - 12), stepDur * 15, 0.11);
        this.schedPad(time, midiToFreq(chord[1]), stepDur * 14, 0.05);
      }
      return stepDur;
    }

    // Lobby Sanctuary: 92 BPM serene Kidapawan Park Fountain theme
    const stepDur = 60 / 92 / 4;
    const bar = Math.floor(step / 16) % LOBBY_CHORDS.length;
    const s = step % 16;
    const chord = LOBBY_CHORDS[bar];

    if (s === 0) {
      this.schedBass(time, midiToFreq(chord[0] - 12), stepDur * 14, 0.16, 480);
      for (let i = 0; i < 4; i++) {
        this.schedPad(time, midiToFreq(chord[i]), stepDur * 15, 0.048);
      }
    }

    // Gentle fountain water-harp plucks
    if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14) {
      const note = chord[(s + bar) % chord.length] + (s >= 8 ? 12 : 0);
      this.schedArp(time, midiToFreq(note), stepDur * 2.9, 0.075, 'sine', true);
    }
    if ((bar === 1 || bar === 3) && (s === 2 || s === 10)) {
      this.schedArp(time, midiToFreq(chord[3] + 12), stepDur * 3.4, 0.048, 'triangle', true);
    }

    return stepDur;
  }

  private schedKick(time: number, vol: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, time);
    osc.frequency.exponentialRampToValueAtTime(40, time + 0.095);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.15);

    osc.connect(g);
    g.connect(this.musicFilter);
    disconnectOnEnded(osc, [osc, g]);
    osc.start(time);
    osc.stop(time + 0.16);
  }

  private schedSnare(time: number, vol: number): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2050, time);
    filter.Q.value = 1.05;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.13);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    disconnectOnEnded(src, [src, filter, g]);
    src.start(time);
    src.stop(time + 0.14);

    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(205, time);
    body.frequency.exponentialRampToValueAtTime(92, time + 0.075);
    const bg = this.ctx.createGain();
    bg.gain.setValueAtTime(vol * 0.56, time);
    bg.gain.exponentialRampToValueAtTime(0.001, time + 0.085);
    body.connect(bg);
    bg.connect(this.musicFilter);
    disconnectOnEnded(body, [body, bg]);
    body.start(time);
    body.stop(time + 0.095);
  }

  private schedHat(time: number, vol: number, open = false): void {
    if (!this.ctx || !this.musicFilter || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(open ? 5400 : 6500, time);

    const dur = open ? 0.11 : 0.045;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    disconnectOnEnded(src, [src, filter, g]);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private schedBass(time: number, freq: number, dur: number, vol: number, startCutoff = 760): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(startCutoff, time);
    filter.frequency.exponentialRampToValueAtTime(160, time + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    disconnectOnEnded(osc, [osc, filter, g]);
    osc.start(time);
    osc.stop(time + dur + 0.015);
  }

  private schedBossStab(time: number, freq: number, dur: number, vol: number): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1950, time);
    filter.frequency.exponentialRampToValueAtTime(520, time + dur);
    filter.Q.value = 1.6;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    disconnectOnEnded(osc, [osc, filter, g]);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private schedArp(
    time: number,
    freq: number,
    dur: number,
    vol: number,
    type: OscillatorType,
    sendEcho = false
  ): void {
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
    if (sendEcho && this.musicEchoSend) {
      g.connect(this.musicEchoSend);
    }
    disconnectOnEnded(osc, [osc, g]);
    osc.start(time);
    osc.stop(time + dur + 0.015);
  }

  private schedLead(time: number, freq: number, dur: number, vol: number, sendEcho = false): void {
    if (!this.ctx || !this.musicFilter) return;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2900, time);
    filter.frequency.exponentialRampToValueAtTime(920, time + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(g);
    g.connect(this.musicFilter);
    if (sendEcho && this.musicEchoSend) {
      g.connect(this.musicEchoSend);
    }
    disconnectOnEnded(osc, [osc, filter, g]);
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
    g.gain.linearRampToValueAtTime(vol, time + 0.32);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(g);
    g.connect(this.musicFilter);
    disconnectOnEnded(osc, [osc, g]);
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

  private addElementAccent(
    ctx: AudioContext,
    out: AudioNode,
    now: number,
    element: ElementType,
    strength = 1.0
  ): void {
    const s = Math.max(0.3, Math.min(1.5, strength));
    if (element === 'pyro') {
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(620, now);
      f.frequency.exponentialRampToValueAtTime(1950, now + 0.14);
      f.Q.value = 1.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11 * s, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(f);
      f.connect(g);
      g.connect(out);
      disconnectOnEnded(src, [src, f, g]);
      src.start(now);
      src.stop(now + 0.17);
    } else if (element === 'hydro') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.16);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09 * s, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, g]);
      osc.start(now);
      osc.stop(now + 0.18);
    } else if (element === 'anemo') {
      if (!this.noiseBuffer) return;
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.setValueAtTime(1350, now);
      f.frequency.exponentialRampToValueAtTime(3100, now + 0.15);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.095 * s, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(f);
      f.connect(g);
      g.connect(out);
      disconnectOnEnded(src, [src, f, g]);
      src.start(now);
      src.stop(now + 0.17);
    } else if (element === 'electro') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(2150, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.065);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1800;
      f.Q.value = 2.4;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.1 * s, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(f);
      f.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, f, g]);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (element === 'cryo') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1760, now);
      osc.frequency.exponentialRampToValueAtTime(2637, now + 0.12);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.085 * s, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, g]);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (element === 'geo') {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(125, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.15);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16 * s, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, g]);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      // dendro
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(490, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.11);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09 * s, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, g]);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  public playSlash(chainIndex = 0, element?: ElementType): void {
    const ready = this.ensureReady('slash', 0.032);
    if (!ready || !this.noiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;
    const pitchBoost = 1 + Math.min(4, chainIndex) * 0.14;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1120 * pitchBoost, now);
    filter.frequency.exponentialRampToValueAtTime(310 * pitchBoost, now + 0.14);
    filter.Q.value = 1.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.21, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    disconnectOnEnded(src, [src, filter, gain]);
    src.start(now);
    src.stop(now + 0.16);

    if (element) {
      this.addElementAccent(ctx, out, now, element, 0.72);
    }
  }

  public playSkillCast(element?: ElementType, isBurst = false): void {
    const ready = this.ensureReady(isBurst ? 'burst' : 'skill', 0.06);
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = isBurst ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isBurst ? 220 : 330, now);
    osc.frequency.exponentialRampToValueAtTime(isBurst ? 660 : 520, now + (isBurst ? 0.22 : 0.14));

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(isBurst ? 2600 : 1800, now);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(isBurst ? 0.22 : 0.15, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + (isBurst ? 0.28 : 0.18));

    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    disconnectOnEnded(osc, [osc, filter, g]);
    osc.start(now);
    osc.stop(now + (isBurst ? 0.3 : 0.19));

    if (element) {
      this.addElementAccent(ctx, out, now + 0.015, element, isBurst ? 1.35 : 1.0);
    }
  }

  public playHit(heavy = false, crit = false, combo = 0, element?: ElementType): void {
    const ready = this.ensureReady(heavy || crit ? 'hitHeavy' : 'hit', 0.026);
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    // Punchy low-mid meat impact
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 195 : 240, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 44 : 64, now + 0.11);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.29 : 0.21, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.125);

    osc.connect(gain);
    gain.connect(out);
    disconnectOnEnded(osc, [osc, gain]);
    osc.start(now);
    osc.stop(now + 0.13);

    // Dopamine harmonic snap on crits or heavy hits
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
      disconnectOnEnded(ping, [ping, pg]);
      ping.start(now);
      ping.stop(now + 0.13);
    }

    if (element && (heavy || crit)) {
      this.addElementAccent(ctx, out, now, element, crit ? 0.95 : 0.65);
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
    filter.frequency.value = 1850;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    disconnectOnEnded(osc, [osc, filter, gain]);
    osc.start(now);
    osc.stop(now + 0.22);

    const chime = ctx.createOscillator();
    chime.type = 'sine';
    chime.frequency.setValueAtTime(noteFreq, now + 0.02);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.11, now + 0.02);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    chime.connect(cg);
    cg.connect(out);
    disconnectOnEnded(chime, [chime, cg]);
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
      disconnectOnEnded(osc, [osc, g]);
      osc.start(t);
      osc.stop(t + 0.22);
    });
  }

  public playPerfectDodge(): void {
    const ready = this.ensureReady('pdodge', 0.1);
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(240, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.24, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    sub.connect(sg);
    sg.connect(out);
    disconnectOnEnded(sub, [sub, sg]);
    sub.start(now);
    sub.stop(now + 0.32);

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
      disconnectOnEnded(bell, [bell, bg]);
      bell.start(t);
      bell.stop(t + 0.28);
    });
  }

  public playOverdrive(): void {
    const ready = this.ensureReady('overdrive', 0.15);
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
      disconnectOnEnded(osc, [osc, f, g]);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playPlayerHurt(): void {
    const ready = this.ensureReady('playerHurt', 0.08);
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
    disconnectOnEnded(osc, [osc, filter, gain]);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public playDash(): void {
    const ready = this.ensureReady('dash', 0.06);
    if (!ready || !this.noiseBuffer) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(580, now);
    filter.frequency.exponentialRampToValueAtTime(2200, now + 0.12);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    disconnectOnEnded(src, [src, filter, gain]);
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
      disconnectOnEnded(osc, [osc, gain]);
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
      disconnectOnEnded(osc, [osc, gain]);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  public playFinisher(element?: ElementType): void {
    const ready = this.ensureReady('finisher', 0.08);
    if (!ready) return;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(155, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.3);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1500, now);
    filter.frequency.exponentialRampToValueAtTime(200, now + 0.3);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    disconnectOnEnded(osc, [osc, filter, gain]);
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
    disconnectOnEnded(chime, [chime, chimeGain]);
    chime.start(now);
    chime.stop(now + 0.26);

    if (element) {
      this.addElementAccent(ctx, out, now, element, 1.25);
    }
  }

  /**
   * Plays action-specific monster SFX modulated by distance and strictly capped at
   * `MAX_MONSTER_SFX_LAYERS` (4) simultaneous active layers.
   */
  public playMonsterSound(
    kind: ZombieKind,
    action: MonsterSfxAction = 'spawn',
    distance = 6
  ): boolean {
    const ready = this.ensureReady();
    if (!ready || !this.noiseBuffer) return false;
    const { ctx, out } = ready;
    const now = ctx.currentTime;

    const estDur =
      action === 'roar'
        ? 0.56
        : kind === 'boss'
        ? 0.45
        : action === 'attack'
        ? 0.26
        : action === 'windup'
        ? 0.22
        : action === 'death'
        ? 0.28
        : action === 'hurt'
        ? 0.13
        : 0.25;

    if (!this.monsterLimiter.tryAcquire(now, kind, action, estDur, distance)) {
      return false;
    }

    const distAtten =
      kind === 'boss'
        ? Math.max(0.35, Math.min(1, 1 - Math.max(0, distance - 8) / 40))
        : Math.max(0.16, Math.min(1, 1 - Math.max(0, distance - 4) / 28));

    if (action === 'hurt') {
      // Short wet/armored impact grunt tailored by archetype
      const isArmored = kind === 'husk' || kind === 'boss';
      const osc = ctx.createOscillator();
      osc.type = isArmored ? 'square' : 'triangle';
      const startFreq = kind === 'stalker' ? 420 : kind === 'shrieker' ? 680 : isArmored ? 150 : 190;
      osc.frequency.setValueAtTime(startFreq, now);
      osc.frequency.exponentialRampToValueAtTime(startFreq * 0.42, now + 0.11);

      const filter = ctx.createBiquadFilter();
      filter.type = isArmored ? 'bandpass' : 'lowpass';
      filter.frequency.value = isArmored ? 620 : 720;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.15 * distAtten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, filter, g]);
      osc.start(now);
      osc.stop(now + 0.13);
      return true;
    }

    if (action === 'death') {
      if (kind === 'bloat') {
        // Corrosive rupture splat + sub pop
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.25);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.28 * distAtten, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
        osc.connect(g);
        g.connect(out);
        disconnectOnEnded(osc, [osc, g]);
        osc.start(now);
        osc.stop(now + 0.28);

        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.setValueAtTime(920, now);
        f.frequency.exponentialRampToValueAtTime(280, now + 0.22);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.16 * distAtten, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        src.connect(f);
        f.connect(ng);
        ng.connect(out);
        disconnectOnEnded(src, [src, f, ng]);
        src.start(now);
        src.stop(now + 0.25);
        return true;
      }

      const osc = ctx.createOscillator();
      osc.type = kind === 'shrieker' || kind === 'stalker' ? 'sawtooth' : 'triangle';
      const f0 = kind === 'boss' ? 120 : kind === 'shrieker' ? 760 : kind === 'stalker' ? 460 : 165;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, f0 * 0.25), now + 0.26);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = kind === 'boss' ? 520 : 880;
      const g = ctx.createGain();
      g.gain.setValueAtTime((kind === 'boss' ? 0.34 : 0.18) * distAtten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, filter, g]);
      osc.start(now);
      osc.stop(now + 0.29);
      return true;
    }

    if (action === 'windup') {
      // Clear rising telegraph cue so player hears incoming threats
      const isRanged = kind === 'bloat' || kind === 'shrieker';
      const osc = ctx.createOscillator();
      osc.type = isRanged ? 'sine' : 'sawtooth';
      const f0 = kind === 'stalker' ? 540 : kind === 'shrieker' ? 620 : kind === 'bloat' ? 130 : 110;
      const f1 = kind === 'stalker' ? 1280 : kind === 'shrieker' ? 1380 : kind === 'bloat' ? 290 : 240;
      osc.frequency.setValueAtTime(f0, now);
      osc.frequency.exponentialRampToValueAtTime(f1, now + 0.2);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = kind === 'boss' ? 480 : 1150;
      filter.Q.value = 1.6;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime((kind === 'boss' ? 0.22 : 0.15) * distAtten, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.21);

      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, filter, g]);
      osc.start(now);
      osc.stop(now + 0.22);
      return true;
    }

    // Spawn / Attack / Boss Roar archetype synthesis
    if (kind === 'shambler') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(action === 'attack' ? 145 : 115, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.26);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = action === 'attack' ? 440 : 340;
      filter.Q.value = 1.8;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.18 * distAtten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, filter, g]);
      osc.start(now);
      osc.stop(now + 0.28);
    } else if (kind === 'stalker') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(action === 'attack' ? 3200 : 2500, now);
      filter.frequency.exponentialRampToValueAtTime(1400, now + 0.16);
      filter.Q.value = 2.6;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.16 * distAtten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      disconnectOnEnded(src, [src, filter, g]);
      src.start(now);
      src.stop(now + 0.18);
    } else if (kind === 'bloat') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(action === 'attack' ? 160 : 92, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.24);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.24 * distAtten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, g]);
      osc.start(now);
      osc.stop(now + 0.27);
    } else if (kind === 'husk') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(action === 'attack' ? 420 : 650, now);
      filter.Q.value = 3.0;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22 * distAtten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      disconnectOnEnded(src, [src, filter, g]);
      src.start(now);
      src.stop(now + 0.19);

      if (action === 'attack') {
        const thud = ctx.createOscillator();
        thud.type = 'sine';
        thud.frequency.setValueAtTime(110, now);
        thud.frequency.exponentialRampToValueAtTime(34, now + 0.22);
        const tg = ctx.createGain();
        tg.gain.setValueAtTime(0.24 * distAtten, now);
        tg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        thud.connect(tg);
        tg.connect(out);
        disconnectOnEnded(thud, [thud, tg]);
        thud.start(now);
        thud.stop(now + 0.25);
      }
    } else if (kind === 'shrieker') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(action === 'attack' ? 980 : 820, now);
      osc.frequency.linearRampToValueAtTime(action === 'attack' ? 1860 : 1480, now + 0.21);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 1600;
      f.Q.value = 2.1;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14 * distAtten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.connect(f);
      f.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, f, g]);
      osc.start(now);
      osc.stop(now + 0.24);
    } else {
      // Boss roar / heavy slam / spawn
      const dur = action === 'roar' ? 0.54 : 0.42;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(action === 'roar' ? 88 : 102, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + dur);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(640, now);
      filter.frequency.exponentialRampToValueAtTime(210, now + dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.36 * distAtten, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur + 0.02);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      disconnectOnEnded(osc, [osc, filter, g]);
      osc.start(now);
      osc.stop(now + dur + 0.03);
    }

    return true;
  }

  public dispose(): void {
    if (this.schedulerId !== null) {
      clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    this.monsterLimiter.reset();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterComp = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.musicFilter = null;
    this.musicEchoSend = null;
    this.musicEchoDelay = null;
    this.musicEchoFilter = null;
    this.musicEchoFeedback = null;
    this.noiseBuffer = null;
  }
}
