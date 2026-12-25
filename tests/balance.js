// むずかしさの目安：不死身の自動操縦が、1分ごとに何回ぶつかるか・何体倒すか・画面に何体いるか
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const src = ['js/audio.js', 'js/sim.js'].map(f => fs.readFileSync(path.join(root, f), 'utf8').replace("'use strict';", '')).join('\n');
const harness = `
let choices = []; HOOK.levelUp = l => { choices = l; };
let hits = 0; const _h = hurt; hurt = function () { if (G.p.inv <= 0) hits++; _h(); };
function run(sec, noUp) {
  SIM = true; BOT = true; newGame(false); hits = 0;
  const dt = 1 / 60; let guard = 0; const rows = []; let lastHits = 0, lastKills = 0, enSum = 0, enN = 0, enMax = 0;
  while (G.t < sec && guard++ < sec * 80) {
    if (G.state === 'levelup') { if (noUp) { G.pending = 0; G.state = 'play'; } else applyChoice(choices[(Math.random() * choices.length) | 0].id); continue; }
    if (G.state === 'clear') { G.endless = true; G.state = 'play'; G.nextBoss = G.t + 100; }
    if (G.state !== 'play') break;
    G.p.hp = G.p.maxHp;
    const b = botDir(); G.ix = b.x; G.iy = b.y; G.slow = 0;
    update(dt);
    enSum += G.en.length; enN++; if (G.en.length > enMax) enMax = G.en.length;
    if (Math.floor(G.t / 60) > rows.length) { rows.push({ min: rows.length + 1, hits: hits - lastHits, kills: G.kills - lastKills, avgEn: Math.round(enSum / enN), maxEn: enMax, lv: G.level, boss: G.bossIdx }); lastHits = hits; lastKills = G.kills; enSum = 0; enN = 0; enMax = 0; }
  }
  return rows;
}
return run;
`;
const run = new Function(src + harness)();
const N = 5, mins = 8, acc = [];
for (let i = 0; i < N; i++) { const r = run(mins * 60, process.argv[2] === 'noup'); r.forEach((x, j) => { acc[j] = acc[j] || { min: j + 1, hits: 0, kills: 0, avgEn: 0, maxEn: 0, lv: 0, boss: 0 }; for (const k of ['hits', 'kills', 'avgEn', 'maxEn', 'lv', 'boss']) acc[j][k] += x[k] / N; }); }
for (const a of acc) console.log(`min ${a.min}: hits ${a.hits.toFixed(1)}  kills ${a.kills.toFixed(0)}  avgEn ${a.avgEn.toFixed(0)}  maxEn ${a.maxEn.toFixed(0)}  lv ${a.lv.toFixed(1)}  boss ${a.boss.toFixed(1)}`);
