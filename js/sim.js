'use strict';
/* ほしなわ：ゲームの中身（ルール・敵・強化）。画面の部品には触らない。 */

const TAU = Math.PI * 2;
const rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const hyp = Math.hypot;

const AREA = 600000;            // 遊ぶ場所の広さ（画面の形が変わっても同じ広さにする）
let W = 775, H = 775;           // 遊ぶ場所の大きさ（draw.js の resize が決める）
let G = null;                   // 今のゲームの状態
let SIM = false;                // 早回しの試験中（音も画面の効果も出さない）
let BOT = false;                // 自動操縦

/* むずかしさ：ハートの数・敵の出る間隔・敵の速さ・ボスの体力 */
const MODES = [
  { name: 'やさしい',   hp: 5, iv: 1.35, spd: 0.9,  boss: -1 },
  { name: 'ふつう',     hp: 3, iv: 1,    spd: 1,    boss: 0 },
  { name: 'むずかしい', hp: 3, iv: 0.78, spd: 1.08, boss: 2 },
];
const DAWN = 380;               // 夜明けの時刻（秒）
const BOSS_TIMES = [110, 240, 380];

/* 敵の種類 */
const ET = {
  moya:   { r: 13, hp: 1, spd: [62, 88],   xp: 1, col: '#ff8fa3' },
  chibi:  { r: 8,  hp: 1, spd: [112, 136], xp: 1, col: '#ffb9c6' },
  toge:   { r: 11, hp: 1, spd: [72, 84],   xp: 2, col: '#ffb057' },
  kara:   { r: 17, hp: 2, spd: [46, 56],   xp: 3, col: '#b9a4ff' },
  hasami: { r: 10, hp: 1, spd: [138, 156], xp: 2, col: '#7fe0c3' },
  futago: { r: 20, hp: 1, spd: [50, 60],   xp: 2, col: '#e77bd8' },
  medama: { r: 14, hp: 1, spd: [56, 66],   xp: 3, col: '#ff6b6b' },
  boss:   { r: 38, hp: 5, spd: [36, 36],   xp: 20, col: '#ff5d8f' },
};
const TYPE_CAP = { hasami: 3, medama: 4, futago: 5 };

/* 強化 */
const UPG = [
  { id: 'tail',   name: 'ながい尾',   max: 6, desc: l => `尾が長くなり、大きな輪をかける（長さ ${100 + 20 * l}%）` },
  { id: 'speed',  name: 'はやあし',   max: 5, desc: l => `動きが速くなる（速さ ${100 + 8 * l}%）` },
  { id: 'burst',  name: 'はじける輪', max: 4, desc: l => `敵を囲むと、輪のまわりにも衝撃が広がる（広さ ${l}）` },
  { id: 'bolt',   name: 'いなずま',   max: 4, desc: l => `敵を囲むと、輪の外の敵 ${[0, 2, 3, 4, 6][l]}体に雷が落ちる` },
  { id: 'burn',   name: 'もえる尾',   max: 4, desc: l => `尾にふれ続けた敵が燃える。はさみは切る前に焼ける（強さ ${l}）` },
  { id: 'sat',    name: 'おともの星', max: 4, desc: l => `まわりを回る星 ${l}個が、ふれた敵を倒す。当てたあとは少し休む` },
  { id: 'frost',  name: 'こごえる輪', max: 3, desc: l => `敵を囲むと、すべての敵が ${(1.2 + 0.6 * l).toFixed(1)}秒 おそくなる` },
  { id: 'meteor', name: 'ながれ星',   max: 4, desc: l => `${(7.2 - 1.1 * l).toFixed(1)}秒ごとに、敵の群れへ星が落ちる` },
  { id: 'shield', name: 'まもりの光', max: 3, desc: l => `ダメージを1回ふせぐ。${26 - 5 * l}秒でもどる` },
  { id: 'double', name: 'ふたえの輪', max: 1, minT: 70, desc: () => '囲んだときのダメージが2倍。からつきも1回で倒せる' },
  { id: 'heart',  name: 'ハート',     max: 3, desc: () => 'ハートの上限が1つふえ、全回復する' },
];

/* はじめて出たときに1回だけ出すひとこと */
const TIPS = {
  move:   '画面のどこでもドラッグすると動く',
  start:  '尾で輪をかいて、やみのこを囲もう',
  toge:   'とげ：ねらいをつけて、まっすぐ突っこんでくる',
  kara:   'からつき：2回囲むと倒せる',
  hasami: 'はさみ：尾を切りにくる。先に囲もう',
  futago: 'ふたご：倒すと小さく分かれる',
  medama: 'めだま：はなれた所から弾をうつ。弾も囲むと消える',
  bomb:   'ばくだん星：さわるか囲むと、まわりの敵をふきとばす',
  heart:  'ハート：さわると回復',
  boss:   'つきくい：大きな輪で、まるごと囲もう',
};

/* 画面側へ知らせる口（main.js が中身を入れる） */
const HOOK = { tip() {}, banner() {}, levelUp() {}, resume() {}, over() {}, clear() {}, boss() {} };

function needFor(l) { return Math.round(5 + 4 * (l - 1) + 0.9 * (l - 1) * (l - 1)); }
function lv(id) { return G.up[id] || 0; }
function tailMax() { return 520 * (1 + 0.2 * lv('tail')); }
function pSpeed() { return 215 * (1 + 0.08 * lv('speed')); }
function diff() { return G.t / 60; }
function speedScale() { return Math.min(1.45, 1 + 0.05 * diff()) * G.mode.spd; }

function newGame(demo, modeIdx = 1) {
  const mode = MODES[modeIdx] || MODES[1];
  G = {
    mode, modeIdx, demo: !!demo, state: 'play', t: 0, score: 0, kills: 0, level: 1, xp: 0, xpNeed: needFor(1), pending: 0,
    maxLoop: 0,
    p: { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 9, hp: mode.hp, maxHp: mode.hp, inv: 0, shieldUp: false, shieldT: 0 },
    trail: [], trailLen: 0,
    en: [], bul: [], parts: [], texts: [], flashes: [], bolts: [], picks: [], meteors: [], rings: [],
    up: {}, tips: {},
    spawnT: 0.6, eventT: 20, bombT: 22, heartT: 35, meteorT: 3,
    bossIdx: 0, boss: null, warnT: 0, nextBoss: BOSS_TIMES[0],
    satCd: [0, 0, 0, 0], frostT: 0, shake: 0, hitstop: 0, slow: 0, flash: 0,
    cleared: false, endless: false, endT: 0, resultShown: false, skyP: demo ? 0.12 : 0,
    ix: 0, iy: 0, bot: {},
  };
  if (demo) G.spawnT = 0.2;
}

