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
import { BEE_COLOR_DOT, MUTATION_COLORS, RARITY_COLORS } from "./draw"
import { BeeHex } from "./hex"
import {
  BEE_BY_ID,
  clampMutationValue,
  formatMutation,
  MUTATION_BY_ID,
  mutationRange,
  type ActiveCombo,
} from "./hive"
import { ComboRow, Empty, Row, Section } from "./panel-parts"
import type { HiveStats } from "./stats"
import type { HiveBee } from "./types"

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 })
const whole = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 })
const fmt = (n: number) => (n === Infinity ? "∞" : number.format(n))

// ---------------------------------------------------------------------------
// Bee

export interface BeePanelProps {
  slot: number | null
  bee: HiveBee | null
  stats: HiveStats["perBee"][number]
  combos: ActiveCombo[]
  /** Why the bee's beequip doesn't count, if it doesn't. */
  beequipProblem: string | null
  onChange: (bee: HiveBee) => void
  /** Opens the beequip dialog for this bee. */
  onOpenBeequip: () => void
  onRemove: () => void
  onClose: () => void
  onHighlight: (slots: number[] | null) => void
  onFilterCombos: (query: string) => void
}

export const BeePanel = React.memo(function BeePanel({
  slot,
  bee,
  stats,
  combos,
  beequipProblem,
  onChange,
  onOpenBeequip,
  onRemove,
  onClose,
  onHighlight,
  onFilterCombos,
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
  const withThisBee = COMBOS.filter((combo) =>
    combo.slots.some((cell) => cell.bee === bee.bee)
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
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: MUTATION_COLORS[mutation.group] }}
            />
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
        <dl className="grid grid-cols-2 gap-2 text-center text-sm @md:grid-cols-3">
          {[
            {
              label: "gather",
              value: `${whole.format(stats.gather.White)} · ${whole.format(stats.gather.Red)} · ${whole.format(stats.gather.Blue)}`,
              hint: `white · red · blue, every ${info.gatherTime}s`,
            },
            {
              label: "pollen /s",
              value: `${whole.format(stats.pollenPerSec.White)} · ${whole.format(stats.pollenPerSec.Red)} · ${whole.format(stats.pollenPerSec.Blue)}`,
              hint: "white · red · blue, with the hive's pollen bonuses",
            },
            {
              label: "convert",
              value: whole.format(stats.convert),
              hint: `every ${info.convertTime}s`,
            },
            { label: "attack", value: fmt(stats.attack) },
            { label: "energy", value: fmt(stats.energy) },
            { label: "speed", value: fmt(stats.speed) },
            {
              label: "crit · instant",
              value: `${Math.round(stats.critChance * 100)}% · ${Math.round(stats.instant * 100)}%`,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl bg-foreground/3 px-2 py-2 ring-1 ring-foreground/5"
              title={stat.hint}
            >
              <dd className="font-semibold tabular-nums">{stat.value}</dd>
              <dt className="text-xs text-muted-foreground">{stat.label}</dt>
            </div>
          ))}
        </dl>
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
          <p className="text-sm text-pretty text-muted-foreground">
            {withThisBee.map((combo) => combo.name).join(", ")}.
          </p>
        )}
      </Section>
    </div>
  )
})
