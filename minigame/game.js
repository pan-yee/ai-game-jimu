'use strict';
const { PlatformManager } = require('./PlatformManager');
const sdk = typeof wx !== 'undefined' ? wx : null;
const pm = new PlatformManager('wechat', sdk);
pm.initShare('积木小队 · 极速拼装！弹簧跳断桥，宽胎闯沙滩，你能跑出几条路线？', './og-cover.jpg');
if (typeof globalThis !== 'undefined') {
  globalThis.__BLOCK_SQUAD_PLATFORM__ = pm;
}
require('./rally.js').startMiniRally(pm);
