// Compare the hive with another one: a saved hive, a preset or the
// optimizer's proposal. Each figure the stats tab leads with sits next to
// the other hive's, with the change in green when the other one does
// better; then the combos only one of them has.
//
// The other hive's stats use the visitor's account (tool, bag, amulets), so
// the gap is the hives' alone.

import { ArrowRightLeft } from "lucide-react"
import * as React from "react"

import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { cn } from "@/lib/utils"

import { BEE_COLOR_DOT } from "./draw"
import { findCombos } from "./hive"
import { Section } from "./panel-parts"
import { hiveStats, type HiveStats } from "./stats"
import type { Account, Combo, Hive } from "./types"

export interface CompareTarget {
  id: string
  /** What the list shows: "Saved · Blue hive", "Optimizer proposal". */
  label: string
  group: "Optimizer" | "Saved hives" | "Presets"
  hive: Hive
  size: number
}

const COLORS = ["White", "Red", "Blue"] as const

const small = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 })
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
})
const figure = (value: number) =>
  Math.abs(value) >= 10_000 ? compact.format(value) : small.format(value)

/** The figures compared, from a hive's stats. */
function figures(stats: HiveStats, combos: number) {
  const pollen = (color: (typeof COLORS)[number]) =>
    stats.bees.pollenPerSec[color] + (stats.tool?.pollenPerSec[color] ?? 0)
  return {
    bees: stats.count,
    gifted: stats.gifted,
    level: stats.averageLevel,
    combos,
    pollen: COLORS.reduce((sum, color) => sum + pollen(color), 0),
    White: pollen("White"),
    Red: pollen("Red"),
    Blue: pollen("Blue"),
    convert: stats.bees.convertPerSec,
    attack: stats.bees.attack,
    capacity: stats.capacity.total,
  }
}

type Figures = ReturnType<typeof figures>

const ROWS: {
  key: keyof Figures
  label: React.ReactNode
  /** Shown as a percent change rather than a difference. */
  ratio?: boolean
  /** A detail line under the one before it. */
  sub?: boolean
}[] = [
  { key: "bees", label: "Bees" },
  { key: "gifted", label: "Gifted" },
  { key: "level", label: "Avg level" },
  { key: "combos", label: "Combos" },
  { key: "pollen", label: "Pollen /s", ratio: true },
  ...COLORS.map((color) => ({
    key: color,
    label: (
      <span className="inline-flex items-center gap-1.5">
        <span
          className="size-1.5 rounded-full"
          style={{ background: BEE_COLOR_DOT[color] }}
        />
        {color}
      </span>
    ),
    ratio: true,
    sub: true,
  })),
  { key: "convert", label: "Convert /s", ratio: true },
  { key: "attack", label: "Bee attack" },
  { key: "capacity", label: "Capacity", ratio: true },
]

/** How the other hive's figure differs from this one's. */
function change(now: number, other: number, ratio?: boolean) {
  const diff = other - now
  if (Math.abs(diff) < 1e-9) return { text: "=", tone: "same" as const }
  const tone = diff > 0 ? ("up" as const) : ("down" as const)
  if (ratio && now > 0) {
    const pct = (other / now - 1) * 100
    return { text: `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%`, tone }
  }
  return { text: `${diff > 0 ? "+" : ""}${figure(diff)}`, tone }
}

function ComboList({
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

export function ComparePanel({
  stats,
  combos,
  account,
  targets,
  value,
  onChange,
}: {
  /** This hive's stats and active combos, each once. */
  stats: HiveStats
  combos: Combo[]
  account: Account
  targets: CompareTarget[]
  /** The id of the hive compared with, or null. */
  value: string | null
  onChange: (id: string | null) => void
}) {
  const target = targets.find((entry) => entry.id === value) ?? null

  const other = React.useMemo(() => {
    if (!target) return null
    const unique = [
      ...new Map(
        findCombos(target.hive, target.size).active.map((entry) => [
          entry.combo.id,
          entry.combo,
        ])
      ).values(),
    ]
    return {
      combos: unique,
      figures: figures(hiveStats(target.hive, unique, account), unique.length),
    }
  }, [target, account])

  if (targets.length === 0) return null

  const now = figures(stats, combos.length)
  const nowIds = new Set(combos.map((combo) => combo.id))
  const otherIds = new Set(other?.combos.map((combo) => combo.id))
  const onlyOther = other?.combos.filter((combo) => !nowIds.has(combo.id)) ?? []
  const onlyNow = combos.filter((combo) => !otherIds.has(combo.id))
  const groups = (["Optimizer", "Saved hives", "Presets"] as const).filter(
    (group) => targets.some((entry) => entry.group === group)
  )

  return (
    <Section title="Compare">
      <label className="flex items-center gap-2 text-sm">
        <ArrowRightLeft className="size-4 shrink-0 text-muted-foreground" />
        <NativeSelect
          size="sm"
          className="min-w-0 flex-1"
          value={target?.id ?? ""}
          onChange={(event) => onChange(event.target.value || null)}
          aria-label="Hive to compare with"
        >
          <NativeSelectOption value="">
            Compare this hive with…
          </NativeSelectOption>
          {groups.map((group) => (
            <optgroup key={group} label={group}>
              {targets
                .filter((entry) => entry.group === group)
                .map((entry) => (
                  <NativeSelectOption key={entry.id} value={entry.id}>
                    {entry.label}
                  </NativeSelectOption>
                ))}
            </optgroup>
          ))}
        </NativeSelect>
      </label>

      {target && other && (
        <div className="flex flex-col gap-3 rounded-xl bg-foreground/3 p-3 ring-1 ring-foreground/5">
          <table className="w-full text-sm tabular-nums">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="pb-1 text-left font-normal" />
                <th className="pb-1 text-right font-normal">This hive</th>
                <th className="max-w-24 truncate pb-1 pl-2 text-right font-normal">
                  {target.label}
                </th>
                <th className="pb-1 text-right font-normal" />
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => {
                const a = now[row.key]
                const b = other.figures[row.key]
                // Capacity needs a bag picked; without one both are 0.
                if (row.key === "capacity" && a === 0 && b === 0) return null
                const delta = change(a, b, row.ratio)
                return (
                  <tr
                    key={row.key}
                    className={cn(row.sub && "text-xs text-muted-foreground")}
                  >
                    <td
                      className={cn(
                        "py-0.5",
                        row.sub ? "pl-3" : "text-muted-foreground"
                      )}
                    >
                      {row.label}
                    </td>
                    <td className="py-0.5 text-right">{figure(a)}</td>
                    <td
                      className={cn(
                        "py-0.5 text-right",
                        !row.sub && "font-semibold"
                      )}
                    >
                      {figure(b)}
                    </td>
                    <td
                      className={cn(
                        "py-0.5 pl-2 text-right text-xs font-medium",
                        delta.tone === "up" &&
                          "text-emerald-600 dark:text-emerald-400",
                        delta.tone === "down" &&
                          "text-rose-600 dark:text-rose-400",
                        delta.tone === "same" && "text-muted-foreground"
                      )}
                    >
                      {delta.text}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {onlyOther.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">
                Only in {target.label}
              </span>
              <ComboList combos={onlyOther} tone="gain" />
            </div>
          )}
          {onlyNow.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-muted-foreground">
                Only in this hive
              </span>
              <ComboList combos={onlyNow} tone="loss" />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Both use your account (tool, bag, amulets). Green: the other hive
            does better.
          </p>
        </div>
      )}
    </Section>
  )
}
