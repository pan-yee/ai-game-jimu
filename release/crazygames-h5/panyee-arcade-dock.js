(() => {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.__PANYEE_ARCADE_DOCK__) return;
  // Auto-disable inside native mini-game / restricted containers (WeChat, Douyin, XHS, Kuaishou Yoola)
  const ua = (navigator.userAgent || '').toLowerCase();
  if (window.wx && typeof window.wx.getSystemInfoSync === 'function') return;
  if (window.tt && typeof window.tt.getSystemInfoSync === 'function') return;
  if (window.ks && typeof window.ks.getSystemInfoSync === 'function') return;
  if (window.my && typeof window.my.getSystemInfoSync === 'function') return;
  if (window.CrazyGames || window.PokiSDK || window.gdsdk) return;
  if (/miniprogram|yoola|xhs-app|red-app/i.test(ua)) return;
  if (/crazygames|poki|gamedistribution|taptap/i.test((location.hostname || '') + ' ' + (document.referrer || ''))) return;
  if (new URLSearchParams(location.search).get('dock') === '0') return;
  window.__PANYEE_ARCADE_DOCK__ = true;

  const PORTAL_URL = 'https://panyee-arcade.pages.dev';
  const GAMES = [
    { id: 'ai-game-pingheng', zh: '千万别倒', en: "Don't Fall", tag: '物理脑洞', enTag: 'Physics', tier: 'S', url: 'https://ai-game-pingheng.pages.dev/?lang=zh', hook: '3秒救橘猫·20关脑洞物理', enHook: 'Save pets from falling pianos' },
    { id: 'ai-game-water-terraces', zh: '一水养百家', en: 'One River Feeds All', tag: '治愈水墨', enTag: 'Cozy', tier: 'S', url: 'https://ai-game-water-terraces.pages.dev/', hook: '修渠分水·零倒计时治愈解谜', enHook: 'Ink-wash canal & sluice puzzle' },
    { id: 'wheat-defenders', zh: '小麦大战蝗虫', en: 'Wheat vs Locusts', tag: '杂交塔防', enTag: 'Tower Def', tier: 'S', url: 'https://wheat-defenders.pages.dev/', hook: '嫁接变异麦·60关爽快守线', enHook: 'Hybrid crop tower defense' },
    { id: 'ai-game-jimu', zh: '积木小队', en: 'Block Squad', tag: '3D拼装竞速', enTag: '3D Racer', tier: 'S', url: 'https://ai-game-jimu.pages.dev/', hook: '赛道实时改车·撞碎终点城墙', enHook: 'Swap 3D car parts mid-race' },
    { id: 'meow-stack', zh: '喵塔叠叠乐', en: 'Meow Stack', tag: '单手治愈', enTag: 'Arcade', tier: 'S', url: 'https://meow-stack-21l.pages.dev/', hook: '再叠一层就收手·含猫城三消', enHook: 'One-tap cat stacker + match-3' },
    { id: 'picnic-ant-rally', zh: '蚂蚁抢翻天', en: 'Picnic Ant Rally', tag: '派对乱斗', enTag: 'Party', tier: 'A', url: 'https://picnic-ant-rally.pages.dev/', hook: '60秒三百只蚂蚁抢大草莓', enHook: '60s 300-ant snack heist brawl' },
    { id: 'ai-game-yuanzheng', zh: '一个人的远征', en: 'Solo Expedition', tag: '3D动作RPG', enTag: '3D ARPG', tier: 'A', url: 'https://ai-game-yuanzheng.pages.dev/', hook: '三人实时换位合奏打首领', enHook: '3-hero tag-team 3D boss RPG' },
    { id: 'blast-rewind', zh: '爆裂回放', en: 'Blast Rewind', tag: '时间倒带肉鸽', enTag: 'Roguelite', tier: 'A', url: 'https://blast-rewind.pages.dev/', hook: '倒带召唤过去分身并肩开火', enHook: 'Rewind time & fight with echoes' },
    { id: 'smash-room', zh: '解压发泄屋', en: 'Smash Room', tag: '物理破坏', enTag: 'Physics', tier: 'A', url: 'https://smash-room-game.pages.dev/', hook: '光刃雷神锤黑洞连锁碎全屋', enHook: 'Chain-reaction physics smasher' },
    { id: 'ai-game-xiuxian', zh: '鉴仙录：诡道百世', en: 'Jianxianlu', tag: '中式民俗肉鸽', enTag: 'Folklore', tier: 'A', url: 'https://ai-game-xiuxian.pages.dev/', hook: '铜镜照妖·九宫八卦百世轮回', enHook: 'Bronze mirror folklore roguelike' },
    { id: 'ai-game-late-lantern', zh: '夺灯令', en: 'Late Lantern', tag: '国风竞技', enTag: 'Arena', tier: 'A', url: 'https://ai-game-late-lantern.pages.dev/', hook: '人过门灯晚2秒·门前极限反杀', enHook: '2-second delayed lantern sports' },
    { id: 'ai-game-favor-pawnshop', zh: '人情当铺', en: 'Favor Pawnshop', tag: '叙事经营', enTag: 'Story Sim', tier: 'A', url: 'https://ai-game-favor-pawnshop.pages.dev/', hook: '经营当铺三年·收现银还是人情', enHook: 'Cash vs village favors narrative' },
    { id: 'ai-game-echo-pinball', zh: '回声弹球', en: 'Echo Pinball', tag: '几何解谜', enTag: 'Puzzle', tier: 'A', url: 'https://ai-game-echo-pinball.pages.dev/', hook: '上一发弹球化作回声替你开门', enHook: 'Ghost-echo ricochet pinball' },
    { id: 'ai-game-mobile', zh: '战国烽火录3D', en: 'Warring States 3D', tag: '3D战国守城', enTag: '3D Siege', tier: 'B', url: 'https://ai-game-zhanguo-3d.pages.dev/', hook: '名将策马亲征·三十六计破敌', enHook: '3D historical siege & tactics' },
    { id: 'ai-game-tiehuan', zh: '铁环与山峰', en: 'Hoop and Peak', tag: '怀旧物理', enTag: 'Cozy Climber', tier: 'B', url: 'https://ai-game-tiehuan.pages.dev/', hook: '1995滚铁环翻越千米云端老屋', enHook: '1995 iron-hoop mountain climb' },
    { id: 'night-market-rings', zh: '今晚套个鹅', en: 'Night Market Rings', tag: '夜市套圈', enTag: 'Casual', tier: 'B', url: 'https://night-market-rings.pages.dev/', hook: '弧线套圈+撒玉米定身大鹅', enHook: 'Street-market ring toss chaos' },
    { id: 'ai-game-couhuahua', zh: '梁山花牌局', en: 'Liangshan Cards', tag: '非遗木刻牌', enTag: 'Card Game', tier: 'C', url: 'https://ai-game-couhuahua.pages.dev/', hook: '48张传统花花牌·明代木刻画风', enHook: '48-card traditional trick-taking' },
  ];

  const scriptEl = document.currentScript || document.querySelector('script[data-panyee-game]');
  const curId = (scriptEl && scriptEl.getAttribute('data-panyee-game')) || document.documentElement.getAttribute('data-panyee-game') || '';
  const curGame = GAMES.find(g => g.id === curId) || { id: curId || 'arcade', zh: document.title.split(/[·|\-—]/)[0].trim(), en: document.title, url: location.href };
  const isEn = () => /^en/i.test(document.documentElement.lang || '') || new URLSearchParams(location.search).get('lang') === 'en';

  const css = `
    #py-dock-wrap{position:fixed;right:max(10px,env(safe-area-inset-right));bottom:max(10px,env(safe-area-inset-bottom));z-index:2147483000;font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;pointer-events:none}
    #py-dock-btn{pointer-events:auto;width:44px;height:44px;border-radius:999px;border:1.5px solid rgba(255,222,148,.75);background:linear-gradient(145deg,rgba(19,25,44,.92),rgba(33,24,52,.92));color:#ffe6a8;box-shadow:0 6px 20px rgba(0,0,0,.38),inset 0 1px 0 rgba(255,255,255,.22);display:grid;place-items:center;cursor:pointer;backdrop-filter:blur(8px);transition:transform .16s ease,box-shadow .16s ease;padding:0;margin:0}
    #py-dock-btn:hover{transform:scale(1.06);box-shadow:0 8px 24px rgba(255,194,74,.32)}
    #py-dock-btn:active{transform:scale(.95)}
    #py-dock-btn svg{width:22px;height:22px;display:block}
    #py-dock-modal{position:fixed;inset:0;z-index:2147483001;background:rgba(8,12,24,.72);backdrop-filter:blur(6px);display:none;align-items:center;justify-content:center;padding:14px;box-sizing:border-box}
    #py-dock-modal.open{display:flex}
    .py-card{width:min(520px,96vw);max-height:min(88dvh,680px);overflow:auto;background:linear-gradient(165deg,#151c30,#0f1525);color:#f3f5ff;border:1px solid rgba(255,214,132,.32);border-radius:18px;padding:16px;box-shadow:0 24px 60px rgba(0,0,0,.6);box-sizing:border-box}
    .py-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
    .py-head h3{margin:0;font-size:16px;font-weight:800;color:#ffe6a8;display:flex;align-items:center;gap:8px}
    .py-close{width:38px;height:38px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#e6ebff;font-size:18px;cursor:pointer;display:grid;place-items:center}
    .py-share-box{display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap}
    .py-act{flex:1;min-width:130px;min-height:44px;border-radius:12px;border:0;font-weight:800;font-size:13px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:7px;text-decoration:none;padding:0 12px;box-sizing:border-box}
    .py-act.primary{background:linear-gradient(110deg,#ffca58,#ff9d3b);color:#1f1406}
    .py-act.secondary{background:rgba(255,255,255,.1);color:#f4f7ff;border:1px solid rgba(255,255,255,.16)}
    .py-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
    @media(max-width:420px){.py-grid{grid-template-columns:1fr}}
    .py-item{display:flex;flex-direction:column;gap:4px;padding:10px 12px;border-radius:12px;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);text-decoration:none;color:inherit;transition:border-color .15s,background .15s}
    .py-item:hover{background:rgba(255,214,132,.11);border-color:rgba(255,214,132,.45)}
    .py-item-top{display:flex;align-items:center;justify-content:space-between;gap:6px}
    .py-item strong{font-size:13.5px;color:#fff}
    .py-badge{font-size:10px;font-weight:700;padding:2px 7px;border-radius:99px;background:rgba(255,202,88,.18);color:#ffd778;white-space:nowrap}
    .py-item span{font-size:11.5px;color:#b4bdd6;line-height:1.35}
    .py-toast{margin-top:10px;font-size:12px;color:#8ff5b8;text-align:center;min-height:16px}
  `;

  function mount() {
    if (document.getElementById('py-dock-wrap')) return;
    const style = document.createElement('style');
    style.textContent = css;
    document.head.appendChild(style);

    const wrap = document.createElement('div');
    wrap.id = 'py-dock-wrap';
    wrap.setAttribute('data-panyee-arcade', '1');
    wrap.innerHTML = `<button id="py-dock-btn" type="button" aria-label="PanYee 17款免费好游戏与分享" title="17款免费游戏 · 分享挑战"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/></svg></button>`;

    const modal = document.createElement('div');
    modal.id = 'py-dock-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');

    const siblings = GAMES.filter(g => g.id !== curId);
    const seed = Math.floor(Date.now() / 3600000) % siblings.length;
    const picked = [];
    for (let i = 0; i < Math.min(6, siblings.length); i++) picked.push(siblings[(seed + i) % siblings.length]);

    const en = isEn();
    const shareLabel = en ? 'Challenge a Friend' : '邀请好友同玩 / 炫耀战绩';
    const portalLabel = en ? 'All 17 Free Games' : '进入17款免费游戏总站';
    const heading = en ? 'PanYee Free Indie Arcade (17 Games)' : 'PanYee 免费精品游乐场（17款免下载）';

    modal.innerHTML = `
      <div class="py-card">
        <div class="py-head">
          <h3><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="2" y="6" width="20" height="12" rx="4"/><path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/></svg>${heading}</h3>
          <button type="button" class="py-close" id="py-dock-close" aria-label="关闭">×</button>
        </div>
        <div class="py-share-box">
          <button type="button" class="py-act primary" id="py-dock-share"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>${shareLabel}</button>
          <a class="py-act secondary" href="${PORTAL_URL}/?from=${encodeURIComponent(curId || 'game')}" target="_blank" rel="noopener">${portalLabel}</a>
        </div>
        <div class="py-grid">
          ${picked.map(g => `<a class="py-item" href="${g.url}${g.url.includes('?') ? '&' : '?'}from=${encodeURIComponent(curId || 'game')}" target="_blank" rel="noopener"><div class="py-item-top"><strong>${en ? g.en : g.zh}</strong><span class="py-badge">${en ? g.enTag : g.tag}</span></div><span>${en ? g.enHook : g.hook}</span></a>`).join('')}
        </div>
        <div class="py-toast" id="py-dock-toast"></div>
      </div>
    `;

    document.body.appendChild(wrap);
    document.body.appendChild(modal);

    const btn = document.getElementById('py-dock-btn');
    const closeBtn = document.getElementById('py-dock-close');
    const shareBtn = document.getElementById('py-dock-share');
    const toast = document.getElementById('py-dock-toast');

    const close = () => modal.classList.remove('open');
    btn.addEventListener('click', (e) => { e.stopPropagation(); modal.classList.add('open'); });
    closeBtn.addEventListener('click', close);
    modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
    shareBtn.addEventListener('click', async () => {
      const shareUrl = curGame.url && curGame.url.startsWith('http') ? curGame.url : location.href;
      const text = en
        ? `Playing "${curGame.en}" — free browser indie game, zero install! Beat my run: ${shareUrl}`
        : `正在玩超上头的免费网页小游戏《${curGame.zh}》，手机电脑点开秒玩！快来挑战我的纪录：${shareUrl}`;
      try {
        if (navigator.share) {
          await navigator.share({ title: en ? curGame.en : curGame.zh, text, url: shareUrl });
          toast.textContent = en ? 'Shared!' : '已调起系统分享！';
          return;
        }
      } catch {}
      try {
        await navigator.clipboard.writeText(text);
        toast.textContent = en ? 'Challenge link copied! Paste to friends!' : '挑战文案与链接已复制，快发给好友比一局！';
      } catch {
        toast.textContent = shareUrl;
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true });
  else mount();
})();
