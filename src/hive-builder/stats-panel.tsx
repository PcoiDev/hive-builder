// The stats tab, read top to bottom: the hive at a glance, what it does
// (capacity, pollen, conversion, attack), then every stat it has, one card
// per line with its total; clicking a stat opens what raises or lowers it.
// Last the active combos: what they add up to, then the combos themselves.
// Every section and stat category folds; `useFolds` keeps that on the
// device.

import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Sparkles,
} from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

import {
  CATEGORIES,
  formatLine,
  formatValue,
  SOURCE_KINDS,
  SOURCE_LABEL,
  type SourceKind,
  type StatLine,
} from "./bonuses"
import { BEE_COLOR_DOT, TONE_CLASS } from "./draw"
import { formatTotal, totalEffects, type ActiveCombo } from "./hive"
import { ComboRow, Empty } from "./panel-parts"
import type { HiveStats } from "./stats"
import type { BeeColor } from "./types"
import { useFolds, type Folds } from "./use-folds"

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
})
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 })
const big = (n: number) => (n >= 10_000 ? compact.format(n) : number.format(n))

/** One color per source, for the dots next to each line. */
const SOURCE_DOT: Record<SourceKind, string> = {
  gifted: "bg-amber-400",
  combo: "bg-violet-400",
  beequip: "bg-sky-400",
  amulet: "bg-fuchsia-400",
  gear: "bg-teal-400",
  tool: "bg-lime-400",
}

const COLORS: BeeColor[] = ["White", "Red", "Blue"]

/** A stat's total: boosts in yellow, maluses in red, unlocks as effects. */
const BOOST_CLASS = "text-amber-600 dark:text-yellow-300"
const totalClass = (tone: string, unlock?: boolean) =>
  unlock ? TONE_CLASS.effect : tone === "malus" ? TONE_CLASS.malus : BOOST_CLASS

/** The sections "Collapse all" folds; categories keep their own state. */
const SECTION_IDS = [
  "numbers",
  "stats",
  "beequips",
  "combo-bonuses",
  "combo-maluses",
  "combo-abilities",
  "active",
]

/**
 * A section whose title folds it. Folded, it shows `summary` in place of
 * `aside`, so the key number stays in sight.
 */
function Fold({
  id,
  title,
  summary,
  aside,
  folds,
  children,
}: {
  id: string
  title: string
  summary?: React.ReactNode
  aside?: React.ReactNode
  folds: Folds
  children: React.ReactNode
}) {
  const folded = folds.isFolded(id)
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <FoldButton folded={folded} onClick={() => folds.toggle(id)}>
          <span className="text-xs font-medium">{title}</span>
        </FoldButton>
        {folded
          ? summary && (
              <span className="min-w-0 truncate text-xs text-muted-foreground tabular-nums">
                {summary}
              </span>
            )
          : aside}
      </div>
      {!folded && children}
    </section>
  )
}

function FoldButton({
  folded,
  onClick,
  children,
}: {
  folded: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-expanded={!folded}
      onClick={onClick}
      className="-mx-1 flex shrink-0 items-center gap-1 rounded-md px-1 py-0.5 text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronDown
        className={cn(
          "size-3.5 shrink-0 transition-transform",
          folded && "-rotate-90"
        )}
      />
      {children}
    </button>
  )
}

function Tile({
  label,
  value,
  hint,
  className,
}: {
  label: string
  value: React.ReactNode
  hint?: React.ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-1 rounded-xl bg-foreground/3 px-3 py-3 text-center ring-1 ring-foreground/5",
        className
      )}
    >
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-2xl leading-tight font-semibold tabular-nums">
        {value}
      </span>
      {hint && (
        <span className="text-[0.7rem] text-pretty text-muted-foreground">
          {hint}
        </span>
      )}
    </div>
  )
}

const Dot = ({ color, className }: { color: string; className?: string }) => (
  <span
    className={cn("size-2 shrink-0 rounded-full", className)}
    style={{ background: color }}
  />
)

// ---------------------------------------------------------------------------
// What the hive does

