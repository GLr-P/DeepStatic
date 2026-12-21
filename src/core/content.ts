// All game content as data: build tags, Cores (the 1-of-3 picks), synergies, relics, rigs, in-run upgrades,
// enemies and the meta tree. Effects are small functions that edit a Stats object.

export type Tag = 'heat' | 'arc' | 'kinetic' | 'growth' | 'swarm' | 'void'
export type Rarity = 'common' | 'rare' | 'epic' | 'fused' | 'relic'

export const TAGS: Record<Tag, { name: string; css: string; neon: [number, number, number]; blurb: string }> = {
  heat: { name: 'Heat', css: '#ff8a2a', neon: [2.4, 0.8, 0.15], blurb: 'Overclock, burn aura, raw drill speed' },
  arc: { name: 'Arc', css: '#38e8ff', neon: [0.25, 1.6, 2.2], blurb: 'Turrets, chain lightning, auto-mining' },
  kinetic: { name: 'Kinetic', css: '#ffd23a', neon: [2.2, 1.7, 0.25], blurb: 'Tapping, crits, shockwaves' },
  growth: { name: 'Growth', css: '#5cff7a', neon: [0.45, 2.2, 0.6], blurb: 'Compounding income, regen, slowing vines' },
  swarm: { name: 'Swarm', css: '#ff4fd8', neon: [2.2, 0.35, 1.8], blurb: 'Drones that fight and mine' },
  void: { name: 'Void', css: '#a86bff', neon: [1.1, 0.45, 2.4], blurb: 'Big multipliers at a price' },
}
export const TAG_LIST = Object.keys(TAGS) as Tag[]

export const RARITY: Record<Rarity, { name: string; css: string; weight: number }> = {
  common: { name: 'Common', css: '#b9bcc2', weight: 60 },
  rare: { name: 'Rare', css: '#38e8ff', weight: 28 },
  epic: { name: 'Epic', css: '#c77dff', weight: 9 },
  fused: { name: 'Fusion', css: '#ffd23a', weight: 45 },
  relic: { name: 'Relic', css: '#ff5a5a', weight: 0 },
}

/** Everything the simulation reads. Built fresh from base + meta + rig + upgrades + cores + synergies + relics. */
export interface Stats {
  drillSpeed: number
  oreValue: number
  moneyMult: number
  killMult: number
  veinMult: number
  tapMeters: number
  tapDmg: number
  critChance: number
  critMult: number
  power: number
  dmgMult: number
  ocMult: number
  ocDur: number
  ocCd: number
  autoOverclock: number
  ocBurnMult: number
  hullMax: number
  hullRegen: number
  armor: number
  dmgTaken: number
  revives: number
  turretCount: number
  turretDmg: number
  turretRate: number
  turretRange: number
  arcChance: number
  arcChains: number
  arcDmg: number
  arcBurn: number
  lightningEvery: number
  burnRadius: number
  burnDps: number
  shockRadius: number
  autoTaps: number
  comboPerTap: number
  comboCap: number
  droneCount: number
  droneDmg: number
  droneRate: number
  droneMine: number
  droneExplode: number
  growthRate: number
  slow: number
  vineDps: number
  veinAuto: number
  riftEvery: number
  riftCount: number
  bossDmg: number
  picks: number
  rerolls: number
  luck: number
  offlineMult: number
  railTaps: number
  /** Extra damage multiplier while overclocked. */
  ocDmg: number
  /** Additive bonuses from stackable picks, applied once at the end (so stacks add up instead of compounding). */
  drillPct: number
  ratePct: number
  tapPct: number
  hullPct: number
  dronePct: number
  moneyPct: number
}

