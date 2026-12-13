// Reading a hive from a game screenshot. Works on plain RGBA rasters, so
// it runs the same in the page (canvas pixels) and in a test (decoded PNG).
//
// 1. A grid: the centers of the four corner cells (slots 1, 5, 46 and 50),
//    guessed from the hive's gold frame and adjustable by hand. Every other
//    cell's center, and its size and tilt, come from those four points
//    through a perspective map, so a hive seen at an angle still lines up.
// 2. Each cell is resampled into a small square in cell units, whatever its
//    size on screen, keeping only its face: the gold frame and the level
//    number the game prints on the cell's left are left out.
// 3. That face is compared with every bee's cell as the game draws it (the
//    rarity's color with the bee's face decal over it, in the face's tint),
//    at a few decal sizes and offsets. The comparison is a correlation, so
//    the lighting, shading and the screenshot's brightness don't matter;
//    how close the background is to the bee's rarity color adds a little.
//
// The result is a best guess per cell with runners-up and a confidence, for
// the visitor to check before importing. The level, its mutation color and
// the gifted glow are read in scan-marks.ts.

import { BEES } from "./bees"
import { FACE_TINTS, RARITY_COLORS } from "./draw"
import {
  cellCenter,
  cellOf,
  clampSize,
  COLS,
  isEventBee,
  MIN_SLOTS,
  ROWS,
  SLOT_COUNT,
} from "./hive"

export interface Raster {
  width: number
  height: number
  /** RGBA, row by row. */
  data: ArrayLike<number>
}

export interface Point {
  x: number
  y: number
}

/** Image positions of the centers of the hive's corner cells. */
export interface Corners {
  /** Slot 1: bottom left. */
  bl: Point
  /** Slot 5: bottom right. */
  br: Point
  /** Slot 46: top left. */
  tl: Point
  /** Slot 50: top right. */
  tr: Point
}

// ---------------------------------------------------------------------------
// The grid. Grid units are cell circumradii, y pointing down (cellCenter).

const X0 = cellCenter(1, 1).x
const X1 = cellCenter(COLS, 1).x
const Y_TOP = cellCenter(1, ROWS).y
const Y_BOTTOM = cellCenter(1, 1).y

type Homography = number[]

/**
 * The projective map taking the corner cells' grid centers to the image
 * points: the hive is a flat board seen at an angle, so this is exact
 * (rows further from the camera bunch up, which a bilinear blend misses).
 */
function homography(corners: Corners): Homography {
  const pairs: [Point, Point][] = [
    [{ x: X0, y: Y_BOTTOM }, corners.bl],
    [{ x: X1, y: Y_BOTTOM }, corners.br],
    [{ x: X0, y: Y_TOP }, corners.tl],
    [{ x: X1, y: Y_TOP }, corners.tr],
  ]
  // h = [a b c d e f g h] with x' = (ax + by + c) / (gx + hy + 1), same for y'.
  const rows: number[][] = []
  for (const [from, to] of pairs) {
    rows.push([
      from.x,
      from.y,
      1,
      0,
      0,
      0,
      -from.x * to.x,
      -from.y * to.x,
      to.x,
    ])
    rows.push([
      0,
      0,
      0,
      from.x,
      from.y,
      1,
      -from.x * to.y,
      -from.y * to.y,
      to.y,
    ])
  }
  // Gaussian elimination with partial pivoting.
  for (let col = 0; col < 8; col++) {
    let pivot = col
    for (let row = col + 1; row < 8; row++)
      if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row
    ;[rows[col], rows[pivot]] = [rows[pivot], rows[col]]
    const lead = rows[col][col] || 1e-12
    for (let k = col; k < 9; k++) rows[col][k] /= lead
    for (let row = 0; row < 8; row++) {
      if (row === col) continue
      const factor = rows[row][col]
      for (let k = col; k < 9; k++) rows[row][k] -= factor * rows[col][k]
    }
  }
  return rows.map((row) => row[8])
}

const cache = new WeakMap<Corners, Homography>()

/** A grid point (cell radii, y down) on the image. */
export function toImage(corners: Corners, gx: number, gy: number): Point {
  let h = cache.get(corners)
  if (!h) {
    h = homography(corners)
    cache.set(corners, h)
  }
  const w = h[6] * gx + h[7] * gy + 1
  return {
    x: (h[0] * gx + h[1] * gy + h[2]) / w,
    y: (h[3] * gx + h[4] * gy + h[5]) / w,
  }
}

