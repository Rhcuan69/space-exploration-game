# Astral Drift — The Kestrel Expedition

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Rhcuan69/space-exploration-game/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Rhcuan69/space-exploration-game/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Five minutes on the clock. Nine worlds. One small survey ship.

**Astral Drift** is a complete space exploration game that runs offline in a
desktop browser from its own files. Pilot the survey ship *Kestrel* across a
procedurally generated sector — three star systems, nine surveyable worlds, two
stations, two asteroid belts — and bring her home before the expedition window
closes.

## How to play

- **WASD / arrow keys** — thrust (the ship drifts: plan your burns)
- **Space** — brake
- **E (hold)** — scan a nearby world (3.5 s, costs fuel)
- **Dock** at a gold-ringed station to sell survey data, refuel, repair, and buy
  upgrades: a bigger tank, a faster scanner, a stronger engine
- **M** — sound on/off · **P** — pause · **Enter** — launch / fly again

The mission: **survey 8 of the 9 worlds before the 5-minute window closes**.
Every world hides a discovery — a living ocean, a singing crystal plain, a
silent derelict station — and every survey pays data credits you sell at a
station. Fuel is the real enemy: thrusting burns it, scanning costs it, and
running dry far from a station ends the run adrift. Asteroids hurt. The route
is the decision.

## What is in this repo

- `main.ts` — the hand-in (Node 22, standard library only): copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json` with the vendored
  make.fun library
- `game/` — the playable game, plain static files, no network, no libraries:
  - `index.html` — the page
  - `src/config.js` — every tuning number in one place
  - `src/random.js` — seeded randomness (same seed, same galaxy)
  - `src/galaxy.js` — the sector: systems, worlds, stations, asteroid belts
  - `src/simulation.js` — the rules: thrust, fuel, hull, scanning, docking, win/lose
  - `src/economy.js` — credits, fuel, repairs, upgrades
  - `src/render.js` — canvas drawing: nebula, planets, HUD, log, minimap, screens
  - `src/input.js` — keyboard and mouse
  - `src/shots.js` — the deterministic screenshot scenes (`?shot=start|play|scan|end`)
  - `src/main.js` — the loop, screens, and synthesized sound
- `screenshots/` — 4 real renders of the game's own code
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Play it locally

```sh
node --run serve  # or: node serve.ts, then open http://localhost:8080
```

No build step, no install, no network request. The game is deterministic: the
same seed always builds the same galaxy, and the screenshot scenes always show
the same frame.

## License

MIT — see [LICENSE](LICENSE).
