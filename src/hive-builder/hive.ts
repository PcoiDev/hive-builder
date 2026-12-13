// The hive itself: where each slot sits, placing bees and combos, finding the
// combos the hive completes (or nearly does), adding up their effects, and
// the hive as a link.

import { BEEQUIPS } from "./beequips"
import { BEES, MAX_LEVEL, MUTATIONS } from "./bees"
import { COMBOS } from "./combos"
import { cleanBeequip } from "./equip"
import type { Bee, Combo, ComboSlot, Hive, HiveBee, Mutation } from "./types"

export const COLS = 5
export const ROWS = 10
export const SLOT_COUNT = COLS * ROWS
/** A new hive has 25 slots; more unlock, bottom row first, up to 50. */
export const MIN_SLOTS = 25

export const clampSize = (size: number) =>
  Math.min(SLOT_COUNT, Math.max(MIN_SLOTS, Math.round(size) || SLOT_COUNT))

export const BEE_BY_ID: Record<string, Bee> = Object.fromEntries(
  BEES.map((bee) => [bee.id, bee])
)
export const MUTATION_BY_ID: Record<string, Mutation> = Object.fromEntries(
  MUTATIONS.map((mutation) => [mutation.id, mutation])
)
export const COMBO_BY_ID: Record<string, Combo> = Object.fromEntries(
  COMBOS.map((combo) => [combo.id, combo])
)

export const emptyHive = (): Hive =>
  Array<HiveBee | null>(SLOT_COUNT).fill(null)

// ---------------------------------------------------------------------------
// Geometry. The hive is 5 columns of 10 flat-topped hexagons, and the even
// columns sit half a cell higher than the odd ones. Working in "doubled"
// rows (up = 2 × row, +1 on even columns) turns that stagger into plain
// integer steps: two cells are neighbours when their columns differ by 1 and
// their ups by 1, or their columns match and their ups differ by 2.

export function slotOf(c: number, r: number) {
  return (r - 1) * COLS + (c - 1)
}

export function cellOf(slot: number) {
  return { c: (slot % COLS) + 1, r: Math.floor(slot / COLS) + 1 }
}

export const upOf = (c: number, r: number) => (c % 2 === 0 ? 2 * r + 1 : 2 * r)

/** The highest `up` in the hive, the top of column 2 or 4. */
export const TOP_UP = upOf(2, ROWS)

/** Center of a cell, for hexagons of circumradius 1, y pointing down. */
export function cellCenter(c: number, r: number) {
  return { x: (c - 1) * 1.5, y: ((TOP_UP - upOf(c, r)) * Math.sqrt(3)) / 2 }
}

/** Edges of a flat-topped hexagon, with the `up` step to the cell across each. */
export const EDGES = [
  { angle: 30, dc: 1, du: 1 },
  { angle: 90, dc: 0, du: 2 },
  { angle: 150, dc: -1, du: 1 },
  { angle: 210, dc: -1, du: -1 },
  { angle: 270, dc: 0, du: -2 },
  { angle: 330, dc: 1, du: -1 },
]

/**
 * Where a combo's cells land when its cell `anchor` goes on `slot`: one entry
 * per combo cell, null for a cell that would fall off the hive. A combo keeps
 * its shape and orientation, it only slides.
 */
export function placeCombo(
  combo: Combo,
  anchor: number,
  slot: number,
  /** Slots the hive has unlocked; the rest count as off the hive. */
  size = SLOT_COUNT
): (number | null)[] {
  const from = combo.slots[anchor]
  const to = cellOf(slot)
  const dc = to.c - from.c
  const du = upOf(to.c, to.r) - upOf(from.c, from.r)
  return combo.slots.map((cell) => {
    const c = cell.c + dc
    const up = upOf(cell.c, cell.r) + du
    const r = c % 2 === 0 ? (up - 1) / 2 : up / 2
    if (c < 1 || c > COLS || r < 1 || r > ROWS || !Number.isInteger(r))
      return null
    const placed = slotOf(c, r)
    return placed < size ? placed : null
  })
}

