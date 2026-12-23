// Raids: the hero drops down the shaft into the cave and fights the Static. Only while playing; the town keeps running.
// A run is waves, a boon to pick after each, then a boss. Part of core/mine.ts (re-exported there).
import type { Mine } from './mine'
import { dropItem, type Item, LEGENDARY, mods, type Mods, newItem, stow, takeBars } from './loot'
import type { FxId } from './tree'
import { eatMeal, readied } from './fish'
import { ATTRS, hero, HEALTH_SHARE, WARD_NAME, statLevel, type Attr, type Stat, type Style, type Ward } from './hero'
import { CLASS_FX, LEGEND_BASE, LEGEND_DROP, LEGENDS, TROPHY_DROP } from './legends'
import { level, MAX_LEVEL, XP_AT } from './skills'

/** Positions along the cave floor: where the hero starts, where the Static come out, how far the hero goes. */
export const ARENA = { hero: 40, spawn: 212, far: 200 }
export type FoeKind = 'mote' | 'shard' | 'wisp' | 'tick' | 'husk' | 'flick' | 'spore' | 'cart' | 'page' | 'murmur' | 'choir' | 'lattice' | 'signal' | 'hound' | 'bloom' | 'conductor' | 'double' | 'source'
export const BOSSES: FoeKind[] = ['murmur', 'choir', 'lattice', 'signal', 'hound', 'bloom', 'conductor', 'double', 'source']
export const isBoss = (k: FoeKind) => BOSSES.includes(k)
export interface FoeDef { name: string; hp: number; atk: number; speed: number; range: number; rate: number; xp: number; orb: number; armour: number; weak?: Style; tough?: Style }
/** What a weakness and a toughness against the hero's kind of weapon do to its damage. */
export const MATCH = { weak: 1.35, tough: 0.7 }
export const FOE: Record<FoeKind, FoeDef> = {
  mote: { name: 'Mote', hp: 18, atk: 2, speed: 36, range: 9, rate: 1.4, xp: 6, orb: 0.3, armour: 0 },
  shard: { name: 'Shard', hp: 50, atk: 5, speed: 15, range: 11, rate: 1.9, xp: 14, orb: 0.55, armour: 2, weak: 'magic', tough: 'ranged' },
  wisp: { name: 'Wisp', hp: 24, atk: 4, speed: 24, range: 72, rate: 2.4, xp: 10, orb: 0.4, armour: 0, weak: 'ranged', tough: 'melee' },
  murmur: { name: 'The Murmur', hp: 420, atk: 6, speed: 10, range: 24, rate: 2.2, xp: 140, orb: 1, armour: 1 },
  tick: { name: 'Tick', hp: 10, atk: 1.5, speed: 58, range: 8, rate: 0.9, xp: 4, orb: 0.2, armour: 0, weak: 'melee' },
  husk: { name: 'Husk', hp: 85, atk: 9, speed: 11, range: 13, rate: 2.6, xp: 22, orb: 0.7, armour: 4, weak: 'magic', tough: 'melee' },
  flick: { name: 'Flick', hp: 34, atk: 6, speed: 22, range: 11, rate: 1.5, xp: 15, orb: 0.45, armour: 0, weak: 'melee', tough: 'magic' },
  spore: { name: 'Spore', hp: 26, atk: 14, speed: 15, range: 9, rate: 0.5, xp: 8, orb: 0.2, armour: 0, weak: 'ranged' },
  cart: { name: 'Runaway cart', hp: 60, atk: 11, speed: 95, range: 12, rate: 0.2, xp: 18, orb: 0.5, armour: 3, weak: 'magic', tough: 'ranged' },
  page: { name: 'Loose page', hp: 30, atk: 5, speed: 44, range: 9, rate: 0.8, xp: 14, orb: 0.35, armour: 0, weak: 'melee', tough: 'ranged' },
  choir: { name: 'The Choir', hp: 400, atk: 5, speed: 8, range: 60, rate: 1.7, xp: 160, orb: 1, armour: 0, weak: 'ranged' },
  lattice: { name: 'The Lattice', hp: 380, atk: 8, speed: 9, range: 22, rate: 2.4, xp: 180, orb: 1, armour: 3, weak: 'magic', tough: 'ranged' },
  signal: { name: 'The Signal', hp: 520, atk: 7, speed: 12, range: 26, rate: 1.9, xp: 240, orb: 1, armour: 1, weak: 'melee', tough: 'magic' },
  hound: { name: 'The Stray', hp: 170, atk: 3.5, speed: 60, range: 18, rate: 1.7, xp: 70, orb: 1, armour: 0 },
  bloom: { name: 'The Bloom', hp: 380, atk: 6, speed: 5, range: 40, rate: 2.1, xp: 150, orb: 1, armour: 0, weak: 'magic', tough: 'melee' },
  conductor: { name: 'The Conductor', hp: 460, atk: 8, speed: 14, range: 24, rate: 2, xp: 210, orb: 1, armour: 2, weak: 'ranged' },
  double: { name: 'The Double', hp: 480, atk: 8, speed: 22, range: 18, rate: 1.4, xp: 270, orb: 1, armour: 1 },
  source: { name: 'The Source', hp: 900, atk: 8, speed: 6, range: 34, rate: 1.8, xp: 500, orb: 1, armour: 2 },
}
/** The Choir sings itself well unless an ability lands on it. The Lattice hides in a shell that takes so many hits to crack
 *  (criticals and abilities count for more, a parry breaks it). The Signal gets stronger the longer it lives. */
export const SONG = { every: 11, sec: 4, heal: 0.035 }
export const SHELL = { hits: 14, take: 0.25, back: 11 }
export const RISE = 0.012
/** The Bloom takes a quarter of the damage while any of its spores live. The Conductor's big hit comes in threes. The Double
 *  raises a mirror that throws abilities back. The Source does all of it, one after another. */
