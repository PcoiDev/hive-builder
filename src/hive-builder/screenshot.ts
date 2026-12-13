// The screenshot, as one PNG, in one of two layouts: the hive alone, or the
// hive next to its stats laid out the way the Stats tab shows them (number
// tiles, then the bonuses by category, then the combos).
//
// The hive SVG is copied with the styles the page gives it written onto each
// element, its pictures turned into data URLs (an SVG drawn as an image
// loads nothing on its own) and the face filters copied in. A picture that
// can't be read (another site that doesn't allow it) is left out. The
// stats are drawn on the canvas: laid out once without drawing to learn
// how tall they run, then drawn on a canvas that size.

import { CATEGORIES, formatLine, type StatLine } from "./bonuses"
import type { HiveStats } from "./stats"
import type { Combo } from "./types"

const STYLE_PROPS = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-dasharray",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "font-family",
  "font-size",
  "font-weight",
  "visibility",
]

async function asDataUrl(url: string) {
  const response = await fetch(url, { mode: "cors" })
  if (!response.ok) throw new Error(`${response.status}`)
  const blob = await response.blob()
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** The hive SVG as a standalone image, `scale` times its viewBox. */
async function hiveImage(svg: SVGSVGElement, scale: number) {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const source = [svg, ...svg.querySelectorAll("*")]
  const copy = [clone, ...clone.querySelectorAll("*")]
  source.forEach((element, index) => {
    const style = getComputedStyle(element)
    const target = copy[index] as SVGElement
    target.removeAttribute("class")
    target.setAttribute(
      "style",
      STYLE_PROPS.map((prop) => `${prop}:${style.getPropertyValue(prop)}`).join(
        ";"
      )
    )
  })
  clone.querySelectorAll("[data-screenshot-skip]").forEach((e) => e.remove())

  const filters = document.querySelector("[data-face-filters] defs")
  if (filters) clone.prepend(filters.cloneNode(true))

  const cache = new Map<string, Promise<string | null>>()
  await Promise.all(
    [...clone.querySelectorAll("image")].map(async (image) => {
      const href = image.getAttribute("href")
      if (!href) return
      if (!cache.has(href))
        cache.set(
          href,
          asDataUrl(new URL(href, location.href).href).catch(() => null)
        )
      const data = await cache.get(href)
      if (data) image.setAttribute("href", data)
      else image.remove()
    })
  )

  const [, , width, height] = (svg.getAttribute("viewBox") ?? "0 0 100 100")
    .split(/\s+/)
    .map(Number)
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg")
  clone.setAttribute("width", String(width * scale))
  clone.setAttribute("height", String(height * scale))
  const blob = new Blob([new XMLSerializer().serializeToString(clone)], {
    type: "image/svg+xml",
  })
  const url = URL.createObjectURL(blob)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

const compact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
})
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 })
const big = (n: number) => (n >= 10_000 ? compact.format(n) : number.format(n))

/** The hive alone, or the hive next to its stats. */
export type ScreenshotLayout = "hive" | "stats"

export interface ScreenshotInput {
  svg: SVGSVGElement
  stats: HiveStats
  size: number
  combos: Combo[]
  title: string
  layout: ScreenshotLayout
}

// The page's dark theme, so the picture looks like the site.
const COLORS = {
  top: "#17171b",
  bottom: "#0d0d10",
  tile: "rgba(255,255,255,0.045)",
  ring: "rgba(255,255,255,0.08)",
  strong: "#fafafa",
  text: "#d4d4d8",
  muted: "#a1a1aa",
  faint: "#71717a",
  bonus: "#fbbf24",
  malus: "#fb7185",
  effect: "#c4b5fd",
}

const POLLEN = [
  ["White", "#e4e4e7"],
  ["Red", "#f3492d"],
  ["Blue", "#3b8ed1"],
] as const