/* ---------- 小さな効果（粒・文字） ---------- */
function puff(x, y, col, n, spd, size) {
  if (SIM) return;
  const P = G.parts;
  for (let i = 0; i < n; i++) {
    if (P.length > 420) break;
    const a = rnd(TAU), s = rnd(spd * 0.3, spd);
    P.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: rnd(0.35, 0.8), size: rnd(size * 0.5, size), col });
  }
}
function floatText(x, y, str, size, col) {
  if (SIM) return;
  G.texts.push({ x: clamp(x, 60, W - 60), y: clamp(y, 40, H - 20), str, t: 0, life: 1.0, size, col });
}
function tip(id) {
  if (G.demo || G.tips[id]) return;
  G.tips[id] = 1;
  HOOK.tip(TIPS[id]);
}
function updateFx(dt) {
  const dead = o => o.t < o.life;
  for (const q of G.parts) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; const k = Math.exp(-3 * dt); q.vx *= k; q.vy *= k; }
  for (const q of G.texts) { q.t += dt; q.y -= 34 * dt; }
  for (const q of G.flashes) q.t += dt;
  for (const q of G.bolts) q.t += dt;
  for (const q of G.rings) q.t += dt;
  G.parts = G.parts.filter(dead);
  G.texts = G.texts.filter(dead);
  G.flashes = G.flashes.filter(q => q.t < 0.55);
  G.bolts = G.bolts.filter(q => q.t < 0.28);
  G.rings = G.rings.filter(q => q.t < q.dur);
  G.shake *= Math.exp(-9 * dt);
  if (G.flash > 0) G.flash -= dt * 2.4;
}

/* ---------- 図形の計算 ---------- */
function segInt(a, b, c, d) {      // 線分 ab と cd が交わる位置（ab 上の 0..1）。交わらなければ -1
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return -1;
  const qx = c.x - a.x, qy = c.y - a.y;
  const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
  return (t >= 0 && t <= 1 && u >= 0 && u <= 1) ? t : -1;
}
function closestOnSeg(px, py, a, b, out) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((px - a.x) * dx + (py - a.y) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  out.x = a.x + dx * t; out.y = a.y + dy * t;
  const ex = px - out.x, ey = py - out.y;
  return ex * ex + ey * ey;
}
function inPoly(x, y, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}
const _tmp = { x: 0, y: 0 };
function distPoly(x, y, poly) {    // 点から輪のふちまでの距離
  let best = 1e18;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const d2 = closestOnSeg(x, y, poly[j], poly[i], _tmp);
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

/* ---------- 尾と輪 ---------- */
function trailRecount() {
  const tr = G.trail; let l = 0;
  for (let i = 1; i < tr.length; i++) l += hyp(tr[i].x - tr[i - 1].x, tr[i].y - tr[i - 1].y);
  G.trailLen = l;
}
function trailAdd(x, y) {
  const tr = G.trail, n = tr.length;
  if (n === 0) { tr.push({ x, y }); return; }
  const last = tr[n - 1], d = hyp(x - last.x, y - last.y);
  if (d < 5) return;
  tr.push({ x, y }); G.trailLen += d;
  const max = tailMax();
  while (G.trailLen > max && tr.length > 2) {
    G.trailLen -= hyp(tr[1].x - tr[0].x, tr[1].y - tr[0].y);
    tr.shift();
  }
  checkLoop();
}
const SNAP = 10;                 // 頭が尾にこれだけ近づけば、輪が閉じたとみなす
function checkLoop() {
  const tr = G.trail, n = tr.length;
  if (n < 8) return;
  const a = tr[n - 2], b = tr[n - 1];
  let best = -1, bt = 2, bx = 0, by = 0, snapped = false;
  for (let j = 0; j < n - 4; j++) {
    const t = segInt(a, b, tr[j], tr[j + 1]);
    if (t >= 0 && t < bt) { bt = t; best = j; bx = a.x + (b.x - a.x) * t; by = a.y + (b.y - a.y) * t; }
  }
  if (best < 0) {
    let acc = 0, j = n - 1;
    while (j > 0 && acc < 60) { acc += hyp(tr[j].x - tr[j - 1].x, tr[j].y - tr[j - 1].y); j--; }
    let bd = SNAP * SNAP;
    for (let k = 0; k < j; k++) {
      const d2 = closestOnSeg(b.x, b.y, tr[k], tr[k + 1], _tmp);
      if (d2 < bd) { bd = d2; best = k; bx = _tmp.x; by = _tmp.y; }
    }
    if (best >= 0) snapped = true;
  }
  if (best < 0) return;
  const poly = [{ x: bx, y: by }];
  const end = snapped ? n - 1 : n - 2;
  for (let k = best + 1; k <= end; k++) poly.push(tr[k]);
  // 面積と、細長すぎないかを確かめる（行って戻っただけの細い形は輪にしない）
  let area = 0, per = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    area += poly[j].x * poly[i].y - poly[i].x * poly[j].y;
    per += hyp(poly[i].x - poly[j].x, poly[i].y - poly[j].y);
  }
  area = Math.abs(area) / 2;
  if (poly.length < 5 || area < 900 || area / (per * per) < 0.012) {
    G.trail = tr.slice(0, best + 1);
    G.trail.push({ x: bx, y: by }, { x: b.x, y: b.y });
    trailRecount();
    return;
  }
  G.trail = [{ x: b.x, y: b.y }];
  G.trailLen = 0;
  closeLoop(poly);
}