export const PODS = { every: 9, n: 2, max: 4, guard: 0.25 }
export const CHAIN = { hits: 3, wind: 0.8 }
export const MIRROR = { every: 10, sec: 3.5, back: 0.22 }
/** look: which part of the cave it is fought in. harm: what the place itself does to you, and the ward it takes to stand it. */
export interface Zone { look: number; tip: string; name: string; text: string; power: number; waves: [FoeKind, number][][]; boss: FoeKind; scale: number; lv: number; harm: [Ward, number][]; rank?: number }
/** Numbers are kept by saves: new zones go at the end, ROUTE is the order they are played in. */
export const ZONES: Zone[] = [{
  look: 0, tip: 'Its big hit can be parried.', name: 'The Hollow', text: 'The glowing cave under the town. Static leaks out of a tear in the rock.', power: 72, boss: 'murmur', scale: 4.5, lv: 2, harm: [],
  waves: [[['mote', 4]], [['mote', 5], ['shard', 1]], [['mote', 3], ['wisp', 2], ['shard', 1]], [['mote', 4], ['shard', 2], ['wisp', 2]]],
}, {
  look: 1, tip: 'It sings itself well. Land an ability to shut it up.', name: 'The Drowned Relay', text: 'Black water over old machines, and all of it is live.', power: 225, boss: 'choir', scale: 42, lv: 6, harm: [['shock', 40]],
  waves: [[['tick', 6]], [['tick', 4], ['wisp', 2]], [['tick', 6], ['shard', 2]], [['wisp', 3], ['shard', 2]], [['tick', 8], ['wisp', 2], ['shard', 1]]],
}, {
  look: 2, tip: 'Crack its shell: many hits, criticals, abilities, or one parry.', name: 'The Rust Works', text: 'A factory that never stopped. The air alone will cook you.', power: 310, boss: 'lattice', scale: 58, lv: 9, harm: [['heat', 55]],
  waves: [[['mote', 5], ['husk', 1]], [['tick', 6], ['husk', 1]], [['husk', 2], ['wisp', 2]], [['tick', 8], ['shard', 2]], [['husk', 3], ['mote', 4]]],
}, {
  look: 3, tip: 'It grows stronger every second. Be quick.', name: 'The White Floor', text: 'Clean tiles, no dust, no sound, and no warmth at all.', power: 680, boss: 'signal', scale: 380, lv: 15, harm: [['cold', 80]],
  waves: [[['flick', 4]], [['flick', 3], ['wisp', 2]], [['husk', 2], ['flick', 3]], [['tick', 10], ['flick', 2]], [['flick', 5], ['husk', 2]], [['wisp', 4], ['shard', 2], ['flick', 3]]],
}, {
  look: 4, tip: 'When its ring turns white, tap Parry.', name: 'The Crack', text: 'A split in the shaft wall, a short drop under the drill. Something got in.', power: 20, boss: 'hound', scale: 0.9, lv: 1, harm: [],
  waves: [[['mote', 2]], [['mote', 3]]],
}, {
  look: 5, tip: 'It hardly feels a thing while its spores live. Kill those first.', name: 'The Spore Beds', text: 'Everything down here is soft and breathing. Don\'t breathe back.', power: 160, boss: 'bloom', scale: 17, lv: 4, harm: [['rot', 30]],
  waves: [[['tick', 5]], [['spore', 2], ['tick', 3]], [['mote', 4], ['wisp', 2]], [['spore', 3], ['shard', 1]], [['shard', 2], ['tick', 4], ['spore', 2]]],
}, {
  look: 6, tip: 'Its big hit comes three times in a row. Parry every one.', name: 'The Dead Line', text: 'A tunnel with the rail still live. The last train never got in.', power: 450, boss: 'conductor', scale: 74, lv: 12, harm: [['shock', 75]],
  waves: [[['cart', 2]], [['tick', 6], ['cart', 1]], [['husk', 2], ['wisp', 2]], [['cart', 3], ['mote', 3]], [['flick', 3], ['cart', 2]], [['husk', 2], ['cart', 2], ['wisp', 2]]],
}, {
  look: 7, tip: 'While its mirror is up, abilities come back at you. Hold them.', name: 'The Archive', text: 'Shelves of everyone who ever came down. Yours is already full.', power: 1030, boss: 'double', scale: 700, lv: 19, harm: [['cold', 110]],
  waves: [[['page', 5]], [['page', 4], ['flick', 2]], [['shard', 3], ['page', 3]], [['page', 8]], [['husk', 3], ['wisp', 3]], [['flick', 4], ['page', 4], ['shard', 2]]],
}, {
  look: 8, tip: 'Everything you met on the way down, one after another.', name: 'The Source', text: 'Where all of it is sent from. It has been waiting for an answer.', power: 1500, boss: 'source', scale: 1000, lv: 24, harm: [['rot', 80], ['shock', 80], ['heat', 80], ['cold', 80]],
  waves: [[['flick', 4], ['spore', 2]], [['cart', 3], ['page', 3]], [['husk', 3], ['wisp', 3]], [['page', 6], ['tick', 6]], [['shard', 4], ['spore', 3]], [['flick', 5], ['husk', 2], ['cart', 2]]],
}]
export const ROUTE = [4, 0, 5, 1, 2, 6, 3, 7, 8]
/** Every zone can be fought at five ranks. Beating one opens the next: tougher foes, more ward needed, better gear, more cores. */
export const RANKS = 5
export const RANK = { scale: 1.7, lv: 2, ward: 1.2, power: 1.33, luck: 0.3 }
export function zoneAt(z: number, rank = 1): Zone {
  const a = ZONES[z], k = rank - 1
  if (!k) return a
  return { ...a, rank, scale: a.scale * RANK.scale ** k, lv: a.lv + Math.floor(z === FIRST ? k * 0.75 : RANK.lv * k), power: Math.round(a.power * RANK.power ** k), harm: a.harm.map(([w, n]) => [w, Math.round(n * RANK.ward ** k)]), waves: rank < 3 ? a.waves : a.waves.map((w) => w.map(([q, n]) => [q, n + 1])) }
}
export const rankOpen = (m: Mine, z: number, rank: number) => rank >= 1 && rank <= RANKS && m.raid.rank[z] >= rank - 1
/** How far short the hero's wards fall of what the place does: 0 is safe, 1 has nothing against it. The worst one counts. */
export const lackOf = (a: Zone, wards: Record<Ward, number>) => a.harm.reduce((w, [k, n]) => Math.max(w, Math.min(1, Math.max(0, 1 - wards[k] / n))), 0)
/** With nothing against it, the place takes this share of your health a second, and every hit does this much more. */
export const HARM = { drain: 0.045, hurt: 1.5 }
/** The style most of a zone's foes are weak to, and the one they shrug off, by how much health is behind each. */
export function matchOf(a: Zone): { weak?: Style; tough?: Style } {
  const sum: Record<Style, number> = { melee: 0, ranged: 0, magic: 0 }
  for (const [k, n] of [...a.waves.flat(), [a.boss, 1] as [FoeKind, number]]) { const d = FOE[k]; if (d.weak) sum[d.weak] += d.hp * n; if (d.tough) sum[d.tough] -= d.hp * n }
  const by = (Object.keys(sum) as Style[]).sort((x, y) => sum[y] - sum[x])
  return { weak: sum[by[0]] > 60 ? by[0] : undefined, tough: sum[by[2]] < -60 ? by[2] : undefined }
}
/** The endless descent: floor after floor, a boss every BOSS_FLOOR, a boon every second floor. Better loot the deeper. */
export const BOSS_FLOOR = 5
const DEPTHS = ROUTE.slice(1)
const SWARM: FoeKind[] = ['mote', 'tick', 'mote', 'flick', 'mote', 'spore', 'cart', 'page', 'flick']
export const floorPower = (scale: number) => Math.round(32 * scale ** 0.53)
export function floorArea(n: number): Zone {
  // five floors in each part of the cave, with that part's own Static and boss, over and over
  const boss = n % BOSS_FLOOR === 0, look = DEPTHS[Math.floor((n - 1) / BOSS_FLOOR) % DEPTHS.length], w: [FoeKind, number][] = [[SWARM[look], (look === 6 || look === 5 ? 2 : 3) + Math.min(3, n % 4)]], scale = 2.5 * 1.19 ** (n - 1)
  if (n > 1) w.push([look === 2 || look === 8 ? 'husk' : 'shard', 1 + Math.min(2, Math.floor(n / 9))])
  if (n > 2 && n % 2) w.push(['wisp', 1 + Math.min(2, Math.floor(n / 8))])
  return { look, tip: ZONES[look].tip, name: 'The descent', text: '', power: floorPower(scale), waves: boss ? [] : [w], boss: ZONES[look].boss, scale, lv: 1 + Math.floor(n / 2.5), harm: ZONES[look].harm.map(([q, need]) => [q, Math.round(Math.min(need * 2, n * 1.2))]) }
}
/** XP and cash grow slower than the foes do. */
const pay = (r: Run) => r.area.scale ** 0.75
const learn = (r: Run) => 0.3 * r.area.scale ** 0.5
/** The boss's big hit: every few seconds it winds up; tap in the last part of the wind-up to parry. */
export const BIG = { every: 7, wind: 1.5, window: 0.55, share: 0.3, enraged: 5 }
/** How each weapon style fights: reach, seconds between attacks, damage, and damage taken (melee stands braced in front). */
export const STYLE: Record<Style, { range: number; rate: number; mult: number; taken: number }> = {
  melee: { range: 15, rate: 1.0, mult: 1.3, taken: 0.55 }, ranged: { range: 130, rate: 1.15, mult: 1, taken: 1 }, magic: { range: 95, rate: 1.35, mult: 1.15, taken: 1 },
}
export const HERO_SPEED = 30
/** Abilities left to themselves fire as soon as they're ready, but this much weaker. */
export const AUTO_POWER = 0.6