export function baseStats(): Stats {
  return {
    drillSpeed: 1, oreValue: 1, moneyMult: 1, killMult: 1, veinMult: 1,
    tapMeters: 1, tapDmg: 8, critChance: 0.05, critMult: 3,
    power: 1, dmgMult: 1,
    ocMult: 3, ocDur: 10, ocCd: 60, autoOverclock: 0, ocBurnMult: 1,
    hullMax: 100, hullRegen: 1, armor: 0, dmgTaken: 1, revives: 0,
    turretCount: 1, turretDmg: 5, turretRate: 1.2, turretRange: 9,
    arcChance: 0, arcChains: 1, arcDmg: 0.6, arcBurn: 0, lightningEvery: 0,
    burnRadius: 0, burnDps: 0, shockRadius: 0, autoTaps: 0, comboPerTap: 0, comboCap: 0,
    droneCount: 0, droneDmg: 4, droneRate: 1.2, droneMine: 0, droneExplode: 0,
    growthRate: 0, slow: 0, vineDps: 0, veinAuto: 0, riftEvery: 0, riftCount: 3,
    bossDmg: 1, picks: 3, rerolls: 1, luck: 0, offlineMult: 1, railTaps: 0, ocDmg: 1,
    drillPct: 0, ratePct: 0, tapPct: 0, hullPct: 0, dronePct: 0, moneyPct: 0,
  }
}

// ---------------------------------------------------------------- in-run upgrades (bought with money, reset each run)

export type UpgradeId = 'drill' | 'value' | 'power' | 'rate' | 'hull' | 'tap' | 'cool'
export interface UpgradeDef {
  id: UpgradeId
  name: string
  css: string
  base: number
  growth: number
  max?: number
  apply: (s: Stats, lvl: number) => void
  show: (s: Stats) => string
}
const f1 = (n: number) => (n >= 100 ? Math.round(n).toString() : n.toFixed(1))
export const UPGRADES: UpgradeDef[] = [
  { id: 'drill', name: 'Drill Motor', css: '#ff8a2a', base: 10, growth: 1.6, apply: (s, l) => { s.drillSpeed *= 1.15 ** l }, show: (s) => `${f1(s.drillSpeed)} m/s` },
  { id: 'value', name: 'Refinery', css: '#ffd23a', base: 25, growth: 2.2, apply: (s, l) => { s.oreValue *= 1.2 ** l }, show: (s) => `x${f1(s.oreValue * s.moneyMult)} value` },
  { id: 'power', name: 'Gun Power', css: '#38e8ff', base: 15, growth: 1.6, apply: (s, l) => { s.power *= 1.2 ** l }, show: (s) => `${f1(s.turretDmg * s.power * s.dmgMult)} dmg` },
  { id: 'rate', name: 'Feed Motor', css: '#38e8ff', base: 40, growth: 1.45, max: 15, apply: (s, l) => { s.turretRate *= 1.08 ** l }, show: (s) => `${s.turretRate.toFixed(2)} shots/s` },
  { id: 'hull', name: 'Plating', css: '#5cff7a', base: 20, growth: 1.6, apply: (s, l) => { s.hullMax *= 1.18 ** l; s.hullRegen *= 1.12 ** l }, show: (s) => `${Math.round(s.hullMax)} hull` },
  { id: 'tap', name: 'Impact Bit', css: '#ffd23a', base: 15, growth: 2.2, apply: (s, l) => { s.tapMeters *= 1.2 ** l; s.tapDmg *= 1.2 ** l }, show: (s) => `x${f1(s.tapMeters)} tap pay` },
  { id: 'cool', name: 'Coolant', css: '#ff8a2a', base: 150, growth: 1.7, max: 10, apply: (s, l) => { s.ocCd *= 0.85 ** l }, show: (s) => `${Math.round(s.ocCd)}s cooldown` },
]
export const upgradeDef = (id: UpgradeId) => UPGRADES.find((u) => u.id === id)!
export const upgradeCost = (id: UpgradeId, lvl: number) => {
  const u = upgradeDef(id)
  return Math.ceil(u.base * u.growth ** lvl)
}

// ---------------------------------------------------------------- Cores

export interface CoreDef {
  id: string
  name: string
  tags: Tag[]
  rarity: Rarity
  text: string
  /** Can be picked more than once. */
  stack?: boolean
  /** Fusion recipe: offered only when both are owned. */
  needs?: [string, string]
  apply: (s: Stats) => void
}

