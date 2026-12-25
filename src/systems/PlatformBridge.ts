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
  private _crossPromoShown = false;
  public readonly platformName: 'wechat' | 'douyin' | 'xiaohongshu' | 'taptap' | 'crazygames' | 'web';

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
    } else if (g.tap && typeof g.tap.createRewardedVideoAd === 'function') {
      this.platformName = 'taptap';
      try {
        // TapTap H5 MUST NOT pass adUnitId (causes errCode 1001); pass orientation only.
        this._rewardedAd = (g.tap.createRewardedVideoAd as (opt: { orientation?: 'landscape' | 'portrait' }) => MiniGameRewardedAd)({
          orientation: 'landscape',
        });
      } catch {
        this._rewardedAd = null;
      }
      this._mountTapTapCrossPromo();
    } else if (g.CrazyGames && (g.CrazyGames as { SDK?: CrazyGamesSDK }).SDK) {
      this.platformName = 'crazygames';
      this._initCrazyGames();
    } else {
      this.platformName = 'web';
    }
  }

  public showCrossPromo(): Promise<boolean> {
    const g = (typeof globalThis !== 'undefined' ? globalThis : {}) as unknown as {
      tap?: { navigateToMiniProgram?: (o: { appIds: string[]; success?: () => void; fail?: (e: unknown) => void }) => void };
    };
    if (!g.tap || typeof g.tap.navigateToMiniProgram !== 'function' || this._crossPromoShown) {
      return Promise.resolve(false);
    }
    this._crossPromoShown = true;
    const appIds = ['tapmce9wjhgoxiqxyn', 'tapmcjnxnhaaiyutkg', 'tapmcc4liznk9wmwhe', 'tapmcuxdhukhavr724'];
    return new Promise((resolve) => {
      try {
        g.tap!.navigateToMiniProgram!({
          appIds,
          success: () => resolve(true),
          fail: (err: unknown) => {
            const e = err as { errno?: unknown; errMsg?: unknown } | undefined;
            if (Number(e?.errno) === -4 || String(e?.errMsg || '').includes('navigate times exceeded')) {
              this._crossPromoShown = true;
            }
            resolve(false);
          },
        });
      } catch {
        resolve(false);
      }
    });
  }

  private _mountTapTapCrossPromo(): void {
    const g = (typeof globalThis !== 'undefined' ? globalThis : {}) as unknown as {
      tap?: { navigateToMiniProgram?: unknown };
    };
    if (typeof document === 'undefined' || !g.tap || typeof g.tap.navigateToMiniProgram !== 'function') return;
    const mount = () => {
      if (document.getElementById('taptap-cross-promo-btn')) return;
      const btn = document.createElement('button');
      btn.id = 'taptap-cross-promo-btn';
      btn.type = 'button';
      btn.textContent = '更多好游';
      btn.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:50;padding:6px 12px;border-radius:999px;border:1px solid rgba(255,214,102,0.8);background:rgba(18,24,38,0.86);color:#ffe8a3;font:700 12px/1.2 sans-serif;cursor:pointer;';
      btn.onclick = () => { void this.showCrossPromo().then((ok) => { if (ok) btn.style.display = 'none'; }); };
      document.body?.appendChild(btn);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
    else mount();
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
      const activation = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
      if (activation && !activation.hasBeenActive) return;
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

    // 2. MiniGame (WeChat / Douyin / Xiaohongshu / TapTap H5) Rewarded Video Ad
    if (!this._rewardedAd) {
      if (this.platformName === 'taptap') return Promise.resolve(false);
      // Standard Web / GitHub Pages / itch.io preview: grant voluntary supporter bonus cleanly
      void placement;
      return Promise.resolve(true);
    }
    const ad = this._rewardedAd;
    const isTapTap = this.platformName === 'taptap';
    return new Promise((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        try { ad.offClose(onClose); } catch {}
        try { ad.offError(onError); } catch {}
        resolve(ok);
      };
      const onClose = (res?: { isEnded?: boolean }) => {
        finish(isTapTap ? Boolean(res && res.isEnded === true) : (!res || res.isEnded === true));
      };
      const onError = (err?: unknown) => {
        const e = err as { errCode?: unknown; errno?: unknown } | undefined;
        void Number(e && (e.errCode !== undefined ? e.errCode : e.errno));
        finish(false);
      };
      try { ad.offClose(onClose); } catch {}
      try { ad.offError(onError); } catch {}
      ad.onClose(onClose);
      ad.onError(onError);
      Promise.resolve(ad.show()).catch(() => {
        Promise.resolve(ad.load()).then(() => ad.show()).catch(onError);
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
