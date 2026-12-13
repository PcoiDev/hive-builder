// Every hive bonus in one ledger: gifted bees, combos, beequips, amulets,
// accessories and the tool each add lines, the ledger names each stat the way the game does
// and adds them up per stat, keeping who gave what.
//
// How a stat adds up: percentages add (+10% and +20% make +30%), multipliers
// from the same kind of source merge the same way (x1.1 and x1.2 gifted make
// x1.3), and multipliers from different kinds multiply. Flat numbers add.

import type { BonusParams } from "./types"

export type Unit = "pct" | "flat" | "mul" | "unlock"

export type SourceKind =
  "gifted" | "combo" | "beequip" | "amulet" | "gear" | "tool"

export const SOURCE_KINDS: SourceKind[] = [
  "gifted",
  "combo",
  "beequip",
  "amulet",
  "gear",
  "tool",
]

export const SOURCE_LABEL: Record<SourceKind, string> = {
  gifted: "Gifted",
  combo: "Combos",
  beequip: "Beequips",
  amulet: "Amulets",
  gear: "Accessories",
  tool: "Tool",
}

// ---------------------------------------------------------------------------
// Names

const TYPE_NAMES: Record<string, string> = {
  PollenBonus: "Pollen",
  ContainerSpaceMultiplier: "Capacity",
  ContainerSpace: "Capacity",
  BaseProductionRate: "Convert Rate",
  ConversionAtHive: "Convert Rate at Hive",
  BeeAttack: "Bee Attack",
  BeeAttackMultiplier: "Bee Attack",
  CriticalChance: "Critical Chance",
  CriticalPower: "Critical Power",
  SuperCritChance: "Super-Crit Chance",
  SuperCritPower: "Super-Crit Power",
  BeeAbilityRate: "Ability Rate",
  PollenConversion: "Instant Conversion",
  HoneyAtHive: "Honey at Hive",
  HoneyFromTokens: "Honey From Tokens",
  MaxBeeEnergy: "Bee Energy",
  BeeMovespeedMultiplier: "Bee Movespeed",
  PlayerMovespeed: "Player Movespeed",
  Luck: "Loot Luck",
  TicketChance: "Ticket Chance",
  TreatBondMultiplier: "Bond From Treats",
  BattleBondMultiplier: "Bond From Battle",
  CollectorPollenMultiplier: "Tool Pollen",
  MovementCollection: "Movement Collection",
  PollenValue: "Honey Per Pollen",
  GooAmount: "Goo",
  GooConversion: "Instant Goo Conversion",
  DamageReduction: "Defense",
  MonsterCooldownReduction: "Monster Respawn Time",
  NectarMultiplier: "Nectar",
  AbilityTokenLifespan: "Ability Token Lifespan",
  MarkDurationMultiplier: "Mark Duration",
  BombPollen: "Bomb Pollen",
  HoneyFromInstantConversion: "Honey From Instant Conversion",
  HoneyPerGoo: "Honey Per Goo",
  PollenPreserved: "Pollen Preserved",
  AbilityDupeChance: "Ability Duplication Chance",
  BombPower: "Bomb Power",
  BubbleDurationMultiplier: "Bubble Duration",
  FlameDurationMultiplier: "Flame Duration",
  BaseConversionRate: "Bee Convert Amount",
}

/** Hive bonus types whose Add is a plain number, not a share. */
const FLAT_TYPES = new Set([
  "ContainerSpace",
  "BeeAttack",
  "PlayerMovespeed",
  "MovementCollection",
  "BaseConversionRate",
])

/** Stats where less is better: a reduction reads as a minus. */
const LOWER_IS_BETTER = new Set(["Monster Respawn Time"])

/** A stat where less is better, whose share reads with a minus. */
export const lowerIsBetter = (label: string) => LOWER_IS_BETTER.has(label)

const spaced = (type: string) => type.replace(/([a-z])([A-Z])/g, "$1 $2")

const colorName = (color: string) => (color === "Colorless" ? "White" : color)