export const CORES: CoreDef[] = [
  // Heat
  { id: 'thermal_bit', name: 'Thermal Bit', tags: ['heat'], rarity: 'common', stack: true, text: 'Drill speed +25%. The drill grinds Seals harder.', apply: (s) => { s.drillPct += 0.25 } },
  { id: 'afterburner', name: 'Afterburner', tags: ['heat'], rarity: 'common', stack: true, text: 'Overclock lasts 4s longer, guns +20% while it runs.', apply: (s) => { s.ocDur += 4; s.ocDmg += 0.2 } },
  { id: 'slag_furnace', name: 'Slag Furnace', tags: ['heat'], rarity: 'rare', text: 'Burn aura around the rig: 3 m, 14 damage/s.', apply: (s) => { s.burnRadius = Math.max(s.burnRadius, 3); s.burnDps += 14 } },
  { id: 'heat_sink', name: 'Heat Sink', tags: ['heat'], rarity: 'rare', text: 'Overclock x1.5 stronger and guns +60% while it runs. Regen +2/s.', apply: (s) => { s.ocMult *= 1.5; s.ocDmg *= 1.6; s.hullRegen += 2 } },
  { id: 'meltdown', name: 'Meltdown', tags: ['heat'], rarity: 'epic', text: 'Overclock cooldown -30%. Burn aura x3 while overclocked.', apply: (s) => { s.ocCd *= 0.7; s.ocBurnMult *= 3; s.burnRadius = Math.max(s.burnRadius, 2.5); s.burnDps += 3 } },
  // Arc
  { id: 'capacitor', name: 'Capacitor', tags: ['arc'], rarity: 'common', stack: true, text: 'Turret fire rate +25%.', apply: (s) => { s.ratePct += 0.25 } },
  { id: 'chain_coil', name: 'Chain Coil', tags: ['arc'], rarity: 'common', stack: true, text: 'Shots have +20% chance to arc to another enemy.', apply: (s) => { s.arcChance += 0.2 } },
  { id: 'tesla_mast', name: 'Tesla Mast', tags: ['arc'], rarity: 'rare', stack: true, text: '+1 turret on the rig.', apply: (s) => { s.turretCount += 1 } },
  { id: 'conduit', name: 'Conduit', tags: ['arc'], rarity: 'rare', text: 'Arcs crack open nearby ore veins on their own.', apply: (s) => { s.veinAuto += 0.35 } },
  { id: 'storm_core', name: 'Storm Core', tags: ['arc'], rarity: 'epic', text: 'Arcs jump 2 more times and hit at full damage.', apply: (s) => { s.arcChains += 2; s.arcDmg = 1; s.arcChance += 0.1 } },
  // Kinetic
  { id: 'heavy_bit', name: 'Heavy Bit', tags: ['kinetic'], rarity: 'common', stack: true, text: 'Taps pay and hit 60% harder.', apply: (s) => { s.tapPct += 0.6 } },
  { id: 'steady_hands', name: 'Steady Hands', tags: ['kinetic'], rarity: 'common', stack: true, text: 'Crit chance +10%.', apply: (s) => { s.critChance += 0.1 } },
  { id: 'shockwave', name: 'Shockwave', tags: ['kinetic'], rarity: 'rare', text: 'Tapping the drill blasts enemies within 3.5 m.', apply: (s) => { s.shockRadius = Math.max(s.shockRadius, 3.5) } },
  { id: 'combo_engine', name: 'Combo Engine', tags: ['kinetic'], rarity: 'rare', text: 'Fast tapping builds a combo: up to +60% income.', apply: (s) => { s.comboPerTap += 0.04; s.comboCap += 0.6 } },
  { id: 'pile_driver', name: 'Pile Driver', tags: ['kinetic'], rarity: 'epic', text: 'Crits hit x2 harder. Crit chance +10%.', apply: (s) => { s.critMult *= 2; s.critChance += 0.1 } },
  // Growth
  { id: 'seed_bank', name: 'Seed Bank', tags: ['growth'], rarity: 'common', stack: true, text: 'Income grows +3% every 30s this run.', apply: (s) => { s.growthRate += 0.03 } },
  { id: 'root_armor', name: 'Root Armor', tags: ['growth'], rarity: 'common', stack: true, text: 'Hull +30%, regen +1/s.', apply: (s) => { s.hullPct += 0.3; s.hullRegen += 1 } },
  { id: 'thornvines', name: 'Thornvines', tags: ['growth'], rarity: 'rare', text: 'Vines slow enemies 30% and deal 4 damage/s.', apply: (s) => { s.slow += 0.3; s.vineDps += 4 } },
  { id: 'canopy', name: 'Canopy', tags: ['growth'], rarity: 'rare', text: 'Ore veins pay +80%. Offline earnings x2.', apply: (s) => { s.veinMult *= 1.8; s.offlineMult *= 2 } },
  { id: 'world_tree', name: 'World Tree', tags: ['growth'], rarity: 'epic', text: 'Income growth x2. Hull regen +4/s.', apply: (s) => { s.growthRate = s.growthRate * 2 + 0.02; s.hullRegen += 4 } },
  // Swarm
  { id: 'drone_bay', name: 'Drone Bay', tags: ['swarm'], rarity: 'common', stack: true, text: '+1 drone that orbits and shoots.', apply: (s) => { s.droneCount += 1 } },
  { id: 'hive_link', name: 'Hive Link', tags: ['swarm'], rarity: 'common', stack: true, text: 'Drone damage +40%.', apply: (s) => { s.dronePct += 0.4 } },
  { id: 'harvesters', name: 'Harvesters', tags: ['swarm'], rarity: 'rare', text: 'Drones fly out and mine ore veins.', apply: (s) => { s.droneMine = 1; s.droneCount = Math.max(1, s.droneCount) } },
  { id: 'swarm_protocol', name: 'Swarm Protocol', tags: ['swarm'], rarity: 'rare', text: '+2 drones, drone damage -15%.', apply: (s) => { s.droneCount += 2; s.droneDmg *= 0.85 } },
  { id: 'queen', name: 'Queen', tags: ['swarm'], rarity: 'epic', text: '+2 drones. Drone kills explode.', apply: (s) => { s.droneCount += 2; s.droneExplode = 1 } },
  // Void
  { id: 'dark_ledger', name: 'Dark Ledger', tags: ['void'], rarity: 'common', stack: true, text: 'Money +40%, hull -15%.', apply: (s) => { s.moneyPct += 0.4; s.hullPct -= 0.15 } },
  { id: 'gamble', name: 'Loaded Dice', tags: ['void'], rarity: 'common', stack: true, text: '+2 rerolls. Better rarity odds.', apply: (s) => { s.rerolls += 2; s.luck += 1 } },
  { id: 'blood_price', name: 'Blood Price', tags: ['void'], rarity: 'rare', text: 'Kills pay x3. You take 25% more damage.', apply: (s) => { s.killMult *= 3; s.dmgTaken *= 1.25 } },
  { id: 'rift', name: 'Rift', tags: ['void'], rarity: 'rare', text: 'Every 8s a rift erases the 3 nearest enemies.', apply: (s) => { s.riftEvery = s.riftEvery ? Math.min(s.riftEvery, 8) : 8 } },
  { id: 'event_horizon', name: 'Event Horizon', tags: ['void'], rarity: 'epic', text: 'All damage x1.8. Hull regen stops.', apply: (s) => { s.dmgMult *= 1.8; s.hullRegen = -1000 } },
  // Fusions (offered when both parts are owned)
  { id: 'plasma_lance', name: 'Plasma Lance', tags: ['heat', 'arc'], rarity: 'fused', needs: ['slag_furnace', 'chain_coil'], text: 'Arcs set enemies ablaze: arc damage +100%, burn aura +2 m.', apply: (s) => { s.arcDmg += 1; s.arcBurn = 1; s.burnRadius += 2 } },
  { id: 'railgun', name: 'Railgun', tags: ['kinetic', 'arc'], rarity: 'fused', needs: ['heavy_bit', 'tesla_mast'], text: 'Turret damage x2. Every tap fires a turret volley.', apply: (s) => { s.turretDmg *= 2; s.railTaps = 1 } },
  { id: 'overgrowth', name: 'Overgrowth', tags: ['growth', 'swarm'], rarity: 'fused', needs: ['thornvines', 'drone_bay'], text: '+2 drones. Slow +20%. Vine damage x2.', apply: (s) => { s.droneCount += 2; s.slow += 0.2; s.vineDps *= 2 } },
  { id: 'singularity', name: 'Singularity', tags: ['void', 'kinetic'], rarity: 'fused', needs: ['rift', 'shockwave'], text: 'Rifts open every 4s and erase 5.', apply: (s) => { s.riftEvery = 4; s.riftCount = 5 } },
  { id: 'forge_swarm', name: 'Forge Swarm', tags: ['heat', 'swarm'], rarity: 'fused', needs: ['afterburner', 'hive_link'], text: 'Drones fire x2 faster. Overclock +3s.', apply: (s) => { s.droneRate *= 2; s.ocDur += 3 } },
  { id: 'bloom_engine', name: 'Bloom Engine', tags: ['growth', 'heat'], rarity: 'fused', needs: ['seed_bank', 'heat_sink'], text: 'Income growth also boosts drill speed.', apply: (s) => { s.growthRate += 0.03; s.drillSpeed *= 1.3 } },
]
export const coreDef = (id: string) => CORES.find((c) => c.id === id)

