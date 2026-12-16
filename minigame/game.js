'use strict';
const { PlatformManager } = require('./PlatformManager');
const sdk = typeof wx !== 'undefined' ? wx : null;
const pm = new PlatformManager('wechat', sdk);
pm.initShare('积木小队 · 疯狂造车！拼装赛车冲破城堡，你能穿过六道绿门吗？', './og-cover.jpg');
if (typeof globalThis !== 'undefined') {
  globalThis.__BLOCK_SQUAD_PLATFORM__ = pm;
}
require('./rally.js').startMiniRally(pm);
