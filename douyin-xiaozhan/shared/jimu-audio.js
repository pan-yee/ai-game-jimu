// 预制 44.1 kHz MP3 音频管理器（无运行时音频合成、无直接写入 currentTime、无自绘静音按钮）
// 遵守容器规范：Feed 可见即尝试播放 BGM，切后台或音频中断时暂停，回前台自动恢复。

const BGM_SRC = {
  lobby: 'audio/bgm_lobby.mp3',
  battle: 'audio/bgm_battle.mp3',
  boss: 'audio/bgm_boss.mp3',
};

const SFX_SRC = {
  click: 'audio/sfx_click.mp3',
  snap: 'audio/sfx_snap.mp3',
  brick: 'audio/sfx_brick.mp3',
  bank: 'audio/sfx_bank.mp3',
  spring: 'audio/sfx_spring.mp3',
  boost: 'audio/sfx_boost.mp3',
  trick: 'audio/sfx_trick.mp3',
  land: 'audio/sfx_land.mp3',
  hit: 'audio/sfx_hit.mp3',
  smash: 'audio/sfx_smash.mp3',
  victory: 'audio/sfx_victory.mp3',
  nitro: 'audio/sfx_nitro.mp3',
  missile: 'audio/sfx_missile.mp3',
  nearmiss: 'audio/sfx_nearmiss.mp3',
  takedown: 'audio/sfx_takedown.mp3',
};

const SFX_MIN_GAP_MS = {
  brick: 45,
  bank: 65,
  click: 35,
  snap: 45,
  nearmiss: 90,
  nitro: 160,
  missile: 120,
  takedown: 100,
};

export function createJimuAudio() {
  let visible = false;
  let interrupted = false;
  let desiredTrack = 'lobby';
  let activeTrack = '';
  const bgmMap = Object.create(null);
  const sfxPools = Object.create(null);
  const sfxCursor = Object.create(null);
  const sfxLastAt = Object.create(null);
  let duckUntil = 0;

  function bgmVolume() {
    return performance.now() < duckUntil ? 0.2 : 0.42;
  }

  function getBgm(track) {
    const src = BGM_SRC[track] || BGM_SRC.lobby;
    if (!bgmMap[track]) {
      const el = new Audio(src);
      el.loop = true;
      el.volume = bgmVolume();
      bgmMap[track] = el;
    }
    return bgmMap[track];
  }

  function pauseAllBgm() {
    for (const key of Object.keys(bgmMap)) {
      try {
        bgmMap[key].pause();
      } catch (_) {}
    }
  }

  function syncBgm() {
    if (!visible || interrupted) {
      pauseAllBgm();
      return;
    }
    const target = desiredTrack || 'lobby';
    if (activeTrack && activeTrack !== target && bgmMap[activeTrack]) {
      try {
        bgmMap[activeTrack].pause();
      } catch (_) {}
    }
    activeTrack = target;
    const el = getBgm(target);
    el.volume = bgmVolume();
    try {
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }

  function setTrack(track) {
    const next = BGM_SRC[track] ? track : 'lobby';
    desiredTrack = next;
    syncBgm();
  }

  function setVisible(isVisible) {
    visible = !!isVisible;
    syncBgm();
  }

  function unlock() {
    syncBgm();
  }

  function duck(ms = 650) {
    duckUntil = Math.max(duckUntil, performance.now() + ms);
    if (activeTrack && bgmMap[activeTrack]) {
      bgmMap[activeTrack].volume = bgmVolume();
    }
    setTimeout(() => {
      if (activeTrack && bgmMap[activeTrack]) {
        bgmMap[activeTrack].volume = bgmVolume();
      }
    }, ms + 30);
  }

  function playSfx(name, volume = 0.72) {
    if (!visible || interrupted) return;
    const src = SFX_SRC[name];
    if (!src) return;
    const now = performance.now();
    const minGap = SFX_MIN_GAP_MS[name] || 30;
    if (now - (sfxLastAt[name] || 0) < minGap) return;
    sfxLastAt[name] = now;

    if (name === 'victory' || name === 'smash' || name === 'trick' || name === 'takedown') {
      duck(name === 'victory' ? 900 : name === 'takedown' ? 560 : 520);
    }

    const poolSize = name === 'brick' ? 3 : 2;
    let pool = sfxPools[name];
    if (!pool) {
      pool = [];
      for (let i = 0; i < poolSize; i++) {
        const a = new Audio(src);
        pool.push(a);
      }
      sfxPools[name] = pool;
      sfxCursor[name] = 0;
    }
    const idx = sfxCursor[name] % pool.length;
    sfxCursor[name] = (idx + 1) % pool.length;
    const el = pool[idx];
    try {
      el.volume = Math.max(0, Math.min(1, volume));
      if (typeof el.seek === 'function') {
        el.seek(0);
      }
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }

  if (typeof dy !== 'undefined') {
    dy.onAudioInterruptionBegin?.(() => {
      interrupted = true;
      pauseAllBgm();
    });
    dy.onAudioInterruptionEnd?.(() => {
      interrupted = false;
      syncBgm();
    });
  }

  return {
    setTrack,
    setVisible,
    unlock,
    playSfx,
    pauseAllBgm,
  };
}
