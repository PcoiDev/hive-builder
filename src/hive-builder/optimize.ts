// The hive optimizer: looks for a hive that scores higher on one goal (most
// combos, pollen, conversion, attack or capacity) and hands it back to be
// previewed, then applied or dropped.
//
// Two ways to change the hive:
// - "arrange" only moves the bees already there, so the visitor ends up with
//   the same bees, beequips and mutations, lined up into more combos;
// - "build" places combo bees, either around the bees already there (keep)
//   or over them, with the level and gifted the visitor picks.
//
// The search is simulated annealing: try a small change, keep it if the
// score goes up, and sometimes keep it even if it goes down, less and less
// often as the run goes on, so it can climb out of a dead end early. It runs
// in slices of a few milliseconds so the page stays responsive, and keeps
// the best hive it has seen.

import { ledgerLookup } from "./bonuses"
import { COMBOS } from "./combos"
import {
  activeCombos,
  beeForCell,
  COMBO_HUE,
  COMBO_HUES,
  cellMatches,
  comboPlacements,
  isEventBee,
  mutationForGroup,
  SLOT_COUNT,
  type ComboHue,
} from "./hive"
import { hiveStats } from "./stats"
import type { Account, Combo, Hive, HiveBee } from "./types"

export type Goal = "combos" | "pollen" | "convert" | "attack" | "capacity"
export type Mode = "arrange" | "build"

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
  /** Combos goal: count only combos of these bee colors; empty is all. */
  hues: readonly ComboHue[]
}

export interface Score {
  /** Every active combo. */
  combos: number
  /** The combos the goal counts: those of the chosen colors. */
  aimed: number
  /** The goal's number: combos, pollen/s, convert/s, attack or capacity. */
  metric: number
}

export interface OptimizeResult {
  hive: Hive
  /** The colors the combos goal counted; empty is all. */
  hues: readonly ComboHue[]
  before: Score
  after: Score
  gained: Combo[]
  lost: Combo[]
  /** Slots the result changes. */
  changed: number[]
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
    return `${result.before.aimed} → ${result.after.aimed} ${combosName(result.hues)}`
  const { before, after } = result
  if (before.metric <= 0) return `${METRIC_NAME[goal]} up`
  const change = (after.metric / before.metric - 1) * 100
  return `${METRIC_NAME[goal]} ${change >= 0 ? "+" : ""}${change.toFixed(1)}%`
}

// ---------------------------------------------------------------------------
// Scoring

const inHues = (combo: Combo, hues: readonly ComboHue[]) =>
  hues.length === 0 || hues.includes(COMBO_HUE[combo.id])

function score(hive: Hive, options: OptimizeOptions): Score {
  const combos = activeCombos(hive, options.size)
  const aimed = combos.filter((combo) => inHues(combo, options.hues)).length
  if (options.goal === "combos")
    return { combos: combos.length, aimed, metric: aimed }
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
  return { combos: combos.length, aimed, metric }
}

/**
 * What the annealing climbs. Combos count in whole steps; the other goals in
 * log units, so a 1% gain weighs the same on a small hive as on a big one,
 * with the combo count to break ties.
 */
function energy(score: Score, goal: Goal) {
  // The other combos only break ties between hives with as many aimed ones.
  if (goal === "combos") return score.aimed + score.combos * 1e-3
  return Math.log(Math.max(score.metric, 1e-9)) + score.combos * 1e-4
}

/** Start and end temperatures, in the same units as `energy`. */
const TEMPERATURE: Record<"combos" | "ratio", [number, number]> = {
  combos: [0.6, 0.02],
  ratio: [0.03, 0.0005],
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
  const slots = spots[Math.floor(Math.random() * spots.length)]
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
    const sources = context.free.filter(
      (slot) =>
        !taken.has(slot) &&
        !slots.includes(slot) &&
        cellMatches(next[slot], cell, combo)
    )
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
  const slots = spots[Math.floor(Math.random() * spots.length)]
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
  const aimed = COMBOS.filter(
    (combo) => options.goal !== "combos" || inHues(combo, options.hues)
  )
  const combos =
    options.mode === "arrange"
      ? aimed.filter((combo) => canFill([...movable, ...fixed], combo))
      : aimed
  return { options, start: hive, free, freeSet, combos }
}

/** The build result without its leftovers: changed bees no combo uses. */
function tidy(hive: Hive, start: Hive, size: number): Hive {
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

export async function optimize(
  hive: Hive,
  options: OptimizeOptions,
  {
    onProgress,
    signal,
  }: { onProgress?: (done: number) => void; signal?: AbortSignal } = {}
): Promise<OptimizeResult> {
  const start = hive.slice(0, SLOT_COUNT)
  const ctx = context(start, options)
  const before = score(start, options)
  const [t0, t1] = TEMPERATURE[options.goal === "combos" ? "combos" : "ratio"]

  let current = start
  let currentEnergy = energy(before, options.goal)
  let best = start
  let bestScore = before
  let bestEnergy = currentEnergy

  let i = 0
  while (i < options.iterations) {
    if (signal?.aborted) throw new DOMException("Stopped", "AbortError")
    const sliceEnd = performance.now() + SLICE_MS
    while (i < options.iterations && performance.now() < sliceEnd) {
      // Several tries per clock read: reading the clock isn't free.
      for (let k = 0; k < 8 && i < options.iterations; k++, i++) {
        const candidate = move(current, ctx)
        if (!candidate) continue
        const s = score(candidate, options)
        const e = energy(s, options.goal)
        const t = t0 * (t1 / t0) ** (i / options.iterations)
        if (
          e >= currentEnergy ||
          Math.random() < Math.exp((e - currentEnergy) / t)
        ) {
          current = candidate
          currentEnergy = e
          if (e > bestEnergy + 1e-12) {
            best = candidate
            bestScore = s
            bestEnergy = e
          }
        }
      }
    }
    onProgress?.(i / options.iterations)
    await yieldToPage()
  }

  if (options.mode === "build") {
    const tidied = tidy(best, start, options.size)
    const s = score(tidied, options)
    if (energy(s, options.goal) >= bestEnergy - 1e-9) {
      best = tidied
      bestScore = s
    }
  }

  // Nothing better found: the hive stays as it is.
  if (energy(bestScore, options.goal) <= energy(before, options.goal) + 1e-12) {
    best = start
    bestScore = before
  }

  const was = new Set(activeCombos(start, options.size).map((c) => c.id))
  const now = activeCombos(best, options.size)
  const nowIds = new Set(now.map((c) => c.id))
  return {
    hive: best,
    hues: options.goal === "combos" ? options.hues : [],
    before,
    after: bestScore,
    gained: now.filter((combo) => !was.has(combo.id)),
    lost: COMBOS.filter((combo) => was.has(combo.id) && !nowIds.has(combo.id)),
    changed: best.flatMap((bee, slot) => (bee !== start[slot] ? [slot] : [])),
  }
}
