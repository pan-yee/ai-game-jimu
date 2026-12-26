// 真实 PNG 精灵图集加载器（由原版 cars/fleet/track/vertical.webp 无损转换，单边 <= 2048px）

const baseAssets = {
  cars: null,
  track: null,
  vertical: null,
  fleet0: null,
  fleet1: null,
};

const loading = Object.create(null);
const listeners = new Set();

function notify() {
  for (const fn of listeners) {
    try {
      fn();
    } catch (_) {}
  }
}

function loadImage(key, src) {
  if (baseAssets[key]) return Promise.resolve(baseAssets[key]);
  if (loading[key]) return loading[key];
  loading[key] = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      baseAssets[key] = img;
      notify();
      resolve(img);
    };
    img.onerror = () => {
      loading[key] = null;
      resolve(null);
    };
    img.src = src;
  });
  return loading[key];
}

export function onAtlasReady(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function preloadBaseAtlases() {
  loadImage('track', 'atlas/track.png');
  loadImage('cars', 'atlas/cars.png');
  loadImage('vertical', 'atlas/vertical.png');
}

export function preloadDetailAtlases() {
  preloadBaseAtlases();
  return Promise.all([
    loadImage('fleet0', 'detail/assets/fleet_0.png'),
    loadImage('fleet1', 'detail/assets/fleet_1.png'),
  ]);
}

export function getAtlases() {
  return baseAssets;
}
