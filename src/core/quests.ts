// The goals that lead a new player through the game: one at a time, each with a reward to collect. Part of core/mine.ts.
import { barOre, BUILD_COST, GEAR, holds, type Hot, jewelerState, maxBars, METALS, RINGS, type Building, type Mine, type Place, WARES, wareState } from './mine'
import { hero, statLevel, STATS } from './hero'
import { LEGEND_BASE } from './legends'
import { RANKS, ROUTE, ZONES } from './raid'
import { focused, level, PLACES } from './skills'
import type { Room } from './rooms'

export interface Reward { gems?: number; cash?: number; rare?: number }
/** What a goal points at: a gem in the rock, a building, a page of the bottom bar, or a room. panel: open the building's page too. */
export type Target = { gem: true } | { place: Place; panel?: boolean; gear?: boolean } | { build: Building } | { page: 'upgrades' | 'levels' | 'hero' | 'skills' | 'research' | 'raid' } | { room: Room } | { work: Hot }
export interface Quest { id: string; name: string; text: string; get: Reward; count: (m: Mine) => [number, number]; at: Target }

const yes = (v: boolean): [number, number] => [v ? 1 : 0, 1]
const make = (b: Building, name: string, text: string, get: Reward): Quest => {
  const c = BUILD_COST[b], cost = [`${c.gems} gems`, c.bars ? `${c.bars} ingots` : '', c.wood ? `${c.wood} wood` : ''].filter(Boolean).join(', ')
  return { id: b, name, text: `${text} Costs ${cost}.`, get, count: (m) => yes(m[b]), at: { build: b } }
}
const dig = (r: Room, name: string, text: string, get: Reward): Quest => ({ id: r, name, text, get, count: (m) => yes(m.dug[r]), at: { room: r } })
const beat = (z: number, name: string, text: string, get: Reward): Quest => ({ id: 'boss' + z, name, text, get, count: (m) => yes(ROUTE.slice(ROUTE.indexOf(z)).some((k) => m.raid.won[k] > 0)), at: { page: 'raid' } })

