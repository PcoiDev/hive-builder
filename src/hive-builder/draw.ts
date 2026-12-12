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

/** A bee's face decal, copied from Roblox into public/. */
export const faceUrl = (bee: string) =>
  `/hive-builder/faces/${bee.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.webp`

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
 */
export function clusterOutline(
  cells: { c: number; up: number; x: number; y: number }[],
  r: number
) {
  const taken = new Set(cells.map((cell) => `${cell.c},${cell.up}`))
  const apothem = (r * Math.sqrt(3)) / 2
  const lines: { x1: number; y1: number; x2: number; y2: number }[] = []
  for (const cell of cells) {
    for (const edge of EDGES) {
      if (taken.has(`${cell.c + edge.dc},${cell.up + edge.du}`)) continue
      const a = (edge.angle * Math.PI) / 180
      // y points down on screen, so the edge's sine flips.
      const mx = cell.x + Math.cos(a) * apothem
      const my = cell.y - Math.sin(a) * apothem
      const tx = -Math.sin(a) * (r / 2)
      const ty = -Math.cos(a) * (r / 2)
      lines.push({ x1: mx - tx, y1: my - ty, x2: mx + tx, y2: my + ty })
    }
  }
  return lines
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
