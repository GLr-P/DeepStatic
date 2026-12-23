// The skill tree: a web of nodes around the drill. Six paths, each with its own shape, share their borders (hybrids sit
// there); town nodes are spread through it. Paid with points from the total level, big nodes also with static ore and
// boss cores. Part of core/mine.ts (re-exported there).
import type { Mine, Place } from './mine'
import { ATTR, ATTRS, type Attr, type Ward, WARD_NAME } from './hero'
import { QUIRK, type QuirkId, refit } from './loot'
import { PLACES, SKILL, totalLevel } from './skills'

/** Effects only the tree has. Shares, except atk, def, hp, the paths, sentry and overheal. */
import { LEGEND_TEXT, type LegendId } from './legends'
import { ABILITY, type Ability } from './raid'
export type TreeFx = Attr | 'atk' | 'def' | 'hp' | 'hpp' | 'crush' | 'frail' | 'soft' | 'cruel' | 'echo' | 'overheal' | 'sentry' | 'arc' | 'ricochet' | 'over' | 'bulk' | 'bark' | 'counter'
  | 'spree' | 'primed' | 'calm' | 'sturdy' | 'stay' | 'blaze' | 'tap' | 'store' | 'sale' | 'lab' | 'smith' | 'scrap'
  | 'price' | 'xp' | 'offline' | 'awaycap' | 'slots' | 'gems' | 'static' | 'find' | `at-${Place}`
  | 'combo' | 'rage' | 'soul' | 'rend' | 'chill' | 'tempo' | 'ready' | 'bounty' | `w-${Ward}` | `a-${Ability}` | 'hands'
export type FxId = QuirkId | TreeFx | LegendId
const pc = (n: number) => `${n < 0.02 ? (n * 100).toFixed(1) : Math.round(n * 100)}%`
const TEXT: Record<Exclude<TreeFx, Attr | `at-${Place}` | `w-${Ward}` | `a-${Ability}`>, (n: number) => string> = {
  hands: () => 'Take one more ability on raids',
  combo: (n) => `Each hit in a row on the same foe does ${pc(n)} more, up to 10 hits`, rage: (n) => `Up to ${pc(n)} more damage the lower your health`, soul: (n) => `Every kill adds ${pc(n)} damage for the rest of the raid, up to 30 kills`,
  rend: (n) => `Hits tear armour: the foe takes ${pc(n)} more from you each time, up to 8 times`, chill: (n) => `${pc(n)} chance a hit freezes a foe for a moment`, tempo: (n) => `A parry makes you attack ${pc(n)} faster for 5 s`,
  ready: (n) => `Every wave starts with ${pc(n)} charge in your abilities`, bounty: (n) => `${pc(n)} better chance that a boss drops a second piece of gear`,
  atk: (n) => `+${n} attack`, def: (n) => `+${n} defence`, hp: (n) => `+${n} health`, hpp: (n) => `${pc(n)} more health`,
  crush: (n) => `${pc(n)} more damage`, frail: (n) => `You take ${pc(n)} more damage`, soft: (n) => `Hits that aren't critical do ${pc(n)} less`,
  cruel: () => 'Critical hits do triple damage instead of double', echo: (n) => `${pc(n)} chance an ability is ready again at once`,
  overheal: () => 'Healing past full health turns into a shield, up to 40% of your health', sentry: () => 'A turret fights beside you for the whole raid',
  arc: (n) => `${pc(n)} of hits arc to another foe at full damage`, ricochet: (n) => `${pc(n)} of hits bounce to another foe for half damage`,
  over: (n) => `Abilities ${pc(n)} stronger`, bulk: (n) => `${pc(n)} of your defence is added to your attack`, bark: (n) => `${pc(n)} of your health is added to your defence`,
  spree: (n) => `Every kill charges your abilities by ${pc(n)}`, primed: () => 'Abilities are ready as soon as a raid starts', calm: (n) => `Critical hits charge your abilities by ${pc(n)}`, sturdy: (n) => `You take ${pc(n)} less damage`,
  stay: (n) => `Stoked fires stay hot ${pc(n)} longer`, blaze: (n) => `Stoked fires work up to ${n}x faster still`, tap: (n) => `Each tap on the drill digs ${pc(n)} more`, store: (n) => `Room for ${pc(n)} more ingots, wood, crops, meat, hide and bone`,
  sale: (n) => `Customers come ${pc(n)} more often`, lab: (n) => `Research goes ${pc(n)} faster`, smith: (n) => `${pc(n)} better odds when you make your own gear`, scrap: (n) => `Breaking gear down gives ${pc(n)} more scrap`,
  counter: (n) => `Parries hit ${pc(n)} harder`, price: (n) => `Everything your shops make sells for ${pc(n)} more`, xp: (n) => `${pc(n)} more skill XP`,
  awaycap: (n) => `The town keeps going ${n} hours longer while you're away`, slots: (n) => (n > 1 ? `${n} more buildings in focus` : 'One more building in focus'),
  offline: (n) => `The town runs ${pc(n)} faster while you're away`, gems: (n) => `Gems turn up ${pc(n)} more often`, static: (n) => `${pc(n)} more static ore`, find: (n) => `Rare finds ${pc(n)} more often`,
}
export function fxText(id: FxId, n: number): string {
  if (id in LEGEND_TEXT) return LEGEND_TEXT[id as LegendId]
  if (id.startsWith('w-')) return `+${n} ${WARD_NAME[id.slice(2) as Ward]} ward`
  if (id.startsWith('a-')) { const a = ABILITY[id.slice(2) as Ability]; return `Teaches ${a.name}: ${a.text[0].toLowerCase()}${a.text.slice(1)}` }
  if (id.startsWith('at-')) return `${SKILL[id.slice(3) as Place]} works ${pc(n)} faster`
  if ((ATTRS as string[]).includes(id)) return `+${n} ${ATTR[id as Attr].name}`
  return id in QUIRK ? QUIRK[id as QuirkId].text(pc(n)) : TEXT[id as keyof typeof TEXT](n)
}

