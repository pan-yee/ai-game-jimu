import { platformBridge } from '../systems/PlatformBridge';

export type BgmTrackId = 'lobby' | 'battle' | 'boss';
export type VoiceCueId = 'launch' | 'boss' | 'victory';

const BGM_PATHS: Record<BgmTrackId, string> = {
  lobby: './audio/bgm_lobby.mp3',
  battle: './audio/bgm_battle.mp3',
  boss: './audio/bgm_boss.mp3',
};

const VOICE_PATHS: Record<VoiceCueId, string> = {
  launch: './audio/vo_launch.mp3',
  boss: './audio/vo_boss.mp3',
  victory: './audio/vo_victory.mp3',
};

function createToyStudioImpulse(ctx: AudioContext): AudioBuffer | null {
  if (typeof ctx.createBuffer !== 'function') return null;
  const sr = ctx.sampleRate || 44100;
  const len = Math.floor(sr * 0.95);
  const ir = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      const env = Math.pow(1 - t, 2.85);
      const early = (i === Math.floor(sr * (0.014 + ch * 0.004)) || i === Math.floor(sr * (0.032 + ch * 0.005))) ? 0.3 : 0;
      const n = (Math.random() * 2 - 1) * env;
      lp += 0.32 * (n - lp);
      d[i] = (lp * 0.72 + early) * 0.6;
    }
  }
  return ir;
}

// A single second of motor and rolling noise, shared by every run. Integer
// cycles make the motor loop cleanly, even when its pitch changes on a jump.
function makeRallyMix(ctx: AudioContext, volume: number) {
  const output = ctx.createGain();
  output.gain.value = volume;
  // Feature-detect DynamicsCompressor & ConvolverNode so mock AudioContexts in tests connect cleanly.
  let compressor: DynamicsCompressorNode | undefined;
  let reverb: ConvolverNode | undefined;
  let reverbSend: GainNode | undefined;
  const master = typeof ctx.createDynamicsCompressor === 'function'
    ? (() => {
        compressor = ctx.createDynamicsCompressor();
        compressor.threshold.value = -10;
        compressor.knee.value = 12;
        compressor.ratio.value = 6;
        compressor.attack.value = 0.004;
        compressor.release.value = 0.14;
        compressor.connect(ctx.destination);
        return compressor;
      })()
    : ctx.destination;
  output.connect(master);
  if (typeof ctx.createConvolver === 'function') {
    try {
      const ir = createToyStudioImpulse(ctx);
      if (ir) {
        reverb = ctx.createConvolver();
        reverb.buffer = ir;
        reverbSend = ctx.createGain();
        reverbSend.gain.value = 0.18;
        output.connect(reverbSend);
        reverbSend.connect(reverb);
        reverb.connect(master);
      }
    } catch {
      reverb = undefined;
      reverbSend = undefined;
    }
  }
  const rate = 16000;
  const motor = ctx.createBuffer(1, rate, rate);
  const road = ctx.createBuffer(1, rate, rate);
  const drive = motor.getChannelData(0);
  const noise = road.getChannelData(0);
  let low = 0, high = 0;
  for (let i = 0; i < rate; i++) {
    const t = 2 * Math.PI * i / rate;
    const phase = 45 * t + 0.15 * Math.sin(5 * t) + 0.08 * Math.sin(11 * t);
    drive[i] = 0.23 * Math.sin(phase) + 0.44 * Math.sin(2 * phase) +
      0.22 * Math.sin(4 * phase) + 0.08 * Math.sin(7 * phase);
    const white = Math.random() * 2 - 1;
    high += 0.42 * (white - high);
    low += 0.08 * (high - low);
    noise[i] = (high - low) * Math.min(1, i / 80, (rate - 1 - i) / 80);
  }
  return { output, compressor, reverb, reverbSend, motor, road };
}