/**
 * Where `slot` lands when the cell `from` is moved onto `to`, the whole
 * group sliding with it the way `placeCombo` slides a combo; null when it
 * falls off the hive or past the unlocked slots. Used to paste copied bees
 * in the shape they were copied in.
 */
export function shiftSlot(
  slot: number,
  from: number,
  to: number,
  size = SLOT_COUNT
): number | null {
  const a = cellOf(from)
  const b = cellOf(to)
  const cell = cellOf(slot)
  const c = cell.c + b.c - a.c
  const up = upOf(cell.c, cell.r) + upOf(b.c, b.r) - upOf(a.c, a.r)
  const r = c % 2 === 0 ? (up - 1) / 2 : up / 2
  if (c < 1 || c > COLS || r < 1 || r > ROWS || !Number.isInteger(r))
    return null
  const placed = slotOf(c, r)
  return placed < size ? placed : null
}

// ---------------------------------------------------------------------------
// Editing. Event bees are one of a kind: placing one takes it off the slot
// it was on.

export const isEventBee = (id: string) => BEE_BY_ID[id]?.rarity === "Event"

export function setSlot(hive: Hive, slot: number, bee: HiveBee | null): Hive {
  const next = hive.slice()
  if (bee && isEventBee(bee.bee)) {
    next.forEach((other, index) => {
      if (index !== slot && other?.bee === bee.bee) next[index] = null
    })
  }
  next[slot] = bee
  return next
}

/** The id of the first mutation of a group, the one a combo asks for. */
export function mutationForGroup(group: string) {
  return MUTATIONS.find((mutation) => mutation.group === group)
}

/** The rolls a mutation can have at a level, rounded to its step. */
export function mutationRange(mutation: Mutation, level: number) {
  const t = (level - 1) / (MAX_LEVEL - 1)
  const lerp = ([a, b]: [number, number]) => a + (b - a) * t
  const snap = (value: number) =>
    Number((Math.round(value / mutation.step) * mutation.step).toFixed(2))
  return { min: snap(lerp(mutation.min)), max: snap(lerp(mutation.max)) }
}

export function clampMutationValue(
  mutation: Mutation,
  level: number,
  value: number
) {
  const { min, max } = mutationRange(mutation, level)
  const snapped = Number(
    (Math.round(value / mutation.step) * mutation.step).toFixed(2)
  )
  return Math.min(max, Math.max(min, snapped))
}

/** A bee at another level, its mutation roll kept within that level's range. */
export function withLevel(bee: HiveBee, level: number): HiveBee {
  const next = Math.min(MAX_LEVEL, Math.max(1, Math.round(level) || 1))
  const mutation = bee.mutation && MUTATION_BY_ID[bee.mutation.id]
  return {
    ...bee,
    level: next,
    mutation:
      bee.mutation && mutation
        ? {
            id: mutation.id,
            value: clampMutationValue(mutation, next, bee.mutation.value),
          }
        : undefined,
  }
}

/** How a mutation roll reads: "+12% Convert Amount", "+3 Movespeed". */
export function formatMutation(mutation: Mutation, value: number) {
  if (mutation.op === "Mul")
    return `+${Math.round((value - 1) * 100)}% ${mutation.name}`
  if (mutation.step < 0.1)
    return `+${Math.round(value * 100)}% ${mutation.name}`
  return `+${value} ${mutation.name}`
}

/** Drops a combo's bees on the hive, keeping what each slot already had. */
export function applyCombo(
  hive: Hive,
  combo: Combo,
  slots: number[],
  defaults: { gifted: boolean; level: number }
): Hive {
  const mutation = combo.mutation ? mutationForGroup(combo.mutation) : undefined
  let next = hive
  combo.slots.forEach((cell, index) => {
    next = setSlot(
      next,
      slots[index],
      beeForCell(next[slots[index]], cell, combo, defaults, mutation)
    )
  })
  return next
}

