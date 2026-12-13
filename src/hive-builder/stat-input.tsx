// A number field for a rolled stat, in the unit it reads in: a share is typed
// as a percent (25 for +25%), a multiplier as its factor (1.25), a flat stat
// as itself. The value is kept in range and on its step when the field is
// left.

import * as React from "react"

import { cn } from "@/lib/utils"

import type { Unit } from "./bonuses"
import { clampStat } from "./equip"

const scaleOf = (unit: Unit) => (unit === "pct" ? 100 : 1)
const show = (value: number, unit: Unit) =>
  String(Number((value * scaleOf(unit)).toFixed(4)))

export function StatInput({
  unit,
  value,
  min,
  max,
  step,
  onChange,
  label,
  reduces,
  className,
}: {
  unit: Unit
  value: number
  min: number
  max: number
  step: number
  onChange: (value: number) => void
  label: string
  /** A reduction stored as a positive share: it reads with a minus. */
  reduces?: boolean
  className?: string
}) {
  const [text, setText] = React.useState(() => show(value, unit))
  const [editing, setEditing] = React.useState(false)
  const scale = scaleOf(unit)
  const commit = (raw: string) => {
    const parsed = Number(raw.replace(",", "."))
    if (raw.trim() === "" || !Number.isFinite(parsed)) return
    onChange(clampStat({ min, max, step }, parsed / scale))
  }

  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-0.5 rounded-md border border-input bg-input/20 px-1.5 text-xs tabular-nums focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/40",
        className
      )}
    >
      {unit === "mul" && <span className="text-muted-foreground">×</span>}
      {unit !== "mul" && value >= 0 && (
        <span className="text-muted-foreground">{reduces ? "−" : "+"}</span>
      )}
      <input
        value={editing ? text : show(value, unit)}
        onFocus={(event) => {
          setText(show(value, unit))
          setEditing(true)
          event.target.select()
        }}
        onChange={(event) => {
          setText(event.target.value)
          commit(event.target.value)
        }}
        onBlur={() => setEditing(false)}
        onKeyDown={(event) => {
          if (event.key === "Enter") (event.target as HTMLInputElement).blur()
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault()
            const next = clampStat(
              { min, max, step },
              value + (event.key === "ArrowUp" ? step : -step)
            )
            onChange(next)
            setText(show(next, unit))
          }
        }}
        inputMode="decimal"
        aria-label={label}
        className="w-11 bg-transparent text-right font-medium outline-none"
      />
      {unit === "pct" && <span className="text-muted-foreground">%</span>}
    </span>
  )
}