function startLoop(ctx: AudioContext, buffer: AudioBuffer, output: GainNode) {
  const source = ctx.createBufferSource();
  const level = ctx.createGain();
  source.buffer = buffer;
  source.loop = true;
  level.gain.value = 0;
  source.connect(level);
  level.connect(output);
  source.onended = () => {
    source.disconnect();
    level.disconnect();
  };
  source.start();
  return { source, gain: level.gain };
}

/**
 * Dual-layer Commercial Audio Engine:
 * 1) Real studio-grade Lyria 3.5 BGM tracks with smooth crossfading & low-HP danger pulse
 * 2) Zero-latency WebAudio ASMR Physical Brick SFX Synthesizer with +0.03 semitone pitch ramp
 */
export class AudioManager {
  private _ctx: AudioContext | null = null;
  private _bgmVolume = 0.42;
  private _sfxVolume = 0.72;
  private _currentTrack: BgmTrackId | null = null;
  private _bgmElements: Partial<Record<BgmTrackId, HTMLAudioElement>> = {};
  private _unlocked = false;
  private _rallyMix?: ReturnType<typeof makeRallyMix>;
  private _drive?: { motor: ReturnType<typeof startLoop>; road: ReturnType<typeof startLoop>; next: number };

  // ASMR brick pickup pitch chain (increments +0.03 per brick up to 24)
  private _pickupChain = 0;
  private _lastPickupMs = 0;
  private _lowHpMode = false;
  private _duckFactor = 1;
  private _duckTimer?: ReturnType<typeof setTimeout>;
  private _voiceElements: Partial<Record<VoiceCueId, HTMLAudioElement>> = {};
  private _activeVoice: HTMLAudioElement | null = null;
  private _lastVoiceMs = 0;

  // Mini-games play their music through the SDK, but use the same synthesizer
  // for the click, pickup pitch chain, suspension, boost and finish effects.
  public attachNativeSfx(context: AudioContext | null): void {
    if (context !== this._ctx) {
      this.stopDrive();
      this._rallyMix?.output.disconnect();
      this._rallyMix?.reverbSend?.disconnect();
      this._rallyMix?.reverb?.disconnect();
      this._rallyMix?.compressor?.disconnect();
      this._rallyMix = undefined;
    }
    this._ctx = context;
  }

  /** Play Gemini 3.8 Flash TTS highlight Chinese voiceover with automatic BGM ducking. */
  public playVoice(cue: VoiceCueId): void {
    if (this._sfxVolume <= 0.001 || this.rewardPaused || typeof Audio === 'undefined') return;
    const nowMs = Date.now();
    if (cue === 'launch' && nowMs - this._lastVoiceMs < 2800) return;
    this._lastVoiceMs = nowMs;
    this.duckBgm(2200, 0.28);
    try {
      let el = this._voiceElements[cue];
      if (!el) {
        el = new Audio(VOICE_PATHS[cue]);
        el.preload = 'auto';
        this._voiceElements[cue] = el;
      }
      if (this._activeVoice && this._activeVoice !== el && !this._activeVoice.paused) {
        this._activeVoice.pause();
        this._activeVoice.currentTime = 0;
      }
      el.volume = Math.min(1, this._sfxVolume * 1.18);
      el.currentTime = 0;
      this._activeVoice = el;
      el.play().catch(() => {});
    } catch {
      // ignore on headless / mini-game environments without HTMLAudioElement
    }
  }

  private _sfxDest(ctx: AudioContext): AudioNode {
    if (typeof ctx.createDynamicsCompressor === 'function') {
      return (this._rallyMix ??= makeRallyMix(ctx, this._sfxVolume)).output;
    }
    return ctx.destination;
  }

