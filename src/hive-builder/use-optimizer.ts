// The optimizer's settings and run, kept by the builder so that switching
// tabs neither stops a run nor resets the settings. A new run, or `reset`,
// stops the one going on.

import * as React from "react"

import type { ComboHue } from "./hive"
import { optimize, type Goal, type Mode, type OptimizeResult } from "./optimize"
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
}

export type OptimizerState =
  | { status: "idle" }
  | { status: "running"; progress: number }
  | { status: "done"; result: OptimizeResult; settings: OptimizerSettings }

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
  }))
  const [state, setState] = React.useState<OptimizerState>({ status: "idle" })
  const abort = React.useRef<AbortController | null>(null)
  React.useEffect(() => () => abort.current?.abort(), [])

  const run = React.useCallback(
    async (
      hive: Hive,
      size: number,
      account: Account,
      selection: readonly number[]
    ) => {
      abort.current?.abort()
      const controller = new AbortController()
      abort.current = controller
      const locked = new Set<number>()
      if (settings.lockSelected) selection.forEach((slot) => locked.add(slot))
      if (settings.mode === "build" && settings.keep)
        hive.forEach((bee, slot) => bee && locked.add(slot))
      setState({ status: "running", progress: 0 })
      try {
        const result = await optimize(
          hive,
          {
            mode: settings.mode,
            goal: settings.goal,
            size,
            account,
            locked,
            defaults: { gifted: settings.gifted, level: settings.level },
            iterations: iterations(settings),
            hues: settings.hues,
          },
          {
            signal: controller.signal,
            onProgress: (progress) => setState({ status: "running", progress }),
          }
        )
        setState({ status: "done", result, settings })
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

  return { settings, setSettings, state, run, reset }
}