/** The game's name for a hive bonus: "Red Pollen", "Blue Field Capacity"… */
export function bonusLabel(type: string, params?: BonusParams) {
  const p = params ?? {}
  const color = typeof p.Color === "string" ? colorName(p.Color) : undefined
  const tag = typeof p.Tag === "string" ? p.Tag : undefined
  const zone = typeof p.Zone === "string" ? p.Zone : undefined
  if (type === "PlayerAbility") return String(p.Ability)
  const name = TYPE_NAMES[type] ?? spaced(type)
  switch (type) {
    case "PollenBonus":
      return tag
        ? `${tag} Pollen`
        : zone
          ? `${zone} Pollen`
          : color
            ? `${color} Pollen`
            : name
    case "ContainerSpaceMultiplier":
    case "ContainerSpace":
      return zone
        ? `${zone} Capacity`
        : color
          ? `${color} Field Capacity`
          : name
    case "PollenConversion":
      return tag
        ? `Instant ${tag} Conversion`
        : zone
          ? `Instant ${zone} Conversion`
          : color
            ? `Instant ${color} Conversion`
            : name
    default:
      return color ? `${color} ${name}` : zone ? `${zone} ${name}` : name
  }
}

export function bonusUnit(type: string, op: "Add" | "Mul"): Unit {
  if (type === "PlayerAbility") return "unlock"
  if (op === "Mul") return "mul"
  return FLAT_TYPES.has(type) ? "flat" : "pct"
}

/** A bonus as a ledger line's label, unit and value. */
export function hiveBonus(
  type: string,
  op: "Add" | "Mul",
  value: number,
  params?: BonusParams
) {
  const label = bonusLabel(type, params)
  const unit = bonusUnit(type, op)
  // A respawn reduction of 0.15 is "-15% Monster Respawn Time".
  const signed =
    LOWER_IS_BETTER.has(label) && unit === "pct" ? -Math.abs(value) : value
  return { label, unit, value: signed }
}

/** Names the combos, the accessories and the game use for the same stat. */
const ALIASES: Record<string, string> = {
  "Pollen From Bee Gathering": "Bee Gather Pollen",
  "Convert Amount": "Bee Convert Amount",
  "Convert Rate At Hive": "Convert Rate at Hive",
  "Bee Ability Rate": "Ability Rate",
  "Colorless Bee Attack": "White Bee Attack",
  "Super Crit Chance": "Super-Crit Chance",
  "Super Crit Power": "Super-Crit Power",
  "Monster Respawn Times": "Monster Respawn Time",
}

export const canonicalLabel = (label: string) => ALIASES[label] ?? label

// ---------------------------------------------------------------------------
// Categories, in the order the stats tab lists them.

export const CATEGORIES = [
  "Pollen",
  "Capacity",
  "Conversion",
  "Ability pollen",
  "Combat",
  "Bees",
  "Fields",
  "Player",
  "Player abilities",
] as const
export type Category = (typeof CATEGORIES)[number]

const FIELD = /(Field|Patch|Forest)\b(?! Capacity$)/

export function categoryOf(label: string, unit: Unit): Category {
  if (unit === "unlock") return "Player abilities"
  if (/Capacity$/.test(label)) return "Capacity"
  if (FIELD.test(label)) return "Fields"
  if (/Conversion|Convert|Honey/.test(label)) return "Conversion"
  if (
    /^(White |Red |Blue )?Pollen$|^(Bee Gather|Tool|Gifted Bee|\w+ Bee) Pollen$/.test(
      label
    )
  ) {
    return /Ability|Event Bee/.test(label) ? "Ability pollen" : "Pollen"
  }
  if (/Pollen$/.test(label)) return "Ability pollen"
  if (/Attack|Crit|Defense|Respawn/.test(label)) return "Combat"
  if (/Player|Movement|Jump|Luck|Ticket|Goo|Nectar|Collector/.test(label))
    return "Player"
  return "Bees"
}

// ---------------------------------------------------------------------------
// The ledger

export interface Contribution {
  label: string
  unit: Unit
  /** A share for pct (0.2 is +20%), a factor for mul, a number for flat. */
  value: number
  source: SourceKind
  /** Who gives it: "Gifted Basic Bee", "Pinecone on slot 12"… */
  from: string
}

export interface SourceTotal {
  source: SourceKind
  flat: number
  pct: number
  /** Merged within the source: x1.1 and x1.2 make x1.3. */
  mul: number
  items: Contribution[]
}

export interface StatLine {
  label: string
  category: Category
  flat: number
  pct: number
  mul: number
  unlock: boolean
  sources: SourceTotal[]
  /** The stat's change as one factor: (1 + pct) x mul. */
  factor: number
  tone: "bonus" | "malus"
}

/** The main stats first in their category, then the rest A to Z. */
const FIRST = [
  "Pollen",
  "White Pollen",
  "Red Pollen",
  "Blue Pollen",
  "Bee Gather Pollen",
  "Tool Pollen",
  "Convert Rate",
  "Convert Rate at Hive",
  "Instant Conversion",
  "Capacity",
  "Bee Attack",
  "Critical Chance",
  "Critical Power",
]
const rank = (label: string) => {
  const at = FIRST.indexOf(label)
  return at === -1 ? FIRST.length : at
}

