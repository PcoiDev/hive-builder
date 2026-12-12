// What the hive adds up to. Every bonus (gifted bees, active combos,
// beequips, amulets, accessories) goes into one ledger (bonuses.ts), and the
// production estimate runs each bee through it: pollen gathered per second
// by flower color, the tool's pollen, conversion and attack. The bag and
// the accessories' capacity bonuses give the backpack's capacity.
//
// It's an estimate of the steady state: abilities, tokens, boosts and field
// effects depend on what happens in the field and aren't counted.

import {
  buildLedger,
  hiveBonus,
  ledgerLookup,
  type Contribution,
  type Lookup,
  type StatLine,
} from "./bonuses"
import {
  ACCESSORY_BY_ID,
  AMULET_BY_ID,
  BEEQUIP_BY_ID,
  equippedProblem,
  overLimit,
  statLabel,
  statUnit,
  TOOL_BY_ID,
} from "./equip"
import { BEE_BY_ID, MUTATION_BY_ID, parseEffect } from "./hive"
import type {
  Accessory,
  Account,
  Bee,
  BeeColor,
  Combo,
  Hive,
  HiveBee,
  Tool,
} from "./types"

/** What each level past 1 adds, as a share of the base. */
const PER_LEVEL = { gather: 0.05, convert: 0.1, energy: 0.05, speed: 0.03 }
const GIFTED = 1.5
const COLORS: BeeColor[] = ["White", "Red", "Blue"]

type ByColor = Record<BeeColor, number>
const byColor = (value: (color: BeeColor) => number): ByColor => ({
  White: value("White"),
  Red: value("Red"),
  Blue: value("Blue"),
})

const roundHalfUp = (n: number) => Math.floor(n + 0.5)

/** Runs a mutation over a stat if the bee's mutation is for that stat. */
function mutate(bee: HiveBee, stat: string, value: number) {
  const mutation = bee.mutation && MUTATION_BY_ID[bee.mutation.id]
  if (!mutation || mutation.stat !== stat) return value
  return mutation.op === "Add"
    ? value + bee.mutation!.value
    : value * bee.mutation!.value
}

// ---------------------------------------------------------------------------
// The ledger's lines

const slotName = (slot: number) => `slot ${slot + 1}`

function giftedLines(hive: Hive): Contribution[] {
  const types = [
    ...new Set(hive.filter((bee) => bee?.gifted).map((bee) => bee!.bee)),
  ].sort()
  return types.flatMap((id) =>
    BEE_BY_ID[id].perks.map((perk) => ({
      ...hiveBonus(perk.type, perk.op, perk.value, perk.params),
      source: "gifted" as const,
      from: `Gifted ${id} Bee`,
    }))
  )
}

/** Lines in the game's wording ("+20% Capacity"); the rest is text. */
function effectLines(
  effects: string[],
  source: "combo" | "gear",
  from: string
): Contribution[] {
  return effects.flatMap((line) => {
    const effect = parseEffect(line)
    if (effect.kind === "text") return []
    return [
      {
        label: effect.stat,
        unit: effect.kind,
        value: effect.kind === "pct" ? effect.value / 100 : effect.value,
        source,
        from,
      },
    ]
  })
}

const comboLines = (combos: Combo[]) =>
  combos.flatMap((combo) => effectLines(combo.effects, "combo", combo.name))

const wornAccessories = (account: Account) =>
  Object.values(account.gear).flatMap((id) =>
    id && ACCESSORY_BY_ID[id] ? [ACCESSORY_BY_ID[id]] : []
  )

const gearLines = (account: Account) =>
  wornAccessories(account).flatMap((accessory) =>
    effectLines(accessory.effects, "gear", accessory.id)
  )

function beequipLines(hive: Hive, over: Set<string>): Contribution[] {
  return hive.flatMap((bee, slot) => {
    if (!bee?.beequip || equippedProblem(bee, over)) return []
    const beequip = BEEQUIP_BY_ID[bee.beequip.id]
    return beequip.stats.flatMap((stat, index) => {
      const value = bee.beequip!.values[index]
      if (value === null || value === undefined || stat.target !== "hive")
        return []
      return [
        {
          ...hiveBonus(stat.stat, stat.op, value, stat.params),
          source: "beequip" as const,
          from: `${beequip.id} on ${bee.bee} Bee (${slotName(slot)})`,
        },
      ]
    })
  })
}

function amuletLines(account: Account): Contribution[] {
  return Object.values(account.amulets).flatMap((worn) => {
    const amulet = AMULET_BY_ID[worn.id]
    if (!amulet) return []
    return amulet.stats.flatMap((stat, index) => {
      const value = worn.values[index]
      if (value === null || value === undefined) return []
      const unit = statUnit(stat)
      return [
        unit === "unlock"
          ? {
              label: statLabel(stat),
              unit,
              value: 1,
              source: "amulet" as const,
              from: amulet.id,
            }
          : {
              ...hiveBonus(stat.stat, stat.op, value, stat.params),
              source: "amulet" as const,
              from: amulet.id,
            },
      ]
    })
  })
}