function Numbers({ stats, folds }: { stats: HiveStats; folds: Folds }) {
  const { capacity, tool } = stats
  const fields = COLORS.flatMap((color) =>
    // Without a bag there's no pollen count to split per field.
    capacity.fields[color] === undefined || capacity.total === 0
      ? []
      : [{ color, value: capacity.fields[color]! }]
  )
  const capacityHint = capacity.bag
    ? [
        `${capacity.bag.id} ${big(capacity.bagCapacity)}`,
        capacity.flat ? `+ ${big(capacity.flat)}` : "",
        Math.abs(capacity.factor - 1) > 1e-9
          ? `× ${number.format(capacity.factor)}`
          : "",
      ]
        .filter(Boolean)
        .join(" ")
    : "Pick your bag in the Account tab."
  const total = (color: BeeColor) =>
    stats.bees.pollenPerSec[color] + (tool?.pollenPerSec[color] ?? 0)

  return (
    <Fold
      id="numbers"
      title="What your hive does"
      folds={folds}
      summary={[
        capacity.total > 0 && `${big(capacity.total)} capacity`,
        `${big(COLORS.reduce((sum, color) => sum + total(color), 0))} pollen/s`,
        `${big(stats.bees.convertPerSec)} convert/s`,
      ]
        .filter(Boolean)
        .join(" · ")}
    >
      <div className="grid grid-cols-2 gap-2">
        <Tile
          label="Capacity"
          value={capacity.total > 0 ? big(capacity.total) : "-"}
          className="col-span-2"
          hint={
            <span className="flex flex-col items-center gap-3">
              <span>{capacityHint}</span>
              {/* What each field color holds, with its own bonuses. */}
              {fields.length > 0 && (
                <span className="flex w-full flex-wrap justify-center gap-x-8 gap-y-2 border-t border-border/50 pt-3">
                  {fields.map((field) => (
                    <span
                      key={field.color}
                      className="flex flex-col items-center gap-0.5"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Dot color={BEE_COLOR_DOT[field.color]} />
                        {field.color} fields
                      </span>
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {big(field.value)}
                      </span>
                    </span>
                  ))}
                </span>
              )}
            </span>
          }
        />
        <div className="col-span-2 flex flex-col items-center gap-2 rounded-xl bg-foreground/3 px-3 py-3 text-center ring-1 ring-foreground/5">
          <span className="text-xs text-muted-foreground">
            Pollen /s by flower color
            {tool ? `, ${tool.tool.id} included` : ""}
          </span>
          <div className="grid w-full grid-cols-3 gap-2">
            {COLORS.map((color) => (
              <span key={color} className="flex flex-col items-center">
                <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Dot color={BEE_COLOR_DOT[color]} />
                  {color}
                </span>
                <span className="text-2xl leading-tight font-semibold tabular-nums">
                  {big(total(color))}
                </span>
              </span>
            ))}
          </div>
        </div>
        <Tile
          label="Convert /s"
          value={big(stats.bees.convertPerSec)}
          hint={`${big(stats.bees.convertAtHivePerSec)} at the hive`}
        />
        <Tile
          label="Bee attack"
          value={big(stats.bees.attack)}
          hint={
            stats.count
              ? `${number.format(stats.bees.attack / stats.count)} per bee`
              : undefined
          }
        />
      </div>
      {!tool && (
        <p className="text-xs text-muted-foreground">
          Pick your tool in the Account tab to add its pollen.
        </p>
      )}
    </Fold>
  )
}

// ---------------------------------------------------------------------------
// Every stat

/**
 * One stat or combo total on a single line: its name and its total. Clicking
 * it opens `children`, what makes the total; without them it doesn't open.
 */
function ExpandRow({
  label,
  value,
  valueClass,
  note,
  children,
}: {
  label: string
  value: string
  valueClass?: string
  /** Small text before the total, like the capacity it makes. */
  note?: string
  children?: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)
  const expandable = Boolean(children)
  return (
    <li className="overflow-hidden rounded-lg bg-foreground/3 ring-1 ring-foreground/5">
      <button
        type="button"
        disabled={!expandable}
        aria-expanded={expandable ? open : undefined}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset enabled:hover:bg-foreground/4"
      >
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-90",
            !expandable && "invisible"
          )}
        />
        <span className="min-w-0 flex-1 truncate text-[0.95rem] leading-tight font-medium">
          {label}
        </span>
        {note && (
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {note}
          </span>
        )}
        <span
          className={cn(
            "shrink-0 text-[0.95rem] leading-none font-semibold tabular-nums",
            valueClass
          )}
        >
          {value}
        </span>
      </button>
      {open && (
        <div className="border-t border-border/60 px-3 pt-2 pb-2.5 pl-8">
          {children}
        </div>
      )}
    </li>
  )
}

