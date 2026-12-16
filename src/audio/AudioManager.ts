import { platformBridge } from '../systems/PlatformBridge';

export type BgmTrackId = 'lobby' | 'battle' | 'boss';

const BGM_PATHS: Record<BgmTrackId, string> = {
  lobby: './audio/bgm_lobby.mp3',
  battle: './audio/bgm_battle.mp3',
  boss: './audio/bgm_boss.mp3',
};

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

  // ASMR brick pickup pitch chain (increments +0.03 per brick up to 24)
  private _pickupChain = 0;
  private _lastPickupMs = 0;
  private _lowHpMode = false;

  // Mini-games play their music through the SDK, but use the same synthesizer
  // for the click, pickup pitch chain, suspension, boost and finish effects.
  public attachNativeSfx(context: AudioContext | null): void {
    this._ctx = context;
  }

  public unlock(): void {
    if (!this._ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this._ctx = new AudioCtx();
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
    return this._bgmVolume * (this._lowHpMode ? 0.75 : 1.0);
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

  private _ensurePlay(track: BgmTrackId): void {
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

  /** 1. Crisp ABS plastic brick pickup click with +0.03 semitone pitch ramp */
  public playBrickPickup(isGold = false): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const nowMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    if (nowMs - this._lastPickupMs > 460) {
      this._pickupChain = 0;
    } else {
      this._pickupChain = Math.min(24, this._pickupChain + 1);
    }
    this._lastPickupMs = nowMs;
    const pitch = (isGold ? 1.18 : 1.0) * (1 + this._pickupChain * 0.03);
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGold ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(2800 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(950 * pitch, now + 0.038);
    gain.gain.setValueAtTime(0.24 * this._sfxVolume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.044);
    osc.connect(gain);
    gain.connect(ctx.destination);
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
      sGain.connect(ctx.destination);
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
    gain.connect(ctx.destination);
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
    gain.connect(ctx.destination);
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
    gain.connect(ctx.destination);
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
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /** 6. Golden 0.25s Perfect Parry crystal tuning fork ring (C6 + G6 + C7) */
  public playPerfectParry(): void {
    const ctx = this.ctx;
    if (!ctx) return;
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
      gain.connect(ctx.destination);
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
    pGain.connect(ctx.destination);
    punch.start(now);
    punch.stop(now + 0.46);

    // ASMR plastic clatter bursts (3~7 micro clicks)
    const clicks = scale === 'boss' ? 8 : scale === 'medium' ? 4 : 2;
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
      g.connect(ctx.destination);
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
    g.connect(ctx.destination);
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
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);
  }

  /** 10. Boss alarm & part shatter */
  public playBossAlarm(): void {
    const ctx = this.ctx;
    if (!ctx) return;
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
      g.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  /** 11. Level-Up / Evolution / Legendary Chest F-major fanfare */
  public playFanfare(kind: 'levelup' | 'evolution' | 'chest' | 'victory'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes =
      kind === 'levelup'
        ? [523.25, 659.25, 783.99, 1046.5]
        : [698.46, 880.0, 1046.5, 1318.51, 1396.91, 1760.0];
    const step = kind === 'levelup' ? 0.065 : 0.075;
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
      g.connect(ctx.destination);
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
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }
}

export const audioManager = new AudioManager();
