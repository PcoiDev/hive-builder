// A combo drawn on its own: its bees in their shape, outlined in its color.
// Each cell carries `data-combo-cell`, so a drag knows which bee was grabbed
// and can put that one under the pointer. The geometry of each combo is
// worked out once and kept.

import * as React from "react"

import { cn } from "@/lib/utils"

import { clusterOutline } from "./draw"
import { BeeHex } from "./hex"
import { upOf } from "./hive"
import type { Combo } from "./types"

const R = 20
const APOTHEM = (R * Math.sqrt(3)) / 2
const PAD = 4

const geometry = new Map<
  string,
  {
    cells: (Combo["slots"][number] & { x: number; y: number })[]
    viewBox: string
    width: number
    lines: ReturnType<typeof clusterOutline>
  }
>()

function shapeOf(combo: Combo) {
  let shape = geometry.get(combo.id)
  if (shape) return shape
  const cells = combo.slots.map((cell) => {
    const up = upOf(cell.c, cell.r)
    return { ...cell, up, x: cell.c * 1.5 * R, y: -up * APOTHEM }
  })
  const xs = cells.map((cell) => cell.x)
  const ys = cells.map((cell) => cell.y)
  const minX = Math.min(...xs) - R - PAD
  const minY = Math.min(...ys) - APOTHEM - PAD
  const width = Math.max(...xs) - Math.min(...xs) + 2 * R + 2 * PAD
  const height = Math.max(...ys) - Math.min(...ys) + 2 * APOTHEM + 2 * PAD
  shape = {
    cells,
    viewBox: `${minX.toFixed(1)} ${minY.toFixed(1)} ${width.toFixed(1)} ${height.toFixed(1)}`,
    width,
    lines: clusterOutline(cells, R),
  }
  geometry.set(combo.id, shape)
  return shape
}

function ComboShape({
  combo,
  className,
  mark,
  scale,
}: {
  combo: Combo
  className?: string
  /** Pixels per unit, so every combo draws its cells at the same size. */
  scale?: number
  /** Indexes of cells to ring, e.g. the ones a hive is missing. */
  mark?: readonly number[]
}) {
  const { cells, viewBox, width, lines } = shapeOf(combo)

  return (
    <svg
      viewBox={viewBox}
      className={cn("block", className)}
      style={scale ? { width: width * scale } : undefined}
      aria-hidden
    >
      {cells.map((cell, index) => (
        <g key={index} data-combo-cell={index}>
          <BeeHex
            bee={cell.bee}
            cx={cell.x}
            cy={cell.y}
            r={R}
            gifted={cell.gifted}
            mutationGroup={combo.mutation}
            opacity={mark && !mark.includes(index) ? 0.55 : undefined}
          />
        </g>
      ))}
      {lines.map((line, index) => (
        <line
          key={index}
          {...line}
          stroke="#18181b"
          strokeWidth={5}
          strokeLinecap="round"
        />
      ))}
      {lines.map((line, index) => (
        <line
          key={`c${index}`}
          {...line}
          stroke={combo.color}
          strokeWidth={3}
          strokeLinecap="round"
        />
      ))}
      {mark?.map(
        (index) =>
          cells[index] && (
            <circle
              key={`m${index}`}
              cx={cells[index].x}
              cy={cells[index].y}
              r={R * 0.95}
              fill="none"
              stroke="#fafafa"
              strokeWidth={2}
              strokeDasharray="4 3"
            />
          )
      )}
    </svg>
  )
}

export default React.memo(ComboShape)