/** Draws text and shapes, or only measures them when `draw` is off. */
function painter(ctx: CanvasRenderingContext2D, font: string) {
  let draw = true
  const setFont = (size: number, weight: number) => {
    ctx.font = `${weight} ${size}px ${font}`
  }
  return {
    set drawing(on: boolean) {
      draw = on
    },
    width(value: string, size: number, weight = 400) {
      setFont(size, weight)
      return ctx.measureText(value).width
    },
    /** `value` cut with an ellipsis to fit `max` pixels. */
    fit(value: string, max: number, size: number, weight = 400) {
      setFont(size, weight)
      if (ctx.measureText(value).width <= max) return value
      let cut = value
      while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max)
        cut = cut.slice(0, -1)
      return `${cut.trimEnd()}…`
    },
    text(
      value: string,
      x: number,
      y: number,
      size: number,
      color: string,
      weight = 400,
      align: CanvasTextAlign = "left"
    ) {
      if (!draw) return
      setFont(size, weight)
      ctx.fillStyle = color
      ctx.textAlign = align
      ctx.textBaseline = "top"
      ctx.fillText(value, x, y)
    },
    box(x: number, y: number, w: number, h: number, radius: number) {
      if (!draw) return
      ctx.beginPath()
      ctx.roundRect(x, y, w, h, radius)
      ctx.fillStyle = COLORS.tile
      ctx.fill()
      ctx.strokeStyle = COLORS.ring
      ctx.lineWidth = 1.5
      ctx.stroke()
    },
    dot(x: number, y: number, r: number, color: string) {
      if (!draw) return
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = color
      ctx.fill()
    },
  }
}
type Painter = ReturnType<typeof painter>

function background(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const fill = ctx.createLinearGradient(0, 0, w, h)
  fill.addColorStop(0, COLORS.top)
  fill.addColorStop(1, COLORS.bottom)
  ctx.fillStyle = fill
  ctx.fillRect(0, 0, w, h)
}

const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no image"))),
      "image/png"
    )
  )

const siteUrl = () => `${location.host}${location.pathname}`.replace(/\/$/, "")

/** "48/50 bees · 11 gifted · avg level 12 · 22 combos" */
function summary(stats: HiveStats, size: number, combos: Combo[]) {
  return [
    `${stats.count}/${size} bees`,
    `${stats.gifted} gifted`,
    `avg level ${stats.count ? number.format(stats.averageLevel) : "-"}`,
    `${combos.length} combo${combos.length === 1 ? "" : "s"}`,
  ].join(" · ")
}

export async function takeScreenshot(input: ScreenshotInput) {
  const font = getComputedStyle(document.body).fontFamily
  const hive = await hiveImage(input.svg, 4)
  const canvas = document.createElement("canvas")
  const ctx = canvas.getContext("2d")!
  const paint = painter(ctx, font)
  if (input.layout === "hive") hiveOnly(canvas, ctx, paint, hive, input)
  else withStats(canvas, ctx, paint, hive, input)
  return toBlob(canvas)
}

/** The hive with its name above and a line of numbers. */
function hiveOnly(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  paint: Painter,
  hive: HTMLImageElement,
  { stats, size, combos, title }: ScreenshotInput
) {
  const PAD = 56
  const hiveHeight = 1100
  const hiveWidth = (hive.width / hive.height) * hiveHeight
  const W = Math.max(hiveWidth + PAD * 2, 760)
  const header = 112
  const H = PAD + header + hiveHeight + 64 + PAD
  canvas.width = W
  canvas.height = H
  background(ctx, W, H)
  paint.text(
    paint.fit(title, W - PAD * 2, 44, 650),
    W / 2,
    PAD,
    44,
    COLORS.strong,
    650,
    "center"
  )
  paint.text(
    summary(stats, size, combos),
    W / 2,
    PAD + 60,
    22,
    COLORS.muted,
    400,
    "center"
  )
  ctx.drawImage(hive, (W - hiveWidth) / 2, PAD + header, hiveWidth, hiveHeight)
  paint.text(siteUrl(), W / 2, H - PAD - 22, 18, COLORS.faint, 400, "center")
}

