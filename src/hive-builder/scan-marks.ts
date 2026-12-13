// What the game prints on a hive cell besides the bee's face, read off a
// screenshot: the level number on the cell's left, the number's color (a
// mutated bee's level takes its mutation's color, a plain one is white) and
// the gold glow of a gifted bee's cell.
//
// The level is read digit by digit: each digit is drawn in the game's font
// (Montserrat Black, scan-digits.ts) as a bright fill in a thin dark
// outline, like the game's, and slid over the cell's left side. The fit is a
// correlation of brightness, so the number's color and the lighting don't
// matter. A level is one digit, or two side by side in the same color.
//
// The game squeezes its numbers to about 0.7 of the font's width; their
// size on the cell, like the squeeze, comes from the game, so in cell radii
// it's the same on every screenshot, up to how well the grid sits.

import { MAX_LEVEL } from "./bees"
import { MUTATION_COLORS } from "./draw"
import { cellCenter, cellOf } from "./hive"
import { FACE, hsv, sample, toImage, type Corners, type Raster } from "./scan"
import { DIGITS, DIGIT_TOP } from "./scan-digits"

export interface CellMarks {
  /** The level read, or null when no number fits. */
  level: number | null
  /** 0 to 1: how sure the level is. */
  levelConfidence: number
  /** The mutation group the number's color stands for, null for white. */
  mutation: string | null
  gifted: boolean
  /** 0 to 1: how sure the gifted reading is. */
  giftedConfidence: number
}

// ---------------------------------------------------------------------------
// The level's patch: the cell's left side, straightened, in cell radii.

/** Samples per cell radius. */
const P = 36
const U0 = -1.3
const U1 = -0.05
const V0 = -0.4
const V1 = 0.7
const PW = Math.round((U1 - U0) * P)
const PH = Math.round((V1 - V0) * P)

/** The patch's brightness and color, sample by sample. */
function levelPatch(image: Raster, corners: Corners, slot: number) {
  const { c, r } = cellOf(slot)
  const g = cellCenter(c, r)
  const light = new Float32Array(PW * PH)
  const rgb = new Float32Array(PW * PH * 3)
  for (let j = 0; j < PH; j++) {
    for (let i = 0; i < PW; i++) {
      const p = toImage(
        corners,
        g.x + U0 + (i + 0.5) / P,
        g.y + V0 + (j + 0.5) / P
      )
      const k = j * PW + i
      for (let ch = 0; ch < 3; ch++)
        rgb[k * 3 + ch] = sample(image, p.x, p.y, ch)
      // The brightest channel: a red number is as bright as a white one
      // against its dark outline.
      light[k] = Math.max(rgb[k * 3], rgb[k * 3 + 1], rgb[k * 3 + 2])
    }
  }
  return { light, rgb }
}

// ---------------------------------------------------------------------------
// The digits, drawn

/** Heights tried for the digits, in cell radii. */
const HEIGHTS = [0.44, 0.46, 0.48, 0.5]
/** Widths tried, against the font's: the game squeezes its numbers. */
const SQUEEZES = [0.7]
/** The game's dark outline around a number, as a share of its height. */
const OUTLINE = 0.07

interface DigitLook {
  digit: number
  /** The look's box, in samples. */
  width: number
  rows: number
  /** Sample offsets in the box (rows PW apart), and their weight. */
  at: Int32Array
  weight: Float32Array
  /** The fill's offsets, to read the number's color. */
  fill: Int32Array
  /** Where the digit's ink ends, from the box's left. */
  right: number
}

/** Whether (x, y) is inside the outlines, by the nonzero rule. */
function inside(polygons: number[][], x: number, y: number) {
  let winding = 0
  for (const poly of polygons) {
    const n = poly.length / 2
    for (let k = 0; k < n; k++) {
      const x0 = poly[k * 2]
      const y0 = poly[k * 2 + 1]
      const x1 = poly[((k + 1) % n) * 2]
      const y1 = poly[((k + 1) % n) * 2 + 1]
      const side = (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)
      if (y0 <= y) {
        if (y1 > y && side > 0) winding++
      } else if (y1 <= y && side < 0) winding--
    }
  }
  return winding !== 0
}

/**
 * A digit at a height (cell radii) and squeeze on the patch's grid, as the
 * game draws it: a bright fill (weight +) in a dark outline (weight -).
 */