function closeLoop(poly) {
  let minx = 1e9, miny = 1e9, maxx = -1e9, maxy = -1e9, cx = 0, cy = 0;
  for (const q of poly) {
    if (q.x < minx) minx = q.x; if (q.x > maxx) maxx = q.x;
    if (q.y < miny) miny = q.y; if (q.y > maxy) maxy = q.y;
    cx += q.x; cy += q.y;
  }
  cx /= poly.length; cy /= poly.length;
  const dmg = 1 + lv('double');
  const hits = [];
  for (const e of G.en) {
    if (e.dead || e.spawnInv > 0) continue;
    if (e.x < minx || e.x > maxx || e.y < miny || e.y > maxy) continue;
    if (!inPoly(e.x, e.y, poly)) continue;
    if (e.boss && distPoly(e.x, e.y, poly) < 9) { if (e.inv <= 0) floatText(e.x, e.y - e.r - 10, 'もっと大きく！', 17, '#ff8fa3'); continue; }   // ボスは、ふちぎりぎりでは囲めない
    hits.push(e);
  }
  let n = 0;
  for (const e of hits) if (damage(e, dmg, 'loop', cx, cy)) n++;
  for (const b of G.bul) {
    if (!b.dead && b.x >= minx && b.x <= maxx && b.y >= miny && b.y <= maxy && inPoly(b.x, b.y, poly)) {
      b.dead = true; G.score += 5; puff(b.x, b.y, '#ffd0a0', 4, 80, 2.5);
    }
  }
  for (const k of G.picks) if (!k.dead && inPoly(k.x, k.y, poly)) collect(k);
  const fl = { poly, t: 0, n, burst: 0 };
  G.flashes.push(fl);
  if (hits.length === 0) { SFX.loop(0); return; }
  if (n > 0) {
    const pts = 10 * n * n;
    G.score += pts;
    if (n > G.maxLoop) G.maxLoop = n;
    floatText(cx, cy - 6, n > 1 ? `${n}ひき！ +${pts}` : `+${pts}`, Math.min(34, 15 + n * 2.2), n >= 5 ? '#ffe3a1' : '#fff8e1');
    G.shake = Math.max(G.shake, Math.min(12, 2 + n * 1.2));
    G.hitstop = Math.max(G.hitstop, Math.min(0.09, 0.02 + n * 0.008));
  }
  SFX.loop(Math.max(1, n));

  // 囲んだときに働く強化
  const bl = lv('burst');
  if (bl > 0) {
    const range = 30 + 26 * bl; fl.burst = range;
    for (const e of G.en) {
      if (e.dead || hits.includes(e)) continue;
      const m = range + e.r;
      if (e.x < minx - m || e.x > maxx + m || e.y < miny - m || e.y > maxy + m) continue;
      if (distPoly(e.x, e.y, poly) < range + e.r * 0.5) damage(e, 1, 'burst', cx, cy);
    }
  }
  const zl = lv('bolt');
  if (zl > 0) {
    const cnt = [0, 2, 3, 4, 6][zl];
    const cand = G.en.filter(e => !e.dead && !e.boss && e.spawnInv <= 0 && e.inside && !hits.includes(e));
    cand.sort((p, q) => ((p.x - cx) ** 2 + (p.y - cy) ** 2) - ((q.x - cx) ** 2 + (q.y - cy) ** 2));
    for (let i = 0; i < Math.min(cnt, cand.length); i++) {
      const e = cand[i];
      addBolt(cx, cy, e.x, e.y);
      damage(e, 1, 'bolt', cx, cy);
    }
    if (cand.length) SFX.bolt();
  }
  const fr = lv('frost');
  if (fr > 0) { G.frostT = Math.max(G.frostT, 1.2 + 0.6 * fr); SFX.frost(); }
}
function addBolt(x1, y1, x2, y2) {
  if (SIM) return;
  const pts = [{ x: x1, y: y1 }], n = 6;
  const dx = x2 - x1, dy = y2 - y1, l = hyp(dx, dy) || 1;
  for (let i = 1; i < n; i++) {
    const f = i / n, j = rnd(-1, 1) * Math.min(22, l * 0.12);
    pts.push({ x: x1 + dx * f - dy / l * j, y: y1 + dy * f + dx / l * j });
  }
  pts.push({ x: x2, y: y2 });
  G.bolts.push({ pts, t: 0 });
}

/* ---------- 敵 ---------- */
function edgePos(m = 30) {         // 画面のふちの外の、どこか1点
  const p = G.p;
  for (let i = 0; i < 8; i++) {
    let s = rnd(2 * (W + H)), x, y;
    if (s < W) { x = s; y = -m; }
    else if ((s -= W) < H) { x = W + m; y = s; }
    else if ((s -= H) < W) { x = s; y = H + m; }
    else { x = -m; y = s - W; }
    if (hyp(x - p.x, y - p.y) > 190 || i === 7) return { x, y };
  }
}
function countType(type) { let n = 0; for (const e of G.en) if (!e.dead && e.type === type) n++; return n; }
function spawn(type, x, y, opt) {
  if (TYPE_CAP[type] && countType(type) >= TYPE_CAP[type] + Math.floor(diff() / 3)) type = 'moya';
  const d = ET[type];
  const e = {
    type, x, y, r: d.r, hp: d.hp, maxHp: d.hp, xp: d.xp, col: d.col,
    spd: rnd(d.spd[0], d.spd[1]) * (type === 'boss' ? 1 : speedScale()),
    age: 0, seed: rnd(TAU), kx: 0, ky: 0, inv: 0, spawnInv: 0, stun: 0, flash: 0, burnCd: 0, satCd: 0,
    state: 'seek', timer: 0, fireT: rnd(1.6, 3), cool: 0, ax: 0, ay: 0,
    inside: false, dead: false, boss: false, cracked: false,
  };
  if (opt) Object.assign(e, opt);
  G.en.push(e);
  if (TIPS[type]) tip(type);
  return e;
}
function shoot(x, y, a, spd) {
  if (G.bul.length > 130) return;
  G.bul.push({ x, y, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, r: 5, life: 6.5, dead: false });
}

