/**
 * Cross-platform commercial bridge (Web / CrazyGames SDK v3 / WeChat / Douyin / Xiaohongshu / TapTap)
 * Strict 9.0+ reputation policy: ZERO forced interstitial ads; only 3 voluntary rewarded placements.
 */
export enum VoluntaryAdPlacement {
  REROLL_ROGUE_SKILL = 'ad_reroll_skill',
  REVIVE_REBUILD = 'ad_revive_tank',
  DOUBLE_BRICK_LOOT = 'ad_double_settle',
}

interface MiniGameRewardedAd {
  onClose(cb: (res?: { isEnded?: boolean }) => void): void;
  offClose(cb: (res?: { isEnded?: boolean }) => void): void;
  onError(cb: (err: unknown) => void): void;
  offError(cb: (err: unknown) => void): void;
  show(): Promise<void>;
  load(): Promise<void>;
}

interface CrazyGamesSDK {
  init?: () => Promise<void>;
  game?: {
    sdkGameLoadingStart?: () => void;
    sdkGameLoadingStop?: () => void;
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
  };
  ad?: {
    requestAd?: (
      type: 'midgame' | 'rewarded',
      callbacks: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (err: unknown) => void;
      }
    ) => void;
  };
}

class PlatformBridge {
  private _rewardedAd: MiniGameRewardedAd | null = null;
  private _cgReady = false;
  public readonly platformName: 'wechat' | 'douyin' | 'xiaohongshu' | 'crazygames' | 'web';

  constructor() {
    const g = (typeof globalThis !== 'undefined' ? globalThis : {}) as Record<string, Record<string, unknown> | undefined>;
    // The native package already owns its SDK bridge. Do not initialize any
    // browser ad placements while loading the native audio/battle code.
    const native = g.__BLOCK_SQUAD_PLATFORM__?.platform;
    if (native === 'wechat' || native === 'douyin' || native === 'xiaohongshu') {
      this.platformName = native;
      return;
    }
    if (g.tt && typeof g.tt.createRewardedVideoAd === 'function') {
      this.platformName = 'douyin';
      this._rewardedAd = (g.tt.createRewardedVideoAd as (opt: { adUnitId: string }) => MiniGameRewardedAd)({
        adUnitId: 'tt-block-squad-rewarded',
      });
    } else if (g.xhs && typeof g.xhs.createRewardedVideoAd === 'function') {
      this.platformName = 'xiaohongshu';
      this._rewardedAd = (g.xhs.createRewardedVideoAd as (opt: { adUnitId: string }) => MiniGameRewardedAd)({
        adUnitId: 'xhs-block-squad-rewarded',
      });
    } else if (g.wx && typeof g.wx.createRewardedVideoAd === 'function') {
      this.platformName = 'wechat';
      this._rewardedAd = (g.wx.createRewardedVideoAd as (opt: { adUnitId: string }) => MiniGameRewardedAd)({
        adUnitId: 'adunit-block-squad-rewarded',
      });
    } else if (g.CrazyGames && (g.CrazyGames as { SDK?: CrazyGamesSDK }).SDK) {
      this.platformName = 'crazygames';
      this._initCrazyGames();
    } else {
      this.platformName = 'web';
    }
  }

  private _getCrazySdk(): CrazyGamesSDK | null {
    const g = globalThis as unknown as { CrazyGames?: { SDK?: CrazyGamesSDK } };
    return g.CrazyGames?.SDK ?? null;
  }

  private async _initCrazyGames(): Promise<void> {
    const sdk = this._getCrazySdk();
    if (!sdk) return;
    try {
      await sdk.init?.();
      this._cgReady = true;
      sdk.game?.sdkGameLoadingStart?.();
      sdk.game?.sdkGameLoadingStop?.();
    } catch {
      this._cgReady = false;
    }
  }

  public notifyGameplayStart(): void {
    if (this._cgReady) {
      try {
        this._getCrazySdk()?.game?.gameplayStart?.();
      } catch {}
    }
  }

