// The optimize tab: what the optimizer may change, what it aims for, the run
// with its progress, and the result next to the hive as it was. The result
// shows on the hive itself until it's applied or dropped.
//
// The run and its settings live in `useOptimizer` (use-optimizer.ts), held
// by the builder, so switching tabs neither stops a run nor resets them.

import { Lock, X } from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

import { MAX_LEVEL } from "./bees"
import { COMBOS } from "./combos"
import { COMBO_BY_ID, COMBO_HUE, COMBO_HUES, type ComboHue } from "./hive"
import {
  combosName,
  GOALS,
  METRIC_NAME,
  type Goal,
  type Mode,
  type OptimizeOutcome,
  type OptimizeResult,
  type Score,
} from "./optimize"
import { HueDots, Section } from "./panel-parts"
import type { Combo } from "./types"
import type { OptimizerSettings, OptimizerState } from "./use-optimizer"

// ---------------------------------------------------------------------------

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 })

/** The limits offered for how many bees Add combo bees may place. */
const MAX_NEW_CHOICES = [1, 2, 3, 4, 5, 6, 8, 10, 15, 20]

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

/** Combos sorted by name, for the avoid picker. */
const BY_NAME = [...COMBOS].sort((a, b) => a.name.localeCompare(b.name))

/**
 * Combos the run must not build, and breaks if the hive has them: a chip for
 * each, and a list to add one from.
 */