/** What makes a stat: how its parts combine, then every giver. */
function StatDetails({ line }: { line: StatLine }) {
  const total = formatLine(line)
  const items = line.sources.flatMap((source) => source.items)
  return (
    <div className="flex flex-col gap-1.5">
      {total.parts.length > 1 && (
        <span className="text-xs text-muted-foreground">
          {total.parts.join(" then ")}
        </span>
      )}
      <ul className="flex flex-col gap-1 text-sm">
        {items.map((item, index) => (
          <li key={index} className="flex items-baseline gap-2">
            <span
              className={cn(
                "size-2 shrink-0 translate-y-[-1px] rounded-full",
                SOURCE_DOT[item.source]
              )}
              title={SOURCE_LABEL[item.source]}
            />
            <span className="min-w-0 flex-1 text-muted-foreground">
              {item.from}
            </span>
            <span
              className={cn(
                "font-medium tabular-nums",
                (item.unit === "mul" ? item.value < 1 : item.value < 0) &&
                  TONE_CLASS.malus
              )}
            >
              {formatValue(item.unit, item.value)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Stats({ stats, folds }: { stats: HiveStats; folds: Folds }) {
  const { ledger, capacity } = stats
  const used = new Set(
    ledger.flatMap((line) => line.sources.map((source) => source.source))
  )
  if (ledger.length === 0)
    return (
      <Empty>No bonus yet: gifted bees, combos and gear add theirs here.</Empty>
    )
  return (
    <Fold
      id="stats"
      title={`Stats · ${ledger.length}`}
      folds={folds}
      summary={ledger
        .filter((line) => !line.unlock)
        .slice(0, 3)
        .map((line) => `${line.label} ${formatLine(line).main}`)
        .join(" · ")}
      aside={
        <span className="flex flex-wrap justify-end gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
          {SOURCE_KINDS.filter((source) => used.has(source)).map((source) => (
            <span key={source} className="inline-flex items-center gap-1">
              <span className={cn("size-2 rounded-full", SOURCE_DOT[source])} />
              {SOURCE_LABEL[source]}
            </span>
          ))}
        </span>
      }
    >
      <div className="flex flex-col gap-4">
        {CATEGORIES.map((category) => {
          const lines = ledger.filter((line) => line.category === category)
          if (lines.length === 0) return null
          const id = `category:${category}`
          const folded = folds.isFolded(id)
          const header = (
            <div className="flex items-center justify-between gap-3">
              <FoldButton folded={folded} onClick={() => folds.toggle(id)}>
                <h4 className="text-xs font-semibold tracking-wide uppercase">
                  {category}
                </h4>
                <span className="text-xs opacity-60">{lines.length}</span>
              </FoldButton>
              {folded && (
                <span className="min-w-0 truncate text-xs text-muted-foreground tabular-nums">
                  {lines
                    .map((line) =>
                      line.unlock
                        ? line.label
                        : `${line.label} ${formatLine(line).main}`
                    )
                    .join(" · ")}
                </span>
              )}
            </div>
          )
          if (folded)
            return (
              <div key={category} className="flex flex-col gap-1.5">
                {header}
              </div>
            )
          if (category === "Player abilities")
            return (
              <div key={category} className="flex flex-col gap-1.5">
                {header}
                <ul className="flex flex-wrap gap-1.5">
                  {lines.map((line) => (
                    <li
                      key={line.label}
                      className={cn(
                        "rounded-lg bg-foreground/3 px-2 py-1 text-sm ring-1 ring-foreground/5",
                        TONE_CLASS.effect
                      )}
                    >
                      {line.label}
                    </li>
                  ))}
                </ul>
              </div>
            )
          return (
            <div key={category} className="flex flex-col gap-1.5">
              {header}
              <ul className="flex flex-col gap-1">
                {lines.map((line) => (
                  <ExpandRow
                    key={line.label}
                    label={line.label}
                    value={formatLine(line).main}
                    valueClass={totalClass(line.tone, line.unlock)}
                    note={
                      line.label === "Capacity" && capacity.total > 0
                        ? `${big(capacity.total)} pollen`
                        : undefined
                    }
                  >
                    {!line.unlock && <StatDetails line={line} />}
                  </ExpandRow>
                ))}
              </ul>
            </div>
          )
        })}
      </div>
      <p className="text-xs text-pretty text-muted-foreground">
        Percentages add up, multipliers from the same kind of source merge
        (gifted ×1.1 and ×1.2 make ×1.3), and different kinds multiply.
      </p>
    </Fold>
  )
}

// ---------------------------------------------------------------------------
// Combos

/**
 * The active combos, in sections: the bonuses they add up to, the maluses,
 * the abilities that can't be summed (lobs, triggers), then each combo.
 */
function ActiveCombos({
  active,
  folds,
  onHighlight,
}: {
  active: ActiveCombo[]
  folds: Folds
  onHighlight: (slots: number[] | null) => void
}) {
  const unique = React.useMemo(
    () => [
      ...new Map(active.map((entry) => [entry.combo.id, entry.combo])).values(),
    ],
    [active]
  )
  const { totals, others } = React.useMemo(() => totalEffects(unique), [unique])
  if (unique.length === 0)
    return <Empty>No combo yet. Drag one in from the Combos tab.</Empty>
  const bonuses = totals.filter((total) => total.tone === "bonus")
  const maluses = totals.filter((total) => total.tone === "malus")

  const totalList = (list: typeof totals) => (
    <ul className="flex flex-col gap-1">
      {list.map((total) => (
        <ExpandRow
          key={`${total.kind}:${total.stat}`}
          label={total.stat}
          value={formatTotal(total)}
          valueClass={totalClass(total.tone)}
        >
          <ul className="flex flex-col gap-0.5 text-sm text-muted-foreground">
            {total.from.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </ExpandRow>
      ))}
    </ul>
  )

  return (
    <>
      {bonuses.length > 0 && (
        <Fold
          id="combo-bonuses"
          title={`Combo bonuses · ${bonuses.length}`}
          folds={folds}
          summary={bonuses
            .slice(0, 3)
            .map((total) => `${total.stat} ${formatTotal(total)}`)
            .join(" · ")}
        >
          {totalList(bonuses)}
        </Fold>
      )}
      {maluses.length > 0 && (
        <Fold
          id="combo-maluses"
          title={`Combo maluses · ${maluses.length}`}
          folds={folds}
          summary={maluses
            .slice(0, 3)
            .map((total) => `${total.stat} ${formatTotal(total)}`)
            .join(" · ")}
        >
          {totalList(maluses)}
        </Fold>
      )}
      {others.length > 0 && (
        <Fold
          id="combo-abilities"
          title={`Combo abilities · ${others.length}`}
          folds={folds}
          summary="Lobs and triggers"
        >
          <ul className="flex flex-col gap-1.5 text-sm">
            {others.map((other) => (
              <li
                key={`${other.combo.id}:${other.text}`}
                className="flex gap-2"
              >
                <Sparkles
                  className={cn("mt-0.5 size-3.5 shrink-0", TONE_CLASS.effect)}
                />
                <span className="text-pretty">
                  <span className={TONE_CLASS.effect}>{other.text}</span>{" "}
                  <span className="text-xs text-muted-foreground">
                    · {other.combo.name}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </Fold>
      )}
      <Fold
        id="active"
        title={`Active combos · ${unique.length}`}
        folds={folds}
        summary={unique
          .slice(0, 3)
          .map((combo) => combo.name)
          .join(" · ")}
      >
        <ul className="grid gap-2 @xl:grid-cols-2">
          {active.map((entry) => (
            <ComboRow
              key={`${entry.combo.id}:${entry.slots.join()}`}
              combo={entry.combo}
              onHighlight={(on) => onHighlight(on ? entry.slots : null)}
            />
          ))}
        </ul>
      </Fold>
    </>
  )
}

// ---------------------------------------------------------------------------
// The tab

export interface StatsPanelProps {
  stats: HiveStats
  /** Open slots. */
  size: number
  active: ActiveCombo[]
  onHighlight: (slots: number[] | null) => void
  onSelect: (slot: number) => void
}

/**
 * The hive at a glance: four figures in one strip, each the same height,
 * with its name on top and a small line under it (left blank where there's
 * nothing to add, so the figures line up).
 */
function Summary({
  stats,
  size,
  combos,
}: {
  stats: HiveStats
  size: number
  combos: number
}) {
  const cells: {
    label: string
    value: React.ReactNode
    sub?: React.ReactNode
  }[] = [
    {
      label: "Bees",
      value: (
        <>
          {stats.count}
          <span className="text-sm font-normal text-muted-foreground">
            /{size}
          </span>
        </>
      ),
      sub: stats.count > 0 && (
        <span className="flex gap-1.5">
          {COLORS.map((color) => (
            <span key={color} className="inline-flex items-center gap-0.5">
              <Dot color={BEE_COLOR_DOT[color]} className="size-1.5" />
              {stats.colors[color]}
            </span>
          ))}
        </span>
      ),
    },
    {
      label: "Gifted",
      value: stats.gifted,
      sub:
        stats.gifted > 0 &&
        `${stats.giftedTypes} type${stats.giftedTypes === 1 ? "" : "s"}`,
    },
    {
      label: "Avg level",
      value: stats.count ? number.format(stats.averageLevel) : "-",
    },
    { label: "Combos", value: combos, sub: combos > 0 && "active" },
  ]
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl bg-foreground/10 ring-1 ring-foreground/10 @md:grid-cols-4">
      {cells.map((cell) => (
        <div
          key={cell.label}
          className="flex flex-col items-center gap-1 bg-card px-1.5 py-3 text-center"
        >
          <span className="text-[0.65rem] tracking-wide text-muted-foreground uppercase">
            {cell.label}
          </span>
          <span className="text-2xl leading-none font-semibold tabular-nums">
            {cell.value}
          </span>
          <span className="flex min-h-4 w-full items-start justify-center text-[0.65rem] text-muted-foreground tabular-nums">
            {cell.sub}
          </span>
        </div>
      ))}
    </div>
  )
}

export const StatsPanel = React.memo(function StatsPanel({
  stats,
  size,
  active,
  onHighlight,
  onSelect,
}: StatsPanelProps) {
  const uniqueCount = new Set(active.map((entry) => entry.combo.id)).size
  const folds = useFolds()
  const anyOpen = SECTION_IDS.some((id) => !folds.isFolded(id))

  return (
    <div className="flex flex-col gap-6">
      <div className="-mb-3 flex items-center justify-end">
        <Button
          size="xs"
          variant="ghost"
          className="text-muted-foreground"
          onClick={() => folds.foldAll(anyOpen ? SECTION_IDS : null)}
        >
          {anyOpen ? <ChevronsDownUp /> : <ChevronsUpDown />}
          {anyOpen ? "Collapse all" : "Expand all"}
        </Button>
      </div>
      <Summary stats={stats} size={size} combos={uniqueCount} />

      <Numbers stats={stats} folds={folds} />

      <Stats stats={stats} folds={folds} />

      {stats.beequips.problems.length > 0 && (
        <Fold
          id="beequips"
          title="Beequips that don’t count"
          folds={folds}
          summary={`${stats.beequips.problems.length} to fix`}
        >
          <ul className="flex flex-col gap-1">
            {stats.beequips.problems.map((problem) => (
              <li key={problem.slot}>
                <button
                  type="button"
                  onClick={() => onSelect(problem.slot)}
                  className="flex w-full items-start gap-2 rounded-lg px-2 py-1 text-left text-sm text-rose-600 hover:bg-rose-500/10 dark:text-rose-300"
                >
                  <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                  {problem.text}
                </button>
              </li>
            ))}
          </ul>
        </Fold>
      )}

      <ActiveCombos active={active} folds={folds} onHighlight={onHighlight} />

      <p className="text-xs text-pretty text-muted-foreground">
        Estimates of what the bees, the tool and the bonuses do on their own.
        Abilities, tokens, boosts and field effects depend on the moment and
        aren’t counted.
      </p>
    </div>
  )
})
