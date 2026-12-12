// The shapes the hive builder works with: the game data (bees, mutations,
// combos) and the hive the visitor builds out of it.

export type Rarity =
  "Common" | "Rare" | "Epic" | "Legendary" | "Mythic" | "Event"

export type BeeColor = "White" | "Red" | "Blue"

/** One stat a gifted bee adds to the whole hive, once per bee type. */
export interface Perk {
  type: string
  /** Mul perks multiply (x1.2), Add perks add (+5%, +1). */
  op: "Mul" | "Add"
  value: number
  /** Narrows the perk to a tag or a color, e.g. Bomb pollen or Red pollen. */
  params?: Record<string, string>
}

export interface Bee {
  id: string
  rarity: Rarity
  color: BeeColor
  /** Pollen per gather, every `gatherTime` seconds. */
  gather: number
  gatherTime: number
  /** Pollen turned into honey per convert, every `convertTime` seconds. */
  convert: number
  convertTime: number
  attack: number
  energy: number
  speed: number
  critChance: number
  /** Share of gathered pollen turned into honey on the spot. */
  instant: number
  /** What the bee does better or worse than a Basic Bee, as the game says it. */
  bonuses: string
  /** The gifted hive bonus, as the game says it. */
  gifted: string
  perks: Perk[]
  abilities: string[]
  /** Roblox decal id of the bee's face. */
  face: number
  /** The color the face is drawn in. */
  faceTint: "dark" | "red" | "blue" | "light"
}

export interface Mutation {
  id: string
  name: string
  /** Mutations of the same group count as the same one for combos. */
  group: string
  stat: string
  op: "Mul" | "Add"
  step: number
  /** Lowest roll, at level 1 and at the max level. */
  min: [number, number]
  /** Highest roll, at level 1 and at the max level. */
  max: [number, number]
}

export interface ComboSlot {
  /** Column, from 1 on the left. */
  c: number
  /** Row, from 1 at the bottom. */
  r: number
  bee: string
  gifted?: boolean
}

export interface Combo {
  id: string
  name: string
  /** Outline color, also the name's color. */
  color: string
  /** Every bee in the combo needs at least this level. */
  level: number
  /** Every bee in the combo needs a mutation of this group. */
  mutation: string | null
  slots: ComboSlot[]
  /** One line per effect: "+20% Capacity", "Fetch lobs Buzz Bomb"… */
  effects: string[]
}

// ---------------------------------------------------------------------------
// Beequips, tools and amulets

/** What a beequip or an amulet asks of the bee it goes on. */
export interface Requirements {
  Lvl?: number
  Color?: BeeColor
  Types?: string[]
  Rarities?: Rarity[]
  Gifted?: boolean
  /** true: any mutation; a string: a mutation of that stat. */
  Mutation?: boolean | string
  MutationGroup?: string
  /** The bee needs an ability whose name holds one of these. */
  AbilityTags?: string[]
}

/** Hive bonus parameters: which color, tag or field a bonus is for. */
export type BonusParams = Record<string, string | string[]>

/**
 * One stat a beequip can carry. `bee` stats change the bee wearing it
 * (ConvertAdd, GatherMul…), `hive` stats are hive bonuses (PollenBonus…),
 * `ability` ones teach the bee an ability (on or off).
 */
export interface BeequipStat {
  key: string
  target: "bee" | "hive" | "ability"
  stat: string
  op: "Add" | "Mul"
  params?: BonusParams
  /** What a fresh beequip rolls; null when only waxes add the stat. */
  base: [number, number] | null
  /** The full range, waxes included. */
  min: number
  max: number
  step: number
  /** Every copy has it; the others only some copies roll. */
  always: boolean
  /** Only a Caustic Wax adds it. */
  caustic?: boolean
}

export interface Beequip {
  id: string
  rarity: string
  /** How many a hive can wear at once. */
  limit: number
  description: string
  requires: Requirements
  image: string | null
  /** False for beequips the wiki has no stat table for yet. */
  documented: boolean
  stats: BeequipStat[]
}

/** A beequip on a bee: its rolled values, one per stat, null if absent. */
export interface HiveBeequip {
  id: string
  values: (number | null)[]
}

export interface Tool {
  id: string
  /** Pollen per patch per swing. */
  pollen: number
  /** Patches per swing. */
  patches: number
  /** Seconds per swing. */
  time: number
  /** Multipliers by flower color. */
  colors: Partial<Record<BeeColor, number>>
  shop: string
  image: string | null
}

export interface AmuletStat {
  key: string
  /** The amulet's stat slot it belongs to; a pool shares one slot. */
  slot: number
  stat: string
  op: "Add" | "Mul"
  params?: BonusParams
  min: number
  max: number
  step: number
  /** In a pool: how many of the pool the game picks. */
  pick?: number
  /** A fixed stat only some amulets roll. */
  optional?: boolean
}

export interface Amulet {
  id: string
  /** One amulet per group: Star, Moon, Ant… */
  group: string
  tier: string
  stats: AmuletStat[]
}

/** Where an accessory goes on the player; one of each at a time. */
export type AccessorySlot =
  "bag" | "mask" | "belt" | "boots" | "leftGuard" | "rightGuard"

export interface Accessory {
  id: string
  slot: AccessorySlot
  /** Pollen the bag holds; bags only. */
  capacity?: number
  /** One line per stat, the game's wording: "x1.5 Blue Pollen". */
  effects: string[]
  image: string | null
}

export interface AccountAmulet {
  id: string
  values: (number | null)[]
}

/** What the player has besides the hive. */
export interface Account {
  tool: string | null
  /** By amulet group. */
  amulets: Record<string, AccountAmulet>
  /** The accessory worn in each slot, by id. */
  gear: Partial<Record<AccessorySlot, string>>
}

/** A bee placed in the hive. */
export interface HiveBee {
  bee: string
  gifted: boolean
  level: number
  mutation?: { id: string; value: number }
  beequip?: HiveBeequip
}

/** The 50 slots, bottom row first, left to right; null is an empty slot. */
export type Hive = (HiveBee | null)[]
