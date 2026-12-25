'use strict';
/* ほしなわ：音。すべて WebAudio で合成する（素材ファイルは使わない）。 */

const AU = {
  ctx: null, on: true, master: null, sfx: null, mus: null, noiseBuf: null,
  timer: null, nextBar: 0, bar: 0, music: false, intense: false,
  quiet: () => false,           // main.js が差しかえる（デモ中・早回し中は鳴らさない）
};
const BAR = 3.0;                // 1小節の長さ（秒）
const C4 = 261.63;
const semi = (n, base = C4) => base * Math.pow(2, n / 12);

function auInit() {
  if (AU.ctx) {
    if (AU.ctx.state !== 'running') AU.ctx.resume().catch(() => {});   // iPhone では、ほかのアプリから戻ると止まっていることがある
    return;
  }
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return;
    const c = AU.ctx = new C();
    AU.master = c.createGain(); AU.master.gain.value = AU.on ? 1 : 0; AU.master.connect(c.destination);
    AU.sfx = c.createGain(); AU.sfx.gain.value = 0.5; AU.sfx.connect(AU.master);
    AU.mus = c.createGain(); AU.mus.gain.value = 0.34; AU.mus.connect(AU.master);
    const len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    AU.noiseBuf = buf;
    AU.nextBar = c.currentTime + 0.15;
    AU.timer = setInterval(musicTick, 120);
    if (c.state === 'suspended') c.resume().catch(() => {});
  } catch (e) { AU.ctx = null; }
}

function auSetOn(on) {
  AU.on = on;
  if (AU.ctx && AU.master) AU.master.gain.setTargetAtTime(on ? 1 : 0, AU.ctx.currentTime, 0.03);
}

