// Every combo, as the left panel's second tab: drag one onto the hive to drop
// all its bees at once, or tap it and then tap a slot. Searchable by name,
// bee and effect, and filtered by the colors of bees it takes. The combos a
// bee or two away come first, each with what it needs and a button that
// places it. A combo already in the hive is green, a close one amber; a
// star means it wants gifted bees, a dot a mutation.
//
// Each row is memoized and painted only when scrolled into view
// (content-visibility), so the list costs little while the hive changes.

import { Search, Star } from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { cn } from "@/lib/utils"

import ComboShape from "./combo-shape"
import { COMBOS } from "./combos"
import { MUTATION_COLORS, tintName } from "./draw"
import {
  COMBO_HUE,
  COMBO_HUES,
  parseEffect,
  type ComboHue,
  type NearCombo,
} from "./hive"
import { ComboRow, EffectLine, HueDots } from "./panel-parts"
import type { Combo } from "./types"

type Filter = "all" | "active" | "near" | "malus" | "gifted" | "mutation"

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "near", label: "Almost" },
  { value: "malus", label: "Malus" },
  { value: "gifted", label: "Gifted" },
  { value: "mutation", label: "Mutated" },
]

const hasMalus = (combo: Combo) =>
  combo.effects.some((line) => parseEffect(line).tone === "malus")
const wantsGifted = (combo: Combo) => combo.slots.some((cell) => cell.gifted)

/** What a search looks through, worked out once per combo. */
const HAYSTACK = new Map(
  COMBOS.map((combo) => [
    combo.id,
    [
      combo.name,
      ...combo.effects,
      ...combo.slots.map((cell) => cell.bee),
      combo.mutation ?? "",
    ]
      .join(" ")
      .toLowerCase(),
  ])
)

/** What a close combo still needs, in words. */
function needText(entry: NearCombo) {
  const { combo } = entry
  const extra = [
    combo.mutation && `${combo.mutation.toLowerCase()} mutated`,
    combo.level > 1 && `level ${combo.level}+`,
  ].filter(Boolean)
  const bees = entry.missing.map((index) => {
    const cell = combo.slots[index]
    return `${cell.gifted ? "gifted " : ""}${cell.bee} Bee in slot ${entry.slots[index] + 1}`
  })
  return `Needs ${bees.join(" and ")}${extra.length ? `, ${extra.join(", ")}` : ""}`
}

interface CardProps {
  combo: Combo
  active: boolean
  near: boolean
  armed: boolean
  onPointerDown: (event: React.PointerEvent, combo: Combo) => void
  onArm: (combo: Combo) => void
  onHighlight: (combo: Combo | null) => void
}

const ComboCard = React.memo(function ComboCard({
  combo,
  active,
  near,
  armed,
  onPointerDown,
  onArm,
  onHighlight,
}: CardProps) {
  const gifted = wantsGifted(combo)
  return (
    <li className="[contain-intrinsic-size:auto_5.5rem] [content-visibility:auto]">
      <button
        type="button"
        onPointerDown={(event) => onPointerDown(event, combo)}
        onClick={() => onArm(combo)}
        onPointerEnter={() => onHighlight(combo)}
        onPointerLeave={() => onHighlight(null)}
        onContextMenu={(event) => event.preventDefault()}
        aria-pressed={armed}
        className={cn(
          "flex w-full cursor-grab touch-pan-y items-start gap-2.5 rounded-xl p-2.5 text-left ring-1 transition-colors outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing",
          armed
            ? "bg-foreground/10 ring-foreground/60"
            : active
              ? "bg-emerald-500/10 ring-emerald-500/40 hover:bg-emerald-500/15"
              : near
                ? "bg-amber-500/5 ring-amber-500/25 hover:bg-amber-500/10"
                : "bg-foreground/3 ring-foreground/5 hover:bg-foreground/6"
        )}
      >
        <div className="flex h-14 w-16 shrink-0 items-center justify-center">
          <ComboShape combo={combo} className="max-h-14 max-w-16" />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <div className="flex items-start gap-1.5">
            <span
              className="min-w-0 flex-1 text-sm leading-tight font-medium"
              style={{ color: tintName(combo.color) }}
            >
              {combo.name}
            </span>
            {gifted && (
              <Star
                className="mt-0.5 size-3.5 shrink-0 fill-[#ffd509] text-[#87721c]"
                aria-label="Needs gifted bees"
              />
            )}
            {combo.mutation && (
              <span
                className="mt-1 size-2.5 shrink-0 rounded-full"
                style={{ background: MUTATION_COLORS[combo.mutation] }}
                title={`${combo.mutation} mutation`}
              />
            )}
            <HueDots hue={COMBO_HUE[combo.id]} className="mt-1" />
          </div>
          {(active || near) && (
            <span
              className={cn(
                "text-[0.65rem] font-medium",
                active
                  ? "text-emerald-600 dark:text-emerald-400"
                  : "text-amber-600 dark:text-amber-300"
              )}
            >
              {active ? "Active in your hive" : "Almost done"}
            </span>
          )}
          <div className="flex flex-col text-xs leading-snug">
            {combo.effects.map((line) => (
              <EffectLine key={line} text={line} />
            ))}
          </div>
        </div>
      </button>
    </li>
  )
})

