// The account tab: the tool in hand, the accessories worn (bag, mask, belt,
// boots and both guards) and the amulets, one per kind, each with the stats
// this copy rolled. They all count in the stats tab next to the hive's own
// bonuses; the bag is where the capacity number starts.

import { ChevronRight } from "lucide-react"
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
import { cn } from "@/lib/utils"

import { TONE_CLASS } from "./draw"
import { ACCESSORIES } from "./accessories"
import { AmuletScanDialog } from "./amulet-scan-dialog"
import type { AmuletReading } from "./amulet-scan"
import {
  ACCESSORY_BY_ID,
  ACCESSORY_SLOTS,
  AMULET_BY_ID,
  AMULET_GROUPS,
  defaultStatValue,
  formatStat,
  formatStatValue,
  statReduces,
  newAmulet,
  poolCount,
  statLabel,
  statUnit,
  TOOL_BY_ID,
} from "./equip"
import { GearImage } from "./gear-image"
import { AMULET_IMAGE, TOOLS } from "./gear"
import { EffectLine } from "./panel-parts"
import { StatInput } from "./stat-input"
import type {
  AccessorySlot,
  Account,
  AccountAmulet,
  Amulet,
  AmuletStat,
} from "./types"

const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })

const TIER_COLORS: Record<string, string> = {
  Bronze: "#c07a3a",
  Silver: "#c9ccd6",
  Gold: "#f2c230",
  Diamond: "#6fd6f2",
  Supreme: "#4ade80",
}

/**
 * The amulet's picture from the wiki. With none worn, the kind's first tier
 * stands in, faded; a tinted letter badge if a picture won't load.
 */
function AmuletBadge({
  amulet,
  group,
  placeholder,
}: {
  amulet?: Amulet
  group: string
  /** An amulet of the kind, for the faded picture when none is worn. */
  placeholder?: Amulet
}) {
  const shown = amulet ?? placeholder
  const src = shown ? AMULET_IMAGE[shown.id] : undefined
  if (src)
    return (
      <span className={cn("shrink-0", !amulet && "opacity-35 grayscale")}>
        <GearImage src={src} name={group} className="size-9" />
      </span>
    )
  const color = amulet ? (TIER_COLORS[amulet.tier] ?? "#f2c230") : undefined
  return (
    <span
      className={cn(
        "inline-flex size-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-1",
        amulet
          ? "text-zinc-900 ring-black/10"
          : "bg-foreground/5 text-muted-foreground ring-foreground/10"
      )}
      style={
        color
          ? {
              background: `radial-gradient(circle at 35% 30%, #fff8 0, ${color} 55%)`,
            }
          : undefined
      }
      aria-hidden
    >
      {group
        .split(" ")
        .map((word) => word[0])
        .join("")}
    </span>
  )
}

function rangeText(stat: AmuletStat) {
  const unit = statUnit(stat)
  if (unit === "unlock") return ""
  return stat.min === stat.max
    ? formatStatValue(stat, stat.min)
    : `${formatStatValue(stat, stat.min)} to ${formatStatValue(stat, stat.max)}`
}

