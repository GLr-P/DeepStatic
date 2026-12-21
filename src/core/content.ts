// Every number and data table in the game. Pure data plus small apply functions; no DOM, no Three.js.

export type Tag = 'kinetic' | 'heat' | 'growth' | 'arc' | 'swarm' | 'void'
export const TAG_LIST: Tag[] = ['kinetic', 'heat', 'growth', 'arc', 'swarm', 'void']
export const TAGS: Record<Tag, { name: string; css: string; neon: [number, number, number] }> = {
  kinetic: { name: 'Kinetic', css: '#ffd23a', neon: [2.2, 1.7, 0.25] },
  heat: { name: 'Heat', css: '#ff8a2a', neon: [2.4, 0.8, 0.15] },
  growth: { name: 'Growth', css: '#5cff7a', neon: [0.45, 2.2, 0.6] },
  arc: { name: 'Arc', css: '#38e8ff', neon: [0.25, 1.6, 2.2] },
  swarm: { name: 'Swarm', css: '#ff4fd8', neon: [2.2, 0.35, 1.8] },
  void: { name: 'Void', css: '#a27bff', neon: [1.1, 0.45, 2.4] },
}

export type Rarity = 'common' | 'rare' | 'epic' | 'fused'
export const RARITY: Record<Rarity | 'relic', { name: string; css: string; weight: number }> = {
  common: { name: 'Common', css: '#c9ccd2', weight: 60 },
  rare: { name: 'Rare', css: '#38e8ff', weight: 28 },
  epic: { name: 'Epic', css: '#c77dff', weight: 9 },
  fused: { name: 'Fusion', css: '#ffd23a', weight: 45 },
  relic: { name: 'Relic', css: '#ff5a5a', weight: 0 },
}

// ------------------------------------------------------------------ resources and stations

export type Res = 'ore' | 'wood' | 'bars' | 'parts'
export const RES: Record<Res, { name: string; css: string }> = {
  ore: { name: 'Ore', css: '#ffd23a' },
  wood: { name: 'Wood', css: '#5cff7a' },
  bars: { name: 'Bars', css: '#ff8a2a' },
  parts: { name: 'Parts', css: '#38e8ff' },
}
export const RES_LIST: Res[] = ['ore', 'wood', 'bars', 'parts']

export type StationId = 'mine' | 'drill' | 'forestry' | 'smelter' | 'workshop' | 'market'
export interface StationDef {
  id: StationId
  name: string
  tag: Tag
  text: string
  /** Cost of the first purchase, then x growth per level. */
  base: number
  growth: number
  /** Level at the start of a cycle. */
  start: number
}
export const STATIONS: StationDef[] = [
  { id: 'mine', name: 'Mine', tag: 'kinetic', text: 'Hauls ore up the shaft.', base: 8, growth: 1.45, start: 1 },
  { id: 'drill', name: 'Drill', tag: 'kinetic', text: 'Digs deeper. Every 100 m: richer ore and a Core pick.', base: 20, growth: 1.6, start: 1 },
  { id: 'forestry', name: 'Forestry', tag: 'growth', text: 'Grows and cuts wood.', base: 40, growth: 1.45, start: 0 },
  { id: 'smelter', name: 'Smelter', tag: 'heat', text: 'Melts 3 ore into a bar worth 5.', base: 120, growth: 1.47, start: 0 },
  { id: 'workshop', name: 'Workshop', tag: 'arc', text: 'Crafts parts from 2 bars + 3 wood.', base: 900, growth: 1.5, start: 0 },
  { id: 'market', name: 'Market', tag: 'void', text: 'Better prices for everything you sell.', base: 300, growth: 2.0, start: 0 },
]
export const STATION_IDS = STATIONS.map((s) => s.id)
export const stationDef = (id: StationId) => STATIONS.find((s) => s.id === id)!
/** Price of the next level when the station is at `level`. */
export const stationCost = (id: StationId, level: number) => {
  const d = stationDef(id)
  return d.base * d.growth ** Math.max(0, level - d.start)
}

