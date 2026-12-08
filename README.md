# soccer-game

[![best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/a5044673838-gif/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/a5044673838-gif/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

**Harbor Cup Soccer** — an original 5-a-side football game, built for the [make.fun best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

A small harbor town hosts its cup final under the lights. The Ember Foxes (red) meet the Harbor Gulls (blue) for 90 seconds of end-to-end football: first to 3 goals takes the cup, or the best score at the final whistle does. Build the move — pass, press, sprint, shoot — and listen to the crowd: when the ball crosses the line, the whole stand jumps and the confetti falls.

## How to play

- **Move:** WASD or arrow keys. Hold **Shift** to sprint — sprinting drains stamina, and a tired player runs slower (watch the ring under your player).
- **Pass:** **X** or **J**. The pass flies with a little lift and lands at your teammate's feet. Click a teammate first to pick exactly who receives it.
- **Shoot:** hold **C** or **K** to charge the shot, release to fire. A fuller charge means a faster, higher ball. Click near the goal to aim high or low.
- **Rest of it:** **R** restarts the match, **P** pauses, **M** mutes the sound, **Space** or click kicks off. The goalkeeper parries hard shots; win the ball back with a press — stand close to the carrier and the tackle comes.
- **The match:** 90 seconds on the clock, first to 3 goals ends it early. After a goal the other team kicks off. Full time shows the score, shots, passes and saves, then **R** plays again.

## Run it

Play it locally, no build step and no network:

```sh
node serve.ts
# open http://localhost:8080
```

Build the hand-in the same way the grader does (writes `game/`, `screenshots/` and `dossier.json` into `out/`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page: one canvas, one module script, no external references.
- `game/src/config.js` — every tuning number, colour, team name and formation spot.
- `game/src/input.js` — keyboard and mouse: steering, one-shot presses, click-to-pick-a-pass.
- `game/src/world.js` — the rules: 5-a-side AI, ball physics, passing arcs, charged shots, stamina, pressing and tackles, goals and the match clock.
- `game/src/render.js` — drawing only: the marked pitch, goals with nets, kits, the ball at speed, the scoreboard and clock, the crowd, confetti and the title/pause/full-time panels.
- `game/src/audio.js` — WebAudio synthesis: boot, pass, whistle, crowd roar and save — no audio files.
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=start|play|goal|end&seed=N`) played forward by the world's own autopilot.
- `game/src/random.js` — the seeded RNG behind repeatable matches.
- `game/src/main.js` — boot and the one loop: fixed-step simulation, screens (title, kick-off, play, goal, paused, full time).
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with the vendored make.fun library.
- `serve.ts` — a tiny static server for local play on port 8080.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
- `shots.json` — the four screenshot scenes and their URLs.
- `screenshots/` — four real renders of the game (cover first).