export type NodeKind = 'core' | 'small' | 'notable' | 'hybrid' | 'key'
export interface TreeNode { id: string; name: string; kind: NodeKind; town: boolean; path: Attr | null; x: number; y: number; fx: Partial<Record<FxId, number>>; links: string[] }
/** What each kind costs: points, static ore, boss cores, and the cash to forget it again. */
export const NODE_COST: Record<NodeKind, { pts: number; rare: number; cores: number; undo: number }> = {
  core: { pts: 0, rare: 0, cores: 0, undo: 0 }, small: { pts: 1, rare: 0, cores: 0, undo: 25 }, notable: { pts: 2, rare: 3, cores: 0, undo: 75 },
  hybrid: { pts: 2, rare: 3, cores: 1, undo: 100 }, key: { pts: 3, rare: 10, cores: 2, undo: 200 },
}
/** Paths around the centre, clockwise from the top; neighbours share a border. */
export const RING: Attr[] = ['might', 'arcana', 'tech', 'precision', 'vigour', 'guard']
type Row = [name: string, kind: NodeKind, u: number, v: number, fx: Partial<Record<FxId, number>>, links: number[]]
/** Each path drawn by hand, u outward and v clockwise from its middle: an axe, a cut gem, a circuit, an arrow, roots, a shield.
 *  Links point at earlier rows of the same path; row 0 joins the centre. */
