// The whole game state. Pure: no DOM, no drawing.
// Drill -> ore (one vein at a time). Forge: ore -> bars, one metal at a time. A runner carries bars to the jeweler:
// bars + gems -> the chosen ring, one per click. The weaponsmith keeps making the chosen goods to sell; your own gear is a separate
// set of designs, made to order. Customers buy. A hired worm fetches gems.
// Upgrades are few and capped: the game grows sideways (more to make and do), not by ever bigger numbers.
// The forester, farm and slaughterer live in land.ts.
import { BASKET, baskets, CROPS, cropPrice, FUEL, type Land, loadLand, maxWood, meatPrice, newLand, workLand } from './land'
export * from './land'
import { FINDS, fx, gain, LEARN, level, pace, PERKS, PLACES, roll, seek, totalLevel, XP_AT } from './skills'
export * from './skills'
import { focusSlots } from './skills'
import { loadHero, newHero, wear, type Slot, type Stat, type Style, type Attr, type Train, type Ward, workYard } from './hero'
export * from './hero'
import { type Ability, loadRaidSave, newRaidSave, type RaidSave } from './raid'
export * from './raid'
import { craftItem, type Item, loadBag, mod, stow } from './loot'
export * from './loot'
import { loadTree } from './tree'
export * from './tree'
import { canPay, HOUSES, loadRooms, newRooms, ROOM, roomOffered, ROOMS, type RoomState, workRooms } from './rooms'
export * from './rooms'
export * from './fish'
import { type FishState, loadFish, newFish } from './fish'
export * from './legends'
export * from './quests'
import { moveQuests, skipQuests, STOKE_GOAL } from './quests'

export interface Gem { id: number; x: number; y: number; kind: number; age: number }
export type Place = 'drill' | Building
export type UpgradeId = 'motor' | 'bit' | 'scanner' | 'sensor' | 'heat' | 'moulds' | 'rack' | 'cut' | 'hands' | 'counter' | 'anvil' | 'temper' | 'stand'
  | 'saw' | 'roots' | 'shed' | 'soil' | 'seed' | 'silo' | 'pen' | 'blade' | 'cold'
/** Bought with cash. Price = base x growth^level. */
export interface Upgrade { id: UpgradeId; at: Place; name: string; base: number; growth: number; max: number }
export const UPGRADES: Upgrade[] = [
  { id: 'motor', at: 'drill', name: 'Bigger motor', base: 50, growth: 1.6, max: 5 },
  { id: 'bit', at: 'drill', name: 'Harder bit', base: 40, growth: 1.6, max: 5 },
  { id: 'scanner', at: 'drill', name: 'Gem scanner', base: 100, growth: 1.8, max: 4 },
  { id: 'sensor', at: 'drill', name: 'Static sensor', base: 120, growth: 1.8, max: 4 },
  { id: 'heat', at: 'forge', name: 'Hotter furnace', base: 60, growth: 1.6, max: 5 },
  { id: 'moulds', at: 'forge', name: 'Tighter moulds', base: 100, growth: 2, max: 4 },
  { id: 'rack', at: 'forge', name: 'Bigger rack', base: 40, growth: 1.7, max: 3 },
  { id: 'cut', at: 'jeweler', name: 'Finer cut', base: 75, growth: 1.55, max: 5 },
  { id: 'hands', at: 'jeweler', name: 'Quicker hands', base: 60, growth: 1.6, max: 5 },
  { id: 'counter', at: 'jeweler', name: 'Longer counter', base: 50, growth: 1.7, max: 3 },
  { id: 'anvil', at: 'armory', name: 'Faster assembly', base: 150, growth: 1.6, max: 5 },
  { id: 'temper', at: 'armory', name: 'Better temper', base: 200, growth: 1.7, max: 5 },
  { id: 'stand', at: 'armory', name: 'Wider rack', base: 120, growth: 1.8, max: 3 },
  { id: 'saw', at: 'forester', name: 'Sharper saw', base: 120, growth: 1.6, max: 5 },
  { id: 'roots', at: 'forester', name: 'Deeper roots', base: 150, growth: 1.7, max: 4 },
  { id: 'shed', at: 'forester', name: 'Bigger shed', base: 100, growth: 1.8, max: 3 },
  { id: 'soil', at: 'farm', name: 'Richer soil', base: 150, growth: 1.6, max: 5 },
  { id: 'seed', at: 'farm', name: 'Fuller harvest', base: 300, growth: 2.2, max: 2 },
  { id: 'silo', at: 'farm', name: 'Bigger silo', base: 120, growth: 1.8, max: 3 },
  { id: 'pen', at: 'butcher', name: 'Bigger pen', base: 250, growth: 2, max: 2 },
  { id: 'blade', at: 'butcher', name: 'Quicker blades', base: 200, growth: 1.6, max: 5 },
  { id: 'cold', at: 'butcher', name: 'Cold room', base: 150, growth: 1.8, max: 3 },
]
export type Building = 'forge' | 'jeweler' | 'armory' | 'forester' | 'farm' | 'butcher' | 'yard'
export type Shop = 'jeweler' | 'armory' | 'farm' | 'butcher'
export const BUILDINGS: Building[] = ['forge', 'jeweler', 'armory', 'forester', 'farm', 'butcher', 'yard']