function drawDigit(digit: number, height: number, squeeze: number): DigitLook {
  const scale = (height * P) / -DIGIT_TOP
  const scaleX = scale * squeeze
  const outlines = DIGITS[String(digit)]
  let left = Infinity
  let right = -Infinity
  for (const outline of outlines)
    for (let k = 0; k < outline.length; k += 2) {
      left = Math.min(left, outline[k])
      right = Math.max(right, outline[k])
    }
  const ring = Math.max(1, Math.round(height * P * OUTLINE))
  const polygons = outlines.map((outline) =>
    outline.map((value, k) =>
      k % 2 === 0
        ? (value - left) * scaleX + ring
        : (value - DIGIT_TOP) * scale + ring
    )
  )
  const width = Math.ceil((right - left) * scaleX) + ring * 2
  const rows = Math.ceil(height * P) + ring * 2
  // The digit and its outline, four by four per sample: the outline is
  // what lies within `ring` of the digit, off it.
  const sub = 4
  const subWidth = width * sub
  const subRows = rows * sub
  const ink = new Uint8Array(subWidth * subRows)
  for (let y = 0; y < subRows; y++)
    for (let x = 0; x < subWidth; x++)
      ink[y * subWidth + x] = inside(polygons, (x + 0.5) / sub, (y + 0.5) / sub)
        ? 1
        : 0
  const reach = Math.max(1, Math.round(height * P * OUTLINE * sub))
  const disk: number[] = []
  for (let dy = -reach; dy <= reach; dy++)
    for (let dx = -reach; dx <= reach; dx++)
      if (dx * dx + dy * dy <= reach * reach) disk.push(dx, dy)
  const edge = new Uint8Array(subWidth * subRows)
  for (let y = 0; y < subRows; y++)
    for (let x = 0; x < subWidth; x++) {
      if (!ink[y * subWidth + x]) continue
      for (let k = 0; k < disk.length; k += 2) {
        const nx = x + disk[k]
        const ny = y + disk[k + 1]
        if (nx >= 0 && ny >= 0 && nx < subWidth && ny < subRows)
          edge[ny * subWidth + nx] = 1
      }
    }
  // Per sample: + the share of it the digit covers, - the outline's share.
  const at: number[] = []
  const weight: number[] = []
  const fill: number[] = []
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < width; x++) {
      let covered = 0
      let outline = 0
      for (let sy = 0; sy < sub; sy++)
        for (let sx = 0; sx < sub; sx++) {
          const k = (y * sub + sy) * subWidth + x * sub + sx
          if (ink[k]) covered++
          else if (edge[k]) outline++
        }
      if (!covered && !outline) continue
      at.push(y * PW + x)
      weight.push((covered - outline) / (sub * sub))
      if (covered * 2 >= sub * sub) fill.push(y * PW + x)
    }
  // Weights less their mean, scaled to unit length: the correlation below
  // is then a dot product.
  const mean = weight.reduce((sum, w) => sum + w, 0) / weight.length
  const norm = Math.sqrt(weight.reduce((sum, w) => sum + (w - mean) ** 2, 0))
  return {
    digit,
    width,
    rows,
    at: Int32Array.from(at),
    weight: Float32Array.from(weight, (w) => (w - mean) / norm),
    fill: Int32Array.from(fill),
    right: width - ring,
  }
}

interface Shape {
  height: number
  squeeze: number
  digits: DigitLook[]
}

const shapes = new Map<string, Shape>()
/** The ten digits at a height and squeeze, drawn once. */
function shapeOf(height: number, squeeze: number) {
  const key = `${height}:${squeeze}`
  let shape = shapes.get(key)
  if (!shape) {
    shape = {
      height,
      squeeze,
      digits: Array.from({ length: 10 }, (_, d) =>
        drawDigit(d, height, squeeze)
      ),
    }
    shapes.set(key, shape)
  }
  return shape
}

/**
 * How well a digit fits the patch at every place: the correlation of the
 * patch's brightness with the digit's bright fill and dark outline. Places
 * where it doesn't fit in the patch are -1.
 */
function fitMap(light: Float32Array, look: DigitLook) {
  const map = new Float32Array(PW * PH).fill(-1)
  const n = look.at.length
  for (let y = 0; y + look.rows <= PH; y++) {
    for (let x = 0; x + look.width <= PW; x++) {
      const offset = y * PW + x
      let sum = 0
      let sumSq = 0
      let dot = 0
      for (let k = 0; k < n; k++) {
        const value = light[look.at[k] + offset]
        sum += value
        sumSq += value * value
        dot += value * look.weight[k]
      }
      const variance = sumSq - (sum * sum) / n
      map[offset] = variance > 1e-6 ? dot / Math.sqrt(variance) : 0
    }
  }
  return map
}

/**
 * The size the game prints levels at in this screenshot: the one whose
 * levels fit a few cells best. Every cell's number has the same size, so
 * it's found once.
 */
function findShape(patches: { light: Float32Array; rgb: Float32Array }[]) {
  let top: { shape: Shape; score: number } | null = null
  for (const height of HEIGHTS)
    for (const squeeze of SQUEEZES) {
      const shape = shapeOf(height, squeeze)
      let score = 0
      for (const { light, rgb } of patches)
        score += fitLevels(light, rgb, shape)[0]?.score ?? 0
      if (!top || score > top.score) top = { shape, score }
    }
  return top!.shape
}

