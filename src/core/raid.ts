// Raids: the hero drops down the shaft into the cave and fights the Static. Only while playing; the town keeps running.
// A run is waves, a boon to pick after each, then a boss. Part of core/mine.ts (re-exported there).
import type { Mine } from './mine'
import { dropItem, type Item, LEGENDARY, mods, type Mods, newItem, stow, takeBars } from './loot'
import type { FxId } from './tree'
import { ATTRS, hero, HEALTH_SHARE, statLevel, type Attr, type Stat, type Style } from './hero'
import { CLASS_FX, LEGEND_BASE, LEGEND_DROP, LEGENDS, TROPHY_DROP } from './legends'
import { level, MAX_LEVEL, XP_AT } from './skills'

/** Positions along the cave floor: where the hero starts, where the Static come out, how far the hero goes. */
export const ARENA = { hero: 40, spawn: 212, far: 200 }
export type FoeKind = 'mote' | 'shard' | 'wisp' | 'tick' | 'husk' | 'flick' | 'murmur' | 'choir' | 'lattice' | 'signal'
export const BOSSES: FoeKind[] = ['murmur', 'choir', 'lattice', 'signal']
export const isBoss = (k: FoeKind) => BOSSES.includes(k)
export interface FoeDef { name: string; hp: number; atk: number; speed: number; range: number; rate: number; xp: number; orb: number; armour: number }
export const FOE: Record<FoeKind, FoeDef> = {
  mote: { name: 'Mote', hp: 18, atk: 2, speed: 36, range: 9, rate: 1.4, xp: 6, orb: 0.3, armour: 0 },
  shard: { name: 'Shard', hp: 50, atk: 5, speed: 15, range: 11, rate: 1.9, xp: 14, orb: 0.55, armour: 2 },
  wisp: { name: 'Wisp', hp: 24, atk: 4, speed: 24, range: 72, rate: 2.4, xp: 10, orb: 0.4, armour: 0 },
  murmur: { name: 'The Murmur', hp: 420, atk: 6, speed: 10, range: 24, rate: 2.2, xp: 140, orb: 1, armour: 1 },
  tick: { name: 'Tick', hp: 10, atk: 1.5, speed: 58, range: 8, rate: 0.9, xp: 4, orb: 0.2, armour: 0 },
  husk: { name: 'Husk', hp: 85, atk: 9, speed: 11, range: 13, rate: 2.6, xp: 22, orb: 0.7, armour: 4 },
  flick: { name: 'Flick', hp: 34, atk: 6, speed: 22, range: 11, rate: 1.5, xp: 15, orb: 0.45, armour: 0 },
  choir: { name: 'The Choir', hp: 400, atk: 5, speed: 8, range: 60, rate: 1.7, xp: 160, orb: 1, armour: 0 },
  lattice: { name: 'The Lattice', hp: 380, atk: 8, speed: 9, range: 22, rate: 2.4, xp: 180, orb: 1, armour: 3 },
  signal: { name: 'The Signal', hp: 520, atk: 7, speed: 12, range: 26, rate: 1.9, xp: 240, orb: 1, armour: 1 },
}
/** The Choir sings itself well unless an ability lands on it. The Lattice hides in a shell that takes so many hits to crack
 *  (criticals and abilities count for more, a parry breaks it). The Signal gets stronger the longer it lives. */