/** The four metals. Rarer ones dig and smelt slower. cash and gems open the vein, in this order. */
/** lv: the Mining level to open the vein, and the Smithing level to smelt it. */
export interface Metal { name: string; rate: number; smelt: number; lot: number; weight: number; lv: number }
export const METALS: Metal[] = [
  { name: 'Gold', rate: 1, smelt: 1, lot: 1, weight: 40, lv: 1 },
  { name: 'Iron', rate: 0.8, smelt: 1.25, lot: 2, weight: 28, lv: 5 },
  { name: 'Viridium', rate: 0.5, smelt: 2, lot: 4, weight: 20, lv: 15 },
  { name: 'Umbrite', rate: 0.3, smelt: 3.3, lot: 8, weight: 12, lv: 30 },
]
/** Anything crafted. bars follows METALS; rare is static ore. */
/** lv: the skill level that opens it (Jewelcraft for rings, Weaponcraft for goods and gear). */
export interface Recipe { name: string; bars: number[]; gems: number; rare: number; wood?: number; hide?: number; bone?: number; lv: number }
export interface Ware extends Recipe { price: number }
export const RINGS: Ware[] = [
  { name: 'Gold band', bars: [1, 0, 0, 0], gems: 1, rare: 0, price: 50, lv: 1 },
  { name: 'Iron signet', bars: [0, 1, 0, 0], gems: 1, rare: 0, price: 70, lv: 5 },
  { name: 'Viridium coil', bars: [0, 0, 1, 0], gems: 1, rare: 0, price: 120, lv: 15 },
  { name: 'Umbrite eye', bars: [0, 0, 0, 1], gems: 2, rare: 0, price: 230, lv: 30 },
  { name: 'Twin band', bars: [1, 1, 0, 0], gems: 2, rare: 0, price: 160, lv: 10 },
  { name: 'Static crown', bars: [1, 0, 0, 1], gems: 2, rare: 1, price: 340, lv: 40 },
]
/** What the weaponsmith makes for the shop. */
export const WARES: Ware[] = [
  { name: 'Rivet hammer', bars: [0, 2, 0, 0], gems: 0, rare: 0, price: 120, lv: 1 },
  { name: 'Cleaver', bars: [0, 3, 0, 0], gems: 0, rare: 0, price: 180, lv: 4 },
  { name: 'Coil saw', bars: [1, 2, 0, 0], gems: 0, rare: 0, price: 190, lv: 10 },
  { name: 'Glass knife', bars: [0, 0, 2, 0], gems: 0, rare: 0, price: 260, lv: 20 },
  { name: 'Barbed spear', bars: [0, 1, 2, 0], gems: 0, rare: 0, price: 330, lv: 28 },
  { name: 'Umbral axe', bars: [0, 1, 0, 2], gems: 0, rare: 0, price: 500, lv: 38 },
  { name: 'Thorn club', bars: [0, 1, 0, 0], gems: 0, rare: 0, wood: 4, price: 150, lv: 6 },
  { name: 'Sap bow', bars: [1, 1, 0, 0], gems: 0, rare: 0, wood: 6, price: 250, lv: 16 },
  { name: 'Hollow staff', bars: [0, 0, 1, 0], gems: 1, rare: 0, wood: 8, price: 340, lv: 26 },
]
/** Goods from this one on need the forester's wood. */
export const WOOD_WARES = 6
/** Your own gear: never sold. Each one made is its own item with its own rolls (loot.ts). */
/** What a piece does on the hero: its slot, and what it adds. */
export interface GearStat { slot: Slot; atk?: number; def?: number; hp?: number; style?: Style; attr?: Partial<Record<Attr, number>>; ward?: Partial<Record<Ward, number>> }
export interface Gear extends Recipe { kind: 'Tool' | 'Weapon' | 'Head' | 'Body' | 'Feet' | 'Hands' | 'Legs' | 'Back' | 'Charm' | 'Ring'; stat: GearStat }
export const GEAR: Gear[] = [
  { name: 'Drift pick', kind: 'Tool', bars: [0, 5, 0, 0], gems: 0, rare: 0, lv: 3, stat: { slot: 'weapon', style: 'melee', atk: 3, attr: { tech: 2 } } },
  { name: 'Split blade', kind: 'Weapon', bars: [0, 5, 0, 0], gems: 5, rare: 0, lv: 8, stat: { slot: 'weapon', style: 'melee', atk: 6, attr: { might: 2 } } },
  { name: 'Glow hook', kind: 'Tool', bars: [0, 3, 5, 0], gems: 3, rare: 0, lv: 14, stat: { slot: 'accessory', atk: 2, attr: { precision: 3 } } },
  { name: 'Halo', kind: 'Weapon', bars: [5, 0, 4, 0], gems: 8, rare: 0, lv: 24, stat: { slot: 'weapon', style: 'magic', atk: 9, attr: { arcana: 4 } } },
  { name: 'Void lance', kind: 'Weapon', bars: [0, 4, 0, 5], gems: 10, rare: 0, lv: 34, stat: { slot: 'weapon', style: 'melee', atk: 12, attr: { might: 3 } } },
  { name: 'Static maul', kind: 'Tool', bars: [0, 0, 5, 5], gems: 5, rare: 10, lv: 45, stat: { slot: 'weapon', style: 'melee', atk: 16, attr: { guard: 4 } } },
  { name: 'Bone mask', kind: 'Head', bars: [0, 2, 0, 0], gems: 0, rare: 0, hide: 4, bone: 10, lv: 2, stat: { slot: 'helmet', def: 3, hp: 5 } },
  { name: 'Hide coat', kind: 'Body', bars: [0, 0, 2, 0], gems: 0, rare: 0, hide: 14, bone: 4, lv: 12, stat: { slot: 'chest', def: 6, hp: 10 } },
  { name: 'Stalker boots', kind: 'Feet', bars: [2, 0, 0, 0], gems: 3, rare: 0, hide: 8, bone: 4, lv: 20, stat: { slot: 'boots', def: 3, attr: { precision: 2 } } },
  { name: 'Hide gloves', kind: 'Hands', bars: [0, 1, 0, 0], gems: 0, rare: 0, hide: 6, bone: 2, lv: 6, stat: { slot: 'gloves', def: 2, atk: 1, attr: { might: 1 } } },
  { name: 'Fang charm', kind: 'Charm', bars: [1, 0, 0, 0], gems: 4, rare: 0, bone: 6, lv: 10, stat: { slot: 'trinket', atk: 2, attr: { precision: 3 } } },
  { name: 'Bone greaves', kind: 'Legs', bars: [0, 2, 0, 0], gems: 0, rare: 0, hide: 4, bone: 12, lv: 16, stat: { slot: 'legs', def: 5, hp: 6 } },
  { name: 'Knuckle ring', kind: 'Ring', bars: [2, 0, 0, 0], gems: 6, rare: 0, bone: 3, lv: 18, stat: { slot: 'ring', atk: 2, attr: { arcana: 3 } } },
  { name: 'Sap cloak', kind: 'Back', bars: [1, 0, 0, 0], gems: 0, rare: 0, wood: 8, hide: 10, lv: 22, stat: { slot: 'cape', def: 2, hp: 8, attr: { vigour: 3 } } },
  { name: 'Gut bow', kind: 'Weapon', bars: [0, 1, 0, 0], gems: 0, rare: 0, wood: 10, hide: 6, lv: 26, stat: { slot: 'weapon', style: 'ranged', atk: 10, attr: { precision: 3 } } },
  // the first things anyone can make, and gear against what the deeper zones do
  { name: 'Scrap blade', kind: 'Weapon', bars: [2, 0, 0, 0], gems: 0, rare: 0, lv: 1, stat: { slot: 'weapon', style: 'melee', atk: 3 } },
  { name: 'Scrap vest', kind: 'Body', bars: [4, 0, 0, 0], gems: 0, rare: 0, lv: 1, stat: { slot: 'chest', def: 3, hp: 5 } },
  { name: 'Filter mask', kind: 'Head', bars: [0, 3, 0, 0], gems: 0, rare: 0, wood: 6, hide: 8, lv: 13, stat: { slot: 'helmet', def: 3, hp: 4, ward: { rot: 16 } } },
  { name: 'Rubber soles', kind: 'Feet', bars: [0, 0, 3, 0], gems: 0, rare: 0, wood: 10, hide: 10, lv: 19, stat: { slot: 'boots', def: 4, ward: { shock: 16 } } },
  { name: 'Heat apron', kind: 'Body', bars: [0, 2, 4, 0], gems: 0, rare: 0, hide: 16, lv: 25, stat: { slot: 'chest', def: 8, hp: 8, ward: { heat: 24 } } },
  { name: 'Earthing gloves', kind: 'Hands', bars: [4, 0, 2, 0], gems: 0, rare: 3, hide: 8, lv: 29, stat: { slot: 'gloves', atk: 2, def: 3, ward: { shock: 18 } } },
  { name: 'Fur hood', kind: 'Head', bars: [0, 0, 2, 2], gems: 0, rare: 4, hide: 18, bone: 6, lv: 36, stat: { slot: 'helmet', def: 7, hp: 8, ward: { cold: 24 } } },
  { name: 'Long barrel', kind: 'Weapon', bars: [0, 6, 0, 5], gems: 8, rare: 8, lv: 40, stat: { slot: 'weapon', style: 'ranged', atk: 15, attr: { precision: 3, tech: 2 } } },
  { name: 'Umbral staff', kind: 'Weapon', bars: [3, 0, 0, 6], gems: 20, rare: 8, wood: 20, lv: 43, stat: { slot: 'weapon', style: 'magic', atk: 15, attr: { arcana: 4 } } },
]
/** Weapons and tools are on one shelf of the weaponsmith, clothes on the other. */
export const isArmour = (g: Gear) => g.stat.slot !== 'weapon' && g.stat.slot !== 'accessory'
/** A piece in work: one of GEAR when keep is set, else one of WARES. t counts from the moment the robot leaves. */
export interface Job { gear: number; keep: boolean; t: number }
/** leg: 'load' waits at the forge, 'go' carries a bar over, 'back' walks home. */
export interface Runner { x: number; metal: number; leg: 'load' | 'go' | 'back' }
export interface Customer { id: number; x: number; look: number; shop: Shop; item: number; state: 'in' | 'wait' | 'out'; t: number }
/** Lifetime counts for the stats page. */
export const COUNTS = ['time', 'taps', 'stokes', 'dug', 'smelted', 'rings', 'gear', 'gearSold', 'earned', 'wood', 'crops', 'cropsSold', 'beasts', 'meat', 'meatSold'] as const
export type Count = (typeof COUNTS)[number]
export interface Mine extends Land, RoomState {
  fish: FishState
  st: Record<Count, number>
  /** Buildings that have shown up, so they can be built. */
  seen: Record<Building, boolean>
  /** Ore held, by metal; the metal of the last piece dug, how many metals turn up, and the part of a piece not up yet. */
  ore: number[]; vein: number; veins: number; loose: number
  gems: number; gemsFound: number; field: Gem[]; nextGem: number; nextId: number
  /** Static ore, the rare one: how much is held, and how much was ever dug up. */
  rare: number; rareFound: number
  money: number; sold: number; forge: boolean; jeweler: boolean; armory: boolean; forester: boolean; farm: boolean; butcher: boolean; yard: boolean
  /** Bars waiting at the forge, by metal, and at the jeweler. */
  bars: number[]; stock: number[]
  /** The forge picks its own metal, filling every rack (off once you pick one by hand). */
  smeltAutoOn: boolean
  /** The building in focus (full speed, gains XP), and XP for each skill. */
  focus: Place; xp: Record<Place, number>
  /** Perk picked at each tier of each skill (0 or 1), -1 while not picked. Rare finds held, by FINDS. */
  perks: Record<Place, number[]>; finds: number[]
  /** The ring to make next, the one in work, and what the weaponsmith makes to sell (when switched on). */
  ring: number; making: number; ware: number; wareOn: boolean
  /** Your own piece, paid for and waiting for the bench. */
  wait: number | null
  /** The hired worm: where its head is and where it points; eat counts seconds at a gem. */
  worm: { x: number; y: number; a: number; eat: number } | null
  /** The metal to smelt next, and the one in the furnace now. */
  melt: number; hot: number
  /** Finished rings, by gem colour. */
  rings: number[]
  /** Seconds worked on the current bar / ring, or -1 when idle. */
  smelt: number; craft: number
  /** The weaponsmith: the order in work, things on the rack for sale, and how many of each you kept. */
  /** The goal being worked on, an index in quests(). */
  quest: number
  /** Goals paid under the old order, for saves from before it changed. */
  paid: string[]
  /** How hot each workplace runs, 0 to 1: taps heat it, and it cools by itself. */
  heat: Record<Hot, number>
  job: Job | null; goods: number[]; own: number[]
  /** Items held (worn ones too), the next item's number, and scrap from broken-down gear. */
  bag: Item[]; nextItem: number; scrap: number
  /** Learned skill tree nodes, by id. */
  tree: string[]
  /** The hero: the item worn in each slot (its id, -1 empty), combat XP, the stat the yard trains, seconds into a bout. */
  worn: Record<Slot, number>; cxp: Record<Stat, number>; train: Train; bout: number
  /** Abilities picked for raids, besides the weapon's own. */
  acts: Ability[]
  /** Raids: boss cores, whether the hero needs repair, and records. */
  raid: RaidSave
  runner: Runner; customers: Customer[]; next: Record<Shop, number>
  /** Upgrade levels bought. */
  up: Record<UpgradeId, number>
}
export type Event = { type: 'wood'; x: number; n: number } | { type: 'crop'; x: number; k: number; n: number } | { type: 'meat'; n: number } | { type: 'seen'; building: Building } | { type: 'gem'; gem: Gem } | { type: 'static' } | { type: 'worm'; gem: Gem } | { type: 'bar' } | { type: 'drop' } | { type: 'ring'; kind: number } | { type: 'gear'; gear: number; keep: boolean; item?: Item } | { type: 'sale'; x: number; paid: number } | { type: 'level'; at: Place; level: number } | { type: 'find'; k: number; n: number } | { type: 'stat'; stat: Stat; level: number } | { type: 'done'; id: string }