// ---------------------------------------------------------------------------
// One bee

/** A beequip's bee stats, when the bee may wear it. */
function wornStats(bee: HiveBee, over: Set<string>) {
  const stats = new Map<string, number>()
  if (!bee.beequip || equippedProblem(bee, over)) return stats
  const beequip = BEEQUIP_BY_ID[bee.beequip.id]
  beequip.stats.forEach((stat, index) => {
    const value = bee.beequip!.values[index]
    if (stat.target === "bee" && value !== null && value !== undefined)
      stats.set(stat.stat, value)
  })
  return stats
}

export interface BeeStats {
  /** Pollen per gather, by flower color, before hive bonuses. */
  gather: ByColor
  /** Pollen per second by flower color, hive bonuses included. */
  pollenPerSec: ByColor
  convert: number
  convertPerSec: number
  convertAtHivePerSec: number
  attack: number
  energy: number
  speed: number
  instant: number
  critChance: number
}

function beeStats(bee: HiveBee, look: Lookup, over: Set<string>): BeeStats {
  const base = BEE_BY_ID[bee.bee]
  const worn = wornStats(bee, over)
  const gear = (stat: string, fallback: number) => worn.get(stat) ?? fallback

  // Gather: a red bee gathers twice as much from red flowers, a blue bee from
  // blue ones; flat bonuses come first, then the multipliers.
  const gatherAdd = mutate(bee, "GatherAmountAdd", 0) + gear("GatherAdd", 0)
  let gatherMul =
    mutate(bee, "GatherAmountMul", 1) + (bee.level - 1) * PER_LEVEL.gather
  if (bee.gifted) gatherMul *= GIFTED
  gatherMul *= gear("GatherMul", 1)
  const gather = byColor((color) => {
    const own =
      base.color === color ? roundHalfUp(base.gather * 2) : base.gather
    return roundHalfUp(
      (own + gatherAdd) * gatherMul * gear(`Gather${color}Mul`, 1)
    )
  })
  const hivePollen = (color: BeeColor) =>
    look.factor("Pollen") *
    look.factor(`${color} Pollen`) *
    look.factor("Bee Gather Pollen") *
    look.factor(`${base.rarity} Bee Pollen`) *
    look.factor(`${base.id} Bee Pollen`) *
    (bee.gifted ? look.factor("Gifted Bee Pollen") : 1)

  // Convert: the hive's convert rate, then the bee's own multipliers.
  const convertRate = look.factor("Convert Rate")
  const convertAmount = (atHive: boolean) => {
    let amount =
      mutate(bee, "BaseConversionRate", base.convert) +
      gear("ConvertAdd", 0) +
      look.flat("Bee Convert Amount")
    if (bee.gifted) amount *= GIFTED
    amount *= convertRate * gear("ConvertMul", 1)
    if (atHive)
      amount *=
        look.factor("Convert Rate at Hive") * gear("ConvertAtHiveMul", 1)
    amount = mutate(bee, "ConversionRateMultiplier", amount)
    return roundHalfUp(amount * (1 + (bee.level - 1) * PER_LEVEL.convert))
  }
  const convert = convertAmount(false)

  // Attack: flat bonuses for every bee and for this bee's color, rarity or
  // kind, then gifted, the mutation, the beequip and the hive's multiplier.
  let attack = 0
  if (base.attack > 0) {
    const colorName = base.color
    attack =
      mutate(bee, "AttackPowerAdd", base.attack) +
      gear("AttackAdd", 0) +
      look.flat("Bee Attack") +
      look.flat(`${colorName} Bee Attack`) +
      look.flat(`${base.rarity} Bee Attack`) +
      look.flat(`${base.id} Bee Attack`)
    if (bee.gifted) attack *= GIFTED
    attack =
      mutate(bee, "AttackPowerMul", attack) *
      gear("AttackMul", 1) *
      look.factor("Bee Attack") *
      look.factor(`${colorName} Bee Attack`)
  }

  return {
    gather,
    pollenPerSec: byColor(
      (color) => (gather[color] / base.gatherTime) * hivePollen(color)
    ),
    convert,
    convertPerSec: convert / base.convertTime,
    convertAtHivePerSec: convertAmount(true) / base.convertTime,
    attack,
    energy:
      base.energy === Infinity
        ? Infinity
        : roundHalfUp(
            (mutate(bee, "MaxEnergy", base.energy) + gear("EnergyAdd", 0)) *
              gear("EnergyMul", 1) *
              (1 + (bee.level - 1) * PER_LEVEL.energy) *
              look.factor("Bee Energy")
          ),
    speed:
      (mutate(bee, "Movespeed", base.speed) + gear("MovespeedAdd", 0)) *
      gear("MovespeedMul", 1) *
      (1 + (bee.level - 1) * PER_LEVEL.speed) *
      look.factor("Bee Movespeed"),
    instant:
      mutate(
        bee,
        "InstantConversion",
        bee.gifted ? base.instant * GIFTED : base.instant
      ) + gear("InstantConversion", 0),
    critChance:
      mutate(bee, "CriticalChance", base.critChance) +
      gear("CriticalChance", 0),
  }
}