export type Ability = 'cleave' | 'volley' | 'nova' | 'frenzy' | 'chain' | 'bulwark' | 'mend' | 'mark' | 'turret' | 'second' | 'leap' | 'meteor' | 'bash' | 'cloud' | 'rain' | 'mine'
export const ABILITY: Record<Ability, { name: string; text: string; cd: number }> = {
  cleave: { name: 'Cleave', text: 'Hits everything in reach for triple damage', cd: 8 },
  volley: { name: 'Volley', text: 'Five arrows at once', cd: 8 },
  nova: { name: 'Static nova', text: 'Double damage to everything near, and stuns it', cd: 9 },
  frenzy: { name: 'Frenzy', text: 'Attack twice as fast for 5 s', cd: 16 },
  chain: { name: 'Chain lightning', text: 'Lightning jumps through four foes', cd: 14 },
  bulwark: { name: 'Bulwark', text: 'A shield that soaks a third of your health', cd: 16 },
  mend: { name: 'Mend', text: 'Heal a third of your health', cd: 16 },
  mark: { name: 'Mark', text: 'Your next five hits are critical', cd: 14 },
  turret: { name: 'Turret', text: 'A turret that shoots for 8 s', cd: 18 },
  second: { name: 'Second wind', text: 'Heal a fifth of your health', cd: 18 },
  leap: { name: 'Leap', text: 'Come down hard: double damage and a stun to everything near', cd: 12 },
  meteor: { name: 'Falling star', text: 'Five times your damage to the first foe and all beside it', cd: 17 },
  bash: { name: 'Shield bash', text: 'Hits the nearest foe with four times your defence and stuns it', cd: 10 },
  cloud: { name: 'Spore cloud', text: 'Every foe takes four times your damage over 6 s', cd: 16 },
  rain: { name: 'Arrow rain', text: 'Ten shots at random foes', cd: 13 },
  mine: { name: 'Mine', text: 'Lay a charge. The first foe to reach it takes six times your damage, and so does all around it', cd: 14 },
}
/** Abilities taught by the skill tree, all but the one every hero has and those that come with a weapon or a path. */
export const TAUGHT: Ability[] = ['leap', 'meteor', 'bash', 'cloud', 'rain', 'mine']
const STYLE_ABILITY: Record<Style, Ability> = { melee: 'cleave', ranged: 'volley', magic: 'nova' }
const PATH_ABILITY: Record<Attr, Ability> = { might: 'frenzy', arcana: 'chain', guard: 'bulwark', vigour: 'mend', precision: 'mark', tech: 'turret' }

export type BoonId = 'sharp' | 'quick' | 'leech' | 'thorns' | 'keen' | 'tough' | 'focus' | 'greed' | 'magnet' | 'dodge' | 'burn' | 'over'
export const BOONS: BoonId[] = ['sharp', 'quick', 'leech', 'thorns', 'keen', 'tough', 'focus', 'greed', 'magnet', 'dodge', 'burn', 'over']
export const BOON: Record<BoonId, { name: string; text: string; attr?: Attr; once?: boolean }> = {
  sharp: { name: 'Sharpened', text: '25% more damage' },
  quick: { name: 'Quickened', text: 'Attack 20% faster' },
  leech: { name: 'Leech', text: 'Heal 6% of the damage you deal', attr: 'might' },
  thorns: { name: 'Thorns', text: 'Foes that hit you take damage back', attr: 'guard' },
  keen: { name: 'Keen eye', text: '12% more critical hits', attr: 'precision' },
  tough: { name: 'Tough hide', text: '25% more health, and heal it', attr: 'vigour' },
  focus: { name: 'Focus', text: 'Abilities charge 35% faster', attr: 'arcana' },
  greed: { name: 'Greed', text: 'Orbs are worth 50% more' },
  magnet: { name: 'Magnet', text: 'Orbs fly to you by themselves', once: true },
  dodge: { name: 'Glitch step', text: '10% chance to dodge a hit', attr: 'tech' },
  burn: { name: 'Searing', text: 'Hits burn for 30% more over 3 s' },
  over: { name: 'Overcharge', text: 'Abilities 40% stronger' },
}

export type OrbKind = 'cash' | 'gems' | 'static' | 'core' | 'gear' | 'trophy'
/** Chance that a fallen foe drops gear, that the boss drops a second piece, and how much better boss drops are. */
export const GEAR_DROP = { foe: 0.04, second: 0.25, bossLuck: 0.3 }
/** The small zone a new hero starts in. */
export const FIRST = 4
export interface Foe { id: number; kind: FoeKind; x: number; hp: number; max: number; cd: number; stun: number; burn: number; burnT: number; wind: number; big: number; summoned: number; hurt: number; age: number; song: number; shell: number; pods?: number; chain?: number; mirror?: number; rent?: number }
export interface Orb { id: number; x: number; kind: OrbKind; n: number; life: number; item?: Item }
interface Fly { t: number; to: number; dmg: number; crit: boolean; splash: boolean }
export interface Loot { cash: number; gems: number; static: number; cores: number; items: Item[]; trophies: number[] }
export type Phase = 'drop' | 'fight' | 'boon' | 'boss' | 'won' | 'lost'

export interface Run {
  wards: Record<Ward, number>; zone: number; area: Zone; endless: boolean; phase: Phase; t: number; wave: number; queue: FoeKind[]; spawnT: number; clearT: number; endT: number
  /** Health lost to: every hit, the boss's big hits, the air of the place, abilities thrown back. */
  took: { hits: number; big: number; air: number; mirror: number }
  atk: number; def: number; max: number; hp: number; style: Style; attr: Record<Attr, number>; title: string; mods: Mods
  rank: number; lack: number; x: number; swing: number; acts: Ability[]; charge: number[]; auto: boolean; parryLock: number
  /** Hits in a row on one foe, and which; seconds of haste after a parry; charges laid (spots); triple hits left. */
  streak: number; last: number; tempo: number; mines: number[]; fury: number; triple: number
  shield: number; frenzy: number; mark: number; turret: number; turretT: number
  foes: Foe[]; orbs: Orb[]; flies: Fly[]; boons: Partial<Record<BoonId, number>>; offer: BoonId[]
  pot: Loot; kills: number; parries: number; nextId: number; ate: number; blows: number; risen: boolean
}
export type RaidEvent =
  | { type: 'swing'; style: Style; to: number; id: number; travel: number }
  | { type: 'hit'; id: number; x: number; dmg: number; crit: boolean; kind: FoeKind }
  | { type: 'hurt'; dmg: number; blocked: boolean; dodged: boolean; from: number }
  | { type: 'die'; id: number; kind: FoeKind; x: number }
  | { type: 'orb'; orb: Orb } | { type: 'grab'; orb: Orb }
  | { type: 'shot'; from: number; travel: number }
  | { type: 'turret'; to: number; travel: number }
  | { type: 'arc'; from: number; to: number }
  | { type: 'cast'; ability: Ability; power: number; to: number[] }
  | { type: 'parry'; ok: boolean; x: number }
  | { type: 'wind'; id: number } | { type: 'slam'; dmg: number; x: number }
  | { type: 'wave'; wave: number } | { type: 'boss' } | { type: 'boon' } | { type: 'eat'; heal: number }
  | { type: 'song'; x: number } | { type: 'hush'; x: number } | { type: 'shell'; x: number; up: boolean } | { type: 'blink'; from: number; to: number } | { type: 'rise' } | { type: 'burst'; x: number } | { type: 'deeper'; look: number }
  | { type: 'summon'; x: number } | { type: 'boom'; x: number } | { type: 'mirror'; x: number; up: boolean } | { type: 'thrown'; dmg: number } | { type: 'dash'; from: number; to: number } | { type: 'layed'; x: number } | { type: 'won' } | { type: 'lost' } | { type: 'stat'; stat: Stat; level: number }

// ---------------------------------------------------------------- saved between runs
/** best and won are per zone (rounds reached, bosses beaten); clears is every boss win; depth is the deepest floor cleared. */
export interface RaidSave { cores: number; broken: boolean; clears: number; runs: number; best: number[]; won: number[]; depth: number; trophies: number[]; rank: number[] }
export const newRaidSave = (): RaidSave => ({ cores: 0, broken: false, clears: 0, runs: 0, best: ZONES.map(() => 0), won: ZONES.map(() => 0), depth: 0, trophies: ZONES.map(() => 0), rank: ZONES.map(() => 0) })
export function loadRaidSave(r: unknown): RaidSave {
  const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>, n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)
  // one number each while there was only the first zone
  const each = (v: unknown, old: unknown) => ZONES.map((_, i) => n(Array.isArray(v) ? v[i] : i ? 0 : old))
  return { cores: n(o.cores), broken: o.broken === true, clears: n(o.clears), runs: n(o.runs), depth: n(o.depth), trophies: each(o.trophies, 0), won: each(o.won, o.clears), rank: each(o.rank, 0).map((q, i) => Math.min(RANKS, q || (each(o.won, o.clears)[i] ? 1 : 0))), best: each(o.best, o.best).map((b, i) => Math.min(b, ZONES[i].waves.length + 1)) }
}
/** Ingots of any metal to fix the hero after losing. */
export const REPAIR_BARS = 4
export const canRepair = (m: Mine) => m.raid.broken && m.bars.reduce((s, b) => s + b, 0) >= REPAIR_BARS
export function repair(m: Mine): boolean {
  if (!canRepair(m)) return false
  takeBars(m, REPAIR_BARS)
  m.raid.broken = false
  return true
}
/** Raids open with the training yard. */
export const canRaid = (m: Mine) => m.yard && !m.raid.broken