  public notifyGameplayStop(): void {
    if (this._cgReady) {
      try {
        this._getCrazySdk()?.game?.gameplayStop?.();
      } catch {}
    }
  }

  public notifyHappytime(): void {
    if (this._cgReady) {
      try {
        this._getCrazySdk()?.game?.happytime?.();
      } catch {}
    }
  }

  public vibrate(style: 'light' | 'medium' | 'heavy'): void {
    if (typeof globalThis === 'undefined') return;
    const g = globalThis as unknown as Record<string, { vibrateShort?: (o: { type: string }) => void } | undefined>;
    if (g.__BLOCK_SQUAD_PLATFORM__) {
      (g.__BLOCK_SQUAD_PLATFORM__ as { vibrateShort?(type: string):void }).vibrateShort?.(style);
      return;
    }
    if (g.wx?.vibrateShort) {
      g.wx.vibrateShort({ type: style });
      return;
    }
    if (g.tt?.vibrateShort) {
      g.tt.vibrateShort({ type: style });
      return;
    }
    if (g.xhs?.vibrateShort) {
      g.xhs.vibrateShort({ type: style });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const ms = style === 'heavy' ? 35 : style === 'medium' ? 18 : 8;
      try {
        navigator.vibrate(ms);
      } catch {
        // Ignore browser vibration restrictions
      }
    }
  }

  // The tour is already on its results screen. Never resume gameplay here,
  // nor grant local fallback credit in a browser without a rewarded provider.
  private tourAdPending = false;
  get tourAdAvailable(): boolean {
    return !this.tourAdPending && this._cgReady && typeof this._getCrazySdk()?.ad?.requestAd === 'function';
  }
  public watchTourReward(): Promise<boolean> {
    const ad = this._getCrazySdk()?.ad;
    if (!ad || !this.tourAdAvailable) return Promise.resolve(false);
    this.tourAdPending = true;
    return new Promise((resolve) => {
      let settled = false;
      const complete = (earned: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.tourAdPending = false;
        resolve(earned);
      };
      const timer = setTimeout(() => complete(false), 90000);
      try {
        ad.requestAd!('rewarded', {
          adFinished: () => complete(true),
          adError: () => complete(false),
        });
      } catch { complete(false); }
    });
  }

  public showVoluntaryReward(placement: VoluntaryAdPlacement): Promise<boolean> {
    // 1. CrazyGames SDK v3 Rewarded Ad
    const cgSdk = this._getCrazySdk();
    if (this._cgReady && cgSdk?.ad?.requestAd) {
      return new Promise((resolve) => {
        cgSdk.ad!.requestAd!('rewarded', {
          adStarted: () => {
            this.notifyGameplayStop();
          },
          adFinished: () => {
            this.notifyGameplayStart();
            resolve(true);
          },
          adError: () => {
            this.notifyGameplayStart();
            resolve(false);
          },
        });
      });
    }

    // 2. MiniGame (WeChat / Douyin / Xiaohongshu) Rewarded Video Ad
    if (!this._rewardedAd) {
      // Standard Web / GitHub Pages / itch.io / TapTap preview: grant voluntary supporter bonus cleanly
      void placement;
      return Promise.resolve(true);
    }
    const ad = this._rewardedAd;
    return new Promise((resolve) => {
      const onClose = (res?: { isEnded?: boolean }) => {
        ad.offClose(onClose);
        ad.offError(onError);
        resolve(!res || res.isEnded === true);
      };
      const onError = () => {
        ad.offClose(onClose);
        ad.offError(onError);
        resolve(false);
      };
      ad.offClose(onClose);
      ad.offError(onError);
      ad.onClose(onClose);
      ad.onError(onError);
      ad.show().catch(() => {
        ad.load().then(() => ad.show()).catch(onError);
      });
    });
  }

  public async copyText(text: string): Promise<boolean> {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export const platformBridge = new PlatformBridge();
