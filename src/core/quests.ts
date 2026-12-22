// The goals that lead a new player through the game: one at a time, each with a reward to collect. Part of core/mine.ts.
import { BUILD_COST, type Hot, METALS, type Building, type Mine, type Place } from './mine'
import { statLevel, STATS } from './hero'
import { ZONES } from './raid'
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
const beat = (z: number, name: string, text: string, get: Reward): Quest => ({ id: 'boss' + z, name, text, get, count: (m) => yes(m.raid.won[z] > 0), at: { page: 'raid' } })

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
  { id: 'ring', name: 'Sell a ring', text: 'Now focus the jeweler. Tap the crucible in its window to heat it, like the forge. Customers buy the rings.', get: { cash: 25 }, count: (m) => [m.sold, 1], at: { place: 'jeweler', panel: true } },
  { id: 'upgrade', name: 'Buy an upgrade', text: 'Upgrades cost cash and last for good.', get: { cash: 50 }, count: (m) => yes(Object.values(m.up).some((n) => n > 0)), at: { page: 'upgrades' } },
  { id: 'cash', name: 'Have $500 at once', text: 'Swap the focus: the forge when ingots run out, then the jeweler again. A new shop opens up at $500.', get: { gems: 3 }, count: (m) => [m.seen.armory ? 500 : Math.floor(m.money), 500], at: { place: 'jeweler', panel: true } },
  make('armory', 'Build the weaponsmith', 'It makes tools and weapons to sell, and gear for your hero later.', { gems: 3 }),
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
  { id: 'gear', name: 'Make a weapon for yourself', text: 'Open the weaponsmith, go to My gear and pick a weapon.', get: { gems: 4 }, count: (m) => yes(m.own.some((n) => n > 0)), at: { place: 'armory', gear: true } },
  make('yard', 'Build the training yard', 'Your hero lives here.', { cash: 200 }),
  { id: 'train', name: 'Get a combat stat to level 5', text: 'Focus the training yard. Its page lets you pick what to train.', get: { rare: 3 }, count: (m) => [Math.max(...STATS.map((s) => statLevel(m, s))), 5], at: { place: 'yard', panel: true } },
  { id: 'worn', name: 'Wear 3 pieces of gear', text: 'Make them at the weaponsmith. Put them on from the Hero page.', get: { gems: 5 }, count: (m) => [Object.values(m.worn).filter((i) => i >= 0).length, 3], at: { page: 'hero' } },
  { id: 'raid', name: 'Go on a raid', text: 'Your hero fights by themselves. You tap abilities when they light up, and tap loot orbs before they fade.', get: { rare: 3 }, count: (m) => [m.raid.runs, 1], at: { page: 'raid' } },
  { id: 'tree', name: 'Learn something in the skill tree', text: 'You get points as your skills level up, and for beating bosses.', get: { gems: 5 }, count: (m) => [m.tree.length, 1], at: { page: 'skills' } },
  beat(0, 'Beat The Murmur', `The boss of ${ZONES[0].name}. Too hard? Train, make better gear and bring meat.`, { cash: 500, gems: 10 }),
  dig('crew', 'Dig the crew quarters', 'Opens at total level 50. Two buildings can then be in focus at once.', { gems: 10 }),
  dig('lab', 'Dig the research lab', 'Opens at total level 70.', { cash: 1000 }),
  { id: 'research', name: 'Finish a research project', text: 'Pick one on the Research page. It runs in real time, even while you are away.', get: { rare: 10 }, count: (m) => [m.done.length, 1], at: { page: 'research' } },
  dig('trade', 'Find the deep traders', 'Opens at total level 100. They sell gear and materials.', { gems: 20 }),
  dig('beacon', 'Build the Static beacon', 'It points to the deeper zones, and opens the endless descent.', { rare: 15 }),
  beat(1, 'Beat The Choir', `The boss of ${ZONES[1].name}. It heals while it sings: hit it with an ability to stop it.`, { cash: 5000, gems: 30 }),
  dig('town', 'Reach the cave town', 'The lift goes on down to the glowing cave, where you can build houses.', { cash: 10000 }),
  beat(2, 'Beat The Lattice', `The boss of ${ZONES[2].name}. Crack its shell with abilities and parries.`, { cash: 20000, gems: 50 }),
  beat(3, 'Beat the last boss', `It waits in ${ZONES[3].name} and gets stronger the longer the fight goes on.`, { cash: 50000, gems: 100 }),
])
/** Where the goal about stoking was added: saves from before it move up by one. */
export const STOKE_GOAL = 4
export const quest = (m: Mine): Quest | undefined => quests()[m.quest]
export const questDone = (m: Mine) => { const q = quest(m); if (!q) return false; const [n, of] = q.count(m); return n >= of }
/** Take the reward and move on. */
export function claimQuest(m: Mine): Reward | null {
  const q = quest(m)
  if (!q || !questDone(m)) return null
  m.gems += q.get.gems ?? 0; m.money += q.get.cash ?? 0; m.rare += q.get.rare ?? 0
  m.quest++
  return q.get
}
/** For saves from before there were goals: start at the first one not done yet. */
export function skipQuests(m: Mine) { m.quest = 0; while (quest(m) && questDone(m)) m.quest++ }