/**
 * What a second digit next to the first adds. A lone digit fits about as
 * well as two, having less to fit, but a digit that fits well right after
 * it, in the same color, is no accident: that's a two-digit level. Two that
 * don't both fit, or differ in color, are a digit and some of the face.
 */
const PAIR_BONUS = 0.15
/** How well each digit of a pair must fit. */
const PAIR_FIT = 0.35
/** How far apart (RGB) a pair's two digits' colors may be. */
const PAIR_COLOR = 110

interface LevelFit {
  level: number
  score: number
  /** The fill's samples, to read the number's color. */
  fill: number[]
}

/** Every level's best fit on a patch, best first. */
function fitLevels(
  light: Float32Array,
  rgb: Float32Array,
  shape: Shape
): LevelFit[] {
  const maps = shape.digits.map((look) => fitMap(light, look))
  const fills = (look: DigitLook, offset: number) =>
    Array.from(look.fill, (k) => k + offset)
  const colorOf = (fill: number[]) =>
    [0, 1, 2].map((ch) => median(fill.map((at) => rgb[at * 3 + ch])))
  const fits = new Map<number, LevelFit>()
  const offer = (fit: LevelFit) => {
    const old = fits.get(fit.level)
    if (!old || fit.score > old.score) fits.set(fit.level, fit)
  }
  const height = Math.round(shape.height * P)
  for (let y = 0; y < PH; y++) {
    for (let x = 0; x < PW; x++) {
      const at = y * PW + x
      for (let first = 1; first <= 9; first++) {
        const score = maps[first][at]
        if (score < 0.3) continue
        const look = shape.digits[first]
        offer({ level: first, score, fill: fills(look, at) })
        // A second digit right after it, on the same line: the game sets
        // them close, at most a fifth of their height apart.
        if (first * 10 > MAX_LEVEL) continue
        const from = x + look.right - Math.round(height * 0.15)
        const to = x + look.right + Math.round(height * 0.2)
        for (let second = 0; second <= 9; second++) {
          const level = first * 10 + second
          if (level > MAX_LEVEL) break
          const other = shape.digits[second]
          for (let y2 = Math.max(0, y - 1); y2 <= Math.min(PH - 1, y + 1); y2++)
            for (let x2 = Math.max(0, from); x2 <= Math.min(PW - 1, to); x2++) {
              const at2 = y2 * PW + x2
              const score2 = maps[second][at2]
              if (score2 < 0.3) continue
              const n1 = look.at.length
              const n2 = other.at.length
              const fill1 = fills(look, at)
              const fill2 = fills(other, at2)
              const together =
                Math.min(score, score2) >= PAIR_FIT &&
                Math.hypot(
                  ...colorOf(fill1).map(
                    (value, ch) => value - colorOf(fill2)[ch]
                  )
                ) < PAIR_COLOR
              offer({
                level,
                score:
                  (score * n1 + score2 * n2) / (n1 + n2) +
                  (together ? PAIR_BONUS : -PAIR_BONUS),
                fill: [...fill1, ...fill2],
              })
            }
        }
      }
    }
  }
  return [...fits.values()].sort((a, b) => b.score - a.score)
}

// ---------------------------------------------------------------------------
// The number's color

const rgbOf = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ]

/** The mutation a level's color stands for; white is none. */
function mutationOf(color: [number, number, number]) {
  const [h, s, v] = hsv(...color)
  // Little color: white, or a grey that's white in the shade. Ability
  // Rate's lavender is the palest of the others, at about 0.2.
  if (s < 0.13) return null
  let best: { group: string; distance: number } | null = null
  for (const [group, hex] of Object.entries(MUTATION_COLORS)) {
    const [mh, ms, mv] = hsv(...rgbOf(hex))
    const dh = Math.min(Math.abs(h - mh), 360 - Math.abs(h - mh)) / 60
    const distance = Math.hypot(dh, (s - ms) * 1.5, (v - mv) * 0.8)
    if (!best || distance < best.distance) best = { group, distance }
  }
  return best && best.distance < 1 ? best.group : null
}

function median(values: number[]) {
  const sorted = values.slice().sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)] ?? 0
}

// ---------------------------------------------------------------------------
// The gifted glow: a gifted bee's cell glows gold, its frame turning from
// orange gold to bright yellow and a halo spilling around it.