export const ORE_PER_SEC = 1
/** Ore for each click on the drill. */
export const ORE_PER_TAP = 5
/** Chance that a dug ore comes with a piece of static ore. */
export const STATIC_CHANCE = 0.003
export const STATIC_PRICE = 60
/** Ore sells in lots of this size, for each metal's `lot` price. */
export const ORE_LOT = 10
/** Ingots' worth of ore that selling leaves for the forge. */
export const KEEP_BARS = 5
/** Seconds between gems (random in this range). The first one comes quickly so new players see it. */
export const GEM_EVERY: [number, number] = [8, 18]
export const FIRST_GEM = 6
/** Gems wait until clicked; the drill stops finding more once this many are waiting. */
export const MAX_FIELD = 12
export const GEM_KINDS = 4
export const OFFLINE_CAP = 8 * 3600
/** Where gems can appear, in world pixels (y is depth): the whole underground, but the very first one is beside the drill. */
export const GEM_AREA = { x: 960, top: 34, bottom: 850 }
export const FIRST_AREA = { x: 92, top: 34, bottom: 150 }
/** Tells whether a spot is solid rock; the renderer knows where the caves are. */
export type Solid = (x: number, y: number) => boolean

/** Gems, and ingots of any metal. The forge is the only source of ingots, so it can't cost any. */
export const BUILD_COST: Record<Building, { gems: number; bars: number; wood: number }> = {
  forge: { gems: 5, bars: 0, wood: 0 }, jeweler: { gems: 5, bars: 5, wood: 0 }, armory: { gems: 5, bars: 5, wood: 0 },
  forester: { gems: 5, bars: 5, wood: 0 }, farm: { gems: 5, bars: 5, wood: 10 }, butcher: { gems: 5, bars: 5, wood: 15 }, yard: { gems: 5, bars: 4, wood: 0 },
}
/** What makes each building show up. */
export const SHOWS_AT = { dug: 20, smelted: 5, gems: 5, money: 500, gearSold: 5, wood: 20, crops: 20 }
/** What the old paid auto upgrades cost; saves from before everything ran by itself get it back. */
export const AUTO_COST = 50
/** Ore for one ingot: more than the drill digs by itself in that time, so clicking the drill pays. */
export const BAR_ORE = 25
/** Balance (every building at the same speed, in or out of focus): the drill digs 1 gold ore a second; an ingot takes
 *  BAR_ORE of it in SMELT_SEC, so the forge eats exactly what the drill digs. The forge's ingot every 25 s is split
 *  between the jeweler (1 ingot a ring, CRAFT_SEC) and the weaponsmith (GEAR_SEC for each ingot in a piece), about half
 *  each. Focus one and it runs ten times faster: a surplus of its output, or a draw on what was stored. */