function AmuletStats({
  amulet,
  worn,
  onChange,
}: {
  amulet: Amulet
  worn: AccountAmulet
  onChange: (worn: AccountAmulet) => void
}) {
  const setValue = (index: number, value: number | null) =>
    onChange({
      ...worn,
      values: worn.values.map((old, at) => (at === index ? value : old)),
    })
  // Stats by slot: a fixed stat is a slot of its own, a pool shares one.
  const slots = [...new Set(amulet.stats.map((stat) => stat.slot))]

  return (
    <div className="flex flex-col gap-3">
      {slots.map((slot) => {
        const stats = amulet.stats
          .map((stat, index) => ({ stat, index }))
          .filter((entry) => entry.stat.slot === slot)
        const pick = stats[0].stat.pick
        const picked = poolCount(amulet, worn.values, slot)
        return (
          <div key={slot} className="flex flex-col">
            {pick && (
              <span className="pb-1 text-[0.7rem] text-muted-foreground">
                Pick {pick} of {stats.length} · {picked} on
              </span>
            )}
            <ul className="divide-y divide-border/50">
              {stats.map(({ stat, index }) => {
                const value = worn.values[index] ?? null
                const on = value !== null
                const unit = statUnit(stat)
                const switchable = Boolean(pick || stat.optional)
                const full = Boolean(pick && !on && picked >= pick)
                return (
                  <li
                    key={stat.key}
                    className={cn(
                      "flex items-center gap-2 py-1.5 text-sm",
                      !on && "text-muted-foreground"
                    )}
                  >
                    {switchable ? (
                      <input
                        type="checkbox"
                        checked={on}
                        disabled={full}
                        onChange={(event) =>
                          setValue(
                            index,
                            event.target.checked ? defaultStatValue(stat) : null
                          )
                        }
                        className="size-3.5 shrink-0 cursor-pointer accent-foreground disabled:cursor-not-allowed"
                        aria-label={`Has ${statLabel(stat)}`}
                      />
                    ) : (
                      <span className="size-3.5 shrink-0" />
                    )}
                    <span className="flex min-w-0 flex-1 flex-col leading-tight">
                      <span className="truncate">{statLabel(stat)}</span>
                      {unit !== "unlock" && (
                        <span className="text-[0.7rem] text-muted-foreground">
                          {rangeText(stat)}
                        </span>
                      )}
                    </span>
                    {on && unit !== "unlock" && stat.min !== stat.max && (
                      <StatInput
                        unit={unit}
                        value={value}
                        min={stat.min}
                        max={stat.max}
                        step={stat.step}
                        onChange={(next) => setValue(index, next)}
                        label={statLabel(stat)}
                        reduces={statReduces(stat)}
                        className={cn(value < 0 && TONE_CLASS.malus)}
                      />
                    )}
                    {on && unit !== "unlock" && stat.min === stat.max && (
                      <span className="text-xs font-medium tabular-nums">
                        {formatStatValue(stat, value)}
                      </span>
                    )}
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}
    </div>
  )
}

/** One kind of amulet: its tier, then the stats this copy rolled. */
function AmuletDialog({
  group,
  options,
  worn,
  scanned,
  onChange,
  onClose,
}: {
  group: string
  options: Amulet[]
  worn: AccountAmulet | undefined
  /** What a screenshot just read into it, to have it checked. */
  scanned?: AmuletReading
  onChange: (worn: AccountAmulet | undefined) => void
  onClose: () => void
}) {
  const amulet = worn ? AMULET_BY_ID[worn.id] : undefined
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{group} Amulet</DialogTitle>
          <DialogDescription>
            {scanned
              ? `Read ${scanned.found} ${scanned.found === 1 ? "line" : "lines"} from your screenshot. Check them against the game and fix what's off.`
              : "Pick its tier, then tick the stats yours has and set what each rolled."}
          </DialogDescription>
          {scanned && scanned.missed.length > 0 && (
            <p className="text-xs text-pretty text-amber-500">
              Not matched, set by hand: {scanned.missed.join(" · ")}
            </p>
          )}
        </DialogHeader>
        <div
          className="flex flex-wrap gap-1.5"
          role="radiogroup"
          aria-label="Tier"
        >
          {options.map((option) => {
            const on = option.id === worn?.id
            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => !on && onChange(newAmulet(option.id))}
                className={cn(
                  "flex items-center gap-1.5 rounded-full py-1 pr-3 pl-1 text-xs font-medium ring-1 transition-colors",
                  on
                    ? "bg-foreground/10 ring-foreground/40"
                    : "ring-foreground/10 hover:bg-foreground/5"
                )}
              >
                {AMULET_IMAGE[option.id] ? (
                  <img
                    src={AMULET_IMAGE[option.id]}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="size-6 object-contain"
                  />
                ) : (
                  <span
                    className="size-4 rounded-full ring-1 ring-black/20"
                    style={{
                      background: TIER_COLORS[option.tier] ?? "#f2c230",
                    }}
                  />
                )}
                {option.tier}
              </button>
            )
          })}
        </div>
        {amulet && worn ? (
          <div className="-mx-4 max-h-[55vh] overflow-y-auto px-4">
            <AmuletStats amulet={amulet} worn={worn} onChange={onChange} />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            No {group} Amulet worn. Pick a tier to add one.
          </p>
        )}
        <DialogFooter>
          {worn && (
            <Button
              variant="ghost"
              className="text-destructive sm:mr-auto"
              onClick={() => {
                onChange(undefined)
                onClose()
              }}
            >
              Remove
            </Button>
          )}
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** "1.2M pollen" style for bag capacities. */
const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
})

/** One body slot: every accessory that goes there, click one to wear it. */
function AccessoryDialog({
  slot,
  label,
  worn,
  onChange,
  onClose,
}: {
  slot: AccessorySlot
  label: string
  worn: string | undefined
  onChange: (id: string | undefined) => void
  onClose: () => void
}) {
  const options = ACCESSORIES.filter((accessory) => accessory.slot === slot)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>
            {slot === "bag"
              ? "Your bag: its capacity starts your capacity number."
              : "Its stats add to the Stats tab."}
          </DialogDescription>
        </DialogHeader>
        <ul
          className="-mx-4 grid max-h-[60vh] gap-1.5 overflow-y-auto px-4 py-0.5 sm:grid-cols-2"
          role="radiogroup"
          aria-label={label}
        >
          {options.map((option) => {
            const on = option.id === worn
            return (
              <li key={option.id}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => onChange(on ? undefined : option.id)}
                  className={cn(
                    "flex h-full w-full items-start gap-3 rounded-xl p-2.5 text-left ring-1 transition-colors hover:bg-foreground/5",
                    on
                      ? "bg-emerald-500/10 ring-2 ring-emerald-500/60 hover:bg-emerald-500/15"
                      : "ring-foreground/10"
                  )}
                >
                  <GearImage
                    src={option.image}
                    name={option.id}
                    className="size-11 shrink-0"
                  />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5 leading-tight">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium">{option.id}</span>
                      {option.capacity !== undefined && (
                        <span className="text-xs font-semibold text-amber-600 tabular-nums dark:text-amber-400">
                          {compact.format(option.capacity)}
                        </span>
                      )}
                    </span>
                    {option.effects.length > 0 ? (
                      <span className="flex flex-col text-xs">
                        {option.effects.map((effect) => (
                          <EffectLine key={effect} text={effect} />
                        ))}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {option.capacity !== undefined
                          ? `Holds ${whole.format(option.capacity)} pollen.`
                          : "No stats."}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <DialogFooter>
          {worn && (
            <Button
              variant="ghost"
              className="text-destructive sm:mr-auto"
              onClick={() => {
                onChange(undefined)
                onClose()
              }}
            >
              Remove
            </Button>
          )}
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export const AccountPanel = React.memo(function AccountPanel({
  account,
  onChange,
}: {
  account: Account
  onChange: (account: Account) => void
}) {
  const tool = account.tool ? TOOL_BY_ID[account.tool] : undefined
  /** The amulet kind whose dialog is open. */
  const [editing, setEditing] = React.useState<string | null>(null)
  const editingGroup = AMULET_GROUPS.find((entry) => entry.group === editing)
  const [scanning, setScanning] = React.useState(false)
  /** The last screenshot read, shown in its amulet's dialog. */
  const [scanned, setScanned] = React.useState<AmuletReading | null>(null)
  /** The accessory slot whose dialog is open. */
  const [editingSlot, setEditingSlot] = React.useState<AccessorySlot | null>(
    null
  )
  const editingAccessory = ACCESSORY_SLOTS.find(
    (entry) => entry.slot === editingSlot
  )

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <h3 className="text-xs font-medium text-muted-foreground">Tool</h3>
          {tool && (
            <span className="text-xs text-muted-foreground tabular-nums">
              {tool.pollen} pollen × {tool.patches} patches every {tool.time}s
            </span>
          )}
        </div>
        <ul className="grid grid-cols-4 gap-1.5 @md:grid-cols-5">
          {TOOLS.map((option) => {
            const selected = option.id === account.tool
            const base = (option.pollen * option.patches) / option.time
            return (
              <li key={option.id}>
                <button
                  type="button"
                  onClick={() =>
                    onChange({ ...account, tool: selected ? null : option.id })
                  }
                  aria-pressed={selected}
                  title={`${option.id} · ${option.shop}`}
                  className={cn(
                    "flex w-full flex-col items-center gap-1 rounded-lg p-1.5 text-center ring-1 ring-foreground/5 transition-colors hover:bg-foreground/5",
                    selected &&
                      "bg-emerald-500/10 ring-2 ring-emerald-500/60 hover:bg-emerald-500/15"
                  )}
                >
                  <GearImage
                    src={option.image}
                    name={option.id}
                    className="size-9"
                  />
                  <span className="line-clamp-1 text-[0.65rem] leading-tight font-medium">
                    {option.id}
                  </span>
                  <span className="text-[0.6rem] text-muted-foreground tabular-nums">
                    {whole.format(base)}/s
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        {!tool && (
          <p className="text-xs text-muted-foreground">
            Pick your tool to add its pollen to the stats.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">
          Accessories
        </h3>
        <ul className="grid gap-1.5 @md:grid-cols-2">
          {ACCESSORY_SLOTS.map(({ slot, label }) => {
            const id = account.gear[slot]
            const accessory = id ? ACCESSORY_BY_ID[id] : undefined
            const summary = accessory
              ? [
                  accessory.capacity !== undefined &&
                    `${whole.format(accessory.capacity)} capacity`,
                  ...accessory.effects,
                ]
                  .filter(Boolean)
                  .join(" · ") || "No stats"
              : "None, click to pick"
            return (
              <li key={slot}>
                <button
                  type="button"
                  onClick={() => setEditingSlot(slot)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl p-2.5 text-left ring-1 transition-colors hover:bg-foreground/5",
                    accessory
                      ? "bg-foreground/4 ring-foreground/10"
                      : "ring-foreground/5"
                  )}
                >
                  {accessory ? (
                    <GearImage
                      src={accessory.image}
                      name={accessory.id}
                      className="size-8 shrink-0"
                    />
                  ) : (
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-foreground/5 text-xs text-muted-foreground">
                      {label[0]}
                    </span>
                  )}
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate text-sm font-medium">
                      {accessory ? accessory.id : label}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {accessory && (
                        <span className="text-foreground/70">{label} · </span>
                      )}
                      {summary}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            )
          })}
        </ul>
        {!account.gear.bag && (
          <p className="text-xs text-muted-foreground">
            Pick your bag to read your capacity in the stats tab.
          </p>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-medium text-muted-foreground">Amulets</h3>
          <Button variant="outline" size="xs" onClick={() => setScanning(true)}>
            Read a screenshot
          </Button>
        </div>
        <ul className="grid gap-1.5 @md:grid-cols-2">
          {AMULET_GROUPS.map(({ group }) => {
            const worn = account.amulets[group]
            const amulet = worn ? AMULET_BY_ID[worn.id] : undefined
            const lines =
              amulet && worn
                ? amulet.stats.flatMap((stat, index) => {
                    const value = worn.values[index]
                    return value === null || value === undefined
                      ? []
                      : [formatStat(stat, value)]
                  })
                : []
            return (
              <li key={group}>
                <button
                  type="button"
                  onClick={() => setEditing(group)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl p-2.5 text-left ring-1 transition-colors hover:bg-foreground/5",
                    amulet
                      ? "bg-foreground/4 ring-foreground/10"
                      : "ring-foreground/5"
                  )}
                >
                  <AmuletBadge
                    amulet={amulet}
                    group={group}
                    placeholder={
                      AMULET_GROUPS.find((entry) => entry.group === group)
                        ?.amulets[0]
                    }
                  />
                  <span className="flex min-w-0 flex-1 flex-col leading-tight">
                    <span className="truncate text-sm font-medium">
                      {amulet ? amulet.id : `${group} Amulet`}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {amulet
                        ? lines.length
                          ? lines.join(" · ")
                          : "No stats set"
                        : "None, click to add"}
                    </span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                </button>
              </li>
            )
          })}
        </ul>
        <p className="text-xs text-pretty text-muted-foreground">
          An amulet comes with a few sure stats and picks the rest from pools.
          Open one to pick its tier, tick the stats yours has and set what it
          rolled, or read it from a screenshot of its tooltip.
        </p>
      </section>

      {editingGroup && (
        <AmuletDialog
          key={editingGroup.group}
          group={editingGroup.group}
          options={editingGroup.amulets}
          worn={account.amulets[editingGroup.group]}
          scanned={
            scanned?.amulet.group === editingGroup.group ? scanned : undefined
          }
          onChange={(worn) => {
            const amulets = { ...account.amulets }
            if (worn) amulets[editingGroup.group] = worn
            else delete amulets[editingGroup.group]
            onChange({ ...account, amulets })
          }}
          onClose={() => {
            setEditing(null)
            setScanned(null)
          }}
        />
      )}
      {scanning && (
        <AmuletScanDialog
          onRead={(reading) => {
            onChange({
              ...account,
              amulets: {
                ...account.amulets,
                [reading.amulet.group]: reading.worn,
              },
            })
            setScanning(false)
            setScanned(reading)
            setEditing(reading.amulet.group)
          }}
          onClose={() => setScanning(false)}
        />
      )}
      {editingAccessory && (
        <AccessoryDialog
          key={editingAccessory.slot}
          slot={editingAccessory.slot}
          label={editingAccessory.label}
          worn={account.gear[editingAccessory.slot]}
          onChange={(id) => {
            const gear = { ...account.gear }
            if (id) gear[editingAccessory.slot] = id
            else delete gear[editingAccessory.slot]
            onChange({ ...account, gear })
          }}
          onClose={() => setEditingSlot(null)}
        />
      )}
    </div>
  )
})
