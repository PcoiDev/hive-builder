// The left panel's first tab: every bee, to drag into the hive or to tap and
// then tap slots. A bee already in the hive is green with its count, and a
// star marks one that's gifted there.

import { Search } from "lucide-react"
import * as React from "react"

import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

import { BEES, MAX_LEVEL } from "./bees"
import { RARITY_COLORS } from "./draw"
import { BeeHex, GiftedStarIcon } from "./hex"
import type { Rarity } from "./types"

const RARITIES: Rarity[] = [
  "Common",
  "Rare",
  "Epic",
  "Legendary",
  "Mythic",
  "Event",
]

export interface InHive {
  count: number
  gifted: boolean
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        active
          ? "border-foreground bg-foreground text-background"
          : "border-input text-muted-foreground hover:text-foreground"
      )}
    >
      {children}
    </button>
  )
}

const BeeTile = React.memo(function BeeTile({
  id,
  rarity,
  gifted,
  count,
  giftedInHive,
  armed,
  onPointerDown,
  onArm,
}: {
  id: string
  rarity: Rarity
  /** Draw the tile gifted, as new bees will be. */
  gifted: boolean
  /** Copies in the hive, and whether one of them is gifted. */
  count: number
  giftedInHive: boolean
  armed: boolean
  onPointerDown: (event: React.PointerEvent, bee: string) => void
  onArm: (bee: string) => void
}) {
  return (
    <li>
      <button
        type="button"
        onPointerDown={(event) => onPointerDown(event, id)}
        onClick={() => onArm(id)}
        onContextMenu={(event) => event.preventDefault()}
        aria-pressed={armed}
        title={`${id} Bee · ${rarity}${count ? ` · ${count} in your hive` : ""}`}
        className={cn(
          "relative flex w-full cursor-grab touch-pan-y flex-col items-center gap-0.5 rounded-lg px-0.5 pt-1 pb-1 ring-1 transition-colors outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-3 focus-visible:ring-ring/50 active:cursor-grabbing",
          armed
            ? "bg-foreground/10 ring-foreground/50"
            : count
              ? "bg-emerald-500/10 ring-emerald-500/35 hover:bg-emerald-500/15"
              : "ring-transparent hover:bg-foreground/5"
        )}
      >
        <svg viewBox="-22 -20 44 40" className="h-9 w-10" aria-hidden>
          <BeeHex bee={id} cx={0} cy={0} r={20} gifted={gifted} />
        </svg>
        <span
          className={cn(
            "max-w-full truncate text-[0.68rem]",
            count
              ? "text-emerald-600 dark:text-emerald-400"
              : "text-muted-foreground"
          )}
        >
          {id}
        </span>
        {count > 0 && (
          <span className="absolute top-0 right-0.5 flex items-center gap-0.5 rounded-full bg-emerald-500 px-1 text-[0.6rem] leading-4 font-semibold text-white tabular-nums">
            {giftedInHive && <GiftedStarIcon className="size-3" />}
            {count}
          </span>
        )}
      </button>
    </li>
  )
})

export interface BeePaletteProps {
  defaults: { gifted: boolean; level: number }
  onDefaultsChange: (defaults: { gifted: boolean; level: number }) => void
  inHive: Map<string, InHive>
  armed: string | null
  onPointerDown: (event: React.PointerEvent, bee: string) => void
  onArm: (bee: string) => void
}