/**
 * The outline of a slot's face (the flat part inside its gold frame) on the
 * image, as SVG polygon points: what lines up with the screenshot when the
 * grid is right.
 */
export function faceOutline(corners: Corners, slot: number) {
  const { c, r } = cellOf(slot)
  const g = cellCenter(c, r)
  return Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 3) * k
    const p = toImage(
      corners,
      g.x + FACE.x + FACE.radius * Math.cos(a),
      g.y + FACE.y + FACE.radius * Math.sin(a)
    )
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`
  }).join(" ")
}

/** Where every slot's center falls on the image. */
export function slotCenters(corners: Corners): Point[] {
  return Array.from({ length: SLOT_COUNT }, (_, slot) => {
    const { c, r } = cellOf(slot)
    const g = cellCenter(c, r)
    return toImage(corners, g.x, g.y)
  })
}

/**
 * The corner centers that put the grid's first `size` cells over `box` on
 * the image: the box around the hive as the game shows it, its top row
 * possibly short.
 */
export function cornersForBox(
  box: { left: number; top: number; right: number; bottom: number },
  size = SLOT_COUNT
): Corners {
  // A cell reaches one radius past its center sideways and an apothem up
  // and down.
  const apothem = Math.sqrt(3) / 2
  let gx0 = Infinity
  let gx1 = -Infinity
  let gy0 = Infinity
  let gy1 = -Infinity
  for (let slot = 0; slot < Math.max(1, size); slot++) {
    const { c, r } = cellOf(slot)
    const g = cellCenter(c, r)
    gx0 = Math.min(gx0, g.x - 1)
    gx1 = Math.max(gx1, g.x + 1)
    gy0 = Math.min(gy0, g.y - apothem)
    gy1 = Math.max(gy1, g.y + apothem)
  }
  const at = (gx: number, gy: number) => ({
    x: box.left + ((gx - gx0) / (gx1 - gx0)) * (box.right - box.left),
    y: box.top + ((gy - gy0) / (gy1 - gy0)) * (box.bottom - box.top),
  })
  return {
    bl: at(X0, Y_BOTTOM),
    br: at(X1, Y_BOTTOM),
    tl: at(X0, Y_TOP),
    tr: at(X1, Y_TOP),
  }
}

/**
 * A first guess at the grid for a hive of `size` bees: the box around its
 * gold frame (trimmed of stray gold pixels), then nudged until the cells'
 * frames sit on gold. The middle of the image if there's too little gold.
 */
export function guessCorners(image: Raster, size = SLOT_COUNT): Corners {
  const box = goldBox(image)
  if (!box)
    return cornersForBox(
      {
        left: image.width * 0.25,
        right: image.width * 0.75,
        top: image.height * 0.1,
        bottom: image.height * 0.9,
      },
      size
    )
  return snapCorners(image, cornersForBox(box, size), size)
}

/**
 * The box around the biggest gold area: per row and per column, how much
 * gold there is, and the longest run of rows (columns) with a fair share of
 * it. Leaves out gold elsewhere on screen, like the player's name above the
 * hive, as long as a strip without gold separates it.
 */
function goldBox(image: Raster) {
  const { width, height, data } = image
  const rows = new Float32Array(height)
  const cols = new Float32Array(width)
  let total = 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (!isGold(data[i], data[i + 1], data[i + 2])) continue
      rows[y]++
      cols[x]++
      total++
    }
  }
  if (total < 200) return null
  const run = (counts: Float32Array) => {
    const floor = Math.max(...counts) * 0.12
    let best = { start: 0, end: 0 }
    let start = -1
    let gap = 0
    for (let k = 0; k <= counts.length; k++) {
      if (k < counts.length && counts[k] >= floor) {
        if (start < 0) start = k
        gap = 0
      } else if (start >= 0 && (++gap > 2 || k === counts.length)) {
        const end = k - gap
        if (end - start > best.end - best.start) best = { start, end }
        start = -1
        gap = 0
      }
    }
    return best
  }
  const vertical = run(rows)
  const horizontal = run(cols)
  return {
    left: horizontal.start,
    right: horizontal.end,
    top: vertical.start,
    bottom: vertical.end,
  }
}

/** Inside a flat-topped hexagon of circumradius `radius` around (cx, cy). */
function inHexagon(
  u: number,
  v: number,
  cx: number,
  cy: number,
  radius: number
) {
  const apothem = (radius * Math.sqrt(3)) / 2
  const du = Math.abs(u - cx)
  const dv = Math.abs(v - cy)
  return dv < apothem && du * (Math.sqrt(3) / 2) + dv / 2 < apothem
}

/**
 * Points of a cell, in cell radii, weighted by where gold should be: +1 on
 * the frame around the face, negative on the face (the yellow of an epic
 * bee's cell aside, gold doesn't belong there), the level number skipped.
 */
let framePoints: { x: number; y: number; weight: number }[] | undefined
function getFramePoints() {
  if (framePoints) return framePoints
  framePoints = []
  const steps = 14
  for (let j = 0; j < steps; j++) {
    for (let i = 0; i < steps; i++) {
      const u = ((i + 0.5) / steps) * 2 - 1
      const v = ((j + 0.5) / steps) * 2 - 1
      if (u < -0.3 && v > -0.25 && v < 0.5) continue
      if (!inHexagon(u, v, 0, 0, 0.98)) continue
      if (inHexagon(u, v, FACE.x, FACE.y, FACE.radius * 0.8))
        framePoints.push({ x: u, y: v, weight: -0.6 })
      else if (!inHexagon(u, v, FACE.x, FACE.y, FACE.radius * 1.12))
        framePoints.push({ x: u, y: v, weight: 1 })
    }
  }
  return framePoints
}

/** How well the grid's frames sit on gold, and its insides off it. */
function frameFit(image: Raster, corners: Corners, size: number) {
  const { width, height, data } = image
  const points = getFramePoints()
  let fit = 0
  for (let slot = 0; slot < size; slot++) {
    const { c, r } = cellOf(slot)
    const g = cellCenter(c, r)
    for (const point of points) {
      const p = toImage(corners, g.x + point.x, g.y + point.y)
      const x = Math.round(p.x)
      const y = Math.round(p.y)
      if (x < 0 || y < 0 || x >= width || y >= height) continue
      const i = (y * width + x) * 4
      if (isGold(data[i], data[i + 1], data[i + 2])) fit += point.weight
    }
  }
  return fit
}

/**
 * Moves the corners, one coordinate at a time in shrinking steps, while
 * that puts more of the cells' frames on gold. Corrects a rough guess or a
 * handle dropped a few pixels off; it can't find a hive that's far away.
 */
export function snapCorners(
  image: Raster,
  corners: Corners,
  size = SLOT_COUNT
): Corners {
  const keys = ["bl", "br", "tl", "tr"] as const
  let best = corners
  let bestFit = frameFit(image, best, size)
  const radius = Math.hypot(best.br.x - best.bl.x, best.br.y - best.bl.y) / 6
  for (const step of [0.3, 0.15, 0.08, 0.04].map((f) => f * radius)) {
    let moved = true
    for (let round = 0; moved && round < 8; round++) {
      moved = false
      for (const key of keys) {
        for (const axis of ["x", "y"] as const) {
          for (const sign of [-1, 1]) {
            const point = {
              ...best[key],
              [axis]: best[key][axis] + sign * step,
            }
            const next = { ...best, [key]: point }
            const fit = frameFit(image, next, size)
            if (fit > bestFit) {
              best = next
              bestFit = fit
              moved = true
            }
          }
        }
      }
    }
  }
  return best
}

// ---------------------------------------------------------------------------
// Pixels

export function hsv(r: number, g: number, b: number): [number, number, number] {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h *= 60
    if (h < 0) h += 360
  }
  return [h, max === 0 ? 0 : d / max, max / 255]
}

/** The hive's gold frame, and the yellow of epic bees' cells. */
function isGold(r: number, g: number, b: number) {
  const [h, s, v] = hsv(r, g, b)
  return h >= 22 && h <= 64 && s > 0.45 && v > 0.5
}

/** Bilinear sample of channel `k` at (x, y), clamped to the image. */
export function sample(image: Raster, x: number, y: number, k: number) {
  const { width, height, data } = image
  const fx = Math.min(width - 1, Math.max(0, x))
  const fy = Math.min(height - 1, Math.max(0, y))
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const x1 = Math.min(width - 1, x0 + 1)
  const y1 = Math.min(height - 1, y0 + 1)
  const ax = fx - x0
  const ay = fy - y0
  const at = (px: number, py: number) => data[(py * width + px) * 4 + k]
  return (
    (at(x0, y0) * (1 - ax) + at(x1, y0) * ax) * (1 - ay) +
    (at(x0, y1) * (1 - ax) + at(x1, y1) * ax) * ay
  )
}

const rgbOf = (color: string): [number, number, number] => {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(color)
  if (hex) return [1, 2, 3].map((i) => parseInt(hex[i], 16)) as never
  const rgb = /rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(color)
  if (rgb) return [1, 2, 3].map((i) => Number(rgb[i])) as never
  return [245, 245, 245]
}

const distance = (a: ArrayLike<number>, b: ArrayLike<number>) =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

// ---------------------------------------------------------------------------
// The cell square: N × N samples over [-1, 1] cell radii around the center.

const N = 32
const cellU = (i: number) => ((i + 0.5) / N) * 2 - 1

/**
 * Where the face sits in the cell square. The game draws each cell as a
 * gold frame with a raised rim, seen a little from below, so the flat face
 * the decal is on is smaller than the cell and a little low and left.
 */
export const FACE = { x: -0.06, y: 0.08, radius: 0.62 }

/**
 * Which samples count: inside the face (its edge left out, where frame and
 * rim bleed in) and away from the level number the game prints on its left.
 */
const COUNTS = (() => {
  const keep = new Uint8Array(N * N)
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = cellU(i)
      const v = cellU(j)
      const inside = inHexagon(u, v, FACE.x, FACE.y, FACE.radius * 0.88)
      const level = u < -0.3 && v > -0.22 && v < 0.46
      keep[j * N + i] = inside && !level ? 1 : 0
    }
  }
  return keep
})()
/** The counted samples' indices, so the comparisons skip the rest. */
const INDICES = COUNTS.reduce<number[]>((list, on, k) => {
  if (on) list.push(k)
  return list
}, [])
const K = INDICES.length

/**
 * The band of the cell's gold frame above and below the face: a slot past
 * the hive's end, or off it, has none.
 */
const FRAME = (() => {
  const list: number[] = []
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const u = cellU(i)
      const v = cellU(j)
      if (
        Math.abs(u) < 0.4 &&
        ((v > -0.76 && v < -0.56) || (v > 0.72 && v < 0.88))
      )
        list.push(j * N + i)
    }
  }
  return list
})()

/**
 * Decal widths (in cell radii) and offsets tried for every bee. A decal is
 * stretched over the face's bounding box, so it's √3/2 as tall as it's wide.
 */
const SIZES = [1.05, 1.2, 1.35, 1.5]
const OFFSETS = [-0.1, -0.05, 0, 0.05, 0.1]

export interface BeeTemplate {
  id: string
  /** The cell's color for its rarity. */
  background: [number, number, number]
  /**
   * How the cell should look, per decal size and offset: the counted
   * samples' red, then green, then blue, each channel less its mean, the
   * whole scaled to unit length.
   */
  looks: Float32Array[]
}

/**
 * Every bee's cell as the game draws it: its rarity's color with the face
 * decal over it, tinted (the game multiplies the decal by the tint, so a
 * white decal takes the tint and a black one stays black).
 */
export function buildTemplates(faces: Record<string, Raster>): BeeTemplate[] {
  return BEES.flatMap((bee) => {
    const face = faces[bee.id]
    if (!face) return []
    // Premultiplied, so a sample between a visible and a clear pixel isn't
    // dragged toward the clear one's (meaningless) color.
    const data = Uint8ClampedArray.from(face.data)
    for (let k = 0; k < data.length; k += 4)
      for (let c = 0; c < 3; c++)
        data[k + c] = (data[k + c] * data[k + 3]) / 255
    const premultiplied = { ...face, data }
    const tintColor = FACE_TINTS[bee.faceTint]
    const tint = tintColor ? rgbOf(tintColor) : [255, 255, 255]
    const background = rgbOf(RARITY_COLORS[bee.rarity])
    const looks: Float32Array[] = []
    for (const size of SIZES) {
      for (const dy of OFFSETS) {
        for (const dx of OFFSETS) {
          const look = new Float32Array(3 * K)
          INDICES.forEach((k, n) => {
            const fu = (cellU(k % N) - FACE.x - dx) / size + 0.5
            const fv =
              (cellU(Math.floor(k / N)) - FACE.y - dy) /
                ((size * Math.sqrt(3)) / 2) +
              0.5
            const inside = fu >= 0 && fu <= 1 && fv >= 0 && fv <= 1
            const x = fu * face.width - 0.5
            const y = fv * face.height - 0.5
            const alpha = inside ? sample(premultiplied, x, y, 3) / 255 : 0
            for (let c = 0; c < 3; c++) {
              const decal = inside ? sample(premultiplied, x, y, c) : 0
              look[c * K + n] =
                background[c] * (1 - alpha) + (decal * tint[c]) / 255
            }
          })
          looks.push(normalize(look))
        }
      }
    }
    return [{ id: bee.id, background, looks }]
  })
}

/** Takes each channel's mean off and scales the whole to unit length. */
function normalize(look: Float32Array) {
  let norm = 0
  for (let c = 0; c < 3; c++) {
    let mean = 0
    for (let n = 0; n < K; n++) mean += look[c * K + n]
    mean /= K
    for (let n = 0; n < K; n++) {
      look[c * K + n] -= mean
      norm += look[c * K + n] ** 2
    }
  }
  norm = Math.sqrt(norm) || 1
  for (let n = 0; n < look.length; n++) look[n] /= norm
  return look
}

// ---------------------------------------------------------------------------
// Reading the cells

export interface Candidate {
  /** Bee id, or null for an empty slot. */
  bee: string | null
  score: number
}

export interface CellReading {
  slot: number
  /** Best first. */
  candidates: Candidate[]
  /** 0 to 1: how sure the best guess is. */
  confidence: number
}

/** The cell resampled: RGB per sample. */
function cellPixels(image: Raster, corners: Corners, slot: number) {
  const { c, r } = cellOf(slot)
  const g = cellCenter(c, r)
  const rgb = new Float32Array(N * N * 3)
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const p = toImage(corners, g.x + cellU(i), g.y + cellU(j))
      for (let k = 0; k < 3; k++)
        rgb[(j * N + i) * 3 + k] = sample(image, p.x, p.y, k)
    }
  }
  return rgb
}

/** The correlation of a look with a cell, both normalized over every sample. */
function fullFit(look: Float32Array, seen: Float32Array) {
  let dot = 0
  for (let n = 0; n < look.length; n++) dot += look[n] * seen[n]
  return dot
}

/**
 * The correlation of a look with a cell over some samples only: the look
 * is normalized over every sample, so it's done again over these, the
 * cell's already being.
 */
function maskedFit(look: Float32Array, seen: Float32Array, kept: number[]) {
  let dot = 0
  let spread = 0
  for (let c = 0; c < 3; c++) {
    let sum = 0
    let sumSq = 0
    for (const n of kept) {
      const value = look[c * K + n]
      sum += value
      sumSq += value * value
      dot += value * seen[c * K + n]
    }
    spread += sumSq - (sum * sum) / kept.length
  }
  return spread > 1e-12 ? dot / Math.sqrt(spread) : 0
}

/** Like normalize, over some samples only; the rest are set to 0. */
function normalizeOver(look: Float32Array, kept: number[]) {
  const keep = new Uint8Array(K)
  for (const n of kept) keep[n] = 1
  let norm = 0
  for (let c = 0; c < 3; c++) {
    let mean = 0
    for (const n of kept) mean += look[c * K + n]
    mean /= kept.length
    for (let n = 0; n < K; n++) {
      look[c * K + n] = keep[n] ? look[c * K + n] - mean : 0
      norm += look[c * K + n] ** 2
    }
  }
  norm = Math.sqrt(norm) || 1
  for (let n = 0; n < look.length; n++) look[n] /= norm
}

/**
 * The game marks some bees with an orange radiation badge over the right
 * of their face. It hides part of the face and looks like no bee, so the
 * samples it covers (and two around them) are left out. Null when
 * there's no badge: every sample counts.
 */
function badgeFree(rgb: Float32Array): number[] | null {
  const badge = new Uint8Array(N * N)
  let count = 0
  for (const k of INDICES) {
    const [h, s, v] = hsv(rgb[k * 3], rgb[k * 3 + 1], rgb[k * 3 + 2])
    if (h >= 14 && h <= 38 && s > 0.6 && v > 0.8 && cellU(k % N) > 0) {
      badge[k] = 1
      count++
    }
  }
  if (count < K * 0.03) return null
  const covered = (k: number) => {
    const i = k % N
    const j = Math.floor(k / N)
    for (let dj = -2; dj <= 2; dj++)
      for (let di = -2; di <= 2; di++) {
        const x = i + di
        const y = j + dj
        if (x >= 0 && y >= 0 && x < N && y < N && badge[y * N + x]) return true
      }
    return false
  }
  const kept = INDICES.flatMap((k, n) => (covered(k) ? [] : [n]))
  return kept.length > K / 4 ? kept : null
}

function median(values: number[]) {
  const sorted = values.slice().sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function readCell(
  image: Raster,
  corners: Corners,
  slot: number,
  templates: BeeTemplate[]
): CellReading {
  const rgb = cellPixels(image, corners, slot)

  // No gold frame around it: past the hive's last slot, or off the hive.
  const gold =
    FRAME.filter((k) => isGold(rgb[k * 3], rgb[k * 3 + 1], rgb[k * 3 + 2]))
      .length / FRAME.length
  if (gold < 0.2)
    return { slot, candidates: [{ bee: null, score: 1 }], confidence: 1 }

  // The background: the median color of the counted samples, the face
  // covering less than half of them.
  const background = [0, 1, 2].map((c) =>
    median(INDICES.map((k) => rgb[k * 3 + c]))
  )
  const coverage =
    INDICES.reduce(
      (sum, k) =>
        sum +
        Math.min(
          1,
          Math.hypot(
            rgb[k * 3] - background[0],
            rgb[k * 3 + 1] - background[1],
            rgb[k * 3 + 2] - background[2]
          ) / 90
        ),
      0
    ) / K

  const seen = new Float32Array(3 * K)
  INDICES.forEach((k, n) => {
    for (let c = 0; c < 3; c++) seen[c * K + n] = rgb[k * 3 + c]
  })
  // The samples to compare: all of them, or those the mutation badge
  // doesn't cover.
  const kept = badgeFree(rgb)
  if (kept) normalizeOver(seen, kept)
  else normalize(seen)

  const candidates: Candidate[] = templates.map((template) => {
    let best = -1
    for (const look of template.looks) {
      const dot = kept ? maskedFit(look, seen, kept) : fullFit(look, seen)
      if (dot > best) best = dot
    }
    const back =
      1 - Math.min(1, distance(background, template.background) / 220)
    return { bee: template.id, score: best * 0.8 + back * 0.2 }
  })
  // Little standing out from the background is an empty slot; no bee
  // matching well, likely something that isn't a cell.
  candidates.push({
    bee: null,
    score: coverage < 0.04 ? 1 : coverage < 0.08 ? 0.5 : 0.38,
  })
  candidates.sort((a, b) => b.score - a.score)
  const [first, second] = candidates
  // Sure when the best guess matches well and clearly beats the next one:
  // two faces that both fit the cell are worth a look, however well.
  const clamp = (value: number) => Math.max(0, Math.min(1, value))
  const confidence =
    clamp((first.score - 0.3) * 2.5) * clamp((first.score - second.score) * 8)
  return { slot, candidates: candidates.slice(0, 6), confidence }
}

/**
 * Reads the first `size` slots. An event bee is one of a kind: if two cells
 * read as the same one, the surer keeps it and the other falls back to its
 * next guess.
 */
export function readHive(
  image: Raster,
  corners: Corners,
  templates: BeeTemplate[],
  size = SLOT_COUNT
): CellReading[] {
  const readings = Array.from({ length: size }, (_, slot) =>
    readCell(image, corners, slot, templates)
  )
  const taken = new Map<string, number>()
  const order = readings
    .slice()
    .sort((a, b) => b.candidates[0].score - a.candidates[0].score)
  for (const reading of order) {
    while (true) {
      const top = reading.candidates[0]
      if (!top) {
        reading.candidates.push({ bee: null, score: 0 })
        break
      }
      if (!top.bee || !isEventBee(top.bee) || !taken.has(top.bee)) break
      reading.candidates.shift()
      reading.confidence *= 0.6
    }
    const top = reading.candidates[0]
    if (top?.bee && isEventBee(top.bee)) taken.set(top.bee, reading.slot)
  }
  return readings
}

/**
 * How many slots the screenshot's hive has: up to its last cell with a bee,
 * at least the smallest hive the builder makes.
 */
export function hiveSize(readings: CellReading[]) {
  let last = -1
  readings.forEach((reading) => {
    if (reading.candidates[0]?.bee) last = reading.slot
  })
  return clampSize(Math.max(MIN_SLOTS, last + 1))
}
