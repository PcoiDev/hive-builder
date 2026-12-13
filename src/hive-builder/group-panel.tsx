// The bee tab with several bees selected: who they are, what they add up to,
// and changes that apply to all of them at once (gifted, level, beequips,
// remove). Clicking one of the faces narrows the selection to that bee.
// Empty slots can be selected too, to paste into.

import { Crown, Minus, Plus, Trash2, X } from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"

import { MAX_LEVEL } from "./bees"
import { BeeHex } from "./hex"
import { withLevel } from "./hive"
import { Row, Section } from "./panel-parts"
import type { HiveStats } from "./stats"
import type { Hive, HiveBee } from "./types"

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 })

export interface GroupPanelProps {
  slots: readonly number[]
  hive: Hive
  perBee: HiveStats["perBee"]
  onEdit: (edit: (bee: HiveBee) => HiveBee) => void
  onRemove: () => void
  onSelectOnly: (slot: number) => void
  onClear: () => void
}

export const GroupPanel = React.memo(function GroupPanel({
  slots,
  hive,
  perBee,
  onEdit,
  onRemove,
  onSelectOnly,
  onClear,
}: GroupPanelProps) {
  const entries = slots.flatMap((slot) =>
    hive[slot] ? [{ slot, bee: hive[slot]! }] : []
  )
  const bees = entries.map((entry) => entry.bee)
  const empty = slots.length - entries.length
  const gifted = bees.filter((bee) => bee.gifted).length
  const allGifted = bees.length > 0 && gifted === bees.length
  const low = Math.min(...bees.map((bee) => bee.level))
  const high = Math.max(...bees.map((bee) => bee.level))
  const withBeequip = bees.filter((bee) => bee.beequip).length
  const pollen = entries.reduce((sum, { slot }) => {
    const own = perBee[slot]?.pollenPerSec
    return own ? sum + own.White + own.Red + own.Blue : sum
  }, 0)
  const convert = entries.reduce(
    (sum, { slot }) => sum + (perBee[slot]?.convertPerSec ?? 0),
    0
  )

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="font-medium">
            {bees.length > 0
              ? `${bees.length} bee${bees.length === 1 ? "" : "s"} selected`
              : `${empty} empty slots selected`}
          </span>
          <span className="text-xs text-muted-foreground">
            {bees.length === 0
              ? "Ctrl + V pastes the copied bee into each of them."
              : empty > 0
                ? `And ${empty} empty slot${empty === 1 ? "" : "s"}. Changes here apply to the bees.`
                : "Changes here apply to all of them."}
          </span>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={onClear}
          aria-label="Clear the selection"
        >
          <X />
        </Button>
      </div>

      {bees.length > 0 && (
        <>
          <ul className="flex flex-wrap gap-1">
            {entries.map(({ slot, bee }) => (
              <li key={slot}>
                <button
                  type="button"
                  onClick={() => onSelectOnly(slot)}
                  title={`${bee.gifted ? "Gifted " : ""}${bee.bee} Bee, level ${bee.level} (slot ${slot + 1})`}
                  className="block rounded-md outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <svg viewBox="-26 -26 52 52" className="size-9" aria-hidden>
                    <BeeHex
                      bee={bee.bee}
                      cx={0}
                      cy={0}
                      r={25}
                      gifted={bee.gifted}
                      level={bee.level}
                      mutation={bee.mutation?.id}
                      showLevel
                    />
                  </svg>
                  <span className="sr-only">
                    Select only the {bee.bee} Bee in slot {slot + 1}
                  </span>
                </button>
              </li>
            ))}
          </ul>

          <dl className="grid grid-cols-2 gap-2 text-sm">
            {[
              ["Gifted", `${gifted}/${bees.length}`],
              ["Level", low === high ? String(low) : `${low}–${high}`],
              ["Pollen /s", number.format(pollen)],
              ["Convert /s", number.format(convert)],
            ].map(([label, value]) => (
              <div
                key={label}
                className="rounded-xl bg-foreground/[0.04] px-3 py-2"
              >
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>

          <Section title="Change all">
            <dl className="flex flex-col divide-y divide-border/60 text-sm">
              <Row
                label="Gifted"
                value={
                  <Switch
                    checked={allGifted}
                    onCheckedChange={(checked) =>
                      onEdit((bee) => ({ ...bee, gifted: checked }))
                    }
                    aria-label="Make every selected bee gifted"
                  />
                }
              />
              <Row
                label="Level"
                value={
                  <span className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon-xs"
                      onClick={() =>
                        onEdit((bee) => withLevel(bee, bee.level - 1))
                      }
                      aria-label="Every selected bee one level down"
                    >
                      <Minus />
                    </Button>
                    <NativeSelect
                      size="sm"
                      value={low === high ? String(low) : ""}
                      onChange={(event) => {
                        const level = Number(event.target.value)
                        if (level) onEdit((bee) => withLevel(bee, level))
                      }}
                      aria-label="Set every selected bee's level"
                    >
                      {low !== high && (
                        <NativeSelectOption value="">
                          {low}–{high}
                        </NativeSelectOption>
                      )}
                      {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map(
                        (level) => (
                          <NativeSelectOption key={level} value={level}>
                            {level}
                          </NativeSelectOption>
                        )
                      )}
                    </NativeSelect>
                    <Button
                      variant="outline"
                      size="icon-xs"
                      onClick={() =>
                        onEdit((bee) => withLevel(bee, bee.level + 1))
                      }
                      aria-label="Every selected bee one level up"
                    >
                      <Plus />
                    </Button>
                  </span>
                }
              />
            </dl>
            <div className="flex flex-wrap gap-1.5 pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onEdit((bee) => withLevel(bee, MAX_LEVEL))}
              >
                <Crown />
                Max level
              </Button>
              {withBeequip > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    onEdit((bee) => ({ ...bee, beequip: undefined }))
                  }
                >
                  <X />
                  Take {withBeequip} beequip{withBeequip === 1 ? "" : "s"} off
                </Button>
              )}
              <Button variant="destructive" size="sm" onClick={onRemove}>
                <Trash2 />
                Remove {bees.length} bee{bees.length === 1 ? "" : "s"}
              </Button>
            </div>
          </Section>
        </>
      )}

      <p className="text-xs text-pretty text-muted-foreground">
        Shift + click or drag to select · Ctrl + A all · Ctrl + C, X, V copy,
        cut and paste · Esc clears
      </p>
    </div>
  )
})