export function buildLedger(contributions: Contribution[]) {
  const lines = new Map<string, StatLine>()
  for (const item of contributions) {
    const label = canonicalLabel(item.label)
    let line = lines.get(label)
    if (!line) {
      line = {
        label,
        category: categoryOf(label, item.unit),
        flat: 0,
        pct: 0,
        mul: 1,
        unlock: false,
        sources: [],
        factor: 1,
        tone: "bonus",
      }
      lines.set(label, line)
    }
    let source = line.sources.find((entry) => entry.source === item.source)
    if (!source) {
      source = { source: item.source, flat: 0, pct: 0, mul: 1, items: [] }
      line.sources.push(source)
    }
    source.items.push({ ...item, label })
    if (item.unit === "flat") source.flat += item.value
    else if (item.unit === "pct") source.pct += item.value
    else if (item.unit === "mul") source.mul += item.value - 1
    else line.unlock = true
  }
  for (const line of lines.values()) {
    line.sources.sort(
      (a, b) => SOURCE_KINDS.indexOf(a.source) - SOURCE_KINDS.indexOf(b.source)
    )
    line.flat = line.sources.reduce((sum, source) => sum + source.flat, 0)
    line.pct = line.sources.reduce((sum, source) => sum + source.pct, 0)
    line.mul = line.sources.reduce((product, source) => product * source.mul, 1)
    line.factor = (1 + line.pct) * line.mul
    const worse = LOWER_IS_BETTER.has(line.label)
      ? line.pct > 0
      : line.factor < 1 || line.flat < 0
    line.tone = worse ? "malus" : "bonus"
  }
  return [...lines.values()].sort(
    (a, b) =>
      CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) ||
      rank(a.label) - rank(b.label) ||
      a.label.localeCompare(b.label)
  )
}

/** Looks a stat up: its factor, flat total, or nothing when no one adds it. */
export function ledgerLookup(lines: StatLine[]) {
  const byLabel = new Map(lines.map((line) => [line.label, line]))
  return {
    line: (label: string) => byLabel.get(label),
    factor: (label: string) => byLabel.get(label)?.factor ?? 1,
    pct: (label: string) => byLabel.get(label)?.pct ?? 0,
    flat: (label: string) => byLabel.get(label)?.flat ?? 0,
  }
}
export type Lookup = ReturnType<typeof ledgerLookup>

// ---------------------------------------------------------------------------
// Formatting

const trim = (n: number, digits: number) =>
  Number(n.toFixed(digits)).toLocaleString("en-US", {
    maximumFractionDigits: digits,
  })

export function formatPct(share: number) {
  const pct = share * 100
  const digits = Math.abs(pct) < 10 && pct % 1 !== 0 ? 1 : 0
  return `${pct < 0 ? "−" : "+"}${trim(Math.abs(pct), digits)}%`
}

export const formatMul = (factor: number) => `×${trim(factor, 2)}`

export const formatFlat = (n: number) =>
  `${n < 0 ? "−" : "+"}${trim(Math.abs(n), Math.abs(n) < 10 ? 2 : 0)}`

export function formatValue(unit: Unit, value: number) {
  if (unit === "pct") return formatPct(value)
  if (unit === "mul") return formatMul(value)
  if (unit === "flat") return formatFlat(value)
  return "Unlocked"
}

/** A line's total, the way the stats tab shows it. */
export function formatLine(
  line: Pick<StatLine, "flat" | "pct" | "mul" | "unlock" | "factor">
) {
  if (line.unlock) return { main: "Unlocked", parts: [] as string[] }
  const parts: string[] = []
  if (line.flat) parts.push(formatFlat(line.flat))
  if (line.pct) parts.push(formatPct(line.pct))
  if (Math.abs(line.mul - 1) > 1e-9) parts.push(formatMul(line.mul))
  // Both a share and a multiplier: the combined factor says it in one go.
  if (line.pct && Math.abs(line.mul - 1) > 1e-9 && !line.flat)
    return { main: formatMul(line.factor), parts }
  return { main: parts.join(" "), parts: parts.length > 1 ? parts : [] }
}

export function formatSource(
  source: Pick<SourceTotal, "flat" | "pct" | "mul">
) {
  const parts: string[] = []
  if (source.flat) parts.push(formatFlat(source.flat))
  if (source.pct) parts.push(formatPct(source.pct))
  if (Math.abs(source.mul - 1) > 1e-9) parts.push(formatMul(source.mul))
  return parts.join(" ")
}
