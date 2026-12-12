// The screenshot: the hive as it's drawn on the page, next to a summary of
// its stats, as one PNG.
//
// The hive SVG is copied with the styles the page gives it written onto each
// element, its pictures turned into data URLs (an SVG drawn as an image
// loads nothing on its own) and the face filters copied in. A picture that
// can't be read (another site that doesn't allow it) is left out. The
// summary is drawn as text on the canvas.

import { formatLine } from "./bonuses"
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

export interface ScreenshotInput {
  svg: SVGSVGElement
  stats: HiveStats
  size: number
  combos: Combo[]
  title: string
}

export async function takeScreenshot({
  svg,
  stats,
  size,
  combos,
  title,
}: ScreenshotInput) {
  const font = getComputedStyle(document.body).fontFamily
  const hive = await hiveImage(svg, 3)

  const W = 1400
  const PAD = 48
  const hiveHeight = 900
  const hiveWidth = (hive.width / hive.height) * hiveHeight
  const H = hiveHeight + PAD * 2
  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")!

  const background = ctx.createLinearGradient(0, 0, W, H)
  background.addColorStop(0, "#17171b")
  background.addColorStop(1, "#0d0d10")
  ctx.fillStyle = background
  ctx.fillRect(0, 0, W, H)
  ctx.drawImage(hive, PAD, PAD, hiveWidth, hiveHeight)

  // The summary, in a column right of the hive.
  const x = PAD * 2 + hiveWidth
  const right = W - PAD
  let y = PAD + 8
  const text = (
    value: string,
    at: number,
    top: number,
    size: number,
    color: string,
    weight = 400,
    align: CanvasTextAlign = "left"
  ) => {
    ctx.font = `${weight} ${size}px ${font}`
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.textBaseline = "top"
    ctx.fillText(value, at, top)
  }
  const muted = "#a1a1aa"
  const strong = "#fafafa"

  text(title, x, y, 40, strong, 650)
  y += 54
  text(
    `${stats.count}/${size} bees · ${stats.gifted} gifted · avg level ${stats.count ? number.format(stats.averageLevel) : "-"} · ${combos.length} combos`,
    x,
    y,
    20,
    muted
  )
  y += 52

  // Pollen per second by color.
  const colors = [
    ["White", "#e4e4e7"],
    ["Red", "#f3492d"],
    ["Blue", "#3b8ed1"],
  ] as const
  text("Pollen per second", x, y, 18, muted, 500)
  y += 30
  const columnWidth = (right - x) / 3
  colors.forEach(([color, swatch], index) => {
    const at = x + columnWidth * index
    const value =
      stats.bees.pollenPerSec[color] + (stats.tool?.pollenPerSec[color] ?? 0)
    ctx.fillStyle = swatch
    ctx.beginPath()
    ctx.arc(at + 7, y + 18, 7, 0, Math.PI * 2)
    ctx.fill()
    text(big(value), at + 22, y, 34, strong, 650)
  })
  y += 50
  text(
    `Convert ${big(stats.bees.convertPerSec)}/s · at hive ${big(stats.bees.convertAtHivePerSec)}/s · attack ${big(stats.bees.attack)}${stats.tool ? ` · ${stats.tool.tool.id}` : ""}`,
    x,
    y,
    18,
    muted
  )
  y += 48

  // Bonuses, two columns, as many as fit.
  const lines = stats.ledger.filter((line) => !line.unlock)
  if (lines.length) {
    text(`Bonuses · ${lines.length}`, x, y, 18, muted, 500)
    y += 32
    const rowHeight = 30
    const footer = 70 + (combos.length ? 40 : 0)
    const perColumn = Math.max(
      1,
      Math.floor((H - PAD - footer - y) / rowHeight)
    )
    const half = (right - x - 32) / 2
    lines.slice(0, perColumn * 2).forEach((line, index) => {
      const column = Math.floor(index / perColumn)
      const at = x + column * (half + 32)
      const top = y + (index % perColumn) * rowHeight
      ctx.font = `400 19px ${font}`
      let label = line.label
      while (ctx.measureText(label).width > half - 110 && label.length > 4)
        label = `${label.slice(0, -2)}…`
      text(label, at, top, 19, "#d4d4d8")
      text(
        formatLine(line).main,
        at + half,
        top,
        19,
        line.tone === "malus" ? "#fb7185" : "#34d399",
        650,
        "right"
      )
    })
    if (lines.length > perColumn * 2)
      text(
        `+${lines.length - perColumn * 2} more`,
        x,
        y + perColumn * rowHeight + 2,
        16,
        muted
      )
  }

  if (combos.length) {
    ctx.font = `400 17px ${font}`
    let names = combos.map((combo) => combo.name).join(" · ")
    while (ctx.measureText(names).width > right - x && names.length > 10)
      names = `${names.slice(0, -2)}…`
    text(names, x, H - PAD - 64, 17, "#c4b5fd")
  }
  text(
    `${location.host}${location.pathname}`,
    right,
    H - PAD - 20,
    16,
    "#71717a",
    400,
    "right"
  )

  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("no image"))),
      "image/png"
    )
  )
}