export const SMELT_SEC = 25
export const CRAFT_SEC = 50
/** Bars of every metal for a forge that works by itself. That many only fit on a full-size rack. */
export const SMELT_AUTO_BARS = 11
/** The worm: price, crawling speed, and seconds to work a gem loose. */
export const WORM = { cost: 300, speed: 20, eat: 3 }
export const MAX_BARS = 5
export const MAX_STOCK = 3
export const MAX_RINGS = 6
export const CUSTOMER_EVERY: [number, number] = [4, 9]
export const LOOKS = 5
/** The robot's trip for an order's ingots, then the making itself (seconds). */
export const FETCH_SEC = 9
/** Seconds of making for each ingot in a piece. */
export const GEAR_SEC = 45
/** The very first pieces are thrown together, so the first raid isn't far off. */
export const QUICK = 0.35
export const MAX_GOODS = 3
/** Spots along the street (world x). */
export const SPOT = { forge: 214, jeweler: 246, queue: { jeweler: [322, 341, 360], armory: [518, 537, 556], farm: [-530, -549, -568], butcher: [-828, -847, -866] }, edge: 790, west: -985 }
/** Where a shop's customers come from and go to. */
export const edge = (s: Shop) => (s === 'farm' || s === 'butcher' ? SPOT.west : SPOT.edge)
/** Seconds a customer looks at the ring before buying it. */
export const BROWSE_SEC = 1
const WALK = { runner: 24, customer: 34 }

export const newMine = (): Mine => ({
  ...newLand(),
  st: { time: 0, taps: 0, stokes: 0, dug: 0, smelted: 0, rings: 0, gear: 0, gearSold: 0, earned: 0, wood: 0, crops: 0, cropsSold: 0, beasts: 0, meat: 0, meatSold: 0 },
  seen: { forge: false, jeweler: false, armory: false, forester: false, farm: false, butcher: false, yard: false },
  ore: [0, 0, 0, 0], vein: 0, veins: 1, loose: 0, gems: 0, gemsFound: 0, field: [], nextGem: FIRST_GEM, nextId: 1,
  rare: 0, rareFound: 0, money: 0, sold: 0, forge: false, jeweler: false, armory: false, forester: false, farm: false, butcher: false, yard: false, bars: [0, 0, 0, 0], melt: 0, hot: 0, stock: [0, 0, 0, 0],
  smeltAutoOn: true, focus: 'drill', xp: { drill: 0, forge: 0, jeweler: 0, armory: 0, forester: 0, farm: 0, butcher: 0, yard: 0 },
  perks: Object.fromEntries(PLACES.map((p) => [p, PERKS[p].map(() => -1)])) as Record<Place, number[]>, finds: FINDS.map(() => 0), ring: 0, making: 0, ware: 0, wareOn: true, wait: null, worm: null,
  rings: [], smelt: -1, craft: -1,
  runner: { x: SPOT.forge, metal: 0, leg: 'load' }, customers: [], next: { jeweler: 3, armory: 3, farm: 3, butcher: 3 },
  quest: 0, paid: [], heat: { forge: 0, jeweler: 0, armory: 0 }, job: null, goods: [], own: GEAR.map(() => 0), bag: [], nextItem: 1, scrap: 0, tree: [], ...newRooms(), fish: newFish(), ...newHero(), raid: newRaidSave(),
  up: { motor: 0, bit: 0, scanner: 0, sensor: 0, heat: 0, moulds: 0, rack: 0, cut: 0, hands: 0, counter: 0, anvil: 0, temper: 0, stand: 0, saw: 0, roots: 0, shed: 0, soil: 0, seed: 0, silo: 0, pen: 0, blade: 0, cold: 0 },
})
/** The chance of each metal in a piece of ore. Every metal the Mining level has reached turns up. */
export function chances(m: Mine): number[] {
  const all = METALS.reduce((a, q, k) => a + (k < m.veins ? q.weight : 0), 0)
  return METALS.map((q, k) => (k < m.veins ? q.weight / all : 0))
}
/** Harder metals take longer to dig, so a mix comes up at the speed the forge can melt it. */
export const perSec = (m: Mine) => (ORE_PER_SEC * 1.15 ** m.up.motor * pace(m, 'drill')) / chances(m).reduce((a, p, k) => a + p / METALS[k].rate, 0)
/** Metals join in as Mining goes up. */
export function openVeins(m: Mine) { while (m.veins < METALS.length && veinOpen(m, m.veins)) m.veins++ }
export const perTap = (m: Mine) => Math.round((ORE_PER_TAP + m.up.bit) * (1 + mod(m, 'tap')))
/** Gems turn up this many times faster. */
export const gemSpeed = (m: Mine) => (1 + 0.15 * m.up.scanner) * (1 + fx(m, 'drill', 'gems') + mod(m, 'gems'))
export const staticChance = (m: Mine) => (STATIC_CHANCE + 0.0015 * m.up.sensor) * (1 + fx(m, 'drill', 'static') + mod(m, 'static'))
export const barOre = (m: Mine) => BAR_ORE - 2 * m.up.moulds
/** Seconds for one bar: of the metal in the furnace, or the one chosen next. */
export const smeltSec = (m: Mine) => SMELT_SEC * METALS[m.smelt < 0 ? m.melt : m.hot].smelt * 0.87 ** m.up.heat * ((m.smelt < 0 ? m.fuelOn && m.wood > 0 : m.fueled) ? FUEL : 1) / pace(m, 'forge')
/** Room for each metal's ingots: grows with the rack and with Smithing, so the big builds can be paid for. */
export const maxBars = (m: Mine) => Math.floor((MAX_BARS + 2 * m.up.rack + Math.floor(level(m, 'forge') / 3)) * (1 + mod(m, 'store')))
export const craftSec = (m: Mine) => CRAFT_SEC * 0.87 ** m.up.hands / pace(m, 'jeweler')
export const ringPrice = (m: Mine, k = m.ring) => Math.round(RINGS[k].price * (1 + 0.2 * m.up.cut) * (1 + fx(m, 'jeweler', 'price') + mod(m, 'price')))
export const maxRings = (m: Mine) => MAX_RINGS + 2 * m.up.counter
/** Ingots in a piece of work (the one in work, else the goods picked). */
const pieceBars = (j: Job | null) => (j ? (j.keep ? GEAR : WARES)[j.gear] : null)?.bars.reduce((a, n) => a + n, 0)
export const gearSec = (m: Mine, j: Job | null = m.job) => (j?.keep && GEAR[j.gear].lv < 2 ? QUICK : 1) * GEAR_SEC * (pieceBars(j) ?? WARES[m.ware].bars.reduce((a, n) => a + n, 0)) * 0.87 ** m.up.anvil
/** Real seconds for a whole piece: the fetch at full speed, the making slower out of focus. */
export const pieceSec = (m: Mine) => FETCH_SEC + gearSec(m) / pace(m, 'armory')
export const warePrice = (m: Mine, k = m.ware) => Math.round(WARES[k].price * (1 + 0.1 * m.up.temper) * (1 + fx(m, 'armory', 'price') + mod(m, 'price')))
/** Skill levels open veins, metals, rings, goods and gear. */
export const veinOpen = (m: Mine, k: number) => level(m, 'drill') >= METALS[k].lv
export const metalOpen = (m: Mine, k: number) => level(m, 'forge') >= METALS[k].lv
export const ringOpen = (m: Mine, k: number) => level(m, 'jeweler') >= RINGS[k].lv
export const wareOpen = (m: Mine, k: number) => level(m, 'armory') >= WARES[k].lv
export const gearOpen = (m: Mine, k: number) => level(m, 'armory') >= GEAR[k].lv
export const maxGoods = (m: Mine) => MAX_GOODS + m.up.stand

const upgrade = (id: UpgradeId) => UPGRADES.find((u) => u.id === id)!
export const maxed = (m: Mine, id: UpgradeId) => m.up[id] >= upgrade(id).max
export const upgradeCost = (m: Mine, id: UpgradeId) => Math.round(upgrade(id).base * upgrade(id).growth ** m.up[id])
export function canUpgrade(m: Mine, id: UpgradeId): boolean {
  const at = upgrade(id).at
  return (at === 'drill' || m[at]) && !maxed(m, id) && m.money >= upgradeCost(m, id)
}
export function buyUpgrade(m: Mine, id: UpgradeId): boolean {
  if (!canUpgrade(m, id)) return false
  m.money -= upgradeCost(m, id)
  m.up[id]++
  return true
}

