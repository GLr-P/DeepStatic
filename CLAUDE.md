# Deep Static: code notes

Web game (TypeScript + Vite + Three.js), installable to the iPhone home screen, deployed to GitHub Pages on every push
to main (`.github/workflows/pages.yml`). Design and phases: `../Information/PLAN.md`.

## Commands

- `npm run dev`: dev server (from the hub, the preview config is named `deep-static`, port 5191)
- `npm test`: unit tests (vitest, `src/*.test.ts`)
- `npm run typecheck`, `npm run build`
- `npm run icons`: regenerate `public/icon-*.png` from the pixel art in `scripts/make-icons.mjs`

## Architecture

- `src/game.ts`: all rules and numbers, pure (no DOM, no Three.js) so tests and the future balance simulator can run it.
  `State` is the save; `serialize`/`deserialize` validate it. Times are `Date.now()` ms so cooldowns survive reloads.
- `src/scene.ts`: the 3D world. Renders at low resolution (`pixelScale`) and upscales with `image-rendering: pixelated`;
  UnrealBloom only catches colours brighter than 1 (the `NEON` palette), so the gray world never glows.
  World y is metres (surface 0, drill tip `-depth`); everything is positioned camera-relative in JS so huge depths don't jitter.
- `src/particles.ts`: pooled additive square particles, optional trails.
- `src/ui.ts`: HTML overlay (crisp text). Portrait: panel at the bottom; wide screens: right column. The scene centres
  the drill in the space the panel leaves (`panelInsets`).
- `window.deepStatic` exposes `{ state, world }` for automated checks.

## Rules

- Keep game numbers in `game.ts` (data tables), never in scene/UI code.
- Neon colours only for things that matter (abilities, ore, enemies, picks); everything else stays gray.
- Test on phone size (375x812) and desktop before pushing anything visual.