const PATHS: Record<Attr, Row[]> = {
  might: [
    ['Sap', 'small', 46, 0, { might: 2 }, []], ['Heavy arms', 'small', 76, -5, { atk: 2 }, [0]], ['Leap', 'notable', 104, 3, { 'a-leap': 1, crush: 0.05 }, [1]],
    ['Rising sap', 'small', 134, 0, { might: 2 }, [2]], ['Thirst', 'small', 116, -32, { leech: 0.02 }, [2]], ['Whetted saws', 'small', 114, 36, { 'at-forester': 0.15 }, [2]],
    ['Bloodwood', 'notable', 150, -46, { leech: 0.04, hpp: 0.06 }, [4]], ['Heart sense', 'small', 146, 46, { find: 0.5 }, [5]], ['Momentum', 'small', 164, 7, { combo: 0.02 }, [3]],
    ['Blood price', 'key', 202, -6, { crush: 0.4, frail: 0.25 }, [8, 6]], ['Finish it', 'small', 180, 40, { execute: 0.2 }, [7, 8]],
    // past the keystone
    ['Deep cut', 'small', 238, -6, { crush: 0.06 }, [9]], ['Bad blood', 'small', 230, -46, { rage: 0.25 }, [11]], ['Wide stance', 'small', 230, 36, { hpp: 0.05 }, [11, 10]],
    ['Gorged', 'notable', 252, -84, { leech: 0.04, hp: 15 }, [12]], ['Lumber rights', 'notable', 252, 78, { 'at-forester': 0.25, store: 0.1 }, [13]], ['Red harvest', 'notable', 274, -34, { execute: 0.25, crush: 0.1 }, [11, 12]],
    ['Body count', 'small', 274, 24, { soul: 0.008 }, [11, 13]], ['Timber', 'small', 290, -98, { might: 3 }, [14]], ['Old rings', 'small', 290, 98, { find: 0.5 }, [15]], ['Avalanche', 'key', 316, -4, { spree: 0.15 }, [16, 17]],
  ],
  arcana: [
    ['Spark', 'small', 46, 0, { arcana: 2 }, []], ['Quick charge', 'small', 80, -24, { haste: 0.08 }, [0]], ['Bright edge', 'small', 80, 24, { atk: 2 }, [0]],
    ['Fine cutting', 'notable', 118, -32, { 'at-jeweler': 0.2, price: 0.05 }, [1]], ['Searing light', 'notable', 118, 32, { burn: 0.15, atk: 2 }, [2]], ['Frostbite', 'small', 152, -18, { chill: 0.08 }, [3]],
    ['Ember', 'small', 152, 18, { burn: 0.1 }, [4]], ['Falling star', 'notable', 114, 0, { 'a-meteor': 1, arcana: 1 }, [1, 2]], ['Echo', 'key', 192, 0, { echo: 0.3 }, [5, 6]],
    ['Steady loupe', 'small', 148, -52, { 'at-jeweler': 0.15 }, [3]], ['Gem song', 'small', 148, 52, { gems: 0.25 }, [4]],
    // past the keystone
    ['Afterglow', 'small', 230, 0, { arcana: 2 }, [8]], ['Head start', 'small', 214, -46, { ready: 0.12 }, [8, 9]], ['Kindling', 'small', 214, 46, { burn: 0.1 }, [8, 10]],
    ['Showroom', 'notable', 252, -74, { sale: 0.2, 'at-jeweler': 0.2 }, [12]], ['White heat', 'notable', 252, 74, { blaze: 0.5, stay: 0.25 }, [13]], ['Overflow', 'notable', 266, -24, { over: 0.15, arcana: 2 }, [11]],
    ['Wildfire', 'small', 266, 24, { burn: 0.12 }, [11]], ['Cut glass', 'small', 294, -62, { price: 0.04 }, [14, 16]], ['Gem fever', 'small', 294, 62, { gems: 0.25 }, [15, 17]], ['Twin spark', 'key', 318, 0, { primed: 1 }, [16, 17]],
  ],
  tech: [
    ['Spare parts', 'small', 46, 0, { tech: 2 }, []], ['Oiled gears', 'small', 76, 0, { 'at-drill': 0.15 }, [0]], ['Wiring', 'small', 76, -28, { tech: 2 }, [1]],
    ['Servo grip', 'notable', 108, -28, { swift: 0.1, atk: 2 }, [2]], ['Tuned sensor', 'small', 76, 28, { static: 0.25 }, [1]], ['Second motor', 'small', 108, 28, { 'at-drill': 0.15 }, [4]],
    ['Mine layer', 'notable', 108, 0, { 'a-mine': 1, dodge: 0.03 }, [1]], ['Side step', 'small', 142, -28, { dodge: 0.03 }, [3]], ['Foreman\'s clock', 'notable', 142, 28, { foreman: 0.12 }, [5]],
    ['Extra hand', 'key', 172, 0, { hands: 1 }, [6, 7, 8]], ['Standing sentry', 'key', 206, 0, { sentry: 1 }, [9]],
    // past the keystone
    ['Bus line', 'small', 240, 0, { tech: 2 }, [10]], ['Loose rivets', 'small', 240, -36, { rend: 0.02 }, [11]], ['Conveyor', 'small', 240, 36, { 'at-drill': 0.15 }, [11]],
    ['Assembly line', 'notable', 240, -74, { smith: 0.25, 'at-armory': 0.2 }, [12]], ['Big bits', 'notable', 240, 74, { tap: 0.5, 'at-drill': 0.15 }, [13]], ['Overdrive', 'small', 276, -36, { swift: 0.06 }, [12]],
    ['Test bench', 'notable', 276, 36, { lab: 0.25 }, [13]], ['Backup cell', 'small', 276, -74, { tech: 3 }, [14, 16]], ['Magnet', 'small', 276, 74, { static: 0.25 }, [15, 17]], ['Third shift', 'key', 316, 0, { slots: 1 }, [16, 17]],
  ],
  precision: [
    ['Still hands', 'small', 46, 0, { precision: 2 }, []], ['Clean cut', 'small', 74, 0, { atk: 2 }, [0]], ['Arrow rain', 'notable', 104, 0, { 'a-rain': 1, crit: 0.04 }, [1]],
    ['Long sight', 'small', 132, 0, { precision: 2 }, [2]], ['Soft spot', 'small', 158, 0, { crit: 0.04 }, [3]], ['Cold read', 'key', 208, 0, { cruel: 1, soft: 0.1 }, [4]],
    ['Merciless', 'small', 178, -30, { execute: 0.25 }, [4, 5]], ['Big game', 'small', 178, 30, { bane: 0.12 }, [4, 5]], ['Sharp knives', 'small', 88, -30, { 'at-butcher': 0.15 }, [1]],
    ['Good meal', 'small', 88, 30, { feast: 0.3 }, [1]], ['Nothing wasted', 'notable', 124, -42, { 'at-butcher': 0.2, luck: 0.15 }, [8]], ['First blood', 'notable', 124, 42, { opener: 0.5 }, [9]],
    // past the keystone
    ['Draw', 'small', 236, 0, { precision: 2 }, [5]], ['Upper ring', 'small', 257, -36, { crit: 0.04 }, [12]], ['Trophy wall', 'small', 257, 36, { bounty: 0.15 }, [12]],
    ['Quick hands', 'notable', 299, -36, { swift: 0.1, crit: 0.04 }, [13]], ['Marked prey', 'notable', 299, 36, { bane: 0.15, opener: 0.3 }, [14]], ['Far ring', 'small', 320, 0, { precision: 3 }, [15, 16]], ['Dead calm', 'key', 278, 0, { calm: 0.05 }, [15, 16]],
    ['Smokehouse', 'notable', 238, -80, { 'at-butcher': 0.2, store: 0.1 }, [13]], ['Scavenger', 'notable', 238, 80, { scrap: 0.3, luck: 0.2 }, [14]], ['Long table', 'small', 276, -94, { feast: 0.4 }, [19]], ['Keen nose', 'small', 276, 94, { greed: 0.25 }, [20]],
  ],
  vigour: [
    ['Seed', 'small', 46, 0, { vigour: 2 }, []], ['Thick skin', 'small', 73, -17, { hp: 8 }, [0]], ['Rich soil', 'small', 76, 19, { 'at-farm': 0.15 }, [0]],
    ['Slow mend', 'small', 102, -38, { regen: 0.003 }, [1]], ['Spore cloud', 'notable', 107, -6, { 'a-cloud': 1, hpp: 0.05 }, [1]], ['Good harvest', 'notable', 106, 34, { 'at-farm': 0.2, xp: 0.05 }, [2]],
    ['Moss lining', 'small', 136, -54, { 'w-rot': 12, hp: 4 }, [3]], ['New growth', 'small', 140, -22, { vigour: 2 }, [4]], ['Night dew', 'small', 143, 14, { regen: 0.003 }, [4]],
    ['Slow seasons', 'small', 140, 54, { offline: 0.15 }, [5]], ['Second spring', 'notable', 172, -42, { regen: 0.007 }, [6, 7]], ['Overgrowth', 'key', 202, 6, { overheal: 1 }, [8, 10]],
    // past the keystone
    ['Trunk', 'small', 238, 4, { vigour: 2 }, [11]], ['Low bough', 'small', 226, -42, { hp: 12 }, [11, 10]], ['Fallow field', 'small', 222, 52, { 'at-farm': 0.15 }, [11, 9]],
    ['High bough', 'notable', 266, -28, { hpp: 0.1, regen: 0.004 }, [12]], ['Rubber bark', 'small', 266, 34, { 'w-shock': 16 }, [12]], ['Ironwood', 'notable', 256, -80, { def: 4, hp: 15 }, [13]], ['Granary', 'notable', 256, 86, { store: 0.25, 'at-farm': 0.15 }, [14]],
    ['Crown', 'small', 298, -56, { regen: 0.004 }, [15, 17]], ['Long summer', 'small', 298, 62, { offline: 0.15 }, [16, 18]], ['Old growth', 'key', 314, 4, { hpp: 0.25, sturdy: 0.1 }, [15, 16]],
  ],
  guard: [
    ['Rivet', 'small', 46, 0, { guard: 2 }, []], ['Plating', 'small', 84, -32, { def: 2 }, [0]], ['Hot forge', 'small', 84, 32, { 'at-forge': 0.15 }, [0]],
    ['Shield bash', 'notable', 96, 0, { 'a-bash': 1, block: 0.04 }, [0]], ['Barbed plate', 'notable', 130, -50, { thorns: 0.5 }, [1]], ['Two shifts', 'notable', 130, 50, { 'at-forge': 0.15, 'at-armory': 0.15 }, [2]],
    ['Quick answer', 'small', 134, 0, { tempo: 0.35 }, [3]], ['Heat shield', 'small', 172, -42, { 'w-heat': 12, def: 1 }, [4]], ['Good tools', 'small', 172, 42, { 'at-armory': 0.15 }, [5]],
    ['Standing guard', 'small', 176, 0, { ward: 0.08 }, [6, 7, 8]], ['Living wall', 'key', 210, 0, { bulk: 0.3 }, [9]],
    // past the keystone
    ['Gate', 'small', 246, 0, { guard: 2 }, [10]], ['West wall', 'small', 246, -38, { def: 3 }, [11]], ['East wall', 'small', 246, 38, { 'at-forge': 0.15 }, [11]],
    ['Spiked wall', 'notable', 246, -78, { thorns: 0.5, block: 0.04 }, [12]], ['Banked coals', 'notable', 246, 78, { stay: 0.5, 'at-forge': 0.15 }, [13]], ['Fur lining', 'small', 280, -58, { 'w-cold': 18 }, [12, 14]], ['Kiln', 'small', 280, 58, { blaze: 0.25 }, [13, 15]],
    ['Keep', 'notable', 284, 0, { sturdy: 0.08, hp: 15 }, [11]], ['Unbroken', 'key', 322, 0, { sturdy: 0.15, soft: 0.1 }, [18]], ['Storehouse', 'small', 288, 94, { store: 0.15 }, [15]], ['Watchtower', 'small', 288, -94, { guard: 3 }, [14]],
  ],
}
/** Between path k and the next: a town node close to the centre, and a hybrid further out joining a row of each. */
const BETWEEN: { town: [string, Partial<Record<FxId, number>>]; mix: [string, Partial<Record<FxId, number>>, number]; join: [number, number] }[] = [
  { town: ['Morning whistle', { crew: 0.15 }], mix: ['Arc edge', { arc: 0.15 }, 172], join: [7, 9] },
  { town: ['Fair scales', { price: 0.05 }], mix: ['Overclock', { over: 0.25 }, 164], join: [10, 7] },
  { town: ['Toolbox talks', { xp: 0.05 }], mix: ['Ricochet', { ricochet: 0.25 }, 158], join: [8, 10] },
  { town: ['Evening whistle', { crew: 0.15 }], mix: ['Venom', { burn: 0.25 }, 158], join: [11, 6] },
  { town: ['Painted signs', { price: 0.05 }], mix: ['Heartwood bark', { bark: 0.06 }, 160], join: [9, 4] },
  { town: ['Old hands', { xp: 0.05 }], mix: ['Iron answer', { counter: 0.75, riposte: 0.08 }, 180], join: [8, 6] },
]
/** The same further out: a town node past each hybrid, and a second hybrid near the rim. */
const BEYOND: { town: [string, Partial<Record<FxId, number>>]; near: [number, number]; mix: [string, Partial<Record<FxId, number>>]; join: [number, number] }[] = [
  { town: ['Night market', { sale: 0.15 }], near: [15, 14], mix: ['Blood moon', { leech: 0.05, arc: 0.1 }], join: [19, 18] },
  { town: ['Long burn', { stay: 0.5 }], near: [15, 14], mix: ['Live wire', { arc: 0.1, haste: 0.15 }], join: [19, 18] },
  { town: ['Field notes', { lab: 0.2 }], near: [15, 19], mix: ['Auto sight', { ricochet: 0.15, crit: 0.08 }], join: [19, 21] },
  { town: ['Cold cellar', { store: 0.2 }], near: [20, 17], mix: ['Open wounds', { execute: 0.3, regen: 0.006 }], join: [22, 19] },
  { town: ['Lantern walk', { xp: 0.05 }], near: [18, 14], mix: ['Thornbark', { bark: 0.04, thorns: 0.8 }], join: [20, 21] },
  { town: ['Big shoulders', { tap: 0.35 }], near: [15, 14], mix: ['Juggernaut', { bulk: 0.15, crush: 0.1 }], join: [20, 18] },
]
export const NODES: TreeNode[] = (() => {
  const out: TreeNode[] = [{ id: 'core', name: 'The drill', kind: 'core', town: true, path: null, x: 0, y: 0, fx: {}, links: [] }]
  const at = (k: number, u: number, v = 0) => { const a = ((k * 60 - 90) * Math.PI) / 180; return { x: Math.round(Math.cos(a) * u - Math.sin(a) * v), y: Math.round(Math.sin(a) * u + Math.cos(a) * v) } }
  const town = (fx: object) => Object.keys(fx).every((f) => f.startsWith('at-') || ['price', 'xp', 'offline', 'gems', 'static', 'find', 'foreman', 'crew', 'slots', 'stay', 'blaze', 'tap', 'store', 'sale', 'lab', 'smith'].includes(f))
  RING.forEach((path, k) => PATHS[path].forEach(([name, kind, u, v, fx, links], i) =>
    out.push({ id: `${path}.${i}`, name, kind, town: town(fx), path, ...at(k, u, v), fx, links: i ? links.map((l) => `${path}.${l}`) : ['core'] })))
  BETWEEN.forEach((b, k) => {
    const next = RING[(k + 1) % 6]
    out.push({ id: `town.${k}`, name: b.town[0], kind: 'small', town: true, path: null, ...at(k + 0.5, 57), fx: b.town[1], links: [`${RING[k]}.0`, `${next}.0`] })
    out.push({ id: `mix.${k}`, name: b.mix[0], kind: 'hybrid', town: false, path: null, ...at(k + 0.5, b.mix[2]), fx: b.mix[1], links: [`${RING[k]}.${b.join[0]}`, `${next}.${b.join[1]}`] })
  })
  BEYOND.forEach((b, k) => {
    const next = RING[(k + 1) % 6]
    out.push({ id: `out.${k}`, name: b.town[0], kind: 'small', town: true, path: null, ...at(k + 0.5, 232), fx: b.town[1], links: [`mix.${k}`, `${RING[k]}.${b.near[0]}`, `${next}.${b.near[1]}`] })
    out.push({ id: `far.${k}`, name: b.mix[0], kind: 'hybrid', town: false, path: null, ...at(k + 0.5, 312), fx: b.mix[1], links: [`${RING[k]}.${b.join[0]}`, `${next}.${b.join[1]}`] })
  })
  // links go both ways
  for (const n of out) for (const l of n.links) { const o = out.find((q) => q.id === l)!; if (!o.links.includes(n.id)) o.links.push(n.id) }
  return out
})()
const BY = new Map(NODES.map((n) => [n.id, n]))
export const nodeOf = (id: string) => BY.get(id)
/** The two paths a hybrid joins. */
export const mixOf = (n: TreeNode): [Attr, Attr] => { const k = +n.id.split('.')[1]; return [RING[k], RING[(k + 1) % 6]] }