let list: Quest[] | null = null
/** Built on first use, because it reads numbers from the other parts of the core. */
export const quests = (): Quest[] => (list ??= [
  { id: 'dig', name: 'Dig for ore', text: 'Tap the drill. It also digs by itself, just slower.', get: { gems: 2 }, count: (m) => [m.st.taps, 10], at: { place: 'drill' } },
  { id: 'gem', name: 'Pick up a gem', text: 'The drill shakes gems loose in the rock. Tap one that glows.', get: { gems: 2 }, count: (m) => [m.gemsFound, 1], at: { gem: true } },
  make('forge', 'Build the forge', 'It melts ore into ingots.', { gems: 1 }),
  { id: 'focus', name: 'Focus the forge', text: 'Only the building in focus runs at full speed and learns. Tap the forge, then Focus here.', get: { gems: 1 }, count: (m) => yes(focused(m, 'forge') || m.st.smelted >= 5), at: { place: 'forge', panel: true } },
  { id: 'stoke', name: 'Stoke the fire', text: 'Tap the fire in the forge. A hot fire smelts up to 3x faster and stays hot for minutes.', get: { gems: 1 }, count: (m) => [m.st.smelted >= 5 ? 5 : m.st.stokes, 5], at: { work: 'forge' } },
  { id: 'smelt', name: 'Smelt 5 ingots', text: 'Each takes 25 ore. If the forge runs out, tap the drill. Keep the fire hot.', get: { gems: 2 }, count: (m) => [m.st.smelted, 5], at: { place: 'drill' } },
  { id: 'gems', name: 'Pick up 5 gems', text: 'Look around underground. Drag to move, and zoom out to see more.', get: { gems: 2 }, count: (m) => [m.gemsFound, 5], at: { gem: true } },
  make('jeweler', 'Build the jeweler', 'It turns ingots and gems into rings.', { gems: 3 }),
  { id: 'more', name: 'Smelt 3 more ingots', text: 'The jeweler needs them. Keep the forge in focus, and tap the drill if ore runs out.', get: { gems: 1 }, count: (m) => [m.st.smelted, 8], at: { place: 'drill' } },
  { id: 'ring', name: 'Sell a ring', text: 'Now focus the jeweler. Tap the crucible in its window to heat it, like the forge. Customers buy the rings.', get: { cash: 100 }, count: (m) => [m.sold, 1], at: { place: 'jeweler', panel: true } },
  { id: 'upgrade', name: 'Buy an upgrade', text: 'Upgrades cost cash and last for good.', get: { cash: 150 }, count: (m) => yes(Object.values(m.up).some((n) => n > 0)), at: { page: 'upgrades' } },
  { id: 'cash', name: 'Have $500 at once', text: 'Swap the focus: the forge when ingots run out, then the jeweler again. A new shop opens up at $500.', get: { gems: 3 }, count: (m) => [m.seen.armory ? 500 : Math.floor(m.money), 500], at: { place: 'jeweler', panel: true } },
  make('armory', 'Build the weaponsmith', 'It makes tools and weapons to sell, and gear for your hero later.', { gems: 3 }),
  { id: 'gear', name: 'Make a weapon for yourself', text: 'Something is scratching under the drill. At the weaponsmith, go to My gear and make the Scrap blade.', get: { gems: 6 }, count: (m) => yes(m.own.some((n) => n > 0)), at: { place: 'armory', gear: true } },
  make('yard', 'Build the training yard', 'Your hero lives here.', { cash: 200 }),
  { id: 'train', name: 'Get a combat stat to level 2', text: 'Focus the training yard. Your hero trains while you watch.', get: { rare: 3 }, count: (m) => [Math.max(...STATS.map((s) => statLevel(m, s))), 2], at: { place: 'yard', panel: true } },
  { id: 'raid', name: 'Go on a raid', text: 'Your hero fights by themselves. You tap abilities when they light up, and tap loot orbs before they fade.', get: { gems: 3 }, count: (m) => [m.raid.runs, 1], at: { page: 'raid' } },
  beat(4, 'Beat The Stray', `The boss of ${ZONES[4].name}. It drops a piece of gear. Lost? Make a vest, train a little and go again.`, { gems: 8, cash: 150 }),
  { id: 'tree', name: 'Learn something in the skill tree', text: 'You get points as your skills level up, and for beating bosses.', get: { gems: 5 }, count: (m) => [m.tree.length, 1], at: { page: 'skills' } },
  { id: 'iron', name: `Get Mining to level ${METALS[1].lv}`, text: 'The weaponsmith needs iron. Focus the drill: at this level iron starts turning up with the gold.', get: { cash: 50 }, count: (m) => [m.veins > 1 ? METALS[1].lv : level(m, 'drill'), METALS[1].lv], at: { place: 'drill', panel: true } },
  { id: 'ironbar', name: 'Smelt 4 iron ingots', text: `Focus the forge until Smithing is level ${METALS[1].lv}. It then melts iron too.`, get: { gems: 3 }, count: (m) => [m.st.gearSold > 0 ? 4 : m.bars[1], 4], at: { place: 'forge', panel: true } },
  { id: 'goods', name: 'Sell 5 tools or weapons', text: 'Focus the weaponsmith, and tap its workbench to speed it up. When it waits for ingots, focus the forge for a while.', get: { cash: 150 }, count: (m) => [m.st.gearSold, 5], at: { place: 'armory', panel: true } },
  make('forester', 'Build the forester', 'It cuts trees for wood. It goes up left of the drill.', { gems: 3 }),
  { id: 'wood', name: 'Cut 20 wood', text: 'Tap the full-grown trees, or focus the forester.', get: { gems: 3 }, count: (m) => [m.st.wood, 20], at: { place: 'forester' } },
  make('farm', 'Build the farm', 'It grows crops to sell, and to feed beasts. Short on wood? Focus the forester.', { gems: 3 }),
  { id: 'crops', name: 'Harvest 20 crops', text: 'Tap ripe plots, or focus the farm.', get: { gems: 3 }, count: (m) => [m.st.crops, 20], at: { place: 'farm' } },
  make('butcher', 'Build the slaughterer', 'It turns crops into meat, and hide and bone for armour. Short on wood? Focus the forester.', { gems: 3 }),
  { id: 'meat', name: 'Get 3 meat', text: 'Beasts eat crops by themselves. Tap a hungry one to feed it. Your hero eats the meat in raids.', get: { cash: 200 }, count: (m) => [m.st.meat, 3], at: { place: 'butcher' } },
  { id: 'perk', name: 'Pick a perk', text: 'Get any skill to level 10 by keeping its building in focus, then pick one of two perks on its page.', get: { gems: 5 }, count: (m) => yes(PLACES.some((p) => m.perks[p].some((v) => v >= 0))), at: { page: 'levels' } },
  { id: 'worn', name: 'Wear 6 pieces of gear', text: 'Make them at the weaponsmith or bring them back from raids. Better ones go on from the Hero page.', get: { gems: 5 }, count: (m) => [Object.values(m.worn).filter((i) => i >= 0).length, 6], at: { page: 'hero' } },
  beat(0, 'Beat The Murmur', `The boss of ${ZONES[0].name}. Too hard? Train, improve your gear and bring meat.`, { cash: 500, gems: 10 }),
  dig('crew', 'Dig the crew quarters', 'Opens at total level 50. Two buildings can then be in focus at once.', { gems: 10 }),
  dig('lab', 'Dig the research lab', 'Opens at total level 70.', { cash: 1000 }),
  { id: 'research', name: 'Finish a research project', text: 'Pick one on the Research page. It runs in real time, even while you are away.', get: { rare: 10 }, count: (m) => [m.done.length, 1], at: { page: 'research' } },
  dig('beacon', 'Build the Static beacon', 'It points to the deeper zones, and opens the endless descent.', { rare: 15 }),
  { id: 'ward', name: 'Get 20 rot ward', text: 'Deeper zones hurt just to stand in. Gear with the right ward keeps that out. The weaponsmith makes a Filter mask, and the Hollow drops masks and cloaks.', get: { gems: 15 }, count: (m) => [m.raid.won[5] ? 20 : hero(m).wards.rot, 20], at: { page: 'hero' } },
  beat(5, 'Beat The Bloom', `The boss of ${ZONES[5].name}. Its spores keep it safe: kill them first.`, { cash: 2500, gems: 20 }),
  dig('trade', 'Find the deep traders', 'Opens at total level 100. They sell gear and materials.', { gems: 20 }),
  beat(1, 'Beat The Choir', `The boss of ${ZONES[1].name}. It heals while it sings: hit it with an ability to stop it.`, { cash: 5000, gems: 30 }),
  dig('town', 'Reach the cave town', 'The lift goes on down to the glowing cave, where you can build houses.', { cash: 10000 }),
  { id: 'rank2', name: 'Beat a zone at rank 2', text: 'Every zone you beat can be fought again at a higher rank, for better gear and more boss cores.', get: { rare: 25 }, count: (m) => yes(m.raid.rank.some((n) => n > 1)), at: { page: 'raid' } },
  beat(2, 'Beat The Lattice', `The boss of ${ZONES[2].name}. Crack its shell with abilities and parries.`, { cash: 20000, gems: 50 }),
  beat(6, 'Beat The Conductor', `The boss of ${ZONES[6].name}. Its big hit comes three times in a row.`, { cash: 30000, gems: 60 }),
  beat(3, 'Beat The Signal', `It waits in ${ZONES[3].name} and gets stronger the longer the fight goes on.`, { cash: 50000, gems: 80 }),
  { id: 'legend', name: 'Make a legendary', text: 'Boss trophies and a skilled building make one. See the Hero page.', get: { rare: 50 }, count: (m) => yes(m.bag.some((i) => i.base >= LEGEND_BASE)), at: { page: 'hero' } },
  beat(7, 'Beat The Double', `The boss of ${ZONES[7].name}. Hold your abilities while its mirror is up.`, { cash: 80000, gems: 100 }),
  beat(8, 'Beat The Source', `The end of the way down, in ${ZONES[8].name}. You need every ward and the best gear you have.`, { cash: 150000, gems: 200 }),
  { id: 'depth', name: 'Reach floor 45 of the descent', text: 'It never ends. How far can you get?', get: { rare: 100, gems: 100 }, count: (m) => [m.raid.depth, 45], at: { page: 'raid' } },
  { id: 'rank5', name: 'Beat The Source at rank 5', text: 'Nothing is harder than this.', get: { cash: 1000000, gems: 500, rare: 200 }, count: (m) => [m.raid.rank[8], RANKS], at: { page: 'raid' } },
])
/** Where the goal about stoking was added: saves from before it move up by one. */
export const STOKE_GOAL = 4
/** The order before raids came first (2026-12-23). A save from then starts at the first goal not done, and isn't paid twice. */
const OLD_ORDER = 'dig gem forge focus stoke smelt gems jeweler more ring upgrade cash armory iron ironbar goods forester wood farm crops butcher meat perk gear yard train worn raid tree boss0 crew lab research trade beacon boss1 town boss2 boss3'.split(' ')
export function moveQuests(m: Mine, was: number) { m.paid = OLD_ORDER.slice(0, was); skipQuests(m) }
export const quest = (m: Mine): Quest | undefined => quests()[m.quest]
/** The first piece a new player makes. */
const FIRST_BLADE = 15
/** What keeps a building waiting: another building, or gems. */
export function blockedBy(m: Mine, at: Place | 'gear'): Place | 'gem' | null {
  if (at === 'forge') return m.smelt < 0 && !m.ore.some((n, k) => k < m.veins && m.bars[k] < maxBars(m) && n >= barOre(m)) && m.bars.some((n, k) => k < m.veins && n < maxBars(m)) ? 'drill' : null
  if (at === 'jeweler') {
    const s = jewelerState(m)
    return s === 'bar' && !holds(m, 'bars') && !stocked(m, at, 1) ? 'forge' : s === 'gem' ? 'gem' : s === 'static' ? 'drill' : null
  }
  if (at === 'armory') return wareState(m) !== 'need' ? null : !stocked(m, at, 1) ? 'forge' : m.wood < (WARES[m.ware].wood ?? 0) ? 'forester' : null
  if (at === 'butcher') return m.pen.some((q) => q.fed < 1) && !m.crops.some((n) => n > 0) ? 'farm' : null
  return null
}
/** Are there ingots for the next n pieces of this shop? */
const stocked = (m: Mine, at: 'jeweler' | 'armory', n: number) => (at === 'jeweler' ? RINGS[m.ring] : WARES[m.ware]).bars.every((b, k) => m.bars[k] + m.stock[k] >= Math.min(b * n, Math.max(b, maxBars(m))))
/** Where to go for the goal right now: its own place, or whatever holds that place up. */
export function aim(m: Mine): { at: Target; hint?: string } {
  const q = quest(m)!, at = q.at
  if ('build' in at) {
    const c = BUILD_COST[at.build], short = METALS.reduce((a, _, k) => a + Math.floor(m.bars[k]), 0) < c.bars
    if (m.seen[at.build] && short && m.forge) return blockedBy(m, 'forge') === 'drill' ? { at: { place: 'drill' }, hint: 'The forge is out of ore. Tap the drill a few times.' }
      : { at: focused(m, 'forge') ? { work: 'forge' } : { place: 'forge', panel: true }, hint: `It takes ${c.bars} ingots. Focus the forge and keep the fire hot.` }
    if (m.seen[at.build] && m.gems < c.gems) return { at: { gem: true }, hint: `It takes ${c.gems} gems. Pick up the ones that glow underground.` }
  }
  if (q.id === 'gear' && !questDone(m)) {
    if (m.wait !== null || m.job?.keep) return focused(m, 'armory') ? { at: { work: 'armory' }, hint: 'It is being made. Tap the workbench to speed it up.' } : { at: { place: 'armory', panel: true }, hint: 'It is being made. Focus the weaponsmith so it goes faster.' }
    const n = GEAR[FIRST_BLADE].bars[0]
    if (m.bars[0] < n) return blockedBy(m, 'forge') === 'drill' ? { at: { place: 'drill' }, hint: 'The forge is out of ore. Tap the drill a few times.' }
      : { at: focused(m, 'forge') ? { work: 'forge' } : { place: 'forge', panel: true }, hint: `The Scrap blade takes ${n} ingots. Focus the forge until you have them.` }
  }
  if (!('place' in at) || at.gear) return { at }
  const p = at.place, dry = { at: { place: 'drill' } as Target, hint: 'The forge is out of ore. Tap the drill a few times.' }
  if (p === 'forge') return blockedBy(m, p) === 'drill' ? dry : { at }
  if (p !== 'jeweler' && p !== 'armory') return { at }
  const shop = p === 'jeweler' ? 'jeweler' : 'weaponsmith', by = blockedBy(m, p)
  if (focused(m, p) ? by === 'forge' : focused(m, 'forge') && !stocked(m, p, 3)) {
    if (blockedBy(m, 'forge') === 'drill') return dry
    if (!focused(m, 'forge')) return { at: { place: 'forge', panel: true }, hint: `The ${shop} is out of ingots. Focus the forge for a while.` }
    return { at: m.smelt >= 0 && m.heat.forge < 0.5 ? { work: 'forge' } : { place: 'drill' }, hint: `Make a few ingots, then focus the ${shop} again. Keep the fire hot, and tap the drill for ore.` }
  }
  if (by === 'gem') return { at: { gem: true }, hint: `The ${shop} is out of gems. Pick one up underground.` }
  const busy = p === 'jeweler' ? m.craft >= 0 : !!m.job
  if (focused(m, p) && busy && m.heat[p] < 0.4) return { at: { work: p }, hint: p === 'jeweler' ? 'Tap the crucible in the jeweler\'s window. Hot, it makes rings up to 3x faster.' : 'Tap the workbench at the weaponsmith. Hot, it works up to 3x faster.' }
  return focused(m, p) ? { at } : { at, hint: focused(m, 'forge') ? `There are enough ingots now. Focus the ${shop}.` : undefined }
}
export const questDone = (m: Mine) => { const q = quest(m); if (!q) return false; const [n, of] = q.count(m); return n >= of }
/** Take the reward and move on. */
export function claimQuest(m: Mine): Reward | null {
  const q = quest(m)
  if (!q || !questDone(m)) return null
  m.gems += q.get.gems ?? 0; m.money += q.get.cash ?? 0; m.rare += q.get.rare ?? 0
  do m.quest++; while (m.paid.includes(quest(m)?.id ?? ''))
  return q.get
}
/** For saves from before there were goals: start at the first one not done yet. */
export function skipQuests(m: Mine) { m.quest = 0; while (quest(m) && questDone(m)) m.quest++ }
