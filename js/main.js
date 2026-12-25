'use strict';
/* ほしなわ：操作・画面の部品・毎こまの進行・記録。 */

const $ = id => document.getElementById(id);
const SAVE_KEY = 'hoshinawa.v1';
const save = { best: 0, bests: [0, 0, 0], sound: true, clears: 0, mode: 1 };
const input = { keys: {}, stick: null, mouse: null, mode: 'none' };
const STICK_R = 36;
let lockUntil = 0, choices = [], tipTimer = 0, bannerTimer = 0;
const hudLast = {};

/* ---------- 記録（この機械の中だけ。なくても動く） ---------- */
function loadSave(extra) {
  try { Object.assign(save, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch (e) {}
  if (!Array.isArray(save.bests)) save.bests = [0, 0, 0];
  for (let i = 0; i < 3; i++) save.bests[i] = Number(save.bests[i]) || 0;
  if (Number(save.best) > save.bests[1]) save.bests[1] = Number(save.best);   // 前の形の記録を引きつぐ
  if (extra && typeof extra === 'object') {
    if (Array.isArray(extra.bests)) for (let i = 0; i < 3; i++) if (Number(extra.bests[i]) > save.bests[i]) save.bests[i] = Number(extra.bests[i]);
    if (typeof extra.sound === 'boolean') save.sound = extra.sound;
    if (extra.mode === 0 || extra.mode === 1 || extra.mode === 2) save.mode = extra.mode;
  }
  if (!(save.mode === 0 || save.mode === 2)) save.mode = 1;
}
function storeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) {} }
const fmt = n => Math.round(n).toLocaleString('ja-JP');
const fmtTime = s => { s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ---------- 画面の切りかえ ---------- */
const SCREENS = ['scrTitle', 'scrInstall', 'scrLevel', 'scrPause', 'scrResult'];
function show(id) { for (const s of SCREENS) $(s).hidden = s !== id; }
function setSoundLabels() {
  const t = '音：' + (save.sound ? 'オン' : 'オフ');
  $('btnSound').textContent = t; $('btnSound2').textContent = t;
}
function toggleSound() {
  save.sound = !save.sound; storeSave();
  auInit(); auSetOn(save.sound); setSoundLabels(); uiClick();
}
function setModeLabel() { $('btnMode').textContent = 'むずかしさ：' + MODES[save.mode].name; }
function cycleMode() {
  save.mode = (save.mode + 1) % 3; storeSave();
  auInit(); auSetOn(save.sound); uiClick();
  setModeLabel(); showBest();
}
function showBest() {
  $('bestLine').textContent = '';
  const best = save.bests[save.mode];
  if (best > 0) {
    $('bestLine').append(`「${MODES[save.mode].name}」のベスト `);
    const b = document.createElement('b'); b.textContent = fmt(best); $('bestLine').append(b);
    if (save.clears > 0) $('bestLine').append(`　夜明けを見た回数 ${save.clears}`);
  }
}
function toTitle() {
  newGame(true);
  AU.music = false; AU.intense = false;
  $('hud').hidden = true;
  showBest(); show('scrTitle');
}
function startGame() {
  auInit(); auSetOn(save.sound); uiClick();
  newGame(false, save.mode);
  AU.music = true; AU.intense = false;
  input.stick = null; input.mode = 'none';
  for (const k in hudLast) delete hudLast[k];
  $('bossbar').hidden = true; $('banner').hidden = true; $('tip').hidden = true;
  $('hud').hidden = false;
  show(null);
}
function pauseGame() {
  if (G.state !== 'play' || G.demo) return;
  G.state = 'pause'; input.stick = null;
  show('scrPause');
}
function resumeGame() {
  if (G.state !== 'pause') return;
  G.state = 'play'; G.p.inv = Math.max(G.p.inv, 0.6);
  show(null);
}

/* ---------- アプリとして入れる（公開ページを、ふつうのブラウザで開いたときだけ） ---------- */
const inFrame = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
const UA = navigator.userAgent || '';
const isIOS = /iPad|iPhone|iPod/.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isAndroid = /Android/.test(UA);
const isStandalone = () => navigator.standalone === true || !!(window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches));
let installEvt = null;
function setupInstall() {
  if (inFrame || isStandalone()) return;      // Claude の中で開いているとき・もう入れてあるときは出さない
  const btn = $('btnInstall');
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; btn.hidden = false; });
  addEventListener('appinstalled', () => { installEvt = null; btn.hidden = true; });
  if (isIOS || isAndroid) btn.hidden = false;
  btn.addEventListener('click', async () => {
    auInit(); auSetOn(save.sound); uiClick();
    if (installEvt) {                          // Android の Chrome など：ブラウザの確認がそのまま出る
      const ev = installEvt; installEvt = null;
      try { ev.prompt(); await ev.userChoice; } catch (e) {}
      return;
    }
    const steps = isIOS
      ? ['「共有」ボタン（四角から上向きの矢印が出ている形）を押す。見当たらないときは「…」を押すと中にある', '出てきた一覧から「ホーム画面に追加」をえらぶ。見当たらないときは下へ動かしてさがす', '右上の「追加」を押す']
      : ['ブラウザのメニュー（右上の ︙ ）を開く', '「アプリをインストール」または「ホーム画面に追加」をえらぶ', '「インストール」を押す'];
    const box = $('installSteps'); box.textContent = '';
    for (const t of steps) { const li = document.createElement('li'); li.textContent = t; box.append(li); }
    $('installNote').textContent = isIOS
      ? 'LINE などのアプリの中で開いているときは、先に Safari で開きなおしてください。'
      : 'メニューに出てこないときは、Chrome で開きなおしてください。';
    show('scrInstall');
  });
  $('btnInstallClose').addEventListener('click', () => { uiClick(); show('scrTitle'); });
}
function setupOffline() {
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (inFrame || !('serviceWorker' in navigator) || !(location.protocol === 'https:' || local)) return;
  const reg = async () => {
    try {
      await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
      for (let i = 0; i < 60 && !navigator.serviceWorker.controller; i++) await new Promise(r => setTimeout(r, 100));
      if (navigator.serviceWorker.controller) await keepFonts();
    } catch (e) {}
  };
  if (document.readyState === 'complete') reg(); else addEventListener('load', reg);
}
/* 文字の形（フォント）も端末にためる */
async function keepFonts() {
  // ためる係が動き出す前に読みこんだ分は、もう一度たのんで渡す（ブラウザが手元に持っているので、通信はほぼ増えない）
  const seen = performance.getEntriesByType('resource').map(e => e.name).filter(u => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u));
  await Promise.all([...new Set(seen)].map(u => fetch(u, { mode: 'cors' }).catch(() => {})));
  // ホーム画面から開いたときは、ゲームに出てくる文字を全部ためる。電波がなくても同じ見た目にするため（1回だけ、2MB 弱）
  if (!isStandalone() || !document.fonts || !document.fonts.load || !window.caches) return;
  const set = new Set();
  for (const f of ['index.html', 'js/main.js', 'js/sim.js', 'js/draw.js']) {
    const src = (await (await fetch(f)).text()).replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');   // 説明の文（コメント）は画面に出ないので除く
    for (const ch of src) if (ch.charCodeAt(0) > 0x20) set.add(ch);
  }
  const text = [...set].sort().join('');
  const cache = await caches.open('hoshinawa-fonts-v1');
  const mark = await cache.match('fonts-kept');
  if (mark && await mark.text() === text) return;
  const faces = ['700 16px "Kaisei Decol"', '500 16px "Zen Maru Gothic"', '700 16px "Zen Maru Gothic"', '900 16px "Zen Maru Gothic"'];
  await Promise.all(faces.map(s => document.fonts.load(s, text)));
  await cache.put('fonts-kept', new Response(text));
}