export function loadMine(raw: unknown): Mine {
  const m = newMine()
  if (!raw || typeof raw !== 'object') return m
  const r = { ...(raw as Record<string, unknown>) }
  const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : d)
  // one number each before there were four metals
  const each = (v: unknown, top = Infinity) => METALS.map((_, i) => Math.min(top, num(Array.isArray(v) ? v[i] : i ? 0 : v)))
  m.ore = each(r.ore)
  m.veins = Math.min(METALS.length, Math.max(1, Math.floor(num(r.veins, 1))))
  m.vein = Math.min(m.veins - 1, Math.floor(num(r.vein)))
  m.melt = Math.min(m.veins - 1, Math.floor(num(r.melt)))
  m.hot = Math.min(m.veins - 1, Math.floor(num(r.hot)))
  m.gems = Math.floor(num(r.gems))
  for (const k of COUNTS) m.st[k] = num((r.st as Record<string, unknown> | undefined)?.[k])
  for (const h of HOT) m.heat[h] = Math.min(1, num((r.heat as Record<string, unknown> | undefined)?.[h]))
  m.gemsFound = Math.floor(num(r.gemsFound))
  m.nextGem = Math.min(GEM_EVERY[1], num(r.nextGem, FIRST_GEM))
  m.rare = Math.floor(num(r.rare))
  m.rareFound = Math.floor(num(r.rareFound))
  m.money = num(r.money)
  m.sold = Math.floor(num(r.sold))
  for (const b of BUILDINGS) m[b] = r[b] === true
  for (const b of BUILDINGS) m.seen[b] = m[b] || (r.seen as Record<string, unknown> | undefined)?.[b] === true
  const old = !r.xp // from before skills: the paid auto upgrades are paid back
  if (old && r.auto === true) m.gems += AUTO_COST
  const xp = (r.xp ?? {}) as Record<string, unknown>
  for (const p of PLACES) m.xp[p] = num(xp[p])
  const perks = (r.perks ?? {}) as Record<string, unknown>
  for (const p of PLACES) m.perks[p] = PERKS[p].map((_, t) => { const v = (perks[p] as unknown[] | undefined)?.[t]; return v === 0 || v === 1 ? v : -1 })
  m.finds = FINDS.map((_, k) => Math.floor(num((r.finds as unknown[] | undefined)?.[k])))
  if (typeof r.focus === 'string' && (PLACES as string[]).includes(r.focus) && (r.focus === 'drill' || m[r.focus as Building])) m.focus = r.focus as Place
  const up = (r.up ?? {}) as Record<string, unknown>
  for (const u of UPGRADES) {
    const had = Math.min(50, Math.floor(num(up[u.id])))
    m.up[u.id] = Math.min(u.max, had)
    // levels above the cap, from before there were caps, are paid back
    for (let l = u.max; l < had; l++) m.money += Math.round(u.base * u.growth ** l)
  }
  m.goods = (Array.isArray(r.goods) ? r.goods.slice(0, maxGoods(m)) : []).map((k) => Math.floor(num(k)) % WARES.length)
  m.own = GEAR.map((_, i) => Math.floor(num(Array.isArray(r.own) ? r.own[i] : 0)))
  loadFish(m, r.fish)
  loadBag(m, r)
  loadHero(m, r)
  loadTree(m, r.tree)
  m.raid = loadRaidSave(r.raid)
  loadRooms(m, r)
  m.also = (Array.isArray(r.also) ? r.also : []).filter((p): p is Place => (PLACES as string[]).includes(p) && p !== m.focus && (p === 'drill' || m[p as Building])).slice(0, focusSlots(m) - 1)
  const job = r.job as Job | null | undefined
  const pick = (v: unknown, list: unknown[]) => Math.min(list.length - 1, Math.floor(num(v)))
  m.smeltAutoOn = old || r.smeltAutoOn !== false
  m.ring = pick(r.ring, RINGS); m.making = pick(r.making, RINGS); m.ware = pick(r.ware, WARES)
  m.wareOn = r.wareOn !== false
  if (typeof r.wait === 'number' && GEAR[r.wait]) m.wait = r.wait
  const w = r.worm as Mine['worm'] | undefined
  if (w && Number.isFinite(w.x) && Number.isFinite(w.y)) m.worm = { x: w.x, y: w.y, a: Number.isFinite(w.a) ? w.a : 0, eat: 0 }
  if (m.armory && job && (job.keep === true ? GEAR : WARES)[job.gear]) m.job = { gear: job.gear, keep: job.keep === true, t: num(job.t) }
  m.bars = each(r.bars, maxBars(m)).map(Math.floor)
  if (old && r.smeltAuto === true) m.bars = m.bars.map((n) => n + SMELT_AUTO_BARS)
  if (!r.st) { m.st.dug = m.ore.reduce((a, n) => a + n, 0); m.st.smelted = m.bars.reduce((a, n) => a + n, 0) + m.sold } // saves from before the counts
  // a bar in the runner's hands arrives while the game is closed
  const run = r.runner as Runner | undefined, carried = run?.leg === 'go' ? Math.floor(num(run.metal)) : -1
  m.stock = each(r.stock).map((n, k) => Math.min(MAX_STOCK, Math.floor(n) + (k === carried ? 1 : 0)))
  m.rings = (Array.isArray(r.rings) ? r.rings.slice(0, maxRings(m)) : []).map((k) => Math.floor(num(k)) % RINGS.length)
  m.smelt = num(r.smelt, -1)
  loadLand(m, r)
  // From before skill levels opened things: whatever was already in use stays open, by raising the skill to that level.
  if (!r.perks) {
    const atLeast = (p: Place, lv: number) => { m.xp[p] = Math.max(m.xp[p], XP_AT[Math.min(99, lv)]) }
    atLeast('drill', METALS[m.veins - 1].lv)
    atLeast('forge', Math.max(...METALS.map((q, k) => (k < m.veins ? q.lv : 1))))
    atLeast('jeweler', RINGS[m.ring].lv)
    atLeast('armory', WARES[m.ware].lv)
    atLeast('farm', CROPS[m.sow].lv)
  }
  m.craft = num(r.craft, -1)
  for (const g of Array.isArray(r.field) ? r.field.slice(0, MAX_FIELD) : []) {
    if (g && Number.isFinite(g.x) && Number.isFinite(g.y)) {
      m.field.push({ id: m.nextId++, x: g.x, y: g.y, kind: Math.floor(num(g.kind)) % GEM_KINDS, age: 9 })
    }
  }
  const goal = typeof r.quest === 'number' && r.quest >= 0 ? Math.floor(r.quest) + (r.quest >= STOKE_GOAL && (r.st as Record<string, unknown> | undefined)?.stokes === undefined ? 1 : 0) : -1
  if (goal < 0) skipQuests(m)
  else if (Array.isArray(r.paid)) { m.quest = goal; m.paid = r.paid.filter((p): p is string => typeof p === 'string') }
  else if (goal <= 12) m.quest = goal
  else moveQuests(m, goal)
  openVeins(m)
  return m
}

function placeGem(m: Mine, rnd: () => number, solid: Solid): Gem | null {
  const area = m.gemsFound >= 5 || m.field.length > 2 ? GEM_AREA : FIRST_AREA
  for (let i = 0; i < 60; i++) {
    const x = Math.round((rnd() * 2 - 1) * area.x), y = Math.round(area.top + rnd() * (area.bottom - area.top))
    if (solid(x, y) && m.field.every((g) => Math.hypot(g.x - x, g.y - y) > 60)) return { id: m.nextId++, x, y, kind: Math.floor(rnd() * GEM_KINDS), age: 0 }
  }
  return null
}