export interface ComboLibraryProps {
  query: string
  onQueryChange: (query: string) => void
  activeIds: Set<string>
  /** Combos a bee or two away, fewest missing first. */
  near: NearCombo[]
  armed: string | null
  onPointerDown: (event: React.PointerEvent, combo: Combo) => void
  onArm: (combo: Combo) => void
  onHighlight: (combo: Combo | null) => void
  onComplete: (entry: NearCombo) => void
}

function ComboLibrary({
  query,
  onQueryChange,
  activeIds,
  near,
  armed,
  onPointerDown,
  onArm,
  onHighlight,
  onComplete,
}: ComboLibraryProps) {
  const [filter, setFilter] = React.useState<Filter>("all")
  const [hue, setHue] = React.useState<ComboHue | "all">("all")
  const deferredQuery = React.useDeferredValue(query)
  const nearIds = React.useMemo(
    () => new Set(near.map((entry) => entry.combo.id)),
    [near]
  )
  const closeShown = near.filter(
    (entry) => hue === "all" || COMBO_HUE[entry.combo.id] === hue
  )

  const shown = React.useMemo(() => {
    const words = deferredQuery
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
    const list = COMBOS.filter((combo) => {
      if (filter === "active" && !activeIds.has(combo.id)) return false
      if (filter === "near" && !nearIds.has(combo.id)) return false
      if (filter === "malus" && !hasMalus(combo)) return false
      if (filter === "gifted" && !wantsGifted(combo)) return false
      if (filter === "mutation" && !combo.mutation) return false
      if (hue !== "all" && COMBO_HUE[combo.id] !== hue) return false
      const haystack = HAYSTACK.get(combo.id)!
      return words.every((word) => haystack.includes(word))
    })
    // What's in the hive first, then what's nearly there.
    const rank = (combo: Combo) =>
      activeIds.has(combo.id) ? 0 : nearIds.has(combo.id) ? 1 : 2
    return list.sort((a, b) => rank(a) - rank(b))
  }, [deferredQuery, filter, hue, activeIds, nearIds])

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => onQueryChange(event.target.value)}
            placeholder="Search"
            title="Search a combo, a bee or an effect"
            className="pl-8"
            aria-label="Search combos"
          />
        </div>
        <NativeSelect
          value={hue}
          onChange={(event) => setHue(event.target.value as ComboHue | "all")}
          aria-label="Bee colors"
          className="w-32"
        >
          <NativeSelectOption value="all">All colors</NativeSelectOption>
          {COMBO_HUES.map((option) => (
            <NativeSelectOption key={option.id} value={option.id}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      <div className="flex flex-wrap items-center gap-1">
        {FILTERS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => setFilter(option.value)}
            aria-pressed={filter === option.value}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
              filter === option.value
                ? "border-foreground bg-foreground text-background"
                : "border-input text-muted-foreground hover:text-foreground"
            )}
          >
            {option.value === "active" && (
              <span className="size-1.5 rounded-full bg-emerald-500" />
            )}
            {option.value === "near" && (
              <span className="size-1.5 rounded-full bg-amber-400" />
            )}
            {option.value === "gifted" && (
              <Star className="size-3 fill-[#ffd509] text-[#87721c]" />
            )}
            {option.label}
            {option.value === "active" &&
              activeIds.size > 0 &&
              ` ${activeIds.size}`}
            {option.value === "near" && nearIds.size > 0 && ` ${nearIds.size}`}
          </button>
        ))}
      </div>

      {filter === "all" && !deferredQuery.trim() && closeShown.length > 0 && (
        <section className="flex flex-col gap-2 rounded-xl bg-amber-500/5 p-2 ring-1 ring-amber-500/25">
          <h3 className="flex items-baseline justify-between px-1 text-sm font-medium">
            Almost done
            <span className="text-xs font-normal text-muted-foreground tabular-nums">
              {closeShown.length}
            </span>
          </h3>
          <ul className="flex max-h-80 flex-col gap-1.5 overflow-y-auto">
            {closeShown.map((entry) => (
              <ComboRow
                key={entry.combo.id}
                combo={entry.combo}
                mark={entry.missing}
                onHighlight={(on) => onHighlight(on ? entry.combo : null)}
                aside={
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => onComplete(entry)}
                  >
                    Complete
                  </Button>
                }
              >
                <span className="text-xs text-amber-700 dark:text-amber-300">
                  {needText(entry)}
                </span>
              </ComboRow>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs text-pretty text-muted-foreground">
        Drag a combo onto the hive.{" "}
        <span className="tabular-nums">
          {shown.length}/{COMBOS.length}
        </span>
      </p>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          No combo matches.
        </p>
      ) : (
        <ul className="-mx-1 flex flex-col gap-1.5 overflow-y-auto px-1 py-1 lg:max-h-[33rem]">
          {shown.map((combo) => (
            <ComboCard
              key={combo.id}
              combo={combo}
              active={activeIds.has(combo.id)}
              near={nearIds.has(combo.id)}
              armed={armed === combo.id}
              onPointerDown={onPointerDown}
              onArm={onArm}
              onHighlight={onHighlight}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

export default React.memo(ComboLibrary)