/** Levels (all skills together) for one point. Raids give the rest: each zone's boss once, and the descent by its deepest floor. */
export const LEVELS_PER_TREE_POINT = 6
export const BOSS_POINTS = 5
export const FLOORS_PER_POINT = 5
export const MAX_FLOOR_POINTS = 20
export const raidPoints = (m: Mine) => m.raid.won.filter((n) => n > 0).length * BOSS_POINTS + m.raid.rank.reduce((a, n) => a + Math.max(0, n - 1), 0) + Math.min(MAX_FLOOR_POINTS, Math.floor(m.raid.depth / FLOORS_PER_POINT))
export const treePoints = (m: Mine) => Math.floor((totalLevel(m) - PLACES.length) / LEVELS_PER_TREE_POINT) + raidPoints(m)
export const pointsUsed = (m: Mine) => m.tree.reduce((a, id) => a + NODE_COST[BY.get(id)!.kind].pts, 0)
export const pointsLeft = (m: Mine) => treePoints(m) - pointsUsed(m)
/** Total levels still to go for the next point. */
export const toNextPoint = (m: Mine) => LEVELS_PER_TREE_POINT - ((totalLevel(m) - PLACES.length) % LEVELS_PER_TREE_POINT)
export const learned = (m: Mine, id: string) => id === 'core' || m.tree.includes(id)
export const reachable = (m: Mine, id: string) => BY.get(id)!.links.some((l) => learned(m, l))
export type NodeState = 'have' | 'far' | 'points' | 'need' | 'ok'
export function nodeState(m: Mine, id: string): NodeState {
  const c = NODE_COST[BY.get(id)!.kind]
  return learned(m, id) ? 'have' : !reachable(m, id) ? 'far' : pointsLeft(m) < c.pts ? 'points' : m.rare < c.rare || m.raid.cores < c.cores ? 'need' : 'ok'
}
export function learn(m: Mine, id: string): boolean {
  if (!BY.has(id) || nodeState(m, id) !== 'ok') return false
  const c = NODE_COST[BY.get(id)!.kind]
  m.rare -= c.rare; m.raid.cores -= c.cores
  m.tree.push(id)
  refit(m)
  return true
}
/** Learned nodes still joined to the centre, if this one were gone. */
function joined(m: Mine, without: string): number {
  const seen = new Set(['core']), todo = ['core']
  while (todo.length) for (const l of BY.get(todo.pop()!)!.links) if (l !== without && !seen.has(l) && m.tree.includes(l)) { seen.add(l); todo.push(l) }
  return seen.size - 1
}
export type ForgetState = 'ok' | 'holds' | 'cash' | 'no'
/** Forgetting costs a little cash and gives everything back; not while other nodes hang on it. */
export function forgetState(m: Mine, id: string): ForgetState {
  if (!m.tree.includes(id)) return 'no'
  return joined(m, id) < m.tree.length - 1 ? 'holds' : m.money < NODE_COST[BY.get(id)!.kind].undo ? 'cash' : 'ok'
}
function giveBack(m: Mine, id: string) { const c = NODE_COST[BY.get(id)!.kind]; m.rare += c.rare; m.raid.cores += c.cores; m.money -= c.undo }
export function forget(m: Mine, id: string): boolean {
  if (forgetState(m, id) !== 'ok') return false
  giveBack(m, id)
  m.tree = m.tree.filter((q) => q !== id)
  refit(m)
  return true
}
export const forgetAllCost = (m: Mine) => m.tree.reduce((a, id) => a + NODE_COST[BY.get(id)!.kind].undo, 0)
export function forgetAll(m: Mine): boolean {
  if (!m.tree.length || m.money < forgetAllCost(m)) return false
  m.tree.forEach((id) => giveBack(m, id))
  m.tree = []
  refit(m)
  return true
}
export function loadTree(m: Mine, v: unknown) {
  const want = new Set((Array.isArray(v) ? v : []).filter((id): id is string => typeof id === 'string' && id !== 'core' && BY.has(id)))
  // only what hangs together and is paid for
  m.tree = []
  for (let more = true; more;) { more = false; for (const id of want) if (reachable(m, id)) { want.delete(id); m.tree.push(id); more = true } }
  while (m.tree.length && pointsLeft(m) < 0) m.tree.pop()
  refit(m)
}