/* ---------- レベルアップの札 ---------- */
const ICONS = {
  tail: '<path d="M38 12c-10-6-24 0-24 12s14 14 20 8-2-14-8-10"/><circle cx="38" cy="12" r="3.5" fill="currentColor"/>',
  speed: '<circle cx="33" cy="24" r="6" fill="currentColor"/><path d="M6 15h15M4 24h17M8 33h13"/>',
  burst: '<circle cx="24" cy="24" r="9"/><path d="M24 4v6M24 38v6M4 24h6M38 24h6M10 10l4 4M34 34l4 4M38 10l-4 4M14 34l-4 4"/>',
  bolt: '<path d="M28 4 12 26h10l-4 18 18-24H26z"/>',
  burn: '<path d="M24 6c2 8 10 10 10 20a10 10 0 0 1-20 0c0-5 3-7 4-11 2 3 4 3 6-9z"/>',
  sat: '<circle cx="24" cy="24" r="5" fill="currentColor"/><ellipse cx="24" cy="24" rx="18" ry="9" transform="rotate(-25 24 24)"/><circle cx="40" cy="15" r="3" fill="currentColor"/>',
  frost: '<path d="M24 5v38M7.5 14.5l33 19M40.5 14.5l-33 19M24 12l-4-4M24 12l4-4M24 36l-4 4M24 36l4 4"/>',
  meteor: '<path d="M40 6 22 24M34 6 24 16M42 14 32 24"/><circle cx="16" cy="30" r="7" fill="currentColor"/>',
  shield: '<path d="M24 5 8 11v12c0 10 7 16 16 20 9-4 16-10 16-20V11z"/>',
  double: '<circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="9"/>',
  heart: '<path d="M24 40S7 29 7 17a8.5 8.5 0 0 1 17-2 8.5 8.5 0 0 1 17 2c0 12-17 23-17 23z" fill="currentColor"/>',
  heal: '<path d="M24 40S7 29 7 17a8.5 8.5 0 0 1 17-2 8.5 8.5 0 0 1 17 2c0 12-17 23-17 23z"/><path d="M24 17v11M18.5 22.5h11"/>',
  bonus: '<path d="M24 5l5.5 12.5L43 19l-10 9 3 13.5L24 34.5 12 41.5 15 28 5 19l13.5-1.5z"/>',
};
function choose(i) {
  if (G.state !== 'levelup' || performance.now() < lockUntil) return;
  const c = choices[i]; if (!c) return;
  SFX.pick();
  applyChoice(c.id);
}
HOOK.levelUp = list => {
  choices = list;
  if (SIM) return;
  input.stick = null;
  const box = $('cards'); box.textContent = '';
  list.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'card';
    const ic = document.createElement('span'); ic.className = 'ic';
    ic.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">${ICONS[c.id] || ICONS.bonus}</svg>`;
    const nm = document.createElement('span'); nm.className = 'nm';
    const n1 = document.createElement('span'); n1.textContent = c.name;
    const n2 = document.createElement('span'); n2.className = 'lv';
    n2.textContent = c.max ? (c.lvl === 1 ? 'あたらしい' : `Lv ${c.lvl} / ${c.max}`) : '';
    nm.append(n1, n2);
    const ds = document.createElement('span'); ds.className = 'ds'; ds.textContent = c.desc;
    b.append(ic, nm, ds);
    b.addEventListener('click', () => choose(i));
    box.append(b);
  });
  lockUntil = performance.now() + 450;
  SFX.level();
  show('scrLevel');
};
HOOK.resume = () => { if (!SIM) show(null); };