function updEnemy(e, dt) {
  const p = G.p;
  e.age += dt;
  if (e.spawnInv > 0) e.spawnInv -= dt;
  if (e.inv > 0) e.inv -= dt;
  if (e.flash > 0) e.flash -= dt;
  const sf = G.frostT > 0 ? (e.boss ? 0.7 : 0.45) : 1;
  let dx = p.x - e.x, dy = p.y - e.y;
  const d = hyp(dx, dy) || 1; dx /= d; dy /= d;
  const sp = e.spd * sf;
  let mx = 0, my = 0;
  if (e.stun > 0) e.stun -= dt;
  else switch (e.type) {
    case 'moya': {
      const w = Math.sin(e.age * 2.2 + e.seed) * 0.5;
      mx = (dx - dy * w) * sp; my = (dy + dx * w) * sp; break;
    }
    case 'chibi': {
      const w = Math.sin(e.age * 5 + e.seed) * 1.1;
      mx = (dx - dy * w) * sp * 0.8; my = (dy + dx * w) * sp * 0.8; break;
    }
    case 'kara': case 'futago': mx = dx * sp; my = dy * sp; break;
    case 'toge': {
      if (e.state === 'seek') {
        mx = dx * sp; my = dy * sp;
        if (e.inside && d < 260 && e.age > 1.2) { e.state = 'aim'; e.timer = 0.7; e.ax = dx; e.ay = dy; }
      } else if (e.state === 'aim') {
        if (e.timer > 0.2) { e.ax = dx; e.ay = dy; }
        e.timer -= dt * sf;
        if (e.timer <= 0) { e.state = 'dash'; e.timer = 0.52; SFX.dash(); }
      } else if (e.state === 'dash') {
        mx = e.ax * 450 * sf; my = e.ay * 450 * sf;
        e.timer -= dt;
        if (e.timer <= 0 || e.x < 0 || e.x > W || e.y < 0 || e.y > H) { e.state = 'rest'; e.timer = 0.9; }
      } else {
        mx = dx * sp * 0.3; my = dy * sp * 0.3;
        e.timer -= dt;
        if (e.timer <= 0) e.state = 'seek';
      }
      break;
    }
    case 'hasami': {
      if (e.cool > 0) {
        e.cool -= dt;
        const s = e.seed > Math.PI ? 1 : -1, f = d > 230 ? 0.7 : d < 170 ? -0.7 : 0;
        mx = (-dy * s * 0.8 + dx * f) * sp * 0.7; my = (dx * s * 0.8 + dy * f) * sp * 0.7;
      } else {
        const tr = G.trail, n = tr.length;
        let bi = -1, bd = 1e18;
        for (let i = 0; i < n - 10; i += 2) {
          const q = tr[i], dd = (q.x - e.x) ** 2 + (q.y - e.y) ** 2;
          if (dd < bd) { bd = dd; bi = i; }
        }
        if (bi >= 0) {
          const q = tr[bi], dd = Math.sqrt(bd) || 1;
          mx = (q.x - e.x) / dd * sp; my = (q.y - e.y) / dd * sp;
          if (dd < e.r + 4 && e.inside) {
            if (lv('burn') > 0) { puff(q.x, q.y, '#ffb057', 6, 120, 3.5); damage(e, 1, 'burn', q.x, q.y); }
            else { cutTrail(bi); e.cool = 2.4; }
          }
        } else { mx = dx * sp * 0.5; my = dy * sp * 0.5; }
      }
      break;
    }
    case 'medama': {
      const f = d > 270 ? 1 : d < 190 ? -0.7 : 0, s = e.seed > Math.PI ? 1 : -1;
      mx = (dx * f - dy * s * 0.5) * sp; my = (dy * f + dx * s * 0.5) * sp;
      if (e.inside) {
        e.fireT -= dt * (sf < 1 ? 0.5 : 1);
        if (e.fireT <= 0) {
          shoot(e.x, e.y, Math.atan2(p.y - e.y, p.x - e.x), 150 * Math.min(1.3, speedScale()));
          e.fireT = rnd(2.5, 3.2); SFX.shoot();
        }
      }
      break;
    }
    case 'boss': {
      const rage = e.maxHp - e.hp;
      if (e.state === 'aim') {
        if (e.timer > 0.25) { e.ax = dx; e.ay = dy; }
        e.timer -= dt;
        if (e.timer <= 0) { e.state = 'dash'; e.timer = 0.7; SFX.dash(); }
      } else if (e.state === 'dash') {
        mx = e.ax * 400 * sf; my = e.ay * 400 * sf;
        e.timer -= dt;
        if (e.timer <= 0 || (e.inside && (e.x < e.r || e.x > W - e.r || e.y < e.r || e.y > H - e.r))) e.state = 'seek';
      } else {
        const s = (36 + 4 * rage) * sf;
        if (e.pause > 0) e.pause -= dt; else { mx = dx * s; my = dy * s; }
        if (e.inside && e.inv <= 0) {
          e.patT -= dt;
          if (e.patT <= 0) { bossPattern(e); e.pause = 0.9; e.patT = Math.max(1.9, 3.2 - 0.3 * e.tier - 0.08 * rage); }
        }
      }
      if (e.spiral > 0) {
        e.spiralT -= dt;
        if (e.spiralT <= 0) { shoot(e.x, e.y, e.spiralA, 125); e.spiralA += 0.47; e.spiral--; e.spiralT = 0.09; }
      }
      break;
    }
  }
  e.x += (mx + e.kx) * dt; e.y += (my + e.ky) * dt;
  const kd = Math.exp(-5 * dt); e.kx *= kd; e.ky *= kd;
  if (!e.inside) {
    if (e.x > e.r && e.x < W - e.r && e.y > e.r && e.y < H - e.r) e.inside = true;
  } else {
    e.x = clamp(e.x, -4, W + 4); e.y = clamp(e.y, -4, H + 4);
  }
}
function bossPattern(e) {
  const pats = e.tier === 0 ? ['burst', 'summon', 'aimed']
    : e.tier === 1 ? ['burst', 'charge', 'aimed', 'summon']
      : ['burst', 'charge', 'aimed', 'summon', 'spiral'];
  const k = pats[e.pat % pats.length]; e.pat++;
  const p = G.p, a = Math.atan2(p.y - e.y, p.x - e.x);
  if (k === 'burst') {
    const n = 10 + 2 * Math.min(e.tier, 4), a0 = rnd(TAU);
    for (let i = 0; i < n; i++) shoot(e.x, e.y, a0 + i / n * TAU, 115);
    SFX.shoot();
  } else if (k === 'aimed') {
    const n = e.tier >= 2 ? 5 : 3;
    for (let i = 0; i < n; i++) shoot(e.x, e.y, a + (i - (n - 1) / 2) * 0.2, 165);
    SFX.shoot();
  } else if (k === 'summon') {
    const n = 3 + Math.min(e.tier, 4);
    for (let i = 0; i < n; i++) {
      const b = rnd(TAU);
      spawn('moya', e.x + Math.cos(b) * (e.r + 10), e.y + Math.sin(b) * (e.r + 10), { spawnInv: 0.5, kx: Math.cos(b) * 170, ky: Math.sin(b) * 170 });
    }
  } else if (k === 'charge') {
    e.state = 'aim'; e.timer = 0.9; SFX.aim();
  } else {
    e.spiral = 16; e.spiralT = 0; e.spiralA = a;
  }
}
function cutTrail(i) {
  const tr = G.trail;
  for (let k = 0; k <= i; k += 3) puff(tr[k].x, tr[k].y, '#7fe0c3', 1, 40, 3);
  floatText(tr[i].x, tr[i].y - 10, 'チョキン', 15, '#7fe0c3');
  tr.splice(0, i + 1);
  trailRecount();
  SFX.cut();
}
function separate() {              // 敵どうしが重なりすぎないように、少し押し合う
  const a = G.en, n = a.length;
  for (let i = 0; i < n; i++) {
    const e = a[i]; if (e.dead || e.boss) continue;
    for (let j = i + 1; j < n; j++) {
      const o = a[j]; if (o.dead || o.boss) continue;
      const rr = (e.r + o.r) * 0.85, dx = o.x - e.x;
      if (dx > rr || dx < -rr) continue;
      const dy = o.y - e.y;
      if (dy > rr || dy < -rr) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 0.01) {
        const d = Math.sqrt(d2), push = (rr - d) * 0.5 / d;
        e.x -= dx * push; e.y -= dy * push; o.x += dx * push; o.y += dy * push;
      }
    }
  }
}

