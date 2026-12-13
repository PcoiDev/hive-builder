// The bee tab: the selected bee's level, gifted, mutation and beequip, what
// it does, and the combos it's part of.

import { Minus, Plus, Trash2, X } from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"

import { BeequipSummary } from "./beequip-editor"
import { MAX_LEVEL, MUTATIONS } from "./bees"
import { COMBOS } from "./combos"
import { BEE_COLOR_DOT, RARITY_COLORS } from "./draw"
import { BeeHex, MutationIcon } from "./hex"
import {
  BEE_BY_ID,
  clampMutationValue,
  formatMutation,
  MUTATION_BY_ID,
  mutationRange,
  type ActiveCombo,
  type NearCombo,
} from "./hive"
import ComboShape from "./combo-shape"
import { tintName } from "./draw"
import { ComboRow, Empty, Row, Section } from "./panel-parts"
import type { HiveStats } from "./stats"
import type { HiveBee } from "./types"

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })
const fmt = (n: number) => (n === Infinity ? "∞" : number.format(n))

// ---------------------------------------------------------------------------
// Bee

/** One figure per pollen color, each under its color's name. */
function PollenRow({
  label,
  hint,
  values,
}: {
  label: string
  hint: string
  values: Record<"White" | "Red" | "Blue", number>
}) {
  return (
    <div className="flex flex-col gap-2.5 rounded-xl bg-foreground/3 px-3 py-3 ring-1 ring-foreground/5">
      <div className="text-center text-xs">
        <span className="font-medium">{label}</span>
        <span className="block text-[0.65rem] text-muted-foreground opacity-70">
          {hint}
        </span>
      </div>
      <dl className="flex flex-col gap-1.5">
        {(["White", "Red", "Blue"] as const).map((color) => (
          <div
            key={color}
            className="flex items-baseline justify-between gap-2"
          >
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span
                className="size-2 rounded-full"
                style={{ background: BEE_COLOR_DOT[color] }}
              />
              {color}
            </dt>
            <dd className="text-base font-semibold tabular-nums">
              {whole.format(values[color])}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

export interface BeePanelProps {
  slot: number | null
  bee: HiveBee | null
  stats: HiveStats["perBee"][number]
  combos: ActiveCombo[]
  /** Combos a bee or two away, to show which of this bee's are close. */
  near: NearCombo[]
  /** Why the bee's beequip doesn't count, if it doesn't. */
  beequipProblem: string | null
  onChange: (bee: HiveBee) => void
  /** Opens the beequip dialog for this bee. */
  onOpenBeequip: () => void
  onRemove: () => void
  onClose: () => void
  onHighlight: (slots: number[] | null) => void
  onFilterCombos: (query: string) => void
  /** Opens the combos tab on this combo. */
  onShowCombo: (combo: string) => void
}

export const BeePanel = React.memo(function BeePanel({
  slot,
  bee,
  stats,
  combos,
  near,
  beequipProblem,
  onChange,
  onOpenBeequip,
  onRemove,
  onClose,
  onHighlight,
  onFilterCombos,
  onShowCombo,
}: BeePanelProps) {
  if (slot === null) return <Empty>Tap a bee in the hive to edit it.</Empty>
  if (!bee) return <Empty>Slot {slot + 1} is empty.</Empty>

  const info = BEE_BY_ID[bee.bee]
  const mutation = bee.mutation ? MUTATION_BY_ID[bee.mutation.id] : undefined
  const range = mutation ? mutationRange(mutation, bee.level) : null
  const setLevel = (level: number) => {
    const next = Math.min(MAX_LEVEL, Math.max(1, Math.round(level) || 1))
    onChange({
      ...bee,
      level: next,
      mutation:
        bee.mutation && mutation
          ? {
              id: mutation.id,
              value: clampMutationValue(mutation, next, bee.mutation.value),
            }
          : undefined,
    })
  }
  const inCombos = combos.filter((entry) => entry.slots.includes(slot))
  // How far the hive is from each combo: 0 when it's built somewhere,
  // otherwise the fewest bees still missing in a close attempt.
  const closeness = new Map<string, number>()
  for (const entry of near) {
    const missing = entry.missing.length
    const known = closeness.get(entry.combo.id)
    if (known === undefined || missing < known) {
      closeness.set(entry.combo.id, missing)
    }
  }
  for (const entry of combos) closeness.set(entry.combo.id, 0)
  // Built combos first, then the closest ones, then the rest.
  const withThisBee = COMBOS.filter((combo) =>
    combo.slots.some((cell) => cell.bee === bee.bee)
  ).sort(
    (a, b) =>
      (closeness.get(a.id) ?? Infinity) - (closeness.get(b.id) ?? Infinity)
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <svg viewBox="-26 -26 52 52" className="size-12 shrink-0" aria-hidden>
          <BeeHex
            bee={bee.bee}
            cx={0}
            cy={0}
            r={25}
            gifted={bee.gifted}
            mutation={bee.mutation?.id}
          />
        </svg>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">
            {bee.gifted ? "Gifted " : ""}
            {bee.bee} Bee
          </span>
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span
              className="size-2 rounded-full"
              style={{ background: RARITY_COLORS[info.rarity] }}
            />
            {info.rarity}
            <span
              className="size-2 rounded-full"
              style={{ background: BEE_COLOR_DOT[info.color] }}
            />
            {info.color === "White" ? "Colorless" : info.color}
            <span>· slot {slot + 1}</span>
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onRemove}
          aria-label="Remove bee"
        >
          <Trash2 />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onClose}
          aria-label="Close"
        >
          <X />
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex items-center justify-between gap-2 rounded-xl border border-input bg-input/20 px-3 py-2 text-sm">
          Gifted
          <Switch
            checked={bee.gifted}
            onCheckedChange={(gifted) => onChange({ ...bee, gifted })}
          />
        </label>
        <div className="flex items-center justify-between gap-1 rounded-xl border border-input bg-input/20 px-1.5 py-1 text-sm">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setLevel(bee.level - 1)}
            aria-label="Level down"
          >
            <Minus />
          </Button>
          <label className="flex items-baseline gap-1">
            <span className="text-xs text-muted-foreground">Lvl</span>
            <input
              value={bee.level}
              onChange={(event) => setLevel(Number(event.target.value))}
              onFocus={(event) => event.target.select()}
              inputMode="numeric"
              className="w-7 bg-transparent text-center font-semibold tabular-nums outline-none"
              aria-label="Level"
            />
          </label>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setLevel(bee.level + 1)}
            aria-label="Level up"
          >
            <Plus />
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <NativeSelect
          value={bee.mutation?.id ?? ""}
          onChange={(event) => {
            const picked = MUTATION_BY_ID[event.target.value]
            onChange({
              ...bee,
              mutation: picked
                ? { id: picked.id, value: mutationRange(picked, bee.level).max }
                : undefined,
            })
          }}
          className="w-full"
          aria-label="Mutation"
        >
          <NativeSelectOption value="">No mutation</NativeSelectOption>
          {MUTATIONS.map((option) => (
            <NativeSelectOption key={option.id} value={option.id}>
              {option.name} {option.op === "Mul" ? "(%)" : "(+)"}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {mutation && range && bee.mutation && (
          <div className="flex items-center gap-3 px-1">
            <MutationIcon group={mutation.group} className="size-4 shrink-0" />
            <input
              type="range"
              min={range.min}
              max={range.max}
              step={mutation.step}
              value={bee.mutation.value}
              disabled={range.min === range.max}
              onChange={(event) =>
                onChange({
                  ...bee,
                  mutation: {
                    id: mutation.id,
                    value: Number(event.target.value),
                  },
                })
              }
              className="h-1 flex-1 cursor-pointer accent-foreground"
              aria-label="Mutation roll"
            />
            <span className="w-32 text-right text-xs text-muted-foreground tabular-nums">
              {formatMutation(mutation, bee.mutation.value)}
            </span>
          </div>
        )}
      </div>

      <Section title="Beequip">
        <BeequipSummary
          bee={bee}
          problem={beequipProblem}
          onOpen={onOpenBeequip}
          onRemove={() => onChange({ ...bee, beequip: undefined })}
        />
      </Section>

      {stats && (
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2">
            <PollenRow
              label="Gather"
              hint={`per trip, every ${info.gatherTime}s`}
              values={stats.gather}
            />
            <PollenRow
              label="Pollen /s"
              hint="with the hive's bonuses"
              values={stats.pollenPerSec}
            />
          </div>
          <dl className="grid grid-cols-3 gap-2 text-center text-sm">
            {[
              {
                label: "Convert",
                value: whole.format(stats.convert),
                hint: `every ${info.convertTime}s`,
              },
              { label: "Attack", value: fmt(stats.attack) },
              { label: "Energy", value: fmt(stats.energy) },
              { label: "Speed", value: fmt(stats.speed) },
              {
                label: "Crit chance",
                value: `${Math.round(stats.critChance * 100)}%`,
              },
              {
                label: "Instant conv.",
                value: `${Math.round(stats.instant * 100)}%`,
                hint: "instant conversion",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="flex flex-col items-center justify-center rounded-xl bg-foreground/3 px-2 py-2 ring-1 ring-foreground/5"
                title={stat.hint}
              >
                <dd className="font-semibold tabular-nums">{stat.value}</dd>
                <dt className="text-xs text-muted-foreground">
                  {stat.label}
                  {stat.hint && (
                    <span className="block text-[0.65rem] opacity-70">
                      {stat.hint}
                    </span>
                  )}
                </dt>
              </div>
            ))}
          </dl>
        </div>
      )}

      <dl className="-my-2 divide-y divide-border/60 text-sm">
        <Row
          label="Gifted hive bonus"
          value={info.gifted}
          muted={!bee.gifted}
        />
        {info.abilities.length > 0 && (
          <Row label="Abilities" value={info.abilities.join(", ")} />
        )}
      </dl>
      {info.bonuses && (
        <p className="-mt-2 text-xs text-pretty text-muted-foreground">
          {info.bonuses}.
        </p>
      )}

      {inCombos.length > 0 && (
        <Section title="In these combos">
          <ul className="flex flex-col gap-2">
            {inCombos.map((entry) => (
              <ComboRow
                key={`${entry.combo.id}:${entry.slots.join()}`}
                combo={entry.combo}
                onHighlight={(on) => onHighlight(on ? entry.slots : null)}
              />
            ))}
          </ul>
        </Section>
      )}

      <Section
        title={`Combos with a ${bee.bee} Bee`}
        aside={
          withThisBee.length > 0 && (
            <button
              type="button"
              onClick={() => onFilterCombos(bee.bee)}
              className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              show all {withThisBee.length}
            </button>
          )
        }
      >
        {withThisBee.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {withThisBee.map((combo) => {
              const missing = closeness.get(combo.id)
              return (
                <li key={combo.id}>
                  <button
                    type="button"
                    onClick={() => onShowCombo(combo.id)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-1.5 py-1 text-left text-sm hover:bg-foreground/5"
                  >
                    <span className="flex h-7 w-9 shrink-0 items-center justify-center">
                      <ComboShape combo={combo} className="max-h-7 max-w-9" />
                    </span>
                    <span
                      className="min-w-0 flex-1 truncate font-medium"
                      style={{ color: tintName(combo.color) }}
                    >
                      {combo.name}
                    </span>
                    {missing === 0 ? (
                      <span className="shrink-0 rounded-full bg-emerald-500/15 px-1.5 text-[0.65rem] text-emerald-600 dark:text-emerald-400">
                        Active
                      </span>
                    ) : missing !== undefined ? (
                      <span className="shrink-0 rounded-full bg-amber-500/15 px-1.5 text-[0.65rem] text-amber-700 dark:text-amber-300">
                        {missing} away
                      </span>
                    ) : null}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Section>
    </div>
  )
})
