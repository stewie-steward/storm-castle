# Storm Castle

A real-time castle defence game for the browser, built for phones (iPhone home-screen web app too).

**Play:** https://stewie-steward.github.io/storm-castle/

## How to play
- Your castle stands in the middle of the map: a courtyard with the king in the centre, **6 building slots** inside and **8 tower slots** on the walls. Outside lie a wood (north-west, enemies move 35% slower in it) and grassland.
- Red enemy swarms come from all sides, **without a break**: a budget grows every second and is spent on swarms of one enemy type from a random edge. There is no win; you last as long as you can. If the enemies break the gate and kill the king, the game is over.
- Tap an empty slot to build, tap a building or tower to sell it (50% refund), tap the gate to repair or rebuild it. The game keeps running while you choose.
- The gate blocks enemies until its HP is gone. Your own soldiers pass through it freely. Enemy melee units attack the nearest soldier in reach, otherwise the gate (or the king once the gate is down); enemy archers also shoot at towers.
- Income: 3 gold per second, +0.8 per farm, plus a bounty for every kill. Start gold 160.

## Buildings (inside the castle)
| Building | Cost | Effect |
|---|---|---|
| Barracks | 90 | Trains footmen (22 gold each, 6 s, up to 5 per barracks). They hold the ground outside the gate and fight. |
| Archery | 110 | Trains archers (28 gold each, 7 s, up to 4 per archery). They stand behind the gate and shoot over the wall (range 4.4). |
| Farm | 80 | +30% training speed (per farm) and +0.8 gold/s. |
| Bowyer | 130 | Better bows: towers and archers shoot 20% faster (per bowyer, they stack). |
| Healing hut | 100 | Heals soldiers (5 HP/s), towers (4), the gate (10) and the king (5) within 4.5 tiles. They stack. |

Units are trained automatically for gold as long as the building is below its cap, so fallen soldiers are replaced.

## Towers (on the walls)
| Tower | Cost | HP | Damage | Rate | Range |
|---|---|---|---|---|---|
| Archer tower | 60 | 160 | 8 | 0.8 s | 4.6 |
| Crossbow tower | 140 | 200 | 36 | 2.2 s | 6.5 |

A destroyed tower leaves an empty slot. Selling refunds half the price.

## Enemies
| Enemy | HP | Damage | Speed | Range | Bounty | Appears |
|---|---|---|---|---|---|---|
| Grunt | 40 | 6 / 1.0 s | 1.25 | melee | 3 | from the start |
| Runner | 22 | 4 / 0.7 s | 2.3 | melee | 3 | after 0:45 |
| Archer | 28 | 5 / 1.3 s | 1.0 | 4 | 5 | after 1:20 |
| Brute | 260 | 22 / 1.5 s (x2 vs the gate) | 0.75 | melee | 14 | after 1:50 |

Enemy HP grows by 1/400 per second survived. The swarm budget is (0.4 + 0.009 per second survived) per second, times the difficulty. Gate 1000 HP (repair +300 for 40 gold, rebuild 150 gold), king 400 HP (he fights back: 10 damage, range 1.3).

## Settings (gear button)
- **Theme**: Medieval (stone walls, English castle) or Samurai (wooden walls, Japanese castle). Remembered on the device.
- **Difficulty**: Easy / Normal / Hard = swarm budget x0.75 / x1 / x1.3. Applies to the next game.
- **Name** for the leaderboard and replay codes (letters and digits).
- **Replay**: paste a replay code to watch a game. **Restart now** starts a fresh game. **Device info** helps with bug reports.
The settings, the leaderboard and the trophy button pause the game, and so does a hidden tab.

## Score and leaderboard
Score = 10 per second survived + 5 per kill. Every finished game goes on the leaderboard (trophy button, best 20, kept in `localStorage` on the device; Safari and the home-screen app each have their own board). Ranks: 1st Emperor, 2nd and 3rd Duke, the rest Knight.

## Replays
Every game is reproducible from its **replay code** (`SC1.<seed>.<name>.<end tick>.<difficulty>.<moves>`) shown on the end screen and in the leaderboard (copy button, play button). The replay player has 1x / 2x / 4x and pause. Codes only work with the same rules version: a balance change makes old codes invalid. The theme is not part of the code (replays show in your current theme).

## Run and test locally
Plain files, no build step: serve the folder (`python3 -m http.server`) and open `index.html`.
- `node test/rules.js`: rule checks (gate, walls, towers, buildings, replay determinism, score).
- `node test/balance.js`: bot games per strategy and difficulty (`SEEDS=6 DIFF=normal node test/balance.js`).