/* ダメージ。倒したら true。ボスは「囲む」と「ばくだん星」でしか傷つかない。 */
function damage(e, dmg, src, fx, fy) {
  if (e.dead || e.inv > 0 || e.spawnInv > 0) return false;
  if (e.boss && src !== 'loop' && src !== 'bomb') return false;
  if (e.boss) dmg = Math.min(dmg, src === 'bomb' ? 1 : 2);
  e.hp -= dmg; e.flash = 0.16;
  if (e.hp <= 0) { kill(e, src); return true; }
  let dx = e.x - fx, dy = e.y - fy; const d = hyp(dx, dy) || 1; dx /= d; dy /= d;
  if (e.boss) {
    e.inv = 1.2; e.kx = dx * 240; e.ky = dy * 240; e.state = 'seek'; e.patT = Math.max(e.patT, 1.3);
    G.shake = Math.max(G.shake, 10);
    puff(e.x, e.y, '#ff5d8f', 22, 260, 5);
    floatText(e.x, e.y - e.r - 8, `あと ${e.hp}`, 20, '#ff8fa3');
    SFX.bossHit(); HOOK.boss(e);
  } else {
    e.stun = 0.4; e.kx = dx * 150; e.ky = dy * 150;
    if (e.type === 'kara' && !e.cracked) {
      e.cracked = true; e.spd *= 1.7; e.r = 13;
      puff(e.x, e.y, '#b9a4ff', 8, 150, 4); SFX.crack();
    }
  }
  return false;
}
function kill(e, src) {
  e.dead = true; G.kills++;
  if (src !== 'loop') { G.score += 10; SFX.pop(); }
  puff(e.x, e.y, e.col, e.boss ? 60 : 7 + (e.r >> 1), e.boss ? 420 : 170, e.boss ? 7 : 4.5);
  if (!G.demo) addXP(e.xp);
  if (e.type === 'futago') {
    for (let i = 0; i < 3; i++) {
      const a = rnd(TAU);
      spawn('chibi', e.x + Math.cos(a) * 10, e.y + Math.sin(a) * 10, { spawnInv: 0.45, inside: true, kx: Math.cos(a) * 230, ky: Math.sin(a) * 230 });
    }
  }
  if (e.boss) bossDead(e);
}
function bossDead(e) {
  G.boss = null; G.bossIdx++;
  G.score += 2000 * (e.tier + 1);
  floatText(e.x, e.y, `+${2000 * (e.tier + 1)}`, 30, '#ffe3a1');
  for (const b of G.bul) b.dead = true;
  for (const o of G.en) {
    if (o.dead || o.boss) continue;
    o.dead = true; G.kills++; G.score += 10;
    addXP(o.xp); puff(o.x, o.y, o.col, 6, 160, 4);
  }
  G.rings.push({ x: e.x, y: e.y, r: hyp(W, H), t: 0, dur: 0.9, col: '#fff8e1' });
  G.shake = 22; G.hitstop = 0.12; G.slow = 0.9; G.flash = 0;
  SFX.bossDie(); HOOK.boss(null);
  if (e.tier === 2 && !G.endless) {
    G.cleared = true; G.state = 'clear'; G.endT = 0;
    G.score += G.p.hp * 500;
    SFX.clear(); HOOK.clear();
  } else {
    G.nextBoss = G.endless ? G.t + 130 : Math.max(BOSS_TIMES[G.bossIdx] || G.t + 130, G.t + 45);
    G.spawnT = 2.5; G.eventT = Math.max(G.eventT, 8);
  }
}
function spawnBoss() {
  const tier = G.bossIdx, hp = ([5, 7, 9][tier] || 9 + 2 * (tier - 2)) + G.mode.boss;
  const e = spawn('boss', W / 2, -70, { hp, maxHp: hp, xp: 20 + 10 * tier, boss: true, tier, patT: 2.6, pat: 0, pause: 0, spiral: 0, spiralT: 0, spiralA: 0 });
  G.boss = e;
  HOOK.boss(e);
}