function AvoidPicker({
  avoid,
  onChange,
}: {
  avoid: string[]
  onChange: (avoid: string[]) => void
}) {
  return (
    <Section title="Combos to avoid">
      {avoid.length > 0 && (
        <ul className="flex flex-wrap gap-1">
          {avoid.map((id) => {
            const combo = COMBO_BY_ID[id]
            if (!combo) return null
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() =>
                    onChange(avoid.filter((other) => other !== id))
                  }
                  title={`Allow ${combo.name} again`}
                  className="flex items-center gap-1.5 rounded-full bg-rose-500/10 py-0.5 pr-1.5 pl-2 text-xs text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                >
                  <span
                    className="size-2 rounded-full ring-1 ring-black/30"
                    style={{ background: combo.color }}
                  />
                  {combo.name}
                  <X className="size-3 opacity-70" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
      <NativeSelect
        size="sm"
        value=""
        onChange={(event) => {
          const id = event.target.value
          if (id && !avoid.includes(id)) onChange([...avoid, id])
        }}
        aria-label="Add a combo to avoid"
      >
        <NativeSelectOption value="">Add a combo to avoid…</NativeSelectOption>
        {BY_NAME.filter((combo) => !avoid.includes(combo.id)).map((combo) => (
          <NativeSelectOption key={combo.id} value={combo.id}>
            {combo.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <p className="text-xs text-muted-foreground">
        It won&apos;t build them, and breaks them if your hive has them.
      </p>
    </Section>
  )
}

/** The three ways the optimizer may change the hive, and what each does. */
const MODES: { id: Mode; label: string; hint: string }[] = [
  { id: "arrange", label: "Rearrange", hint: "Moves your bees, adds none." },
  { id: "build", label: "Add bees", hint: "Places the bees combos need." },
  { id: "trim", label: "Remove dups", hint: "Same combos, fewer bees." },
]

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
  /** Slots in the hive, to tell when there's no room left. */
  size: number
  /** Slots pinned from the hive's menu, which the run leaves alone. */
  pinnedCount: number
  onUnpinAll: () => void
  onRun: () => void
  /** Shows another proposal on the hive. */
  onPick: (index: number) => void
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
  size,
  pinnedCount,
  onUnpinAll,
  onRun,
  onPick,
  onStop,
  onApply,
  onDiscard,
}: OptimizePanelProps) {
  const set = (patch: Partial<OptimizerSettings>) =>
    onSettingsChange({ ...settings, ...patch })
  const goal = GOALS.find((entry) => entry.id === settings.goal)!
  const running = state.status === "running"
  const cantArrange = settings.mode === "arrange" && beeCount < 2
  // Build that keeps every bee, on a full hive: nowhere to put one.
  const noRoom = settings.mode === "build" && settings.keep && beeCount >= size

  return (
    <div className="flex flex-col gap-5">
      <Section title="What it may change">
        {/* The three cards side by side, sharing the panel's width. */}
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
          {MODES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="radio"
              aria-checked={settings.mode === entry.id}
              onClick={() => set({ mode: entry.id })}
              className={cn(
                "flex flex-col gap-0.5 rounded-xl border px-2.5 py-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                settings.mode === entry.id
                  ? "border-foreground/40 bg-foreground/[0.06]"
                  : "border-border/60 hover:bg-foreground/[0.03]"
              )}
            >
              <span className="text-sm font-medium">{entry.label}</span>
              <span className="text-xs text-pretty text-muted-foreground">
                {entry.hint}
              </span>
            </button>
          ))}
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
                <span className="text-muted-foreground">Max new bees</span>
                <NativeSelect
                  size="sm"
                  value={settings.maxNew ?? ""}
                  onChange={(event) =>
                    set({
                      maxNew: event.target.value
                        ? Number(event.target.value)
                        : null,
                    })
                  }
                >
                  <NativeSelectOption value="">No limit</NativeSelectOption>
                  {MAX_NEW_CHOICES.map((count) => (
                    <NativeSelectOption key={count} value={count}>
                      {count} bee{count === 1 ? "" : "s"}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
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
          {pinnedCount > 0 && (
            <div className="flex items-center justify-between gap-4 py-2">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <Lock className="size-3.5" />
                {pinnedCount === 1
                  ? "1 pinned slot stays as it is"
                  : `${pinnedCount} pinned slots stay as they are`}
              </span>
              <Button size="xs" variant="ghost" onClick={onUnpinAll}>
                Unpin all
              </Button>
            </div>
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

      {settings.mode !== "trim" && (
        <>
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
              <HuePicker
                hues={settings.hues}
                onChange={(hues) => set({ hues })}
              />
            )}
            <p className="text-xs text-muted-foreground">
              {goal.hint}
              {settings.goal === "combos"
                ? " A combo whose malus cuts a pollen color your hive relies on (Getting Revenge: -30% Blue Pollen) counts against it."
                : " Effects without a number (lobs, marks…) don't count."}
            </p>
          </Section>

          <AvoidPicker
            avoid={settings.avoid}
            onChange={(avoid) => set({ avoid })}
          />
        </>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          {running ? (
            <Button variant="outline" className="flex-1" onClick={onStop}>
              Stop
            </Button>
          ) : (
            <Button className="flex-1" onClick={onRun} disabled={cantArrange}>
              {settings.mode === "trim" ? "Remove dups" : "Optimize"}
            </Button>
          )}
          {settings.mode !== "trim" && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              Deep search
              <Switch
                size="sm"
                checked={settings.thorough}
                onCheckedChange={(thorough) => set({ thorough })}
              />
            </label>
          )}
        </div>
        {cantArrange && (
          <p className="text-xs text-muted-foreground">
            Add bees first, or pick Add combo bees.
          </p>
        )}
        {noRoom && !running && <NoRoom onFix={() => set({ keep: false })} />}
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
        <Results
          outcome={state.outcome}
          picked={state.picked}
          settings={state.settings}
          onPick={onPick}
          onApply={onApply}
          onDiscard={onDiscard}
          onAllowReplace={() => {
            set({ keep: false })
            onDiscard()
          }}
        />
      )}
    </div>
  )
}

/** Every slot holds a bee and the bees stay: say so, with the way out. */
function NoRoom({ onFix }: { onFix: () => void }) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] px-3 py-2.5 text-xs text-pretty">
      <span>
        Your hive is full and <b>Keep my bees</b> is on, so there&apos;s no slot
        left to add a bee to.
      </span>
      <Button
        size="xs"
        variant="outline"
        className="self-start"
        onClick={onFix}
      >
        Let it replace bees
      </Button>
    </div>
  )
}

/** How much a proposal changes: "6 bees moved", "3 slots changed". */
function changeText(result: OptimizeResult, mode: Mode) {
  const n = result.changed.length
  if (mode === "trim") {
    const off = `${result.freed} bee${result.freed === 1 ? "" : "s"} taken off`
    const moved = n - result.freed
    return moved > 0 ? `${off} · ${n} slots change` : off
  }
  return mode === "arrange"
    ? `${n} bee${n === 1 ? "" : "s"} moved`
    : `${n} slot${n === 1 ? "" : "s"} changed`
}

/** "4 slots freed, same combos", for Remove duplicates. */
const freedText = (result: OptimizeResult) =>
  `${result.freed} slot${result.freed === 1 ? "" : "s"} freed, same combos`

/** What a proposal gains: "+3 combos", "Pollen /s +8.4%". */
function gainText(result: OptimizeResult, goal: Goal) {
  if (result.freed > 0) return freedText(result)
  if (goal === "combos") {
    const gained = result.after.aimed - result.before.aimed
    const dropped = result.before.unwanted - result.after.unwanted
    const name = combosName(result.hues)
    const parts: string[] = []
    if (gained !== 0)
      parts.push(
        `${gained > 0 ? "+" : ""}${gained} ${Math.abs(gained) === 1 ? name.replace(/s$/, "") : name}`
      )
    if (dropped > 0)
      parts.push(`${dropped} malus combo${dropped === 1 ? "" : "s"} gone`)
    const cleared = result.before.avoided - result.after.avoided
    if (cleared > 0)
      parts.push(`${cleared} avoided combo${cleared === 1 ? "" : "s"} gone`)
    return parts.join(" · ")
  }
  const { before, after } = result
  const cleared = before.avoided - after.avoided
  const gone =
    cleared > 0
      ? ` · ${cleared} avoided combo${cleared === 1 ? "" : "s"} gone`
      : ""
  if (before.metric <= 0) return `${METRIC_NAME[goal]} up${gone}`
  const change = (after.metric / before.metric - 1) * 100
  return `${METRIC_NAME[goal]} ${change >= 0 ? "+" : ""}${change.toFixed(1)}%${gone}`
}

function Results({
  outcome,
  picked,
  settings,
  onPick,
  onApply,
  onDiscard,
  onAllowReplace,
}: {
  outcome: OptimizeOutcome
  picked: number
  settings: OptimizerSettings
  onPick: (index: number) => void
  onApply: () => void
  onDiscard: () => void
  onAllowReplace: () => void
}) {
  const { proposals } = outcome
  const goal = settings.goal

  if (proposals.length === 0) {
    if (outcome.noRoom) return <NoRoom onFix={onAllowReplace} />
    return (
      <div className="flex flex-col gap-1 rounded-xl border border-border/60 px-3 py-3 text-sm text-pretty">
        <span className="font-medium">
          {settings.mode === "trim" ? "No duplicates" : "Nothing better found"}
        </span>
        <span className="text-xs text-muted-foreground">
          {settings.mode === "trim"
            ? "No combo of this hive can share a bee with another, so every bee is needed."
            : settings.mode === "arrange"
              ? "Moving your bees around doesn't beat this hive for this goal. Add combo bees can bring in the bees it lacks."
              : settings.maxNew
                ? `No better hive within ${settings.maxNew} new bee${settings.maxNew === 1 ? "" : "s"}. Raise Max new bees${settings.keep ? " or turn off Keep my bees" : ""}.`
                : settings.keep
                  ? "The empty slots aren't enough for a better hive. Turn off Keep my bees to let it replace some."
                  : "Try another goal, or a higher level for the new bees."}
          {!settings.thorough &&
            settings.mode !== "trim" &&
            " Deep search looks further too."}
        </span>
        <Button
          variant="ghost"
          size="sm"
          className="mt-1 self-start"
          onClick={onDiscard}
        >
          OK
        </Button>
      </div>
    )
  }

  const result = proposals[picked] ?? proposals[proposals.length - 1]
  return (
    <div className="flex flex-col gap-3">
      <Section
        title={
          proposals.length === 1
            ? "One proposal"
            : `${proposals.length} proposals`
        }
      >
        <p className="-mt-1 text-xs text-muted-foreground">
          From the smallest change to the best result. Pick one to see it on the
          hive.
        </p>
        <ul className="flex flex-col gap-1.5" role="radiogroup">
          {proposals.map((proposal, index) => (
            <li key={index}>
              <button
                type="button"
                role="radio"
                aria-checked={index === picked}
                onClick={() => onPick(index)}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl border px-3 py-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  index === picked
                    ? "border-emerald-500/50 bg-emerald-500/[0.07]"
                    : "border-border/60 hover:bg-foreground/[0.03]"
                )}
              >
                <span
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded-full border",
                    index === picked
                      ? "border-emerald-500"
                      : "border-muted-foreground/40"
                  )}
                >
                  {index === picked && (
                    <span className="size-2 rounded-full bg-emerald-500" />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-sm font-medium tabular-nums">
                    {gainText(proposal, goal)}
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {changeText(proposal, settings.mode)}
                    {proposal.lost.length > 0 &&
                      ` · breaks ${proposal.lost.length}`}
                  </span>
                </span>
                {proposal.best ? (
                  <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 text-[0.65rem] text-emerald-700 dark:text-emerald-300">
                    Best
                  </span>
                ) : index === 0 ? (
                  <span className="shrink-0 rounded-full bg-sky-500/15 px-1.5 text-[0.65rem] text-sky-700 dark:text-sky-300">
                    Smallest
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <Detail
        result={result}
        goal={goal}
        onApply={onApply}
        onDiscard={onDiscard}
      />
    </div>
  )
}

function Detail({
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