/** Points on the cell's frame, between the face and the cell's edge. */
const FRAME_BAND = (() => {
  const points: { x: number; y: number }[] = []
  const steps = 24
  for (let j = 0; j < steps; j++)
    for (let i = 0; i < steps; i++) {
      const x = ((i + 0.5) / steps) * 2 - 1
      const y = ((j + 0.5) / steps) * 2 - 1
      // Not under the level number.
      if (x < -0.25 && y > -0.45 && y < 0.75) continue
      const onCell = hexDistance(x, y, 0, 0) < 0.95
      const offFace = hexDistance(x, y, FACE.x, FACE.y) > FACE.radius * 1.1
      if (onCell && offFace) points.push({ x, y })
    }
  return points
})()

/** How far a point is from a center, in flat-topped hexagon radii. */
function hexDistance(x: number, y: number, cx: number, cy: number) {
  const dx = Math.abs(x - cx)
  const dy = Math.abs(y - cy)
  return (
    Math.max(dx * Math.cos(Math.PI / 6) + dy / 2, dy) / Math.cos(Math.PI / 6)
  )
}

/** The share of a cell's frame that's bright yellow rather than gold. */
function glowShare(image: Raster, corners: Corners, slot: number) {
  const { c, r } = cellOf(slot)
  const g = cellCenter(c, r)
  let glowing = 0
  for (const point of FRAME_BAND) {
    const p = toImage(corners, g.x + point.x, g.y + point.y)
    const [h, s, v] = hsv(
      sample(image, p.x, p.y, 0),
      sample(image, p.x, p.y, 1),
      sample(image, p.x, p.y, 2)
    )
    if (h >= 47 && h <= 66 && s > 0.5 && v > 0.9) glowing++
  }
  return glowing / FRAME_BAND.length
}

/**
 * Above this share of bright yellow frame, on the hive's median cell, the
 * hive is gifted. Measured on an all-gifted hive, where it's about 0.45.
 */
const GIFTED_GLOW = 0.25

/** Below this fit, no number is read. */
const MIN_FIT = 0.4
/** How much the levels the sure cells have weigh on an unsure one. */
const LEVEL_PRIOR = 0.06

// ---------------------------------------------------------------------------

/**
 * Reads the level, its color and whether it's gifted for the given slots.
 *
 * The size the game prints levels at is the same on every cell, so it's
 * found once, on a few of them. A hive's bees tend to share their levels,
 * so a cell torn between two levels leans to the one the sure cells have.
 *
 * Gifted is read for the hive as a whole: how much a frame glows depends as
 * much on where the light falls as on the bee, so one cell against another
 * says little, while the whole hive glowing or not is plain.
 */
export function readMarks(
  image: Raster,
  corners: Corners,
  slots: number[]
): CellMarks[] {
  const patches = slots.map((slot) => levelPatch(image, corners, slot))
  const step = Math.max(1, Math.floor(patches.length / 10))
  const sampled = patches.filter((_, k) => k % step === 0).slice(0, 10)
  const shape = sampled.length
    ? findShape(sampled)
    : shapeOf(HEIGHTS[0], SQUEEZES[0])
  const clamp = (value: number) => Math.max(0, Math.min(1, value))
  const fits = patches.map(({ light, rgb }) => fitLevels(light, rgb, shape))

  const confidenceOf = (first?: LevelFit, second?: LevelFit) =>
    first && first.score > MIN_FIT
      ? clamp((first.score - MIN_FIT) * 4) *
        clamp((first.score - (second?.score ?? 0)) * 10)
      : 0
  // How many sure cells have each level.
  const sure = new Map<number, number>()
  let sureCount = 0
  for (const [first, second] of fits) {
    if (confidenceOf(first, second) < 0.5) continue
    sure.set(first.level, (sure.get(first.level) ?? 0) + 1)
    sureCount++
  }
  const leaning = (fit: LevelFit) =>
    sureCount ? (LEVEL_PRIOR * (sure.get(fit.level) ?? 0)) / sureCount : 0

  const glows = slots.map((slot) => glowShare(image, corners, slot))
  const glow = median(glows)
  const gifted = glow >= GIFTED_GLOW
  const giftedConfidence = clamp(Math.abs(glow - GIFTED_GLOW) * 5)

  return slots.map((_, k) => {
    const { rgb } = patches[k]
    const [first, second] = fits[k]
      .map((fit) => ({ ...fit, score: fit.score + leaning(fit) }))
      .sort((a, b) => b.score - a.score)
    const levelConfidence = confidenceOf(first, second)
    if (!first || first.score <= MIN_FIT)
      return {
        level: null,
        levelConfidence: 0,
        mutation: null,
        gifted,
        giftedConfidence,
      }
    const color = [0, 1, 2].map((ch) =>
      median(first.fill.map((at) => rgb[at * 3 + ch]))
    ) as [number, number, number]
    return {
      level: first.level,
      levelConfidence,
      mutation: mutationOf(color),
      gifted,
      giftedConfidence,
    }
  })
}