export const SONG = { every: 11, sec: 4, heal: 0.035 }
export const SHELL = { hits: 14, take: 0.25, back: 11 }
export const RISE = 0.012
/** look: which part of the cave it is fought in. */
export interface Zone { look: number; tip: string; name: string; text: string; power: number; waves: [FoeKind, number][][]; boss: FoeKind; scale: number; lv: number }
export const ZONES: Zone[] = [{
  look: 0, tip: 'Its big hit can be parried.', name: 'The Hollow', text: 'The glowing cave under the town. Static leaks out of a tear in the rock.', power: 35, boss: 'murmur', scale: 1, lv: 1,
  waves: [[['mote', 4]], [['mote', 5], ['shard', 1]], [['mote', 3], ['wisp', 2], ['shard', 1]], [['mote', 4], ['shard', 2], ['wisp', 2]]],
}, {
  look: 1, tip: 'It sings itself well. Land an ability to shut it up.', name: 'The Drowned Relay', text: 'Black water over old machines. Something in there is still sending.', power: 90, boss: 'choir', scale: 4.5, lv: 4,
  waves: [[['tick', 6]], [['tick', 4], ['wisp', 2]], [['tick', 6], ['shard', 2]], [['wisp', 3], ['shard', 2]], [['tick', 8], ['wisp', 2], ['shard', 1]]],
}, {
  look: 2, tip: 'Crack its shell: many hits, criticals, abilities, or one parry.', name: 'The Rust Works', text: 'A factory that never stopped, making nothing anyone remembers.', power: 170, boss: 'lattice', scale: 13, lv: 8,
  waves: [[['mote', 5], ['husk', 1]], [['tick', 6], ['husk', 1]], [['husk', 2], ['wisp', 2]], [['tick', 8], ['shard', 2]], [['husk', 3], ['mote', 4]]],
}, {
  look: 3, tip: 'It grows stronger every second. Be quick.', name: 'The White Floor', text: 'Clean tiles, no dust, no sound. The static was sent from here.', power: 290, boss: 'signal', scale: 32, lv: 13,
  waves: [[['flick', 4]], [['flick', 3], ['wisp', 2]], [['husk', 2], ['flick', 3]], [['tick', 10], ['flick', 2]], [['flick', 5], ['husk', 2]], [['wisp', 4], ['shard', 2], ['flick', 3]]],
}]
/** The endless descent: floor after floor, a boss every BOSS_FLOOR, a boon every second floor. Better loot the deeper. */
export const BOSS_FLOOR = 5
export function floorArea(n: number): Zone {
  // five floors in each part of the cave, with that part's own Static and boss, over and over
  const boss = n % BOSS_FLOOR === 0, look = Math.floor((n - 1) / BOSS_FLOOR) % ZONES.length, w: [FoeKind, number][] = [[(['mote', 'tick', 'mote', 'flick'] as const)[look], 3 + Math.min(3, n % 4)]]
  if (n > 1) w.push([look === 2 ? 'husk' : 'shard', 1 + Math.min(2, Math.floor(n / 9))])
  if (n > 2 && n % 2) w.push(['wisp', 1 + Math.min(2, Math.floor(n / 8))])
  return { look, tip: ZONES[look].tip, name: 'The descent', text: '', power: Math.round(32 * (0.85 * 1.2 ** (n - 1)) ** 0.45), waves: boss ? [] : [w], boss: ZONES[look].boss, scale: 0.85 * 1.2 ** (n - 1), lv: 1 + Math.floor(n / 3) }
}
/** XP and cash grow slower than the foes do. */
const pay = (r: Run) => r.area.scale ** 0.75
/** The boss's big hit: every few seconds it winds up; tap in the last part of the wind-up to parry. */
export const BIG = { every: 7, wind: 1.5, window: 0.55, share: 0.3, enraged: 5 }
/** How each weapon style fights: reach, seconds between attacks, damage, and damage taken (melee stands braced in front). */
export const STYLE: Record<Style, { range: number; rate: number; mult: number; taken: number }> = {
  melee: { range: 15, rate: 1.0, mult: 1.3, taken: 0.55 }, ranged: { range: 130, rate: 1.15, mult: 1, taken: 1 }, magic: { range: 95, rate: 1.35, mult: 1.15, taken: 1 },
}
export const HERO_SPEED = 30
/** Abilities left to themselves fire as soon as they're ready, but this much weaker. */
export const AUTO_POWER = 0.6

export type Ability = 'cleave' | 'volley' | 'nova' | 'frenzy' | 'chain' | 'bulwark' | 'mend' | 'mark' | 'turret' | 'second'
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
}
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
export const GEAR_DROP = { foe: 0.045, second: 0.4, bossLuck: 0.8 }
export interface Foe { id: number; kind: FoeKind; x: number; hp: number; max: number; cd: number; stun: number; burn: number; burnT: number; wind: number; big: number; summoned: number; hurt: number; age: number; song: number; shell: number }
export interface Orb { id: number; x: number; kind: OrbKind; n: number; life: number; item?: Item }
interface Fly { t: number; to: number; dmg: number; crit: boolean; splash: boolean }
export interface Loot { cash: number; gems: number; static: number; cores: number; items: Item[]; trophies: number[] }
export type Phase = 'drop' | 'fight' | 'boon' | 'boss' | 'won' | 'lost'