export const STRATUM_M = 100
export const COLLAPSE_DEPTH = 500
/** Ore grade: value of ore, bars and parts per stratum. */
export const grade = (st: number) => 1.2 ** st
/** Rock hardness: the drill slows per stratum. */
export const hardness = (st: number) => 1.7 ** st
export const STRATA = ['Topsoil', 'Rebar Layer', 'Old Metro', 'Concrete Sea', 'Static Seam', 'Ferro Deep', 'The Choir', 'Black Glass', 'Core Static', 'Null Mantle']
export const stratumName = (st: number) => STRATA[st] ?? `Abyss ${st - STRATA.length + 1}`

// ------------------------------------------------------------------ stats

export interface Stats {
  oreRate: number
  drillSpeed: number
  woodRate: number
  smeltRate: number
  orePerBar: number
  craftRate: number
  oreValue: number
  woodValue: number
  barValue: number
  partValue: number
  sellMult: number
  offlineMult: number
  offlineCap: number
  choices: number
  rerolls: number
  shardMult: number
  raidReward: number
  // stacking percentages (added together, then applied once)
  orePct: number
  drillPct: number
  woodPct: number
  smeltPct: number
  craftPct: number
  allPct: number
  sellPct: number
  // raids
  dmg: number
  fireRate: number
  turrets: number
  hull: number
  regen: number
  range: number
  crit: number
  critMult: number
  burn: number
  chain: number
  slow: number
  drones: number
  droneDmg: number
  rift: number
  dmgPct: number
  revive: number
}

export function baseStats(): Stats {
  return {
    oreRate: 1.2, drillSpeed: 0.7, woodRate: 1.0, smeltRate: 0.25, orePerBar: 3, craftRate: 0.08,
    oreValue: 1, woodValue: 1.2, barValue: 5, partValue: 30, sellMult: 1, offlineMult: 0.5, offlineCap: 8 * 3600,
    choices: 3, rerolls: 1, shardMult: 1, raidReward: 1,
    orePct: 0, drillPct: 0, woodPct: 0, smeltPct: 0, craftPct: 0, allPct: 0, sellPct: 0,
    dmg: 8, fireRate: 1.5, turrets: 2, hull: 150, regen: 3, range: 16, crit: 0.05, critMult: 2, burn: 0, chain: 0,
    slow: 0, drones: 0, droneDmg: 4, rift: 0, dmgPct: 0, revive: 0,
  }
}

/** What a Core sees when it applies: lets effects scale with the state of the cycle. */
export interface Ctx {
  st: number
  minutes: number
  counts: Record<Tag, number>
  levels: Record<StationId, number>
}

// ------------------------------------------------------------------ Cores

export interface CoreDef {
  id: string
  name: string
  tags: Tag[]
  rarity: Rarity
  text: string
  apply: (s: Stats, c: Ctx) => void
  /** Fusions: both Cores must be owned. */
  needs?: [string, string]
}

