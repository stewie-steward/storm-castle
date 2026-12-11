// Storm Castle rules. No DOM: runs in node (tests, bots) and in the browser.
// Deterministic: seeded RNG, fixed tick DT, player actions only through Sim.act (logged with their tick).
(function (root) {
  'use strict';
  const DT = 1 / 60;
  const W = 12, H = 18;
  const VERSION = 'rules 4';

  // ---- map (tile units) ----
  const CASTLE = { x0: 2.5, y0: 5, x1: 9.5, y1: 13 };      // wall centre lines
  const WT = 0.32;                                          // half wall thickness (wide enough for archers to stand on top)
  const GY_IN = 13 - WT - 0.45, GY_OUT = 14.1;    // waypoints just inside and just outside the gate
  const GATE = { x: 6, y: 13, w: 1.6, r: 0.85 };
  const KING_POS = { x: 6, y: 9 };
  const WOOD = [{ x0: 0, y0: 0, x1: 2.2, y1: 9.6 }, { x0: 0, y0: 0, x1: 6.2, y1: 4.4 }]; // enemies are slower in the wood
  const WOOD_SLOW = 0.65;
  // 6 building slots inside the courtyard, 8 small tower slots on the walls, 4 big ones in the corner towers
  // (0-5 buildings, 6-13 small towers, 14-17 big towers: NW, NE, SW, SE)
  const BSLOTS = [{ x: 4, y: 6.7 }, { x: 8, y: 6.7 }, { x: 3.9, y: 9 }, { x: 8.1, y: 9 }, { x: 4, y: 11.2 }, { x: 8, y: 11.2 }];
  const TSLOTS = [{ x: 4.5, y: 5 }, { x: 7.5, y: 5 }, { x: 2.5, y: 7.2 }, { x: 2.5, y: 10.8 }, { x: 9.5, y: 7.2 }, { x: 9.5, y: 10.8 }, { x: 3.9, y: 13 }, { x: 8.1, y: 13 },
    { x: 2.5, y: 5 }, { x: 9.5, y: 5 }, { x: 2.5, y: 13 }, { x: 9.5, y: 13 }];
  const NB = BSLOTS.length, NT = TSLOTS.length, NS = 8;      // NS = number of small tower slots (the first NS of TSLOTS)
  // wall boxes (axis aligned): the south wall has a 1.6 wide gate gap
  const WALLS = [
    { x0: 2.5 - WT, y0: 5 - WT, x1: 9.5 + WT, y1: 5 + WT },
    { x0: 2.5 - WT, y0: 5 - WT, x1: 2.5 + WT, y1: 13 + WT },
    { x0: 9.5 - WT, y0: 5 - WT, x1: 9.5 + WT, y1: 13 + WT },
    { x0: 2.5 - WT, y0: 13 - WT, x1: 6 - GATE.w / 2, y1: 13 + WT },
    { x0: 6 + GATE.w / 2, y0: 13 - WT, x1: 9.5 + WT, y1: 13 + WT },
  ];
  const GATEBOX = { x0: 6 - GATE.w / 2, y0: 13 - WT, x1: 6 + GATE.w / 2, y1: 13 + WT };
  const NAVR = { x0: 1.5, y0: 4.1, x1: 10.5, y1: 13.95 };    // detour rectangle around the castle

  // ---- archer posts on the wall walk ----
  // Walking the wall loop away from the gate (both ways at once) gives posts 0.5 apart that keep clear of every tower place
  // (built or empty) and of the gate gap. Front posts first; the more archers, the further round the back they stand.
  // Overflow (more archers than wall posts): a second row just inside the wall.
  const POST_STEP = 0.5;
  function loopPoint(s, side, off) {         // s = distance from the gate along the wall loop; side -1 = west, +1 = east; off = inward offset
    const hw = (CASTLE.x1 - CASTLE.x0) / 2, h = CASTLE.y1 - CASTLE.y0, cx = (CASTLE.x0 + CASTLE.x1) / 2;
    if (s <= hw) return [cx + side * s, CASTLE.y1 - off];
    if (s <= hw + h) return [cx + side * (hw - off), CASTLE.y1 - (s - hw)];
    return [cx + side * (hw - (s - hw - h)), CASTLE.y0 + off];
  }
  function buildPosts() {
    const hw = (CASTLE.x1 - CASTLE.x0) / 2, h = CASTLE.y1 - CASTLE.y0, total = hw + h + hw;
    const wall = [], inner = [];
    for (let k = 0; ; k++) {
      const s = GATE.w / 2 + 0.3 + k * POST_STEP; if (s > total + 1e-9) break;
      for (const side of [-1, 1]) {
        if (side === 1 && Math.abs(s - total) < 1e-9) continue;       // both loops meet on the north wall
        const q = loopPoint(s, side, 0); let ok = true;
        for (let i = 0; i < TSLOTS.length; i++) { const t = TSLOTS[i], c = i >= NS ? 0.95 : 0.78, dx = q[0] - t.x, dy = q[1] - t.y; if (dx * dx + dy * dy < c * c) { ok = false; break; } }
        if (ok) wall.push({ x: q[0], y: q[1], s, side });
        const o = loopPoint(s, side, WT + 0.4);
        if (Math.abs(o[0] - GATE.x) > 1.3 || o[1] < CASTLE.y1 - 1) inner.push({ x: o[0], y: o[1], s, side, row: 2 });
      }
    }
    return wall.concat(inner);
  }
  const POSTS = buildPosts();
  const NWALLPOSTS = POSTS.filter(p => !p.row).length;

  // ---- balance ----
  const START_GOLD = 160, BASE_INCOME = 3.0, GATE_HP = 1000, KING_HP = 400;
  const DIFFICULTY = { easy: 0.75, normal: 1, hard: 1.3 };
  const SCORE = { perSecond: 10, perKill: 5, perBoss: 100 };
  const MAXLVL = 9, UPG_MUL = [0.6, 0.9, 1.3, 1.8, 2.4, 3.1, 4.0, 5.0];   // upgrade from level n costs base cost x UPG_MUL[n-1]
  const DMG_TABLE = [1, 1.2, 1.4, 1.6, 1.8, 2.0, 2.2, 2.4, 2.6];           // towers: +20% damage and HP per level (literal table, no Math.pow in the sim)
  const BUILD = {
    barracks: { name: 'Barracks', code: 'B', tag: 'footmen', cost: 90, info: 'Trains footmen for free that hold the gate.', up: '+1 footman' },
    archery:  { name: 'Archery', code: 'A', tag: 'archers', cost: 110, info: 'Trains archers for free. They man the walls, nearest the gate first.', up: '+1 archer' },
    farm:     { name: 'Farm', code: 'F', tag: 'more gold', cost: 80, info: 'Brings 1.2 gold/s.', up: '+0.5 gold/s' },
    tavern:   { name: 'Tavern', code: 'T', tag: 'better soldiers', cost: 90, info: 'Makes your footmen and archers stronger.', up: '+10% soldier damage and HP' },
    armory:   { name: 'Armory', code: 'R', tag: 'better towers', cost: 130, info: 'Makes all your towers stronger.', up: '+10% tower damage and HP' },
    hut:      { name: 'Healing hut', code: 'H', tag: 'heals all', cost: 100, info: 'Heals every soldier, tower, the gate and the king, wherever they are.', up: '+25% healing' },
  };
  const BORDER = ['barracks', 'archery', 'farm', 'tavern', 'armory', 'hut'];
  const TOWER = {
    arch: { name: 'Archer tower', code: 'a', tag: 'fast arrows', cost: 60, hp: 160, dmg: 8, cd: 0.8, rng: 4.6, info: 'Fast, light arrows.' },
    oil:  { name: 'Oil cauldron', code: 'o', tag: 'short range', cost: 80, hp: 200, dmg: 14, cd: 1.5, rng: 2.8, splash: 1.0, oil: true, info: 'Pours boiling oil on everything at the wall foot. Short range, hits groups.' },
    xbow: { name: 'Crossbow', code: 'x', tag: 'heavy bolts', cost: 160, hp: 320, dmg: 40, cd: 2.2, rng: 6.5, big: true, aim: 'far', info: 'Slow, heavy bolts, long range. Shoots the enemy farthest away.' },
    cata: { name: 'Catapult', code: 'c', tag: 'area damage', cost: 240, hp: 300, dmg: 32, cd: 3.4, rng: 7.5, splash: 1.3, big: true, aim: 'group', info: 'Boulders hit every enemy in a small area. Aims at the biggest group.' },
  };
  const TORDER = ['arch', 'oil'], BIGORDER = ['xbow', 'cata'];
  const TUP = '+20% damage and HP';
  const FRIEND = {
    footman: { hp: 70, dmg: 8, cd: 0.8, spd: 1.9, r: 0.26, rng: 0, time: 6, cap: 5 },
    archer:  { hp: 32, dmg: 7, cd: 0.9, spd: 1.6, r: 0.22, rng: 4.4, time: 7, cap: 4 },
  };
  const ENEMY = {
    grunt:  { name: 'Grunt',  hp: 40,  dmg: 6,  cd: 1.0, spd: 1.25, r: 0.25, rng: 0, bounty: 3,  cost: 1,   from: 0,   w: 10 },
    runner: { name: 'Runner', hp: 22,  dmg: 4,  cd: 0.7, spd: 2.3,  r: 0.2,  rng: 0, bounty: 3,  cost: 1.3, from: 45,  w: 5 },
    bow:    { name: 'Archer', hp: 28,  dmg: 5,  cd: 1.3, spd: 1.0,  r: 0.22, rng: 4, bounty: 5,  cost: 2.5, from: 80,  w: 4 },
    brute:  { name: 'Brute',  hp: 260, dmg: 22, cd: 1.5, spd: 0.75, r: 0.42, rng: 0, bounty: 14, cost: 7,   from: 110, w: 3, gateMul: 2 },
    // not in EORDER: only the siege tower brings raiders, straight over the wall
    raider: { name: 'Raider', hp: 70,  dmg: 10, cd: 1.0, spd: 1.5,  r: 0.27, rng: 0, bounty: 6,  cost: 0,   from: 1e9, w: 0 },
    siege:  { name: 'Siege tower', hp: 800, dmg: 0, cd: 99, spd: 0.5, r: 0.9, rng: 0, bounty: 80, cost: 0, from: 1e9, w: 0, boss: true },
    ram:    { name: 'Battering ram', hp: 700, dmg: 60, cd: 2.4, spd: 0.6, r: 0.7, rng: 0, bounty: 90, cost: 0, from: 1e9, w: 0, boss: true, ram: true },
  };
  const EORDER = ['grunt', 'runner', 'bow', 'brute'];
  const BOSS = { first: 120, every: 150, gap: 3, firstGap: 1.5 };   // a boss at 2:00, then every 2:30: a siege tower or a battering ram (random)
  const HEAL = { unit: 5, tower: 4, gate: 10, king: 5 };                 // per second per hut, everywhere on the map
  const KING_ATK = { dmg: 10, cd: 0.7, rng: 1.3 };
  const MAX_ENEMIES = 260;
  const CHASE = 2.4;                                         // footmen only leave their post for enemies this close

  function mulberry32(a) { return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const dist = (ax, ay, bx, by) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by)); // never Math.hypot (not bit-exact across engines)

  function newGame(opts) {
    opts = opts || {};
    const seed = (opts.seed != null ? opts.seed : (Math.random() * 4294967296) >>> 0) >>> 0;
    const difficulty = DIFFICULTY[opts.difficulty] ? opts.difficulty : 'normal';
    return {
      seed, difficulty, rng: mulberry32(seed), tick: 0, over: false, noSpawn: !!opts.noSpawn,
      gold: START_GOLD, budget: 0, nextId: 1, kills: 0, spentTotal: 0,
      gate: { kind: 'gate', x: GATE.x, y: GATE.y, r: GATE.r, nx: 6, ny: GY_OUT, hp: GATE_HP, max: GATE_HP },
      king: { kind: 'king', x: KING_POS.x, y: KING_POS.y, r: 0.45, nx: 6, ny: 9, hp: KING_HP, max: KING_HP, cd: 0 },
      bld: new Array(NB).fill(null),      // { type, id, busy, prog }
      towers: new Array(NT).fill(null),   // { kind:'tower', type, x, y, r, hp, max, cd }
      fr: [], en: [], fx: [], log: [], bossN: 0, bossKills: 0,
    };
  }
  const secs = g => g.tick * DT;

  // ---- derived values ----
  const lv = it => it.lvl || 1;
  function sumB(g, type, base, step) { let v = 0; for (const b of g.bld) if (b && b.type === type) v += base + step * (lv(b) - 1); return v; }
  const towMul = g => 1 + sumB(g, 'armory', 0.2, 0.1);          // tower damage and HP
  const soldMul = g => 1 + sumB(g, 'tavern', 0.2, 0.1);         // footman and archer damage and HP
  const income = g => BASE_INCOME + sumB(g, 'farm', 1.2, 0.5);
  const healMul = b => 1 + 0.25 * (lv(b) - 1);
  const capOf = (ft, lvl) => FRIEND[ft].cap + (lvl - 1);
  const upgCost = (base, lvl) => lvl >= MAXLVL ? null : Math.round(base * UPG_MUL[lvl - 1] / 5) * 5;
  const baseCost = (g, s) => s < NB ? BUILD[g.bld[s].type].cost : TOWER[g.towers[s - NB].type].cost;
  const itemAt = (g, s) => s < NB ? g.bld[s] : g.towers[s - NB];
  const isBig = s => s >= NB + NS;

  // ---- player actions (the only inputs; logged for replays) ----
  // {a:'b', s:slot, k:code}  build; {a:'s', s:slot} sell; {a:'u', s:slot} upgrade; {a:'g'} repair / rebuild the gate
  function act(g, a) {
    if (g.over) return 'over';
    const err = apply(g, a);
    if (!err) g.log.push([g.tick, a.a, a.s == null ? '' : a.s, a.k || '']);
    return err;
  }
  function apply(g, a) {
    if (a.a === 'b') {
      const s = a.s | 0;
      if (s < 0 || s >= NB + NT) return 'slot';
      if (s < NB) {
        const type = BORDER.find(t => BUILD[t].code === a.k); if (!type) return 'type';
        if (g.bld[s]) return 'taken';
        if (g.gold < BUILD[type].cost) return 'gold';
        g.gold -= BUILD[type].cost; g.spentTotal += BUILD[type].cost;
        g.bld[s] = { type, id: g.nextId++, busy: false, prog: 0, slot: s, lvl: 1, inv: BUILD[type].cost };
      } else {
        const type = (isBig(s) ? BIGORDER : TORDER).find(t => TOWER[t].code === a.k); if (!type) return 'type';
        const i = s - NB;
        if (g.towers[i]) return 'taken';
        if (g.gold < TOWER[type].cost) return 'gold';
        g.gold -= TOWER[type].cost; g.spentTotal += TOWER[type].cost;
        const T = TOWER[type];
        const tm = towMul(g);
        g.towers[i] = { kind: 'tower', type, id: g.nextId++, x: TSLOTS[i].x, y: TSLOTS[i].y, r: isBig(s) ? 0.7 : 0.5, hp: T.hp * tm, max: T.hp * tm, m: tm, cd: 0, slot: s, lvl: 1, inv: T.cost, big: !!T.big };
      }
      return null;
    }
    if (a.a === 's') {
      const s = a.s | 0;
      if (s >= 0 && s < NB + NT && itemAt(g, s)) { const it = itemAt(g, s); g.gold += Math.floor(it.inv / 2); if (s < NB) { g.bld[s] = null; g.fr = g.fr.filter(f => f.src !== it.id); } else g.towers[s - NB] = null; return null; }   // selling a barracks or archery sends its soldiers home
      return 'empty';
    }
    if (a.a === 'u') {
      const s = a.s | 0;
      if (s < 0 || s >= NB + NT) return 'slot';
      const it = itemAt(g, s); if (!it) return 'empty';
      if (lv(it) >= MAXLVL) return 'max';
      const c = upgCost(baseCost(g, s), lv(it));
      if (g.gold < c) return 'gold';
      g.gold -= c; g.spentTotal += c; it.inv += c; it.lvl = lv(it) + 1;
      if (s >= NB) { const T = TOWER[it.type], nm = T.hp * DMG_TABLE[it.lvl - 1] * (it.m || 1); it.hp += nm - it.max; it.max = nm; }
      return null;
    }
    if (a.a === 'g') {
      const gt = g.gate, c = gateCost(g);
      if (c == null) return 'full';
      if (g.gold < c) return 'gold';
      g.gold -= c; g.spentTotal += c;
      gt.hp = Math.min(gt.max, gt.hp <= 0 ? 400 : gt.hp + 300);
      return null;
    }
    return 'action';
  }
  function gateCost(g) { return g.gate.hp <= 0 ? 150 : g.gate.hp < g.gate.max ? 40 : null; }

  // ---- geometry ----
  const inCastle = (x, y) => x > CASTLE.x0 + WT && x < CASTLE.x1 - WT && y > CASTLE.y0 + WT && y < CASTLE.y1 - WT;
  const inWood = (x, y) => { for (const w of WOOD) if (x >= w.x0 && x <= w.x1 && y >= w.y0 && y <= w.y1) return true; return false; };
  // push a moving circle out of a box, towards the side it came from
  function pushBox(e, b) {
    const x0 = b.x0 - e.r, x1 = b.x1 + e.r, y0 = b.y0 - e.r, y1 = b.y1 + e.r;
    if (e.x <= x0 || e.x >= x1 || e.y <= y0 || e.y >= y1) return;
    if (e.py <= y0) e.y = y0; else if (e.py >= y1) e.y = y1;
    else if (e.px <= x0) e.x = x0; else if (e.px >= x1) e.x = x1;
    else {
      const dl = e.x - x0, dr = x1 - e.x, du = e.y - y0, dd = y1 - e.y, m = Math.min(dl, dr, du, dd);
      if (m === dl) e.x = x0; else if (m === dr) e.x = x1; else if (m === du) e.y = y0; else e.y = y1;
    }
  }
  function collide(g, e, enemy) {
    for (const b of WALLS) pushBox(e, b);
    if (enemy && g.gate.hp > 0) pushBox(e, GATEBOX);
    if (e.x < -1.5) e.x = -1.5; else if (e.x > W + 1.5) e.x = W + 1.5;
    if (e.y < -1.5) e.y = -1.5; else if (e.y > H + 1.5) e.y = H + 1.5;
  }
  // does the segment a->b cross the (slightly shrunk) rectangle R?
  function segHitsRect(ax, ay, bx, by, R) {
    const e = 0.02, x0 = R.x0 + e, x1 = R.x1 - e, y0 = R.y0 + e, y1 = R.y1 - e;
    const dx = bx - ax, dy = by - ay;
    let t0 = 0, t1 = 1, p, q, r;
    for (let k = 0; k < 4; k++) {
      if (k === 0) { p = -dx; q = ax - x0; } else if (k === 1) { p = dx; q = x1 - ax; } else if (k === 2) { p = -dy; q = ay - y0; } else { p = dy; q = y1 - ay; }
      if (p === 0) { if (q < 0) return false; continue; }
      r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
    return t0 < t1;
  }
  const CORNERS = [[NAVR.x0, NAVR.y0], [NAVR.x1, NAVR.y0], [NAVR.x0, NAVR.y1], [NAVR.x1, NAVR.y1]];
  // next waypoint for a unit at (px,py) that wants to reach (tx,ty); castle walls and gate are routed around/through
  function waypoint(g, px, py, tx, ty, enemy) {
    const pin = inCastle(px, py), tin = inCastle(tx, ty);
    const gateOpenFor = !enemy || g.gate.hp <= 0;
    if (pin && !tin) { if (py < 13 - WT && !(Math.abs(px - 6) < 0.5 && py > GY_IN - 0.1)) return [6, GY_IN]; return [tx, ty]; }
    if (!pin && tin) {
      if (!gateOpenFor) return [6, GY_OUT];
      if (py > 13 + WT + 0.05 && Math.abs(px - 6) < 0.7) return [6, GY_IN];
      if (py >= 13 - WT && py <= 13 + WT + 0.05 && Math.abs(px - 6) < 0.8) return [tx, ty];
      return waypoint(g, px, py, 6, 13 + WT + 0.75, enemy);
    }
    if (pin && tin) return [tx, ty];
    if (!segHitsRect(px, py, tx, ty, NAVR)) return [tx, ty];
    let best = null, bc = Infinity;
    for (const c of CORNERS) {
      if (segHitsRect(px, py, c[0], c[1], NAVR)) continue;
      const cost = dist(px, py, c[0], c[1]) + dist(c[0], c[1], tx, ty) + (segHitsRect(c[0], c[1], tx, ty, NAVR) ? 12 : 0);
      if (cost < bc) { bc = cost; best = c; }
    }
    return best || [tx, ty];
  }

  // ---- combat helpers ----
  function fx(g, k, x0, y0, x1, y1, life, age) { if (g.fx.length < 220) g.fx.push({ k, x0, y0, x1, y1, age: age || 0, life: life || 0.18 }); }
  function hurt(g, t, amount) {
    if (t.hp <= 0) return;
    t.hp -= amount;
    if (t.hp <= 0) {
      t.hp = 0;
      if (t.kind === 'king') { g.over = true; }
      else if (t.kind === 'tower') { g.towers[t.slot - NB] = null; fx(g, 'boom', t.x, t.y, 0, 0, 0.6); }
      else if (t.kind === 'gate') fx(g, 'boom', t.x, t.y, 0, 0, 0.8);
      else t.dead = true;
    }
  }

  // ---- spawning ----
  function pickEnemy(g) {
    const t = secs(g); let tot = 0;
    for (const k of EORDER) if (t >= ENEMY[k].from) tot += ENEMY[k].w;
    let r = g.rng() * tot;
    for (const k of EORDER) { if (t < ENEMY[k].from) continue; r -= ENEMY[k].w; if (r <= 0) return k; }
    return 'grunt';
  }
  function spawnWave(g) {
    // a swarm: one type, one edge point, as many as the budget buys (max 12)
    const type = pickEnemy(g), T = ENEMY[type];
    if (g.budget < T.cost * 2 && g.budget < 3) return;
    const n = Math.min(12, Math.max(1, Math.floor(g.budget / T.cost)));
    if (g.en.length + n > MAX_ENEMIES) return;
    g.budget -= n * T.cost;
    const r = g.rng(), q = g.rng();
    let px, py;
    if (r < 0.4) { px = q * W; py = -0.8; } else if (r < 0.6) { px = -0.8; py = q * 12; } else if (r < 0.8) { px = W + 0.8; py = q * 12; } else { px = q * W; py = H + 0.8; }
    const hpMul = 1 + secs(g) / 400;
    for (let i = 0; i < n; i++) {
      const x = px + (g.rng() - 0.5) * 1.6, y = py + (g.rng() - 0.5) * 1.6;
      g.en.push({ id: g.nextId++, type, x, y, px: x, py: y, r: T.r, hp: T.hp * hpMul, max: T.hp * hpMul, cd: g.rng() * T.cd, tgt: null, rt: i % 9, lane: (g.rng() - 0.5) * 1.2 });
    }
  }

  // ---- unit logic ----
  // enemies inside the castle (raiders from a siege tower) are attacked first by everything in range
  function nearestEnemy(g, x, y, range, insideOnly) {
    let best = null, bd = range, bin = null, bind = range;
    for (const e of g.en) {
      if (e.dead) continue;
      const d = dist(x, y, e.x, e.y); if (d >= range) continue;
      if (d < bind && inCastle(e.x, e.y)) { bind = d; bin = e; }
      else if (!insideOnly && d < bd) { bd = d; best = e; }
    }
    return bin || best;
  }
  // crossbows shoot the enemy farthest away, catapults the one with the most enemies around it (within the boulder's splash);
  // raiders inside the castle always come first. Strict comparisons, first in list order wins ties: deterministic.
  function towerTarget(g, t, T) {
    let inside = false;
    for (const e of g.en) if (!e.dead && inCastle(e.x, e.y) && dist(t.x, t.y, e.x, e.y) < T.rng) { inside = true; break; }
    let best = null, bs = -1, bd = 1e9;
    for (const e of g.en) {
      if (e.dead || (inside && !inCastle(e.x, e.y))) continue;
      const d = dist(t.x, t.y, e.x, e.y); if (d >= T.rng) continue;
      let sc = d;
      if (T.aim === 'group') {
        sc = 0; const r2 = T.splash * T.splash;
        for (const o of g.en) { if (o.dead) continue; const dx = o.x - e.x, dy = o.y - e.y; if (dx * dx + dy * dy <= r2) sc++; }
        if (sc < bs || (sc === bs && d >= bd)) continue;    // fewer in the blast, or the same but farther from the tower
        bd = d;
      } else if (sc <= bs) continue;
      bs = sc; best = e;
    }
    return best;
  }
  function stepMove(g, u, tx, ty, spd, enemy) {
    const dx = tx - u.x, dy = ty - u.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1e-6) return;
    const s = Math.min(d, spd * DT);
    u.x += dx / d * s; u.y += dy / d * s;
  }
  function rally(g, f) {
    // footmen hold outside the gate, archers behind it; spread by their index
    const i = f.idx;
    if (f.type === 'footman') return [6 + ((i % 5) - 2) * 0.7, 14.5 + Math.floor(i / 5) * 0.6];
    const p = POSTS[f.post] || POSTS[POSTS.length - 1 - (f.post % POSTS.length)] || POSTS[0];
    return [p.x, p.y];
  }
  // every archer keeps its own post on the wall. A new archer takes the frontmost free post; when a post in front of the rearmost
  // archer frees up (death, sale), exactly that rearmost archer walks forward to fill it (no one else moves)
  function assignPosts(g) {
    const n = POSTS.length, used = new Array(n).fill(false), over = [];
    let rear = null;
    for (const f of g.fr) {
      if (f.type !== 'archer') continue;
      if (f.post == null) { over.push(f); continue; }
      if (f.post < n) used[f.post] = true;
      if (rear === null || f.post > rear.post) rear = f;
    }
    let free = 0;
    for (const f of over) { while (free < n && used[free]) free++; f.post = free < n ? free : n + (f.id % 7); if (free < n) used[free] = true; }
    for (;;) {                                         // gap in front of the rearmost archer
      rear = null; for (const f of g.fr) if (f.type === 'archer' && f.post < n && (rear === null || f.post > rear.post)) rear = f;
      if (!rear) return;
      let gap = 0; while (gap < n && used[gap]) gap++;
      if (gap >= rear.post) return;
      used[rear.post] = false; rear.post = gap; used[gap] = true;
    }
  }
  // tavern and armory change the stats of units and towers that already exist: rescale max HP and keep the HP fraction
  function syncStats(g) {
    const sm = soldMul(g), tm = towMul(g);
    for (const f of g.fr) if (f.m !== sm) { const k = f.m ? sm / f.m : 1; f.hp *= k; f.max *= k; f.m = sm; }
    for (const t of g.towers) if (t && t.m !== tm) { const k = t.m ? tm / t.m : 1; t.hp *= k; t.max *= k; t.m = tm; }
  }
  function stepFriends(g) {
    // training
    const counts = {};
    for (const f of g.fr) counts[f.src] = (counts[f.src] || 0) + 1;
    const sm = soldMul(g);
    for (const b of g.bld) {
      if (!b || (b.type !== 'barracks' && b.type !== 'archery')) continue;
      const ft = b.type === 'barracks' ? 'footman' : 'archer', F = FRIEND[ft];
      const cnt = counts[b.id] || 0;
      if (!b.busy) {
        if (cnt < capOf(ft, lv(b))) { b.busy = true; b.prog = 0; }   // units are free: the building's level caps them
      } else {
        b.prog += DT;
        if (b.prog >= F.time) {
          b.busy = false;
          const p = BSLOTS[b.slot];
          g.fr.push({ id: g.nextId++, type: ft, src: b.id, idx: cnt, x: p.x, y: p.y + 0.5, px: p.x, py: p.y + 0.5, r: F.r, hp: F.hp * sm, max: F.hp * sm, m: sm, cd: 0, tgt: null, rt: 0 });
          counts[b.id] = cnt + 1;
        }
      }
    }
    // re-index so each source keeps compact post indices
    const seen = {};
    for (const f of g.fr) { f.idx = seen[f.src] || 0; seen[f.src] = f.idx + 1; }
    assignPosts(g);
    for (const f of g.fr) {
      f.px = f.x; f.py = f.y;
      const F = FRIEND[f.type];
      f.cd -= DT;
      if (f.tgt && f.tgt.dead) f.tgt = null;
      if (--f.rt <= 0) {
        f.rt = 8;
        const rp = rally(g, f);
        let t = null;
        if (f.type === 'footman') {
          t = nearestEnemy(g, f.x, f.y, 99, true);
          if (!t) {
            // hold the post: only step out for an enemy that is close, and keep a target while it stays close (no ping-pong)
            const cur = f.tgt && !f.tgt.dead && dist(f.x, f.y, f.tgt.x, f.tgt.y) < CHASE + 0.8 ? f.tgt : null;
            t = cur || nearestEnemy(g, f.x, f.y, CHASE);
          }
          if (t && !inCastle(t.x, t.y) && dist(t.x, t.y, rp[0], rp[1]) > 5.5) t = null; // leash
        } else {
          const cur = f.tgt && !f.tgt.dead && dist(f.x, f.y, f.tgt.x, f.tgt.y) < F.rng ? f.tgt : null;   // keep a target in range
          t = cur || nearestEnemy(g, f.x, f.y, F.rng);
        }
        f.tgt = t;
      }
      const rp = rally(g, f);
      f.eng = false;
      if (f.type === 'archer') {             // archers never leave their post on the wall: they walk to it, and shoot whatever is in range
        const d = dist(f.x, f.y, rp[0], rp[1]);
        if (d > 0.06) stepMove(g, f, rp[0], rp[1], F.spd, false);
        const t = f.tgt;
        if (t && f.cd <= 0 && dist(f.x, f.y, t.x, t.y) <= F.rng) {
          f.cd = F.cd; hurt(g, t, F.dmg * f.m); fx(g, 'arrow', f.x, f.y, t.x, t.y); killReward(g, t);
        }
      } else if (f.tgt) {
        const t = f.tgt, d = dist(f.x, f.y, t.x, t.y), reach = F.rng > 0 ? F.rng : f.r + t.r + 0.12;
        if (d > reach) { const w = waypoint(g, f.x, f.y, t.x, t.y, false); stepMove(g, f, w[0], w[1], F.spd, false); }
        else f.eng = true;
        if (d <= reach && f.cd <= 0) {
          f.cd = F.cd;
          hurt(g, t, F.dmg * f.m);
          if (F.rng > 0) fx(g, 'arrow', f.x, f.y, t.x, t.y);
          killReward(g, t);
        }
      } else {
        const d = dist(f.x, f.y, rp[0], rp[1]);
        if (d > 0.08) { const w = waypoint(g, f.x, f.y, rp[0], rp[1], false); stepMove(g, f, w[0], w[1], F.spd, false); }
      }
    }
  }
  function killReward(g, t) { if (t.dead && !t.counted) { t.counted = true; g.kills++; g.gold += ENEMY[t.type].bounty; if (ENEMY[t.type].boss) { g.bossKills++; fx(g, 'boom', t.x, t.y, 0, 0, 1); } } }

  function enemyTarget(g, e) {
    const T = ENEMY[e.type];
    const aggro = T.rng > 0 ? T.rng + 0.3 : 2.0;
    // keep a friend target while it stays close: switching between a soldier and the gate every few ticks makes crowds slosh sideways
    // a melee enemy outside a closed gate cannot reach a soldier behind the wall: it would press along the wall following him
    const walled = T.rng === 0 && g.gate.hp > 0 && !inCastle(e.x, e.y);
    const cur = e.tgt;
    if (cur && cur.kind !== 'gate' && cur.kind !== 'king' && !cur.dead && cur.hp > 0 && dist(e.x, e.y, cur.x, cur.y) < aggro + 0.7 && !(walled && inCastle(cur.x, cur.y)) && !(T.rng === 0 && cur.type === 'archer')) return cur;
    let best = null, bd = aggro;
    // archers on the wall are out of reach of melee enemies
    for (const f of g.fr) { if (f.dead || (walled && inCastle(f.x, f.y)) || (T.rng === 0 && f.type === 'archer')) continue; const d = dist(e.x, e.y, f.x, f.y); if (d < bd) { bd = d; best = f; } }
    if (T.rng > 0) for (const t of g.towers) { if (!t) continue; const d = dist(e.x, e.y, t.x, t.y); if (d < bd) { bd = d; best = t; } }
    if (best) return best;
    if (inCastle(e.x, e.y)) return g.king;       // raiders inside never bother with the gate
    return g.gate.hp > 0 ? g.gate : g.king;
  }
  const mass = u => u.r * u.r * u.r;
  // Waiting their turn: a melee enemy that is not yet in reach holds still while an enemy that is already hitting
  // the same target (or itself waiting for it) stands right in front of it, unless it is much heavier (then it shoves through).
  function isBlocked(g, e, wx, wy) {
    const ux = wx - e.x, uy = wy - e.y, ul = Math.sqrt(ux * ux + uy * uy);
    if (ul < 1e-6) return null;
    const me = mass(e) * 0.5;
    for (const o of g.en) {
      if (o === e || o.dead || o.tgt !== e.tgt || !(o.eng || o.wait)) continue;
      const To = ENEMY[o.type]; if (To.boss || To.rng > 0) continue;
      const dx = o.x - e.x; if (dx > 1.2 || dx < -1.2) continue;
      const dy = o.y - e.y; if (dy > 1.2 || dy < -1.2) continue;
      const d2 = dx * dx + dy * dy, lim = e.r + o.r + 0.2;
      if (d2 > lim * lim) continue;
      if (dx * ux + dy * uy < 0.3 * ul * Math.sqrt(d2)) continue;    // not in front of me
      if (me > mass(o)) continue;                                      // I am more than twice as heavy: I push through
      return o;
    }
    return null;
  }
  // a siege tower rolls up to a wall, docks, and sends a few raiders over it; a ram rolls up to the gate and batters it
  function stepBoss(g, e, T) {
    const D = e.dock, dx = D.x - e.x, dy = D.y - e.y, d = Math.sqrt(dx * dx + dy * dy);
    if (T.ram && g.gate.hp <= 0 && e.docked) { e.dead = true; e.counted = true; fx(g, 'boom', e.x, e.y, 0, 0, 0.9); return; }   // the spent ram falls apart (it would plug the gate gap)
    if (d > 0.06) { e.docked = false; stepMove(g, e, D.x, D.y, T.spd * (inWood(e.x, e.y) ? WOOD_SLOW : 1), true); return; }
    e.docked = true;
    if (T.ram) {
      if (e.cd <= 0) { e.cd = T.cd; hurt(g, g.gate, T.dmg * e.pow); fx(g, 'boom', g.gate.x, g.gate.y + 0.5, 0, 0, 0.35); }
      return;
    }
    e.boardCd -= DT;
    if (e.boardCd <= 0 && e.boarded < e.boardMax) {
      e.boarded++; e.boardCd = BOSS.gap;
      const R = ENEMY.raider, hpMul = 1 + secs(g) / 400, k = 0.55 + WT;
      const x = D.side === 'w' ? 2.5 + k : D.side === 'e' ? 9.5 - k : D.x, y = D.side === 'n' ? 5 + k : D.y;
      g.en.push({ id: g.nextId++, type: 'raider', x, y, px: x, py: y, r: R.r, hp: R.hp * hpMul, max: R.hp * hpMul, cd: 0.5, tgt: null, rt: 0, lane: 0 });
      fx(g, 'boom', x, y, 0, 0, 0.4);
    }
  }
  // kind: 'siege' | 'ram' (random if omitted); side: 'n' | 'w' | 'e' for the siege tower (the ram always goes to the gate)
  function spawnBoss(g, side, kind) {
    const n = g.bossN++, q = g.rng(), r = g.rng(), k = g.rng();
    if (!kind) kind = k < 0.5 ? 'siege' : 'ram';
    const T = ENEMY[kind];
    const hp = T.hp * (1 + 0.3 * n) * (1 + secs(g) / 400);
    g.lastBoss = kind;
    if (kind === 'ram') {
      const x = 4.8 + q * 2.4, y = H + 1.2, dock = { x: 6, y: 13 + WT + T.r + 0.05, side: 's' };   // docks with its head against the gate
      g.en.push({ id: g.nextId++, type: 'ram', boss: true, x, y, px: x, py: y, r: T.r, hp, max: hp, cd: 1, tgt: null, rt: 99, lane: 0, dock, docked: false, pow: 1 + 0.1 * Math.min(n, 6) });
      return g.en[g.en.length - 1];
    }
    if (!side) side = r < 0.4 ? 'n' : r < 0.7 ? 'w' : 'e';
    let x, y, dock;
    if (side === 'n') { x = 3.8 + q * 4.4; y = -1.2; dock = { x, y: 5 - WT - T.r - 0.05 }; }
    else if (side === 'w') { x = -1.2; y = 6 + q * 5; dock = { x: 2.5 - WT - T.r - 0.05, y }; }
    else { x = W + 1.2; y = 6 + q * 5; dock = { x: 9.5 + WT + T.r + 0.05, y }; }
    dock.side = side;
    g.en.push({ id: g.nextId++, type: 'siege', boss: true, x, y, px: x, py: y, r: T.r, hp, max: hp, cd: 0, tgt: null, rt: 99, lane: 0, dock, docked: false, boardCd: BOSS.firstGap, boarded: 0, boardMax: 3 + Math.min(n, 4) });
    return g.en[g.en.length - 1];
  }
  const nextBoss = g => BOSS.first + g.bossN * BOSS.every - secs(g);
  function stepEnemies(g) {
    for (const e of g.en) {
      e.px = e.x; e.py = e.y;
      const T = ENEMY[e.type];
      e.cd -= DT;
      if (T.boss) { stepBoss(g, e, T); continue; }
      if (e.tgt && (e.tgt.dead || e.tgt.hp <= 0)) e.tgt = null;
      if (--e.rt <= 0) { e.rt = 10 + (e.id % 7); e.tgt = enemyTarget(g, e); }
      if (!e.tgt) e.tgt = enemyTarget(g, e);
      const t = e.tgt;
      const d = dist(e.x, e.y, t.x, t.y);
      const reach = T.rng > 0 ? T.rng + (t.r || 0) : e.r + t.r + 0.15;
      // ranged enemies only shoot from on the map (off the edge you cannot see them): they keep walking in until they are on it
      const seen = e.x >= 0 && e.x <= W && e.y >= 0 && e.y <= H, canHit = d <= reach && (T.rng === 0 || seen);
      e.eng = canHit; e.wait = false;
      if (!canHit) {
        let gx = t.nx != null ? t.nx + (t.kind === 'gate' ? e.lane * 0.5 : 0) : t.x, gy = t.ny != null ? t.ny : t.y;
        const w = waypoint(g, e.x, e.y, gx, gy, true);
        let go = true;
        if (T.rng === 0) {
          if (e.free > 0) e.free--;
          else {
            if ((e.bk = (e.bk | 0) - 1) <= 0) { e.bk = 5; const o = isBlocked(g, e, w[0], w[1]); e.blk = !!o; e.hd = !!o && !!(o.eng || o.hd); }
            if (e.blk) {
              go = false; e.wait = true;
              // a queue that ends at an enemy who is hitting the target is fine; waiting 4 s in a queue with no such head is a deadlock: push on for 2 s
              if (e.hd) e.wt = 0; else if ((e.wt = (e.wt | 0) + 1) > 240) { e.wt = 0; e.free = 120; }
            } else e.wt = 0;
          }
        }
        if (go) stepMove(g, e, w[0], w[1], T.spd * (inWood(e.x, e.y) ? WOOD_SLOW : 1), true);
      }
      if (canHit && e.cd <= 0) {
        e.cd = T.cd;
        let dmg = T.dmg; if (t.kind === 'gate' && T.gateMul) dmg *= T.gateMul;
        hurt(g, t, dmg);
        if (T.rng > 0) fx(g, 'earrow', e.x, e.y, t.x, t.y);
        if (g.over) return;
      }
    }
  }
  function stepTowers(g) {
    const tm = towMul(g);
    for (const t of g.towers) {
      if (!t) continue;
      const T = TOWER[t.type];
      t.cd -= DT;
      if (t.cd > 0) continue;
      const e = T.aim ? towerTarget(g, t, T) : nearestEnemy(g, t.x, t.y, T.rng);
      if (!e) continue;
      t.cd = T.cd;
      const dm = T.dmg * DMG_TABLE[lv(t) - 1] * tm;
      if (T.splash) {
        for (const o of g.en) if (!o.dead && (o === e || dist(e.x, e.y, o.x, o.y) <= T.splash)) { hurt(g, o, dm); killReward(g, o); }
        if (T.oil) { fx(g, 'oil', t.x, t.y, e.x, e.y, 0.35); fx(g, 'flame', e.x, e.y, 0, 0, 0.7, -0.3); }
        else { fx(g, 'rock', t.x, t.y, e.x, e.y, 0.3); fx(g, 'splash', e.x, e.y, 0, 0, 0.45, -0.3); }
        continue;
      }
      hurt(g, e, dm);
      fx(g, t.type === 'xbow' ? 'bolt' : 'arrow', t.x, t.y, e.x, e.y);
      killReward(g, e);
    }
    const k = g.king; k.cd -= DT;
    if (k.cd <= 0) { const e = nearestEnemy(g, k.x, k.y, KING_ATK.rng); if (e) { k.cd = KING_ATK.cd; hurt(g, e, KING_ATK.dmg); fx(g, 'slash', k.x, k.y, e.x, e.y, 0.12); killReward(g, e); } }
  }
  // a healing hut reaches everything on the map
  function stepHuts(g) {
    for (const b of g.bld) {
      if (!b || b.type !== 'hut') continue;
      const d = DT * healMul(b);
      for (const f of g.fr) f.hp = Math.min(f.max, f.hp + HEAL.unit * d);
      for (const t of g.towers) if (t) t.hp = Math.min(t.max, t.hp + HEAL.tower * d);
      if (g.gate.hp > 0) g.gate.hp = Math.min(g.gate.max, g.gate.hp + HEAL.gate * d);
      g.king.hp = Math.min(g.king.max, g.king.hp + HEAL.king * d);
    }
  }
  // push overlapping units apart; the push is shared by mass, so a heavy unit shoves light ones aside and a boss cannot be moved at all.
  // A unit that is in reach of its target and hitting it counts double (queueing units do not shove it off its spot).
  function separate(g) {
    const nf = g.fr.length, n = nf + g.en.length;
    for (let i = 0; i < n; i++) {
      const a = i < nf ? g.fr[i] : g.en[i - nf];
      const wa = a.boss ? 1e4 : mass(a) * (a.eng ? 2 : 1);
      for (let j = i + 1; j < n; j++) {
        const b = j < nf ? g.fr[j] : g.en[j - nf];
        const dx = b.x - a.x; if (dx > 1 || dx < -1) continue;
        const dy = b.y - a.y; if (dy > 1 || dy < -1) continue;
        const min = (a.r + b.r) * 0.95, d2 = dx * dx + dy * dy;
        if (d2 >= min * min) continue;
        const wb = b.boss ? 1e4 : mass(b) * (b.eng ? 2 : 1);
        const d = Math.sqrt(d2) || 0.001, push = min - d, pa = push * wb / (wa + wb), pb = push - pa;
        const nx = d2 < 1e-8 ? 1 : dx / d, ny = d2 < 1e-8 ? 0 : dy / d;
        a.x -= nx * pa; a.y -= ny * pa; b.x += nx * pb; b.y += ny * pb;
      }
    }
  }

  function tick(g) {
    if (g.over) return;
    g.tick++;
    syncStats(g);
    g.gold += income(g) * DT;
    // enemies come in swarms without a break: spend a budget that grows over time
    if (!g.noSpawn) {
      g.budget += (0.4 + 0.009 * secs(g)) * DIFFICULTY[g.difficulty] * DT;
      if (g.tick % 60 === 0) { if (nextBoss(g) <= 0) spawnBoss(g); spawnWave(g); }
    }
    stepTowers(g);
    stepHuts(g);
    stepFriends(g);
    stepEnemies(g);
    separate(g);
    for (const f of g.fr) if (f.type !== 'archer') collide(g, f, false);
    for (const e of g.en) collide(g, e, true);
    for (const e of g.en) killReward(g, e);
    if (g.en.some(e => e.dead)) { for (const e of g.en) if (e.dead) fx(g, 'dead', e.x, e.y, 0, 0, 1.2); g.en = g.en.filter(e => !e.dead); }
    if (g.fr.some(f => f.dead)) { for (const f of g.fr) if (f.dead) fx(g, 'deadf', f.x, f.y, 0, 0, 1.2); g.fr = g.fr.filter(f => !f.dead); }
    for (const f of g.fx) f.age += DT;
    if (g.fx.length && g.fx[0].age > g.fx[0].life) g.fx = g.fx.filter(f => f.age <= f.life);
  }

  function score(g) { return Math.floor(secs(g) * SCORE.perSecond) + g.kills * SCORE.perKill + g.bossKills * SCORE.perBoss; }

  // ---- replay code: SC4.<seed36>.<name>.<end tick36>.<difficulty>.<moves> ----
  // moves: "<tick36>:<b|s|u|g><slot36><code>" joined by "_"
  function encodeReplay(g, name) {
    const nm = String(name || 'King').replace(/[^A-Za-z0-9]/g, '').slice(0, 12) || 'King';
    const mv = g.log.map(e => e[0].toString(36) + ':' + e[1] + (e[1] === 'g' ? '' : e[2].toString(36)) + e[3]).join('_');
    return ['SC4', g.seed.toString(36), nm, g.tick.toString(36), g.difficulty, mv].join('.');
  }
  function decodeReplay(code) {
    const p = String(code || '').trim().split('.');
    if (p.length !== 6 || p[0] !== 'SC4') return null;
    const seed = parseInt(p[1], 36), end = parseInt(p[3], 36);
    if (!isFinite(seed) || !isFinite(end) || !DIFFICULTY[p[4]] || !/^[A-Za-z0-9]{1,12}$/.test(p[2])) return null;
    const ev = [];
    if (p[5]) for (const tok of p[5].split('_')) {
      const m = /^([0-9a-z]+):([bsgu])([0-9a-z]?)([A-Za-z]?)$/.exec(tok); if (!m) return null;
      const t = parseInt(m[1], 36);
      if (m[2] === 'g') ev.push([t, { a: 'g' }]);
      else if (m[2] === 's' || m[2] === 'u') ev.push([t, { a: m[2], s: parseInt(m[3], 36) }]);
      else ev.push([t, { a: 'b', s: parseInt(m[3], 36), k: m[4] }]);
    }
    return { seed, end, name: p[2], difficulty: p[4], events: ev };
  }
  function newReplay(rp) { return { rp, g: newGame({ seed: rp.seed, difficulty: rp.difficulty }), next: 0 }; }
  function replayTick(r) {
    const g = r.g, ev = r.rp.events;
    if (g.over || g.tick >= r.rp.end) return false;
    while (r.next < ev.length && ev[r.next][0] <= g.tick) { apply(g, ev[r.next++][1]); }
    tick(g);
    return !g.over && g.tick < r.rp.end;
  }
  // order-sensitive fingerprint of the game state, for determinism tests
  function hash(g) {
    let h = 0; const add = v => { h = (Math.imul(h, 31) + Math.round(v * 1000)) | 0; };
    add(g.tick); add(g.gold); add(g.kills); add(g.king.hp); add(g.gate.hp);
    for (const e of g.en) { add(e.x); add(e.y); add(e.hp); }
    for (const f of g.fr) { add(f.x); add(f.y); add(f.hp); }
    return h;
  }

  const RANKS = [{ name: 'Emperor', stars: 4 }, { name: 'Duke', stars: 3 }, { name: 'Knight', stars: 2 }];
  const rankOf = place => place === 1 ? RANKS[0] : place <= 3 ? RANKS[1] : RANKS[2];

  const api = { VERSION, DT, W, H, CASTLE, WT, GATE, KING_POS, WOOD, TUP, BSLOTS, TSLOTS, NB, NT, NS, BIGORDER, MAXLVL, DMG_TABLE, BOSS, capOf, upgCost, baseCost, itemAt, isBig, healMul, nextBoss, spawnBoss, WALLS, GATEBOX, BUILD, BORDER, TOWER, TORDER, FRIEND, ENEMY, EORDER, HEAL, DIFFICULTY, SCORE, START_GOLD, GATE_HP, KING_HP,
    newGame, tick, act, apply, gateCost, income, towMul, soldMul, score, secs, encodeReplay, decodeReplay, newReplay, replayTick, hash, rankOf, RANKS, mulberry32, inCastle, waypoint, inWood, POSTS, NWALLPOSTS, towerTarget };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Sim = api;
})(typeof self !== 'undefined' ? self : this);
