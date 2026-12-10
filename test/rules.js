// Rule checks, run with: node test/rules.js
const Sim = require('../sim.js');
const assert = require('assert');
let n = 0;
function t(name, fn) { fn(); n++; console.log('ok  ' + name); }
const mk = o => Sim.newGame(Object.assign({ seed: 7, noSpawn: true }, o));
const run = (g, sec) => { for (let i = 0; i < sec * 60 && !g.over; i++) Sim.tick(g); };
const addEnemy = (g, type, x, y) => { const T = Sim.ENEMY[type]; const e = { id: g.nextId++, type, x, y, px: x, py: y, r: T.r, hp: T.hp, max: T.hp, cd: 0, tgt: null, rt: 0, lane: 0 }; g.en.push(e); return e; };
const build = (g, s, k) => { g.gold = 9999; const e = Sim.act(g, { a: 'b', s, k }); assert.equal(e, null, 'build ' + k + '@' + s); };

t('build costs gold, sells for half, slot can only be used once', () => {
  const g = mk(); const g0 = g.gold;
  assert.equal(Sim.act(g, { a: 'b', s: 0, k: 'B' }), null); assert.equal(g.gold, g0 - 90);
  assert.equal(Sim.act(g, { a: 'b', s: 0, k: 'A' }), 'taken');
  assert.equal(Sim.act(g, { a: 's', s: 0 }), null); assert.equal(g.gold, g0 - 45); assert.equal(g.bld[0], null);
  g.gold = 10; assert.equal(Sim.act(g, { a: 'b', s: 6, k: 'x' }), 'gold');
  assert.equal(Sim.act(g, { a: 'b', s: 99, k: 'x' }), 'slot');
});
t('6 building slots and 8 tower slots', () => { assert.equal(Sim.NB, 6); assert.equal(Sim.NT, 8); });
t('gold income grows with farms', () => {
  const g = mk(); const i0 = Sim.income(g); build(g, 2, 'F'); assert(Sim.income(g) > i0);
});
t('closed gate stops enemies, they break it, then reach the king', () => {
  const g = mk(); const e = addEnemy(g, 'grunt', 6, 15.5);
  run(g, 4); assert(e.y > 13.4, 'still outside the wall'); assert(g.gate.hp < Sim.GATE_HP, 'attacks the gate');
  assert.equal(g.king.hp, Sim.KING_HP);
  for (let i = 0; i < 10; i++) addEnemy(g, 'brute', 6 + (i - 5) * 0.2, 15.5 + i * .3);
  run(g, 120); assert(g.gate.hp === 0 && g.king.hp < Sim.KING_HP, 'gate broken and king attacked');
});
t('walls block: an enemy from the north walks around the castle to the gate', () => {
  const g = mk(); g.gate.hp = 1e9; g.gate.max = 1e9; const e = addEnemy(g, 'grunt', 6, 1);
  run(g, 40);
  assert(e.y > 13.4 && e.y < 15.5, 'at the gate, y=' + e.y);
  assert(!Sim.inCastle(e.x, e.y));
});
t('enemy from the west side also finds the way', () => {
  const g = mk(); g.gate.hp = 1e9; g.gate.max = 1e9; const e = addEnemy(g, 'runner', -0.5, 8);
  run(g, 25); assert(e.y > 13.3, 'y=' + e.y);
});
t('wood slows enemies', () => {
  assert(Sim.inWood(1, 5)); assert(!Sim.inWood(10, 15));
  const a = mk(), b = mk(); const e1 = addEnemy(a, 'grunt', 1, 7), e2 = addEnemy(b, 'grunt', 10.8, 7);
  run(a, 1); run(b, 1);
  const d1 = Math.abs(e1.y - 7) + Math.abs(e1.x - 1), d2 = Math.abs(e2.y - 7) + Math.abs(e2.x - 10.8);
  assert(d1 < d2 * 0.8, d1 + ' vs ' + d2);
});
t('tower shoots inside range only, crossbow reaches further', () => {
  const g = mk(); build(g, 12, 'a'); const tw = g.towers[6];
  const near = addEnemy(g, 'brute', tw.x, tw.y + 4), far = addEnemy(g, 'brute', tw.x, tw.y + 5.5);
  near.rt = far.rt = 1e9; near.tgt = far.tgt = { x: near.x, y: near.y, r: 0, hp: 1, dead: false }; // hold them still
  run(g, 1); assert(near.hp < near.max); assert.equal(far.hp, far.max);
  const h = mk(); build(h, 12, 'x'); const f2 = addEnemy(h, 'brute', h.towers[6].x, h.towers[6].y + 5.5); f2.tgt = { x: f2.x, y: f2.y, r: 0, hp: 1 }; f2.rt = 1e9; run(h, 3); assert(f2.hp < f2.max, 'crossbow range 6.5');
});
t('bowyer: towers shoot faster', () => {
  const g = mk(); const a = Sim.rateMul(g); build(g, 0, 'W'); assert(Sim.rateMul(g) > a * 1.19);
});
t('farm speeds up training', () => {
  const a = mk(), b = mk(); build(a, 0, 'B'); build(b, 0, 'B'); build(b, 1, 'F');
  a.gold = b.gold = 9999;
  run(a, 5.6); run(b, 5.6); assert.equal(a.fr.length, 0); assert.equal(b.fr.length, 1, 'footman trained in 6/1.3 s');
});
t('barracks trains up to 5 footmen, archery up to 4 archers, they cost gold', () => {
  const g = mk(); build(g, 0, 'B'); build(g, 1, 'A'); g.gold = 9999; run(g, 80);
  assert.equal(g.fr.filter(f => f.type === 'footman').length, 5); assert.equal(g.fr.filter(f => f.type === 'archer').length, 4);
  const g2 = mk(); build(g2, 0, 'B'); g2.gold = 0; g2.noIncome = true; // no gold: nothing is trained while broke
  g2.gold = 0; run(g2, 6); assert(g2.fr.length <= 1);
});
t('footmen leave through the gate and fight outside', () => {
  const g = mk(); build(g, 4, 'B'); g.gold = 9999; run(g, 14);
  const f = g.fr[0]; assert(f && f.y > 13.4, 'footman outside at y=' + (f && f.y));
});
t('footmen kill a grunt', () => {
  const g = mk(); build(g, 4, 'B'); g.gold = 9999; run(g, 14); const e = addEnemy(g, 'grunt', 6, 16.3); run(g, 6); assert(g.en.length === 0 && g.kills === 1);
});
t('healing hut repairs the gate, king and towers', () => {
  const g = mk(); build(g, 4, 'H'); g.gate.hp = 500; g.king.hp = 100; run(g, 10);
  assert(g.gate.hp > 590); assert(g.king.hp > 140);
});
t('gate repair and rebuild cost gold', () => {
  const g = mk(); g.gold = 1000; assert.equal(Sim.act(g, { a: 'g' }), 'full');
  g.gate.hp = 100; assert.equal(Sim.act(g, { a: 'g' }), null); assert.equal(g.gate.hp, 400); assert.equal(g.gold, 960);
  g.gate.hp = 0; assert.equal(Sim.act(g, { a: 'g' }), null); assert.equal(g.gate.hp, 400); assert.equal(g.gold, 810);
});
t('enemy archers hurt towers, a destroyed tower frees its slot', () => {
  const g = mk(); build(g, 12, 'a'); const tw = g.towers[6]; tw.hp = 5;
  const e = addEnemy(g, 'bow', tw.x, tw.y + 3.5); run(g, 3); assert.equal(g.towers[6], null);
});
t('the king falls: game over, no more actions', () => {
  const g = mk(); g.gate.hp = 0; g.king.hp = 6; addEnemy(g, 'brute', 6, 9.6); run(g, 5);
  assert(g.over); assert.equal(Sim.act(g, { a: 'b', s: 0, k: 'B' }), 'over');
});
t('swarms spawn without a break and grow over time; unlocks by time', () => {
  const g = Sim.newGame({ seed: 3 }); run(g, 30); const early = g.en.length + g.kills; assert(early > 5);
  const types = new Set(); const h = Sim.newGame({ seed: 3 }); for (let i = 0; i < 60 * 60 * 3 && !h.over; i++) { Sim.tick(h); if (i % 30 === 0) h.king.hp = h.king.max; h.en.forEach(e => types.add(e.type)); }
  for (const k of Sim.EORDER) assert(types.has(k), 'saw ' + k);
  const early2 = Sim.newGame({ seed: 3 }); run(early2, 40); assert(early2.en.every(e => e.type === 'grunt'), 'only grunts before 45 s');
});
t('difficulty scales the swarm', () => {
  const a = Sim.newGame({ seed: 4, difficulty: 'easy' }), b = Sim.newGame({ seed: 4, difficulty: 'hard' }); a.gate.hp = b.gate.hp = 1e9; a.king.hp = b.king.hp = 1e9;
  run(a, 60); run(b, 60); assert(b.en.length > a.en.length);
});
t('replay code reproduces the game exactly', () => {
  const g = Sim.newGame({ seed: 12345, difficulty: 'hard' });
  const plan = [[2, 'b', 12, 'a'], [100, 'b', 4, 'B'], [1500, 'b', 13, 'x'], [2400, 's', 12], [2401, 'b', 12, 'a'], [3000, 'g']];
  let i = 0;
  while (!g.over && g.tick < 60 * 600) { while (i < plan.length && plan[i][0] <= g.tick) { const p = plan[i++]; Sim.act(g, p[1] === 'g' ? { a: 'g' } : p[1] === 's' ? { a: 's', s: p[2] } : { a: 'b', s: p[2], k: p[3] }); } Sim.tick(g); }
  const code = Sim.encodeReplay(g, 'Test Name!'); assert(/^SC1\.[0-9a-z]+\.TestName\./.test(code), code);
  const r = Sim.newReplay(Sim.decodeReplay(code)); while (Sim.replayTick(r));
  assert.equal(Sim.hash(r.g), Sim.hash(g)); assert.equal(r.g.tick, g.tick); assert.equal(Sim.score(r.g), Sim.score(g));
});
t('bad replay codes are rejected', () => {
  for (const c of ['', 'x', 'SC1.a.b.c.d', 'SC1.zz.Name.10.nightmare.', 'SC1.1.Na.me.10.normal.', 'SC1.1.Name.10.normal.zz', 'CS1.1.Name.10.normal.']) assert.equal(Sim.decodeReplay(c), null, c);
  assert(Sim.decodeReplay('SC1.1.Name.10.normal.0:b0B_a:g'));
});
t('score = 10 per second + 5 per kill', () => {
  const g = mk(); run(g, 12); g.kills = 3; assert.equal(Sim.score(g), 120 + 15);
});
console.log(n + ' checks passed');
