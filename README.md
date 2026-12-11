# Storm Castle

A real-time castle defence game for the browser, built for phones (iPhone home-screen web app too).

**Play:** https://stewie-steward.github.io/storm-castle/

## How to play
- Your castle stands in the middle of the map: a courtyard with the king in the centre, **6 building slots** inside, **8 small tower slots** on the walls and **4 big slots** in the corner towers. Outside lie a wood (north-west, enemies move 35% slower in it) and grassland.
- Red enemy swarms come from all sides, **without a break**: a budget grows every second and is spent on swarms of one enemy type from a random edge. There is no win; you last as long as you can. If the enemies break the gate and kill the king, the game is over.
- Tap an empty slot to build, tap a building or tower to **upgrade** or sell it (50% of everything you put into it comes back), tap the gate to repair or rebuild it. The game keeps running while you choose.
- The gate blocks enemies until its HP is gone. Your own soldiers pass through it freely. Enemy melee units attack the nearest soldier in reach, otherwise the gate (or the king once the gate is down); enemy archers also shoot at towers. A melee enemy outside a closed gate cannot reach soldiers behind the wall and does not chase them. Enemy archers only shoot once they are on the map (they keep walking in from the edge until then).
- **Crowds**: only as many enemies as fit hit the gate at a time, the others wait their turn behind them. Heavy units (brutes, bosses) shove lighter ones aside and get to the front; a boss cannot be pushed away at all.
- Income: 3 gold per second, +1.2 per farm, plus a bounty for every kill. Start gold 160. Soldiers cost nothing: the building only caps how many it keeps.
- **Storm**: at 2:00 and then every 2:30 a boss rolls in with rain and lightning, randomly a siege tower or a battering ram. The **siege tower** docks at a wall and sends a few raiders over it. Raiders inside the castle go for the king, and everything you have shoots them first. Destroy the tower to stop the stream (+80 gold, +100 score). The **battering ram** rolls up to the gate and batters it (60 damage every 2.4 s, a little more with every boss). Destroy it before the gate falls (+90 gold, +100 score); a ram that breaks the gate falls apart.

## Buildings (inside the castle)
| Building | Cost | Effect | Each upgrade |
|---|---|---|---|
| Barracks | 90 | Trains footmen for free (6 s each, up to 5). They hold the ground outside the gate and fight. | +1 footman |
| Archery | 110 | Trains archers for free (7 s each, up to 4). They stand on the wall walk, the first ones next to the gate, more and more round the back (never on a tower place); when a front archer falls, the rearmost one takes his post. Range 4.4. Melee enemies cannot reach them, enemy archers can. | +1 archer |
| Farm | 80 | +1.2 gold/s | +0.5 gold/s |
| Tavern | 90 | Footmen and archers get +20% damage and HP (also those already trained) | +10% |
| Armory | 130 | All towers get +20% damage and HP (also those already built) | +10% |
| Healing hut | 100 | Heals every soldier (5 HP/s), tower (4), the gate (10) and the king (5), wherever they are. No radius. | +25% healing |

Taverns, armories, huts and farms stack. Fallen soldiers are replaced automatically as long as the building is below its cap.

## Towers (on the walls)
| Tower | Slot | Cost | HP | Damage | Rate | Range |
|---|---|---|---|---|---|---|
| Archer tower | small (8) | 60 | 160 | 8 | 0.8 s | 4.6 |
| Oil cauldron | small (8) | 80 | 200 | 14 to everything within 1.0 of the target | 1.5 s | 2.8 |
| Crossbow | big (4 corners) | 160 | 320 | 40 (shoots the enemy farthest away) | 2.2 s | 6.5 |
| Catapult | big (4 corners) | 240 | 300 | 32 to everything within 1.3 (aims at the biggest group) | 3.4 s | 7.5 |

Every upgrade gives +20% damage and HP. A destroyed tower leaves an empty slot. The oil cauldron has a short range: put it where enemies stand, at the gate flanks (slots next to the gate) or by a wall where a siege tower docks.

## Upgrades
Buildings and towers have 9 levels (the gold badge shows the level). An upgrade from level n costs this share of the base price (rounded to 5):

| From level | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 |
|---|---|---|---|---|---|---|---|---|
| Price | 60% | 90% | 130% | 180% | 240% | 310% | 400% | 500% |

An archer tower (60) therefore costs 35, 55, 80, 110, 145, 185, 240 and 300. Selling returns half of everything you put in. Level 9: 13 footmen, 12 archers, towers at 2.6x damage and HP.

## Enemies
| Enemy | HP | Damage | Speed | Range | Bounty | Appears |
|---|---|---|---|---|---|---|
| Grunt | 40 | 6 / 1.0 s | 1.25 | melee | 3 | from the start |
| Runner | 22 | 4 / 0.7 s | 2.3 | melee | 3 | after 0:45 |
| Archer | 28 | 5 / 1.3 s | 1.0 | 4 | 5 | after 1:20 |
| Brute | 260 | 22 / 1.5 s (x2 vs the gate) | 0.75 | melee | 14 | after 1:50 |
| Raider | 70 | 10 / 1.0 s | 1.5 | melee | 6 | only from a siege tower |
| Siege tower | 800 (+30% per boss) | none | 0.5 | docks at a wall | 80 | boss, from 2:00, then every 2:30 |
| Battering ram | 700 (+30% per boss) | 60 to the gate / 2.4 s | 0.6 | docks at the gate | 90 | boss, random like the siege tower |

Enemy HP grows by 1/400 per second survived. The swarm budget is (0.4 + 0.009 per second survived) per second, times the difficulty. Gate 1000 HP (repair +300 for 40 gold, rebuild 150 gold), king 400 HP (he fights back: 10 damage, range 1.3).

## Settings (gear button)
- **Theme**: Medieval (stone walls, English castle) or Samurai (wooden walls, Japanese castle). Remembered on the device.
- **Difficulty**: Easy / Normal / Hard = swarm budget x0.75 / x1 / x1.3. Applies to the next game.
- **Name** for the leaderboard and replay codes (letters and digits).
- **Replay**: paste a replay code to watch a game. **Restart now** starts a fresh game. **Device info** helps with bug reports.
The settings, the leaderboard and the trophy button pause the game, and so does a hidden tab.

## Score and leaderboard
Score = 10 per second survived + 5 per kill + 100 per boss destroyed. Every finished game goes on the leaderboard (trophy button, best 20, kept in `localStorage` on the device; Safari and the home-screen app each have their own board). Ranks: 1st Emperor, 2nd and 3rd Duke, the rest Knight.

## Replays
Every game is reproducible from its **replay code** (`SC4.<seed>.<name>.<end tick>.<difficulty>.<moves>`) shown on the end screen and in the leaderboard (copy button, play button). The replay player has 1x / 2x / 4x and pause. Codes only work with the same rules version: a balance change makes old codes invalid. The theme is not part of the code (replays show in your current theme).

## Run and test locally
Plain files, no build step: serve the folder (`python3 -m http.server`) and open `index.html`.
- `node test/rules.js`: rule checks (gate, walls, towers, oil, buildings, upgrades, bosses, crowds, replay determinism, score).
- `node test/balance.js`: bot games per strategy and difficulty (`SEEDS=6 DIFF=normal node test/balance.js`).
