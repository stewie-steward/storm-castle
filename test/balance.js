// Bot games against the swarm, run with: node test/balance.js
// Prints survival time and score per strategy and difficulty (20 seeds each).
const Sim = require('../sim.js');
const MAX = 60 * 60 * 20; // 20 minutes cap
// slots: 0-5 buildings (4/5 are the two nearest the gate), 6-13 towers: 12/13 flank the gate, 9/11 lower west/east wall, 8/10 upper, 6/7 north
const S = {
  'no defence': () => [],
  'towers only': () => [['b', 12, 'a'], ['b', 13, 'a'], ['b', 9, 'a'], ['b', 11, 'a'], ['b', 8, 'a'], ['b', 10, 'a'], ['b', 6, 'a'], ['b', 7, 'a']],
  'crossbows only': () => [['b', 12, 'a'], ['b', 13, 'x'], ['b', 9, 'x'], ['b', 11, 'x'], ['b', 8, 'x'], ['b', 10, 'x'], ['b', 6, 'x'], ['b', 7, 'x']],
  'balanced': () => [['b', 12, 'a'], ['b', 13, 'a'], ['b', 4, 'B'], ['b', 5, 'A'], ['b', 2, 'F'], ['b', 9, 'x'], ['b', 11, 'x'], ['b', 3, 'H'], ['b', 0, 'W'], ['b', 8, 'a'], ['b', 10, 'a']],
  'archery + bowyer': () => [['b', 12, 'a'], ['b', 4, 'A'], ['b', 5, 'A'], ['b', 0, 'W'], ['b', 1, 'W'], ['b', 13, 'x'], ['b', 3, 'H'], ['b', 2, 'F'], ['b', 9, 'x'], ['b', 11, 'x'], ['b', 8, 'x'], ['b', 10, 'x']],
};
// a bot works through its priority list: it builds the first missing item it can afford (so destroyed towers are rebuilt) and repairs the gate
function run(plan, diff, seed) {
  const g = Sim.newGame({ seed, difficulty: diff });
  const list = plan();
  while (!g.over && g.tick < MAX) {
    if (g.tick % 30 === 0) {
      if (g.gate.hp <= 0 || g.gate.hp < 500) Sim.act(g, { a: 'g' });
      for (const [, s, k] of list) {
        const has = s < Sim.NB ? g.bld[s] : g.towers[s - Sim.NB];
        if (has) continue;
        Sim.act(g, { a: 'b', s, k }); break; // build it, or wait for the gold
      }
    }
    Sim.tick(g);
  }
  return { t: g.tick / 60, score: Sim.score(g), kills: g.kills, capped: !g.over };
}
const N = +process.env.SEEDS || 20, only = process.env.DIFF;
const seeds = Array.from({ length: N }, (_, i) => 1000 + i);
for (const diff of only ? [only] : ['easy', 'normal', 'hard']) {
  console.log('--- ' + diff);
  for (const [name, plan] of Object.entries(S)) {
    const r = seeds.map(s => run(plan, diff, s)), avg = k => r.reduce((a, x) => a + x[k], 0) / r.length;
    const ts = r.map(x => x.t).sort((a, b) => a - b);
    console.log(name.padEnd(34), 'avg ' + avg('t').toFixed(0).padStart(4) + ' s, min ' + ts[0].toFixed(0) + ', max ' + ts[ts.length - 1].toFixed(0) + ', score ' + avg('score').toFixed(0) + (r.some(x => x.capped) ? ' (capped runs)' : ''));
  }
}
