// The hive optimizer: looks for a hive that scores higher on one goal (most
// combos, pollen, conversion, attack or capacity) and hands it back to be
// previewed, then applied or dropped.
//
// Three ways to change the hive:
// - "arrange" only moves the bees already there, so the visitor ends up with
//   the same bees, beequips and mutations, lined up into more combos;
// - "build" places combo bees, either around the bees already there (keep)
//   or over them, with the level and gifted the visitor picks;
// - "trim" keeps every combo the hive makes with fewer bees: it moves them so
//   combos share bees (two combos that each need a Bomber can share one),
//   and takes off the copies that are no longer needed, to free slots.
//
// The search is simulated annealing: try a small change, keep it if the
// score goes up, and sometimes keep it even if it goes down, less and less
// often as the run goes on, so it can climb out of a dead end early. It runs
// in slices of a few milliseconds so the page stays responsive.
//
// It hands back several proposals rather than one hive: for each number of
// changed slots, the best hive seen that changes that many, cut down to the
// ones that beat every smaller change. So "+1 combo, 2 bees moved" sits next
// to "+5 combos, 40 bees moved", and the visitor picks. The run is split in
// passes that charge a price per changed slot, high then low, so the search
// spends time near the hive as it is too, not only far from it.

import { ledgerLookup } from "./bonuses"
import { COMBOS } from "./combos"
import {
  activeCombos,
  BEE_BY_ID,
  beeForCell,
  COMBO_HUE,
  COMBO_HUES,
  cellMatches,
  comboPlacements,
  findCombos,
  isEventBee,
  mutationForGroup,
  parseEffect,
  SLOT_COUNT,
  type ComboHue,
} from "./hive"
import { hiveStats } from "./stats"
import type { Account, Combo, Hive, HiveBee } from "./types"

export type Goal = "combos" | "pollen" | "convert" | "attack" | "capacity"
export type Mode = "arrange" | "build" | "trim"

export const GOALS: { id: Goal; label: string; hint: string }[] = [
  {
    id: "combos",
    label: "Most combos",
    hint: "As many as possible.",
  },
  {
    id: "pollen",
    label: "Pollen",
    hint: "Pollen /s, bees and tool.",
  },
  {
    id: "convert",
    label: "Conversion",
    hint: "Honey made /s.",
  },
  { id: "attack", label: "Bee attack", hint: "The hive's total bee attack." },
  {
    id: "capacity",
    label: "Capacity",
    hint: "Bag, accessories and capacity bonuses.",
  },
]

export interface OptimizeOptions {
  mode: Mode
  goal: Goal
  size: number
  account: Account
  /** Slots the optimizer must leave as they are. */
  locked: ReadonlySet<number>
  /** Build: what the bees it places start with. */
  defaults: { gifted: boolean; level: number }
  /** How long to search, in tries. */
  iterations: number
  /** Deep search: more rounds of direct tries. */
  deep?: boolean
  /** Build: the most slots it may fill or replace; none is no limit. */
  maxNew?: number | null
  /** Combos goal: count only combos of these bee colors; empty is all. */
  hues: readonly ComboHue[]
  /** Combos the visitor doesn't want, by id: never built, broken if there. */
  avoid?: readonly string[]
}

export interface Score {
  /** Every active combo. */
  combos: number
  /**
   * The combos the goal counts: those of the chosen colors, less the ones
   * whose malus hurts the hive (see `unwanted`).
   */
  aimed: number
  /** Active combos whose malus hits a pollen color the hive relies on. */
  unwanted: number
  /** Active combos the visitor asked to avoid. */
  avoided: number
  /** The goal's number: combos, pollen/s, convert/s, attack or capacity. */
  metric: number
}

export interface OptimizeResult {
  hive: Hive
  /** The best proposal of the run. */
  best: boolean
  /** The colors the combos goal counted; empty is all. */
  hues: readonly ComboHue[]
  before: Score
  after: Score
  gained: Combo[]
  lost: Combo[]
  /** Slots the result changes. */
  changed: number[]
  /** Trim: the bees taken off. */
  freed: number
}

/** What the goal's number is called. */
export const METRIC_NAME: Record<Goal, string> = {
  combos: "Combos",
  pollen: "Pollen /s",
  convert: "Convert /s",
  attack: "Bee attack",
  capacity: "Capacity",
}