// ---------------------------------------------------------------- synergies (count of Cores per tag)

export const SYNERGY: Record<Tag, { at: number; text: string; apply: (s: Stats) => void }[]> = {
  heat: [
    { at: 2, text: 'Burn aura 2.5 m, +8 damage/s', apply: (s) => { s.burnRadius = Math.max(s.burnRadius, 2.5); s.burnDps += 8 } },
    { at: 4, text: 'Overclock fires itself when ready', apply: (s) => { s.autoOverclock = 1 } },
    { at: 6, text: 'Overclock x2 stronger, guns x2 while it runs', apply: (s) => { s.ocMult *= 2; s.ocDmg *= 2 } },
  ],
  arc: [
    { at: 2, text: '+15% arc chance', apply: (s) => { s.arcChance += 0.15 } },
    { at: 4, text: 'Lightning strikes 3 enemies every 5s', apply: (s) => { s.lightningEvery = 5 } },
    { at: 6, text: '+1 turret, +2 arc jumps', apply: (s) => { s.turretCount += 1; s.arcChains += 2 } },
  ],
  kinetic: [
    { at: 2, text: '+10% crit chance', apply: (s) => { s.critChance += 0.1 } },
    { at: 4, text: 'An auto-hammer taps twice a second', apply: (s) => { s.autoTaps += 2 } },
    { at: 6, text: 'Crits x2 harder', apply: (s) => { s.critMult *= 2 } },
  ],
  growth: [
    { at: 2, text: 'Slow +15%, vines 2 damage/s', apply: (s) => { s.slow += 0.15; s.vineDps += 2 } },
    { at: 4, text: 'Hull regen +5/s', apply: (s) => { s.hullRegen += 5 } },
    { at: 6, text: 'Income growth x2', apply: (s) => { s.growthRate *= 2 } },
  ],
  swarm: [
    { at: 2, text: '+1 drone', apply: (s) => { s.droneCount += 1 } },
    { at: 4, text: 'Drones fire 50% faster', apply: (s) => { s.droneRate *= 1.5 } },
    { at: 6, text: 'Drone count x2', apply: (s) => { s.droneCount *= 2 } },
  ],
  void: [
    { at: 2, text: 'Money +25%', apply: (s) => { s.moneyMult *= 1.25 } },
    { at: 4, text: '+1 choice on every pick', apply: (s) => { s.picks += 1 } },
    { at: 6, text: 'All damage x2', apply: (s) => { s.dmgMult *= 2 } },
  ],
}