// ---------------------------------------------------------------- a run
export const weaponAbility = (s: Style) => STYLE_ABILITY[s]
/** Everything the hero could take along besides the weapon's own: from a path of 2 points or more, and from the skill tree. */
export function known(m: Mine): Ability[] {
  const h = hero(m)
  return ['second' as Ability, ...TAUGHT.filter((a) => mods(m)[`a-${a}` as FxId]), ...ATTRS.filter((a) => h.attr[a] >= 2).sort((a, b) => h.attr[b] - h.attr[a]).map((a) => PATH_ABILITY[a])]
}
/** Slots besides the weapon's: one, and a second from the skill tree. */
export const actSlots = (m: Mine) => 1 + (mods(m).hands ? 1 : 0)
/** What goes along on a raid: the weapon's ability, then the picks, or the best of what's left where nothing was picked. */
export function loadout(m: Mine): Ability[] {
  const all = known(m), out: Ability[] = [], n = actSlots(m)
  for (let i = 0; i < n; i++) { const want = m.acts[i]; out.push(want && all.includes(want) && !out.includes(want) ? want : all.slice(1).find((a) => !out.includes(a) && !m.acts.includes(a)) ?? all.find((a) => !out.includes(a))!) }
  return [STYLE_ABILITY[hero(m).style], ...out]
}
export function setAct(m: Mine, slot: number, a: Ability) {
  if (!known(m).includes(a) || slot >= actSlots(m)) return
  const was = m.acts.indexOf(a)
  if (was >= 0) m.acts[was] = loadout(m)[slot + 1]
  m.acts[slot] = a
}
export function abilities(style: Style, attr: Record<Attr, number>): [Ability, Ability] {
  const top = [...ATTRS].sort((a, b) => attr[b] - attr[a] || ATTRS.indexOf(a) - ATTRS.indexOf(b))[0]
  return [STYLE_ABILITY[style], attr[top] >= 2 ? PATH_ABILITY[top] : 'second']
}
/** Beating a zone's boss opens the next one, once the beacon stands; the beacon also opens the descent. */
export function zoneOpen(m: Mine, z: number): boolean {
  const at = ROUTE.indexOf(z)
  // older saves got further before the zones in between were there
  return at === 0 || (at > 0 && (at === 1 || m.dug.beacon) && ROUTE.slice(at - 1).some((q) => m.raid.won[q] > 0))
}
/** The next zone to beat, or -1 once all are. */
export const nextZone = (m: Mine) => ROUTE.find((z) => !m.raid.won[z]) ?? -1
export const descentOpen = (m: Mine) => m.dug.beacon
/** Zone number, or -1 for the endless descent. */
export function startRaid(m: Mine, zone = FIRST, rank = 1): Run | null {
  const endless = zone < 0
  if (!canRaid(m) || !(endless ? descentOpen(m) : zoneOpen(m, zone) && rankOpen(m, zone, rank))) return null
  const h = readied(m), mix: Mods = { ...mods(m) }
  for (const [f, n] of Object.entries(eatMeal(m)) as [FxId, number][]) mix[f] = (mix[f] ?? 0) + n
  for (const [f, n] of Object.entries(CLASS_FX[h.title] ?? {}) as [FxId, number][]) mix[f] = (mix[f] ?? 0) + n
  if (mix['l-heart']) mix.crush = (mix.crush ?? 0) + Math.floor(level(m, 'forester') / 3) / 100
  if (mix['l-eye']) mix.sentry = 1
  const area = endless ? floorArea(1) : zoneAt(zone, rank), acts = loadout(m)
  return {
    zone, area, endless, rank: endless ? 1 : rank, lack: lackOf(area, h.wards), wards: h.wards, streak: 0, last: 0, tempo: 0, mines: [], fury: 0, triple: 0, phase: 'drop', t: 0, wave: 0, queue: [], spawnT: 0, clearT: -1, endT: -1,
    atk: h.atk, def: h.def, max: h.hp, hp: h.hp, style: h.style, attr: h.attr, title: h.title, mods: mix,
    x: ARENA.hero, swing: 0.5, acts, charge: acts.map((_, i) => (mix.primed ? 1 : 0.5 - 0.2 * i)), auto: false, parryLock: 0,
    shield: 0, frenzy: 0, mark: 0, turret: 0, turretT: 0, took: { hits: 0, big: 0, air: 0, mirror: 0 },
    foes: [], orbs: [], flies: [], boons: {}, offer: [], pot: { cash: 0, gems: 0, static: 0, cores: 0, items: [], trophies: ZONES.map(() => 0) }, kills: 0, parries: 0, nextId: 1, ate: 0, blows: 0, risen: false,
  }
}
const boon = (r: Run, b: BoonId) => r.boons[b] ?? 0
const quirk = (r: Run, q: FxId) => r.mods[q] ?? 0
export const critChance = (r: Run) => Math.min(0.75, 0.05 + 0.01 * r.attr.precision + 0.12 * boon(r, 'keen') + quirk(r, 'crit'))
const blockChance = (r: Run) => Math.min(0.4, 0.01 * r.attr.guard + quirk(r, 'block'))
const near = (r: Run) => [...r.foes].sort((a, b) => a.x - b.x)
/** Waves in the zone, plus the boss. */
export const rounds = (r: Run) => r.area.waves.length + 1

