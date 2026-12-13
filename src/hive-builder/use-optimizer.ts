// The optimizer's settings and run, kept by the builder so that switching
// tabs neither stops a run nor resets the settings. A new run, or `reset`,
// stops the one going on.

import * as React from "react"

import type { ComboHue } from "./hive"
import {
  optimize,
  type Goal,
  type Mode,
  type OptimizeOutcome,
} from "./optimize"
import type { Account, Hive } from "./types"

export interface OptimizerSettings {
  mode: Mode
  goal: Goal
  /** Combos goal: the bee colors to count; empty counts every combo. */
  hues: ComboHue[]
  /** Build: leave the bees already in the hive where they are. */
  keep: boolean
  /** Leave the selected bees alone. */
  lockSelected: boolean
  thorough: boolean
  level: number
  gifted: boolean
  /** Build: the most bees it may place; null for no limit. */
  maxNew: number | null
  /** Combos never to build, and to break if the hive has them, by id. */
  avoid: string[]
}

export type OptimizerState =
  | { status: "idle" }
  | { status: "running"; progress: number }
  | {
      status: "done"
      outcome: OptimizeOutcome
      /** The proposal shown on the hive, an index in `outcome.proposals`. */
      picked: number
      settings: OptimizerSettings
    }

/** Tries per run: combos are quick to count, the other goals redo the stats. */
function iterations(settings: OptimizerSettings) {
  const base = settings.goal === "combos" ? 30_000 : 8_000
  return settings.thorough ? base * 4 : base
}

export function useOptimizer(defaults: { gifted: boolean; level: number }) {
  const [settings, setSettings] = React.useState<OptimizerSettings>(() => ({
    mode: "arrange",
    goal: "combos",
    hues: [],
    keep: true,
    lockSelected: false,
    thorough: false,
    level: Math.max(defaults.level, 1),
    gifted: defaults.gifted,
    maxNew: null,
    avoid: [],
  }))
  const [state, setState] = React.useState<OptimizerState>({ status: "idle" })
  const abort = React.useRef<AbortController | null>(null)
  React.useEffect(() => () => abort.current?.abort(), [])

  const run = React.useCallback(
    async (
      hive: Hive,
      size: number,
      account: Account,
      selection: readonly number[],
      /** Slots pinned from the hive's menu: never touched. */
      pinned: ReadonlySet<number>
    ) => {
      abort.current?.abort()
      const controller = new AbortController()
      abort.current = controller
      const locked = new Set<number>(pinned)
      if (settings.lockSelected) selection.forEach((slot) => locked.add(slot))
      if (settings.mode === "build" && settings.keep)
        hive.forEach((bee, slot) => bee && locked.add(slot))
      setState({ status: "running", progress: 0 })
      try {
        const outcome = await optimize(
          hive,
          {
            mode: settings.mode,
            goal: settings.goal,
            size,
            account,
            locked,
            defaults: { gifted: settings.gifted, level: settings.level },
            iterations: iterations(settings),
            deep: settings.thorough,
            maxNew: settings.maxNew,
            avoid: settings.avoid,
            hues: settings.hues,
          },
          {
            signal: controller.signal,
            onProgress: (progress) => setState({ status: "running", progress }),
          }
        )
        // The best proposal shows first; the others are a click away.
        setState({
          status: "done",
          outcome,
          picked: outcome.proposals.length - 1,
          settings,
        })
      } catch (error) {
        if ((error as Error).name !== "AbortError") throw error
      }
    },
    [settings]
  )
  const reset = React.useCallback(() => {
    abort.current?.abort()
    abort.current = null
    setState((current) =>
      current.status === "idle" ? current : { status: "idle" }
    )
  }, [])

  const pick = React.useCallback((picked: number) => {
    setState((current) =>
      current.status === "done" ? { ...current, picked } : current
    )
  }, [])

  return { settings, setSettings, state, run, reset, pick }
}