// ---------------------------------------------------------------- relics (from beating a Seal)

export interface RelicDef { id: string; name: string; text: string; apply: (s: Stats) => void }
export const RELICS: RelicDef[] = [
  { id: 'golden_bit', name: 'Golden Bit', text: 'All money x2.', apply: (s) => { s.moneyMult *= 2 } },
  { id: 'overseer_eye', name: 'Overseer Eye', text: 'All damage x1.6.', apply: (s) => { s.dmgMult *= 1.6 } },
  { id: 'lazarus_plate', name: 'Lazarus Plate', text: 'Once per run, survive death with half hull.', apply: (s) => { s.revives += 1 } },
  { id: 'perpetual_engine', name: 'Perpetual Engine', text: 'Overclock cooldown -50%.', apply: (s) => { s.ocCd *= 0.5 } },
  { id: 'black_box', name: 'Black Box', text: '+1 choice on every pick, +2 rerolls.', apply: (s) => { s.picks += 1; s.rerolls += 2 } },
  { id: 'seal_shard', name: 'Seal Shard', text: 'x3 damage to Seals. Turrets +1.', apply: (s) => { s.bossDmg *= 3; s.turretCount += 1 } },
  { id: 'iron_lung', name: 'Iron Lung', text: 'Take 40% less damage.', apply: (s) => { s.armor = 1 - (1 - s.armor) * 0.6 } },
  { id: 'prism', name: 'Prism', text: 'Drill speed x1.5, ore value x1.5.', apply: (s) => { s.drillSpeed *= 1.5; s.oreValue *= 1.5 } },
]
export const relicDef = (id: string) => RELICS.find((r) => r.id === id)

