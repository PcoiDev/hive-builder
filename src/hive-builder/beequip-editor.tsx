// Beequips on a bee: a summary for the bee tab, and a dialog to pick one
// (the ones the bee can wear first) and set what this copy rolled. Every
// stat a copy can have is listed; the ones only some copies roll, or only
// waxes add, have a switch.

import { Search, Shirt, X } from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

import { BEEQUIPS } from "./beequips"
import { TONE_CLASS } from "./draw"
import {
  BEEQUIP_BY_ID,
  beequipLines,
  beequipProblem,
  defaultStatValue,
  newBeequip,
  statLabel,
  statUnit,
} from "./equip"
import { GearImage } from "./gear-image"
import { StatInput } from "./stat-input"
import type { BeequipStat, HiveBee, HiveBeequip } from "./types"
import { formatValue } from "./bonuses"

const rangeText = (stat: BeequipStat) => {
  const unit = statUnit(stat)
  if (unit === "unlock") return "Caustic Wax"
  const base = stat.base
    ? `${formatValue(unit, stat.base[0])} to ${formatValue(unit, stat.base[1])}`
    : "waxes only"
  return stat.max !== (stat.base?.[1] ?? stat.min)
    ? `${base}, ${formatValue(unit, stat.max)} waxed`
    : base
}

function StatRow({
  stat,
  value,
  onChange,
}: {
  stat: BeequipStat
  value: number | null
  onChange: (value: number | null) => void
}) {
  const unit = statUnit(stat)
  const on = value !== null
  const optional = !stat.always
  return (
    <li
      className={cn(
        "flex items-center gap-2 py-1.5 text-sm",
        !on && "text-muted-foreground"
      )}
    >
      {optional ? (
        <input
          type="checkbox"
          checked={on}
          onChange={(event) =>
            onChange(event.target.checked ? defaultStatValue(stat) : null)
          }
          className="size-3.5 shrink-0 cursor-pointer accent-foreground"
          aria-label={`Has ${statLabel(stat)}`}
        />
      ) : (
        <span className="size-3.5 shrink-0" />
      )}
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate">
          {unit === "unlock" ? `Learns ${stat.stat}` : statLabel(stat)}
          {stat.target === "hive" && (
            <span className="ml-1.5 rounded bg-foreground/5 px-1 text-[0.65rem] text-muted-foreground">
              hive
            </span>
          )}
        </span>
        <span className="text-[0.7rem] text-muted-foreground">
          {rangeText(stat)}
          {stat.caustic && unit !== "unlock" ? " · Caustic Wax" : ""}
        </span>
      </span>
      {on && unit !== "unlock" && (
        <StatInput
          unit={unit}
          value={value}
          min={stat.min}
          max={stat.max}
          step={stat.step}
          onChange={onChange}
          label={statLabel(stat)}
          className={cn(
            (unit === "mul" ? value < 1 : value < 0) && TONE_CLASS.malus
          )}
        />
      )}
    </li>
  )
}

function Picker({
  bee,
  onPick,
}: {
  bee: HiveBee
  onPick: (id: string) => void
}) {
  const [query, setQuery] = React.useState("")
  const list = React.useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return BEEQUIPS.filter((beequip) =>
      words.every((word) => beequip.id.toLowerCase().includes(word))
    )
      .map((beequip) => ({ beequip, problem: beequipProblem(beequip, bee) }))
      .sort((a, b) => Number(!!a.problem) - Number(!!b.problem))
  }, [bee, query])
  const fits = list.filter((entry) => !entry.problem).length

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search beequips"
            className="h-8 pl-8 text-sm"
            aria-label="Search beequips"
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {fits} of {list.length} fit a level {bee.level}{" "}
        {bee.gifted ? "gifted " : ""}
        {bee.bee} Bee. Hover a grey one to see why.
      </p>
      <ul className="grid grid-cols-2 gap-1.5 @md:grid-cols-3">
        {list.map(({ beequip, problem }) => (
          <li key={beequip.id}>
            <button
              type="button"
              onClick={() => onPick(beequip.id)}
              title={problem ?? beequip.description}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg p-1.5 text-left text-xs ring-1 ring-foreground/5 transition-colors hover:bg-foreground/5",
                problem && "opacity-45"
              )}
            >
              <GearImage
                src={beequip.image}
                name={beequip.id}
                rarity={beequip.rarity}
                className="size-8"
              />
              <span className="flex min-w-0 flex-col leading-tight">
                <span className="truncate font-medium">{beequip.id}</span>
                <span className="truncate text-[0.65rem] text-muted-foreground">
                  {problem ??
                    `lvl ${beequip.requires.Lvl ?? 1}+ · max ${beequip.limit}`}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** The stats of the worn copy, with the switch for the optional ones. */
function Editor({
  worn,
  problem,
  onChange,
}: {
  worn: HiveBeequip
  problem: string | null
  onChange: (beequip: HiveBeequip) => void
}) {
  const beequip = BEEQUIP_BY_ID[worn.id]
  const setValue = (index: number, value: number | null) =>
    onChange({
      ...worn,
      values: worn.values.map((old, at) => (at === index ? value : old)),
    })
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <GearImage
          src={beequip.image}
          name={beequip.id}
          rarity={beequip.rarity}
          className="size-12"
        />
        <p className="min-w-0 flex-1 text-xs text-pretty text-muted-foreground">
          {beequip.rarity} · level {beequip.requires.Lvl ?? 1}+ · max{" "}
          {beequip.limit} per hive
          <br />
          <span className="italic">{beequip.description}</span>
        </p>
      </div>
      {problem && (
        <p className="rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-600 ring-1 ring-rose-500/20 dark:text-rose-300">
          {problem}: it doesn’t count in the stats.
        </p>
      )}
      {beequip.documented ? (
        <ul className="-my-1 divide-y divide-border/50">
          {beequip.stats.map((stat, index) => (
            <StatRow
              key={stat.key}
              stat={stat}
              value={worn.values[index] ?? null}
              onChange={(value) => setValue(index, value)}
            />
          ))}
        </ul>
      ) : (
        <p className="text-xs text-pretty text-muted-foreground">
          The wiki has no stat table for this beequip yet, so it only checks who
          can wear it.
        </p>
      )}
    </div>
  )
}