function startWave(r: Run, w: number, ev: RaidEvent[]) {
  r.wave = w; r.phase = 'fight'; r.spawnT = 0.4; r.clearT = -1
  r.shield = Math.max(r.shield, r.max * quirk(r, 'ward'))
  charge(r, quirk(r, 'ready'))
  r.queue = r.area.waves[r.endless ? 0 : w].flatMap(([k, n]) => Array<FoeKind>(n).fill(k))
  // shuffle-free but mixed: alternate kinds so a wave doesn't arrive as one clump of the same thing
  r.queue.sort((a, b) => FOE[a].hp - FOE[b].hp).reverse()
  r.queue = r.queue.filter((_, i) => i % 2 === 0).concat(r.queue.filter((_, i) => i % 2 === 1))
  ev.push({ type: 'wave', wave: w })
}
function spawn(r: Run, kind: FoeKind, x = ARENA.spawn) {
  const d = FOE[kind], s = r.area.scale, hp = Math.round(d.hp * s)
  r.foes.push({ id: r.nextId++, kind, x, hp, max: hp, cd: d.rate * 0.6, stun: 0, burn: 0, burnT: 0, wind: -1, big: BIG.every * 0.6, summoned: 0, hurt: 0, age: 0, song: kind === 'choir' ? -SONG.every * 0.7 : 0, shell: kind === 'lattice' ? SHELL.hits : 0, pods: 1.5, mirror: kind === 'double' ? -MIRROR.every * 0.5 : 0 })
}
/** Heal. With Overgrowth what doesn't fit becomes a shield. */
function heal(r: Run, n: number) {
  const over = r.hp + n - r.max
  r.hp = Math.min(r.max, r.hp + n)
  if (over > 0 && quirk(r, 'overheal')) r.shield = Math.max(r.shield, Math.min(r.max * 0.4, r.shield + over))
}
function roll(r: Run, mult: number, rnd: () => number, force = false) {
  const crit = force || rnd() < critChance(r)
  return { dmg: Math.max(1, Math.round(r.atk * STYLE[r.style].mult * (1 + 0.25 * boon(r, 'sharp') + quirk(r, 'crush') + quirk(r, 'rage') * (1 - r.hp / r.max) + quirk(r, 'soul') * Math.min(30, r.kills)) * mult * (0.85 + rnd() * 0.3) * (crit ? 2 + quirk(r, 'cruel') : 1 - quirk(r, 'soft')))), crit }
}
const charge = (r: Run, n: number) => { if (n) r.charge = r.charge.map((c) => Math.min(1, c + n)) }
/** Its spores keep the Bloom safe, and the Source while it is fresh. */
export const guarded = (r: Run, f: Foe) => (f.kind === 'bloom' || (f.kind === 'source' && f.hp > f.max * 0.66)) && r.foes.some((q) => q.kind === 'spore' && q.hp > 0)
function hit(r: Run, f: Foe, dmg: number, crit: boolean, ev: RaidEvent[]) {
  if (f.hp <= 0) return
  if (crit) charge(r, quirk(r, 'calm'))
  const more = 1 + (f.hp >= f.max ? quirk(r, 'opener') : 0) + (f.kind === r.area.boss ? quirk(r, 'bane') : 0) + (f.hp < f.max / 3 ? quirk(r, 'execute') : 0)
  // the Lattice's shell soaks most of it until it cracks
  const D = FOE[f.kind], shut = (f.shell > 0 ? SHELL.take : 1) * (guarded(r, f) ? PODS.guard : 1) * (D.weak === r.style ? MATCH.weak : D.tough === r.style ? MATCH.tough : 1) * (1 + quirk(r, 'rend') * (f.rent ?? 0))
  if (quirk(r, 'rend')) f.rent = Math.min(8, (f.rent ?? 0) + 1)
  if (f.shell > 0 && (f.shell -= crit ? 3 : 1) <= 0) crack(f, ev)
  const d = Math.max(1, Math.round((dmg * more - FOE[f.kind].armour * Math.sqrt(r.area.scale)) * shut))
  f.hp -= d; f.hurt = 1
  const burn = 0.3 * boon(r, 'burn') + quirk(r, 'burn')
  if (burn) { f.burn += d * burn; f.burnT = 3 }
  const steal = d * (0.006 * r.attr.might + 0.06 * boon(r, 'leech') + quirk(r, 'leech'))
  heal(r, steal)
  ev.push({ type: 'hit', id: f.id, x: f.x, dmg: d, crit, kind: f.kind })
}
function crack(f: Foe, ev: RaidEvent[]) { f.shell = -SHELL.back; f.stun = Math.max(f.stun, 2.5); ev.push({ type: 'shell', x: f.x, up: false }) }
/** Some hits go on to another foe: arcs at full damage, ricochets at half. */
function jump(r: Run, from: Foe, dmg: number, rnd: () => number, ev: RaidEvent[]) {
  if (!quirk(r, 'arc') && !quirk(r, 'ricochet')) return
  const q = rnd(), full = q < quirk(r, 'arc')
  if (!full && q >= quirk(r, 'arc') + quirk(r, 'ricochet')) return
  const to = near(r).find((f) => f !== from && f.hp > 0)
  if (!to) return
  ev.push({ type: 'arc', from: from.x, to: to.x })
  hit(r, to, Math.round(dmg * (full ? 1 : 0.5)), false, ev)
}
/** The hero's attack lands: a mark makes it critical, magic splashes, arcana sometimes arcs to another foe. */
function strike(r: Run, mult: number, rnd: () => number) {
  const force = r.mark > 0
  if (force) r.mark--
  return roll(r, mult, rnd, force)
}
function hurt(r: Run, base: number, rnd: () => number, ev: RaidEvent[], from: number, f?: Foe) {
  if (rnd() < Math.min(0.5, 0.1 * Math.min(3, boon(r, 'dodge')) + quirk(r, 'dodge'))) { ev.push({ type: 'hurt', dmg: 0, blocked: false, dodged: true, from }); return }
  if (rnd() < blockChance(r)) {
    ev.push({ type: 'hurt', dmg: 0, blocked: true, dodged: false, from })
    if (quirk(r, 'l-wall')) { ev.push({ type: 'burst', x: r.x }); for (const o of r.foes) if (o.x - r.x < 45) hit(r, o, r.def * 2, false, ev) }
    return
  }
  let dmg = Math.max(1, Math.round(base * STYLE[r.style].taken * (1 + quirk(r, 'frail')) * (1 + HARM.hurt * r.lack) * (1 - Math.min(0.5, quirk(r, 'sturdy'))) * (30 / (30 + r.def)) * (0.9 + rnd() * 0.2)))
  const soak = Math.min(r.shield, dmg)
  r.shield -= soak; dmg -= soak
  r.hp -= dmg; r.took.hits += dmg
  const spikes = (boon(r, 'thorns') ? 3 + Math.round(r.def / 2) * boon(r, 'thorns') : 0) + Math.round(r.def * quirk(r, 'thorns'))
  if (f && spikes) { f.hp -= spikes; f.hurt = 1 }
  ev.push({ type: 'hurt', dmg: dmg + soak, blocked: false, dodged: false, from })
}
/** After a fall: how close it was, and the one thing that would have helped most. */
export function whyLost(m: Mine, r: Run): [close: string, help: string] {
  const boss = r.foes.find((f) => f.kind === r.area.boss), t = r.took, all = Math.max(1, t.hits + t.air + t.mirror), h = hero(m)
  const close = boss ? `${FOE[r.area.boss].name} had ${Math.max(1, Math.ceil((boss.hp / boss.max) * 100))}% health left.` : r.endless ? '' : `You fell in wave ${r.wave + 1} of ${r.area.waves.length}, before the boss.`
  const short = r.area.harm.filter(([w, n]) => r.wards[w] < n).sort((a, b) => r.wards[a[0]] / a[1] - r.wards[b[0]] / b[1])[0]
  if (short && r.lack > 0.15) return [close, `The place itself wore you down. Get ${WARD_NAME[short[0]].toLowerCase()} ward to ${short[1]}, you have ${Math.floor(r.wards[short[0]])}.`]
  if (t.mirror / all > 0.25) return [close, 'Your own abilities came back at you. Hold them while its mirror is up.']
  if (h.power < r.area.power * 0.9) return [close, `This fight wants about ${r.area.power} power, you have ${Math.round(h.power)}. Upgrade your gear or train first.`]
  if (r.auto) return [close, 'Auto fights weaker and never parries. Try this one yourself.']
  if (t.big / all > 0.35) return [close, 'Its big hits did most of it. Tap Parry when the ring turns white.']
  if (r.area.harm.length || h.hp > h.def * 4) return [close, 'Defence and health would help most. Upgrade your armour.']
  return [close, 'You are strong enough for this one. Use your abilities as soon as they light up.']
}
function award(r: Run, m: Mine, xp: number, ev: RaidEvent[]) {
  xp *= 1 + quirk(r, 'scholar')
  for (const [s, n] of [[r.style, xp], ['defence', xp * 0.4], ['health', xp * HEALTH_SHARE]] as [Stat, number][]) {
    const before = statLevel(m, s)
    m.cxp[s] = Math.min(XP_AT[MAX_LEVEL], m.cxp[s] + n)
    const now = statLevel(m, s)
    if (now > before) ev.push({ type: 'stat', stat: s, level: now })
  }
}
function drop(r: Run, x: number, kind: OrbKind, n: number, ev: RaidEvent[], item?: Item) {
  const o: Orb = { id: r.nextId++, x: Math.max(r.x + 8, Math.min(ARENA.spawn - 8, x)), kind, n, life: kind === 'core' || kind === 'gear' || kind === 'trophy' ? 999 : 8, item }
  r.orbs.push(o); ev.push({ type: 'orb', orb: o })
}
function orbFor(r: Run, x: number, rnd: () => number, ev: RaidEvent[]) {
  const q = rnd(), s = pay(r)
  if (q < 0.1) drop(r, x, 'static', 1, ev)
  else if (q < 0.42) drop(r, x, 'gems', 1 + Math.floor(rnd() * 2), ev)
  else drop(r, x, 'cash', Math.round((40 + rnd() * 80) * s), ev)
}
/** Take an orb: into the run's loot (kept when you win or leave, lost if the hero falls). */
export function grab(r: Run, id: number, ev: RaidEvent[] = []): boolean {
  const o = r.orbs.find((q) => q.id === id)
  if (!o || r.phase === 'lost') return false
  r.orbs = r.orbs.filter((q) => q !== o)
  const more = o.kind === 'cash' || o.kind === 'gems' ? 1 + 0.5 * boon(r, 'greed') + quirk(r, 'greed') : 1
  if (o.item) r.pot.items.push(o.item)
  else if (o.kind === 'trophy') r.pot.trophies[o.n]++
  else r.pot[o.kind === 'cash' ? 'cash' : o.kind === 'gems' ? 'gems' : o.kind === 'static' ? 'static' : 'cores'] += Math.round(o.n * more)
  ev.push({ type: 'grab', orb: o })
  return true
}