/** A row of number tiles: a small label over a big value, with a note. */
function tiles(
  paint: Painter,
  x: number,
  y: number,
  width: number,
  items: { label: string; value: string; note?: string; dot?: string }[]
) {
  const GAP = 14
  const height = 104
  const w = (width - GAP * (items.length - 1)) / items.length
  items.forEach((item, index) => {
    const at = x + index * (w + GAP)
    paint.box(at, y, w, height, 16)
    let labelX = at + 18
    if (item.dot) {
      paint.dot(at + 24, y + 26, 6, item.dot)
      labelX += 16
    }
    paint.text(
      paint.fit(item.label.toUpperCase(), at + w - 18 - labelX, 14, 600),
      labelX,
      y + 18,
      14,
      COLORS.muted,
      600
    )
    paint.text(
      paint.fit(item.value, w - 36, 34, 700),
      at + 18,
      y + 40,
      34,
      COLORS.strong,
      700
    )
    if (item.note)
      paint.text(
        paint.fit(item.note, w - 36, 14),
        at + 18,
        y + 80,
        14,
        COLORS.faint
      )
  })
  return y + height
}

/** A section title: "BONUSES" and its count. */
function heading(
  paint: Painter,
  label: string,
  count: number,
  x: number,
  y: number
) {
  paint.text(label.toUpperCase(), x, y, 15, COLORS.muted, 700)
  paint.text(
    String(count),
    x + paint.width(label.toUpperCase(), 15, 700) + 10,
    y,
    15,
    COLORS.faint,
    600
  )
  return y + 30
}

/** Wrapped pills, with a dot in their color or in it; at most `rows` rows. */
function pills(
  paint: Painter,
  items: { label: string; color: string; dot?: boolean }[],
  x: number,
  y: number,
  width: number,
  rows: number
) {
  if (!items.length) return y
  const HEIGHT = 34
  const GAP = 8
  /** Kept free at the end of the last row for "+N more". */
  const MORE = 96
  const top = (row: number) => y + row * (HEIGHT + GAP)
  let at = x
  let row = 0
  let shown = 0
  for (const item of items) {
    const w = paint.width(item.label, 16, 500) + (item.dot ? 42 : 26)
    if (at > x && at + w > x + width) {
      if (row === rows - 1) break
      row++
      at = x
    }
    const final = shown === items.length - 1
    if (row === rows - 1 && !final && at + w + MORE > x + width) break
    paint.box(at, top(row), w, HEIGHT, HEIGHT / 2)
    if (item.dot) paint.dot(at + 18, top(row) + HEIGHT / 2, 5.5, item.color)
    paint.text(
      item.label,
      at + (item.dot ? 31 : 13),
      top(row) + 8,
      16,
      item.dot ? COLORS.text : item.color,
      500
    )
    at += w + GAP
    shown++
  }
  if (shown < items.length)
    paint.text(
      `+${items.length - shown} more`,
      at + 4,
      top(row) + 8,
      16,
      COLORS.faint,
      500
    )
  return top(row) + HEIGHT
}

const valueColor = (line: StatLine) =>
  line.unlock
    ? COLORS.effect
    : line.tone === "malus"
      ? COLORS.malus
      : COLORS.bonus

/**
 * The bonuses by category, in cards spread over `columns` columns: each
 * card goes in the shortest column so far, so they come out even.
 */
function bonusCards(
  paint: Painter,
  ledger: StatLine[],
  x: number,
  y: number,
  width: number,
  columns: number
) {
  const GAP = 16
  const ROW = 27
  const w = (width - GAP * (columns - 1)) / columns
  const bottoms = Array.from({ length: columns }, () => y)
  for (const category of CATEGORIES) {
    if (category === "Player abilities") continue
    const lines = ledger.filter((line) => line.category === category)
    if (!lines.length) continue
    const column = bottoms.indexOf(Math.min(...bottoms))
    const at = x + column * (w + GAP)
    const top = bottoms[column]
    const height = 18 + 26 + lines.length * ROW + 10
    paint.box(at, top, w, height, 14)
    paint.text(category.toUpperCase(), at + 16, top + 16, 13, COLORS.muted, 700)
    paint.text(
      String(lines.length),
      at + 16 + paint.width(category.toUpperCase(), 13, 700) + 8,
      top + 16,
      13,
      COLORS.faint,
      600
    )
    lines.forEach((line, index) => {
      const row = top + 44 + index * ROW
      const value = formatLine(line).main
      const valueWidth = paint.width(value, 16, 650)
      paint.text(value, at + w - 16, row, 16, valueColor(line), 650, "right")
      paint.text(
        paint.fit(line.label, w - 32 - valueWidth - 12, 16),
        at + 16,
        row,
        16,
        COLORS.text
      )
    })
    bottoms[column] = top + height + GAP
  }
  return Math.max(...bottoms) - GAP
}