/* ---------- 自分 ---------- */
function addXP(v) {
  G.xp += v;
  while (G.xp >= G.xpNeed) { G.xp -= G.xpNeed; G.level++; G.xpNeed = needFor(G.level); G.pending++; }
}
function heal(n) {
  const p = G.p;
  p.hp = Math.min(p.maxHp, p.hp + n);
  puff(p.x, p.y, '#ff8fa3', 14, 150, 4);
  SFX.heal();
}
function pushAway(R, force) {
  const p = G.p;
  for (const e of G.en) {
    if (e.dead) continue;
    const dx = e.x - p.x, dy = e.y - p.y, d = hyp(dx, dy) || 1;
    if (d < R + e.r) { const f = force * (e.boss ? 0.5 : 1); e.kx = dx / d * f; e.ky = dy / d * f; if (!e.boss) e.stun = Math.max(e.stun, 0.35); if (e.type === 'toge') { e.state = 'rest'; e.timer = 0.8; } }
  }
}
function hurt() {
  const p = G.p;
  if (p.inv > 0 || G.demo) return;
  if (lv('shield') > 0 && p.shieldUp) {
    p.shieldUp = false; p.shieldT = 26 - 5 * lv('shield'); p.inv = 1.0;
    pushAway(120, 300); puff(p.x, p.y, '#8fe8d0', 18, 220, 4); SFX.block();
    return;
  }
  p.hp--; p.inv = 1.6;
  G.shake = 16; G.flash = 1; G.slow = 0.45;
  pushAway(150, 340); puff(p.x, p.y, '#ff8fa3', 20, 240, 5); SFX.hurt();
  if (p.hp <= 0) {
    G.state = 'over'; G.endT = 0;
    puff(p.x, p.y, '#ffe3a1', 50, 380, 6);
    SFX.over(); HOOK.over();
  }
}

/* ---------- 拾うもの ---------- */
function spawnPick(kind) {
  if (kind === 'bomb') {
    const q = edgePos(20), tx = rnd(W * 0.25, W * 0.75), ty = rnd(H * 0.25, H * 0.75), d = hyp(tx - q.x, ty - q.y) || 1;
    G.picks.push({ kind, x: q.x, y: q.y, vx: (tx - q.x) / d * 36, vy: (ty - q.y) / d * 36, r: 13, life: 26, age: 0, dead: false });
    tip('bomb');
  } else {
    let x, y, i = 0;
    do { x = rnd(40, W - 40); y = rnd(80, H - 40); } while (hyp(x - G.p.x, y - G.p.y) < 160 && ++i < 8);
    G.picks.push({ kind, x, y, vx: 0, vy: 0, r: 12, life: 15, age: 0, dead: false });
    tip('heart');
  }
}
function collect(k) {
  if (k.dead) return;
  k.dead = true;
  if (k.kind === 'bomb') explode(k.x, k.y, 150);
  else heal(1);
}
function explode(x, y, R) {
  for (const e of G.en) {
    if (e.dead) continue;
    if (hyp(e.x - x, e.y - y) < R + e.r * 0.5) damage(e, 2, 'bomb', x, y);
  }
  for (const b of G.bul) if (hyp(b.x - x, b.y - y) < R) b.dead = true;
  G.rings.push({ x, y, r: R, t: 0, dur: 0.5, col: '#ffe3a1' });
  puff(x, y, '#ffe3a1', 26, 320, 5);
  G.shake = Math.max(G.shake, 10);
  SFX.boom(1);
}

/* ---------- 敵を出す係 ---------- */
function pickType() {
  const t = G.t, d = diff(), w = [['moya', 10]];
  if (t > 30) w.push(['toge', 2 + d]);
  if (t > 70) w.push(['kara', 1.5 + 0.6 * d]);
  if (t > 125) w.push(['hasami', 1 + 0.4 * d]);
  if (t > 165) w.push(['futago', 1.2 + 0.4 * d]);
  if (t > 210) w.push(['medama', 1.2 + 0.5 * d]);
  let s = 0; for (const x of w) s += x[1];
  let r = Math.random() * s;
  for (const x of w) { r -= x[1]; if (r <= 0) return x[0]; }
  return 'moya';
}
function groupEvent() {
  const d = diff(), r = Math.random();
  if (r < 0.4) {                       // むれ
    const q = edgePos(85), n = Math.round(7 + 2.2 * d);
    for (let i = 0; i < n; i++) spawn('moya', q.x + rnd(-75, 75), q.y + rnd(-75, 75));
  } else if (r < 0.7) {                // 四方から
    const n = Math.round(6 + 1.6 * d), a0 = rnd(TAU), R = hyp(W, H) / 2 + 30;
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU;
      spawn(G.t > 70 && i % 3 === 0 ? 'kara' : 'moya', W / 2 + Math.cos(a) * R, H / 2 + Math.sin(a) * R);
    }
  } else if (r < 0.85 && G.t > 40) {   // とげの一団
    const n = Math.round(3 + 0.7 * d);
    for (let i = 0; i < n; i++) { const q = edgePos(40); spawn('toge', q.x, q.y); }
  } else {                             // ちびの大群
    const q = edgePos(80), n = Math.round(9 + 2 * d);
    for (let i = 0; i < n; i++) spawn('chibi', q.x + rnd(-65, 65), q.y + rnd(-65, 65));
  }
}
function director(dt) {
  const d = diff();
  if (G.demo) {
    G.spawnT -= dt;
    if (G.spawnT <= 0) {
      G.spawnT = rnd(0.5, 1.1);
      if (G.en.length < 9) { const q = edgePos(); spawn(Math.random() < 0.8 ? 'moya' : 'chibi', q.x, q.y); }
    }
    return;
  }
  if (G.t > 0.3) tip('move');
  if (G.t > 4.6) tip('start');
  if (!G.boss && G.warnT <= 0 && G.t >= G.nextBoss) {
    G.warnT = 2.6; HOOK.banner('つきくい が くる！'); SFX.warn();
  }
  if (G.warnT > 0) { G.warnT -= dt; if (G.warnT <= 0) { spawnBoss(); } }
  const bossy = !!G.boss || G.warnT > 0;
  G.spawnT -= dt;
  if (G.spawnT <= 0) {
    let iv = Math.max(0.16, 0.95 * Math.exp(-0.3 * d)) * G.mode.iv;
    if (bossy) iv *= 2.4;
    G.spawnT = iv * rnd(0.7, 1.3);
    const cap = Math.min(140, 34 + 18 * d) * (bossy ? 0.5 : 1);
    if (G.en.length < cap) { const q = edgePos(); spawn(pickType(), q.x, q.y); }
  }
  if (!bossy) {
    G.eventT -= dt;
    if (G.eventT <= 0) { G.eventT = rnd(15, 21) - Math.min(6, d); groupEvent(); }
  }
  G.bombT -= dt;
  if (G.bombT <= 0) { G.bombT = rnd(22, 30); spawnPick('bomb'); }
  G.heartT -= dt;
  if (G.heartT <= 0) { G.heartT = rnd(38, 50); if (G.p.hp < G.p.maxHp) spawnPick('heart'); }
}

