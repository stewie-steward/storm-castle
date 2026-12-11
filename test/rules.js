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
t('small slots take archer towers or oil only, big slots crossbow or catapult only', () => {
  const g = mk(); g.gold = 9999;
  assert.equal(Sim.act(g, { a: 'b', s: 6, k: 'x' }), 'type'); assert.equal(Sim.act(g, { a: 'b', s: 6, k: 'c' }), 'type');
  assert.equal(Sim.act(g, { a: 'b', s: 6, k: 'o' }), null); assert.equal(Sim.act(g, { a: 'b', s: 7, k: 'a' }), null);
  assert.equal(Sim.act(g, { a: 'b', s: 14, k: 'a' }), 'type'); assert.equal(Sim.act(g, { a: 'b', s: 14, k: 'o' }), 'type');
  assert.equal(Sim.act(g, { a: 'b', s: 14, k: 'x' }), null); assert.equal(Sim.act(g, { a: 'b', s: 17, k: 'c' }), null);
  assert(g.towers[8].big && g.towers[11].big && !g.towers[2]);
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
t('armory: all towers get +20% damage and HP, upgrades add 10% more, soldiers are not affected', () => {
  const g = mk(); build(g, 12, 'a'); const tw = g.towers[6], hp0 = tw.max; assert.equal(Sim.towMul(g), 1);
  build(g, 0, 'R'); assert(Math.abs(Sim.towMul(g) - 1.2) < 1e-9); run(g, 0.02);
  assert(Math.abs(tw.max - hp0 * 1.2) < 1e-6 && Math.abs(tw.hp - hp0 * 1.2) < 1e-6, 'tower already standing gets stronger: ' + tw.max);
  assert.equal(Sim.soldMul(g), 1);
  const e = addEnemy(g, 'brute', tw.x, tw.y + 3); e.tgt = { x: e.x, y: e.y, r: 0, hp: 1 }; e.rt = 1e9; run(g, 0.05);
  assert(Math.abs((e.max - e.hp) - 8 * 1.2) < 1e-9, 'damage ' + (e.max - e.hp));
  assert.equal(Sim.act(g, { a: 'u', s: 0 }), null); assert(Math.abs(Sim.towMul(g) - 1.3) < 1e-9);
  Sim.act(g, { a: 's', s: 0 }); run(g, 0.02); assert(Math.abs(tw.max - hp0) < 1e-6, 'selling the armory takes the bonus away again');
});
t('tavern: footmen and archers get +20% damage and HP (also those already alive), no faster training', () => {
  const a = mk(), b = mk(); build(a, 0, 'B'); build(b, 0, 'B'); run(a, 6.2); run(b, 6.2);
  assert.equal(a.fr.length, 1); const f = a.fr[0], hp0 = f.max; assert.equal(Sim.soldMul(a), 1);
  build(a, 1, 'T'); run(a, 0.02); assert(Math.abs(Sim.soldMul(a) - 1.2) < 1e-9); assert(Math.abs(f.max - hp0 * 1.2) < 1e-6 && Math.abs(f.hp - hp0 * 1.2) < 1e-6);
  Sim.act(a, { a: 'u', s: 1 }); run(a, 0.02); assert(Math.abs(f.max - hp0 * 1.3) < 1e-6);
  const e = addEnemy(a, 'brute', f.x, f.y + 0.5); e.tgt = f; e.rt = 1e9; f.tgt = e; f.rt = 1e9; f.cd = 0; run(a, 0.05);
  assert(Math.abs((e.max - e.hp) - 8 * 1.3) < 1e-6, 'footman hits for 8 x 1.3: ' + (e.max - e.hp));
  Sim.act(a, { a: 's', s: 1 }); run(a, 0.02); assert(Math.abs(f.max - hp0) < 1e-6);
  const c = mk(); build(c, 0, 'B'); build(c, 1, 'T'); run(c, 5.9); assert.equal(c.fr.length, 0, 'training takes 6 s with or without a tavern');
});
t('farm does not speed up training either', () => {
  const a = mk(), b = mk(); build(a, 0, 'B'); build(b, 0, 'B'); build(b, 1, 'F'); run(a, 5.6); run(b, 5.6); assert.equal(b.fr.length, 0);
});
t('barracks trains up to 5 footmen, archery up to 4 archers, for free', () => {
  const g = mk(); build(g, 0, 'B'); build(g, 1, 'A'); run(g, 80);
  assert.equal(g.fr.filter(f => f.type === 'footman').length, 5); assert.equal(g.fr.filter(f => f.type === 'archer').length, 4);
  const g2 = mk(); build(g2, 0, 'B'); g2.gold = 0; const gold0 = g2.gold; run(g2, 14);
  assert(g2.fr.length >= 2, 'trains with no gold'); assert(g2.gold >= gold0, 'training never spends gold');
});
t('upgrades: cost more each level, max level 9, need gold', () => {
  const g = mk(); build(g, 0, 'B'); g.gold = 99999;
  const costs = []; for (let i = 0; i < 8; i++) { const g0 = g.gold; assert.equal(Sim.act(g, { a: 'u', s: 0 }), null); costs.push(g0 - g.gold); }
  for (let i = 1; i < 8; i++) assert(costs[i] > costs[i - 1], costs.join()); assert.deepEqual(costs, [55, 80, 115, 160, 215, 280, 360, 450]);
  assert.equal(g.bld[0].lvl, 9); assert.equal(Sim.MAXLVL, 9); assert.equal(Sim.act(g, { a: 'u', s: 0 }), 'max'); assert.equal(Sim.act(g, { a: 'u', s: 1 }), 'empty');
  assert.equal(Sim.DMG_TABLE.length, 9); assert(Math.abs(Sim.DMG_TABLE[8] - 2.6) < 1e-9);
  const h = mk(); build(h, 0, 'B'); h.gold = 10; assert.equal(Sim.act(h, { a: 'u', s: 0 }), 'gold'); assert.equal(h.bld[0].lvl, 1);
});
t('level 9: 13 footmen, 12 archers, tower x2.6 damage', () => {
  assert.equal(Sim.capOf('footman', 9), 13); assert.equal(Sim.capOf('archer', 9), 12);
  const g = mk(); build(g, 12, 'a'); for (let i = 0; i < 8; i++) assert.equal(Sim.act(g, { a: 'u', s: 12 }), null);
  const tw = g.towers[6]; assert.equal(tw.lvl, 9); assert(Math.abs(tw.max - 160 * 2.6) < 1e-6);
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
t('healing hut has no radius: it heals everything everywhere', () => {
  const g = mk(); build(g, 0, 'H'); build(g, 14, 'x'); build(g, 11, 'a'); build(g, 5, 'B'); run(g, 14);
  const tw = g.towers[8], sm = g.towers[5], f = g.fr[0];
  assert(Sim.NB === 6 && !Sim.HEAL.range, 'no range constant');
  tw.hp = tw.max - 40; sm.hp = sm.max - 40; f.hp = f.max - 40; run(g, 6);
  assert(tw.hp > tw.max - 40 + 20 && sm.hp > sm.max - 40 + 20 && f.hp > f.max - 40 + 25, 'far tower, wall tower and a soldier outside the gate all healed');
  const h = mk(); build(h, 0, 'H'); build(h, 14, 'x'); build(h, 1, 'H'); const t2 = h.towers[8]; t2.hp = 10; run(h, 3); const one = mk(); build(one, 0, 'H'); build(one, 14, 'x'); one.towers[8].hp = 10; run(one, 3);
  assert(t2.hp > one.towers[8].hp + 5, 'two huts heal more');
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
  const plan = [[2, 'b', 12, 'a'], [3, 'b', 13, 'a'], [100, 'b', 4, 'B'], [101, 'b', 5, 'A'], [1500, 'b', 15, 'x'], [1600, 'u', 4], [1700, 'u', 12], [2400, 's', 12], [2401, 'b', 12, 'a'], [3000, 'g'], [3600, 'b', 9, 'a'], [3900, 'b', 11, 'a'], [4300, 'u', 5], [4800, 'b', 2, 'F'], [5200, 'u', 15], [5600, 'b', 3, 'R'], [5700, 'b', 6, 'o'], [5800, 'b', 7, 'o'], [5900, 'b', 1, 'T'], [6000, 'g']];
  let i = 0;
  while (!g.over && g.tick < 60 * 600) { while (i < plan.length && plan[i][0] <= g.tick) { const p = plan[i++]; Sim.act(g, p[1] === 'g' ? { a: 'g' } : p[1] === 's' ? { a: 's', s: p[2] } : p[1] === 'u' ? { a: 'u', s: p[2] } : { a: 'b', s: p[2], k: p[3] }); } Sim.tick(g); }
  const code = Sim.encodeReplay(g, 'Test Name!'); assert(/^SC4\.[0-9a-z]+\.TestName\./.test(code), code);
  const r = Sim.newReplay(Sim.decodeReplay(code)); while (Sim.replayTick(r));
  assert(g.bossN >= 1 && g.tick > 60 * 120, 'the replayed game reaches the first siege tower (tick ' + g.tick + ')');
  assert.equal(Sim.hash(r.g), Sim.hash(g)); assert.equal(r.g.tick, g.tick); assert.equal(Sim.score(r.g), Sim.score(g));
});
t('bad replay codes are rejected', () => {
  for (const c of ['', 'x', 'SC4.a.b.c.d', 'SC4.zz.Name.10.nightmare.', 'SC4.1.Na.me.10.normal.', 'SC4.1.Name.10.normal.zz', 'CS2.1.Name.10.normal.', 'SC2.1.Name.10.normal.', 'SC1.1.Name.10.normal.']) assert.equal(Sim.decodeReplay(c), null, c);
  assert(Sim.decodeReplay('SC4.1.Name.10.normal.0:b0B_a:g_b:u2'));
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
    const g = mk(); g.king.hp = g.king.max = 1e9; const b = Sim.spawnBoss(g, side, 'siege'); run(g, 45);
    assert(b.docked, side + ' docked'); assert(b.boarded >= 3 && b.boarded <= 7 && b.boarded === b.boardMax, side + ' boarded ' + b.boarded);
    assert(g.kills + g.en.filter(e => e.type === 'raider').length === b.boarded, 'every boarder is a raider inside or was killed there');
    assert(!Sim.inCastle(b.x, b.y), 'tower stays outside the wall');
  }
});
t('raiders inside the castle go for the king, not the gate', () => {
  const g = mk(); Sim.spawnBoss(g, 'w', 'siege'); run(g, 40);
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
  const g = mk(); const b = Sim.spawnBoss(g, 'n', 'siege'); const g0 = g.gold; b.hp = 1; b.dead = true; run(g, 0.1);
  assert.equal(g.bossKills, 1); assert(g.gold > g0 + 79); assert(!g.en.includes(b));
});

// ---- battering ram, second boss ----
t('the boss type is random, both kinds come, and the same seed gives the same sequence', () => {
  const kinds = seed => { const g = Sim.newGame({ seed, noSpawn: true }); const out = []; for (let i = 0; i < 6; i++) out.push(Sim.spawnBoss(g).type); return out.join(); };
  const all = new Set(); for (let sd = 1; sd <= 12; sd++) kinds(sd).split(',').forEach(k => all.add(k));
  assert(all.has('siege') && all.has('ram') && all.size === 2); assert.equal(kinds(5), kinds(5)); assert(new Set([1, 2, 3, 4, 5, 6, 7, 8].map(kinds)).size > 1);
  const g = Sim.newGame({ seed: 9, noSpawn: true }); const b = Sim.spawnBoss(g); assert.equal(g.lastBoss, b.type);
});
t('a ram rolls up to the gate, docks and batters only the gate', () => {
  const g = mk(); g.king.hp = g.king.max = 1e9; const b = Sim.spawnBoss(g, null, 'ram'); const hp0 = g.gate.hp;
  run(g, 60); assert(b.docked, 'docked'); assert(Math.abs(b.x - 6) < 0.1 && b.y > 13.9 && b.y < 14.2, 'head at the gate ' + b.x + ',' + b.y);
  assert(g.gate.hp < hp0 - 100 || g.gate.hp === 0, 'gate battered ' + g.gate.hp); assert.equal(g.king.hp, 1e9); assert(!Sim.inCastle(b.x, b.y));
});
t('a ram breaks the gate and then falls apart: no plug in the gap, no bounty, enemies reach the king', () => {
  const g = mk(); const b = Sim.spawnBoss(g, null, 'ram'); g.gold = 0; const gold0 = g.gold; const kills0 = g.bossKills;
  const grunt = addEnemy(g, 'grunt', 6, 17.5); grunt.lane = 0;
  run(g, 300 / 1); assert.equal(g.gate.hp, 0, 'gate down'); assert(!g.en.includes(b), 'ram gone'); assert.equal(g.bossKills, kills0, 'not a kill');
  assert(g.king.hp < Sim.KING_HP || g.over, 'the grunt got through the gap to the king');
});
t('towers and soldiers can kill a ram before it breaks the gate; the kill pays out', () => {
  const g = mk(); build(g, 14, 'x'); build(g, 15, 'x'); build(g, 16, 'c'); build(g, 17, 'c'); build(g, 12, 'a'); build(g, 13, 'a');
  const b = Sim.spawnBoss(g, null, 'ram'); b.hp = b.max = 300; const g0 = g.gold; run(g, 90);
  assert(!g.en.includes(b) && g.bossKills === 1, 'ram killed'); assert(g.gold >= g0 + 90); assert(g.gate.hp > 0);
});
t('storm and boss bookkeeping: a ram counts as a boss for score', () => {
  const g = mk(); const b = Sim.spawnBoss(g, null, 'ram'); b.hp = 1; b.dead = true; run(g, 0.1); assert.equal(g.bossKills, 1); assert.equal(Sim.score(g) - Math.floor(Sim.secs(g) * 10), 100 + 5);
});
// ---- oil cauldron ----
t('oil cauldron: short range, hits everything at the gate foot, boils groups', () => {
  const g = mk(); build(g, 12, 'o'); const tw = g.towers[6]; const T = Sim.TOWER.oil;
  assert(T.rng < Sim.TOWER.arch.rng * 0.7, 'low range'); assert(T.splash > 0);
  const a = addEnemy(g, 'brute', 6, 14.2), b = addEnemy(g, 'brute', 6.5, 14.4), far = addEnemy(g, 'brute', 6, 14.2 + 4);
  for (const e of [a, b, far]) { e.rt = 1e9; e.tgt = { x: e.x, y: e.y, r: 0, hp: 1 }; }
  run(g, 0.05); assert(a.hp < a.max && b.hp < b.max, 'both gate attackers hit by one pour'); assert.equal(far.hp, far.max, 'out of range');
  assert(Math.abs((a.max - a.hp) - 14) < 1e-9);
});
t('oil cauldron next to the gate really fires at enemies attacking the gate (range geometry)', () => {
  for (const slot of [12, 13]) {
    const g = mk(); build(g, slot, 'o'); const e = addEnemy(g, 'brute', 6, 15.5); e.hp = e.max = 5000; run(g, 12);
    assert(g.gate.hp < Sim.GATE_HP, 'brute attacks the gate'); assert(e.hp < e.max - 20, 'slot ' + slot + ' oil hit the gate attacker: ' + (e.max - e.hp));
  }
});
t('armory and upgrades make oil stronger, oil is sold for half', () => {
  const g = mk(); build(g, 12, 'o'); build(g, 0, 'R'); Sim.act(g, { a: 'u', s: 12 }); const e = addEnemy(g, 'brute', 6, 14.2); e.rt = 1e9; e.tgt = { x: e.x, y: e.y, r: 0, hp: 1 };
  run(g, 0.05); assert(Math.abs((e.max - e.hp) - 14 * 1.2 * 1.2) < 1e-9, 'damage ' + (e.max - e.hp));
  const g0 = g.gold; Sim.act(g, { a: 's', s: 12 }); assert.equal(g.gold - g0, Math.floor((80 + 50) / 2));
});
// ---- crowds ----
t('a siege tower still docks when a crowd stands on its dock spot (nobody can push a boss)', () => {
  for (const side of ['n', 'w', 'e']) {
    const g = mk(); g.king.hp = g.king.max = 1e9; g.gate.hp = g.gate.max = 1e9; const b = Sim.spawnBoss(g, side, 'siege');
    for (let i = 0; i < 50; i++) addEnemy(g, 'grunt', b.dock.x + (g.rng() - 0.5) * 1.6, b.dock.y + (g.rng() - 0.5) * 1.6);
    run(g, 40); assert(b.docked, side + ' docked despite 50 grunts');
  }
});
t('a ram plows through a crowd waiting at the gate', () => {
  const g = mk(); g.gate.hp = g.gate.max = 1e9; const b = Sim.spawnBoss(g, null, 'ram');
  for (let i = 0; i < 40; i++) addEnemy(g, 'grunt', 4.8 + g.rng() * 2.4, 14.1 + g.rng() * 3);
  run(g, 60); assert(b.docked, 'ram docked');
});
t('a brute shoves through grunts that are queueing at the gate; grunts take turns', () => {
  const g = mk(); g.gate.hp = g.gate.max = 1e9; const gr = [];
  for (let i = 0; i < 16; i++) { const e = addEnemy(g, 'grunt', 4.5 + g.rng() * 3, 15 + g.rng() * 1.5); gr.push(e); }
  run(g, 20); const br = addEnemy(g, 'brute', 6, 19); run(g, 25);
  const d = e => Math.sqrt((e.x - 6) * (e.x - 6) + (e.y - 13) * (e.y - 13));
  assert(br.eng || d(br) < 1.7, 'brute reached the gate, dist ' + d(br).toFixed(2));
  assert(gr.filter(e => e.eng).length >= 2, 'grunts still hit the gate too'); assert(gr.filter(e => e.wait).length >= 3, 'others wait their turn');
});
t('a crowd at the gate stands still: waiting and attacking enemies do not wander', () => {
  const g = mk(); g.gate.hp = g.gate.max = 1e9; const es = [];
  for (let i = 0; i < 40; i++) es.push(addEnemy(g, i % 9 === 0 ? 'brute' : 'grunt', 3 + g.rng() * 6, 16 + g.rng() * 2.5));
  run(g, 25); const p0 = es.map(e => [e.x, e.y]); run(g, 20);
  const moved = es.map((e, k) => Math.abs(e.x - p0[k][0]) + Math.abs(e.y - p0[k][1])); assert(Math.max(...moved) < 0.3, 'max move ' + Math.max(...moved).toFixed(2));
  assert(es.filter(e => e.eng).length >= 5 && es.filter(e => e.wait).length >= 10);
});
t('when the front of a queue dies the next enemies step up (no deadlock)', () => {
  const g = mk(); g.gate.hp = g.gate.max = 1e9; const es = [];
  for (let i = 0; i < 30; i++) es.push(addEnemy(g, 'grunt', 4.5 + g.rng() * 3, 15 + g.rng() * 3));
  run(g, 20); const front = es.filter(e => e.eng); assert(front.length >= 2); for (const e of front) { e.hp = 0; e.dead = true; } run(g, 6);
  assert(es.filter(e => !e.dead && e.eng).length >= 2, 'new attackers took the free spots');
});
t('melee enemies outside a closed gate do not chase soldiers behind the wall', () => {
  const g = mk(); build(g, 4, 'B'); while (!g.fr.length) Sim.tick(g); const f = g.fr[0]; assert(Sim.inCastle(f.x, f.y));   // a fresh footman, still inside
  const e = addEnemy(g, 'grunt', f.x - 0.4, 13.9); e.hp = e.max = 1e5; for (let i = 0; i < 20; i++) Sim.tick(g);
  assert(e.tgt && e.tgt.kind === 'gate', 'targets the gate, not the footman behind it');
});
// ---- round 4: wall archers, crossbow and catapult aim, off-screen enemy archers ----
const onWall = f => { const L = Sim.CASTLE, w = Sim.WT + 0.01; return (Math.abs(f.x - L.x0) < w || Math.abs(f.x - L.x1) < w) && f.y >= L.y0 - w && f.y <= L.y1 + w || (Math.abs(f.y - L.y0) < w || Math.abs(f.y - L.y1) < w) && f.x >= L.x0 - w && f.x <= L.x1 + w; };
t('wall posts: front posts beside the gate first, none on a tower place or in the gate gap', () => {
  assert(Sim.NWALLPOSTS >= 16, 'wall posts ' + Sim.NWALLPOSTS);
  for (let i = 0; i < Sim.NWALLPOSTS; i++) {
    const p = Sim.POSTS[i]; assert(onWall(p), 'post ' + i + ' on the wall');
    for (const t of Sim.TSLOTS) assert(Math.sqrt((p.x - t.x) ** 2 + (p.y - t.y) ** 2) > 0.7, 'post ' + i + ' clear of tower place');
    assert(!(Math.abs(p.x - 6) < 0.9 && Math.abs(p.y - 13) < 0.5), 'not in the gate gap');
    if (i) assert(Sim.POSTS[i].s >= Sim.POSTS[i - 1].s, 'posts run away from the gate');
  }
  assert(Sim.POSTS[0].y === 13 && Math.abs(Sim.POSTS[0].x - 6) < 1.3, 'first post beside the gate');
});
t('archers walk up onto the wall, 4 stand beside the gate, more spread round the back, nobody on a tower place', () => {
  const g = mk(); build(g, 5, 'A'); run(g, 40); const a = g.fr.filter(f => f.type === 'archer'); assert.equal(a.length, 4);
  for (const f of a) { assert(onWall(f), 'on the wall ' + f.x.toFixed(2) + ',' + f.y.toFixed(2)); assert(f.post < 4, 'front posts'); }
  assert(a.every(f => f.y > 11), 'the first four stand near the gate (south wall and the lower side walls)');
  g.gold = 99999; for (let i = 0; i < 8; i++) Sim.act(g, { a: 'u', s: 5 }); g.gold = 99999; Sim.act(g, { a: 'b', s: 4, k: 'A' }); g.gold = 99999; for (let i = 0; i < 8; i++) Sim.act(g, { a: 'u', s: 4 });
  run(g, 120); const b = g.fr.filter(f => f.type === 'archer'); assert(b.length >= 18, 'archers ' + b.length);
  assert(b.some(f => f.y < 9), 'with many archers some stand on the back (north) half'); assert(new Set(b.map(f => f.post)).size === b.length, 'one archer per post');
  for (const f of b) for (const t of Sim.TSLOTS) if (f.post < Sim.NWALLPOSTS) assert(Math.sqrt((f.x - t.x) ** 2 + (f.y - t.y) ** 2) > 0.5, 'standing on a tower place');
});
t('when a front archer dies exactly the rearmost archer takes his post', () => {
  const g = mk(); g.gold = 9999; build(g, 5, 'A'); build(g, 4, 'A'); g.gold = 99999; for (let i = 0; i < 3; i++) { Sim.act(g, { a: 'u', s: 5 }); Sim.act(g, { a: 'u', s: 4 }); }
  run(g, 100); const a = g.fr.filter(f => f.type === 'archer'); assert(a.length >= 10);
  const before = new Map(a.map(f => [f, f.post])); const front = a.find(f => f.post === 1), rear = a.reduce((m, f) => f.post > m.post ? f : m, a[0]);
  front.hp = 0; front.dead = true; run(g, 0.05);
  const moved = a.filter(f => !f.dead && f.post !== before.get(f)); assert.equal(moved.length, 1, 'only one archer changed post'); assert.equal(moved[0], rear); assert.equal(rear.post, 1);
});
t('melee enemies do not chase archers on the wall, enemy archers still shoot them', () => {
  const g = mk(); build(g, 5, 'A'); run(g, 40); const f = g.fr.find(f => f.type === 'archer'); const hp0 = f.hp;
  const e = addEnemy(g, 'grunt', f.x, f.y + 1.6); e.hp = e.max = 1e5; run(g, 3); assert(e.tgt && e.tgt.kind === 'gate', 'grunt goes for the gate'); assert.equal(f.hp, hp0);
  const b = addEnemy(g, 'bow', f.x, f.y + 3); b.hp = b.max = 1e5; run(g, 4); assert(f.hp < hp0, 'enemy archer hits the wall archer');
});
t('archers never leave the wall, even with enemies at the gate (no sloshing in front of the gate)', () => {
  const g = mk(); build(g, 5, 'A'); run(g, 40); const a = g.fr.filter(f => f.type === 'archer'), p0 = a.map(f => [f.x, f.y]);
  for (let i = 0; i < 12; i++) addEnemy(g, 'grunt', 4.5 + i * 0.25, 15 + (i % 3) * 0.5).hp = 1e5;
  run(g, 15); a.forEach((f, i) => assert(Math.abs(f.x - p0[i][0]) < 0.1 && Math.abs(f.y - p0[i][1]) < 0.1, 'archer stayed on his post'));
});
t('with the maximum number of archers every one has a distinct, finite spot', () => {
  const g = mk(); g.gold = 99999; for (let s = 0; s < 6; s++) { build(g, s, 'A'); for (let i = 0; i < 8; i++) assert.equal(Sim.act(g, { a: 'u', s }), null); }
  g.gate.hp = g.gate.max = 1e9; run(g, 8 * 12); const a = g.fr.filter(f => f.type === 'archer'); assert.equal(a.length, 72);
  for (const f of a) assert(isFinite(f.x) && isFinite(f.y) && f.x > 2 && f.x < 10 && f.y > 4.5 && f.y < 13.5, 'in the castle area');
  assert(Sim.POSTS.length >= 72, 'enough posts'); assert.equal(new Set(a.map(f => f.post)).size, 72, 'one archer per post');
});
t('crossbow shoots the farthest enemy in range, catapult the biggest group', () => {
  const g = mk(); g.gold = 9999; build(g, 16, 'x'); const x = g.towers[10]; assert.equal(x.type, 'xbow');
  const near = addEnemy(g, 'grunt', x.x + 1, x.y + 2), far = addEnemy(g, 'grunt', x.x + 1, x.y + 5.5), out = addEnemy(g, 'grunt', x.x + 1, x.y + 8);
  assert.equal(Sim.towerTarget(g, x, Sim.TOWER.xbow), far); near.dead = true; far.dead = true; assert.equal(Sim.towerTarget(g, x, Sim.TOWER.xbow), null);
  const g2 = mk(); g2.gold = 9999; build(g2, 17, 'c'); const c = g2.towers[11]; assert.equal(c.type, 'cata');
  const lone = addEnemy(g2, 'grunt', c.x - 3, c.y + 2); const grp = []; for (let i = 0; i < 5; i++) grp.push(addEnemy(g2, 'grunt', c.x - 2 + i * 0.2, c.y + 6)); const nearer = addEnemy(g2, 'grunt', c.x - 1, c.y + 1);
  const pick = Sim.towerTarget(g2, c, Sim.TOWER.cata); assert(grp.includes(pick), 'aims into the group, not at the nearest or the lone one'); assert(pick !== lone && pick !== nearer);
});
t('raiders inside the castle are shot first by crossbow and catapult', () => {
  const g = mk(); g.gold = 9999; build(g, 16, 'x'); build(g, 17, 'c'); const x = g.towers[10], c = g.towers[11];
  addEnemy(g, 'grunt', 5, 17); const r = addEnemy(g, 'raider', 6, 11); for (let i = 0; i < 4; i++) addEnemy(g, 'grunt', 7, 15 + i * 0.1);
  assert.equal(Sim.towerTarget(g, x, Sim.TOWER.xbow), r); assert.equal(Sim.towerTarget(g, c, Sim.TOWER.cata), r);
});
t('enemy archers cannot shoot from off the map: they walk in first', () => {
  const g = mk(); build(g, 8, 'a'); build(g, 10, 'a'); const hp0 = g.towers[2].hp;
  const w = addEnemy(g, 'bow', -0.8, 7.2), e = addEnemy(g, 'bow', Sim.W + 0.8, 7.2); w.hp = w.max = e.hp = e.max = 1e6;
  let hit = false; for (let i = 0; i < 60 * 12; i++) { Sim.tick(g); if ((w.x < 0 || e.x > Sim.W) && (g.towers[2].hp < hp0 || g.towers[4].hp < hp0)) hit = true; }
  assert(!hit, 'no damage while off the map'); assert(w.x >= 0 && e.x <= Sim.W, 'they walked onto the map'); assert(g.towers[2].hp < hp0 || g.towers[4].hp < hp0, 'then they shoot');
});
t('the gate gap is still passable after the wall got thicker', () => {
  const g = mk(); g.gate.hp = 0; const e = addEnemy(g, 'grunt', 6, 16); run(g, 14); assert(Sim.inCastle(e.x, e.y), 'came through the broken gate'); build(g, 4, 'B'); run(g, 20);
  const f = g.fr[0]; assert(f && isFinite(f.x));
});
t('an enemy keeps its soldier target instead of flip-flopping with the gate', () => {
  const g = mk(); build(g, 4, 'B'); run(g, 14); const f = g.fr[0]; const e = addEnemy(g, 'grunt', f.x + 1.2, f.y + 0.6); e.hp = e.max = 1e5;
  run(g, 0.5); const t0 = e.tgt; assert(t0 && t0.kind !== 'gate'); let changes = 0, last = e.tgt;
  for (let i = 0; i < 240; i++) { Sim.tick(g); if (e.tgt !== last) { changes++; last = e.tgt; } if (f.dead || g.fr.indexOf(f) < 0) break; }
  assert(changes <= 2, 'target changed ' + changes + ' times');
});
console.log(n + ' checks passed');
