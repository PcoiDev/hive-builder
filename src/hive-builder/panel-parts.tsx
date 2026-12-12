// Small pieces the side panels share: a titled section, an empty state, a
// label and value row, an effect line in its tone, a combo row and the dots
// for a combo's bee colors.

import * as React from "react"

import { cn } from "@/lib/utils"

import ComboShape from "./combo-shape"
import { tintName, TONE_CLASS } from "./draw"
import { COMBO_HUES, parseEffect, type ComboHue } from "./hive"
import type { Combo } from "./types"

/** One effect line, colored as a bonus, a malus or an ability effect. */
export function EffectLine({
  text,
  className,
}: {
  text: string
  className?: string
}) {
  const effect = parseEffect(text)
  return <span className={cn(TONE_CLASS[effect.tone], className)}>{text}</span>
}

export function Row({
  label,
  value,
  muted,
}: {
  label: React.ReactNode
  value: React.ReactNode
  muted?: boolean
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "text-right font-medium tabular-nums",
          muted && "text-muted-foreground"
        )}
      >
        {value}
      </dd>
    </div>
  )
}

export function Section({
  title,
  aside,
  children,
}: {
  title: string
  aside?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">{title}</h3>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-pretty text-muted-foreground">
      {children}
    </p>
  )
}

/** A small combo row: its shape, name and effects; hovering it lights the hive. */
export function ComboRow({
  combo,
  onHighlight,
  aside,
  mark,
  children,
}: {
  combo: Combo
  onHighlight?: (on: boolean) => void
  aside?: React.ReactNode
  mark?: readonly number[]
  children?: React.ReactNode
}) {
  return (
    <li
      className="flex items-start gap-3 rounded-xl bg-foreground/3 p-2.5 ring-1 ring-foreground/5"
      onPointerEnter={() => onHighlight?.(true)}
      onPointerLeave={() => onHighlight?.(false)}
    >
      <div className="flex h-12 w-14 shrink-0 items-center justify-center">
        <ComboShape combo={combo} mark={mark} className="max-h-12 max-w-14" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-start justify-between gap-2">
          <span
            className="text-sm font-medium"
            style={{ color: tintName(combo.color) }}
          >
            {combo.name}
          </span>
          {aside}
        </div>
        {combo.effects.map((line) => (
          <EffectLine key={line} text={line} className="text-xs" />
        ))}
        {children}
      </div>
    </li>
  )
}

/** The colors of bees a combo takes, as little dots. */
export function HueDots({
  hue,
  className,
}: {
  hue: ComboHue
  className?: string
}) {
  const entry = COMBO_HUES.find((option) => option.id === hue)!
  return (
    <span
      className={cn("inline-flex shrink-0 -space-x-0.5", className)}
      title={`${entry.label} combo: ${entry.hint.toLowerCase()}`}
    >
      {entry.swatch.map((color, index) => (
        <span
          key={index}
          className="size-2 rounded-full ring-1 ring-black/25"
          style={{ background: color }}
        />
      ))}
    </span>
  )
}
