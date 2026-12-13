// Reading an amulet from a game screenshot of its tooltip: the text comes out
// of the picture with Tesseract (loaded on first use), then each line is
// matched against the amulet's stats. The tooltip reads like
//
//   Supreme Star Amulet
//   x2.5 Capacity
//   +47% White Pollen
//   +Passive: Pop Star
//
// so the first line names the amulet and every other line is a sign, a value
// and a stat's name, or a passive's name.

import { clampStat, defaultStatValue, statLabel, statUnit } from "./equip"
import { AMULETS } from "./gear"
import type { AccountAmulet, Amulet, AmuletStat } from "./types"

export interface AmuletReading {
  amulet: Amulet
  worn: AccountAmulet
  /** How many of the screenshot's lines set a stat. */
  found: number
  /** Lines that looked like stats but matched none of the amulet's. */
  missed: string[]
}

/** Lowercase letters and digits, single spaces: what OCR gets right. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

/** Edit distance between two strings. */
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++)
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    row = next
  }
  return row[b.length]
}

/** 1 for the same text, down to 0 for nothing in common. */
function likeness(a: string, b: string) {
  if (!a || !b) return 0
  return 1 - distance(a, b) / Math.max(a.length, b.length)
}

/**
 * How well a tooltip's wording fits one of our stat names. The game sometimes
 * says more than we do ("Bee Ability Rate" for Ability Rate), so a name the
 * text ends with counts too, a little below a close match.
 */
function fit(text: string, label: string) {
  const close = likeness(text, label)
  return text.endsWith(` ${label}`) ? Math.max(close, 0.85) : close
}

/** The amulet a line names, if one is close enough. */
function amuletNamed(lines: string[]) {
  let best: { amulet: Amulet; score: number; at: number } | null = null
  lines.forEach((line, at) => {
    const text = plain(line)
    for (const amulet of AMULETS) {
      const score = likeness(text, plain(amulet.id))
      if (score >= 0.8 && (!best || score > best.score))
        best = { amulet, score, at }
    }
  })
  return best as { amulet: Amulet; score: number; at: number } | null
}

/** "+47% White Pollen", "x1.16 Convert Rate", "-3% Monster Respawn Time". */
const STAT_LINE =
  /^[^0-9a-z+x×-]*([+x×-])?\s*(\d+(?:[.,]\d+)?)\s*%?[^a-z]*(.+)$/i
/** "+Passive: Pop Star". */
const PASSIVE_LINE = /passive\W*(.+)$/i

/**
 * The value a stat's text stands for, in the data's units: a share is stored
 * as 0.47 for +47%. OCR sometimes reads the percent sign as one more digit
 * (+527 for +52%), so a value off its range tries again without its last
 * digit.
 */
function valueOf(stat: AmuletStat, digits: string) {
  const unit = statUnit(stat)
  const read = (text: string) => {
    const number = Number(text.replace(",", "."))
    return unit === "pct" ? number / 100 : number
  }
  const low = Math.min(stat.min, stat.max)
  const high = Math.max(stat.min, stat.max)
  const fits = (value: number) =>
    value >= low - stat.step / 2 && value <= high + stat.step / 2
  let value = read(digits)
  if (!fits(value) && /^\d{2,}$/.test(digits)) {
    const shorter = read(digits.slice(0, -1))
    if (fits(shorter)) value = shorter
  }
  return clampStat(stat, value)
}

/** The amulet and its stats from a tooltip's lines of text, or null. */
export function readAmuletText(lines: string[]): AmuletReading | null {
  const named = amuletNamed(lines)
  if (!named) return null
  const { amulet } = named
  const values: (number | null)[] = amulet.stats.map(() => null)
  const missed: string[] = []
  let found = 0

  for (const line of lines.slice(named.at + 1)) {
    const passive = PASSIVE_LINE.exec(line)
    const stat = passive ? null : STAT_LINE.exec(line)
    if (!passive && !stat) continue
    const sign = stat?.[1]?.toLowerCase()
    const text = plain(passive ? passive[1] : stat![3])
    if (!text) continue

    // The amulet's stat this line is best taken for: a passive is one of its
    // abilities, an "x" line a multiplier, a "+" line anything else. A stat
    // already set gives way to one that isn't.
    let best: { index: number; score: number } | null = null
    amulet.stats.forEach((candidate, index) => {
      const unit = statUnit(candidate)
      if (passive ? unit !== "unlock" : unit === "unlock") return
      if (sign === "x" || sign === "×") {
        if (unit !== "mul") return
      } else if (sign && unit === "mul") return
      const score =
        fit(text, plain(statLabel(candidate))) -
        (values[index] === null ? 0 : 0.5)
      if (score >= 0.7 && (!best || score > best.score)) best = { index, score }
    })
    const match = best as { index: number; score: number } | null
    if (!match) {
      // Only lines that read like an amulet stat are worth mentioning: OCR
      // also turns the rest of the screen into stray letters.
      if (passive || (sign && text.length >= 4)) missed.push(line.trim())
      continue
    }
    const target = amulet.stats[match.index]
    values[match.index] = passive ? 1 : valueOf(target, stat![2])
    found++
  }

  // A sure stat is on every copy: one the OCR missed stays at its middle.
  amulet.stats.forEach((stat, index) => {
    if (values[index] === null && !stat.pick && !stat.optional)
      values[index] = defaultStatValue(stat)
  })
  return { amulet, worn: { id: amulet.id, values }, found, missed }
}

// ---------------------------------------------------------------------------
// The picture's side, in the page

type Worker = Awaited<
  ReturnType<(typeof import("tesseract.js"))["createWorker"]>
>

let worker: Promise<Worker> | null = null

/**
 * Tesseract's worker with its English model, loaded on first use and kept.
 * Both come from a CDN the first time; the screenshot never leaves the page.
 */
function loadWorker() {
  worker ??= import("tesseract.js")
    .then(({ createWorker }) => createWorker("eng"))
    .catch((error) => {
      // Let the next try load it again.
      worker = null
      throw error
    })
  return worker
}

/** Loads the OCR ahead of the first screenshot, so reading starts sooner. */
export const preloadAmuletReader = () => void loadWorker().catch(() => {})

/** The tooltip's text is white on a dark backdrop. */
const BRIGHT = 170
/** How far a white pixel's channels may drift apart. */
const GREY = 60

/**
 * The screenshot made easy to read: scaled up so the tooltip's small text has
 * enough pixels, then the white text turned black and everything else white.
 */
async function cleaned(file: Blob) {
  const bitmap = await createImageBitmap(file)
  const longest = Math.max(bitmap.width, bitmap.height)
  const scale = Math.max(1, Math.min(3, 4000 / longest))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("No canvas.")
  context.imageSmoothingQuality = "high"
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  const image = context.getImageData(0, 0, canvas.width, canvas.height)
  const data = image.data
  for (let i = 0; i < data.length; i += 4) {
    const low = Math.min(data[i], data[i + 1], data[i + 2])
    const high = Math.max(data[i], data[i + 1], data[i + 2])
    const ink = low > BRIGHT && high - low < GREY ? 0 : 255
    data[i] = data[i + 1] = data[i + 2] = ink
    data[i + 3] = 255
  }
  context.putImageData(image, 0, 0)
  return canvas
}

/** Reads an amulet from a screenshot of its tooltip, or null if none shows. */
export async function readAmulet(file: Blob) {
  const [ocr, canvas] = await Promise.all([loadWorker(), cleaned(file)])
  const { data } = await ocr.recognize(canvas)
  return readAmuletText(data.text.split("\n"))
}
