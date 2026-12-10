// Bot games against the swarm, run with: node test/balance.js
// Prints survival time and score per strategy and difficulty (SEEDS seeds each, default 20).
const Sim = require('../sim.js');
const MAX = 60 * 60 * 20; // 20 minutes cap
// slots: 0-5 buildings (4/5 are the two nearest the gate), 6-13 small towers (12/13 flank the gate, 9/11 lower west/east wall, 8/10 upper, 6/7 north),
// 14-17 big towers (14 NW, 15 NE, 16 SW, 17 SE). Plan item: [slot, code, wanted level]
const S = {
  'no defence': () => [],
  'small towers only': () => [[12, 'a', 1], [13, 'a', 1], [9, 'a', 1], [11, 'a', 1], [8, 'a', 1], [10, 'a', 1], [6, 'a', 1], [7, 'a', 1]],
  'small towers, upgraded': () => [[12, 'a', 1], [13, 'a', 1], [9, 'a', 1], [11, 'a', 1], [8, 'a', 1], [10, 'a', 1], [6, 'a', 1], [7, 'a', 1], [12, 'a', 4], [13, 'a', 4], [9, 'a', 4], [11, 'a', 4], [8, 'a', 4], [10, 'a', 4], [6, 'a', 4], [7, 'a', 4]],
  'big crossbows only': () => [[16, 'x', 1], [17, 'x', 1], [14, 'x', 1], [15, 'x', 1]],
  'big catapults only': () => [[16, 'c', 1], [17, 'c', 1], [14, 'c', 1], [15, 'c', 1]],
  'barracks + archery': () => [[4, 'B', 4], [5, 'A', 4], [2, 'B', 4], [3, 'A', 4]],
  'balanced': () => [[12, 'a', 1], [13, 'a', 1], [4, 'B', 2], [5, 'A', 2], [0, 'F', 1], [16, 'x', 1], [17, 'x', 1], [3, 'H', 1], [1, 'R', 1], [9, 'a', 1], [11, 'a', 1], [14, 'c', 1], [15, 'c', 1]],
  'full build, upgraded': () => [[12, 'a', 1], [13, 'a', 1], [5, 'A', 2], [0, 'F', 2], [1, 'R', 2], [16, 'x', 2], [17, 'x', 2], [4, 'A', 3], [3, 'H', 2], [2, 'T', 1], [9, 'a', 2], [11, 'a', 2],
    [14, 'c', 2], [15, 'c', 2], [5, 'A', 4], [1, 'R', 4], [16, 'x', 4], [17, 'x', 4], [0, 'F', 4], [14, 'c', 4], [15, 'c', 4], [4, 'A', 4]],
};
// a bot works through its priority list: it builds the first missing item it can afford (so destroyed towers are rebuilt),
// upgrades to the wanted level, and repairs the gate
function run(plan, diff, seed) {
  const g = Sim.newGame({ seed, difficulty: diff });
  const list = plan();
  while (!g.over && g.tick < MAX) {
    if (g.tick % 30 === 0) {
      if (g.gate.hp <= 0 || g.gate.hp < 500) Sim.act(g, { a: 'g' });
      for (const [s, k, lvl] of list) {
        const it = Sim.itemAt(g, s);
        if (!it) { Sim.act(g, { a: 'b', s, k }); break; }       // build it, or wait for the gold
        if ((it.lvl || 1) < lvl) { if (g.gate.hp >= 500) Sim.act(g, { a: 'u', s }); break; }   // saves for the gate first
      }
    }
    Sim.tick(g);
  }
  return { t: g.tick / 60, score: Sim.score(g), kills: g.kills, bosses: g.bossKills, capped: !g.over };
}
const N = +process.env.SEEDS || 20, only = process.env.DIFF;
const seeds = Array.from({ length: N }, (_, i) => 1000 + i);
for (const diff of only ? [only] : ['easy', 'normal', 'hard']) {
  console.log('--- ' + diff);
  for (const [name, plan] of Object.entries(S)) {
    if (process.env.ONLY && name !== process.env.ONLY) continue;
    const r = seeds.map(s => run(plan, diff, s)), avg = k => r.reduce((a, x) => a + x[k], 0) / r.length;
    const ts = r.map(x => x.t).sort((a, b) => a - b);
    console.log(name.padEnd(34), 'avg ' + avg('t').toFixed(0).padStart(4) + ' s, min ' + ts[0].toFixed(0) + ', max ' + ts[ts.length - 1].toFixed(0) + ', score ' + avg('score').toFixed(0) + ', bosses ' + avg('bosses').toFixed(1) + (r.some(x => x.capped) ? ' (capped runs)' : ''));
  }
}