/** The bee a combo cell needs, built from what's there if it's the same bee. */
export function beeForCell(
  current: HiveBee | null,
  cell: ComboSlot,
  combo: Combo,
  defaults: { gifted: boolean; level: number },
  mutation = combo.mutation ? mutationForGroup(combo.mutation) : undefined
): HiveBee {
  const same = current?.bee === cell.bee ? current : null
  const level = Math.max(combo.level, same?.level ?? defaults.level)
  const keepMutation =
    same?.mutation &&
    (!mutation || MUTATION_BY_ID[same.mutation.id]?.group === mutation.group)
  return {
    bee: cell.bee,
    gifted: Boolean(cell.gifted || (same ? same.gifted : defaults.gifted)),
    level,
    beequip: same?.beequip,
    mutation: keepMutation
      ? same.mutation
      : mutation
        ? { id: mutation.id, value: mutationRange(mutation, level).min }
        : undefined,
  }
}

// ---------------------------------------------------------------------------
// Combos in the hive

export function cellMatches(
  bee: HiveBee | null,
  cell: ComboSlot,
  combo: Combo
) {
  if (!bee || bee.bee !== cell.bee) return false
  if (cell.gifted && !bee.gifted) return false
  if (bee.level < combo.level) return false
  if (
    combo.mutation &&
    MUTATION_BY_ID[bee.mutation?.id ?? ""]?.group !== combo.mutation
  )
    return false
  return true
}

/** Every spot a combo fits on a full hive, with its highest slot. */
function placements(combo: Combo) {
  const all: { slots: number[]; top: number }[] = []
  for (let slot = 0; slot < SLOT_COUNT; slot++) {
    const placed = placeCombo(combo, 0, slot)
    if (placed.every((s) => s !== null))
      all.push({ slots: placed as number[], top: Math.max(...placed) })
  }
  return all
}

const PLACEMENTS: Record<string, { slots: number[]; top: number }[]> =
  Object.fromEntries(COMBOS.map((combo) => [combo.id, placements(combo)]))

/** Every spot a combo fits on a hive of `size` slots, as one slot per cell. */
export function comboPlacements(combo: Combo, size = SLOT_COUNT) {
  return PLACEMENTS[combo.id].flatMap(({ slots, top }) =>
    top < size ? [slots] : []
  )
}

/**
 * The combos the hive completes, each once. The quick version of
 * `findCombos` for the optimizer, which asks thousands of times: it stops at
 * a combo's first spot that matches and at a spot's first wrong cell.
 */
export function activeCombos(hive: Hive, size = SLOT_COUNT): Combo[] {
  const found: Combo[] = []
  for (const combo of COMBOS) {
    for (const { slots, top } of PLACEMENTS[combo.id]) {
      if (top >= size) continue
      let ok = true
      for (let index = 0; index < slots.length; index++) {
        if (!cellMatches(hive[slots[index]], combo.slots[index], combo)) {
          ok = false
          break
        }
      }
      if (ok) {
        found.push(combo)
        break
      }
    }
  }
  return found
}

export interface ActiveCombo {
  combo: Combo
  slots: number[]
}

export interface NearCombo extends ActiveCombo {
  /** Indexes in `combo.slots` of the cells that aren't right yet. */
  missing: number[]
}

/**
 * How many wrong cells still count as close: one for any combo, two for a
 * combo of four cells or more (two of three wrong is barely a start).
 */
const nearLimit = (combo: Combo) => (combo.slots.length >= 4 ? 2 : 1)

/**
 * The combos the hive completes, and those a bee or two away from it. A
 * combo whose bees sit in two spots shows up twice, but its bonus counts
 * once. A close combo is listed once, at its spot needing the fewest bees.
 */
export function findCombos(hive: Hive, size = SLOT_COUNT) {
  const active: ActiveCombo[] = []
  const near: NearCombo[] = []
  for (const combo of COMBOS) {
    const limit = nearLimit(combo)
    let nearest: NearCombo | null = null
    let found = false
    for (const { slots, top } of PLACEMENTS[combo.id]) {
      if (top >= size) continue
      // Stop past the limit: that spot is neither a match nor close.
      const missing: number[] = []
      for (
        let index = 0;
        index < slots.length && missing.length <= limit;
        index++
      ) {
        if (!cellMatches(hive[slots[index]], combo.slots[index], combo))
          missing.push(index)
      }
      if (missing.length === 0) {
        active.push({ combo, slots })
        found = true
      } else if (
        missing.length <= limit &&
        (!nearest || missing.length < nearest.missing.length)
      )
        nearest = { combo, slots, missing }
    }
    if (nearest && !found) near.push(nearest)
  }
  near.sort((a, b) => a.missing.length - b.missing.length)
  return { active, near }
}

