'use strict';
/* ほしなわ：描画。sim.js の状態 G を読んで、キャンバスにかく。 */

const cv = document.getElementById('stage');
const ctx = cv.getContext('2d');
const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
let SC = 1, DPR = 1, OX = 0, OY = 0, cssW = 0, cssH = 0;
let starLayer = null, vignette = null;
const twinkles = [];
const GLOW = {};
const FONT = '"Zen Maru Gothic","Hiragino Maru Gothic ProN","Yu Gothic UI",sans-serif';

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
function glowSprite(hex) {
  if (GLOW[hex]) return GLOW[hex];
  const s = 96, c = document.createElement('canvas'); c.width = c.height = s;
  const g = c.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, hexA(hex, 0.6)); gr.addColorStop(0.35, hexA(hex, 0.2)); gr.addColorStop(1, hexA(hex, 0));
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  return GLOW[hex] = c;
}
function glow(x, y, r, hex, a) {
  ctx.globalAlpha = a === undefined ? 1 : a;
  ctx.drawImage(glowSprite(hex), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

function resize() {
  const r = cv.getBoundingClientRect();
  cssW = Math.max(200, r.width || window.innerWidth); cssH = Math.max(200, r.height || window.innerHeight);
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  cv.width = Math.round(cssW * DPR); cv.height = Math.round(cssH * DPR);
  const asp = clamp(cssW / cssH, 0.42, 2.3), oldW = W, oldH = H;
  const area = cssW < 520 ? AREA * 0.87 : AREA;
  W = Math.sqrt(area * asp); H = W / asp;
  SC = Math.min(cssW / W, cssH / H);
  OX = (cssW - W * SC) / 2; OY = (cssH - H * SC) / 2;
  buildLayers();
  if (G && (Math.abs(oldW - W) > 0.5 || Math.abs(oldH - H) > 0.5)) {
    const fx = W / oldW, fy = H / oldH;
    G.p.x *= fx; G.p.y *= fy;
    for (const e of G.en) { e.x *= fx; e.y *= fy; }
    for (const b of G.bul) { b.x *= fx; b.y *= fy; }
    for (const q of G.picks) { q.x *= fx; q.y *= fy; }
    G.trail = []; G.trailLen = 0; G.flashes = []; G.bolts = []; G.meteors = [];
  }
}
function buildLayers() {
  const w = cv.width, h = cv.height;
  starLayer = document.createElement('canvas'); starLayer.width = w; starLayer.height = h;
  const g = starLayer.getContext('2d');
  const n = Math.round(w * h / 9000);
  for (let i = 0; i < n; i++) {
    const x = Math.random() * w, y = Math.random() * h, s = (0.4 + Math.random() * Math.random() * 1.5) * DPR;
    g.fillStyle = Math.random() < 0.2 ? 'rgba(255,227,161,' + (0.3 + Math.random() * 0.6) + ')' : 'rgba(214,224,255,' + (0.2 + Math.random() * 0.6) + ')';
    g.beginPath(); g.arc(x, y, s, 0, TAU); g.fill();
  }
  twinkles.length = 0;
  for (let i = 0; i < 16; i++) twinkles.push({ x: Math.random() * w, y: Math.random() * h, ph: Math.random() * TAU, sp: 0.8 + Math.random() * 1.6 });
  vignette = document.createElement('canvas'); vignette.width = w; vignette.height = h;
  const v = vignette.getContext('2d');
  const gr = v.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.56);
  gr.addColorStop(0, 'rgba(4,5,20,0)'); gr.addColorStop(1, 'rgba(4,5,20,0.5)');
  v.fillStyle = gr; v.fillRect(0, 0, w, h);
}

/* 空の色：夜 → 夜明け */
const SKY = [
  [0,    [7, 9, 36],     [26, 22, 78]],
  [0.45, [10, 14, 52],   [52, 32, 104]],
  [0.8,  [22, 26, 84],   [128, 66, 122]],
  [0.94, [40, 44, 110],  [200, 104, 128]],
  [1,    [92, 128, 198], [255, 194, 146]],
];
function skyAt(p) {
  let i = 0;
  while (i < SKY.length - 2 && p > SKY[i + 1][0]) i++;
  const a = SKY[i], b = SKY[i + 1], f = clamp((p - a[0]) / (b[0] - a[0]), 0, 1);
  const mix = (u, v) => `rgb(${Math.round(lerp(u[0], v[0], f))},${Math.round(lerp(u[1], v[1], f))},${Math.round(lerp(u[2], v[2], f))})`;
  return [mix(a[1], b[1]), mix(a[2], b[2])];
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function render(now) {
  const p = G.p;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  const sky = skyAt(G.skyP), gr = ctx.createLinearGradient(0, 0, 0, cv.height);
  gr.addColorStop(0, sky[0]); gr.addColorStop(1, sky[1]);
  ctx.fillStyle = gr; ctx.fillRect(0, 0, cv.width, cv.height);
  const starA = 1 - smooth(0.72, 1, G.skyP);
  if (starA > 0.01) {
    ctx.globalAlpha = starA; ctx.drawImage(starLayer, 0, 0);
    ctx.fillStyle = '#fff8e1';
    for (const t of twinkles) {
      const a = 0.5 + 0.5 * Math.sin(now * t.sp + t.ph);
      ctx.globalAlpha = starA * a * 0.9;
      const s = (1 + a * 1.4) * DPR;
      ctx.fillRect(t.x - s * 2, t.y - s * 0.25, s * 4, s * 0.5);
      ctx.fillRect(t.x - s * 0.25, t.y - s * 2, s * 0.5, s * 4);
    }
    ctx.globalAlpha = 1;
  }

  let shx = 0, shy = 0;
  if (G.shake > 0.4 && !REDUCED) { shx = rnd(-1, 1) * G.shake; shy = rnd(-1, 1) * G.shake; }
  ctx.setTransform(DPR * SC, 0, 0, DPR * SC, DPR * (OX + shx * SC), DPR * (OY + shy * SC));

  drawMoon();
  drawFlashes();
  drawRings();
  drawPicks(now);
  drawTrail(now);
  for (const m of G.meteors) drawMeteor(m);
  for (const e of G.en) drawEnemy(e, now);
  drawBullets();
  drawPlayer(now);
  drawParts();
  drawBolts();
  drawTexts();

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(vignette, 0, 0);
  if (G.frostT > 0) { ctx.fillStyle = `rgba(150,205,255,${0.09 * Math.min(1, G.frostT)})`; ctx.fillRect(0, 0, cv.width, cv.height); }
  if (G.flash > 0) { ctx.fillStyle = `rgba(255,70,110,${0.3 * G.flash})`; ctx.fillRect(0, 0, cv.width, cv.height); }
  drawStick();
}

function drawMoon() {
  const sp = G.skyP;
  const x = lerp(W * 0.14, W * 0.86, sp), y = H * 0.2 - Math.sin(sp * Math.PI) * H * 0.07 + smooth(0.9, 1, sp) * H * 0.2;
  const a = 0.55 * (1 - smooth(0.9, 1, sp));
  if (a > 0.01) {
    ctx.globalCompositeOperation = 'lighter';
    glow(x, y, 95, '#b9c4ff', a * 0.7);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = a;
    ctx.fillStyle = '#e9e4cf'; ctx.beginPath(); ctx.arc(x, y, 27, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(120,120,160,0.35)';
    ctx.beginPath(); ctx.arc(x - 8, y - 6, 6, 0, TAU); ctx.arc(x + 9, y + 5, 4, 0, TAU); ctx.arc(x - 2, y + 11, 3, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (sp > 0.9) {                       // 夜明けの光
    const f = smooth(0.9, 1, sp);
    ctx.globalCompositeOperation = 'lighter';
    glow(W / 2, H + 30, W * (0.3 + 0.7 * f), '#ffd9a0', f);
    ctx.globalCompositeOperation = 'source-over';
  }
}

function polyPath(poly) {
  ctx.beginPath(); ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
  ctx.closePath();
}
function drawFlashes() {
  ctx.lineJoin = 'round';
  for (const f of G.flashes) {
    const k = 1 - f.t / 0.55;
    polyPath(f.poly);
    if (f.burst > 0) {
      const g = Math.min(1, f.t / 0.22);
      ctx.strokeStyle = `rgba(255,227,161,${0.3 * k})`; ctx.lineWidth = f.burst * 2 * g; ctx.stroke();
    }
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(255,196,96,${(f.n > 0 ? 0.5 : 0.14) * k * k})`; ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(255,240,200,${k})`; ctx.lineWidth = 2 + 3 * k; ctx.stroke();
  }
}
function drawRings() {
  for (const r of G.rings) {
    const f = r.t / r.dur, k = 1 - f;
    ctx.strokeStyle = hexA(r.col, 0.85 * k); ctx.lineWidth = 3 + 10 * k;
    ctx.beginPath(); ctx.arc(r.x, r.y, r.r * (0.15 + 0.85 * Math.sqrt(f)), 0, TAU); ctx.stroke();
    ctx.fillStyle = hexA(r.col, 0.14 * k * k);
    ctx.fill();
  }
}

function star(x, y, ro, ri, pts, rot) {
  ctx.beginPath();
  for (let i = 0; i < pts * 2; i++) {
    const a = rot + i * Math.PI / pts, r = i % 2 ? ri : ro;
    if (i) ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); else ctx.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}
function heartPath(x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.7, y - s * 1.2, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.5, y - s * 0.1, x, y + s * 0.9);
  ctx.closePath();
}
function drawPicks(now) {
  for (const q of G.picks) {
    const blink = q.life < 3 && ((now * 8) | 0) % 2 === 0;
    const a = clamp(q.age / 0.4, 0, 1) * (blink ? 0.35 : 1);
    const pulse = 1 + Math.sin(q.age * 5) * 0.1;
    ctx.globalCompositeOperation = 'lighter';
    glow(q.x, q.y, 38 * pulse, q.kind === 'bomb' ? '#ffe3a1' : '#ff8fa3', a * 0.9);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = a;
    if (q.kind === 'bomb') {
      ctx.fillStyle = '#ffe3a1'; star(q.x, q.y, q.r * 1.25 * pulse, q.r * 0.6, 8, q.age * 1.2); ctx.fill();
      ctx.fillStyle = '#c9772b'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * 0.42, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(255,227,161,0.35)'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 6]);
      ctx.beginPath(); ctx.arc(q.x, q.y, 26 + Math.sin(q.age * 3) * 2, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    } else {
      ctx.fillStyle = '#ff8fa3'; heartPath(q.x, q.y + Math.sin(q.age * 3) * 2, q.r * 0.95 * pulse); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
}

/* 尾。古いほうは細く、みどりがかる。頭に近いほど太く、金色。 */
const TAILCOL = ['#8fe8d0', '#a8ead0', '#c4ebc6', '#dde9b8', '#f2e6ab', '#ffe3a1'];
function drawTrail(now) {
  const tr = G.trail, n = tr.length, p = G.p;
  if (n < 2 || G.state === 'over') return;
  const burn = lv('burn') > 0;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath(); ctx.moveTo(tr[0].x, tr[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(tr[i].x, tr[i].y);
  ctx.lineTo(p.x, p.y);
  ctx.strokeStyle = burn ? `rgba(255,140,70,${0.2 + 0.06 * Math.sin(now * 20)})` : 'rgba(255,214,130,0.13)';
  ctx.lineWidth = burn ? 20 : 16; ctx.stroke();
  ctx.globalCompositeOperation = 'source-over';
  const CH = TAILCOL.length;
  for (let c = 0; c < CH; c++) {
    const i0 = Math.floor(c * (n - 1) / CH), i1 = Math.floor((c + 1) * (n - 1) / CH);
    if (i1 <= i0) continue;
    ctx.beginPath(); ctx.moveTo(tr[i0].x, tr[i0].y);
    for (let i = i0 + 1; i <= i1; i++) ctx.lineTo(tr[i].x, tr[i].y);
    if (c === CH - 1) ctx.lineTo(p.x, p.y);
    ctx.strokeStyle = TAILCOL[c]; ctx.globalAlpha = 0.5 + 0.5 * (c + 1) / CH;
    ctx.lineWidth = 2.2 + 3.6 * (c + 1) / CH; ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#8fe8d0'; ctx.beginPath(); ctx.arc(tr[0].x, tr[0].y, 3.2, 0, TAU); ctx.fill();

  // もうすぐ輪が閉じる、という目じるし
  let acc = 0, j = n - 1;
  while (j > 0 && acc < 70) { acc += hyp(tr[j].x - tr[j - 1].x, tr[j].y - tr[j - 1].y); j--; }
  let bd = 64 * 64, bx = 0, by = 0, found = false;
  for (let k = 0; k < j; k++) {
    const dx = tr[k].x - p.x, dy = tr[k].y - p.y, d2 = dx * dx + dy * dy;
    if (d2 < bd) { bd = d2; bx = tr[k].x; by = tr[k].y; found = true; }
  }
  if (found) {
    const a = 0.45 + 0.3 * Math.sin(now * 14);
    ctx.strokeStyle = `rgba(255,248,225,${a})`; ctx.lineWidth = 1.6; ctx.setLineDash([3, 5]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(bx, by, 6 + 2 * Math.sin(now * 14), 0, TAU); ctx.stroke();
  }
}

function eyes(x, y, gap, s) {
  ctx.fillStyle = '#2a1035';
  ctx.beginPath(); ctx.arc(x - gap, y, s, 0, TAU); ctx.arc(x + gap, y, s, 0, TAU); ctx.fill();
}
function drawEnemy(e, now) {
  if (e.dead) return;
  const p = G.p;
  let dx = p.x - e.x, dy = p.y - e.y; const d = hyp(dx, dy) || 1; dx /= d; dy /= d;
  const col = e.flash > 0 ? '#ffffff' : e.col, r = e.r;
  let a = clamp(e.age / 0.3, 0, 1);
  if ((e.inv > 0 || e.spawnInv > 0) && ((now * 14) | 0) % 2) a *= 0.4;
  let x = e.x, y = e.y;
  ctx.globalAlpha = a;
  switch (e.type) {
    case 'moya': case 'chibi': {
      const w = Math.sin(e.age * 5 + e.seed) * 0.08;
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, r * (1 + w), r * (1 - w), 0, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.ellipse(x - r * 0.3, y - r * 0.4, r * 0.34, r * 0.2, -0.5, 0, TAU); ctx.fill();
      eyes(x + dx * r * 0.22, y + dy * r * 0.22, r * 0.34, Math.max(1.6, r * 0.17));
      break;
    }
    case 'toge': {
      let ax = dx, ay = dy;
      if (e.state === 'aim' || e.state === 'dash') { ax = e.ax; ay = e.ay; }
      if (e.state === 'aim') {
        x += rnd(-1.5, 1.5); y += rnd(-1.5, 1.5);
        const g = ctx.createLinearGradient(x, y, x + ax * 330, y + ay * 330);
        g.addColorStop(0, 'rgba(255,176,87,0.7)'); g.addColorStop(1, 'rgba(255,176,87,0)');
        ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.setLineDash([8, 7]);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + ax * 330, y + ay * 330); ctx.stroke(); ctx.setLineDash([]);
      }
      if (e.state === 'dash') {
        ctx.strokeStyle = 'rgba(255,176,87,0.45)'; ctx.lineWidth = r * 1.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - ax * 46, y - ay * 46); ctx.stroke();
      }
      const an = Math.atan2(ay, ax);
      ctx.fillStyle = col; ctx.beginPath();
      ctx.moveTo(x + Math.cos(an) * r * 1.55, y + Math.sin(an) * r * 1.55);
      ctx.lineTo(x + Math.cos(an + 2.35) * r * 1.2, y + Math.sin(an + 2.35) * r * 1.2);
      ctx.lineTo(x - Math.cos(an) * r * 0.35, y - Math.sin(an) * r * 0.35);
      ctx.lineTo(x + Math.cos(an - 2.35) * r * 1.2, y + Math.sin(an - 2.35) * r * 1.2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2a1035'; ctx.beginPath(); ctx.arc(x + ax * r * 0.35, y + ay * r * 0.35, 2.6, 0, TAU); ctx.fill();
      break;
    }
    case 'kara': {
      if (!e.cracked) {
        ctx.fillStyle = '#5e4db3'; ctx.strokeStyle = col; ctx.lineWidth = 3.2; ctx.lineJoin = 'round';
        ctx.beginPath();
        for (let i = 0; i < 6; i++) { const an = e.seed + i * TAU / 6; if (i) ctx.lineTo(x + Math.cos(an) * r, y + Math.sin(an) * r); else ctx.moveTo(x + Math.cos(an) * r, y + Math.sin(an) * r); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r * 0.56, 0, TAU); ctx.fill();
        eyes(x + dx * 2, y + dy * 2, r * 0.2, 2);
      } else {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.strokeStyle = '#5e4db3'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r + 3, e.seed, e.seed + 1.2); ctx.stroke();
        eyes(x + dx * 3, y + dy * 3, r * 0.34, 2.4);
      }
      break;
    }
    case 'hasami': {
      const an = e.age * (e.cool > 0 ? 4 : 11);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.45, r * 0.34, an, 0, TAU); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.45, r * 0.34, an + Math.PI / 2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#15463a'; ctx.beginPath(); ctx.arc(x, y, r * 0.34, 0, TAU); ctx.fill();
      break;
    }
    case 'futago': {
      const an = e.age * 0.8 + e.seed, o = r * 0.4 + Math.sin(e.age * 3) * 1.5, ox = Math.cos(an) * o, oy = Math.sin(an) * o;
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(x - ox, y - oy, r * 0.74, 0, TAU); ctx.arc(x + ox, y + oy, r * 0.74, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2a1035';
      ctx.beginPath(); ctx.arc(x - ox + dx * 3, y - oy + dy * 3, 2.6, 0, TAU); ctx.arc(x + ox + dx * 3, y + oy + dy * 3, 2.6, 0, TAU); ctx.fill();
      break;
    }
    case 'medama': {
      if (e.fireT < 0.5 && e.inside) { ctx.globalCompositeOperation = 'lighter'; glow(x, y, r * 2.6, '#ff6b6b', a * (1 - e.fireT / 0.5)); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a; }
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff3ee'; ctx.beginPath(); ctx.arc(x, y, r * 0.64, 0, TAU); ctx.fill();
      ctx.fillStyle = '#2a1035'; ctx.beginPath(); ctx.arc(x + dx * r * 0.26, y + dy * r * 0.26, r * 0.32, 0, TAU); ctx.fill();
      break;
    }
    case 'boss': {
      if (e.state === 'aim') {
        ctx.strokeStyle = 'rgba(255,93,143,0.22)'; ctx.lineWidth = r * 2; ctx.lineCap = 'butt';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + e.ax * 340, y + e.ay * 340); ctx.stroke();
        x += rnd(-2, 2); y += rnd(-2, 2);
      }
      ctx.globalCompositeOperation = 'lighter'; glow(x, y, r * 2.3, '#ff5d8f', a * 0.55); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = a;
      ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#1c0f33'; ctx.strokeStyle = '#ff5d8f'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
      // 目
      ctx.fillStyle = '#ffe3a1'; ctx.beginPath(); ctx.arc(x + dx * 6, y - r * 0.2 + dy * 6, r * 0.3, 0, TAU); ctx.fill();
      ctx.fillStyle = '#1c0f33'; ctx.beginPath(); ctx.arc(x + dx * 11, y - r * 0.2 + dy * 11, r * 0.14, 0, TAU); ctx.fill();
      // 口（ぎざぎざ）
      ctx.strokeStyle = '#ff5d8f'; ctx.lineWidth = 3; ctx.lineJoin = 'miter';
      ctx.beginPath();
      for (let i = 0; i <= 6; i++) { const mx = x - r * 0.5 + i * r / 6, my = y + r * 0.42 + (i % 2 ? -5 : 4) + Math.sin(now * 6) * 1.5; if (i) ctx.lineTo(mx, my); else ctx.moveTo(mx, my); }
      ctx.stroke();
      // のこりの体力
      for (let i = 0; i < e.maxHp; i++) {
        const an = -Math.PI / 2 + (i - (e.maxHp - 1) / 2) * 0.3;
        ctx.fillStyle = i < e.hp ? '#ffe3a1' : 'rgba(255,227,161,0.2)';
        ctx.beginPath(); ctx.arc(x + Math.cos(an) * (r + 12), y + Math.sin(an) * (r + 12), 3.6, 0, TAU); ctx.fill();
      }
      break;
    }
  }
  if (G.frostT > 0 && !e.boss) {
    ctx.fillStyle = 'rgba(170,220,255,0.42)'; ctx.beginPath(); ctx.arc(e.x, e.y, r * 0.9, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawBullets() {
  if (!G.bul.length) return;
  ctx.fillStyle = 'rgba(255,107,107,0.35)';
  ctx.beginPath(); for (const b of G.bul) { ctx.moveTo(b.x + b.r * 1.9, b.y); ctx.arc(b.x, b.y, b.r * 1.9, 0, TAU); } ctx.fill();
  ctx.fillStyle = '#ff7a6b';
  ctx.beginPath(); for (const b of G.bul) { ctx.moveTo(b.x + b.r, b.y); ctx.arc(b.x, b.y, b.r, 0, TAU); } ctx.fill();
  ctx.fillStyle = '#fff3ee';
  ctx.beginPath(); for (const b of G.bul) { ctx.moveTo(b.x + b.r * 0.45, b.y); ctx.arc(b.x, b.y, b.r * 0.45, 0, TAU); } ctx.fill();
}
function drawMeteor(m) {
  const f = clamp(m.t / 0.55, 0, 1);
  ctx.strokeStyle = `rgba(255,227,161,${0.3 + 0.4 * f})`; ctx.lineWidth = 1.6; ctx.setLineDash([5, 6]);
  ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  if (f < 1) {
    const sx = m.x + (1 - f) * 150, sy = m.y - (1 - f) * 420;
    ctx.strokeStyle = 'rgba(255,236,180,0.8)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 22, sy - 62); ctx.stroke();
    ctx.fillStyle = '#fff8e1'; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, TAU); ctx.fill();
  }
}
function drawPlayer(now) {
  const p = G.p;
  if (G.state === 'over') return;
  const blink = p.inv > 0 && ((now * 16) | 0) % 2 === 0;
  ctx.globalCompositeOperation = 'lighter';
  glow(p.x, p.y, 40, '#ffe3a1', blink ? 0.35 : 1);
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = blink ? 0.45 : 1;
  ctx.fillStyle = '#ffe3a1'; star(p.x, p.y, p.r * 1.7, p.r * 0.62, 4, now * 1.4); ctx.fill();
  ctx.fillStyle = '#fff8e1'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 0.86, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  const sl = lv('shield');
  if (sl > 0) {
    ctx.lineWidth = 2.2;
    if (p.shieldUp) {
      ctx.strokeStyle = `rgba(143,232,208,${0.7 + 0.2 * Math.sin(now * 4)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 10, 0, TAU); ctx.stroke();
    } else {
      const f = 1 - clamp(p.shieldT / (26 - 5 * sl), 0, 1);
      ctx.strokeStyle = 'rgba(143,232,208,0.3)';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r + 10, -Math.PI / 2, -Math.PI / 2 + TAU * f); ctx.stroke();
    }
  }
  const ns = lv('sat');
  for (let i = 0; i < ns; i++) {
    const a = G.t * 2.6 + i / ns * TAU, sx = p.x + Math.cos(a) * 54, sy = p.y + Math.sin(a) * 54;
    ctx.globalCompositeOperation = 'lighter'; glow(sx, sy, 18, '#ffe3a1', 0.9); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#ffe3a1'; star(sx, sy, 7.5, 3.4, 4, -now * 3); ctx.fill();
  }
}
function drawParts() {
  ctx.globalCompositeOperation = 'lighter';
  for (const q of G.parts) {
    const k = 1 - q.t / q.life;
    ctx.globalAlpha = k; ctx.fillStyle = q.col;
    const s = q.size * (0.4 + 0.6 * k);
    ctx.beginPath(); ctx.arc(q.x, q.y, s, 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
function drawBolts() {
  if (!G.bolts.length) return;
  ctx.lineJoin = 'miter'; ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (const b of G.bolts) {
    const k = 1 - b.t / 0.28;
    ctx.beginPath(); ctx.moveTo(b.pts[0].x, b.pts[0].y);
    for (let i = 1; i < b.pts.length; i++) ctx.lineTo(b.pts[i].x, b.pts[i].y);
    ctx.strokeStyle = `rgba(150,200,255,${0.4 * k})`; ctx.lineWidth = 9; ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${k})`; ctx.lineWidth = 2.4; ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
}
function drawTexts() {
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  for (const t of G.texts) {
    const f = t.t / t.life, a = f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3, pop = f < 0.12 ? 0.6 + f / 0.12 * 0.4 : 1;
    ctx.globalAlpha = a;
    ctx.font = `900 ${Math.round(t.size * pop)}px ${FONT}`;
    ctx.strokeStyle = 'rgba(8,10,36,0.85)'; ctx.lineWidth = 4; ctx.strokeText(t.str, t.x, t.y);
    ctx.fillStyle = t.col; ctx.fillText(t.str, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}
function drawStick() {
  const s = typeof input !== 'undefined' ? input.stick : null;
  if (!s || G.state !== 'play' || G.demo) return;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.strokeStyle = 'rgba(255,248,225,0.2)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(s.ox, s.oy, 40, 0, TAU); ctx.stroke();
  ctx.fillStyle = 'rgba(255,248,225,0.22)';
  ctx.beginPath(); ctx.arc(s.x, s.y, 17, 0, TAU); ctx.fill();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