function BeePalette({
  defaults,
  onDefaultsChange,
  inHive,
  armed,
  onPointerDown,
  onArm,
}: BeePaletteProps) {
  const [query, setQuery] = React.useState("")
  const [rarity, setRarity] = React.useState<Rarity | null>(null)
  const needle = query.trim().toLowerCase()
  const shown = BEES.filter(
    (bee) =>
      (!rarity || bee.rarity === rarity) &&
      bee.id.toLowerCase().includes(needle)
  )
  // The list runs rarity by rarity, each under its own separator.
  const groups = RARITIES.flatMap((option) => {
    const bees = shown.filter((bee) => bee.rarity === option)
    return bees.length ? [{ rarity: option, bees }] : []
  })

  return (
    <div className="flex flex-col gap-3 lg:h-full lg:min-h-0">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search bees"
          className="pl-8"
          aria-label="Search bees"
        />
      </div>
      <div className="flex flex-wrap gap-1">
        <Chip active={rarity === null} onClick={() => setRarity(null)}>
          All
        </Chip>
        {RARITIES.map((option) => (
          <Chip
            key={option}
            active={rarity === option}
            onClick={() => setRarity(rarity === option ? null : option)}
          >
            <span
              className="size-1.5 rounded-full"
              style={{ background: RARITY_COLORS[option] }}
            />
            {option}
          </Chip>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3 rounded-xl border border-input bg-input/20 px-3 py-1.5 text-sm">
        <label className="flex items-center gap-2">
          <Switch
            size="sm"
            checked={defaults.gifted}
            onCheckedChange={(gifted) =>
              onDefaultsChange({ ...defaults, gifted })
            }
          />
          Gifted
        </label>
        <label className="flex items-center gap-2 text-muted-foreground">
          Level
          <input
            value={defaults.level}
            onChange={(event) =>
              onDefaultsChange({
                ...defaults,
                level: Math.min(
                  MAX_LEVEL,
                  Math.max(1, Number(event.target.value) || 1)
                ),
              })
            }
            onFocus={(event) => event.target.select()}
            inputMode="numeric"
            className="w-8 rounded-md bg-transparent text-center font-medium text-foreground tabular-nums outline-none"
            aria-label="Level for new bees"
          />
        </label>
      </div>
      <p className="text-xs text-pretty text-muted-foreground">
        Drag a bee in, or tap it then a slot. Green: in your hive.
      </p>
      {/* One block per rarity, so its sticky header leaves with it instead
          of piling up under the next one. */}
      <div className="-mx-1 flex max-h-96 flex-col overflow-y-auto px-1 pb-1 lg:max-h-none lg:min-h-0 lg:flex-1">
        {groups.map((group, index) => (
          <section key={group.rarity} aria-label={group.rarity}>
            <h3
              // One pixel above the top, so no sliver of the bees scrolling
              // under shows through when the scroll stops between pixels.
              className={cn(
                // Over the list's side padding too, so the tiles' 1px rings
                // scrolling under it don't peek out at its ends.
                "sticky -top-px z-10 -mx-1 flex items-center gap-1.5 bg-card px-1 pb-1.5 text-[0.7rem] font-medium text-muted-foreground",
                index > 0 && "pt-1.5"
              )}
            >
              <span
                className="size-1.5 rounded-full"
                style={{ background: RARITY_COLORS[group.rarity] }}
              />
              {group.rarity}
              <span className="tabular-nums opacity-60">
                {group.bees.length}
              </span>
              <span className="h-px flex-1 bg-border/40" />
            </h3>
            {/* py-px: the tiles' rings sit 1px outside them, and the opaque
                sticky headers above and below would otherwise cover it. */}
            <ul className="grid grid-cols-4 gap-1 py-px @sm:grid-cols-5">
              {group.bees.map((bee) => (
                <BeeTile
                  key={bee.id}
                  id={bee.id}
                  rarity={bee.rarity}
                  gifted={defaults.gifted}
                  count={inHive.get(bee.id)?.count ?? 0}
                  giftedInHive={inHive.get(bee.id)?.gifted ?? false}
                  armed={armed === bee.id}
                  onPointerDown={onPointerDown}
                  onArm={onArm}
                />
              ))}
            </ul>
          </section>
        ))}
        {groups.length === 0 && (
          <p className="py-4 text-center text-sm text-muted-foreground">
            No bee matches.
          </p>
        )}
      </div>
    </div>
  )
}

export default React.memo(BeePalette)