// ---------------------------------------------------------------------------
// Effects. Lines that start with a number add up across combos, the way the
// game merges bonuses: +10% and +20% make +30%, x1.1 and x1.2 make x1.3.

export type Effect =
  | {
      kind: "pct" | "flat" | "mul"
      value: number
      stat: string
      tone: "bonus" | "malus"
      text: string
    }
  | { kind: "text"; text: string; tone: "effect" }

export function parseEffect(text: string): Effect {
  const match = /^([+\-x])(\d+(?:\.\d+)?)(%?)\s+(.+)$/.exec(text)
  // "+20% chance for Red Bomb to lob Red Bomb" starts with a number but is a
  // trigger, not a stat: nothing to add it to.
  if (!match || /\b(chance|lob|lobs|when|per|to)\b/.test(match[4]))
    return { kind: "text", text, tone: "effect" }
  const [, sign, number, percent, stat] = match
  const value = Number(number) * (sign === "-" ? -1 : 1)
  return {
    kind: sign === "x" ? "mul" : percent ? "pct" : "flat",
    value: sign === "x" ? Number(number) : value,
    stat,
    tone:
      sign === "-" || (sign === "x" && Number(number) < 1) ? "malus" : "bonus",
    text,
  }
}

export interface EffectTotal {
  stat: string
  kind: "pct" | "flat" | "mul"
  value: number
  tone: "bonus" | "malus"
  from: string[]
}

export function formatTotal(total: Pick<EffectTotal, "kind" | "value">) {
  const round = (n: number) => Math.round(n * 100) / 100
  if (total.kind === "mul") return `x${round(total.value)}`
  const sign = total.value < 0 ? "-" : "+"
  return `${sign}${round(Math.abs(total.value))}${total.kind === "pct" ? "%" : ""}`
}

/** The numbers summed per stat, and the other effects listed as they are. */
export function totalEffects(combos: Combo[]) {
  const totals = new Map<string, EffectTotal>()
  const others: { text: string; combo: Combo }[] = []
  for (const combo of combos) {
    for (const line of combo.effects) {
      const effect = parseEffect(line)
      if (effect.kind === "text") {
        others.push({ text: effect.text, combo })
        continue
      }
      const key = `${effect.kind}:${effect.stat.toLowerCase()}`
      const total = totals.get(key)
      if (!total) {
        totals.set(key, {
          stat: effect.stat,
          kind: effect.kind,
          value: effect.value,
          tone: effect.tone,
          from: [combo.name],
        })
      } else {
        total.value =
          effect.kind === "mul"
            ? total.value + (effect.value - 1)
            : total.value + effect.value
        total.tone = (effect.kind === "mul" ? total.value < 1 : total.value < 0)
          ? "malus"
          : "bonus"
        total.from.push(combo.name)
      }
    }
  }
  const list = [...totals.values()].sort(
    (a, b) =>
      Number(a.tone === "malus") - Number(b.tone === "malus") ||
      a.stat.localeCompare(b.stat)
  )
  return { totals: list, others }
}

// ---------------------------------------------------------------------------
// The hive as a link: one item per bee, `slot.Bee.level` plus `g` when
// gifted and `.Mutation.value` when mutated, items joined by `_`. A beequip
// follows a `~`: its place in the beequip list, then its values in order,
// `!` between them, empty for a stat it doesn't have.

const BEEQUIP_INDEX = new Map(
  BEEQUIPS.map((beequip, index) => [beequip.id, index])
)

