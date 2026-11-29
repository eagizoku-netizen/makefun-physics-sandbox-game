[![Bounty](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/eagizoku-netizen/makefun-physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![Reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/eagizoku-netizen/makefun-physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Spanwright — a physics sandbox

Build bridges, towers and vehicles from wooden beams, steel blocks, motorised wheels,
ropes and heavy balls, then run the simulation and watch them hold — or snap, sag and
collapse. A verlet physics engine (points, distance constraints with break strain, and
collisions against the ground, cliffs and the beams themselves) makes every structure
behave like the thing it looks like: a truss bridge carries the cart, a single chord
does not.

## The three yards

1. **First Span** — bridge the gap and drive the motorised cart to the flag. 26 parts.
2. **Sky Tower** — build a tower that reaches the red height line. 30 parts.
3. **Free Yard** — no budget, no goal. A ramp to launch vehicles off, a wrecking ball
   hanging from the crane, and as many balls as you want to drop.

## How to play

- **Drag** to draw beams and ropes (endpoints snap to joints and gold anchors).
- **Click** to place blocks, wheels and balls; the eraser removes the part under the cursor.
- **Space** runs or pauses the physics. Build while paused, then run it and watch.
- **1–6** pick a tool, **C** clears your build, **R** restarts the level, **P** pauses.
- Beams warm toward red as their strain nears the snap point — a red beam is about to go.

Sounds are made with WebAudio only; nothing is loaded from a file. The game runs
offline from static files: open `game/index.html` in a desktop browser, or run
`node serve.ts` and open http://localhost:8080.

## Layout

- `game/src/physics.js` — the verlet engine: points, constraints, collisions.
- `game/src/parts.js` — placing and removing beams, blocks, wheels, ropes, balls, carts.
- `game/src/world.js` — the levels, budget, goals, score and debris.
- `game/src/input.js` — mouse building, toolbar hits and keyboard.
- `game/src/render.js` — all drawing: materials, strain, HUD, toolbar and screens.
- `game/src/audio.js` — self-made WebAudio sounds.
- `game/src/shots.js` — the staged screenshot scenes (same rules, fixed steps).
- `game/src/main.js` — boot and the fixed-step loop.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and
  writes `/output/dossier.json` with the vendored make.fun library.

## License

MIT — see `LICENSE`.
