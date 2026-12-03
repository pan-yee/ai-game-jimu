'use strict';

/**
 * 统一小游戏平台适配层（参照《喵塔叠叠乐》全平台架构）
 * 支持微信 (wx)、抖音 (tt)、小红书 (xhs) 与标准 H5 浏览器。
 */
class PlatformManager {
  constructor(platformName, sdk) {
    this.platform = platformName || 'h5';
    this.sdk = sdk || null;
  }

  initShare(title, imageUrl) {
    if (!this.sdk) return;
    try {
      this.sdk.showShareMenu?.({
        withShareTicket: true,
        menus: ['shareAppMessage', 'shareTimeline'],
      });
      this.sdk.onShareAppMessage?.(() => ({
        title: title || '积木小队：5×5自由拼装战车，0.25秒完美弹反炸碎巨型Boss！',
        imageUrl: imageUrl || './og-cover.jpg',
      }));
    } catch (_) {
      // Ignore unsupported SDK methods
    }
  }

  vibrateShort(type = 'light') {
    try {
      this.sdk?.vibrateShort?.({ type });
    } catch (_) {}
  }

  createRewardedAd(adUnitId) {
    if (!this.sdk?.createRewardedVideoAd) return null;
    try {
      return this.sdk.createRewardedVideoAd({ adUnitId });
    } catch (_) {
      return null;
    }
  }

  getStorage(key) {
    try {
      return this.sdk?.getStorageSync ? this.sdk.getStorageSync(key) : null;
    } catch (_) {
      return null;
    }
  }

  setStorage(key, value) {
    try {
      this.sdk?.setStorageSync?.(key, value);
    } catch (_) {}
  }
}

module.exports = { PlatformManager };