export const CORES: CoreDef[] = [
  // Kinetic: the mine and the drill
  { id: 'hammer_drill', name: 'Hammer Drill', tags: ['kinetic'], rarity: 'common', text: 'Drill speed +25%.', apply: (s) => { s.drillPct += 0.25 } },
  { id: 'rich_seam', name: 'Rich Seam', tags: ['kinetic'], rarity: 'common', text: 'Ore output +30%.', apply: (s) => { s.orePct += 0.3 } },
  { id: 'deep_charge', name: 'Deep Charge', tags: ['kinetic'], rarity: 'rare', text: 'Ore value +6% per stratum reached.', apply: (s, c) => { s.oreValue *= 1 + 0.06 * c.st } },
  { id: 'rail_rounds', name: 'Rail Rounds', tags: ['kinetic'], rarity: 'rare', text: 'Raids: +15% crit chance, crits x3.', apply: (s) => { s.crit += 0.15; s.critMult = Math.max(s.critMult, 3) } },
  { id: 'pile_driver', name: 'Pile Driver', tags: ['kinetic'], rarity: 'epic', text: 'Drill speed x1.7, ore output -15%.', apply: (s) => { s.drillSpeed *= 1.7; s.oreRate *= 0.85 } },
  // Heat: the smelter
  { id: 'blast_furnace', name: 'Blast Furnace', tags: ['heat'], rarity: 'common', text: 'Smelting speed +30%.', apply: (s) => { s.smeltPct += 0.3 } },
  { id: 'slag_recovery', name: 'Slag Recovery', tags: ['heat'], rarity: 'common', text: 'Bars are worth +25%.', apply: (s) => { s.barValue *= 1.25 } },
  { id: 'thermite', name: 'Thermite Rounds', tags: ['heat'], rarity: 'common', text: 'Raids: hits set enemies on fire.', apply: (s) => { s.burn += 0.5 } },
  { id: 'crucible', name: 'Lean Crucible', tags: ['heat'], rarity: 'rare', text: 'Bars need 2.4 ore instead of 3.', apply: (s) => { s.orePerBar = Math.min(s.orePerBar, 2.4) } },
  { id: 'forge_heart', name: 'Forge Heart', tags: ['heat'], rarity: 'epic', text: 'Bars worth x1.7, smelting -15%.', apply: (s) => { s.barValue *= 1.7; s.smeltRate *= 0.85 } },
  // Growth: forestry and compounding idle
  { id: 'fast_growth', name: 'Fast Growth', tags: ['growth'], rarity: 'common', text: 'Wood output +35%.', apply: (s) => { s.woodPct += 0.35 } },
  { id: 'hardwood', name: 'Hardwood', tags: ['growth'], rarity: 'common', text: 'Wood is worth +50%.', apply: (s) => { s.woodValue *= 1.5 } },
  { id: 'bramble', name: 'Bramble Wall', tags: ['growth'], rarity: 'common', text: 'Raids: enemies are slowed 30%.', apply: (s) => { s.slow = Math.max(s.slow, 0.3) } },
  { id: 'compost', name: 'Compost', tags: ['growth'], rarity: 'rare', text: 'All output +1.5% per minute this cycle (max +90%).', apply: (s, c) => { s.allPct += Math.min(0.9, 0.015 * c.minutes) } },
  { id: 'canopy', name: 'Canopy', tags: ['growth'], rarity: 'epic', text: 'All output +1% per Forestry level.', apply: (s, c) => { s.allPct += 0.01 * c.levels.forestry } },
  // Arc: the workshop
  { id: 'coil_lathe', name: 'Coil Lathe', tags: ['arc'], rarity: 'common', text: 'Crafting speed +35%.', apply: (s) => { s.craftPct += 0.35 } },
  { id: 'precision', name: 'Precision Tools', tags: ['arc'], rarity: 'common', text: 'Parts are worth +30%.', apply: (s) => { s.partValue *= 1.3 } },
  { id: 'chain_coil', name: 'Chain Coil', tags: ['arc'], rarity: 'common', text: 'Raids: shots chain to 2 more enemies.', apply: (s) => { s.chain += 2 } },
  { id: 'conduit', name: 'Conduit', tags: ['arc'], rarity: 'rare', text: 'Every station +12%.', apply: (s) => { s.allPct += 0.12 } },
  { id: 'tesla_grid', name: 'Tesla Grid', tags: ['arc'], rarity: 'epic', text: 'Every station +5% per Arc Core.', apply: (s, c) => { s.allPct += 0.05 * c.counts.arc } },
  // Swarm: drones, raids and logistics
  { id: 'drone_bay', name: 'Drone Bay', tags: ['swarm'], rarity: 'common', text: '+1 drone. Each drone: all output +4%.', apply: (s) => { s.drones += 1 } },
  { id: 'haulers', name: 'Hauler Drones', tags: ['swarm'], rarity: 'common', text: 'Ore and wood +20%.', apply: (s) => { s.orePct += 0.2; s.woodPct += 0.2 } },
  { id: 'logistics', name: 'Swarm Logistics', tags: ['swarm'], rarity: 'rare', text: 'Smelting and crafting +25%.', apply: (s) => { s.smeltPct += 0.25; s.craftPct += 0.25 } },
  { id: 'hive_mind', name: 'Hive Mind', tags: ['swarm'], rarity: 'rare', text: 'Raids: drones deal double damage.', apply: (s) => { s.droneDmg *= 2 } },
  { id: 'broodmother', name: 'Broodmother', tags: ['swarm'], rarity: 'epic', text: '+3 drones.', apply: (s) => { s.drones += 3 } },
  // Void: the market and gambling
  { id: 'arbitrage', name: 'Arbitrage', tags: ['void'], rarity: 'common', text: 'Sell prices +18%.', apply: (s) => { s.sellPct += 0.18 } },
  { id: 'siphon', name: 'Siphon', tags: ['void'], rarity: 'common', text: 'Offline earnings +50%.', apply: (s) => { s.offlineMult += 0.25 } },
  { id: 'rift', name: 'Rift Maw', tags: ['void'], rarity: 'common', text: 'Raids: a rift eats the weakest enemy every 5 s.', apply: (s) => { s.rift += 1 } },
  { id: 'black_market', name: 'Black Market', tags: ['void'], rarity: 'rare', text: 'Sell prices +7% per Void Core.', apply: (s, c) => { s.sellPct += 0.07 * c.counts.void } },
  { id: 'probability', name: 'Probability Engine', tags: ['void'], rarity: 'rare', text: '+1 reroll and +1 choice per pick.', apply: (s) => { s.rerolls += 1; s.choices += 1 } },
  { id: 'singularity', name: 'Singularity', tags: ['void'], rarity: 'epic', text: 'Sell prices x1.5, ore output -20%.', apply: (s) => { s.sellMult *= 1.5; s.oreRate *= 0.8 } },
  // Fusions
  { id: 'plasma_forge', name: 'Plasma Forge', tags: ['heat', 'arc'], rarity: 'fused', needs: ['blast_furnace', 'coil_lathe'], text: 'Smelting and crafting +60%.', apply: (s) => { s.smeltPct += 0.6; s.craftPct += 0.6 } },
  { id: 'deep_root', name: 'Deep Root', tags: ['growth', 'kinetic'], rarity: 'fused', needs: ['fast_growth', 'rich_seam'], text: 'Ore and wood +60%.', apply: (s) => { s.orePct += 0.6; s.woodPct += 0.6 } },
  { id: 'storm_drill', name: 'Storm Drill', tags: ['arc', 'kinetic'], rarity: 'fused', needs: ['hammer_drill', 'conduit'], text: 'Drill speed +80%.', apply: (s) => { s.drillPct += 0.8 } },
  { id: 'void_forge', name: 'Void Forge', tags: ['void', 'heat'], rarity: 'fused', needs: ['arbitrage', 'slag_recovery'], text: 'Bars and parts worth x1.5.', apply: (s) => { s.barValue *= 1.5; s.partValue *= 1.5 } },
  { id: 'overgrowth', name: 'Overgrowth', tags: ['growth', 'swarm'], rarity: 'fused', needs: ['fast_growth', 'drone_bay'], text: '+2 drones, wood x1.5.', apply: (s) => { s.drones += 2; s.woodRate *= 1.5 } },
  { id: 'event_horizon', name: 'Event Horizon', tags: ['void', 'swarm'], rarity: 'fused', needs: ['rift', 'drone_bay'], text: 'Raid rewards x2, rifts twice as often.', apply: (s) => { s.raidReward *= 2; s.rift += 1 } },
]
export const coreDef = (id: string) => CORES.find((c) => c.id === id)

