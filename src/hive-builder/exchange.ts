// The hive and the account as a JSON file, to keep or to pass around. Stats
// are written by name (`bee:ConvertMul`, `hive:PollenBonus:Add:Color=Red`)
// rather than by position, so a file stays readable and survives the
// beequip and amulet lists growing.

import {
  BEEQUIP_BY_ID,
  AMULET_BY_ID,
  cleanAccount,
  cleanBeequip,
} from "./equip"
import { clampSize, decodeHive, encodeHive, SLOT_COUNT } from "./hive"
import type { Account, Hive, HiveBee } from "./types"

interface FileStats {
  id: string
  stats: Record<string, number>
}

export interface HiveFile {
  app: "hive-builder"
  version: 1
  slots: number
  bees: (Omit<HiveBee, "beequip"> & { slot: number; beequip?: FileStats })[]
  account: {
    tool: string | null
    amulets: FileStats[]
    /** Accessory ids by slot; older files have none. */
    gear?: Account["gear"]
  }
}

function byName(
  stats: { key: string }[],
  values: (number | null)[]
): Record<string, number> {
  return Object.fromEntries(
    stats.flatMap((stat, index) =>
      values[index] === null || values[index] === undefined
        ? []
        : [[stat.key, values[index]]]
    )
  )
}

const byPosition = (stats: { key: string }[], named: Record<string, unknown>) =>
  stats.map((stat) =>
    typeof named?.[stat.key] === "number" ? (named[stat.key] as number) : null
  )

export function exportHive(
  hive: Hive,
  size: number,
  account: Account
): HiveFile {
  return {
    app: "hive-builder",
    version: 1,
    slots: size,
    bees: hive.flatMap((bee, slot) => {
      if (!bee) return []
      const { beequip, ...rest } = bee
      const info = beequip ? BEEQUIP_BY_ID[beequip.id] : undefined
      return [
        {
          slot,
          ...rest,
          ...(beequip && info
            ? {
                beequip: {
                  id: beequip.id,
                  stats: byName(info.stats, beequip.values),
                },
              }
            : {}),
        },
      ]
    }),
    account: {
      tool: account.tool,
      amulets: Object.values(account.amulets).flatMap((worn) => {
        const amulet = AMULET_BY_ID[worn.id]
        return amulet
          ? [{ id: worn.id, stats: byName(amulet.stats, worn.values) }]
          : []
      }),
      gear: account.gear,
    },
  }
}

/** Reads a file back; throws with a readable message when it isn't one. */
export function importHive(text: string) {
  let data: Partial<HiveFile>
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("This file isn’t JSON.")
  }
  if (data?.app !== "hive-builder" || !Array.isArray(data.bees))
    throw new Error("This JSON isn’t a hive from this builder.")

  // Bees go through the link format's checks: known bee, level in range,
  // mutation roll in range, one of each event bee.
  const entries = data.bees.filter(
    (bee): bee is HiveFile["bees"][number] =>
      Boolean(bee) && typeof bee === "object"
  )
  const plain = entries.map((bee) => ({ ...bee, beequip: undefined }))
  const asHive: Hive = Array.from({ length: SLOT_COUNT }, () => null)
  for (const bee of plain) {
    if (Number.isInteger(bee.slot) && bee.slot >= 0 && bee.slot < SLOT_COUNT)
      asHive[bee.slot] = bee as HiveBee
  }
  const hive = decodeHive(encodeHive(asHive)) ?? asHive.map(() => null)
  for (const bee of entries) {
    const placed = hive[bee.slot]
    const info = bee.beequip ? BEEQUIP_BY_ID[bee.beequip.id] : undefined
    if (!placed || !info || placed.bee !== bee.bee) continue
    placed.beequip = cleanBeequip({
      id: info.id,
      values: byPosition(info.stats, bee.beequip!.stats),
    })
  }

  const account = cleanAccount({
    tool: data.account?.tool ?? null,
    gear: data.account?.gear ?? {},
    amulets: Object.fromEntries(
      (data.account?.amulets ?? []).flatMap((worn) => {
        const amulet = AMULET_BY_ID[worn?.id]
        return amulet
          ? [
              [
                amulet.group,
                { id: amulet.id, values: byPosition(amulet.stats, worn.stats) },
              ],
            ]
          : []
      })
    ),
  })

  return {
    hive,
    size: clampSize(Number(data.slots) || SLOT_COUNT),
    account,
  }
}
