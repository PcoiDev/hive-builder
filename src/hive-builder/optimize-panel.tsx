// The optimize tab: what the optimizer may change, what it aims for, the run
// with its progress, and the result next to the hive as it was. The result
// shows on the hive itself until it's applied or dropped.
//
// The run and its settings live in `useOptimizer` (use-optimizer.ts), held
// by the builder, so switching tabs neither stops a run nor resets them.

import { Shuffle, Sparkles, Square, Wand2 } from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

import { MAX_LEVEL } from "./bees"
import { COMBOS } from "./combos"
import { COMBO_HUE, COMBO_HUES, type ComboHue } from "./hive"
import {
  combosName,
  GOALS,
  METRIC_NAME,
  type Goal,
  type OptimizeResult,
  type Score,
} from "./optimize"
import { HueDots, Section } from "./panel-parts"
import type { Combo } from "./types"
import type { OptimizerSettings, OptimizerState } from "./use-optimizer"

// ---------------------------------------------------------------------------

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 })

function metricText(goal: Goal, score: Score) {
  if (goal === "combos") return String(score.aimed)
  // Capacity is a pollen count, or only the bonus factor when no bag is
  // picked; no factor comes near 50 and no bag holds that little.
  if (goal === "capacity" && score.metric < 50)
    return `x${score.metric.toFixed(2)}`
  return number.format(score.metric)
}

/** How many combos each bee color has, for the chips. */
const HUE_COUNT = COMBOS.reduce(
  (count, combo) => {
    count[COMBO_HUE[combo.id]] = (count[COMBO_HUE[combo.id]] ?? 0) + 1
    return count
  },
  {} as Partial<Record<ComboHue, number>>
)

function HueChip({
  hue,
  active,
  onClick,
}: {
  hue: ComboHue | null
  active: boolean
  onClick: () => void
}) {
  const entry = hue ? COMBO_HUES.find((option) => option.id === hue)! : null
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      title={entry?.hint ?? "Every combo, whatever its color."}
      className={cn(
        "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-foreground/40 bg-foreground/[0.08] font-medium"
          : "border-border/60 text-muted-foreground hover:bg-foreground/[0.04]"
      )}
    >
      {hue && <HueDots hue={hue} />}
      {entry?.label ?? "All colors"}
      <span className="tabular-nums opacity-60">
        {hue ? (HUE_COUNT[hue] ?? 0) : COMBOS.length}
      </span>
    </button>
  )
}

/**
 * Which combo color the combos goal counts: one color, or all of them. The
 * setting keeps a list, holding at most the one color picked here.
 */
function HuePicker({
  hues,
  onChange,
}: {
  hues: ComboHue[]
  onChange: (hues: ComboHue[]) => void
}) {
  const picked = hues[0] ?? null
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border/60 p-2.5">
      <span className="text-xs font-medium">Which combos</span>
      <div
        className="flex flex-wrap gap-1.5"
        role="radiogroup"
        aria-label="Combo color"
      >
        <HueChip
          hue={null}
          active={picked === null}
          onClick={() => onChange([])}
        />
        {COMBO_HUES.map(({ id }) => (
          <HueChip
            key={id}
            hue={id}
            active={picked === id}
            onClick={() => onChange([id])}
          />
        ))}
      </div>
      <p className="text-xs text-pretty text-muted-foreground">
        Purple: red + blue · Cyan: blue + white · Pink: red + white
      </p>
    </div>
  )
}

function Choice({
  active,
  icon: Icon,
  title,
  children,
  onClick,
}: {
  active: boolean
  icon: React.ComponentType<{ className?: string }>
  title: string
  children: React.ReactNode
  onClick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex flex-col gap-1 rounded-xl border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "border-foreground/40 bg-foreground/[0.06]"
          : "border-border/60 hover:bg-foreground/[0.03]"
      )}
    >
      <span className="flex items-center gap-1.5 text-sm font-medium">
        <Icon className="size-4 opacity-70" />
        {title}
      </span>
      <span className="text-xs text-pretty text-muted-foreground">
        {children}
      </span>
    </button>
  )
}