export const SYNERGY: Record<Tag, { at: number; text: string; apply: (s: Stats, c: Ctx) => void }[]> = {
  kinetic: [
    { at: 2, text: 'Drill speed +20%', apply: (s) => { s.drillPct += 0.2 } },
    { at: 4, text: 'Ore output +40%', apply: (s) => { s.orePct += 0.4 } },
    { at: 6, text: 'Ore value x1.6', apply: (s) => { s.oreValue *= 1.6 } },
  ],
  heat: [
    { at: 2, text: 'Smelting +25%', apply: (s) => { s.smeltPct += 0.25 } },
    { at: 4, text: 'Bars worth +40%', apply: (s) => { s.barValue *= 1.4 } },
    { at: 6, text: 'Bars need 0.5 less ore, smelting +50%', apply: (s) => { s.orePerBar -= 0.5; s.smeltPct += 0.5 } },
  ],
  growth: [
    { at: 2, text: 'Wood +30%', apply: (s) => { s.woodPct += 0.3 } },
    { at: 4, text: 'All output +15%', apply: (s) => { s.allPct += 0.15 } },
    { at: 6, text: 'All output +40%', apply: (s) => { s.allPct += 0.4 } },
  ],
  arc: [
    { at: 2, text: 'Crafting +25%', apply: (s) => { s.craftPct += 0.25 } },
    { at: 4, text: 'Parts worth +50%', apply: (s) => { s.partValue *= 1.5 } },
    { at: 6, text: 'Every station +30%', apply: (s) => { s.allPct += 0.3 } },
  ],
  swarm: [
    { at: 2, text: '+1 drone', apply: (s) => { s.drones += 1 } },
    { at: 4, text: 'Raid damage +60%', apply: (s) => { s.dmgPct += 0.6 } },
    { at: 6, text: 'Drones give +8% output each (not 4%)', apply: (s) => { s.allPct += 0.04 * s.drones } },
  ],
  void: [
    { at: 2, text: 'Sell prices +12%', apply: (s) => { s.sellPct += 0.12 } },
    { at: 4, text: '+1 choice per pick', apply: (s) => { s.choices += 1 } },
    { at: 6, text: 'Sell prices x1.5', apply: (s) => { s.sellMult *= 1.5 } },
  ],
}