/** "blue + cyan combos", or "combos" for every color. */
export function combosName(hues: readonly ComboHue[]) {
  if (hues.length === 0) return "combos"
  const labels = COMBO_HUES.filter((hue) => hues.includes(hue.id)).map((hue) =>
    hue.label.toLowerCase()
  )
  return `${labels.join(" + ")} combos`
}

/** A result in a few words: "12 → 17 combos", "Pollen /s +8.4%". */
export function resultSummary(result: OptimizeResult, goal: Goal) {
  if (goal === "combos")
    return `${result.before.aimed} → ${result.after.aimed} ${combosName(result.hues)}${
      result.after.unwanted < result.before.unwanted ? ", malus combo gone" : ""
    }${result.after.avoided < result.before.avoided ? ", avoided combo gone" : ""}`
  const { before, after } = result
  if (before.metric <= 0) return `${METRIC_NAME[goal]} up`
  const change = (after.metric / before.metric - 1) * 100
  return `${METRIC_NAME[goal]} ${change >= 0 ? "+" : ""}${change.toFixed(1)}%`
}

// ---------------------------------------------------------------------------
// Scoring

const inHues = (combo: Combo, hues: readonly ComboHue[]) =>
  hues.length === 0 || hues.includes(COMBO_HUE[combo.id])

type PollenColor = "White" | "Red" | "Blue"
const POLLEN_COLORS: PollenColor[] = ["White", "Red", "Blue"]

/** The bee colors each combo color is made of. */
const HUE_COLORS: Record<ComboHue, PollenColor[]> = {
  White: ["White"],
  Red: ["Red"],
  Blue: ["Blue"],
  Purple: ["Red", "Blue"],
  Cyan: ["Blue", "White"],
  Pink: ["Red", "White"],
}

/**
 * The pollen colors each combo's maluses cut: Getting Revenge's "-30% Blue
 * Pollen" cuts blue; a plain "Pollen" malus would cut all three.
 */
const MALUS_COLORS = new Map<string, PollenColor[]>(
  COMBOS.flatMap((combo) => {
    const colors = new Set<PollenColor>()
    for (const line of combo.effects) {
      const effect = parseEffect(line)
      if (effect.tone !== "malus") continue
      const match = /^(?:(White|Red|Blue) )?Pollen$/.exec(effect.stat)
      if (!match) continue
      if (match[1]) colors.add(match[1] as PollenColor)
      else POLLEN_COLORS.forEach((color) => colors.add(color))
    }
    return colors.size ? [[combo.id, [...colors]]] : []
  })
)

/**
 * The combos the combos goal should count against the hive rather than for
 * it: those whose malus cuts a pollen color the hive relies on. That's a
 * color of the combo colors aimed for, or with every color aimed for, one
 * that makes up a quarter of the hive's bees (all of them when the hive is
 * nearly empty, as there's nothing yet to tell).
 */
function unwantedCombos(hive: Hive, options: OptimizeOptions) {
  const relied = new Set<PollenColor>()
  if (options.hues.length > 0) {
    options.hues.forEach((hue) =>
      HUE_COLORS[hue].forEach((color) => relied.add(color))
    )
  } else {
    const bees = hive
      .slice(0, options.size)
      .flatMap((bee) => (bee ? [BEE_BY_ID[bee.bee]?.color] : []))
    if (bees.length < 5) POLLEN_COLORS.forEach((color) => relied.add(color))
    for (const color of POLLEN_COLORS)
      if (bees.filter((c) => c === color).length >= bees.length / 4)
        relied.add(color)
  }
  const unwanted = new Set<string>()
  for (const [id, colors] of MALUS_COLORS)
    if (colors.some((color) => relied.has(color))) unwanted.add(id)
  return unwanted
}

