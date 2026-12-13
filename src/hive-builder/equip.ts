// Beequips, tools, amulets and accessories: looking them up, what a fresh
// one rolls, who can wear a beequip, how their stats read, and the account
// (tool, amulets and accessories) saved and shared.

import { ACCESSORIES } from "./accessories"
import { BEEQUIPS } from "./beequips"
import {
  bonusLabel,
  bonusUnit,
  formatValue,
  lowerIsBetter,
  type Unit,
} from "./bonuses"
import { AMULETS, TOOLS } from "./gear"
import { BEE_BY_ID, MUTATION_BY_ID } from "./hive"
import type {
  Accessory,
  AccessorySlot,
  Account,
  AccountAmulet,
  Amulet,
  AmuletStat,
  Beequip,
  BeequipStat,
  Hive,
  HiveBee,
  HiveBeequip,
  Tool,
} from "./types"

export const BEEQUIP_BY_ID: Record<string, Beequip> = Object.fromEntries(
  BEEQUIPS.map((beequip) => [beequip.id, beequip])
)
export const TOOL_BY_ID: Record<string, Tool> = Object.fromEntries(
  TOOLS.map((tool) => [tool.id, tool])
)
export const AMULET_BY_ID: Record<string, Amulet> = Object.fromEntries(
  AMULETS.map((amulet) => [amulet.id, amulet])
)
export const ACCESSORY_BY_ID: Record<string, Accessory> = Object.fromEntries(
  ACCESSORIES.map((accessory) => [accessory.id, accessory])
)
/** The accessory slots in the order the account tab lists them. */
export const ACCESSORY_SLOTS: { slot: AccessorySlot; label: string }[] = [
  { slot: "bag", label: "Bag" },
  { slot: "mask", label: "Mask" },
  { slot: "belt", label: "Belt" },
  { slot: "boots", label: "Boots" },
  { slot: "leftGuard", label: "Left guard" },
  { slot: "rightGuard", label: "Right guard" },
]

/** Amulet groups in the game's order, each with its tiers. */
export const AMULET_GROUPS = [...new Set(AMULETS.map((a) => a.group))].map(
  (group) => ({
    group,
    amulets: AMULETS.filter((amulet) => amulet.group === group),
  })
)

const snap = (value: number, step: number) => {
  const digits = (String(step).split(".")[1] ?? "").length
  return Number((Math.round(value / step) * step).toFixed(digits))
}

/** A value kept inside a stat's range and on its step. */
export function clampStat(
  stat: { min: number; max: number; step: number },
  value: number
) {
  const low = Math.min(stat.min, stat.max)
  const high = Math.max(stat.min, stat.max)
  return snap(Math.min(high, Math.max(low, value)), stat.step)
}

// ---------------------------------------------------------------------------
// Beequip stats

const BEE_STAT_NAMES: Record<string, string> = {
  ConvertAdd: "Convert Amount",
  ConvertMul: "Convert Amount",
  GatherAdd: "Gather Amount",
  GatherMul: "Gather Amount",
  GatherRedMul: "Red Gather Amount",
  GatherWhiteMul: "White Gather Amount",
  GatherBlueMul: "Blue Gather Amount",
  EnergyAdd: "Energy",
  EnergyMul: "Energy",
  AttackAdd: "Attack",
  AttackMul: "Attack",
  MovespeedAdd: "Movespeed",
  MovespeedMul: "Movespeed",
  CriticalChance: "Critical Chance",
  CriticalPower: "Critical Power",
  SuperCritChance: "Super-Crit Chance",
  SuperCritPower: "Super-Crit Power",
  AbilityRate: "Ability Rate",
  AbilityPollen: "Ability Pollen",
  ConvertAtHiveMul: "Convert Amount at Hive",
  MarkDur: "Mark Duration",
  FlameChance: "Flame Chance",
  BubbleChance: "Bubble Chance",
  BombPollen: "Bomb Pollen",
  BuzzBombPollen: "Buzz Bomb Pollen",
  FlamePollen: "Flame Pollen",
  BubblePollen: "Bubble Pollen",
  BlueBombPollen: "Blue Bomb Pollen",
  RedBombPollen: "Red Bomb Pollen",
  GatherPollinationChance: "Pollination Chance",
  InstantConversion: "Instant Conversion",
}