/* ---------- お知らせ ---------- */
function replay(el, text, ms, timerName) {
  el.textContent = text; el.hidden = false;
  el.style.animation = 'none'; void el.offsetWidth; el.style.animation = '';
  return setTimeout(() => { el.hidden = true; }, ms);
}
HOOK.tip = text => { if (SIM) return; clearTimeout(tipTimer); tipTimer = replay($('tip'), text, 4200); };
HOOK.banner = text => { if (SIM) return; clearTimeout(bannerTimer); bannerTimer = replay($('banner'), text, 2600); };
HOOK.boss = e => {
  if (SIM) return;
  AU.intense = !!e;
  const bar = $('bossbar');
  if (!e) { bar.hidden = true; return; }
  bar.hidden = false;
  const box = $('bosspips'); box.textContent = '';
  for (let i = 0; i < e.maxHp; i++) { const d = document.createElement('i'); if (i >= e.hp) d.className = 'off'; box.append(d); }
};
HOOK.over = () => {};
HOOK.clear = () => {};

const RANKS = [[0, 'ほしくず'], [1000, 'ながれ星'], [4000, 'ほうき星'], [10000, '一等星'], [20000, '夜空の守り手'], [40000, '夜明けを呼ぶ星']];
function rankOf(score) { let r = RANKS[0][1]; for (const [min, name] of RANKS) if (score >= min) r = name; return r; }
function showResult() {
  const clear = G.state === 'clear';
  $('resTitle').textContent = clear ? '夜が 明けた！' : '星が おちた';
  $('resSub').textContent = clear ? '3体のつきくいを倒して、空を守りきった'
    : G.endless ? `エンドレス ${fmtTime(G.t)} まで生きのびた`
      : G.t < DAWN ? `夜明けまで あと ${fmtTime(DAWN - G.t)}` : '夜明けは もう目の前だった';
  const isBest = G.score > save.bests[G.modeIdx];
  if (isBest) save.bests[G.modeIdx] = G.score;
  if (clear) save.clears = (save.clears || 0) + 1;
  storeSave();
  $('resScore').textContent = fmt(G.score);
  $('resRank').textContent = rankOf(G.score);
  $('resBest').textContent = fmt(save.bests[G.modeIdx]);
  $('resMode').textContent = G.mode.name;
  $('resTime').textContent = fmtTime(G.t);
  $('resKills').textContent = fmt(G.kills);
  $('resLoop').textContent = G.maxLoop + ' ひき';
  $('resLevel').textContent = G.level;
  $('resNew').hidden = !isBest;
  $('btnEndless').hidden = !clear;
  show('scrResult');
}
function goEndless() {
  if (G.state !== 'clear') return;
  uiClick();
  G.endless = true; G.state = 'play'; G.resultShown = false;
  G.nextBoss = G.t + 100; G.p.inv = 1.5; G.spawnT = 1.5;
  show(null);
}