function score(
  hive: Hive,
  options: OptimizeOptions,
  unwantedIds: ReadonlySet<string>,
  avoidIds: ReadonlySet<string>
): Score {
  const combos = activeCombos(hive, options.size)
  let aimed = 0
  let unwanted = 0
  let avoided = 0
  for (const combo of combos) {
    if (avoidIds.has(combo.id)) avoided++
    else if (unwantedIds.has(combo.id)) unwanted++
    else if (inHues(combo, options.hues)) aimed++
  }
  const counts = { combos: combos.length, aimed, unwanted, avoided }
  if (options.goal === "combos") return { ...counts, metric: aimed }
  const stats = hiveStats(hive, combos, options.account)
  let metric = 0
  switch (options.goal) {
    case "pollen": {
      const own = stats.bees.pollenPerSec
      const tool = stats.tool?.pollenPerSec
      metric =
        own.White +
        own.Red +
        own.Blue +
        (tool ? tool.White + tool.Red + tool.Blue : 0)
      break
    }
    case "convert":
      metric = stats.bees.convertPerSec
      break
    case "attack":
      metric = stats.bees.attack
      break
    case "capacity":
      // Without a bag or flat bonus there's no pollen count: the factor.
      metric =
        stats.capacity.total > 0
          ? stats.capacity.total
          : ledgerLookup(stats.ledger).factor("Capacity")
      break
  }
  return { ...counts, metric }
}

/** What an avoided combo costs: more than any hive could make up for. */
const AVOID_COST = 1000

/**
 * What the annealing climbs. Combos count in whole steps; the other goals in
 * log units, so a 1% gain weighs the same on a small hive as on a big one,
 * with the combo count to break ties.
 */
function energy(score: Score, goal: Goal) {
  // The other combos only break ties between hives with as many aimed ones;
  // a combo whose malus hurts the hive costs as much as an aimed one gains.
  // (The other goals already feel its malus in their numbers.)
  // An avoided combo costs more than anything else can make up for.
  const others = score.combos - score.unwanted - score.avoided
  const avoided = score.avoided * AVOID_COST
  if (goal === "combos")
    return score.aimed - score.unwanted + others * 1e-3 - avoided
  return Math.log(Math.max(score.metric, 1e-9)) + others * 1e-4 - avoided
}

/** Start and end temperatures, in the same units as `energy`. */
const TEMPERATURE: Record<"combos" | "ratio", [number, number]> = {
  combos: [0.6, 0.02],
  ratio: [0.03, 0.0005],
}

/**
 * Two slots hold the same bee: same kind, gifted, level, mutation and
 * beequip. Swapping two such bees changes nothing the visitor would see.
 */
function sameBee(a: HiveBee | null, b: HiveBee | null) {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.bee === b.bee &&
    a.gifted === b.gifted &&
    a.level === b.level &&
    a.beequip === b.beequip &&
    a.mutation?.id === b.mutation?.id &&
    a.mutation?.value === b.mutation?.value
  )
}

/** The slots within the hive's size whose bee differs from `start`. */
function changedSlots(hive: Hive, start: Hive, size: number) {
  const changed: number[] = []
  for (let slot = 0; slot < size; slot++)
    if (!sameBee(hive[slot], start[slot])) changed.push(slot)
  return changed
}

function changedCount(hive: Hive, start: Hive, size: number) {
  let count = 0
  for (let slot = 0; slot < size; slot++)
    if (!sameBee(hive[slot], start[slot])) count++
  return count
}

// ---------------------------------------------------------------------------
// Changes the search tries

const pick = <T>(list: readonly T[]) =>
  list[Math.floor(Math.random() * list.length)]

interface Context {
  options: OptimizeOptions
  start: Hive
  /** Slots that may change, within the hive's size. */
  free: number[]
  freeSet: Set<number>
  /** Combos worth trying: each of their cells has a bee that could fill it. */
  combos: Combo[]
}

/** Swaps two slots the optimizer may touch; one of them holds a bee. */
function swapMove(hive: Hive, context: Context): Hive | null {
  const withBee = context.free.filter((slot) => hive[slot] !== null)
  if (withBee.length === 0 || context.free.length < 2) return null
  const a = pick(withBee)
  const b = pick(context.free)
  if (a === b) return null
  const next = hive.slice()
  next[a] = hive[b]
  next[b] = hive[a]
  return next
}

/**
 * Arrange: picks a combo and a spot for it, and swaps the bees it needs into
 * that spot from elsewhere in the hive. Fails if the hive lacks one of them.
 */
function gatherMove(hive: Hive, context: Context): Hive | null {
  const combo = pick(context.combos)
  if (!combo) return null
  const spots = comboPlacements(combo, context.options.size)
  if (spots.length === 0) return null
  return gatherAt(hive, context, combo, pick(spots))
}

/**
 * Swaps the bees `combo` needs into `slots`. With `spare`, it takes them
 * first from slots outside it (bees no combo uses), so it breaks less.
 */