/** Advance the game. Returns what happened, for effects. */
/** Add ore, and now and then static ore with it. Returns how many pieces of static ore came up. */
function dig(m: Mine, ore: number, rnd: () => number, ev?: Event[], rolls = ore): number {
  gain(m, 'drill', ore * chances(m).reduce((a, p, k) => a + p / METALS[k].rate, 0), ev)
  seek(m, 'drill', ore, rnd, ev)
  const due = rolls * staticChance(m), n = Math.floor(due) + (rnd() < due % 1 ? 1 : 0)
  m.st.dug += ore
  m.rare += n; m.rareFound += n
  if (m.veins === 1) { m.vein = 0; m.ore[0] += ore; return n }
  const p = chances(m), pieces = Math.floor((m.loose += ore))
  m.loose -= pieces
  if (pieces > 60) { p.forEach((q, k) => { m.ore[k] += pieces * q }); return n } // time away: the average
  for (let i = 0; i < pieces; i++) { let r = rnd(), k = 0; while (k < m.veins - 1 && (r -= p[k]) >= 0) k++; m.ore[k]++; m.vein = k }
  return n
}
export function tick(m: Mine, dt: number, rnd: () => number = Math.random, solid: Solid = () => true): Event[] {
  const ev: Event[] = []
  m.st.time += dt
  if (dig(m, perSec(m) * dt, rnd, ev)) ev.push({ type: 'static' })
  work(m, dt, rnd, ev)
  const done = workRooms(m, dt, rnd)
  if (done) ev.push({ type: 'done', id: done })
  reveal(m, ev)
  crawl(m, dt, ev)
  for (const g of m.field) g.age += dt
  if (m.field.length < MAX_FIELD && (m.nextGem -= dt * gemSpeed(m)) <= 0) {
    m.nextGem = GEM_EVERY[0] + rnd() * (GEM_EVERY[1] - GEM_EVERY[0])
    const gem = placeGem(m, rnd, solid)
    if (gem) { m.field.push(gem); ev.push({ type: 'gem', gem }) }
  }
  return ev
}

/** Buildings show up one after another, and stay once they have. */
function reveal(m: Mine, ev: Event[]) {
  const at = SHOWS_AT
  const due: Record<Building, boolean> = {
    forge: m.st.dug >= at.dug,
    jeweler: m.forge && m.st.smelted >= at.smelted && m.gemsFound >= at.gems,
    armory: m.jeweler && m.money >= at.money,
    forester: m.armory && m.st.gearSold >= at.gearSold,
    farm: m.forester && m.st.wood >= at.wood,
    butcher: m.farm && m.st.crops >= at.crops,
    yard: m.armory && m.own.some((n) => n > 0),
  }
  for (const b of BUILDINGS) if (due[b] && !m.seen[b]) { m.seen[b] = true; ev.push({ type: 'seen', building: b }) }
}
export const allBars = (m: Mine) => m.bars.reduce((a, n) => a + n, 0)
export const offered = (m: Mine, b: Building) => !m[b] && m.seen[b]
/** What is being saved for: the next building, room or house, once ingots or wood are all it still takes. */
export function saving(m: Mine): { name: string; bars: number; wood: number } | null {
  const b = BUILDINGS.find((q) => offered(m, q) && m.gems >= BUILD_COST[q].gems)
  if (b) return { name: b, bars: BUILD_COST[b].bars, wood: BUILD_COST[b].wood }
  const r = ROOMS.find((q) => roomOffered(m, q)), next = r ? ROOM[r] : m.dug.town ? HOUSES[m.houses] : undefined
  if (!next || !canPay(m, { ...next.cost, bars: 0, wood: 0 })) return null
  return { name: r ?? next.name, bars: next.cost.bars ?? 0, wood: next.cost.wood ?? 0 }
}
/** The shops leave what is being saved up; they get what comes in on top. Never if the store is too small to hold both. */
export function holds(m: Mine, of: 'bars' | 'wood', take = 1): boolean {
  const s = saving(m), need = s?.[of] ?? 0
  if (!need) return false
  const room = of === 'wood' ? (m.forester ? maxWood(m) : 0) : m.forge ? maxBars(m) * METALS.filter((_, k) => k < m.veins && metalOpen(m, k)).length : 0
  return room >= need + 6 && (of === 'wood' ? m.wood : allBars(m)) < need + take
}
export const canBuild = (m: Mine, b: Building) => offered(m, b) && m.gems >= BUILD_COST[b].gems && allBars(m) >= BUILD_COST[b].bars && m.wood >= BUILD_COST[b].wood
export function build(m: Mine, b: Building): boolean {
  if (!canBuild(m, b)) return false
  m.gems -= BUILD_COST[b].gems
  m.wood -= BUILD_COST[b].wood
  // plainest metal first
  let due = BUILD_COST[b].bars
  m.bars = m.bars.map((n) => { const k = Math.min(n, due); due -= k; return n - k })
  m[b] = true
  return true
}

/** Move toward a target; true once there. */
function walk(o: { x: number }, to: number, step: number) {
  const d = to - o.x
  o.x = Math.abs(d) <= step ? to : o.x + Math.sign(d) * step
  return o.x === to
}

/** Workplaces that can be heated by hand: the forge's fire, the jeweler's crucible, the weaponsmith's beam. */
export type Hot = 'forge' | 'jeweler' | 'armory'
export const HOT: Hot[] = ['forge', 'jeweler', 'armory']
/** What one tap adds, seconds from full heat to cold, and how much faster it runs at full heat. */
export const HEAT = { tap: 0.2, cool: 300, more: 2 }
/** Speed at full heat; the skill tree raises it, and how long the heat stays. */
export const topHeat = (m: Mine) => 1 + HEAT.more + mod(m, 'blaze')
/** Seconds from full heat to cold. */
export const coolSec = (m: Mine) => HEAT.cool * (1 + mod(m, 'stay'))
export const heatSpeed = (m: Mine, at: Hot) => 1 + (topHeat(m) - 1) * m.heat[at]
/** Is there a piece in the work that heat would speed up? */
export const working = (m: Mine, at: Hot) => m[at] && (at === 'forge' ? m.smelt >= 0 : at === 'jeweler' ? m.craft >= 0 : !!m.job && m.job.t >= FETCH_SEC)
/** A tap on the workplace. Does nothing while there is no work in it. */
export function stoke(m: Mine, at: Hot): boolean {
  if (!working(m, at)) return false
  m.heat[at] = Math.min(1, m.heat[at] + HEAT.tap)
  m.st.stokes++
  return true
}