function ComboChips({
  combos,
  tone,
}: {
  combos: Combo[]
  tone: "gain" | "loss"
}) {
  return (
    <ul className="flex flex-wrap gap-1">
      {combos.map((combo) => (
        <li
          key={combo.id}
          className={cn(
            "flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs",
            tone === "gain"
              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "bg-rose-500/10 text-rose-700 dark:text-rose-300"
          )}
        >
          <span
            className="size-2 rounded-full ring-1 ring-black/30"
            style={{ background: combo.color }}
          />
          {combo.name}
        </li>
      ))}
    </ul>
  )
}

export interface OptimizePanelProps {
  settings: OptimizerSettings
  onSettingsChange: (settings: OptimizerSettings) => void
  state: OptimizerState
  /** Selected bees, which the run can be told to leave alone. */
  selectionCount: number
  beeCount: number
  onRun: () => void
  onStop: () => void
  onApply: () => void
  onDiscard: () => void
}

export function OptimizePanel({
  settings,
  onSettingsChange,
  state,
  selectionCount,
  beeCount,
  onRun,
  onStop,
  onApply,
  onDiscard,
}: OptimizePanelProps) {
  const set = (patch: Partial<OptimizerSettings>) =>
    onSettingsChange({ ...settings, ...patch })
  const goal = GOALS.find((entry) => entry.id === settings.goal)!
  const running = state.status === "running"
  const cantArrange = settings.mode === "arrange" && beeCount < 2

  return (
    <div className="flex flex-col gap-5">
      <Section title="What it may change">
        <div className="grid gap-2 @md:grid-cols-2">
          <Choice
            active={settings.mode === "arrange"}
            icon={Shuffle}
            title="Rearrange my bees"
            onClick={() => set({ mode: "arrange" })}
          >
            Moves your bees around, adds none.
          </Choice>
          <Choice
            active={settings.mode === "build"}
            icon={Sparkles}
            title="Add combo bees"
            onClick={() => set({ mode: "build" })}
          >
            Places the bees combos need.
          </Choice>
        </div>
        <dl className="flex flex-col divide-y divide-border/60 text-sm">
          {settings.mode === "build" && (
            <>
              <label className="flex items-center justify-between gap-4 py-2">
                <span className="text-muted-foreground">
                  Keep my bees where they are
                </span>
                <Switch
                  checked={settings.keep}
                  onCheckedChange={(keep) => set({ keep })}
                />
              </label>
              <label className="flex items-center justify-between gap-4 py-2">
                <span className="text-muted-foreground">New bees' level</span>
                <NativeSelect
                  size="sm"
                  value={settings.level}
                  onChange={(event) =>
                    set({ level: Number(event.target.value) })
                  }
                >
                  {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map(
                    (level) => (
                      <NativeSelectOption key={level} value={level}>
                        Level {level}
                      </NativeSelectOption>
                    )
                  )}
                </NativeSelect>
              </label>
              <label className="flex items-center justify-between gap-4 py-2">
                <span className="text-muted-foreground">New bees gifted</span>
                <Switch
                  checked={settings.gifted}
                  onCheckedChange={(gifted) => set({ gifted })}
                />
              </label>
            </>
          )}
          {selectionCount > 0 && (
            <label className="flex items-center justify-between gap-4 py-2">
              <span className="text-muted-foreground">
                Leave the {selectionCount} selected bee
                {selectionCount === 1 ? "" : "s"} alone
              </span>
              <Switch
                checked={settings.lockSelected}
                onCheckedChange={(lockSelected) => set({ lockSelected })}
              />
            </label>
          )}
        </dl>
      </Section>

      <Section title="Aim for">
        <div className="flex flex-wrap gap-1.5">
          {GOALS.map((entry) => (
            <Button
              key={entry.id}
              size="sm"
              variant={settings.goal === entry.id ? "default" : "outline"}
              aria-pressed={settings.goal === entry.id}
              onClick={() => set({ goal: entry.id })}
            >
              {entry.label}
            </Button>
          ))}
        </div>
        {settings.goal === "combos" && (
          <HuePicker hues={settings.hues} onChange={(hues) => set({ hues })} />
        )}
        <p className="text-xs text-muted-foreground">
          {goal.hint}
          {settings.goal !== "combos" &&
            " Effects without a number (lobs, marks…) don't count."}
        </p>
      </Section>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          {running ? (
            <Button variant="outline" className="flex-1" onClick={onStop}>
              <Square />
              Stop
            </Button>
          ) : (
            <Button className="flex-1" onClick={onRun} disabled={cantArrange}>
              <Wand2 />
              Optimize
            </Button>
          )}
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            Deep search
            <Switch
              size="sm"
              checked={settings.thorough}
              onCheckedChange={(thorough) => set({ thorough })}
            />
          </label>
        </div>
        {cantArrange && (
          <p className="text-xs text-muted-foreground">
            Add bees first, or pick Add combo bees.
          </p>
        )}
        {running && (
          <div
            className="h-1.5 overflow-hidden rounded-full bg-foreground/10"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(state.progress * 100)}
            aria-label="Optimizing"
          >
            <div
              className="h-full rounded-full bg-foreground/70 transition-[width] duration-150"
              style={{ width: `${state.progress * 100}%` }}
            />
          </div>
        )}
      </div>

      {state.status === "done" && (
        <Result
          result={state.result}
          goal={state.settings.goal}
          onApply={onApply}
          onDiscard={onDiscard}
        />
      )}
    </div>
  )
}