/* ---------- 上の表示 ---------- */
function updHud() {
  const p = G.p, h = hudLast;
  const hk = p.hp + '/' + p.maxHp + '/' + (lv('shield') > 0 ? (p.shieldUp ? 's' : 'n') : '');
  if (hk !== h.hk) {
    h.hk = hk;
    let s = '';
    for (let i = 0; i < p.maxHp; i++) s += `<svg class="${i < p.hp ? 'on' : 'off'}" aria-hidden="true"><use href="#i-heart"/></svg>`;
    if (lv('shield') > 0) s += `<svg class="sh ${p.shieldUp ? '' : 'off'}" aria-hidden="true"><use href="#i-shield"/></svg>`;
    $('hearts').innerHTML = s;
  }
  if (G.score !== h.sc) { h.sc = G.score; $('score').textContent = fmt(G.score); }
  const sec = Math.floor(G.t);
  if (sec !== h.sec) {
    h.sec = sec; $('clock').textContent = fmtTime(sec);
    $('nightfill').style.transform = `scaleX(${clamp(G.t / DAWN, 0, 1).toFixed(3)})`;
  }
  if (G.level !== h.lv) { h.lv = G.level; $('lvl').textContent = 'Lv ' + G.level; }
  const xf = Math.round(clamp(G.xp / G.xpNeed, 0, 1) * 100);
  if (xf !== h.xf) { h.xf = xf; $('xpfill').style.transform = `scaleX(${xf / 100})`; }
}

