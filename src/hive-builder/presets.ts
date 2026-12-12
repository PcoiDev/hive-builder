// The presets tab's hives: every JSON file in ./presets/, read at build time.
// A preset is a file the Export button wrote, with three fields added at the
// top: `name`, `author` and, if wanted, `description` (and `authorUrl` to
// link the author). Its bees go through the same checks as an import; its
// account is left out, so loading a preset never touches the visitor's own.

import { BEE_BY_ID, activeCombos } from "./hive"
import { importHive } from "./exchange"
import type { BeeColor, Combo, Hive } from "./types"

export interface Preset {
  /** The file name without .json, unique and stable. */
  id: string
  name: string
  author: string
  authorUrl?: string
  description?: string
  hive: Hive
  size: number
  bees: number
  combos: Combo[]
  colors: Record<BeeColor, number>
}

const FILES = import.meta.glob<unknown>("./presets/*.json", {
  eager: true,
  import: "default",
})

const text = (value: unknown) =>
  typeof value === "string" && value.trim() ? value.trim() : undefined

function readPreset(path: string, data: unknown): Preset | null {
  const id = path.replace(/^.*\//, "").replace(/\.json$/, "")
  const meta = (data ?? {}) as Record<string, unknown>
  const name = text(meta.name)
  const author = text(meta.author)
  if (!name || !author) {
    console.warn(`Preset ${id} needs a "name" and an "author"; skipped.`)
    return null
  }
  try {
    const { hive, size } = importHive(JSON.stringify(data))
    const colors: Record<BeeColor, number> = { White: 0, Red: 0, Blue: 0 }
    for (const bee of hive.slice(0, size)) {
      if (bee) colors[BEE_BY_ID[bee.bee].color]++
    }
    return {
      id,
      name,
      author,
      authorUrl: text(meta.authorUrl),
      description: text(meta.description),
      hive,
      size,
      bees: colors.White + colors.Red + colors.Blue,
      combos: [...new Set(activeCombos(hive, size))],
      colors,
    }
  } catch (error) {
    console.warn(`Preset ${id} can't be read:`, error)
    return null
  }
}

/** Every preset, by name. */
export const PRESETS: Preset[] = Object.entries(FILES)
  .flatMap(([path, data]) => {
    const preset = readPreset(path, data)
    return preset ? [preset] : []
  })
  .sort((a, b) => a.name.localeCompare(b.name))