// ---------------------------------------------------------------------------
// The tool

export interface ToolStats {
  tool: Tool
  /** Pollen per second by flower color, hive bonuses included. */
  pollenPerSec: ByColor
}

function toolStats(tool: Tool, look: Lookup): ToolStats {
  const perSwing = tool.pollen * tool.patches
  return {
    tool,
    pollenPerSec: byColor(
      (color) =>
        (perSwing / tool.time) *
        (tool.colors[color] ?? 1) *
        look.factor("Pollen") *
        look.factor(`${color} Pollen`) *
        look.factor("Tool Pollen")
    ),
  }
}

// ---------------------------------------------------------------------------
// Capacity: the bag's pollen and the flat bonuses, then the shares and the
// multipliers. A field capacity bonus only counts in fields of its color.

export interface CapacityStats {
  bag: Accessory | null
  /** The bag's own pollen. */
  bagCapacity: number
  /** Flat bonuses: guards, belts, masks. */
  flat: number
  /** Shares and multipliers, as one factor. */
  factor: number
  total: number
  /** In fields of a color with a field capacity bonus. */
  fields: Partial<Record<BeeColor, number>>
}

function capacityStats(account: Account, look: Lookup): CapacityStats {
  const bag = account.gear.bag ? ACCESSORY_BY_ID[account.gear.bag] : undefined
  const own = bag?.capacity ?? 0
  const flat = look.flat("Capacity")
  const factor = look.factor("Capacity")
  const total = (own + flat) * factor
  const fields: CapacityStats["fields"] = {}
  for (const color of COLORS) {
    const field = look.factor(`${color} Field Capacity`)
    if (Math.abs(field - 1) > 1e-9) fields[color] = total * field
  }
  return { bag: bag ?? null, bagCapacity: own, flat, factor, total, fields }
}

// ---------------------------------------------------------------------------
// The hive

export interface HiveStats {
  count: number
  gifted: number
  giftedTypes: number
  averageLevel: number
  colors: Record<Bee["color"], number>
  rarities: Partial<Record<Bee["rarity"], number>>
  ledger: StatLine[]
  bees: {
    pollenPerSec: ByColor
    convertPerSec: number
    convertAtHivePerSec: number
    attack: number
  }
  tool: ToolStats | null
  capacity: CapacityStats
  beequips: { worn: number; problems: { slot: number; text: string }[] }
  perBee: (BeeStats | null)[]
}

/** `combos`: the active ones, each once. */
export function hiveStats(
  hive: Hive,
  combos: Combo[],
  account: Account
): HiveStats {
  const over = overLimit(hive)
  const contributions = [
    ...giftedLines(hive),
    ...comboLines(combos),
    ...beequipLines(hive, over),
    ...amuletLines(account),
    ...gearLines(account),
  ]
  const ledger = buildLedger(contributions)
  const look = ledgerLookup(ledger)
  const tool = account.tool ? TOOL_BY_ID[account.tool] : undefined

  const bees = hive.filter((bee): bee is HiveBee => bee !== null)
  const perBee = hive.map((bee) => (bee ? beeStats(bee, look, over) : null))
  const stats: HiveStats = {
    count: bees.length,
    gifted: bees.filter((bee) => bee.gifted).length,
    giftedTypes: new Set(bees.filter((bee) => bee.gifted).map((bee) => bee.bee))
      .size,
    averageLevel: bees.length
      ? bees.reduce((sum, bee) => sum + bee.level, 0) / bees.length
      : 0,
    colors: { White: 0, Red: 0, Blue: 0 },
    rarities: {},
    ledger,
    bees: {
      pollenPerSec: { White: 0, Red: 0, Blue: 0 },
      convertPerSec: 0,
      convertAtHivePerSec: 0,
      attack: 0,
    },
    tool: tool ? toolStats(tool, look) : null,
    capacity: capacityStats(account, look),
    beequips: { worn: 0, problems: [] },
    perBee,
  }
  for (const [slot, bee] of hive.entries()) {
    if (!bee) continue
    const base = BEE_BY_ID[bee.bee]
    const own = perBee[slot]!
    stats.colors[base.color]++
    stats.rarities[base.rarity] = (stats.rarities[base.rarity] ?? 0) + 1
    for (const color of COLORS)
      stats.bees.pollenPerSec[color] += own.pollenPerSec[color]
    stats.bees.convertPerSec += own.convertPerSec
    stats.bees.convertAtHivePerSec += own.convertAtHivePerSec
    stats.bees.attack += own.attack
    if (bee.beequip) {
      stats.beequips.worn++
      const problem = equippedProblem(bee, over)
      if (problem)
        stats.beequips.problems.push({
          slot,
          text: `${bee.beequip.id} on ${bee.bee} Bee (${slotName(slot)}): ${problem}`,
        })
    }
  }
  return stats
}