/** Fire ability 0 (from the weapon) or 1 (from the strongest path). Power is lower when it fired by itself. */
export function cast(r: Run, i: number, rnd: () => number, ev: RaidEvent[], power = 1): boolean {
  if ((r.phase !== 'fight' && r.phase !== 'boss') || !(r.charge[i] >= 1)) return false
  const a = r.acts[i], p = power * (1 + 0.4 * boon(r, 'over') + quirk(r, 'over')), list = near(r), reach = STYLE[r.style].range
  r.charge[i] = 0
  const to: number[] = []
  const quiet = (f: Foe) => { if (f.song > 0) { f.song = -SONG.every; f.stun = Math.max(f.stun, 1.8); ev.push({ type: 'hush', x: f.x }) } }
  let thrown = false
  const dmgTo = (f: Foe, mult: number) => { if ((f.mirror ?? 0) > 0) { thrown = true; to.push(f.id); return } const s = strike(r, mult * p, rnd); if (f.shell > 2) f.shell -= 2; hit(r, f, s.dmg, s.crit, ev); quiet(f); to.push(f.id) }
  if (a === 'cleave') list.filter((f) => f.x - r.x <= reach + 10).forEach((f) => dmgTo(f, 3))
  else if (a === 'volley') { if (list.length) for (let k = 0; k < 5; k++) dmgTo(list[k % Math.min(list.length, 3)], 1.2) }
  else if (a === 'nova') list.filter((f) => f.x - r.x <= 60).forEach((f) => { dmgTo(f, 2); f.stun = Math.max(f.stun, 1.5) })
  else if (a === 'chain') list.slice(0, 4).forEach((f) => dmgTo(f, 1.8))
  else if (a === 'frenzy') r.frenzy = 5 * p
  else if (a === 'bulwark') r.shield += r.max * 0.33 * p
  else if (a === 'mend') heal(r, r.max * 0.33 * p)
  else if (a === 'mark') r.mark += Math.round(5 * p)
  else if (a === 'turret') { r.turret = 8 * p; r.turretT = 0 }
  else if (a === 'second') heal(r, r.max * 0.2 * p)
  else if (a === 'leap') list.filter((f) => f.x - r.x <= 85).forEach((f) => { dmgTo(f, 2); f.stun = Math.max(f.stun, isBoss(f.kind) ? 0.5 : 1.2) })
  else if (a === 'meteor') { const at = list[0]; if (at) list.filter((f) => Math.abs(f.x - at.x) < 28).forEach((f) => dmgTo(f, 5)) }
  else if (a === 'bash') { const f = list[0]; if (f) { if ((f.mirror ?? 0) > 0) thrown = true; else { hit(r, f, Math.round((r.def * 4 + r.atk * 0.5) * p), false, ev); quiet(f); f.stun = Math.max(f.stun, isBoss(f.kind) ? 1 : 2.5) } to.push(f.id) } }
  else if (a === 'cloud') list.forEach((f) => { if ((f.mirror ?? 0) > 0) thrown = true; else { f.burn += r.atk * STYLE[r.style].mult * 4 * p; f.burnT = 6; quiet(f) } to.push(f.id) })
  else if (a === 'rain') { for (let k = 0; k < 10 && list.length; k++) dmgTo(list[Math.floor(rnd() * list.length)], 0.8) }
  else if (a === 'mine') { const x = Math.min(ARENA.far, r.x + 34); r.mines.push(x); r.fury = p; ev.push({ type: 'layed', x }) }
  if (thrown) { const d = Math.round(r.max * MIRROR.back); r.hp -= d; r.took.mirror += d; ev.push({ type: 'thrown', dmg: d }) }
  if (i === 0 && quirk(r, 'l-twin')) for (const id of to) { const f = r.foes.find((q) => q.id === id); if (f && f.hp > 0 && !thrown) { const s = strike(r, p * (a === 'cleave' ? 3 : a === 'nova' ? 2 : 1.2), rnd); hit(r, f, s.dmg, s.crit, ev) } }
  if (quirk(r, 'l-glass')) for (const f of list.slice(0, 3)) { ev.push({ type: 'arc', from: r.x, to: f.x }); const s = strike(r, 0.9, rnd); hit(r, f, s.dmg, s.crit, ev); quiet(f) }
  if (rnd() < quirk(r, 'echo')) r.charge[i] = 1
  ev.push({ type: 'cast', ability: a, power: p, to })
  return true
}
/** Tap while the boss winds up: in the last part of the wind-up it's a parry (no damage, a counter, the boss reels). */
export function parry(r: Run, rnd: () => number, ev: RaidEvent[]): boolean {
  const b = r.foes.find((f) => f.wind > 0)
  if (!b || r.parryLock > 0) return false
  if (b.wind > BIG.window) { r.parryLock = 0.6; ev.push({ type: 'parry', ok: false, x: b.x }); return false }
  r.tempo = 5; r.triple = 3
  // the Conductor's next one follows at once
  if ((b.chain ?? 0) > 1) { b.chain!--; b.wind = CHAIN.wind } else { b.chain = 0; b.wind = -1; b.big = b.hp < b.max * 0.25 ? BIG.enraged : BIG.every; b.stun = 2; back(b, ev) }
  if (b.shell > 0) crack(b, ev)
  const s = strike(r, 4 * (1 + quirk(r, 'counter')), rnd)
  hit(r, b, s.dmg, true, ev)
  r.parries++
  heal(r, r.max * quirk(r, 'riposte'))
  ev.push({ type: 'parry', ok: true, x: b.x })
  return true
}
/** The Stray springs away after every pounce. */
function back(f: Foe, ev: RaidEvent[]) { if (f.kind === 'hound') { const from = f.x; f.x = Math.min(ARENA.spawn - 10, f.x + 75); ev.push({ type: 'dash', from, to: f.x }) } }
/** The boss is winding up and a tap now would parry. */
export const parryOpen = (r: Run) => r.foes.some((f) => f.wind > 0 && f.wind <= BIG.window)
export const windUp = (r: Run) => r.foes.find((f) => f.wind > 0)

/** Three boons to pick from, leaning toward the hero's paths. */
export function offer(r: Run, rnd: () => number): BoonId[] {
  const pool = BOONS.filter((b) => !(BOON[b].once && boon(r, b)))
  const out: BoonId[] = []
  while (out.length < 3 && pool.length) {
    const w = pool.map((b) => 1 + 0.3 * Math.min(6, BOON[b].attr ? r.attr[BOON[b].attr!] : 0))
    let q = rnd() * w.reduce((s, v) => s + v, 0), i = 0
    while (q > w[i] && i < pool.length - 1) q -= w[i++]
    out.push(pool.splice(i, 1)[0])
  }
  return out
}
export function pickBoon(r: Run, i: number, ev: RaidEvent[] = []): boolean {
  const b = r.offer[i]
  if (r.phase !== 'boon' || !b) return false
  r.boons[b] = boon(r, b) + 1
  if (b === 'tough') { const add = r.max * 0.25; r.max += add; r.hp += add }
  r.offer = []
  next(r, ev)
  return true
}
/** On to the next wave or floor, or the boss. */
function next(r: Run, ev: RaidEvent[]) {
  const w = r.wave + 1, was = r.area.look
  if (r.endless) { r.area = floorArea(w + 1); r.lack = lackOf(r.area, r.wards) }
  if (r.area.look !== was) { for (const o of [...r.orbs]) grab(r, o.id, ev); r.x = ARENA.hero; ev.push({ type: 'deeper', look: r.area.look }) }
  if (r.endless ? r.area.waves.length : w < r.area.waves.length) { startWave(r, w, ev); return }
  r.wave = w; r.phase = 'boss'; r.queue = [r.area.boss]; r.spawnT = 1.2; r.clearT = -1
  ev.push({ type: 'boss' })
}