/**
 * The beequip in the bee tab: what the bee wears and its rolls at a glance,
 * or a button to give it one. Picking and editing happen in the dialog.
 */
export function BeequipSummary({
  bee,
  problem,
  onOpen,
  onRemove,
}: {
  bee: HiveBee
  problem: string | null
  onOpen: () => void
  onRemove: () => void
}) {
  const beequip = bee.beequip ? BEEQUIP_BY_ID[bee.beequip.id] : undefined
  if (!bee.beequip || !beequip)
    return (
      <Button variant="outline" className="justify-start" onClick={onOpen}>
        <Shirt />
        Add a beequip
      </Button>
    )
  const lines = beequipLines(bee.beequip)
  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-xl p-2.5 ring-1",
        problem
          ? "bg-rose-500/5 ring-rose-500/30"
          : "bg-foreground/3 ring-foreground/10"
      )}
    >
      <GearImage
        src={beequip.image}
        name={beequip.id}
        rarity={beequip.rarity}
        className="size-10"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium">{beequip.id}</span>
        {problem && (
          <span className="text-xs text-rose-600 dark:text-rose-300">
            {problem}: doesn’t count
          </span>
        )}
        {lines.length > 0 ? (
          <ul className="flex flex-col text-xs text-muted-foreground tabular-nums">
            {lines.slice(0, 4).map((line) => (
              <li key={line.stat.key} className="truncate">
                {line.text}
              </li>
            ))}
            {lines.length > 4 && <li>+{lines.length - 4} more</li>}
          </ul>
        ) : (
          <span className="text-xs text-muted-foreground">No stats set</span>
        )}
      </div>
      <div className="flex shrink-0 gap-1">
        <Button variant="outline" size="xs" onClick={onOpen}>
          Edit
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          onClick={onRemove}
          aria-label="Take the beequip off"
        >
          <X />
        </Button>
      </div>
    </div>
  )
}

/**
 * Picking a beequip for a bee and setting its rolls. Mounted while open, so
 * it always opens fresh: on the picker when the bee wears none, on the rolls
 * when it does; Change goes back to the picker.
 */
export function BeequipDialog({
  onClose,
  bee,
  slot,
  problem,
  onChange,
}: {
  onClose: () => void
  bee: HiveBee | null
  slot: number
  problem: string | null
  onChange: (beequip: HiveBeequip | undefined) => void
}) {
  const [picking, setPicking] = React.useState(false)

  const worn = bee?.beequip
  const beequip = worn ? BEEQUIP_BY_ID[worn.id] : undefined
  const showPicker = !worn || !beequip || picking

  return (
    <Dialog open={bee !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        {bee && (
          <>
            <DialogHeader>
              <DialogTitle>
                {showPicker ? "Pick a beequip" : beequip!.id}
              </DialogTitle>
              <DialogDescription>
                For the {bee.gifted ? "gifted " : ""}
                {bee.bee} Bee, level {bee.level}, slot {slot + 1}.
              </DialogDescription>
            </DialogHeader>
            <div className="@container -mx-4 max-h-[60vh] overflow-y-auto px-4">
              {showPicker ? (
                <Picker
                  bee={bee}
                  onPick={(id) => {
                    onChange(newBeequip(id))
                    setPicking(false)
                  }}
                />
              ) : (
                <Editor worn={worn!} problem={problem} onChange={onChange} />
              )}
            </div>
            <DialogFooter>
              {showPicker ? (
                worn && (
                  <Button variant="outline" onClick={() => setPicking(false)}>
                    Back to {worn.id}
                  </Button>
                )
              ) : (
                <>
                  <Button
                    variant="ghost"
                    className="text-destructive sm:mr-auto"
                    onClick={() => {
                      onChange(undefined)
                      onClose()
                    }}
                  >
                    Take it off
                  </Button>
                  <Button variant="outline" onClick={() => setPicking(true)}>
                    Change
                  </Button>
                  <Button onClick={() => onClose()}>Done</Button>
                </>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