// ---------------------------------------------------------------- rigs (starting loadouts)

export interface RigDef { id: string; name: string; tag: Tag; text: string; start: string[]; unlock?: string; apply: (s: Stats) => void }
export const RIGS: RigDef[] = [
  { id: 'excavator', name: 'Excavator', tag: 'heat', text: 'Drill speed +20%. Starts with Thermal Bit.', start: ['thermal_bit'], apply: (s) => { s.drillSpeed *= 1.2 } },
  { id: 'sentinel', name: 'Sentinel', tag: 'arc', text: 'Turret damage +20%. Starts with Capacitor.', start: ['capacitor'], apply: (s) => { s.turretDmg *= 1.2 } },
  { id: 'breaker', name: 'Breaker', tag: 'kinetic', text: 'Taps +50%. Starts with Heavy Bit.', start: ['heavy_bit'], unlock: 'rig_breaker', apply: (s) => { s.tapMeters *= 1.5; s.tapDmg *= 1.5 } },
  { id: 'gardener', name: 'Gardener', tag: 'growth', text: 'Hull regen +2/s. Starts with Seed Bank.', start: ['seed_bank'], unlock: 'tag_growth', apply: (s) => { s.hullRegen += 2 } },
  { id: 'hivemind', name: 'Hivemind', tag: 'swarm', text: 'Drone damage +25%. Starts with Drone Bay.', start: ['drone_bay'], unlock: 'tag_swarm', apply: (s) => { s.droneDmg *= 1.25 } },
  { id: 'gambler', name: 'Gambler', tag: 'void', text: '+1 reroll. Starts with Dark Ledger.', start: ['dark_ledger'], unlock: 'tag_void', apply: (s) => { s.rerolls += 1 } },
]
export const rigDef = (id: string) => RIGS.find((r) => r.id === id) ?? RIGS[0]

// ---------------------------------------------------------------- meta tree (bought with Blueprints between runs)