export function stepRaid(r: Run, m: Mine, dt: number, rnd: () => number, ev: RaidEvent[]) {
  if (r.phase === 'boon') return
  r.t += dt
  if (r.phase === 'won' || r.phase === 'lost') { r.endT += dt; return }
  if (r.phase === 'drop') { if (r.t > 1.4) startWave(r, 0, ev); return }
  // the Static come out of the tear one by one
  r.spawnT -= dt
  if (r.queue.length && r.spawnT <= 0) { spawn(r, r.queue.shift()!); r.spawnT = r.phase === 'boss' ? 0.5 : 1.1 }
  // the hero: regen, buffs, charging abilities
  heal(r, (0.15 * r.attr.vigour + r.max * quirk(r, 'regen')) * dt)
  if (r.lack > 0) { const d = r.max * HARM.drain * r.lack * dt; r.hp -= d; r.took.air += d }
  r.tempo = Math.max(0, r.tempo - dt)
  r.turret = Math.max(0, r.turret - dt); r.frenzy = Math.max(0, r.frenzy - dt); r.parryLock = Math.max(0, r.parryLock - dt)
  for (let i = 0; i < r.acts.length; i++) r.charge[i] = Math.min(1, r.charge[i] + (dt / ABILITY[r.acts[i]].cd) * (1 + 0.35 * boon(r, 'focus') + quirk(r, 'haste')) * (quirk(r, 'l-zero') && r.hp < r.max / 2 ? 2 : 1))
  if (r.auto && !r.foes.some((f) => (f.mirror ?? 0) > 0)) for (let i = 0; i < r.acts.length; i++) {
    const a = r.acts[i], heals = a === 'mend' || a === 'second'
    if (r.charge[i] >= 1 && r.foes.length && (!heals || r.hp < r.max * 0.6)) cast(r, i, rnd, ev, AUTO_POWER)
  }
  const list = near(r), first = list[0], reach = STYLE[r.style].range
  if (first && first.x - r.x > reach && r.x < ARENA.far) r.x = Math.min(ARENA.far, r.x + HERO_SPEED * dt)
  r.swing -= dt * 1.2 ** boon(r, 'quick') * (1 + quirk(r, 'swift') + (r.tempo > 0 ? quirk(r, 'tempo') : 0)) * (r.frenzy > 0 ? 2 : 1)
  if (first && first.x - r.x <= reach && r.swing <= 0) {
    r.swing = STYLE[r.style].rate
    const pierce = !!quirk(r, 'l-sight') && ++r.blows % 5 === 0
    if (pierce) { r.mark = Math.max(r.mark, 1); for (const o of list.slice(1)) { const q = roll(r, 1, rnd, true); hit(r, o, q.dmg, true, ev) } ev.push({ type: 'arc', from: r.x, to: list[list.length - 1].x }) }
    r.streak = r.last === first.id ? Math.min(10, r.streak + 1) : 0; r.last = first.id
    if (rnd() < quirk(r, 'chill')) first.stun = Math.max(first.stun, isBoss(first.kind) ? 0.3 : 0.9)
    const s = strike(r, (1 + quirk(r, 'combo') * r.streak) * (quirk(r, 'l-last') && r.triple-- > 0 ? 3 : 1), rnd), travel = r.style === 'melee' ? 0 : (first.x - r.x) / (r.style === 'ranged' ? 280 : 190)
    ev.push({ type: 'swing', style: r.style, to: first.x, id: first.id, travel })
    if (travel) r.flies.push({ t: travel, to: first.id, dmg: s.dmg, crit: s.crit, splash: r.style === 'magic' })
    else { hit(r, first, s.dmg, s.crit, ev); jump(r, first, s.dmg, rnd, ev) }
  }
  if (r.turret > 0 || quirk(r, 'sentry')) { // the standing one shoots half as often as one that was called
    r.turretT -= dt
    if (first && r.turretT <= 0) { r.turretT = r.turret > 0 || quirk(r, 'l-eye') ? 0.6 : 1.2; const travel = (first.x - r.x) / 320; r.flies.push({ t: travel, to: first.id, dmg: Math.max(1, Math.round(r.atk * 0.5)), crit: false, splash: false }); ev.push({ type: 'turret', to: first.x, travel }) }
  }
  // shots in the air
  r.flies = r.flies.filter((f) => {
    if ((f.t -= dt) > 0) return true
    if (f.to < 0) { const from = r.foes.find((q) => q.id === -f.to); hurt(r, f.dmg, rnd, ev, from?.x ?? r.x + 60, from); return false }
    const t = r.foes.find((q) => q.id === f.to)
    if (!t) return false
    hit(r, t, f.dmg, f.crit, ev)
    jump(r, t, f.dmg, rnd, ev)
    if (f.splash) for (const o of r.foes) if (o !== t && Math.abs(o.x - t.x) < 16) hit(r, o, Math.round(f.dmg * 0.5), false, ev)
    if (r.style === 'magic' && rnd() < 0.02 * r.attr.arcana) { const o = r.foes.find((q) => q !== t && q.hp > 0); if (o) hit(r, o, f.dmg, false, ev) }
    return false
  })
  // charges laid: the first foe to step on one sets it off
  r.mines = r.mines.filter((x) => {
    if (!r.foes.some((f) => f.x <= x + 6)) return true
    ev.push({ type: 'boom', x })
    for (const f of [...r.foes]) if (Math.abs(f.x - x) < 34) { const s = strike(r, 6 * r.fury, rnd); hit(r, f, s.dmg, s.crit, ev) }
    return false
  })
  // the Static
  for (const f of [...r.foes]) {
    const d = FOE[f.kind], dist = f.x - r.x, boss = isBoss(f.kind), enraged = boss && f.hp < f.max * 0.25
    f.age += dt
    f.hurt = Math.max(0, f.hurt - dt * 4)
    if (f.burnT > 0) { const tick = Math.min(f.burn, (f.burn / f.burnT) * dt); f.burn -= tick; f.burnT -= dt; f.hp -= tick }
    if (f.stun > 0) { f.stun -= dt; continue }
    // the shell grows back
    if (f.shell < 0 && (f.shell += dt) >= 0) { f.shell = SHELL.hits; ev.push({ type: 'shell', x: f.x, up: true }) }
    // the song: counts up to zero, then plays
    if (f.kind === 'choir') {
      const was = f.song
      f.song += dt
      if (was <= 0 && f.song > 0) ev.push({ type: 'song', x: f.x })
      if (f.song > 0) { f.hp = Math.min(f.max, f.hp + f.max * SONG.heal * dt); if (f.song >= SONG.sec) f.song = -SONG.every; continue }
    }
    // spores: grown by the Bloom while it rests, and by the Source at first
    if ((f.kind === 'bloom' || (f.kind === 'source' && f.hp > f.max * 0.66)) && (f.pods = (f.pods ?? 0) - dt) <= 0) {
      f.pods = PODS.every
      const have = r.foes.filter((q) => q.kind === 'spore').length
      for (let k = 0; k < PODS.n && have + k < PODS.max; k++) spawn(r, 'spore', Math.max(r.x + 30, f.x - 16 - k * 14))
      ev.push({ type: 'summon', x: f.x })
    }
    // the mirror: counts up to zero, then holds
    if (f.kind === 'double' || (f.kind === 'source' && f.hp <= f.max * 0.66)) {
      const was = f.mirror ?? 0
      f.mirror = was + dt
      if (was <= 0 && f.mirror > 0) ev.push({ type: 'mirror', x: f.x, up: true })
      if (f.mirror >= MIRROR.sec) { f.mirror = -MIRROR.every; ev.push({ type: 'mirror', x: f.x, up: false }) }
    }
    if (f.kind === 'flick' && dist > 34 && f.age > 1.8) { const from = f.x; f.age = 0; f.x = Math.max(r.x + 9, f.x - 42); ev.push({ type: 'blink', from, to: f.x }) }
    if (boss) {
      // help arrives at half health; the Signal calls twice
      const helps: FoeKind[][] = f.kind === 'murmur' ? [['mote', 'mote', 'mote']] : f.kind === 'choir' ? [['tick', 'tick', 'tick', 'tick']] : f.kind === 'lattice' ? [['husk']] : f.kind === 'signal' ? [['flick', 'flick'], ['flick', 'flick', 'wisp']] : f.kind === 'conductor' ? [['cart', 'cart'], ['cart', 'cart', 'cart']] : f.kind === 'double' ? [['page', 'page', 'page']] : f.kind === 'source' ? [['page', 'page'], ['cart', 'cart'], ['husk', 'flick', 'flick']] : []
      if (f.summoned < helps.length && f.hp < f.max * (1 - (f.summoned + 1) / (helps.length + 1))) { r.queue.push(...helps[f.summoned++]); r.spawnT = 0.3; ev.push({ type: 'summon', x: f.x }) }
      if (f.wind > 0) {
        if ((f.wind -= dt) <= 0) { if ((f.chain ?? 0) > 1) { f.chain!--; f.wind = CHAIN.wind } else { f.chain = 0; f.wind = -1; f.big = enraged ? BIG.enraged : BIG.every } const hp = r.hp, before = r.took.hits; hurt(r, (r.max * BIG.share + d.atk * 2 * Math.sqrt(r.area.scale)) * (f.kind === 'conductor' ? 0.7 : 1), rnd, ev, f.x, f); r.took.big += r.took.hits - before; ev.push({ type: 'slam', dmg: Math.round(hp - r.hp), x: f.x }); if (f.wind < 0) back(f, ev) }
        continue
      }
      if (dist <= d.range + 2 && (f.big -= dt) <= 0) { f.wind = BIG.wind; f.chain = f.kind === 'conductor' || (f.kind === 'source' && f.hp <= f.max * 0.66) ? CHAIN.hits : 1; ev.push({ type: 'wind', id: f.id }); continue }
    }
    if (dist > d.range) f.x -= d.speed * dt
    else if ((f.cd -= dt) <= 0) {
      f.cd = d.rate * (enraged ? 0.7 : 1)
      const atk = d.atk * r.area.scale * (f.kind === 'signal' || (f.kind === 'source' && f.hp < f.max * 0.33) ? 1 + RISE * f.age : 1)
      if (f.kind === 'wisp' || f.kind === 'choir') { const travel = dist / 120; r.flies.push({ t: travel, to: -f.id, dmg: atk, crit: false, splash: false }); ev.push({ type: 'shot', from: f.x, travel }) }
      else {
        hurt(r, atk, rnd, ev, f.x, f)
        // a spore bursts on you; a cart bounces off and comes again
        if (f.kind === 'spore') { f.hp = 0; ev.push({ type: 'boom', x: f.x }) } else if (f.kind === 'cart') { f.x = Math.min(ARENA.spawn, f.x + 80); f.stun = Math.max(f.stun, 0.6) }
      }
    }
  }
  // the fallen
  for (const f of r.foes.filter((q) => q.hp <= 0)) {
    r.kills++
    charge(r, quirk(r, 'spree'))
    if (quirk(r, 'l-heart')) heal(r, r.max * 0.05)
    if (quirk(r, 'l-brood')) { ev.push({ type: 'boom', x: f.x }); for (const o of r.foes) if (o !== f && o.hp > 0 && Math.abs(o.x - f.x) < 34) hit(r, o, Math.round(r.atk * STYLE[r.style].mult * 0.8), false, ev) }
    award(r, m, FOE[f.kind].xp * learn(r), ev)
    ev.push({ type: 'die', id: f.id, kind: f.kind, x: f.x })
    if (f.kind === r.area.boss) {
      for (let k = 0; k < 6; k++) orbFor(r, f.x - 30 + k * 10, rnd, ev)
      const z = r.area.look, made = LEGENDS.some((l) => l.boss === z), first = !r.endless && m.raid.rank[z] < r.rank
      if (z !== FIRST) drop(r, f.x, 'core', r.rank, ev)
      if (made && ((!r.endless && !m.raid.won[z]) || rnd() < TROPHY_DROP)) drop(r, f.x + 10, 'trophy', z, ev)
      if (made && rnd() < LEGEND_DROP) { const mine = LEGENDS.map((l, k) => (l.boss === z ? k : -1)).filter((k) => k >= 0); drop(r, f.x + 14, 'gear', 1, ev, newItem(m, LEGEND_BASE + mine[Math.floor(rnd() * mine.length)], LEGENDARY, r.area.lv, rnd)) }
      const luck = GEAR_DROP.bossLuck + quirk(r, 'luck') + RANK.luck * (r.rank - 1)
      // the first win at each rank is sure to be a good one
      for (let k = rnd() < GEAR_DROP.second + quirk(r, 'bounty') ? 2 : 1; k > 0; k--) drop(r, f.x - 12 * k, 'gear', 1, ev, dropItem(m, r.area.lv, luck, rnd, z, first && k === 1 ? (z === FIRST ? 1 : r.rank === RANKS ? 3 : 2) : 0))
    } else if (rnd() < GEAR_DROP.foe) drop(r, f.x, 'gear', 1, ev, dropItem(m, r.area.lv, quirk(r, 'luck'), rnd, r.area.look))
    else if (rnd() < FOE[f.kind].orb) orbFor(r, f.x, rnd, ev)
  }
  r.foes = r.foes.filter((q) => q.hp > 0)
  // orbs: they fade unless grabbed (the magnet pulls them in)
  for (const o of r.orbs) {
    o.life -= dt
    if (boon(r, 'magnet')) { o.x += Math.sign(r.x - o.x) * Math.min(Math.abs(r.x - o.x), 60 * dt); if (Math.abs(o.x - r.x) < 4) grab(r, o.id, ev) }
  }
  r.orbs = r.orbs.filter((o) => o.life > 0)
  if (r.hp <= 0 && quirk(r, 'l-ever') && !r.risen) { r.risen = true; r.hp = r.max * 0.5; for (const f of r.foes) f.stun = Math.max(f.stun, 1.5); ev.push({ type: 'rise' }) }
  if (r.hp <= 0) { r.hp = 0; r.phase = 'lost'; r.endT = 0; r.orbs = []; ev.push({ type: 'lost' }); return }
  if (r.queue.length || r.foes.length) return
  if (r.phase === 'boss' && !r.endless) { for (const o of [...r.orbs]) grab(r, o.id, ev); r.phase = 'won'; r.endT = 0; ev.push({ type: 'won' }); return }
  // a wave is clear: the hero eats if hurt, walks back, then picks a boon
  if (r.clearT < 0) {
    r.clearT = 0
    if (m.meat > 0 && r.hp < r.max * 0.9) { m.meat--; r.ate++; const food = Math.round(r.max * 0.3 * (1 + quirk(r, 'feast'))); heal(r, food); ev.push({ type: 'eat', heal: food }) }
  }
  r.clearT += dt
  if (r.x > ARENA.hero) r.x = Math.max(ARENA.hero, r.x - HERO_SPEED * dt)
  if (r.clearT > 2.2 && r.endless && r.wave % 2 === 0) next(r, ev)
  else if (r.clearT > 2.2) { r.phase = 'boon'; r.offer = offer(r, rnd); ev.push({ type: 'boon' }) }
}