function gatherAt(
  hive: Hive,
  context: Context,
  combo: Combo,
  slots: number[],
  spare?: ReadonlySet<number>
): Hive | null {
  const next = hive.slice()
  const taken = new Set<number>()
  for (let index = 0; index < slots.length; index++) {
    const target = slots[index]
    const cell = combo.slots[index]
    if (cellMatches(next[target], cell, combo)) {
      taken.add(target)
      continue
    }
    if (!context.freeSet.has(target)) return null
    // A bee that fits the cell, from a slot this combo isn't using.
    let sources = context.free.filter(
      (slot) =>
        !taken.has(slot) &&
        !slots.includes(slot) &&
        cellMatches(next[slot], cell, combo)
    )
    if (spare) {
      const unused = sources.filter((slot) => spare.has(slot))
      if (unused.length) sources = unused
    }
    // Or one in a cell of this spot still waiting for its own bee.
    const fallback = slots.filter(
      (slot, at) =>
        at > index &&
        context.freeSet.has(slot) &&
        cellMatches(next[slot], cell, combo)
    )
    const from = sources.length ? pick(sources) : pick(fallback)
    if (from === undefined) return null
    ;[next[target], next[from]] = [next[from], next[target]]
    taken.add(target)
  }
  return next
}

/**
 * Build: drops a combo's bees on a spot. Slots the optimizer may not touch
 * must already hold the right bee, and a one-of-a-kind event bee held by such
 * a slot elsewhere can't be used.
 */
function placeMove(hive: Hive, context: Context): Hive | null {
  const combo = pick(context.combos)
  const spots = comboPlacements(combo, context.options.size)
  if (spots.length === 0) return null
  return placeAt(hive, context, combo, pick(spots))
}

function placeAt(
  hive: Hive,
  context: Context,
  combo: Combo,
  slots: number[]
): Hive | null {
  const mutation = combo.mutation ? mutationForGroup(combo.mutation) : undefined
  const next = hive.slice()
  for (let index = 0; index < slots.length; index++) {
    const slot = slots[index]
    const cell = combo.slots[index]
    if (cellMatches(next[slot], cell, combo)) continue
    if (!context.freeSet.has(slot)) return null
    if (isEventBee(cell.bee)) {
      for (let other = 0; other < next.length; other++) {
        if (other === slot || next[other]?.bee !== cell.bee) continue
        if (!context.freeSet.has(other)) return null
        next[other] = null
      }
    }
    next[slot] = beeForCell(
      next[slot],
      cell,
      combo,
      context.options.defaults,
      mutation
    )
  }
  return next
}

/** Build: puts one changed slot back the way it started. */
function revertMove(hive: Hive, context: Context): Hive | null {
  const changed = context.free.filter(
    (slot) => hive[slot] !== context.start[slot]
  )
  if (changed.length === 0) return null
  const slot = pick(changed)
  const back = context.start[slot]
  if (back && isEventBee(back.bee) && hive.some((bee) => bee?.bee === back.bee))
    return null
  const next = hive.slice()
  next[slot] = back
  return next
}

function move(hive: Hive, context: Context): Hive | null {
  const roll = Math.random()
  if (context.options.mode === "arrange")
    return roll < 0.55 ? gatherMove(hive, context) : swapMove(hive, context)
  if (roll < 0.65) return placeMove(hive, context)
  if (roll < 0.85) return revertMove(hive, context)
  return swapMove(hive, context)
}

// ---------------------------------------------------------------------------
// The run

/** A bee that can fill a combo cell, among `bees`. */
const canFill = (bees: HiveBee[], combo: Combo) =>
  combo.slots.every((cell) => bees.some((bee) => cellMatches(bee, cell, combo)))

function context(hive: Hive, options: OptimizeOptions): Context {
  const free = Array.from({ length: options.size }, (_, slot) => slot).filter(
    (slot) => !options.locked.has(slot)
  )
  const freeSet = new Set(free)
  const movable = free.flatMap((slot) => (hive[slot] ? [hive[slot]!] : []))
  const fixed = hive.flatMap((bee, slot) =>
    bee && !freeSet.has(slot) && slot < options.size ? [bee] : []
  )
  // Combos worth building: aimed for, and not avoided.
  const avoid = new Set(options.avoid ?? [])
  const aimed = COMBOS.filter(
    (combo) =>
      !avoid.has(combo.id) &&
      (options.goal !== "combos" || inHues(combo, options.hues))
  )
  const combos =
    options.mode === "arrange"
      ? aimed.filter((combo) => canFill([...movable, ...fixed], combo))
      : aimed
  return { options, start: hive, free, freeSet, combos }
}

