# Deep Static: code notes

Web game (TypeScript + Vite + Three.js), installable to the iPhone home screen, deployed to GitHub Pages on every push
to main (`.github/workflows/pages.yml`). Design and phases: `../Information/PLAN.md`.

## Commands

- `npm run dev`: dev server (from the hub, the preview config is named `deep-static`, port 5191)
- `npm test`: unit tests (vitest, `src/*.test.ts`)
- `npm run typecheck`, `npm run build`
- `npm run icons`: regenerate `public/icon-*.png` from the pixel art in `scripts/make-icons.mjs`

## Architecture

- `src/core/`: the pure simulation (no DOM, no Three.js). `content.ts` = every number and data table (upgrades, Cores,
  synergies, relics, rigs, blueprint nodes, enemies); `run.ts` = one run (tick, taps, picks, events in `run.ev`);
  `meta.ts` = blueprints and unlocks between runs; `world.ts` = shaft geometry and veins; `rng.ts` = seeded RNG.
- `src/core/balance.test.ts`: a bot plays whole runs headless; it guards pacing (first runs must die, every rig must
  reach depth). Rerun it after any number change.
- Save: localStorage `deepstatic.save.v3` = `{ v: 3, meta, run, savedAt }`. Run time is sim seconds.
- `src/scene.ts`: the 3D world. Renders at low resolution (`pixelScale`) and upscales with `image-rendering: pixelated`;
  UnrealBloom only catches colours brighter than 1 (the `NEON` palette), so the gray world never glows.
  World y is metres (surface 0, drill tip `-depth`); everything is positioned camera-relative in JS so huge depths don't jitter.
- `src/particles.ts`: pooled additive square particles, optional trails.
- `src/ui.ts`: HTML overlay (crisp text). Portrait: panel at the bottom; wide screens: right column. The scene centres
  the drill in the space the panel leaves (`panelInsets`).
- `src/main.ts`: loop, taps (enemy, vein, else drill), turns `run.ev` into effects/floaters/toasts, save, offline.
- `window.deepStatic` exposes `{ run, stats, meta, world, R }` for automated checks (you can tick `R.tick` fast from JS).

## Rules

- Keep game numbers in `core/content.ts` (data tables), never in scene/UI code.
- Neon colours only for things that matter (abilities, ore, enemies, picks); everything else stays gray.
- Test on phone size (375x812) and desktop before pushing anything visual.