/** The hive on the left; its numbers, bonuses and combos on the right. */
function withStats(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  paint: Painter,
  hive: HTMLImageElement,
  { stats, size, combos, title }: ScreenshotInput
) {
  const PAD = 56
  const width = 1120
  // Where the stats start: right of the hive, once its size is known.
  let x = 0

  const lines = stats.ledger.filter(
    (line) => line.category !== "Player abilities"
  )
  const abilities = stats.ledger.filter(
    (line) => line.category === "Player abilities"
  )
  const pollen = (color: (typeof POLLEN)[number][0]) =>
    stats.bees.pollenPerSec[color] + (stats.tool?.pollenPerSec[color] ?? 0)

  // Everything right of the hive, from the top; returns where it ends.
  const content = () => {
    let y = PAD
    paint.text(paint.fit(title, width, 46, 700), x, y, 46, COLORS.strong, 700)
    y += 60
    paint.text(summary(stats, size, combos), x, y, 20, COLORS.muted)
    y += 46
    y = tiles(paint, x, y, width, [
      {
        label: "Bees",
        value: `${stats.count}/${size}`,
        note: `${stats.colors.White} white · ${stats.colors.Red} red · ${stats.colors.Blue} blue`,
      },
      {
        label: "Gifted",
        value: String(stats.gifted),
        note: `${stats.giftedTypes} type${stats.giftedTypes === 1 ? "" : "s"}`,
      },
      {
        label: "Avg level",
        value: stats.count ? number.format(stats.averageLevel) : "-",
      },
      { label: "Combos", value: String(combos.length), note: "active" },
    ])
    y += 14
    y = tiles(
      paint,
      x,
      y,
      width,
      POLLEN.map(([color, dot]) => ({
        label: `${color} pollen /s`,
        value: big(pollen(color)),
        dot,
      }))
    )
    y += 14
    y = tiles(paint, x, y, width, [
      {
        label: "Convert /s",
        value: big(stats.bees.convertPerSec),
        note: `${big(stats.bees.convertAtHivePerSec)}/s at the hive`,
      },
      {
        label: "Bee attack",
        value: number.format(stats.bees.attack),
        note: stats.count
          ? `${number.format(stats.bees.attack / stats.count)} per bee`
          : undefined,
      },
      ...(stats.capacity.total > 0
        ? [
            {
              label: "Capacity",
              value: big(stats.capacity.total),
              note: stats.capacity.bag?.id,
            },
          ]
        : []),
      ...(stats.tool ? [{ label: "Tool", value: stats.tool.tool.id }] : []),
    ])
    y += 36
    if (lines.length) {
      y = heading(paint, "Bonuses", lines.length, x, y)
      y = bonusCards(paint, lines, x, y, width, 3) + 30
    }
    if (abilities.length) {
      y = heading(paint, "Abilities", abilities.length, x, y)
      y =
        pills(
          paint,
          abilities.map((line) => ({
            label: line.label,
            color: COLORS.effect,
          })),
          x,
          y,
          width,
          2
        ) + 30
    }
    if (combos.length) {
      y = heading(paint, "Active combos", combos.length, x, y)
      y =
        pills(
          paint,
          combos.map((combo) => ({
            label: combo.name,
            color: combo.color,
            dot: true,
          })),
          x,
          y,
          width,
          4
        ) + 30
    }
    return y
  }

  // Measure first: the hive takes the stats' height (1000 at least), then
  // the canvas is sized around both and drawn.
  paint.drawing = false
  const end = content()
  const hiveHeight = Math.max(1000, end - PAD)
  const hiveWidth = (hive.width / hive.height) * hiveHeight
  x = PAD + hiveWidth + 72
  const W = x + width + PAD
  const H = Math.max(end, PAD + hiveHeight) + 40 + PAD
  canvas.width = W
  canvas.height = H
  background(ctx, W, H)
  paint.drawing = true
  content()
  ctx.drawImage(hive, PAD, PAD, hiveWidth, hiveHeight)
  paint.text(siteUrl(), W - PAD, H - PAD - 18, 17, COLORS.faint, 400, "right")
}