/* ---------- 1こま進める ---------- */
function update(dt) {
  const p = G.p;
  G.t += dt;

  // 自分
  const sp = pSpeed(), k = Math.min(1, dt * 16);
  p.vx += (G.ix * sp - p.vx) * k; p.vy += (G.iy * sp - p.vy) * k;
  p.x = clamp(p.x + p.vx * dt, 14, W - 14); p.y = clamp(p.y + p.vy * dt, 14, H - 14);
  if (p.inv > 0) p.inv -= dt;
  if (lv('shield') > 0 && !p.shieldUp) { p.shieldT -= dt; if (p.shieldT <= 0) { p.shieldUp = true; SFX.shieldUp(); } }
  trailAdd(p.x, p.y);

  if (G.frostT > 0) G.frostT -= dt;
  const skyTarget = G.demo ? 0.12 : G.endless ? 0.3 : Math.min(0.94, G.t / DAWN * 0.94);
  G.skyP += (skyTarget - G.skyP) * Math.min(1, dt * 0.8);

  director(dt);
  for (const e of G.en) if (!e.dead) updEnemy(e, dt);
  separate();

  // もえる尾
  const bn = lv('burn');
  if (bn > 0 && G.trail.length > 2) {
    const tr = G.trail, n = tr.length, need = 0.62 - 0.12 * bn;
    for (const e of G.en) {
      if (e.dead || e.spawnInv > 0 || e.boss) continue;
      const rr = (e.r + 5) * (e.r + 5);
      let hit = null;
      for (let i = 0; i < n - 2; i += 2) {
        const q = tr[i], dx = q.x - e.x, dy = q.y - e.y;
        if (dx * dx + dy * dy < rr) { hit = q; break; }
      }
      if (hit) {
        e.burnCd += dt;
        if (Math.random() < dt * 14) puff(hit.x, hit.y, '#ffb057', 1, 70, 3);
        if (e.burnCd >= need) { e.burnCd = 0; puff(hit.x, hit.y, '#ffb057', 5, 110, 3.5); damage(e, 1, 'burn', hit.x, hit.y); }
      } else if (e.burnCd > 0) e.burnCd = Math.max(0, e.burnCd - dt * 0.5);
    }
  }
  // おともの星
  const ns = lv('sat');
  for (let i = 0; i < ns; i++) {
    if (G.satCd[i] > 0) { G.satCd[i] -= dt; continue; }
    const a = G.t * 2.6 + i / ns * TAU, sx = p.x + Math.cos(a) * 54, sy = p.y + Math.sin(a) * 54;
    for (const e of G.en) {
      if (e.dead || e.spawnInv > 0 || e.boss) continue;
      const rr = e.r + 8, dx = e.x - sx, dy = e.y - sy;
      if (dx * dx + dy * dy < rr * rr) { G.satCd[i] = 1.8; puff(sx, sy, '#ffe3a1', 5, 100, 3); damage(e, 1, 'sat', sx, sy); break; }
    }
  }
  // ながれ星
  const ml = lv('meteor');
  if (ml > 0) {
    G.meteorT -= dt;
    if (G.meteorT <= 0) {
      G.meteorT = 7.2 - 1.1 * ml;
      let best = null, bs = -1;
      for (let i = 0; i < 10 && G.en.length; i++) {
        const c = G.en[(Math.random() * G.en.length) | 0];
        if (c.dead || c.boss || !c.inside) continue;
        let s = 0;
        for (const o of G.en) if (!o.dead && Math.abs(o.x - c.x) < 80 && Math.abs(o.y - c.y) < 80) s++;
        if (s > bs) { bs = s; best = c; }
      }
      if (best) G.meteors.push({ x: best.x, y: best.y, t: 0, r: 62 + 8 * ml, hit: false });
      else G.meteorT = 0.6;
    }
  }
  for (const m of G.meteors) {
    m.t += dt;
    if (!m.hit && m.t >= 0.55) {
      m.hit = true;
      for (const e of G.en) if (!e.dead && hyp(e.x - m.x, e.y - m.y) < m.r + e.r * 0.5) damage(e, 1, 'meteor', m.x, m.y);
      G.rings.push({ x: m.x, y: m.y, r: m.r, t: 0, dur: 0.4, col: '#ffe3a1' });
      puff(m.x, m.y, '#ffe3a1', 14, 240, 4);
      G.shake = Math.max(G.shake, 5); SFX.boom(0.45);
    }
  }
  if (G.meteors.length) G.meteors = G.meteors.filter(m => m.t < 0.6);

  // 弾
  for (const b of G.bul) {
    b.x += b.vx * dt * (G.frostT > 0 ? 0.6 : 1); b.y += b.vy * dt * (G.frostT > 0 ? 0.6 : 1);
    b.life -= dt;
    if (b.life <= 0 || b.x < -30 || b.x > W + 30 || b.y < -30 || b.y > H + 30) b.dead = true;
  }
  // 拾うもの
  for (const q of G.picks) {
    q.age += dt; q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt;
    if (q.life <= 0) q.dead = true;
    else if (!G.demo && hyp(q.x - p.x, q.y - p.y) < p.r + q.r + 5) collect(q);
  }
  // ぶつかったか
  if (p.inv <= 0 && !G.demo) {
    for (const e of G.en) {
      if (e.dead || e.spawnInv > 0 || e.age < 0.35) continue;
      const rr = p.r + e.r - 3, dx = e.x - p.x, dy = e.y - p.y;
      if (dx * dx + dy * dy < rr * rr) { hurt(); break; }
    }
    if (p.inv <= 0) for (const b of G.bul) {
      if (b.dead) continue;
      const rr = p.r + b.r - 1, dx = b.x - p.x, dy = b.y - p.y;
      if (dx * dx + dy * dy < rr * rr) { b.dead = true; hurt(); break; }
    }
  }
  // 片づけ
  G.en = G.en.filter(e => !e.dead);
  G.bul = G.bul.filter(b => !b.dead);
  G.picks = G.picks.filter(q => !q.dead);

  if (G.pending > 0 && G.state === 'play' && !(G.slow > 0)) { G.state = 'levelup'; G.ix = G.iy = 0; HOOK.levelUp(rollChoices()); }
}