/** The slots some active combo uses. */
function usedSlots(hive: Hive, size: number) {
  const used = new Set<number>()
  for (const combo of activeCombos(hive, size)) {
    for (const slots of comboPlacements(combo, size)) {
      if (
        slots.every((slot, index) =>
          cellMatches(hive[slot], combo.slots[index], combo)
        )
      )
        slots.forEach((slot) => used.add(slot))
    }
  }
  return used
}

/** The build result without its leftovers: changed bees no combo uses. */
function tidy(hive: Hive, start: Hive, size: number): Hive {
  const used = usedSlots(hive, size)
  const next = hive.slice()
  for (let slot = 0; slot < size; slot++) {
    if (used.has(slot) || hive[slot] === start[slot]) continue
    const back = start[slot]
    if (
      back &&
      isEventBee(back.bee) &&
      next.some((bee) => bee?.bee === back.bee)
    )
      continue
    next[slot] = back
  }
  return next
}

/**
 * The hive without its duplicate combos: for each combo it completes, one
 * spot is kept, picked so the spots kept share as many bees as they can;
 * the bees only the other spots use are taken off. Every combo stays, and
 * so does every bee no combo uses, and every slot in `fixed`.
 */
function trimDuplicates(
  hive: Hive,
  size: number,
  fixed: ReadonlySet<number> = new Set()
): { hive: Hive; freed: number } {
  const spots = new Map<string, number[][]>()
  for (const { combo, slots } of findCombos(hive, size).active)
    spots.set(combo.id, [...(spots.get(combo.id) ?? []), slots])

  // How many kept spots use each slot.
  const uses = new Map<number, number>()
  const add = (slots: number[], step: number) =>
    slots.forEach((slot) => uses.set(slot, (uses.get(slot) ?? 0) + step))
  // The bees a spot would keep that no other kept spot already does.
  const cost = (slots: number[]) =>
    slots.filter((slot) => !uses.get(slot) && !fixed.has(slot)).length
  const chosen = new Map<string, number[]>()
  // Combos with one spot first: theirs are kept whatever happens. Then each
  // of the others takes its cheapest spot, and a few rounds let each one
  // change its mind now that the others have picked.
  const order = [...spots.keys()].sort(
    (a, b) => spots.get(a)!.length - spots.get(b)!.length
  )
  for (let round = 0; round < 4; round++) {
    let moved = false
    for (const id of order) {
      const options = spots.get(id)!
      const current = chosen.get(id)
      if (current) {
        if (options.length === 1) continue
        add(current, -1)
      }
      let best = current ?? options[0]
      for (const slots of options) if (cost(slots) < cost(best)) best = slots
      if (best !== current) moved = true
      chosen.set(id, best)
      add(best, 1)
    }
    if (!moved) break
  }

  const next = hive.slice()
  let freed = 0
  for (const options of spots.values())
    for (const slots of options)
      for (const slot of slots)
        if (!uses.get(slot) && !fixed.has(slot) && next[slot]) {
          next[slot] = null
          freed++
        }
  return { hive: next, freed }
}

/** Hands control back to the page between slices. */
const yieldToPage = () =>
  new Promise<void>((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve()
    }
    channel.port2.postMessage(null)
  })

const SLICE_MS = 14

/**
 * The price of one changed slot in each pass, in `energy` units: a combo is
 * worth 1, a 1% gain on the other goals about 0.01. The first pass stays
 * close to the hive (a combo has to pay for about three moved bees), the
 * last one goes anywhere.
 */
const PASS_PRICES: Record<"combos" | "ratio", number[]> = {
  combos: [0.3, 0.1, 0.03, 0],
  ratio: [0.01, 0.003, 0.001, 0],
}

/** A proposal must beat the one with fewer changes by this much. */
const MIN_STEP: Record<"combos" | "ratio", number> = {
  combos: 0.5,
  ratio: 0.004,
}

/** At most this many proposals, the smallest and the best among them. */
const MAX_PROPOSALS = 5

