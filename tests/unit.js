// 輪の判定の試験
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const src = ['js/audio.js', 'js/sim.js'].map(f => fs.readFileSync(path.join(root, f), 'utf8').replace("'use strict';", '')).join('\n');
const harness = `
const res = [];
const ok = (name, cond, extra) => res.push((cond ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
function fresh() { SIM = true; newGame(false); G.spawnT = 1e9; G.eventT = 1e9; G.bombT = 1e9; G.heartT = 1e9; G.nextBoss = 1e9; G.p.x = 300; G.p.y = 300; G.trail = []; G.trailLen = 0; }
function circle(R, secs, cx, cy) {   // 中心 (cx,cy) のまわりを半径 R で回る
  const dt = 1 / 60; let loops = 0, before = G.flashes.length;
  for (let i = 0; i < secs * 60; i++) {
    let dx = G.p.x - cx, dy = G.p.y - cy; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const err = Math.max(-1, Math.min(1, (d - R) / R * 3));
    let vx = -dy - dx * err, vy = dx - dy * err; const l = Math.hypot(vx, vy); G.ix = vx / l; G.iy = vy / l;
    G.p.hp = G.p.maxHp; G.p.inv = 9;
    update(dt);
  }
  return G.flashes.length - before;
}
// 1. 円をかけば輪が閉じる
fresh(); G.p.x = 360; G.p.y = 300;
let n = circle(60, 4, 300, 300);
ok('円をかくと輪が閉じる', n >= 1, 'loops=' + n);
// 2. 円が大きすぎると閉じない（尾の長さ 520 より長い）
fresh(); G.p.x = 300 + 110; G.p.y = 300;
n = circle(110, 6, 300, 300);
ok('尾より大きい円は閉じない', n === 0, 'loops=' + n + ' 円周=' + Math.round(2 * Math.PI * 110));
// 3. 中の敵は倒れ、外の敵は残る
fresh(); G.p.x = 360; G.p.y = 300;
const a = spawn('kara', 300, 300, { spd: 0, inside: true, age: 5 }); a.hp = 1;
const b = spawn('kara', 500, 300, { spd: 0, inside: true, age: 5 });
n = circle(60, 3, 300, 300);
ok('中の敵だけ倒れる', a.dead && !b.dead, 'kills=' + G.kills + ' score=' + G.score);
// 4. からつきは2回で倒れる
fresh(); G.p.x = 360; G.p.y = 300;
const k = spawn('kara', 300, 300, { spd: 0, inside: true, age: 5 });
circle(60, 2.2, 300, 300); const mid = k.hp + '/' + k.cracked + '/' + k.dead;
k.spd = 0; circle(60, 4, k.x, k.y);
ok('からつきは2回で倒れる', mid === '1/true/false' && k.dead, 'after1=' + mid);
// 5. 行って戻るだけでは輪にならない
fresh();
for (let i = 0; i < 60; i++) { G.ix = 1; G.iy = 0; update(1 / 60); }
for (let i = 0; i < 60; i++) { G.ix = -1; G.iy = 0; update(1 / 60); }
ok('行って戻るだけでは輪にならない', G.flashes.length === 0, 'flashes=' + G.flashes.length + ' trailPts=' + G.trail.length + ' len=' + Math.round(G.trailLen));
// 6. ボス：大きな輪で1ダメージ、小さい輪ではダメージなし
fresh(); G.p.x = 300 + 70; G.p.y = 300;
let boss = spawn('boss', 300, 300, { hp: 5, maxHp: 5, boss: true, tier: 0, patT: 1e9, pat: 0, pause: 1e9, spiral: 0, inside: true, age: 5 }); G.boss = boss;
circle(70, 2.4, 300, 300);
ok('ボスは大きな輪で1ダメージ', boss.hp === 4, 'hp=' + boss.hp);
// 7. 動くボスも、ふつうの尾で囲める（ボスは自分を追ってくる）
let wins = 0;
for (let t = 0; t < 20; t++) {
  fresh(); G.p.x = 400; G.p.y = 400;
  boss = spawn('boss', 400 + 150 * Math.cos(t), 400 + 150 * Math.sin(t), { hp: 5, maxHp: 5, boss: true, tier: 0, patT: 1e9, pat: 0, pause: 0, spiral: 0, inside: true, age: 5 }); G.boss = boss;
  // ボスの今の位置を中心に、半径 72 で回る（中心は毎こま追いかける＝人が目でねらう動き）
  const dt = 1 / 60;
  for (let i = 0; i < 60 * 4 && boss.hp === 5; i++) {
    let dx = G.p.x - boss.x, dy = G.p.y - boss.y; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const err = Math.max(-1, Math.min(1, (d - 72) / 72 * 3));
    let vx = -dy - dx * err, vy = dx - dy * err; const l = Math.hypot(vx, vy); G.ix = vx / l; G.iy = vy / l;
    G.p.hp = G.p.maxHp; G.p.inv = 9; update(dt);
  }
  if (boss.hp < 5) wins++;
}
ok('追ってくるボスを4秒以内に囲める', wins >= 18, wins + '/20');
// 8. はさみが尾を切る
fresh(); G.p.x = 100; G.p.y = 300;
for (let i = 0; i < 100; i++) { G.ix = 1; G.iy = 0; update(1 / 60); }
const len0 = G.trailLen;
const h = spawn('hasami', 200, 330, { inside: true, age: 5 });
for (let i = 0; i < 60; i++) { G.ix = 0; G.iy = 0; G.p.inv = 9; update(1 / 60); }
ok('はさみが尾を切る', G.trailLen < len0 - 20, 'before=' + Math.round(len0) + ' after=' + Math.round(G.trailLen));
// 9. 強化：レベルアップの候補が3つ出て、選ぶと進む
fresh(); let got = null; HOOK.levelUp = l => { got = l; };
addXP(5); G.slow = 0; update(1 / 60);
const st1 = G.state; applyChoice(got[0].id);
ok('レベルアップで3つの候補が出て、選ぶと再開する', st1 === 'levelup' && got.length === 3 && G.state === 'play' && G.level === 2, 'choices=' + got.map(c => c.name).join(','));
return res;
`;
console.log(new Function(src + harness)().join('\n'));