/* ---------- レベルアップ ---------- */
function rollChoices() {
  const pool = UPG.filter(u => lv(u.id) < u.max && (!u.minT || G.t >= u.minT));
  for (let i = pool.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const out = pool.slice(0, 3).map(u => ({ id: u.id, name: u.name, desc: u.desc(lv(u.id) + 1), lvl: lv(u.id) + 1, max: u.max }));
  const p = G.p;
  if (p.hp < p.maxHp && Math.random() < (p.hp === 1 ? 1 : 0.45)) {
    const h = { id: 'heal', name: 'ひとやすみ', desc: 'ハートを2つ回復する', lvl: 0, max: 0 };
    if (out.length >= 3) out[2] = h; else out.push(h);
  }
  if (out.length < 3) out.push({ id: 'bonus', name: 'ほしくず', desc: 'スコア +1000', lvl: 0, max: 0 });
  return out;
}
function applyChoice(id) {
  if (id === 'heal') heal(2);
  else if (id === 'bonus') G.score += 1000;
  else {
    G.up[id] = lv(id) + 1;
    if (id === 'heart') { G.p.maxHp++; G.p.hp = G.p.maxHp; }
    if (id === 'shield') G.p.shieldUp = true;
  }
  G.pending--;
  if (G.pending > 0) HOOK.levelUp(rollChoices());
  else { G.state = 'play'; G.p.inv = Math.max(G.p.inv, 1.0); HOOK.resume(); }
}

/* ---------- 自動操縦（タイトルのデモと、むずかしさの試験に使う） ---------- */
function botDir() {
  // 人の遊び方に近い動き：近くの群れを通る円を1つ決めて、その円をなぞる。前にいる敵・弾・壁はよける。
  const p = G.p, b = G.bot;
  const Rc = tailMax() / TAU * 0.78;
  b.age = (b.age || 0) + 1 / 60;
  if (!b.c || (G.trail.length < 3 && b.age > 0.4) || b.age > 6) {
    let cx = 0, cy = 0, n = 0, near = null, nd = 1e9;
    for (const e of G.en) {
      if (e.dead || !e.inside) continue;
      const d = hyp(e.x - p.x, e.y - p.y);
      if (d < nd) { nd = d; near = e; }
      if (d < 260) { const w = 1 / (40 + d); cx += e.x * w; cy += e.y * w; n += w; }
    }
    let nx, ny;
    if (n > 0) { nx = cx / n - p.x; ny = cy / n - p.y; }
    else if (near) { nx = near.x - p.x; ny = near.y - p.y; }
    else { nx = W / 2 - p.x; ny = H / 2 - p.y; }
    let l = hyp(nx, ny);
    if (l < 1) { const a = rnd(TAU); nx = Math.cos(a); ny = Math.sin(a); l = 1; }
    b.c = { x: clamp(p.x + nx / l * Rc, Rc + 18, W - Rc - 18), y: clamp(p.y + ny / l * Rc, Rc + 18, H - Rc - 18) };
    if (G.demo) {
      if (H > W) b.c.y = clamp(b.c.y, H * 0.74, H - Rc - 18);
      else b.c.x = clamp(b.c.x, W * 0.66, W - Rc - 18);
    }
    b.age = 0; b.side = Math.random() < 0.5 ? 1 : -1;
  }
  let dx = p.x - b.c.x, dy = p.y - b.c.y; const d = hyp(dx, dy) || 1; dx /= d; dy /= d;
  const err = clamp((d - Rc) / Rc * 2.2, -1, 1);
  let vx = -dy * b.side - dx * err, vy = dx * b.side - dy * err;
  const hl = hyp(vx, vy) || 1; vx /= hl; vy /= hl;
  const hx = vx, hy = vy;
  if (!G.demo) for (const e of G.en) {
    if (e.dead) continue;
    const ex = e.x - p.x, ey = e.y - p.y, ed = hyp(ex, ey), safe = e.r + 40;
    if (ed < safe && ed > 0.1 && (ex * hx + ey * hy) / ed > -0.3) { const w = (1 - ed / safe) * 3; vx -= ex / ed * w; vy -= ey / ed * w; }
  }
  for (const q of G.bul) {
    const ex = q.x - p.x, ey = q.y - p.y, ed = hyp(ex, ey);
    if (ed < 42 && ed > 0.1) { const w = (1 - ed / 42) * 3; vx -= ex / ed * w; vy -= ey / ed * w; }
  }
  const m = 40;
  if (p.x < m) vx += (1 - p.x / m) * 2; if (p.x > W - m) vx -= (1 - (W - p.x) / m) * 2;
  if (p.y < m) vy += (1 - p.y / m) * 2; if (p.y > H - m) vy -= (1 - (H - p.y) / m) * 2;
  const l2 = hyp(vx, vy);
  if (l2 > 0.01) { vx /= l2; vy /= l2; }
  return { x: vx, y: vy };
}