interface Found {
  hive: Hive
  score: Score
  energy: number
}

export interface OptimizeOutcome {
  before: Score
  /** From the fewest changed slots to the most; empty if nothing beat the hive. */
  proposals: OptimizeResult[]
  /** Build with every slot kept: there was nowhere to put a bee. */
  noRoom: boolean
}

// ---------------------------------------------------------------------------
// Remove duplicates

/** What losing one of the hive's combos costs, in bees: far more than any. */
const LOST_COST = 100

/**
 * Remove duplicates: the same search as the other modes, on a different
 * score. The combos the hive makes must all stay; each bee taken off gains
 * one. Only a copy can go: a bee of a kind some combo of the hive uses, with
 * another of its kind still in the hive. Between two copies, the better one
 * (level, gifted, mutation, beequip) stays, all else equal.
 */
async function trimRun(
  start: Hive,
  options: OptimizeOptions,
  ctx: Context,
  before: Score,
  rate: (hive: Hive) => Score,
  {
    onProgress,
    signal,
  }: { onProgress?: (done: number) => void; signal?: AbortSignal }
): Promise<OptimizeOutcome> {
  const size = options.size
  const kept = activeCombos(start, size)
  const keptIds = new Set(kept.map((combo) => combo.id))
  const kinds = new Set(kept.flatMap((combo) => combo.slots.map((c) => c.bee)))
  const trimCtx: Context = { ...ctx, combos: kept }
  const beesIn = (hive: Hive) => {
    let count = 0
    for (let slot = 0; slot < size; slot++) if (hive[slot]) count++
    return count
  }
  const startBees = beesIn(start)
  // The bees the hive started with, by object: moves keep the objects, so
  // the ones missing from a hive are the ones taken off.
  const startPool = ctx.free.flatMap((slot) =>
    start[slot] ? [start[slot]!] : []
  )

  const energyOf = (hive: Hive) => {
    const now = new Set(activeCombos(hive, size).map((combo) => combo.id))
    let lost = 0
    for (const id of keptIds) if (!now.has(id)) lost++
    let bees = 0
    let quality = 0
    for (let slot = 0; slot < size; slot++) {
      const bee = hive[slot]
      if (!bee) continue
      bees++
      quality +=
        bee.level +
        (bee.gifted ? 5 : 0) +
        (bee.mutation ? 3 : 0) +
        (bee.beequip ? 3 : 0)
    }
    return -LOST_COST * lost - bees + quality * 1e-4
  }

  /** Takes off a copy: a combo kind with another bee of its kind left. */
  const removeMove = (hive: Hive): Hive | null => {
    const count = new Map<string, number>()
    for (let slot = 0; slot < size; slot++) {
      const bee = hive[slot]
      if (bee) count.set(bee.bee, (count.get(bee.bee) ?? 0) + 1)
    }
    const copies = ctx.free.filter((slot) => {
      const bee = hive[slot]
      return bee && kinds.has(bee.bee) && (count.get(bee.bee) ?? 0) >= 2
    })
    if (copies.length === 0) return null
    const next = hive.slice()
    next[pick(copies)] = null
    return next
  }
  /** Puts a bee taken off back on an empty slot. */
  const restoreMove = (hive: Hive): Hive | null => {
    const here = new Set(hive)
    const away = startPool.filter((bee) => !here.has(bee))
    const empty = ctx.free.filter((slot) => !hive[slot])
    if (away.length === 0 || empty.length === 0) return null
    const next = hive.slice()
    next[pick(empty)] = pick(away)
    return next
  }
  const step = (hive: Hive): Hive | null => {
    const roll = Math.random()
    if (roll < 0.3) return removeMove(hive)
    if (roll < 0.45) return restoreMove(hive)
    if (roll < 0.75) return gatherMove(hive, trimCtx)
    return swapMove(hive, trimCtx)
  }

  const startEnergy = energyOf(start)
  const front: (Found | undefined)[] = []
  const consider = (candidate: Hive, e: number) => {
    const changed = changedCount(candidate, start, size)
    const known = front[changed]
    if (!known || e > known.energy + 1e-12)
      front[changed] = { hive: candidate, score: before, energy: e }
  }

  // A first answer: drop the combo spots made twice.
  const seed = trimDuplicates(start, size, options.locked).hive
  consider(seed, energyOf(seed))

  const prices = PASS_PRICES.combos
  const [t0, t1] = TEMPERATURE.combos
  const perPass = Math.max(1, Math.floor(options.iterations / prices.length))
  const total = perPass * prices.length
  let done = 0
  for (const price of prices) {
    let current = start
    let currentEnergy = startEnergy
    let i = 0
    while (i < perPass) {
      if (signal?.aborted) throw new DOMException("Stopped", "AbortError")
      const sliceEnd = performance.now() + SLICE_MS
      while (i < perPass && performance.now() < sliceEnd) {
        for (let k = 0; k < 8 && i < perPass; k++, i++) {
          const candidate = step(current)
          if (!candidate) continue
          const e = energyOf(candidate)
          consider(candidate, e)
          const priced = e - price * changedCount(candidate, start, size)
          const t = t0 * (t1 / t0) ** (i / perPass)
          if (
            priced >= currentEnergy ||
            Math.random() < Math.exp((priced - currentEnergy) / t)
          ) {
            current = candidate
            currentEnergy = priced
          }
        }
      }
      onProgress?.((done + i) / total)
      await yieldToPage()
    }
    done += perPass
  }

  // Each proposal frees at least one more bee than the one before it.
  const ladder: Found[] = []
  let floor = startEnergy
  for (const found of front) {
    if (!found || found.energy <= floor + MIN_STEP.combos) continue
    ladder.push(found)
    floor = found.energy
  }
  const picked = spread(ladder)
  const proposals = picked.map((found, index): OptimizeResult => {
    const now = activeCombos(found.hive, size)
    return {
      hive: found.hive,
      best: index === picked.length - 1,
      hues: [],
      before,
      after: rate(found.hive),
      gained: now.filter((combo) => !keptIds.has(combo.id)),
      lost: [],
      changed: changedSlots(found.hive, start, size),
      freed: startBees - beesIn(found.hive),
    }
  })
  return { before, proposals, noRoom: false }
}