function Result({
  result,
  goal,
  onApply,
  onDiscard,
}: {
  result: OptimizeResult
  goal: Goal
  onApply: () => void
  onDiscard: () => void
}) {
  if (result.changed.length === 0)
    return (
      <div className="rounded-xl border border-border/60 px-3 py-3 text-sm text-pretty">
        Nothing better found. Try Deep search.
        <Button variant="ghost" size="sm" className="mt-2" onClick={onDiscard}>
          OK
        </Button>
      </div>
    )

  const rows: { name: string; before: string; after: string; delta: string }[] =
    [
      {
        name: "Combos",
        before: String(result.before.combos),
        after: String(result.after.combos),
        delta: `${result.after.combos >= result.before.combos ? "+" : ""}${result.after.combos - result.before.combos}`,
      },
    ]
  if (goal === "combos" && result.hues.length > 0) {
    const name = combosName(result.hues)
    rows.unshift({
      name: name[0].toUpperCase() + name.slice(1),
      before: String(result.before.aimed),
      after: String(result.after.aimed),
      delta: `${result.after.aimed >= result.before.aimed ? "+" : ""}${result.after.aimed - result.before.aimed}`,
    })
  }
  if (goal !== "combos") {
    const ratio =
      result.before.metric > 0
        ? result.after.metric / result.before.metric - 1
        : null
    rows.unshift({
      name: METRIC_NAME[goal],
      before: metricText(goal, result.before),
      after: metricText(goal, result.after),
      delta:
        ratio === null
          ? "new"
          : `${ratio >= 0 ? "+" : ""}${(ratio * 100).toFixed(1)}%`,
    })
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-3">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm font-medium">Shown on the hive</span>
        <span className="text-xs text-muted-foreground">
          {result.changed.length} slot{result.changed.length === 1 ? "" : "s"}{" "}
          change.
        </span>
      </div>
      <table className="w-full text-sm tabular-nums">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th className="pb-1 text-left font-normal" />
            <th className="pb-1 text-right font-normal">Now</th>
            <th className="pb-1 text-right font-normal">After</th>
            <th className="pb-1 text-right font-normal" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td className="py-0.5 text-muted-foreground">{row.name}</td>
              <td className="py-0.5 text-right">{row.before}</td>
              <td className="py-0.5 text-right text-lg font-semibold">
                {row.after}
              </td>
              <td
                className={cn(
                  "py-0.5 pl-2 text-right text-xs font-medium",
                  row.delta.startsWith("-")
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-600 dark:text-emerald-400"
                )}
              >
                {row.delta}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {result.gained.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">New combos</span>
          <ComboChips combos={result.gained} tone="gain" />
        </div>
      )}
      {result.lost.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs text-muted-foreground">
            Combos it breaks
          </span>
          <ComboChips combos={result.lost} tone="loss" />
        </div>
      )}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={onApply}>
          Apply
        </Button>
        <Button variant="outline" className="flex-1" onClick={onDiscard}>
          Drop it
        </Button>
      </div>
    </div>
  )
}