/** Bee stats that are chances or shares: 0.05 reads +5%. */
const BEE_PCT = new Set([
  "CriticalChance",
  "CriticalPower",
  "SuperCritChance",
  "SuperCritPower",
  "FlameChance",
  "BubbleChance",
  "GatherPollinationChance",
  "InstantConversion",
])

export function statLabel(stat: BeequipStat | AmuletStat) {
  if ("target" in stat && stat.target === "bee")
    return BEE_STAT_NAMES[stat.stat] ?? stat.stat
  if ("target" in stat && stat.target === "ability") return stat.stat
  return bonusLabel(stat.stat, stat.params)
}

export function statUnit(stat: BeequipStat | AmuletStat): Unit {
  if ("target" in stat && stat.target === "ability") return "unlock"
  if ("target" in stat && stat.target === "bee") {
    if (BEE_PCT.has(stat.stat)) return "pct"
    return stat.op === "Add" ? "flat" : "mul"
  }
  return bonusUnit(stat.stat, stat.op)
}

/** The stat's share is a reduction: "-3% Monster Respawn Time". */
export const statReduces = (stat: BeequipStat | AmuletStat) =>
  statUnit(stat) === "pct" && lowerIsBetter(statLabel(stat))

/**
 * A stat's value the way it reads: the data stores a reduction as a positive
 * share, which the game shows with a minus.
 */
export function formatStatValue(stat: BeequipStat | AmuletStat, value: number) {
  return formatValue(
    statUnit(stat),
    statReduces(stat) ? -Math.abs(value) : value
  )
}

/** "+25 Convert Amount", "x1.2 Red Pollen", "Inferno". */
export function formatStat(stat: BeequipStat | AmuletStat, value: number) {
  const unit = statUnit(stat)
  if (unit === "unlock") return `Learns ${statLabel(stat)}`
  return `${formatStatValue(stat, value)} ${statLabel(stat)}`
}

const middle = (
  stat: { min: number; max: number; step: number },
  range: [number, number]
) => clampStat(stat, (range[0] + range[1]) / 2)

/** A fresh beequip: the stats every copy has, each at its middle roll. */
export function newBeequip(id: string): HiveBeequip {
  const beequip = BEEQUIP_BY_ID[id]
  return {
    id,
    values: beequip.stats.map((stat) =>
      stat.always && stat.base ? middle(stat, stat.base) : null
    ),
  }
}

/** The value a stat gets when switched on. */
export function defaultStatValue(stat: BeequipStat | AmuletStat) {
  if ("target" in stat) {
    if (stat.target === "ability") return 1
    return middle(stat, stat.base ?? [stat.min, stat.min])
  }
  return middle(stat, [stat.min, stat.max])
}

// ---------------------------------------------------------------------------
// Who can wear what

/** Why a bee can't wear a beequip, or null when it can. */
export function beequipProblem(beequip: Beequip, bee: HiveBee): string | null {
  const info = BEE_BY_ID[bee.bee]
  const need = beequip.requires
  if (need.Lvl && bee.level < need.Lvl) return `Needs level ${need.Lvl}`
  if (need.Types && !need.Types.includes(bee.bee))
    return `Only ${need.Types.join(", ")}`
  if (need.Rarities && !need.Rarities.includes(info.rarity))
    return `Only ${need.Rarities.join(", ")} bees`
  if (need.Color && info.color !== need.Color) return `Only ${need.Color} bees`
  if (need.Gifted && !bee.gifted) return "Needs a gifted bee"
  const group = bee.mutation ? MUTATION_BY_ID[bee.mutation.id]?.group : null
  if (need.Mutation === true && !group) return "Needs a mutation"
  if (typeof need.Mutation === "string" && group !== need.Mutation)
    return `Needs ${need.Mutation} mutation`
  if (need.MutationGroup && group !== need.MutationGroup)
    return `Needs ${need.MutationGroup} mutation`
  if (
    need.AbilityTags &&
    !need.AbilityTags.some((tag) =>
      info.abilities.some((ability) => ability.includes(tag))
    )
  )
    return `Needs a ${need.AbilityTags.join(" or ")} ability`
  return null
}