export function encodeHive(hive: Hive) {
  return hive
    .map((bee, slot) => {
      if (!bee) return null
      let item = `${slot}.${bee.bee}.${bee.level}${bee.gifted ? "g" : ""}`
      if (bee.mutation) item += `.${bee.mutation.id}.${bee.mutation.value}`
      if (bee.beequip && BEEQUIP_INDEX.has(bee.beequip.id)) {
        const values = bee.beequip.values.map((value) => value ?? "")
        while (values.length && values.at(-1) === "") values.pop()
        item += `~${[BEEQUIP_INDEX.get(bee.beequip.id), ...values].join("!")}`
      }
      return item
    })
    .filter(Boolean)
    .join("_")
}

function decodeBeequip(text: string | undefined) {
  if (!text) return undefined
  const [indexText, ...values] = text.split("!")
  const beequip = BEEQUIPS[Number(indexText)]
  if (!beequip) return undefined
  return cleanBeequip({
    id: beequip.id,
    values: beequip.stats.map((_, index) =>
      values[index] ? Number(values[index]) : null
    ),
  })
}

export function decodeHive(text: string): Hive | null {
  if (!text) return null
  let hive = emptyHive()
  for (const entry of text.split("_")) {
    const [item, beequipText] = entry.split("~")
    const [slotText, id, levelText, mutationId, ...valueParts] = item.split(".")
    const slot = Number(slotText)
    if (!Number.isInteger(slot) || slot < 0 || slot >= SLOT_COUNT) continue
    if (!BEE_BY_ID[id]) continue
    const level = Math.min(
      MAX_LEVEL,
      Math.max(1, Number.parseInt(levelText ?? "1", 10) || 1)
    )
    const bee: HiveBee = {
      bee: id,
      level,
      gifted: levelText?.endsWith("g") ?? false,
    }
    const beequip = decodeBeequip(beequipText)
    if (beequip) bee.beequip = beequip
    const mutation = MUTATION_BY_ID[mutationId ?? ""]
    if (mutation) {
      bee.mutation = {
        id: mutation.id,
        value: clampMutationValue(
          mutation,
          level,
          Number(valueParts.join("."))
        ),
      }
    }
    hive = setSlot(hive, slot, bee)
  }
  return hive
}

// ---------------------------------------------------------------------------
// Combo colors: what colors of bees a combo needs, so a blue hive can aim at
// the combos it can build. Blue, Red and White take bees of that color only;
// Cyan takes blue and white bees, Pink red and white ones; Purple needs red
// and blue bees together.

export type ComboHue = "Blue" | "Red" | "White" | "Purple" | "Cyan" | "Pink"

export const COMBO_HUES: {
  id: ComboHue
  label: string
  /** The color's swatch: one dot, or one per bee color it takes. */
  swatch: string[]
  hint: string
}[] = [
  { id: "Blue", label: "Blue", swatch: ["#3b8ed1"], hint: "Blue bees only." },
  { id: "Red", label: "Red", swatch: ["#f3492d"], hint: "Red bees only." },
  {
    id: "White",
    label: "White",
    swatch: ["#e4e4e7"],
    hint: "White bees only.",
  },
  {
    id: "Purple",
    label: "Purple",
    swatch: ["#a855f7"],
    hint: "Red and blue bees together.",
  },
  {
    id: "Cyan",
    label: "Cyan",
    swatch: ["#22d3ee"],
    hint: "Blue and white bees.",
  },
  {
    id: "Pink",
    label: "Pink",
    swatch: ["#f472b6"],
    hint: "Red and white bees.",
  },
]

export function hueOf(combo: Combo): ComboHue {
  const colors = new Set(combo.slots.map((cell) => BEE_BY_ID[cell.bee].color))
  const red = colors.has("Red")
  const blue = colors.has("Blue")
  const white = colors.has("White")
  if (red && blue) return "Purple"
  if (blue) return white ? "Cyan" : "Blue"
  if (red) return white ? "Pink" : "Red"
  return "White"
}

export const COMBO_HUE: Record<string, ComboHue> = Object.fromEntries(
  COMBOS.map((combo) => [combo.id, hueOf(combo)])
)