// ------------------------------------------------------------------ relics (Seal raids), operators, meta

export interface RelicDef { id: string; name: string; text: string; apply: (s: Stats) => void }
export const RELICS: RelicDef[] = [
  { id: 'aurum', name: 'Aurum Core', text: 'All sell prices +40%.', apply: (s) => { s.sellMult *= 1.4 } },
  { id: 'perpetual', name: 'Perpetual Engine', text: 'Every station +30%.', apply: (s) => { s.allPct += 0.3 } },
  { id: 'compass', name: 'Deep Compass', text: 'Drill speed +70%.', apply: (s) => { s.drillPct += 0.7 } },
  { id: 'lens', name: 'Shard Lens', text: '+1 choice per pick, shards x2.', apply: (s) => { s.choices += 1; s.shardMult *= 2 } },
  { id: 'banner', name: 'War Banner', text: 'Raid damage x2.', apply: (s) => { s.dmg *= 2 } },
  { id: 'lazarus', name: 'Lazarus Plate', text: 'Raids: the outpost survives one defeat.', apply: (s) => { s.revive += 1 } },
  { id: 'seed_vault', name: 'Seed Vault', text: 'Wood x2.', apply: (s) => { s.woodRate *= 2 } },
  { id: 'crucible_eye', name: 'Crucible Eye', text: 'Bars and parts worth x1.5.', apply: (s) => { s.barValue *= 1.5; s.partValue *= 1.5 } },
]
export const relicDef = (id: string) => RELICS.find((r) => r.id === id)

export interface OperatorDef { id: string; name: string; tag: Tag; unlockTier: number }
export const OPERATORS: OperatorDef[] = [
  { id: 'rook', name: 'Rook', tag: 'kinetic', unlockTier: 2 },
  { id: 'cinder', name: 'Cinder', tag: 'heat', unlockTier: 4 },
  { id: 'moss', name: 'Moss', tag: 'growth', unlockTier: 7 },
  { id: 'volt', name: 'Volt', tag: 'arc', unlockTier: 10 },
  { id: 'hive', name: 'Hive', tag: 'swarm', unlockTier: 14 },
  { id: 'null', name: 'Null', tag: 'void', unlockTier: 18 },
]
export const operatorDef = (id: string) => OPERATORS.find((o) => o.id === id)
/** Operator boost on a station: x2 on a station of its own tag, x1.5 elsewhere. */
export const operatorMult = (op: OperatorDef, station: StationId) => (op.tag === stationDef(station).tag ? 2 : 1.5)

