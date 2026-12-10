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
  g.gold = 10; assert.equal(Sim.act(g, { a: 'b', s: 6, k: 'a' }), 'gold');
  assert.equal(Sim.act(g, { a: 'b', s: 99, k: 'x' }), 'slot');
});
t('6 building slots, 8 small and 4 big tower slots', () => { assert.equal(Sim.NB, 6); assert.equal(Sim.NS, 8); assert.equal(Sim.NT, 12); assert.equal(Sim.TSLOTS.length, 12); });
t('small slots take archer towers only, big slots crossbow or catapult only', () => {
  const g = mk(); g.gold = 9999;
  assert.equal(Sim.act(g, { a: 'b', s: 6, k: 'x' }), 'type'); assert.equal(Sim.act(g, { a: 'b', s: 6, k: 'c' }), 'type');
  assert.equal(Sim.act(g, { a: 'b', s: 14, k: 'a' }), 'type');
  assert.equal(Sim.act(g, { a: 'b', s: 14, k: 'x' }), null); assert.equal(Sim.act(g, { a: 'b', s: 17, k: 'c' }), null);
  assert(g.towers[8].big && g.towers[11].big && !g.towers[0]);
  g.gold = 100; assert.equal(Sim.act(g, { a: 'b', s: 15, k: 'x' }), 'gold');
});
t('farms bring more gold', () => {
  const g = mk(); const i0 = Sim.income(g); build(g, 2, 'F'); assert(Sim.income(g) > i0 + 1.1);
  const a = mk(); run(a, 10); const b = mk(); build(b, 2, 'F'); b.gold = a.gold; run(b, 10); assert(b.gold > a.gold + 11);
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
  const h = mk(); build(h, 16, 'x'); const f2 = addEnemy(h, 'brute', h.towers[10].x + 3, h.towers[10].y + 5.5); f2.tgt = { x: f2.x, y: f2.y, r: 0, hp: 1 }; f2.rt = 1e9; run(h, 3); assert(f2.hp < f2.max, 'crossbow range 6.5');
});
t('armory: towers shoot faster, upgrades add more', () => {
  const g = mk(); assert.equal(Sim.rateMul(g), 1); build(g, 0, 'R'); assert(Math.abs(Sim.rateMul(g) - 1.2) < 1e-9);
  assert.equal(Sim.act(g, { a: 'u', s: 0 }), null); assert(Math.abs(Sim.rateMul(g) - 1.3) < 1e-9);
});
t('tavern speeds up training', () => {
  const a = mk(), b = mk(); build(a, 0, 'B'); build(b, 0, 'B'); build(b, 1, 'T');
  run(a, 5.6); run(b, 5.6); assert.equal(a.fr.length, 0); assert.equal(b.fr.length, 1, 'footman trained in 6/1.35 s');
  assert(Sim.trainMul(b) > 1.34);
});
t('farm no longer speeds up training', () => {
  const a = mk(), b = mk(); build(a, 0, 'B'); build(b, 0, 'B'); build(b, 1, 'F'); run(a, 5.6); run(b, 5.6); assert.equal(b.fr.length, 0);
});
t('barracks trains up to 5 footmen, archery up to 4 archers, for free', () => {
  const g = mk(); build(g, 0, 'B'); build(g, 1, 'A'); run(g, 80);
  assert.equal(g.fr.filter(f => f.type === 'footman').length, 5); assert.equal(g.fr.filter(f => f.type === 'archer').length, 4);
  const g2 = mk(); build(g2, 0, 'B'); g2.gold = 0; const gold0 = g2.gold; run(g2, 14);
  assert(g2.fr.length >= 2, 'trains with no gold'); assert(g2.gold >= gold0, 'training never spends gold');
});
t('upgrades: cost more each level, max level 4, need gold', () => {
  const g = mk(); build(g, 0, 'B'); g.gold = 9999;
  const costs = []; for (let i = 0; i < 3; i++) { const g0 = g.gold; assert.equal(Sim.act(g, { a: 'u', s: 0 }), null); costs.push(g0 - g.gold); }
  assert(costs[0] < costs[1] && costs[1] < costs[2], costs.join()); assert.deepEqual(costs, [55, 80, 115]);
  assert.equal(g.bld[0].lvl, 4); assert.equal(Sim.act(g, { a: 'u', s: 0 }), 'max'); assert.equal(Sim.act(g, { a: 'u', s: 1 }), 'empty');
  const h = mk(); build(h, 0, 'B'); h.gold = 10; assert.equal(Sim.act(h, { a: 'u', s: 0 }), 'gold'); assert.equal(h.bld[0].lvl, 1);
});
t('upgrade: barracks and archery get +1 unit per level', () => {
  const g = mk(); build(g, 0, 'B'); build(g, 1, 'A'); Sim.act(g, { a: 'u', s: 0 }); Sim.act(g, { a: 'u', s: 0 }); Sim.act(g, { a: 'u', s: 1 }); run(g, 120);
  assert.equal(g.fr.filter(f => f.type === 'footman').length, 7); assert.equal(g.fr.filter(f => f.type === 'archer').length, 5);
});
t('upgrade: towers do +20% damage per level and get more HP', () => {
  const g = mk(); build(g, 12, 'a'); const tw = g.towers[6], hp0 = tw.max;
  Sim.act(g, { a: 'u', s: 12 }); assert.equal(tw.lvl, 2); assert(tw.max > hp0 * 1.19 && tw.hp > hp0 * 1.19);
  const e = addEnemy(g, 'brute', tw.x, tw.y + 3); e.tgt = { x: e.x, y: e.y, r: 0, hp: 1 }; e.rt = 1e9; run(g, 0.05);
  assert(Math.abs((e.max - e.hp) - 8 * 1.2) < 1e-9, 'damage ' + (e.max - e.hp));
});
t('upgrade: farm gold, hut healing', () => {
  const g = mk(); build(g, 0, 'F'); const i1 = Sim.income(g); Sim.act(g, { a: 'u', s: 0 }); assert(Math.abs(Sim.income(g) - i1 - 0.5) < 1e-9);
  build(g, 1, 'H'); assert.equal(Sim.healMul(g.bld[1]), 1); Sim.act(g, { a: 'u', s: 1 }); assert.equal(Sim.healMul(g.bld[1]), 1.25);
});
t('selling returns half of everything invested, upgrades included', () => {
  const g = mk(); build(g, 0, 'B'); Sim.act(g, { a: 'u', s: 0 }); const g0 = g.gold; Sim.act(g, { a: 's', s: 0 });
  assert.equal(g.gold - g0, Math.floor((90 + 55) / 2)); assert.equal(g.bld[0], null);
});
t('selling a barracks removes its soldiers (no sell-and-rebuild for free units)', () => {
  const g = mk(); build(g, 0, 'B'); build(g, 1, 'A'); run(g, 80); assert.equal(g.fr.length, 9);
  Sim.act(g, { a: 's', s: 0 }); Sim.act(g, { a: 's', s: 1 }); assert.equal(g.fr.length, 0);
  build(g, 0, 'B'); build(g, 1, 'A'); run(g, 80); assert.equal(g.fr.filter(f => f.type === 'footman').length, 5); assert.equal(g.fr.filter(f => f.type === 'archer').length, 4);
});
t('catapult: boulders hit a whole group', () => {
  const g = mk(); build(g, 14, 'c'); const tw = g.towers[8]; const es = [];
  for (let i = 0; i < 4; i++) { const e = addEnemy(g, 'brute', tw.x + 5 + (i % 2) * 0.5, tw.y + 3 + (i >> 1) * 0.5); e.tgt = { x: e.x, y: e.y, r: 0, hp: 1 }; e.rt = 1e9; es.push(e); }
  run(g, 0.1); assert(es.every(e => e.hp < e.max), 'all four hit by one boulder');
  const far = addEnemy(g, 'brute', tw.x + 5, tw.y + 3 + 4); assert.equal(far.hp, far.max);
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
  const g = Sim.newGame({ seed: 12345, difficulty: 'easy' });
  const plan = [[2, 'b', 12, 'a'], [3, 'b', 13, 'a'], [100, 'b', 4, 'B'], [101, 'b', 5, 'A'], [1500, 'b', 15, 'x'], [1600, 'u', 4], [1700, 'u', 12], [2400, 's', 12], [2401, 'b', 12, 'a'], [3000, 'g'], [3600, 'b', 9, 'a'], [3900, 'b', 11, 'a'], [4300, 'u', 5], [4800, 'b', 2, 'F'], [5200, 'u', 15], [5600, 'b', 3, 'R'], [6000, 'g']];
  let i = 0;
  while (!g.over && g.tick < 60 * 600) { while (i < plan.length && plan[i][0] <= g.tick) { const p = plan[i++]; Sim.act(g, p[1] === 'g' ? { a: 'g' } : p[1] === 's' ? { a: 's', s: p[2] } : p[1] === 'u' ? { a: 'u', s: p[2] } : { a: 'b', s: p[2], k: p[3] }); } Sim.tick(g); }
  const code = Sim.encodeReplay(g, 'Test Name!'); assert(/^SC2\.[0-9a-z]+\.TestName\./.test(code), code);
  const r = Sim.newReplay(Sim.decodeReplay(code)); while (Sim.replayTick(r));
  assert(g.bossN >= 1 && g.tick > 60 * 120, 'the replayed game reaches the first siege tower (tick ' + g.tick + ')');
  assert.equal(Sim.hash(r.g), Sim.hash(g)); assert.equal(r.g.tick, g.tick); assert.equal(Sim.score(r.g), Sim.score(g));
});
t('bad replay codes are rejected', () => {
  for (const c of ['', 'x', 'SC2.a.b.c.d', 'SC2.zz.Name.10.nightmare.', 'SC2.1.Na.me.10.normal.', 'SC2.1.Name.10.normal.zz', 'CS2.1.Name.10.normal.', 'SC1.1.Name.10.normal.']) assert.equal(Sim.decodeReplay(c), null, c);
  assert(Sim.decodeReplay('SC2.1.Name.10.normal.0:b0B_a:g_b:u2'));
});
t('score = 10 per second + 5 per kill + 100 per siege tower', () => {
  const g = mk(); run(g, 12); g.kills = 3; assert.equal(Sim.score(g), 120 + 15); g.bossKills = 2; assert.equal(Sim.score(g), 120 + 15 + 200);
});
// ---- siege tower ----
t('a siege tower arrives at 2:00 and then every 2:30', () => {
  const g = Sim.newGame({ seed: 5 }); g.king.hp = g.king.max = 1e9; g.gate.hp = g.gate.max = 1e9;
  assert.equal(Math.round(Sim.nextBoss(g)), 120);
  const seen = []; for (let i = 0; i < 60 * 300; i++) { Sim.tick(g); if (g.bossN > seen.length) seen.push(Math.round(Sim.secs(g))); }
  assert.deepEqual(seen, [120, 270]);
});
t('the siege tower rolls to a wall, docks and sends only a few raiders inside', () => {
  for (const side of ['n', 'w', 'e']) {
    const g = mk(); g.king.hp = g.king.max = 1e9; const b = Sim.spawnBoss(g, side); run(g, 45);
    assert(b.docked, side + ' docked'); assert(b.boarded >= 3 && b.boarded <= 7 && b.boarded === b.boardMax, side + ' boarded ' + b.boarded);
    assert(g.kills + g.en.filter(e => e.type === 'raider').length === b.boarded, 'every boarder is a raider inside or was killed there');
    assert(!Sim.inCastle(b.x, b.y), 'tower stays outside the wall');
  }
});
t('raiders inside the castle go for the king, not the gate', () => {
  const g = mk(); Sim.spawnBoss(g, 'w'); run(g, 40);
  assert.equal(g.gate.hp, Sim.GATE_HP, 'gate untouched'); assert(g.king.hp < Sim.KING_HP || g.en.some(e => e.type === 'raider'), 'raiders go for the king');
});
t('everything shoots raiders inside the castle before nearer enemies outside', () => {
  const g = mk(); build(g, 13, 'a'); const tw = g.towers[7];
  const out = addEnemy(g, 'brute', tw.x, tw.y + 2.2), inn = addEnemy(g, 'raider', tw.x, tw.y - 3.5);
  inn.y = Math.min(inn.y, 12.5); inn.y = tw.y - 3; inn.x = 6.0; out.x = tw.x; out.y = tw.y + 1.5;
  assert(Sim.inCastle(inn.x, inn.y), 'raider inside'); assert(Math.abs(inn.x - tw.x) < 4.6);
  for (const e of [out, inn]) { e.rt = 1e9; e.tgt = { x: e.x, y: e.y, r: 0, hp: 1 }; }
  run(g, 0.05); assert(inn.hp < inn.max, 'raider shot'); assert.equal(out.hp, out.max, 'closer outside enemy ignored');
});
t('the king and footmen also prefer raiders inside', () => {
  const g = mk(); build(g, 4, 'B'); run(g, 14);
  const e = addEnemy(g, 'raider', 6.6, 9.3); e.rt = 1e9; e.tgt = { x: e.x, y: e.y, r: 0, hp: 1 }; run(g, 0.5); assert(e.hp < e.max, 'king hits the raider');
});
t('killing a siege tower pays a bounty and counts as a boss kill', () => {
  const g = mk(); const b = Sim.spawnBoss(g, 'n'); const g0 = g.gold; b.hp = 1; b.dead = true; run(g, 0.1);
  assert.equal(g.bossKills, 1); assert(g.gold > g0 + 79); assert(!g.en.includes(b));
});
console.log(n + ' checks passed');