/** Beequips worn past their hive limit, by id. */
export function overLimit(hive: Hive) {
  const counts = new Map<string, number>()
  for (const bee of hive) {
    if (bee?.beequip)
      counts.set(bee.beequip.id, (counts.get(bee.beequip.id) ?? 0) + 1)
  }
  return new Set(
    [...counts].flatMap(([id, count]) =>
      count > (BEEQUIP_BY_ID[id]?.limit ?? Infinity) ? [id] : []
    )
  )
}

/** Why a placed beequip doesn't count, or null when it does. */
export function equippedProblem(bee: HiveBee, over: Set<string>) {
  if (!bee.beequip) return null
  const beequip = BEEQUIP_BY_ID[bee.beequip.id]
  if (!beequip) return "Unknown beequip"
  if (over.has(beequip.id)) return `Max ${beequip.limit} per hive`
  return beequipProblem(beequip, bee)
}

/** A short summary of what's written on a beequip. */
export function beequipLines(worn: HiveBeequip) {
  const beequip = BEEQUIP_BY_ID[worn.id]
  if (!beequip) return []
  return beequip.stats.flatMap((stat, index) => {
    const value = worn.values[index]
    return value === null || value === undefined
      ? []
      : [{ stat, value, text: formatStat(stat, value) }]
  })
}

// ---------------------------------------------------------------------------
// Amulets

/** A fresh amulet: its sure stats at their middle, the first picks of each pool. */
export function newAmulet(id: string): AccountAmulet {
  const amulet = AMULET_BY_ID[id]
  const taken = new Map<number, number>()
  return {
    id,
    values: amulet.stats.map((stat) => {
      if (stat.optional) return null
      if (stat.pick) {
        const count = taken.get(stat.slot) ?? 0
        if (count >= stat.pick) return null
        taken.set(stat.slot, count + 1)
      }
      return defaultStatValue(stat)
    }),
  }
}

/** How many stats of an amulet's pool are on. */
export function poolCount(
  amulet: Amulet,
  values: (number | null)[],
  slot: number
) {
  return amulet.stats.filter(
    (stat, index) => stat.slot === slot && values[index] !== null
  ).length
}

// ---------------------------------------------------------------------------
// The account, saved on this device and in exports

export const emptyAccount = (): Account => ({
  tool: null,
  amulets: {},
  gear: {},
})

/** Checks an account read from storage or a file, dropping what's unknown. */
export function cleanAccount(raw: unknown): Account {
  const account = emptyAccount()
  if (!raw || typeof raw !== "object") return account
  const input = raw as Partial<Account>
  if (typeof input.tool === "string" && TOOL_BY_ID[input.tool])
    account.tool = input.tool
  for (const id of Object.values(input.gear ?? {})) {
    const accessory = ACCESSORY_BY_ID[id ?? ""]
    if (accessory) account.gear[accessory.slot] = accessory.id
  }
  for (const entry of Object.values(input.amulets ?? {})) {
    const amulet = AMULET_BY_ID[entry?.id ?? ""]
    if (!amulet) continue
    account.amulets[amulet.group] = {
      id: amulet.id,
      values: amulet.stats.map((stat, index) => {
        const value = entry.values?.[index]
        return typeof value === "number" ? clampStat(stat, value) : null
      }),
    }
  }
  return account
}

/** Checks a beequip read from a link or a file. */
export function cleanBeequip(raw: unknown): HiveBeequip | undefined {
  if (!raw || typeof raw !== "object") return undefined
  const input = raw as Partial<HiveBeequip>
  const beequip = BEEQUIP_BY_ID[input.id ?? ""]
  if (!beequip) return undefined
  return {
    id: beequip.id,
    values: beequip.stats.map((stat, index) => {
      const value = input.values?.[index]
      return typeof value === "number" ? clampStat(stat, value) : null
    }),
  }
}
