'use strict';
const { PlatformManager } = require('./PlatformManager');
const sdk = typeof wx !== 'undefined' ? wx : null;
const pm = new PlatformManager('wechat', sdk);
pm.initShare('积木小队：5×5自由拼装战车，0.25秒完美弹反炸碎巨型Boss！', './og-cover.jpg');
if (typeof globalThis !== 'undefined') {
  globalThis.__BLOCK_SQUAD_PLATFORM__ = pm;
}
// Boot web bundle when running in a DOM/WebGL-compatible runtime
if (typeof document !== 'undefined' && 'index-3eKNFwjF.js') {
  require('./assets/index-3eKNFwjF.js');
}