  /** Temporarily duck BGM during fanfares, castle smashes, or perfect parries. */
  public duckBgm(ms = 650, level = 0.42): void {
    this._duckFactor = Math.max(0.15, Math.min(1, level));
    if (this._currentTrack) {
      const el = this._bgmElements[this._currentTrack];
      if (el) el.volume = this._effectiveBgmVol();
    }
    if (this._duckTimer) clearTimeout(this._duckTimer);
    this._duckTimer = setTimeout(() => {
      this._duckFactor = 1;
      this._duckTimer = undefined;
      if (this._currentTrack) {
        const el = this._bgmElements[this._currentTrack];
        if (el) el.volume = this._effectiveBgmVol();
      }
    }, ms);
  }

  public unlock(): void {
    if (!this._ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        try {
          this._ctx = new AudioCtx();
        } catch {
          // Some embedded browsers expose a constructor but deny audio output.
        }
      }
    }
    if (this._ctx && this._ctx.state === 'suspended') {
      this._ctx.resume?.()?.catch?.(() => {});
    }
    if (!this._unlocked) {
      this._unlocked = true;
      if (this._currentTrack) {
        this._ensurePlay(this._currentTrack);
      }
    }
  }

  public setVolumes(bgm: number, sfx: number): void {
    this._bgmVolume = Math.max(0, Math.min(1, bgm));
    this._sfxVolume = Math.max(0, Math.min(1, sfx));
    if (this._rallyMix) {
      this._rallyMix.output.gain.value = this._sfxVolume;
      if (this._sfxVolume <= 0.001) this.stopDrive();
    }
    if (this._currentTrack) {
      const el = this._bgmElements[this._currentTrack];
      if (el) {
        el.volume = this._effectiveBgmVol();
      }
    }
  }

  public setLowHpTension(active: boolean): void {
    if (this._lowHpMode === active) return;
    this._lowHpMode = active;
    if (this._currentTrack) {
      const el = this._bgmElements[this._currentTrack];
      if (el) {
        el.volume = this._effectiveBgmVol();
        el.playbackRate = active ? 1.04 : 1.0;
      }
    }
  }

  private _effectiveBgmVol(): number {
    return this._bgmVolume * (this._lowHpMode ? 0.75 : 1.0) * this._duckFactor;
  }

  public playBgm(track: BgmTrackId): void {
    if (this._currentTrack === track) {
      if (this._unlocked) this._ensurePlay(track);
      return;
    }
    if (this._currentTrack) {
      const prev = this._bgmElements[this._currentTrack];
      if (prev) {
        prev.pause();
      }
    }
    this._currentTrack = track;
    if (this._unlocked) {
      this._ensurePlay(track);
    }
  }

  private rewardPaused = false;
  public pauseForReward(paused: boolean): void {
    this.rewardPaused = paused;
    if (!this._currentTrack) return;
    if (paused) this._bgmElements[this._currentTrack]?.pause();
    else if (this._unlocked) this._ensurePlay(this._currentTrack);
  }

  private _ensurePlay(track: BgmTrackId): void {
    if (this.rewardPaused) return;
    let el = this._bgmElements[track];
    if (!el) {
      el = new Audio(BGM_PATHS[track]);
      el.loop = true;
      el.preload = 'auto';
      this._bgmElements[track] = el;
    }
    el.volume = this._effectiveBgmVol();
    el.playbackRate = this._lowHpMode ? 1.04 : 1.0;
    if (el.paused) {
      el.play().catch(() => {});
    }
  }

  private get ctx(): AudioContext | null {
    if (!this._ctx || this._sfxVolume <= 0.001) return null;
    if (this._ctx.state === 'suspended') {
      this._ctx.resume?.()?.catch?.(() => {});
    }
    return this._ctx;
  }

  // Drive is updated from the render loop. Only user gestures should wake a
  // suspended context; use the audio clock to smooth and throttle changes.
  public updateDrive(speed: number, boost: boolean, air: number, sliding: number): void {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || this._sfxVolume <= 0.001 || speed < 0.1) {
      this.stopDrive();
      return;
    }
    const now = ctx.currentTime;
    if (this._drive && now < this._drive.next) return;
    const mix = this._rallyMix ??= makeRallyMix(ctx, this._sfxVolume);
    const loops = this._drive ??= {
      motor: startLoop(ctx, mix.motor, mix.output),
      road: startLoop(ctx, mix.road, mix.output),
      next: 0,
    };
    loops.next = now + 1 / 30;
    const pace = Math.min(1, speed / 18);
    const lift = Math.min(1, Math.max(0, air));
    const slide = Math.min(1, Math.abs(sliding)) * (1 - lift);
    const revs = 0.74 + pace * 0.91 + lift * 0.13 + (boost ? 0.15 : 0);
    loops.motor.source.playbackRate.setTargetAtTime(revs, now, 0.065);
    loops.motor.gain.setTargetAtTime((0.031 + 0.046 * pace) * (1 - lift * 0.6), now, 0.045);
    loops.road.source.playbackRate.setTargetAtTime(0.46 + 0.48 * pace + 0.4 * slide, now, 0.045);
    loops.road.gain.setTargetAtTime(0.042 * pace + 0.056 * slide + (boost ? 0.028 : 0), now, 0.03);
  }

  public stopDrive(): void {
    if (!this._drive || !this._ctx) return;
    const now = this._ctx.currentTime;
    for (const loop of [this._drive.motor, this._drive.road]) {
      loop.gain.setTargetAtTime(0, now, 0.008);
      loop.source.stop(now + 0.05);
    }
    this._drive = undefined;
  }

  public playRallyImpact(kind: 'land' | 'hit' | 'boost' | 'smash' | 'trick'): void {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || this._sfxVolume <= 0.001) return;
    const mix = this._rallyMix ??= makeRallyMix(ctx, this._sfxVolume);
    const now = ctx.currentTime;
    const tone = (delay: number, from: number, to: number, peak: number, seconds: number) => {
      const t = now + delay;
      const osc = ctx.createOscillator();
      const level = ctx.createGain();
      osc.type = kind === 'boost' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(peak, t + (kind === 'boost' ? 0.034 : 0.003));
      level.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
      osc.connect(level);
      level.connect(mix.output);
      osc.start(t);
      osc.stop(t + seconds);
    };
    switch (kind) {
      case 'land':
        tone(0, 186, 56, 0.25, 0.18);
        tone(0.032, 530, 186, 0.09, 0.075);
        break;
      case 'hit':
        tone(0, 290, 63, 0.31, 0.23);
        tone(0.006, 1380, 395, 0.12, 0.083);
        tone(0.084, 675, 223, 0.085, 0.14);
        break;
      case 'boost':
        tone(0, 166, 660, 0.14, 0.27);
        tone(0.068, 330, 990, 0.088, 0.29);
        break;
      case 'trick':
        tone(0, 330, 659, 0.11, 0.16);
        tone(0.075, 494, 988, 0.085, 0.19);
        tone(0.15, 1319, 1319, 0.075, 0.28);
        break;
      case 'smash':
        tone(0, 220, 48, 0.4, 0.43);
        for (const [i, hz] of [1170, 810, 1430, 610, 1010, 750].entries()) {
          tone(0.014 + i * 0.035 + i * i * 0.005, hz, hz * 0.41, 0.18 - i * 0.022, 0.093);
        }
        break;
    }
  }

  /** Subtle watch-chime when the fitting marker enters the Golden Zone. */
  public playGoldWindowCue(): void {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || this._sfxVolume <= 0.001) return;
    const dest = this._sfxDest(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const level = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1320, now);
    osc.frequency.exponentialRampToValueAtTime(1760, now + 0.07);
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(0.11 * this._sfxVolume, now + 0.006);
    level.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
    osc.connect(level);
    level.connect(dest);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  /** Airy sweep for aerial flips vs crisp tire chirp for ground drifts. */
  public playTrickLaunch(airborne: boolean): void {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || this._sfxVolume <= 0.001) return;
    const dest = this._sfxDest(ctx);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const level = ctx.createGain();
    osc.type = airborne ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(airborne ? 280 : 520, now);
    osc.frequency.exponentialRampToValueAtTime(airborne ? 940 : 340, now + 0.16);
    level.gain.setValueAtTime(0, now);
    level.gain.linearRampToValueAtTime(0.16 * this._sfxVolume, now + 0.012);
    level.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.connect(level);
    level.connect(dest);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  /** Ascending pentatonic chime per consecutive green gate passed. */
  public playGateStreak(count: number): void {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || this._sfxVolume <= 0.001) return;
    const dest = this._sfxDest(ctx);
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const base = notes[Math.min(notes.length - 1, Math.max(0, count - 1))];
    const now = ctx.currentTime;
    const plays = count >= 6 ? [base, base * 1.5, base * 2] : [base];
    plays.forEach((hz, i) => {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      const level = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      osc.frequency.exponentialRampToValueAtTime(hz * 1.02, t + 0.18);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime((0.15 / (i + 1)) * this._sfxVolume, t + 0.008);
      level.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(level);
      level.connect(dest);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  /** Joyous sparkling star ding when completing a bonus stage goal mid-race. */
  public playStarChime(): void {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || this._sfxVolume <= 0.001) return;
    const dest = this._sfxDest(ctx);
    const now = ctx.currentTime;
    [987.77, 1479.98].forEach((hz, i) => {
      const t = now + i * 0.06;
      const osc = ctx.createOscillator();
      const level = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(0.14 * this._sfxVolume, t + 0.005);
      level.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(level);
      level.connect(dest);
      osc.start(t);
      osc.stop(t + 0.29);
    });
  }

  /** Roaring twin-turbine ignition whoosh when Nitro Overdrive engages. */
  public playNitroIgnite(): void {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || this._sfxVolume <= 0.001) return;
    const dest = this._sfxDest(ctx);
    const now = ctx.currentTime;
    [
      { type: 'sawtooth' as OscillatorType, from: 135, to: 520, peak: 0.16, dur: 0.26, delay: 0 },
      { type: 'triangle' as OscillatorType, from: 270, to: 980, peak: 0.12, dur: 0.24, delay: 0.03 },
    ].forEach(({ type, from, to, peak, dur, delay }) => {
      const t = now + delay;
      const osc = ctx.createOscillator();
      const level = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, t);
      osc.frequency.exponentialRampToValueAtTime(to, t + dur);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(peak * this._sfxVolume, t + 0.02);
      level.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(level);
      level.connect(dest);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    });
  }

  /** Crisp twin brick-missile launch swoosh. */
  public playMissileLaunch(): void {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || this._sfxVolume <= 0.001) return;
    const dest = this._sfxDest(ctx);
    const now = ctx.currentTime;
    [0, 0.055].forEach((delay, idx) => {
      const t = now + delay;
      const osc = ctx.createOscillator();
      const level = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(760 + idx * 90, t);
      osc.frequency.exponentialRampToValueAtTime(190, t + 0.16);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(0.15 * this._sfxVolume, t + 0.01);
      level.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      osc.connect(level);
      level.connect(dest);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  /** Bright high-speed Doppler chime on Near-Miss swerve (+NITRO). */
  public playNearMiss(): void {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || this._sfxVolume <= 0.001) return;
    const dest = this._sfxDest(ctx);
    const now = ctx.currentTime;
    [880, 1318.5].forEach((hz, i) => {
      const t = now + i * 0.045;
      const osc = ctx.createOscillator();
      const level = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      osc.frequency.exponentialRampToValueAtTime(hz * 1.22, t + 0.12);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(0.13 * this._sfxVolume, t + 0.008);
      level.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      osc.connect(level);
      level.connect(dest);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  /** Heavy brick-shatter boom + triumph sting on Rival Takedown / Nitro Barrier Smash. */
  public playTakedown(): void {
    const ctx = this._ctx;
    if (!ctx || ctx.state !== 'running' || this._sfxVolume <= 0.001) return;
    const dest = this._sfxDest(ctx);
    const now = ctx.currentTime;
    const boom = ctx.createOscillator();
    const bg = ctx.createGain();
    boom.type = 'triangle';
    boom.frequency.setValueAtTime(240, now);
    boom.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    bg.gain.setValueAtTime(0, now);
    bg.gain.linearRampToValueAtTime(0.28 * this._sfxVolume, now + 0.008);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    boom.connect(bg);
    bg.connect(dest);
    boom.start(now);
    boom.stop(now + 0.31);
    [523.25, 783.99, 1046.5].forEach((hz, i) => {
      const t = now + 0.04 + i * 0.045;
      const osc = ctx.createOscillator();
      const level = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      level.gain.setValueAtTime(0, t);
      level.gain.linearRampToValueAtTime(0.13 * this._sfxVolume, t + 0.008);
      level.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      osc.connect(level);
      level.connect(dest);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  /** 1. Crisp ABS plastic brick pickup click with +0.03 semitone pitch ramp */
  public playBrickPickup(isGold = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const nowMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    // Deduplicate ultra-tight bursts so magnet sweeps stay crisp without clipping
    if (!isGold && nowMs - this._lastPickupMs < 18) return;
    if (nowMs - this._lastPickupMs > 460) {
      this._pickupChain = 0;
    } else {
      this._pickupChain = Math.min(24, this._pickupChain + 1);
    }
    this._lastPickupMs = nowMs;
    const pitch = (isGold ? 1.18 : 1.0) * (1 + this._pickupChain * 0.03);
    const now = ctx.currentTime;
    const dest = this._sfxDest(ctx);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGold ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(2800 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(950 * pitch, now + 0.038);
    gain.gain.setValueAtTime(0.24 * this._sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.044);
    osc.connect(gain);
    gain.connect(dest);
    osc.start(now);
    osc.stop(now + 0.048);

    if (isGold) {
      const shimmer = ctx.createOscillator();
      const sGain = ctx.createGain();
      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(1760 * pitch, now);
      shimmer.frequency.exponentialRampToValueAtTime(2640 * pitch, now + 0.09);
      sGain.gain.setValueAtTime(0.14 * this._sfxVolume, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      shimmer.connect(sGain);
      sGain.connect(dest);
      shimmer.start(now);
      shimmer.stop(now + 0.11);
    }
  }

  /** 2. Crisp Garage ABS brick snap-click */
  public playGarageSnap(removing = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(removing ? 1200 : 2400, now);
    osc.frequency.exponentialRampToValueAtTime(removing ? 420 : 1480, now + 0.045);
    gain.gain.setValueAtTime(0.32 * this._sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this._sfxDest(ctx));
    osc.start(now);
    osc.stop(now + 0.06);
    platformBridge.vibrate('light');
  }

  /** 3. Twin plasma cannon shot */
  public playPlasmaShot(heavy = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime(heavy ? 520 : 780, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 75 : 135, now + (heavy ? 0.17 : 0.11));
    gain.gain.setValueAtTime((heavy ? 0.22 : 0.14) * this._sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.18 : 0.12));
    osc.connect(gain);
    gain.connect(this._sfxDest(ctx));
    osc.start(now);
    osc.stop(now + 0.19);
  }

  /** 4. Prism laser beam zing */
  public playPrismLaser(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1650, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.16);
    gain.gain.setValueAtTime(0.16 * this._sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(gain);
    gain.connect(this._sfxDest(ctx));
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** 5. Hex shield deploy hum */
  public playShieldDeploy(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.14);
    gain.gain.setValueAtTime(0.24 * this._sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(this._sfxDest(ctx));
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /** 6. Golden 0.25s Perfect Parry crystal tuning fork ring (C6 + G6 + C7) */
  public playPerfectParry(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    this.duckBgm(500, 0.5);
    const now = ctx.currentTime;
    const freqs = [1046.5, 1567.98, 2093.0, 3135.96];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime((0.28 / (idx + 1)) * this._sfxVolume, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.58);
      osc.connect(gain);
      gain.connect(this._sfxDest(ctx));
      osc.start(now);
      osc.stop(now + 0.6);
    });
    platformBridge.vibrate('heavy');
  }

  /** 7. Crisp cascading plastic brick shatter explosion */
  public playBrickExplosion(scale: 'small' | 'medium' | 'boss' = 'medium'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    // Punchy low pop
    const punch = ctx.createOscillator();
    const pGain = ctx.createGain();
    punch.type = 'triangle';
    punch.frequency.setValueAtTime(scale === 'boss' ? 190 : 250, now);
    punch.frequency.exponentialRampToValueAtTime(42, now + (scale === 'boss' ? 0.42 : 0.18));
    pGain.gain.setValueAtTime((scale === 'boss' ? 0.42 : scale === 'medium' ? 0.26 : 0.18) * this._sfxVolume, now);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + (scale === 'boss' ? 0.45 : 0.2));
    punch.connect(pGain);
    pGain.connect(this._sfxDest(ctx));
    punch.start(now);
    punch.stop(now + 0.46);

    // ASMR plastic clatter bursts (3~7 micro clicks)
    const clicks = scale === 'boss' ? 8 : scale === 'medium' ? 4 : 2;
    const dest = this._sfxDest(ctx);
    for (let i = 0; i < clicks; i++) {
      const t = now + i * 0.028 + Math.random() * 0.015;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const base = 1800 + Math.random() * 1400;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.38, t + 0.032);
      g.gain.setValueAtTime(0.15 * this._sfxVolume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.036);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.04);
    }
    if (scale === 'boss') platformBridge.vibrate('heavy');
    else if (scale === 'medium') platformBridge.vibrate('medium');
  }

  /** 8. Spring pad boing */
  public playSpringBoing(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.22);
    g.gain.setValueAtTime(0.26 * this._sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this._sfxDest(ctx));
    osc.start(now);
    osc.stop(now + 0.27);
  }

  /** 9. Quantum teleporter warp */
  public playTeleportWarp(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(1680, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(580, now + 0.24);
    g.gain.setValueAtTime(0.24 * this._sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    osc.connect(g);
    g.connect(this._sfxDest(ctx));
    osc.start(now);
    osc.stop(now + 0.27);
  }

  /** 10. Boss alarm & part shatter */
  public playBossAlarm(): void {
    this.playVoice('boss');
    const ctx = this.ctx;
    if (!ctx) return;
    const dest = this._sfxDest(ctx);
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.28;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(440, t);
      osc.frequency.linearRampToValueAtTime(290, t + 0.22);
      g.gain.setValueAtTime(0.2 * this._sfxVolume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(g);
      g.connect(dest);
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  /** 11. Level-Up / Evolution / Legendary Chest F-major fanfare */
  public playFanfare(kind: 'levelup' | 'evolution' | 'chest' | 'victory'): void {
    if (kind === 'victory') this.playVoice('victory');
    const ctx = this.ctx;
    if (!ctx) return;
    this.duckBgm(850, 0.35);
    const now = ctx.currentTime;
    const notes =
      kind === 'levelup'
        ? [523.25, 659.25, 783.99, 1046.5]
        : [698.46, 880.0, 1046.5, 1318.51, 1396.91, 1760.0];
    const step = kind === 'levelup' ? 0.065 : 0.075;
    const dest = this._sfxDest(ctx);
    notes.forEach((freq, i) => {
      const start = now + i * step;
      const dur = i === notes.length - 1 ? 0.55 : 0.16;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.24 * this._sfxVolume, start);
      g.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  public playUiClick(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1450, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.03);
    g.gain.setValueAtTime(0.14 * this._sfxVolume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(g);
    g.connect(this._sfxDest(ctx));
    osc.start(now);
    osc.stop(now + 0.04);
  }
}

export const audioManager = new AudioManager();