/** Floors of the descent cleared so far in this run. */
export const floorsDone = (r: Run) => (r.phase === 'drop' ? 0 : r.wave + (r.clearT >= 0 ? 1 : 0))
/** The run is over (won, lost, or left): the loot goes home, unless the hero fell. */
export function finish(r: Run, m: Mine): Loot {
  const lost = r.phase === 'lost', won = r.phase === 'won'
  m.raid.runs++
  // rounds reached: 1 for the first wave, rounds(r) for the boss
  if (r.endless) m.raid.depth = Math.max(m.raid.depth, floorsDone(r))
  else m.raid.best[r.zone] = Math.max(m.raid.best[r.zone], r.phase === 'drop' ? 0 : r.wave + 1)
  if (lost) { m.raid.broken = true; return { cash: 0, gems: 0, static: 0, cores: 0, items: [], trophies: ZONES.map(() => 0) } }
  for (const o of [...r.orbs]) grab(r, o.id)
  m.money += r.pot.cash; m.gems += r.pot.gems; m.rare += r.pot.static; m.raid.cores += r.pot.cores
  for (const i of r.pot.items) stow(m, i)
  r.pot.trophies.forEach((n, z) => { m.raid.trophies[z] += n })
  if (won) { m.raid.clears++; m.raid.won[r.zone]++; m.raid.rank[r.zone] = Math.max(m.raid.rank[r.zone], r.rank) }
  return r.pot
}
