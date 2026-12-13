// The presets tab: ready-made hives others put together, each with a small
// picture of the hive, who made it and what it lines up. Loading one replaces
// the hive (undo brings yours back) and leaves the account alone.

import { Search } from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SOCIAL_LINKS } from "@/site"

import { BEE_COLOR_DOT, hexPoints } from "./draw"
import { BeeHex } from "./hex"
import { cellCenter, cellOf, COLS, SLOT_COUNT, TOP_UP, upOf } from "./hive"
import { PRESETS, type Preset } from "./presets"
import type { BeeColor } from "./types"

const DISCORD = SOCIAL_LINKS.find((link) => link.label === "Discord")

// The small hive on each card, laid out like the board.
const R = 30
const APOTHEM = (R * Math.sqrt(3)) / 2
const PAD = 4
const WIDTH = (COLS - 1) * 1.5 * R + 2 * R + PAD * 2
const HEIGHT = (TOP_UP - upOf(1, 1)) * APOTHEM + 2 * APOTHEM + PAD * 2
const CENTERS = Array.from({ length: SLOT_COUNT }, (_, slot) => {
  const { c, r } = cellOf(slot)
  const { x, y } = cellCenter(c, r)
  return { x: x * R + R + PAD, y: y * R + APOTHEM + PAD }
})

const COLORS: BeeColor[] = ["White", "Red", "Blue"]

const MiniHive = React.memo(function MiniHive({ preset }: { preset: Preset }) {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="w-20 shrink-0 self-center"
      aria-hidden
    >
      {CENTERS.map((center, slot) => {
        if (slot >= preset.size) return null
        const bee = preset.hive[slot]
        return (
          <g key={slot}>
            <polygon
              points={hexPoints(center.x, center.y, R * 0.96)}
              className="fill-foreground/8 stroke-foreground/15"
            />
            {bee && (
              <BeeHex
                bee={bee.bee}
                cx={center.x}
                cy={center.y}
                r={R * 0.96}
                gifted={bee.gifted}
                level={bee.level}
              />
            )}
          </g>
        )
      })}
    </svg>
  )
})

function PresetCard({
  preset,
  onLoad,
}: {
  preset: Preset
  onLoad: (preset: Preset) => void
}) {
  return (
    <li className="flex gap-3 rounded-xl bg-foreground/3 p-2.5 ring-1 ring-foreground/5">
      <MiniHive preset={preset} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-sm leading-tight font-medium">
          {preset.name}
        </span>
        <span className="truncate text-xs text-muted-foreground">
          made by{" "}
          {preset.authorUrl ? (
            <a
              href={preset.authorUrl}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-foreground hover:underline"
            >
              {preset.author}
            </a>
          ) : (
            <span className="font-medium text-foreground">{preset.author}</span>
          )}
        </span>
        {preset.description && (
          <p className="line-clamp-2 text-xs text-pretty text-muted-foreground">
            {preset.description}
          </p>
        )}
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
          <span>
            {preset.bees}/{preset.size} bees
          </span>
          <span>·</span>
          <span>
            {preset.combos.length} combo{preset.combos.length === 1 ? "" : "s"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            {COLORS.map((color) => (
              <span key={color} className="inline-flex items-center gap-0.5">
                <span
                  className="size-1.5 rounded-full"
                  style={{ background: BEE_COLOR_DOT[color] }}
                />
                {preset.colors[color]}
              </span>
            ))}
          </span>
        </span>
        <Button
          size="xs"
          variant="outline"
          className="mt-0.5 self-start"
          onClick={() => onLoad(preset)}
        >
          Load
        </Button>
      </div>
    </li>
  )
}

export function PresetsPanel({ onLoad }: { onLoad: (preset: Preset) => void }) {
  const [query, setQuery] = React.useState("")
  const needle = query.trim().toLowerCase()
  const shown = needle
    ? PRESETS.filter((preset) =>
        [preset.name, preset.author, preset.description ?? ""].some((field) =>
          field.toLowerCase().includes(needle)
        )
      )
    : PRESETS

  return (
    <div className="flex flex-col gap-3 lg:h-full lg:min-h-0">
      {PRESETS.length > 0 && (
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search presets"
            className="pl-8"
            aria-label="Search presets"
          />
        </div>
      )}
      {PRESETS.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          No preset yet.
        </p>
      ) : shown.length === 0 ? (
        <p className="py-4 text-center text-sm text-muted-foreground">
          No preset matches.
        </p>
      ) : (
        <ul className="-mr-2 flex max-h-[34rem] flex-col gap-2 overflow-y-auto pr-2 lg:max-h-none lg:min-h-0 lg:flex-1">
          {shown.map((preset) => (
            <PresetCard key={preset.id} preset={preset} onLoad={onLoad} />
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Contact{" "}
        <a
          href={DISCORD?.url}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-foreground hover:underline"
        >
          pcoidev
        </a>{" "}
        to submit a preset.
      </p>
    </div>
  )
}
