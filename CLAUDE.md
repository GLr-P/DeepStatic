# Deep Static: code notes

Incremental game, restarted 2026-12-21 as a 2D side view: a landscape with a drill in the centre that makes ore, and gems
to click. TypeScript + Vite + raw WebGL2, no runtime dependencies. Deployed to GitHub Pages on every push to main.
The old 3D base/raids game is at git tag `old-3d-base`.

## Commands

- `npm run dev` (from the hub, preview config `deep-static`, port 5191), `npm test`, `npm run typecheck`, `npm run build`
- `npm run icons`: regenerate `public/icon-*.png`

## Architecture

- `src/core/mine.ts`: pure game state and every number (ore rate, gem timing and area, offline cap). Tested.
  Chain: ore → forge (10 ore = 1 bar) → runner → jeweler (click: 1 gold bar + 1 gem = 1 ring) → customers buy by themselves, $25.
  Four metals (`METALS`; `ore`, `bars`, `stock` are arrays in that order): the drill digs a mix (`chances(m)`, by `weight`; `openVeins` adds each metal at its Mining level, nothing to pick or buy; `m.vein` is only the metal of the last piece), the forge smelts every metal by itself (`smeltAutoOn`, off once one is picked with `smeltNext`). The jeweler makes rings by itself. `RINGS` (chosen: `m.ring`), `WARES` (made to sell nonstop while `wareOn`) and `GEAR` (your own, one of each, `makeGear`, goes ahead of wares, `m.wait`) are separate lists; sprites `bigring`/`ring`, `ware`, `gear` + index. `serve()` runs either shop's queue. The hired worm is `m.worm` (`crawl()`), its body is drawn along the head's path (`crawler()`).
  street positions; building art is placed by `PLACE` in render.ts (keep the two in line). `tick` returns events for effects.
- `src/core/skills.ts`: one skill per building (`SKILL`, `PLACES`), XP curve `XP_AT` (1-99), `m.focus`. Every building runs by itself; `pace(m, at)` = 1 in focus, `SPEED.slow` (0.1) otherwise, +1% per level. Speed helpers (`perSec`, `smeltSec`, `craftSec`, `growSec`...) already include pace; `gain()` gives XP only to the focused building, emitting a `level` event. Offline runs everything at `OFFLINE_SPEED` (half) through `run()`. Tests of single buildings set `SPEED.slow = 1, level = 0`. Level gates: `lv` on METALS (Mining to open, Smithing to smelt), RINGS, WARES, GEAR, CROPS (helpers `veinOpen`, `metalOpen`, `ringOpen`...); saves from before perks get skills raised to cover what they used. `PERKS` (tiers every 10 levels to 90; from 40 on in `HIGH`, many with `mods` that reach the hero, a neighbour or the town, summed by `mods(m)`, pick 0 or 1 in `m.perks`, effects summed by `fx(m, at, effect)`, change of mind costs `repickCost`). `FINDS` (rare drops from the 4 gathering buildings in focus, `seek()`, `m.finds`). Masts on the roofs grow every 10 levels (`MAST`, `masts()` in render.ts). Old tests use `skilled()` (every skill 50).
- `src/core/hero.ts`: the hero (phase 3). `SLOTS` (10), `m.worn` (item id per slot, see loot.ts), combat stats `STATS` with XP in `m.cxp`, `m.train` picks what the training yard (`yard`, skill Training) trains in focus (`workYard`, bouts of `BOUT_SEC`; health gets `HEALTH_SHARE`). `hero(m)` works out attack/defence/health/power; paths `ATTR` come from building skill levels (one point per 5) plus gear; `title()` reads the class, two close paths make a hybrid. Every GEAR piece has `stat` (slot, atk/def/hp, style, attr). Drawn by `yard()` in render.ts (hero layers `hero0-2`, `hw<style><frame>`, `h<slot>`); Hero page in `src/hero-ui.ts` (Gear, Legendaries, Stats).
- `src/core/loot.ts`: every piece of gear is an `Item` (base, tier, level, rolls, quirk, plus) in `m.bag`. Bases: `GEAR` 0+, `DROPS` 100+, `LEGENDS` 200+; never renumber them, saves hold the numbers. `mods(m)` / `mod(m, fx)` sums every effect (worn quirks, sets, legendaries, skill tree, research, cave houses); call `refit(m)` after changing any of them.
- `src/core/legends.ts`: six legendaries (boss trophy + skilled building + materials), `SETS`, `CLASS_FX` (what each class adds in raids). `src/core/tree.ts`: 154 skill tree nodes (inner web in `PATHS` rows 0-11 and `BETWEEN`, outer ring in the later rows and `BEYOND`; saves hold `path.row`, so only ever add rows at the end), one point per 4 levels plus `raidPoints`, page in `src/tree-ui.ts`.
- `src/core/rooms.ts`: crew quarters, lab, traders, beacon and cave town (`m.dug`, `DUE`), `PROJECTS` in real time, trader `offers`, `HOUSES`; pages in `src/rooms-ui.ts`. Crew give extra focus slots: always ask `focused(m, at)`, never compare `m.focus`.
- `src/core/raid.ts`: a run is `Run`, stepped by `stepRaid`; the zone being fought is `r.area` (the descent swaps it per floor, `floorArea`). `ZONES` have a `look` = part of the cave (`ZONE_LOOK`, `scenery()` in render.ts). Boss mechanics: `SONG`, `SHELL`, `RISE`. Balance was set by simulating builds: foe strength (`scale`) grows roughly as power to the 2.2. When simulating, reset `m.cxp` before every run (kills give XP).
- Anything standing in the great cave uses `ground()` / `footed()` (stone footings fill the dips), so nothing floats.
- `src/core/raid.ts`: raids (phase 4). A `Run` lives only in main.ts while playing (never saved); `m.raid` keeps cores, `broken`, records. `startRaid` → `stepRaid` (events) → `finish`. Positions are arena spots (`ARENA`), 1-D; `FOE`, `ZONES`, `BIG` (boss wind-up/parry window), `STYLE` (melee takes less damage), `ABILITY` (weapon + strongest path), `BOON`. Balance is checked by the sim in raid.test.ts (a power-35 hero who plays well wins, on auto mostly not). Drawn by `fight()` in render.ts in the big cave (`RX` = world x of spot 0, `floorAt` scans the open-air mask); effects via `raidFx(event)`; main steps it on real time in 0.05 s steps.
- `src/core/land.ts`: forester (trees → wood), farm (plots → crops), slaughterer (crops feed beasts → meat, hide, bone), left of the drill. `Mine extends Land`; `workLand()` runs inside `work()`. Clicks: `tapTree`, `reap`, `feed`. Their customers come from the left (`edge()`). `WARES` from `WOOD_WARES` on need wood, `GEAR` from `ARMOUR` on is armour. Drawn by `land()` in render.ts; props with `until` vanish when that building shows up.
- `src/art.ts`: pixel art drawn in code: sprite sheet (`add(name, w, h, draw)`) and three skyline layers. `Pen.glow` pixels
  are stored with alpha 0.8, which the sprite shader treats as light-emitting.