function work(m: Mine, dt: number, rnd: () => number, ev: Event[]) {
  for (const h of HOT) m.heat[h] = Math.max(0, m.heat[h] - dt / coolSec(m))
  if (m.forge) {
    if (m.smelt < 0 && m.smeltAutoOn) m.melt = autoMetal(m)
    const k = m.melt
    if (m.smelt < 0 && metalOpen(m, k) && m.bars[k] < maxBars(m) && m.ore[k] >= barOre(m)) { if (!roll(fx(m, 'forge', 'save'), rnd)) m.ore[k] -= barOre(m); m.hot = k; m.fueled = m.fuelOn && m.wood > 0 && !holds(m, 'wood'); if (m.fueled) m.wood--; m.smelt = 0 }
    if (m.smelt >= 0 && (m.smelt += dt * heatSpeed(m, 'forge')) >= smeltSec(m)) { m.smelt = -1; m.bars[m.hot] = Math.min(maxBars(m), m.bars[m.hot] + (roll(fx(m, 'forge', 'double'), rnd) ? 2 : 1)); m.st.smelted++; gain(m, 'forge', SMELT_SEC * METALS[m.hot].smelt, ev); ev.push({ type: 'bar' }) }
  }
  if (m.forge && m.jeweler) {
    const r = m.runner
    if (r.leg === 'load') { const k = wanted(m); if (k >= 0 && !holds(m, 'bars')) { m.bars[k]--; r.metal = k; r.leg = 'go' } }
    else if (r.leg === 'go') { if (walk(r, SPOT.jeweler, WALK.runner * dt)) { m.stock[r.metal]++; r.leg = 'back'; ev.push({ type: 'drop' }) } }
    else if (walk(r, SPOT.forge, WALK.runner * dt)) r.leg = 'load'
  }
  // the robot fetching the ingots walks at full speed; only the making slows down out of focus
  if (m.job && (m.job.t += m.job.t < FETCH_SEC ? dt : dt * pace(m, 'armory') * heatSpeed(m, 'armory')) >= FETCH_SEC + gearSec(m)) {
    const { gear, keep } = m.job
    m.job = null
    m.st.gear++
    gain(m, 'armory', FETCH_SEC + GEAR_SEC * (pieceBars({ gear, keep, t: 0 }) ?? 2) + (keep ? 40 : WARES[gear].price / 20), ev)
    let item: Item | undefined
    if (keep) { m.own[gear]++; item = craftItem(m, gear, rnd); if (!stow(m, item) && m.worn[GEAR[gear].stat.slot] < 0) wear(m, item.id) } else { m.goods.push(gear); if (m.goods.length < maxGoods(m) && roll(fx(m, 'armory', 'double'), rnd)) m.goods.push(gear) }
    if (m.wait !== null) { m.job = { gear: m.wait, keep: true, t: 0 }; m.wait = null }
    ev.push({ type: 'gear', gear, keep, item })
  }
  if (m.armory && m.wareOn && wareState(m) === 'ok') { if (!roll(fx(m, 'armory', 'save'), rnd)) pay(m, WARES[m.ware]); m.job = { gear: m.ware, keep: false, t: 0 } }
  if (m.armory) serve(m, 'armory', dt, rnd, ev)
  workLand(m, dt, rnd, ev)
  workYard(m, dt, rnd, ev)
  if (m.farm) serve(m, 'farm', dt, rnd, ev)
  if (m.butcher) serve(m, 'butcher', dt, rnd, ev)
  if (m.jeweler) {
    jewel(m, dt, ev)
    serve(m, 'jeweler', dt, rnd, ev)
  }
  for (const o of m.customers) if (o.state === 'out') walk(o, edge(o.shop), WALK.customer * dt)
  m.customers = m.customers.filter((c) => c.state !== 'out' || c.x !== edge(c.shop))
}

/** The open metal with the most room and enough ore. */
function autoMetal(m: Mine): number {
  let best = m.melt, low = maxBars(m)
  for (let k = 0; k < m.veins; k++) if (metalOpen(m, k) && m.bars[k] < low && m.ore[k] >= barOre(m)) { best = k; low = m.bars[k] }
  return best
}
/** The metal the jeweler needs most for the chosen ring, or -1. */
function wanted(m: Mine): number {
  let best = -1
  RINGS[m.ring].bars.forEach((n, k) => { if (n && m.bars[k] > 0 && m.stock[k] < MAX_STOCK && (best < 0 || m.stock[k] < m.stock[best])) best = k })
  return best
}
const pay = (m: Mine, q: Recipe) => { q.bars.forEach((n, i) => { m.bars[i] -= n }); m.gems -= q.gems; m.rare -= q.rare; m.wood -= q.wood ?? 0; m.hide -= q.hide ?? 0; m.bone -= q.bone ?? 0 }
const affords = (m: Mine, q: Recipe) => q.bars.every((n, i) => m.bars[i] >= n) && m.gems >= q.gems && m.rare >= q.rare && m.wood >= (q.wood ?? 0) && m.hide >= (q.hide ?? 0) && m.bone >= (q.bone ?? 0)

/** The worm crawls to the nearest gem, turning in curves, and works it loose. */
function crawl(m: Mine, dt: number, ev: Event[]) {
  const w = m.worm
  if (!w) return
  const far = (g: Gem) => Math.hypot(g.x - w.x, g.y - w.y)
  const g = m.field.reduce<Gem | null>((b, q) => (!b || far(q) < far(b) ? q : b), null)
  if (g && far(g) < 9) {
    if ((w.eat += dt) < WORM.eat) return
    w.eat = 0
    collect(m, g.id)
    ev.push({ type: 'worm', gem: g })
    return
  }
  w.eat = 0
  // nothing to fetch: loop around slowly where it is
  const want = g ? Math.atan2(g.y - w.y, g.x - w.x) : w.y < 60 ? Math.PI / 2 : w.a + 0.6
  const d = Math.atan2(Math.sin(want - w.a), Math.cos(want - w.a)), turn = dt * (g && far(g) < 45 ? 5 : 0.9), v = WORM.speed * (g ? 1 : 0.4) * dt
  w.a += Math.max(-turn, Math.min(turn, d))
  w.x = Math.max(-GEM_AREA.x, Math.min(GEM_AREA.x, w.x + Math.cos(w.a) * v))
  w.y = Math.max(16, Math.min(GEM_AREA.bottom, w.y + Math.sin(w.a) * v))
}
export function hireWorm(m: Mine): boolean {
  if (m.worm || m.money < WORM.cost) return false
  m.money -= WORM.cost
  m.worm = { x: 60, y: 20, a: Math.PI / 2, eat: 0 }
  return true
}

function jewel(m: Mine, dt: number, ev: Event[]) {
  if (m.craft >= 0 && (m.craft += dt * heatSpeed(m, 'jeweler')) >= craftSec(m)) {
    m.craft = -1
    const kind = m.making
    m.rings.push(kind)
    if (m.rings.length < maxRings(m) && roll(fx(m, 'jeweler', 'double'))) m.rings.push(kind)
    m.st.rings++
    gain(m, 'jeweler', CRAFT_SEC + RINGS[kind].price / 10, ev)
    ev.push({ type: 'ring', kind })
  }
  makeRing(m)
}

/** What a shop has for sale, one entry for each customer. */
const onSale = (m: Mine, shop: Shop): number[] => (shop === 'jeweler' ? m.rings : shop === 'armory' ? m.goods : shop === 'farm' ? baskets(m) : m.meatSell ? Array<number>(m.meat).fill(0) : [])

/** One shop's line of customers. */
function serve(m: Mine, shop: Shop, dt: number, rnd: () => number, ev: Event[]) {
  const items = onSale(m, shop), spots = SPOT.queue[shop]
  // One customer per finished thing, so nobody waits for something that isn't there.
  const line = m.customers.filter((c) => c.shop === shop && c.state !== 'out')
  if (line.length < Math.min(items.length, spots.length)) {
    m.next[shop] -= dt * (1 + mod(m, 'sale'))
    if (m.next[shop] <= 0) {
      m.next[shop] = CUSTOMER_EVERY[0] + rnd() * (CUSTOMER_EVERY[1] - CUSTOMER_EVERY[0])
      const c: Customer = { id: m.nextId++, x: edge(shop), look: Math.floor(rnd() * LOOKS), shop, item: items[line.length], state: 'in', t: 0 }
      m.customers.push(c)
      line.push(c)
    }
  }
  line.forEach((c, i) => { c.state = walk(c, spots[i], WALK.customer * dt) ? 'wait' : 'in' })
  // The first in line buys and leaves, then the rest step up.
  const c = line[0]
  if (c?.state === 'wait' && (c.t += dt) >= BROWSE_SEC) { const paid = sell(m, c); if (paid) ev.push({ type: 'sale', x: c.x, paid }) }
}