export interface MetaNode { id: string; name: string; text: string; max: number; cost: (lvl: number) => number; unlockTag?: Tag }
export const META: MetaNode[] = [
  { id: 'output', name: 'Better Machines', text: 'All output +20% per level.', max: 10, cost: (l) => Math.round(3 * 1.6 ** l) },
  { id: 'prices', name: 'Trade Routes', text: 'Sell prices +15% per level.', max: 10, cost: (l) => Math.round(4 * 1.6 ** l) },
  { id: 'drill', name: 'Diamond Bits', text: 'Drill speed +20% per level.', max: 10, cost: (l) => Math.round(4 * 1.65 ** l) },
  { id: 'grant', name: 'Startup Grant', text: 'Start each cycle with $200 / $5K / $100K.', max: 3, cost: (l) => [5, 20, 60][l] },
  { id: 'prefab', name: 'Prefab Stations', text: 'Built stations start at level 5 / 10 / 20.', max: 3, cost: (l) => [8, 30, 90][l] },
  { id: 'unlock_swarm', name: 'Unlock Swarm', text: 'Swarm Cores can be offered.', max: 1, cost: () => 10, unlockTag: 'swarm' },
  { id: 'unlock_void', name: 'Unlock Void', text: 'Void Cores can be offered.', max: 1, cost: () => 18, unlockTag: 'void' },
  { id: 'spares', name: 'Spare Parts', text: '+1 reroll per cycle per level.', max: 3, cost: (l) => [6, 15, 35][l] },
  { id: 'survey', name: 'Wider Survey', text: '+1 choice on every pick.', max: 1, cost: () => 50 },
  { id: 'archive', name: 'Archivist', text: 'Blueprints +25% per level.', max: 5, cost: (l) => Math.round(8 * 1.8 ** l) },
  { id: 'night', name: 'Night Shift', text: 'Offline earnings +25% and +4 h cap per level.', max: 3, cost: (l) => [6, 18, 45][l] },
]

// ------------------------------------------------------------------ raids

export type EnemyId = 'mote' | 'crawler' | 'spark' | 'brute' | 'seal'
export interface EnemyDef { id: EnemyId; name: string; hp: number; speed: number; dps: number; size: number; from: number; weight: number; color: [number, number, number] }
export const ENEMIES: Record<EnemyId, EnemyDef> = {
  mote: { id: 'mote', name: 'Mote', hp: 10, speed: 3.2, dps: 4, size: 0.6, from: 1, weight: 10, color: [2.4, 0.15, 0.25] },
  crawler: { id: 'crawler', name: 'Crawler', hp: 40, speed: 1.8, dps: 9, size: 1.0, from: 2, weight: 5, color: [2.0, 0.35, 0.15] },
  spark: { id: 'spark', name: 'Spark', hp: 7, speed: 6, dps: 14, size: 0.5, from: 3, weight: 4, color: [2.6, 2.4, 2.4] },
  brute: { id: 'brute', name: 'Brute', hp: 180, speed: 1.2, dps: 22, size: 1.6, from: 6, weight: 2, color: [1.6, 0.1, 0.5] },
  seal: { id: 'seal', name: 'Seal', hp: 1400, speed: 0.6, dps: 45, size: 3.2, from: 999, weight: 0, color: [2.6, 0.2, 0.3] },
}
export const SEAL_EVERY = 5
export const raidHp = (tier: number) => 1.4 ** (tier - 1)
export const raidDmg = (tier: number) => 1.16 ** (tier - 1)

export type ArmoryId = 'guns' | 'feed' | 'turrets' | 'plating'
export interface ArmoryDef { id: ArmoryId; name: string; base: number; growth: number; max?: number; apply: (s: Stats, l: number) => void; show: (s: Stats) => string }
export const ARMORY: ArmoryDef[] = [
  { id: 'guns', name: 'Gun Power', base: 4, growth: 1.55, apply: (s, l) => { s.dmg *= 1.3 ** l }, show: (s) => `${fmt1(s.dmg * (1 + s.dmgPct))} dmg` },
  { id: 'feed', name: 'Feed Rate', base: 6, growth: 1.6, max: 15, apply: (s, l) => { s.fireRate *= 1.1 ** l }, show: (s) => `${s.fireRate.toFixed(2)} shots/s` },
  { id: 'turrets', name: 'Turrets', base: 15, growth: 2.6, max: 6, apply: (s, l) => { s.turrets += l }, show: (s) => `${s.turrets} turrets` },
  { id: 'plating', name: 'Plating', base: 4, growth: 1.55, apply: (s, l) => { s.hull *= 1.3 ** l; s.regen *= 1.2 ** l }, show: (s) => `${Math.round(s.hull)} hull` },
]
export const ARMORY_IDS = ARMORY.map((a) => a.id)
export const armoryCost = (id: ArmoryId, lvl: number) => {
  const d = ARMORY.find((a) => a.id === id)!
  return Math.ceil(d.base * d.growth ** lvl)
}
export const SHARDS_PER_PICK = 3

const fmt1 = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}K` : n.toFixed(n < 10 ? 1 : 0))