- `src/shaders.ts`: `GROUND_STEPS` draw the ground (strata, dirt, slabs, ore, boulders, caves, shaft) once into a 2048x1024 texture;
  `SCENE_FS` sky + skyline + lit ground; sprites; blur; `FINAL_FS` upscales. Alpha in the scene target = glow.
- `src/render.ts`: camera (pan, zoom, home), lights (`MAX_LIGHTS`, nearest win), `tube()` neon, `street()` draws the shops and creatures (`creature()` in art.ts; abstract shapes, no people), particles, sprite placement (`build`).
- `src/main.ts`: input, HUD, save (`deepstatic.land.v1`), time away.
- World units are art pixels, y down, surface at y = 0; world is x ±1000, y -420..880. `groundY` in render.ts and `ground`
  in the bake shader must stay the same formula.
- The top `DIRT` (120) pixels are soil with roots; no ore there.
- `CAVE` / `cave()` in shaders.ts is the one big mycelium cave, spanning the whole world; `caveAt` is the same shape for render.ts.
- Static ore is the rare ore (`rare` in the state, `STATIC_CHANCE`); it and extra ore are sold from the drill panel (`sellOre` leaves `KEEP_BARS` ingots' worth for the forge). The hauler creature is only for show.
- The ground is baked in small steps (`GROUND_STEPS`, then `SLOPE_FS`), each its own shader, all compiled side by side. Loading time is mostly shader compiling: keep steps small, and after changing them time a cold load in real Chrome (new `--user-data-dir`), not the built-in browser, which caches.
- Buried things in the bake (boulders, slabs, fossils) are drawn only if `whole()` says no cave, shaft or surface cuts them.
- Gem spots: `tick` takes a `solid(x, y)` test; `Renderer.solid` answers from the open-air mask (`gHollow`) saved by the bake.
- UI art: `src/ui.ts` draws the plates, slabs and hazard stripes with the palette from art.ts and sets them as CSS variables (used as `border-image` in style.css). `src/font.ts` is the pixel font: glyphs as text, built into a TrueType font in memory. New characters in the HUD need a glyph there. Text is 16px (2px pixels) or 24px (3px).
- Upgrades: `UPGRADES` in core/mine.ts, all capped at 5 or less (grow the game with new things to do, not levels; `loadMine` pays back levels above a cap); read values through the helpers (`perSec(m)`, `barOre(m)`, `ringPrice(m)`...), never the base constants. Panel text is `STATS` / `VALUE` in main.ts.
- Counts are scraped into the walls: `MARK` + `marks()` (render.ts), glyphs `CUTS` (art.ts; a new character needs one). The menu button is a plate with three dots drawn there too, with an invisible HTML button on top (`placeSpots()` in main.ts).
- Buildings show up at milestones (`SHOWS_AT`, `reveal()`, kept in `m.seen`), then cost `BUILD_COST` (gems + ingots of any metal; the forge has no ingot price because nothing else makes ingots).
- Bottom bar (`#nav`): `PAGES` in main.ts (label, neon colour), icons `NAV` in ui.ts (13x13, used as CSS masks), `PARTS` says which sections a page shows, `SOON` has the text for pages not open yet. Lifetime counts for Stats are `m.st` (`COUNTS`).
- No speech bubbles, floating bars or signs: state is shown in the buildings. `lamp()` red = ran out, amber = full; `gauge()` = progress slots in the roofs. The cash button (`#menu`) opens the overview (`openPanel('all')`): every resource, sale and upgrade.
- Dev tools: open the site with `?dev` once (remembered, `?dev=off` forgets): a Dev page in the bottom bar with resources, unlocks, skill levels, time skips, start over.
- `window.deepStatic` = `{ m, M, view, collect, build, openPanel, update }` for checks.

- `src/core/quests.ts`: the goals (tutorial, then the whole game), one at a time in `m.quest`; `count(m)` says how far, `at` what the arrow points to. Card, arrow and `goThere()` in main.ts. `quests.test.ts` plays from a new game to the last boss by following them (`PACE` prints the times): run it after any change to costs or unlocks, it finds dead ends.
- Stores grow with their skill (`maxBars`, `maxWood`); a test checks every price fits in them. `saving(m)` / `holds(m)`: once a build only lacks ingots or wood, the shops leave those alone until there is enough. Prices show as icon chips (`priceText`).
- Building pages: icon and name, `ABOUT` line, live strip (`flow()`), what it is doing or waiting for (`doing()`), focus row, then tabs (`TABS`, `ON_TAB` says which part is on which tab). Upgrade cards `.upg`. Icons for buildings and upgrades are 11x11 text art in `src/icons.ts` (`--ic-<name>` masks). Bottom bar buttons appear once useful (`NAV_OPEN`).

- Heat (`stoke(m, at)`, `HEAT`): tapping the forge's fire, the jeweler's crucible or the weaponsmith's beam (`WORK_AT`, or the button on its page) makes it work up to 3x faster, cooling over 5 minutes (`coolSec`). It multiplies the work done per second, never the length of the work. A goal put in the middle of the list needs saves moved along (`STOKE_GOAL` in `loadMine`).

- Accounts (`src/account.ts`): a name and a password. The password is stretched on the device (PBKDF2), the server keeps a salted hash of that. The game always plays from localStorage; `pull()` runs before the save is loaded (top-level await in main.ts), `push()` every 30 s, on hide and after raids. One device plays at a time: a 409 from the server goes to `behind()`. `sync.unsynced` (seconds played since the last push) decides whether to ask which save to keep. While `saving` is false or the sign-up window is up, `frame()` only draws. The save's `savedAt` is `clock`, never the time of writing. Windows: `sheet()`, `ask()`. Friends and Settings pages: `src/social-ui.ts`; settings: `src/prefs.ts` (per device).
- Server: `server/` (Cloudflare Worker + D1, own database `deepstatic`; logic and tests in `api.ts`, `worker.ts` may only export the handler). First time: `npx wrangler d1 create deepstatic`, put the id in `wrangler.toml`, `npx wrangler d1 execute deepstatic --remote --file schema.sql`, `npx wrangler deploy`. Deploy the server BEFORE pushing a game that needs it. On localhost the game talks to `npx wrangler dev --local` on port 8787. No password reset: the owner can only delete a row.

## Rules

- Neon colours are per building (`NEON`): strong on the ground, soft on the pale walls.
- Keep light low: owner found bright lamps and forge flashes "way too bright, ruins the vibe". Indicators glow, they never light up a wall.
- Neon only for things that matter (gems, lamps, drill, seams); everything else stays gray.
- Check phone (375x812) and desktop before pushing anything visual.
- After drawing anything, look at a screenshot of it zoomed in, on desktop and phone, before pushing.