export interface MetaNode { id: string; name: string; text: string; max: number; cost: (lvl: number) => number; requires?: string; apply?: (s: Stats, lvl: number) => void }
export const META: MetaNode[] = [
  { id: 'tag_growth', name: 'Unlock Growth', text: 'Growth Cores and the Gardener rig.', max: 1, cost: () => 12 },
  { id: 'rig_breaker', name: 'Breaker Rig', text: 'A tap-focused Kinetic rig.', max: 1, cost: () => 8 },
  { id: 'tag_swarm', name: 'Unlock Swarm', text: 'Swarm Cores and the Hivemind rig.', max: 1, cost: () => 25 },
  { id: 'tag_void', name: 'Unlock Void', text: 'Void Cores and the Gambler rig.', max: 1, cost: () => 40 },
  { id: 'hull', name: 'Reinforced Frame', text: 'Hull +10% per level.', max: 5, cost: (l) => Math.ceil(6 * 1.6 ** l), apply: (s, l) => { s.hullMax *= 1 + 0.1 * l } },
  { id: 'guns', name: 'Calibrated Guns', text: 'All damage +10% per level.', max: 5, cost: (l) => Math.ceil(6 * 1.6 ** l), apply: (s, l) => { s.dmgMult *= 1 + 0.1 * l } },
  { id: 'assay', name: 'Better Assay', text: 'Ore value +15% per level.', max: 5, cost: (l) => Math.ceil(5 * 1.6 ** l), apply: (s, l) => { s.oreValue *= 1 + 0.15 * l } },
  { id: 'spares', name: 'Spare Parts', text: '+1 reroll per run per level.', max: 3, cost: (l) => Math.ceil(10 * 2 ** l), apply: (s, l) => { s.rerolls += l } },
  { id: 'survey', name: 'Wider Survey', text: '+1 choice on every pick.', max: 1, cost: () => 70, apply: (s) => { s.picks += 1 } },
  { id: 'archive', name: 'Archivist', text: 'Blueprints +20% per level.', max: 5, cost: (l) => Math.ceil(10 * 1.7 ** l) },
  { id: 'grant', name: 'Startup Grant', text: 'Start each run with money.', max: 3, cost: (l) => Math.ceil(8 * 2.2 ** l) },
]
export const metaNode = (id: string) => META.find((m) => m.id === id)!

// ---------------------------------------------------------------- the Static (enemies)

export type EnemyId = 'mote' | 'crawler' | 'spark' | 'brute' | 'seal'
export interface EnemyDef { id: EnemyId; name: string; hp: number; speed: number; dps: number; burst: number; size: number; reward: number; from: number; weight: number; color: [number, number, number] }
export const ENEMIES: Record<EnemyId, EnemyDef> = {
  mote: { id: 'mote', name: 'Mote', hp: 8, speed: 2.4, dps: 3, burst: 0, size: 0.45, reward: 4, from: 0, weight: 10, color: [2.4, 0.15, 0.25] },
  crawler: { id: 'crawler', name: 'Crawler', hp: 30, speed: 1.2, dps: 6, burst: 0, size: 0.8, reward: 12, from: 2, weight: 5, color: [2.0, 0.35, 0.15] },
  spark: { id: 'spark', name: 'Spark', hp: 5, speed: 4.2, dps: 0, burst: 16, size: 0.35, reward: 5, from: 4, weight: 4, color: [2.6, 2.4, 2.4] },
  brute: { id: 'brute', name: 'Brute', hp: 130, speed: 0.9, dps: 14, burst: 0, size: 1.2, reward: 45, from: 7, weight: 2, color: [1.6, 0.1, 0.5] },
  seal: { id: 'seal', name: 'Seal', hp: 700, speed: 0, dps: 0, burst: 0, size: 2.4, reward: 250, from: 999, weight: 0, color: [2.6, 0.2, 0.3] },
}
export const BOSS_EVERY = 5
/** Enemy health and damage scaling per stratum. */
export const hpScale = (stratum: number) => 1.25 ** stratum
export const dmgScale = (stratum: number) => 1.18 ** stratum
export const rewardScale = (stratum: number) => 1.15 ** stratum