/** Too many proposals: the smallest, the best and some spread between. */
function spread<T>(ladder: T[]): T[] {
  if (ladder.length <= MAX_PROPOSALS) return ladder
  const last = ladder.length - 1
  const at = new Set(
    Array.from({ length: MAX_PROPOSALS }, (_, n) =>
      Math.round((n * last) / (MAX_PROPOSALS - 1))
    )
  )
  return ladder.filter((_, index) => at.has(index))
}

export async function optimize(
  hive: Hive,
  options: OptimizeOptions,
  {
    onProgress,
    signal,
  }: { onProgress?: (done: number) => void; signal?: AbortSignal } = {}
): Promise<OptimizeOutcome> {
  const start = hive.slice(0, SLOT_COUNT)
  const ctx = context(start, options)
  const unwantedIds = unwantedCombos(start, options)
  const avoidIds = new Set(options.avoid ?? [])
  const rate = (candidate: Hive) =>
    score(candidate, options, unwantedIds, avoidIds)
  const before = rate(start)
  if (options.mode === "trim")
    return trimRun(start, options, ctx, before, rate, { onProgress, signal })
  const kind = options.goal === "combos" ? "combos" : "ratio"
  const [t0, t1] = TEMPERATURE[kind]
  const startEnergy = energy(before, options.goal)
  const size = options.size
  // Build may only place this many bees.
  const limit =
    options.mode === "build" && options.maxNew ? options.maxNew : Infinity

  // The best hive seen for each number of changed slots.
  const front: (Found | undefined)[] = []
  const consider = (candidate: Hive, s: Score, e: number, changed: number) => {
    if (changed > limit) return
    const known = front[changed]
    if (!known || e > known.energy + 1e-12)
      front[changed] = { hive: candidate, score: s, energy: e }
  }

  // First the direct tries: every combo on every spot, moving or replacing
  // as few bees as it can, from the hive as it is; then again from the best
  // few of those, a round or two more. This finds the small changes the
  // passes below can miss.
  // The other goals redo the hive's stats for each try, which costs far
  // more than counting combos: fewer rounds for them.
  const tries = kind === "combos" && options.mode === "arrange" ? 2 : 1
  const rounds = (kind === "combos" ? 2 : 1) + (options.deep ? 1 : 0)
  const width = kind === "combos" ? (options.deep ? 6 : 3) : 2
  let bases: Hive[] = [start]
  for (let round = 0; round < rounds; round++) {
    const seen = new Set(front)
    for (const base of bases) {
      const used = usedSlots(base, size)
      const spare = new Set(ctx.free.filter((slot) => !used.has(slot)))
      for (const combo of ctx.combos) {
        if (signal?.aborted) throw new DOMException("Stopped", "AbortError")
        for (const slots of comboPlacements(combo, size)) {
          for (let n = 0; n < tries; n++) {
            const candidate =
              options.mode === "arrange"
                ? gatherAt(base, ctx, combo, slots, spare)
                : placeAt(base, ctx, combo, slots)
            if (!candidate) break
            const s = rate(candidate)
            consider(
              candidate,
              s,
              energy(s, options.goal),
              changedCount(candidate, start, size)
            )
          }
        }
        await yieldToPage()
      }
    }
    // The next round builds on this round's new finds that gain the most
    // for their changes.
    const price = PASS_PRICES[kind][1]
    bases = front
      .flatMap((found, changed) =>
        found && !seen.has(found) && found.energy > startEnergy
          ? [{ hive: found.hive, value: found.energy - price * changed }]
          : []
      )
      .sort((a, b) => b.value - a.value)
      .slice(0, width)
      .map((entry) => entry.hive)
    if (bases.length === 0) break
  }

  const prices = PASS_PRICES[kind]
  const perPass = Math.max(1, Math.floor(options.iterations / prices.length))
  const total = perPass * prices.length
  let done = 0

  for (const price of prices) {
    let current = start
    let currentEnergy = startEnergy
    let i = 0
    while (i < perPass) {
      if (signal?.aborted) throw new DOMException("Stopped", "AbortError")
      const sliceEnd = performance.now() + SLICE_MS
      while (i < perPass && performance.now() < sliceEnd) {
        // Several tries per clock read: reading the clock isn't free.
        for (let k = 0; k < 8 && i < perPass; k++, i++) {
          const candidate = move(current, ctx)
          if (!candidate) continue
          const s = rate(candidate)
          const e = energy(s, options.goal)
          const changed = changedCount(candidate, start, size)
          if (changed > limit) continue
          consider(candidate, s, e, changed)
          const priced = e - price * changed
          const t = t0 * (t1 / t0) ** (i / perPass)
          if (
            priced >= currentEnergy ||
            Math.random() < Math.exp((priced - currentEnergy) / t)
          ) {
            current = candidate
            currentEnergy = priced
          }
        }
      }
      onProgress?.((done + i) / total)
      await yieldToPage()
    }
    done += perPass
  }

  // Build: drop the bees a proposal placed that no combo ended up using,
  // which can only lower its count of changes.
  if (options.mode === "build") {
    for (const found of front.slice()) {
      if (!found) continue
      const tidied = tidy(found.hive, start, size)
      const s = rate(tidied)
      const e = energy(s, options.goal)
      if (e >= found.energy - 1e-9)
        consider(tidied, s, e, changedCount(tidied, start, size))
    }
  }

  // Each proposal beats every one with fewer changes.
  // A proposal that keeps an avoided combo it could break doesn't count:
  // only those with as few avoided combos as any hive found make the list.
  const fewestAvoided = Math.min(
    ...front.flatMap((found) => (found ? [found.score.avoided] : [Infinity]))
  )
  const ladder: Found[] = []
  let floor = startEnergy
  for (const found of front) {
    if (!found || found.score.avoided > fewestAvoided) continue
    if (found.energy <= floor + MIN_STEP[kind]) continue
    ladder.push(found)
    floor = found.energy
  }
  const picked = spread(ladder)

  const was = new Set(activeCombos(start, size).map((c) => c.id))
  const proposals = picked.map((found, index): OptimizeResult => {
    const now = activeCombos(found.hive, size)
    const nowIds = new Set(now.map((c) => c.id))
    return {
      hive: found.hive,
      best: index === picked.length - 1,
      hues: options.goal === "combos" ? options.hues : [],
      before,
      after: found.score,
      gained: now.filter((combo) => !was.has(combo.id)),
      lost: COMBOS.filter(
        (combo) => was.has(combo.id) && !nowIds.has(combo.id)
      ),
      changed: changedSlots(found.hive, start, size),
      freed: 0,
    }
  })

  return {
    before,
    proposals,
    noRoom: options.mode === "build" && ctx.free.length === 0,
  }
}