/* 1音。at は AudioContext の絶対時刻。 */
function toneAt(f, dur, type, vol, at, slide, dest, attack) {
  const c = AU.ctx; if (!c) return;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(f, at);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + (attack || 0.008));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g); g.connect(dest || AU.sfx);
  o.start(at); o.stop(at + dur + 0.04);
}
function tone(f, dur, type, vol, when, slide) {
  if (!AU.ctx || !AU.on || AU.quiet()) return;
  toneAt(f, dur, type, vol, AU.ctx.currentTime + (when || 0), slide);
}
function noise(dur, vol, when, f0, f1, kind) {
  const c = AU.ctx; if (!c || !AU.on || AU.quiet()) return;
  const t = c.currentTime + (when || 0);
  const s = c.createBufferSource(); s.buffer = AU.noiseBuf; s.loop = true;
  const fl = c.createBiquadFilter(); fl.type = kind || 'lowpass';
  fl.frequency.setValueAtTime(f0, t);
  if (f1) fl.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(AU.sfx);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

const SFX = {
  /* 輪を閉じた音。n は倒した数（0 は空ぶり）。多いほど音が高くのぼる。 */
  loop(n) {
    if (n <= 0) { tone(330, 0.1, 'sine', 0.1, 0, 0.6); return; }
    const k = Math.min(n, 9), off = n >= 6 ? 2 : 0;
    for (let i = 0; i < k; i++) tone(semi(PENTA[Math.min(i + off, 10)] + 12), 0.24, 'triangle', 0.2, i * 0.045);
    if (n >= 5) noise(0.3, 0.1, 0, 5000, 900);
  },
  pop() { tone(620 + Math.random() * 240, 0.08, 'triangle', 0.09, 0, 1.6); },
  hurt() { tone(170, 0.4, 'sawtooth', 0.28, 0, 0.35); noise(0.32, 0.3, 0, 1200, 120); },
  block() { tone(880, 0.22, 'sine', 0.2, 0, 0.5); tone(1320, 0.3, 'sine', 0.12, 0.03, 0.7); },
  shieldUp() { tone(660, 0.18, 'sine', 0.08, 0, 1.5); },
  heal() { tone(semi(12), 0.16, 'sine', 0.18); tone(semi(19), 0.26, 'sine', 0.18, 0.1); },
  level() { [12, 16, 19, 24].forEach((s, i) => tone(semi(s), 0.3, 'triangle', 0.2, i * 0.07)); },
  pick() { tone(semi(24), 0.12, 'triangle', 0.16); tone(semi(31), 0.2, 'triangle', 0.14, 0.06); },
  warn() { for (let i = 0; i < 4; i++) tone(i % 2 ? 147 : 110, 0.34, 'sawtooth', 0.16, i * 0.4); },
  bossHit() { tone(220, 0.3, 'square', 0.14, 0, 0.5); tone(233, 0.3, 'square', 0.12, 0, 0.5); noise(0.25, 0.2, 0, 2400, 300); },
  bossDie() {
    noise(1.1, 0.34, 0, 3000, 80);
    tone(180, 0.9, 'sawtooth', 0.2, 0, 0.25);
    [12, 16, 19, 24, 28].forEach((s, i) => tone(semi(s), 0.4, 'triangle', 0.2, 0.5 + i * 0.09));
  },
  boom(v) { noise(0.5, 0.3 * v, 0, 1800, 90); tone(110, 0.4, 'sine', 0.3 * v, 0, 0.4); },
  cut() { tone(1900, 0.035, 'square', 0.1); tone(2400, 0.05, 'square', 0.1, 0.06); },
  bolt() { noise(0.14, 0.2, 0, 3500, 0, 'highpass'); tone(1300, 0.16, 'sawtooth', 0.09, 0, 0.3); },
  crack() { noise(0.1, 0.22, 0, 2600, 0, 'bandpass'); tone(300, 0.1, 'square', 0.1, 0, 0.6); },
  dash() { noise(0.2, 0.12, 0, 700, 2600, 'bandpass'); },
  aim() { tone(520, 0.5, 'sawtooth', 0.07, 0, 1.8); },
  shoot() { tone(430, 0.12, 'square', 0.05, 0, 0.5); },
  frost() { [31, 36, 40].forEach((s, i) => tone(semi(s), 0.28, 'sine', 0.07, i * 0.04)); },
  over() { [12, 9, 5, 0].forEach((s, i) => tone(semi(s), 0.5, 'triangle', 0.2, i * 0.2)); },
  clear() { [12, 16, 19, 24, 19, 24, 28, 36].forEach((s, i) => tone(semi(s), 0.5, 'triangle', 0.2, 0.9 + i * 0.13)); },
};

/* 画面のボタンの音（デモ中でも鳴らす） */
function uiClick() {
  if (!AU.ctx || !AU.on) return;
  toneAt(semi(19), 0.09, 'triangle', 0.14, AU.ctx.currentTime);
}

/* ---------- 音楽：4つの和音をくり返す、静かな伴奏 ---------- */
const CHORDS = [[5, 9, 12, 16], [7, 11, 14, 16], [9, 12, 16, 19], [4, 7, 11, 14]];
const ARP = [0, 2, 1, 3, 2, 3, 1, 2];

function musicTick() {
  const c = AU.ctx;
  if (!c || c.state !== 'running') return;
  if (AU.nextBar < c.currentTime) AU.nextBar = c.currentTime + 0.05;
  while (AU.nextBar < c.currentTime + 0.4) {
    if (AU.music && AU.on) scheduleBar(AU.nextBar, AU.bar);
    AU.bar++;
    AU.nextBar += BAR;
  }
}
function scheduleBar(t, bar) {
  const ch = CHORDS[bar % 4];
  toneAt(semi(ch[0] - 24), BAR * 0.96, 'triangle', 0.2, t, 0, AU.mus, 0.05);
  toneAt(semi(ch[1] - 12), BAR, 'sine', 0.07, t, 0, AU.mus, 0.4);
  toneAt(semi(ch[2] - 12), BAR, 'sine', 0.06, t, 0, AU.mus, 0.4);
  const steps = AU.intense ? 16 : 8;
  for (let i = 0; i < steps; i++) {
    const j = i % 8;
    const s = ch[ARP[j]] + (j >= 4 ? 12 : 0) + (AU.intense && i >= 8 ? 12 : 0);
    toneAt(semi(s), BAR / steps * 1.6, AU.intense ? 'triangle' : 'sine', AU.intense ? 0.045 : 0.06, t + i * BAR / steps, 0, AU.mus, 0.015);
  }
}