/** What the jeweler is waiting for; 'ready' means a click starts a ring. */
export function jewelerState(m: Mine): 'busy' | 'locked' | 'full' | 'bar' | 'gem' | 'static' | 'ready' {
  const q = RINGS[m.ring]
  if (m.craft >= 0) return 'busy'
  if (!ringOpen(m, m.ring)) return 'locked'
  if (m.rings.length >= maxRings(m)) return 'full'
  if (q.bars.some((n, k) => m.stock[k] < n)) return 'bar'
  return m.gems < q.gems ? 'gem' : m.rare < q.rare ? 'static' : 'ready'
}
/** Start one of the chosen rings. */
export function makeRing(m: Mine): boolean {
  if (!m.jeweler || jewelerState(m) !== 'ready') return false
  const q = RINGS[m.ring]
  q.bars.forEach((n, k) => { m.stock[k] -= n })
  if (!roll(fx(m, 'jeweler', 'save'))) m.gems -= q.gems
  m.rare -= q.rare
  m.making = m.ring; m.craft = 0
  return true
}


export function tapDrill(m: Mine, rnd: () => number = Math.random) {
  const ore = perTap(m)
  m.st.taps++
  return { ore, rare: dig(m, ore, rnd, undefined, 1) } // one roll a tap, however much ore it brings
}

export function smeltNext(m: Mine, k: number): boolean {
  if (k >= m.veins || !metalOpen(m, k)) return false
  m.melt = k
  m.smeltAutoOn = false // a choice by hand wins
  return true
}

/** What the weaponsmith is waiting for with the goods for sale. */
export function wareState(m: Mine): 'ok' | 'busy' | 'full' | 'need' | 'locked' | 'saving' {
  if (m.job) return 'busy'
  if (!wareOpen(m, m.ware)) return 'locked'
  if (m.goods.length >= maxGoods(m)) return 'full'
  const q = WARES[m.ware]
  if (holds(m, 'bars', q.bars.reduce((a, n) => a + n, 0)) || (q.wood && holds(m, 'wood', q.wood))) return 'saving'
  return affords(m, q) ? 'ok' : 'need'
}
/** Why you can't order this piece for yourself, or 'ok'. */
export function gearState(m: Mine, g: number): 'ok' | 'busy' | 'need' | 'locked' {
  if (!gearOpen(m, g)) return 'locked'
  if (m.wait !== null || m.job?.keep) return 'busy'
  return affords(m, GEAR[g]) ? 'ok' : 'need'
}
/** Order a piece for yourself: it goes on the bench next, ahead of goods for sale. */
export function makeGear(m: Mine, g: number): boolean {
  if (!m.armory || gearState(m, g) !== 'ok') return false
  pay(m, GEAR[g])
  if (m.job) m.wait = g; else m.job = { gear: g, keep: true, t: 0 }
  return true
}

function earn(m: Mine, paid: number) { m.money += paid; m.st.earned += paid }

/** Ore that can be sold: whole lots, after leaving some for the forge. */
export const keptOre = (m: Mine) => (m.forge ? KEEP_BARS * barOre(m) : 0)
/** Share is how much of the extra to sell (1 = all). */
export const extraOre = (m: Mine, share = 1) => m.ore.map((n) => Math.max(0, Math.floor(((n - keptOre(m)) * share) / ORE_LOT) * ORE_LOT))
export const extraPay = (m: Mine, share = 1) => extraOre(m, share).reduce((sum, n, i) => sum + (n / ORE_LOT) * METALS[i].lot, 0)
export function sellOre(m: Mine, share = 1): number {
  const paid = extraPay(m, share)
  extraOre(m, share).forEach((n, i) => { m.ore[i] -= n })
  earn(m, paid)
  return paid
}
/** How many of n a share sells: at least one while there is any. */
const part = (n: number, share: number) => (n > 0 ? Math.max(1, Math.floor(n * share)) : 0)
export const findsSold = (m: Mine, share = 1) => m.finds.map((n) => part(n, share))
export const findsPay = (m: Mine, share = 1) => findsSold(m, share).reduce((a, n, k) => a + n * FINDS[k].price, 0)
export function sellFinds(m: Mine, share = 1): number {
  const paid = findsPay(m, share)
  findsSold(m, share).forEach((n, k) => { m.finds[k] -= n }); earn(m, paid)
  return paid
}
export const staticSold = (m: Mine, share = 1) => part(m.rare, share)
export function sellStatic(m: Mine, share = 1): number {
  const n = staticSold(m, share), paid = n * STATIC_PRICE
  m.rare -= n; earn(m, paid)
  return paid
}

/** Sell to the customer at the counter. Returns the price paid, or 0. */
function sell(m: Mine, c: Customer): number {
  const { shop } = c, items = onSale(m, shop)
  // what they came for is gone (used up elsewhere, or no longer for sale): take something else, or leave
  if (!items.includes(c.item)) { if (!items.length) { c.state = 'out'; c.item = -1; return 0 } c.item = items[0] }
  c.state = 'out'
  const k = c.item
  let paid: number
  if (shop === 'jeweler') { m.rings.splice(m.rings.indexOf(k), 1); paid = ringPrice(m, k); m.sold++ }
  else if (shop === 'armory') { m.goods.splice(m.goods.indexOf(k), 1); paid = warePrice(m, k); m.st.gearSold++ }
  else if (shop === 'farm') { m.crops[k] -= BASKET; paid = cropPrice(m, k) * BASKET; m.st.cropsSold += BASKET }
  else { m.meat--; paid = meatPrice(m); m.st.meatSold++ }
  earn(m, paid)
  return paid
}

export function collect(m: Mine, id: number): Gem | null {
  const i = m.field.findIndex((g) => g.id === id)
  if (i < 0) return null
  m.gems++
  m.gemsFound++
  return m.field.splice(i, 1)[0]
}

/** Time away (up to 8 hours): the town keeps making and selling at half speed, but nobody learns: XP is for playing. */
export const OFFLINE_SPEED = 0.5
/** The longest stretch away that counts, in seconds. */
export const awayCap = (m: Mine) => OFFLINE_CAP + 3600 * mod(m, 'awaycap')
/** How fast the town runs while away. */
export const awaySpeed = (m: Mine) => OFFLINE_SPEED * (1 + mod(m, 'offline'))
export function offline(m: Mine, seconds: number, rnd: () => number = Math.random) {
  LEARN.on = false
  try { return run(m, Math.min(Math.max(0, seconds), awayCap(m)), awaySpeed(m), rnd) } finally { LEARN.on = true }
}
/** Play s seconds in one go, at a share of full speed. */
export function run(m: Mine, s: number, speed = 1, rnd: () => number = Math.random) {
  const before = { money: m.money, dug: m.st.dug, rare: m.rareFound, lv: totalLevel(m) }
  const step = 1, ev: Event[] = []
  for (let t = 0; t < s; t += step) {
    const dt = Math.min(step, s - t) * speed
    dig(m, perSec(m) * dt, rnd, ev)
    work(m, dt, rnd, ev)
    workRooms(m, Math.min(step, s - t), rnd)
    reveal(m, ev)
    ev.length = 0
  }
  return { seconds: s, ore: m.st.dug - before.dug, rare: m.rareFound - before.rare, money: m.money - before.money, levels: totalLevel(m) - before.lv }
}
