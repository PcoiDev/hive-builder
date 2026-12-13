// Colors and shapes the drawings share: rarity and mutation colors, hexagon
// and star outlines, the outline around a group of cells, and the colors of
// bonus, malus and ability lines.

import { EDGES } from "./hive"
import type { Bee, Rarity } from "./types"

export const RARITY_COLORS: Record<Rarity, string> = {
  Common: "#ae792f",
  Rare: "#dcdde4",
  Epic: "#f5d010",
  Legendary: "#4bf6e0",
  Mythic: "#bda4ff",
  Event: "#9eea6a",
}

/** The color each face is drawn in; null keeps the white decal. */
export const FACE_TINTS: Record<Bee["faceTint"], string | null> = {
  dark: "rgb(20,20,23)",
  red: "rgb(243,73,45)",
  blue: "rgb(59,142,209)",
  light: null,
}

const faceFile = (bee: string) =>
  `${bee.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.webp`

/** A bee's face decal, copied from Roblox into public/. */
export const faceUrl = (bee: string) => `/hive-builder/faces/${faceFile(bee)}`

/**
 * The pixels scripts/pad-faces.mjs adds around each decal (128px) for the
 * faces the hive draws: their edges carried outward, so a stripe that runs
 * to the decal's edge reaches the hexagon's rim.
 */
export const FACE_PAD = 36
export const FACE_SIZE = 128

/** The face as the hive draws it: the decal with its edges carried out. */
export const wideFaceUrl = (bee: string) =>
  `/hive-builder/faces-wide/${faceFile(bee)}`

export const MUTATION_COLORS: Record<string, string> = {
  "Convert Rate": "#feca41",
  Attack: "#e83a36",
  "Gather Amount": "#ceff80",
  Energy: "#ac8c58",
  "Instant Conversion": "#f3fe1e",
  Movespeed: "#4fb8f0",
  "Critical Chance": "#47cf72",
  "Ability Rate": "#b8a5ed",
}

export const BEE_COLOR_DOT: Record<Bee["color"], string> = {
  White: "#e4e4e7",
  Red: "#f3492d",
  Blue: "#3b8ed1",
}

export function hexPoints(cx: number, cy: number, r: number) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`
  }).join(" ")
}

export function starPoints(
  cx: number,
  cy: number,
  outer: number,
  inner: number
) {
  return Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner
    const a = (Math.PI / 5) * i - Math.PI / 2
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`
  }).join(" ")
}

/**
 * The outline around a group of cells, drawn on the edges no other cell of
 * the group touches. Cells are given in doubled coordinates (column, up).
 * With `inset`, the outline is pulled that far into the group, so outlines
 * of combos that share or border cells sit side by side instead of on top of
 * each other; as a function, it gives each edge its own inset, by cell index
 * and edge (an index in EDGES). With `keep`, only the edges of the cells it
 * accepts (by index) are returned, still shaped by the whole group.
 */
export function clusterOutline(
  cells: { c: number; up: number; x: number; y: number }[],
  r: number,
  inset: number | ((cell: number, edge: number) => number) = 0,
  keep?: (cell: number) => boolean
) {
  const taken = new Set(cells.map((cell) => `${cell.c},${cell.up}`))
  const apothem = (r * Math.sqrt(3)) / 2
  const edges: {
    cell: number
    a: { x: number; y: number }
    b: { x: number; y: number }
    nx: number
    ny: number
    inset: number
  }[] = []
  cells.forEach((cell, index) => {
    EDGES.forEach((edge, side) => {
      if (taken.has(`${cell.c + edge.dc},${cell.up + edge.du}`)) return
      const a = (edge.angle * Math.PI) / 180
      // y points down on screen, so the edge's sine flips.
      const mx = cell.x + Math.cos(a) * apothem
      const my = cell.y - Math.sin(a) * apothem
      const tx = -Math.sin(a) * (r / 2)
      const ty = -Math.cos(a) * (r / 2)
      edges.push({
        cell: index,
        a: { x: mx - tx, y: my - ty },
        b: { x: mx + tx, y: my + ty },
        // Inward: from the edge toward its cell's center.
        nx: -Math.cos(a),
        ny: Math.sin(a),
        inset: typeof inset === "number" ? inset : inset(index, side),
      })
    })
  })
  const kept = keep ? edges.filter((edge) => keep(edge.cell)) : edges
  if (edges.every((edge) => edge.inset === 0))
    return kept.map(({ a, b }) => ({ x1: a.x, y1: a.y, x2: b.x, y2: b.y }))

  // Every corner of the outline joins exactly two edges (on a hex grid two
  // of the three cells at a corner always touch), never parallel. The inset
  // corner is where the two edges, each moved in by its own inset, cross:
  // the point p + v with v·n = d for each edge's inward normal n and inset d.
  const key = (p: { x: number; y: number }) =>
    `${Math.round(p.x * 10)},${Math.round(p.y * 10)}`
  const sides = new Map<string, { nx: number; ny: number; d: number }[]>()
  for (const edge of edges) {
    for (const p of [edge.a, edge.b]) {
      const list = sides.get(key(p)) ?? []
      list.push({ nx: edge.nx, ny: edge.ny, d: edge.inset })
      sides.set(key(p), list)
    }
  }
  const move = (p: { x: number; y: number }) => {
    const [n, m] = sides.get(key(p))!
    const det = m ? n.nx * m.ny - n.ny * m.nx : 0
    if (!m || Math.abs(det) < 1e-9)
      return { x: p.x + n.nx * n.d, y: p.y + n.ny * n.d }
    return {
      x: p.x + (n.d * m.ny - m.d * n.ny) / det,
      y: p.y + (n.nx * m.d - m.nx * n.d) / det,
    }
  }
  return kept.map(({ a, b }) => {
    const p = move(a)
    const q = move(b)
    return { x1: p.x, y1: p.y, x2: q.x, y2: q.y }
  })
}

/**
 * The radiation trefoil that marks a mutation: three blades around a dot,
 * as one path, for a symbol of radius `r` centered on (cx, cy).
 */
export function radiationPath(cx: number, cy: number, r: number) {
  const inner = r * 0.3
  const point = (radius: number, deg: number) => {
    const a = (deg * Math.PI) / 180
    return `${(cx + radius * Math.cos(a)).toFixed(2)},${(cy + radius * Math.sin(a)).toFixed(2)}`
  }
  // Blades down, upper left and upper right (y points down), 60° wide.
  const blades = [90, 210, 330].map((mid) => {
    const from = mid - 30
    const to = mid + 30
    return (
      `M${point(inner, from)} L${point(r, from)} ` +
      `A${r},${r} 0 0 1 ${point(r, to)} L${point(inner, to)} ` +
      `A${inner},${inner} 0 0 0 ${point(inner, from)} Z`
    )
  })
  const dot = r * 0.18
  return (
    blades.join(" ") +
    ` M${(cx - dot).toFixed(2)},${cy.toFixed(2)} a${dot},${dot} 0 1 0 ${(dot * 2).toFixed(2)},0 a${dot},${dot} 0 1 0 ${(-dot * 2).toFixed(2)},0 Z`
  )
}

export const TONE_CLASS = {
  bonus: "text-emerald-600 dark:text-emerald-400",
  malus: "text-rose-600 dark:text-rose-400",
  effect: "text-violet-600 dark:text-violet-300",
}

/** Combo colors run from near-black to white; nudged so the name reads on the page. */
export function tintName(color: string) {
  return `color-mix(in oklab, ${color} 75%, var(--foreground))`
}