/* ---------- 操作 ---------- */
function readInput() {
  if (G.demo || BOT) { const b = botDir(); G.ix = b.x; G.iy = b.y; return; }
  let x = 0, y = 0;
  const k = input.keys, kx = (k.right ? 1 : 0) - (k.left ? 1 : 0), ky = (k.down ? 1 : 0) - (k.up ? 1 : 0);
  if (kx || ky) { const l = hyp(kx, ky); x = kx / l; y = ky / l; input.mode = 'keys'; }
  else if (input.stick) {
    const s = input.stick, dx = s.x - s.ox, dy = s.y - s.oy, l = hyp(dx, dy);
    if (l > 5) { const m = Math.min(1, 0.4 + l / STICK_R); x = dx / l * m; y = dy / l * m; }
  } else if (input.mode === 'mouse' && input.mouse) {
    const dx = (input.mouse.x - OX) / SC - G.p.x, dy = (input.mouse.y - OY) / SC - G.p.y, l = hyp(dx, dy);
    if (l > 6) { const m = Math.min(1, l / 34); x = dx / l * m; y = dy / l * m; }
  }
  G.ix = x; G.iy = y;
}
function bindInput() {
  const local = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.addEventListener('pointerdown', e => {
    auInit();
    const q = local(e);
    if (e.pointerType === 'mouse') { input.mouse = q; input.mode = 'mouse'; }
    else {
      input.stick = { id: e.pointerId, ox: q.x, oy: q.y, x: q.x, y: q.y }; input.mode = 'stick';
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    }
    e.preventDefault();
  });
  cv.addEventListener('pointermove', e => {
    const q = local(e);
    if (e.pointerType === 'mouse') { input.mouse = q; if (!input.stick) input.mode = 'mouse'; return; }
    const s = input.stick;
    if (!s || s.id !== e.pointerId) return;
    s.x = q.x; s.y = q.y;
    const dx = s.x - s.ox, dy = s.y - s.oy, l = hyp(dx, dy);
    if (l > STICK_R * 1.25) { const f = (l - STICK_R * 1.25) / l; s.ox += dx * f; s.oy += dy * f; }   // 指を大きく動かしたら、起点もついてくる
    e.preventDefault();
  });
  const up = e => { if (input.stick && input.stick.id === e.pointerId) input.stick = null; };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', e => e.preventDefault());

  const KEY = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
  addEventListener('keydown', e => {
    if (KEY[e.key]) { input.keys[KEY[e.key]] = true; if (G.state === 'play' && !G.demo) e.preventDefault(); return; }
    if (e.repeat) return;
    if (e.key === 'Enter' && G.demo && !$('scrTitle').hidden && document.activeElement === document.body) { startGame(); return; }
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (G.state === 'play') pauseGame(); else if (G.state === 'pause') resumeGame();
    } else if (G.state === 'levelup' && e.key >= '1' && e.key <= '3') choose(+e.key - 1);
  });
  addEventListener('keyup', e => { if (KEY[e.key]) input.keys[KEY[e.key]] = false; });
  addEventListener('blur', () => { input.keys = {}; });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(); });
  addEventListener('pointerdown', () => { if (AU.ctx) auInit(); }, true);   // ほかのアプリから戻ったあと、さわれば音がまた鳴る
  addEventListener('resize', resize);
  addEventListener('orientationchange', () => setTimeout(resize, 250));
  addEventListener('pageshow', () => setTimeout(resize, 250));              // ホーム画面から開いた直後に、画面の大きさがずれる機種がある
  if (window.visualViewport) visualViewport.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(document.documentElement);
}

