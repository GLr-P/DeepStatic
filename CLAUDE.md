# Deep Static: code notes

Idle base-building game with roguelite Core picks and an optional Raids mode (TypeScript + Vite + Three.js), installable
to the iPhone home screen, deployed to GitHub Pages on every push to main (`.github/workflows/pages.yml`).
Design and phases: `../Information/PLAN.md`.

## Commands

- `npm run dev`: dev server (from the hub, the preview config is named `deep-static`, port 5191)
- `npm test`: unit tests (vitest)
- `npm run typecheck`, `npm run build`
- `npm run icons`: regenerate `public/icon-*.png` from the pixel art in `scripts/make-icons.mjs`

## Architecture

- `src/core/` is the pure simulation (no DOM, no Three.js):
  - `content.ts`: every number and data table (stations, Cores, synergies, relics, operators, blueprint nodes, enemies, armory).
  - `game.ts`: one cycle of the base: production chain (mine → smelter → workshop, forestry; sell toggles), depth and
    strata, Core picks, bulk buying, raid rewards, operators. Endless: no prestige (owner removed Collapse 2026-12-21). `computeStats` folds everything into one `Stats`.
  - `raid.ts`: the auto-battle (`newRaid`, `step`, `resolve`), events in `raid.ev` for effects.
- `src/core/balance.test.ts`: a bot plays whole cycles; it guards pacing (first stratum < 5 min, 500 m in 15–75 min,
  later cycles faster) and raid difficulty. **Keep the sum of income growth exponents well below 1** (effect per level vs
  cost growth): at ~0.85 the economy ran away to stratum 600.
- Save: localStorage `deepstatic.save.v5` = `{ v: 5, game, savedAt }`. Two open tabs overwrite each other's save.
- `src/scene.ts`: the base (stations on a plain, conveyors with glowing cargo, trees, drones) and the raid arena at
  x=600. Orthographic isometric camera: drag to pan, pinch/wheel zoom, tap a building (hit boxes) to open its sheet. 2D pixel sprites (trees, workers, enemies) come from `src/pixel.ts`. Low-res render + pixelated upscale; bloom only on `NEON` colours (> 1).
  `setViewOffset` centres the view in the space the panel leaves.
- `src/ui.ts`: HTML overlay built once and updated in place (never replace a button's children on update: taps get lost).
- `src/main.ts`: loop, save, offline catch-up, raid flow.
- `window.deepStatic` exposes `{ g, s, raid, world, hud, G, R, refresh }` for automated checks (tick `G.tick` fast from JS).
- The in-app browser pane can throttle requestAnimationFrame to ~2 fps; step raids from JS when checking visuals.

## Rules

- Keep game numbers in `core/content.ts`, never in scene/UI code.
- Neon colours only for things that matter (activity, cargo, enemies, picks); everything else stays gray.
- Test on phone size (390x844) and desktop before pushing anything visual.