export interface Run {
  zone: number; area: Zone; endless: boolean; phase: Phase; t: number; wave: number; queue: FoeKind[]; spawnT: number; clearT: number; endT: number
  atk: number; def: number; max: number; hp: number; style: Style; attr: Record<Attr, number>; title: string; mods: Mods
  x: number; swing: number; acts: [Ability, Ability]; charge: [number, number]; auto: boolean; parryLock: number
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
  | { type: 'summon'; x: number } | { type: 'won' } | { type: 'lost' } | { type: 'stat'; stat: Stat; level: number }

// ---------------------------------------------------------------- saved between runs
/** best and won are per zone (rounds reached, bosses beaten); clears is every boss win; depth is the deepest floor cleared. */
export interface RaidSave { cores: number; broken: boolean; clears: number; runs: number; best: number[]; won: number[]; depth: number; trophies: number[] }
export const newRaidSave = (): RaidSave => ({ cores: 0, broken: false, clears: 0, runs: 0, best: ZONES.map(() => 0), won: ZONES.map(() => 0), depth: 0, trophies: ZONES.map(() => 0) })
export function loadRaidSave(r: unknown): RaidSave {
  const o = (r && typeof r === 'object' ? r : {}) as Record<string, unknown>, n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)
  // one number each while there was only the first zone
  const each = (v: unknown, old: unknown) => ZONES.map((_, i) => n(Array.isArray(v) ? v[i] : i ? 0 : old))
  return { cores: n(o.cores), broken: o.broken === true, clears: n(o.clears), runs: n(o.runs), depth: n(o.depth), trophies: each(o.trophies, 0), won: each(o.won, o.clears), best: each(o.best, o.best).map((b, i) => Math.min(b, ZONES[i].waves.length + 1)) }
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
export function abilities(style: Style, attr: Record<Attr, number>): [Ability, Ability] {
  const top = [...ATTRS].sort((a, b) => attr[b] - attr[a] || ATTRS.indexOf(a) - ATTRS.indexOf(b))[0]
  return [STYLE_ABILITY[style], attr[top] >= 2 ? PATH_ABILITY[top] : 'second']
}
/** Beating a zone's boss opens the next one, once the beacon stands; the beacon also opens the descent. */
export const zoneOpen = (m: Mine, z: number) => !!ZONES[z] && (z === 0 || (m.dug.beacon && m.raid.won[z - 1] > 0))
export const descentOpen = (m: Mine) => m.dug.beacon
/** Zone number, or -1 for the endless descent. */
export function startRaid(m: Mine, zone = 0): Run | null {
  const endless = zone < 0
  if (!canRaid(m) || !(endless ? descentOpen(m) : zoneOpen(m, zone))) return null
  const h = hero(m), mix: Mods = { ...mods(m) }
  for (const [f, n] of Object.entries(CLASS_FX[h.title] ?? {}) as [FxId, number][]) mix[f] = (mix[f] ?? 0) + n
  if (mix['l-heart']) mix.crush = (mix.crush ?? 0) + Math.floor(level(m, 'forester') / 3) / 100
  if (mix['l-eye']) mix.sentry = 1
  return {
    zone, area: endless ? floorArea(1) : ZONES[zone], endless, phase: 'drop', t: 0, wave: 0, queue: [], spawnT: 0, clearT: -1, endT: -1,
    atk: h.atk, def: h.def, max: h.hp, hp: h.hp, style: h.style, attr: h.attr, title: h.title, mods: mix,
    x: ARENA.hero, swing: 0.5, acts: abilities(h.style, h.attr), charge: mix.primed ? [1, 1] : [0.5, 0.3], auto: false, parryLock: 0,
    shield: 0, frenzy: 0, mark: 0, turret: 0, turretT: 0,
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
  r.queue = r.area.waves[r.endless ? 0 : w].flatMap(([k, n]) => Array<FoeKind>(n).fill(k))
  // shuffle-free but mixed: alternate kinds so a wave doesn't arrive as one clump of the same thing
  r.queue.sort((a, b) => FOE[a].hp - FOE[b].hp).reverse()
  r.queue = r.queue.filter((_, i) => i % 2 === 0).concat(r.queue.filter((_, i) => i % 2 === 1))
  ev.push({ type: 'wave', wave: w })
}
function spawn(r: Run, kind: FoeKind, x = ARENA.spawn) {
  const d = FOE[kind], s = r.area.scale, hp = Math.round(d.hp * s)
  r.foes.push({ id: r.nextId++, kind, x, hp, max: hp, cd: d.rate * 0.6, stun: 0, burn: 0, burnT: 0, wind: -1, big: BIG.every * 0.6, summoned: 0, hurt: 0, age: 0, song: kind === 'choir' ? -SONG.every * 0.7 : 0, shell: kind === 'lattice' ? SHELL.hits : 0 })
}
/** Heal. With Overgrowth what doesn't fit becomes a shield. */
function heal(r: Run, n: number) {
  const over = r.hp + n - r.max
  r.hp = Math.min(r.max, r.hp + n)
  if (over > 0 && quirk(r, 'overheal')) r.shield = Math.max(r.shield, Math.min(r.max * 0.4, r.shield + over))
}
function roll(r: Run, mult: number, rnd: () => number, force = false) {
  const crit = force || rnd() < critChance(r)
  return { dmg: Math.max(1, Math.round(r.atk * STYLE[r.style].mult * (1 + 0.25 * boon(r, 'sharp') + quirk(r, 'crush')) * mult * (0.85 + rnd() * 0.3) * (crit ? 2 + quirk(r, 'cruel') : 1 - quirk(r, 'soft')))), crit }
}
const charge = (r: Run, n: number) => { if (n) for (const i of [0, 1] as const) r.charge[i] = Math.min(1, r.charge[i] + n) }
function hit(r: Run, f: Foe, dmg: number, crit: boolean, ev: RaidEvent[]) {
  if (f.hp <= 0) return
  if (crit) charge(r, quirk(r, 'calm'))
  const more = 1 + (f.hp >= f.max ? quirk(r, 'opener') : 0) + (f.kind === r.area.boss ? quirk(r, 'bane') : 0) + (f.hp < f.max / 3 ? quirk(r, 'execute') : 0)
  // the Lattice's shell soaks most of it until it cracks
  const shut = f.shell > 0 ? SHELL.take : 1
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
  let dmg = Math.max(1, Math.round(base * STYLE[r.style].taken * (1 + quirk(r, 'frail')) * (1 - Math.min(0.5, quirk(r, 'sturdy'))) * (30 / (30 + r.def)) * (0.9 + rnd() * 0.2)))
  const soak = Math.min(r.shield, dmg)
  r.shield -= soak; dmg -= soak
  r.hp -= dmg
  const spikes = (boon(r, 'thorns') ? 3 + Math.round(r.def / 2) * boon(r, 'thorns') : 0) + Math.round(r.def * quirk(r, 'thorns'))
  if (f && spikes) { f.hp -= spikes; f.hurt = 1 }
  ev.push({ type: 'hurt', dmg: dmg + soak, blocked: false, dodged: false, from })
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
export function cast(r: Run, i: 0 | 1, rnd: () => number, ev: RaidEvent[], power = 1): boolean {
  if ((r.phase !== 'fight' && r.phase !== 'boss') || r.charge[i] < 1) return false
  const a = r.acts[i], p = power * (1 + 0.4 * boon(r, 'over') + quirk(r, 'over')), list = near(r), reach = STYLE[r.style].range
  r.charge[i] = 0
  const to: number[] = []
  const quiet = (f: Foe) => { if (f.song > 0) { f.song = -SONG.every; f.stun = Math.max(f.stun, 1.8); ev.push({ type: 'hush', x: f.x }) } }
  const dmgTo = (f: Foe, mult: number) => { const s = strike(r, mult * p, rnd); if (f.shell > 2) f.shell -= 2; hit(r, f, s.dmg, s.crit, ev); quiet(f); to.push(f.id) }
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
  b.wind = -1; b.big = b.hp < b.max * 0.25 ? BIG.enraged : BIG.every; b.stun = 2
  if (b.shell > 0) crack(b, ev)
  const s = strike(r, 4 * (1 + quirk(r, 'counter')), rnd)
  hit(r, b, s.dmg, true, ev)
  r.parries++
  heal(r, r.max * quirk(r, 'riposte'))
  ev.push({ type: 'parry', ok: true, x: b.x })
  return true
}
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
  if (r.endless) r.area = floorArea(w + 1)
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
  r.turret = Math.max(0, r.turret - dt); r.frenzy = Math.max(0, r.frenzy - dt); r.parryLock = Math.max(0, r.parryLock - dt)
  for (const i of [0, 1] as const) r.charge[i] = Math.min(1, r.charge[i] + (dt / ABILITY[r.acts[i]].cd) * (1 + 0.35 * boon(r, 'focus') + quirk(r, 'haste')))
  if (r.auto) for (const i of [0, 1] as const) {
    const a = r.acts[i], heals = a === 'mend' || a === 'second'
    if (r.charge[i] >= 1 && r.foes.length && (!heals || r.hp < r.max * 0.6)) cast(r, i, rnd, ev, AUTO_POWER)
  }
  const list = near(r), first = list[0], reach = STYLE[r.style].range
  if (first && first.x - r.x > reach && r.x < ARENA.far) r.x = Math.min(ARENA.far, r.x + HERO_SPEED * dt)
  r.swing -= dt * 1.2 ** boon(r, 'quick') * (1 + quirk(r, 'swift')) * (r.frenzy > 0 ? 2 : 1)
  if (first && first.x - r.x <= reach && r.swing <= 0) {
    r.swing = STYLE[r.style].rate
    const pierce = !!quirk(r, 'l-sight') && ++r.blows % 5 === 0
    if (pierce) { r.mark = Math.max(r.mark, 1); for (const o of list.slice(1)) { const q = roll(r, 1, rnd, true); hit(r, o, q.dmg, true, ev) } ev.push({ type: 'arc', from: r.x, to: list[list.length - 1].x }) }
    const s = strike(r, 1, rnd), travel = r.style === 'melee' ? 0 : (first.x - r.x) / (r.style === 'ranged' ? 280 : 190)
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
  // the Static
  for (const f of r.foes) {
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
    if (f.kind === 'flick' && dist > 34 && f.age > 1.8) { const from = f.x; f.age = 0; f.x = Math.max(r.x + 9, f.x - 42); ev.push({ type: 'blink', from, to: f.x }) }
    if (boss) {
      // help arrives at half health; the Signal calls twice
      const helps: FoeKind[][] = f.kind === 'murmur' ? [['mote', 'mote', 'mote']] : f.kind === 'choir' ? [['tick', 'tick', 'tick', 'tick']] : f.kind === 'lattice' ? [['husk']] : [['flick', 'flick'], ['flick', 'flick', 'wisp']]
      if (f.summoned < helps.length && f.hp < f.max * (1 - (f.summoned + 1) / (helps.length + 1))) { r.queue.push(...helps[f.summoned++]); r.spawnT = 0.3; ev.push({ type: 'summon', x: f.x }) }
      if (f.wind > 0) {
        if ((f.wind -= dt) <= 0) { f.wind = -1; f.big = enraged ? BIG.enraged : BIG.every; const hp = r.hp; hurt(r, r.max * BIG.share + d.atk * 2 * Math.sqrt(r.area.scale), rnd, ev, f.x, f); ev.push({ type: 'slam', dmg: Math.round(hp - r.hp), x: f.x }) }
        continue
      }
      if (dist <= d.range + 2 && (f.big -= dt) <= 0) { f.wind = BIG.wind; ev.push({ type: 'wind', id: f.id }); continue }
    }
    if (dist > d.range) f.x -= d.speed * dt
    else if ((f.cd -= dt) <= 0) {
      f.cd = d.rate * (enraged ? 0.7 : 1)
      const atk = d.atk * r.area.scale * (f.kind === 'signal' ? 1 + RISE * f.age : 1)
      if (f.kind === 'wisp' || f.kind === 'choir') { const travel = dist / 120; r.flies.push({ t: travel, to: -f.id, dmg: atk, crit: false, splash: false }); ev.push({ type: 'shot', from: f.x, travel }) }
      else hurt(r, atk, rnd, ev, f.x, f)
    }
  }
  // the fallen
  for (const f of r.foes.filter((q) => q.hp <= 0)) {
    r.kills++
    charge(r, quirk(r, 'spree'))
    if (quirk(r, 'l-heart')) heal(r, r.max * 0.05)
    award(r, m, FOE[f.kind].xp * pay(r), ev)
    ev.push({ type: 'die', id: f.id, kind: f.kind, x: f.x })
    if (f.kind === r.area.boss) {
      for (let k = 0; k < 6; k++) orbFor(r, f.x - 30 + k * 10, rnd, ev)
      drop(r, f.x, 'core', 1, ev)
      const z = r.area.look
      if ((!r.endless && !m.raid.won[z]) || rnd() < TROPHY_DROP) drop(r, f.x + 10, 'trophy', z, ev)
      if (rnd() < LEGEND_DROP) { const mine = LEGENDS.map((l, k) => (l.boss === z ? k : -1)).filter((k) => k >= 0); drop(r, f.x + 14, 'gear', 1, ev, newItem(m, LEGEND_BASE + mine[Math.floor(rnd() * mine.length)], LEGENDARY, r.area.lv, rnd)) }
      const luck = GEAR_DROP.bossLuck + quirk(r, 'luck')
      for (let k = rnd() < GEAR_DROP.second ? 2 : 1; k > 0; k--) drop(r, f.x - 12 * k, 'gear', 1, ev, dropItem(m, r.area.lv, luck, rnd))
    } else if (rnd() < GEAR_DROP.foe) drop(r, f.x, 'gear', 1, ev, dropItem(m, r.area.lv, quirk(r, 'luck'), rnd))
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
  if (won) { m.raid.clears++; m.raid.won[r.zone]++ }
  return r.pot
}