/* ---------- 毎こまの進行 ---------- */
let lastTs = 0;
function step(real) {
  const st = G.state;
  if (st === 'play') {
    readInput();
    let dt = Math.min(real, 1 / 30);
    if (G.hitstop > 0) { G.hitstop -= real; dt = 0; }
    else if (G.slow > 0) { G.slow -= real; dt *= 0.45; }
    if (dt > 0) { update(dt); updateFx(dt); }
  } else if (st === 'over' || st === 'clear') {
    G.endT += real; updateFx(real);
    if (st === 'clear') {
      G.skyP = Math.min(1, G.skyP + real * 0.03);
      if (Math.random() < 0.35) puff(rnd(W), rnd(H), '#ffe3a1', 1, 30, 3);
    }
    if (!G.resultShown && G.endT > (st === 'clear' ? 2.8 : 1.3)) { G.resultShown = true; showResult(); }
  }
  if (!G.demo) updHud();
}
function frame(ts) {
  requestAnimationFrame(frame);
  const real = Math.min(0.1, (ts - lastTs) / 1000); lastTs = ts;
  if (real <= 0) return;
  step(real);
  render(ts / 1000);
}

/* ---------- はじまり ---------- */
let booted = false;
function boot(data) {
  if (booted) return; booted = true;
  loadSave(data);
  AU.on = save.sound;
  AU.quiet = () => SIM || !!(G && G.demo);
  if (!(window.matchMedia && matchMedia('(pointer: coarse)').matches)) TIPS.move = 'マウスを動かすか、矢印キーで動く';
  setSoundLabels(); setModeLabel();
  resize();
  bindInput();
  $('btnStart').addEventListener('click', startGame);
  $('btnSound').addEventListener('click', toggleSound);
  $('btnMode').addEventListener('click', cycleMode);
  $('btnSound2').addEventListener('click', toggleSound);
  $('btnPause').addEventListener('click', () => { uiClick(); pauseGame(); });
  $('btnResume').addEventListener('click', () => { uiClick(); resumeGame(); });
  $('btnRestart').addEventListener('click', startGame);
  $('btnQuit').addEventListener('click', () => { uiClick(); toTitle(); });
  $('btnAgain').addEventListener('click', startGame);
  $('btnEndless').addEventListener('click', goEndless);
  $('btnTitle').addEventListener('click', () => { uiClick(); toTitle(); });
  setupInstall(); setupOffline();
  toTitle();
  try { window.claude?.hot?.snapshot?.(() => ({ bests: save.bests, sound: save.sound, mode: save.mode })); } catch (e) {}
  requestAnimationFrame(ts => { lastTs = ts; requestAnimationFrame(frame); });
}
if (window.claude?.hot?.ready) { window.claude.hot.ready(boot); setTimeout(() => boot({}), 1500); }
else boot(window.claude?.hot?.data ?? {});

/* ---------- 試験用：自動操縦で早回しする（遊ぶ人には見えない） ---------- */
window.__hoshi = {
  get G() { return G; },
  sim(sec, opt = {}) {
    SIM = true; BOT = true;
    newGame(false);
    if (opt.setup) opt.setup(G);
    const dt = 1 / 60; let guard = 0;
    const log = [];
    while (G.t < sec && guard++ < sec * 80) {
      if (G.state === 'levelup') { applyChoice(choices[opt.pick ? opt.pick(choices) : (Math.random() * choices.length) | 0].id); continue; }
      if (G.state === 'clear') { if (!opt.endless) break; G.endless = true; G.state = 'play'; G.nextBoss = G.t + 100; }
      if (G.state !== 'play') break;
      if (opt.god) G.p.hp = G.p.maxHp;
      const b = botDir(); G.ix = b.x; G.iy = b.y; G.slow = 0;
      update(dt);
      if (opt.every && Math.floor(G.t / opt.every) > log.length) log.push({ t: Math.round(G.t), en: G.en.length, kills: G.kills, lv: G.level, hp: G.p.hp, score: G.score });
    }
    const out = { t: +G.t.toFixed(1), state: G.state, score: G.score, kills: G.kills, level: G.level, hp: G.p.hp, maxLoop: G.maxLoop, bossIdx: G.bossIdx, up: { ...G.up }, log };
    SIM = false; BOT = false;
    toTitle();
    return out;
  },
};
