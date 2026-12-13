// The hive as one SVG: its open slots, the bees on them, an outline around
// each combo they complete, and what a drag would drop where. Slots past the
// hive's size are drawn locked and take no drops.
//
// Kept cheap to redraw: the pointer handlers sit on the SVG and find the slot
// from `data-slot`, so each slot is a memoized component with no callbacks,
// and a drag crossing the hive only redraws the slots whose ghost changed.

import * as React from "react"

import { cn } from "@/lib/utils"

import { clusterOutline, hexPoints } from "./draw"
import { BeeHex } from "./hex"
import {
  cellCenter,
  cellOf,
  COLS,
  EDGES,
  SLOT_COUNT,
  TOP_UP,
  upOf,
  type ActiveCombo,
} from "./hive"
import type { Combo, Hive, HiveBee } from "./types"

const R = 30
const APOTHEM = (R * Math.sqrt(3)) / 2
const PAD = 8
const WIDTH = (COLS - 1) * 1.5 * R + 2 * R + PAD * 2
const HEIGHT = (TOP_UP - upOf(1, 1)) * APOTHEM + 2 * APOTHEM + PAD * 2

/**
 * How far a combo outline sits inside its cells, and how much further the
 * second ring goes. There are two rings at most, side by side along an
 * edge: a third combo along the same edge shares the inner ring.
 */
const OUTLINE_INSET = 2
const RING_STEP = 3
const MAX_RING = 1

const CENTERS = Array.from({ length: SLOT_COUNT }, (_, slot) => {
  const { c, r } = cellOf(slot)
  const { x, y } = cellCenter(c, r)
  return { c, up: upOf(c, r), x: x * R + R + PAD, y: y * R + APOTHEM + PAD }
})
const CELL_POINTS = CENTERS.map((cell) => hexPoints(cell.x, cell.y, R * 0.96))
const RING_POINTS = CENTERS.map((cell) => hexPoints(cell.x, cell.y, R * 1.02))

/** What a drag would do, drawn over the hive. */
export type Preview =
  | { kind: "bee"; slot: number; bee: HiveBee }
  | {
      kind: "combo"
      combo: Combo
      /** Per combo cell; null where it falls off the hive. */
      slots: (number | null)[]
      bees: HiveBee[]
    }

const Slot = React.memo(function Slot({
  slot,
  bee,
  ghost,
  invalid,
  dim,
  clickable,
}: {
  slot: number
  bee: HiveBee | null
  ghost: HiveBee | undefined
  invalid: boolean
  dim: boolean
  clickable: boolean
}) {
  const cell = CENTERS[slot]
  const shown = ghost && !invalid ? ghost : ghost ? null : bee
  return (
    <g
      data-slot={slot}
      role="gridcell"
      aria-label={
        bee
          ? `Slot ${slot + 1}: ${bee.gifted ? "gifted " : ""}${bee.bee} Bee, level ${bee.level}`
          : `Slot ${slot + 1}: empty`
      }
      className={cn(
        "transition-opacity duration-200",
        clickable && "cursor-pointer",
        dim && "opacity-30"
      )}
    >
      <polygon
        points={CELL_POINTS[slot]}
        className={
          invalid
            ? "fill-rose-500/25 stroke-rose-400/70"
            : "fill-amber-300/[0.06] stroke-amber-200/15 hover:fill-amber-300/[0.12]"
        }
        strokeWidth={1.25}
      />
      {shown && (
        <BeeHex
          bee={shown.bee}
          cx={cell.x}
          cy={cell.y}
          r={R}
          gifted={shown.gifted}
          level={shown.level}
          mutation={shown.mutation?.id}
          opacity={ghost ? 0.75 : undefined}
          layer="base"
        />
      )}
    </g>
  )
})

/** A slot's badges (star, level, mutation, beequip), drawn above the cells. */
const SlotBadges = React.memo(function SlotBadges({
  slot,
  bee,
  ghost,
  invalid,
  dim,
  beequipBad,
}: {
  slot: number
  bee: HiveBee | null
  ghost: HiveBee | undefined
  invalid: boolean
  dim: boolean
  beequipBad: boolean
}) {
  const cell = CENTERS[slot]
  const shown = ghost && !invalid ? ghost : ghost ? null : bee
  if (!shown) return null
  return (
    <g className={cn("transition-opacity duration-200", dim && "opacity-30")}>
      <BeeHex
        bee={shown.bee}
        cx={cell.x}
        cy={cell.y}
        r={R}
        gifted={shown.gifted}
        level={shown.level}
        mutation={shown.mutation?.id}
        beequip={shown.beequip?.id}
        beequipBad={!ghost && beequipBad}
        showLevel
        opacity={ghost ? 0.75 : undefined}
        layer="badges"
      />
    </g>
  )
})

/**
 * A padlock on a pinned slot, on the cell's right edge, where no other badge
 * sits (the mutation is on the left, the star and beequip at the top, the
 * level at the bottom).
 */
function PinBadge({ slot }: { slot: number }) {
  const { x, y } = CENTERS[slot]
  const cx = x + R * 0.62
  const s = R * 0.1
  return (
    <g data-screenshot-skip>
      <circle cx={cx} cy={y} r={R * 0.21} fill="#18181b" />
      {/* The shackle, then the body. */}
      <path
        d={`M ${cx - s} ${y} v ${-s * 0.6} a ${s} ${s} 0 0 1 ${2 * s} 0 v ${s * 0.6}`}
        fill="none"
        stroke="#fbbf24"
        strokeWidth={R * 0.045}
      />
      <rect
        x={cx - s * 1.4}
        y={y - s * 0.1}
        width={s * 2.8}
        height={s * 2}
        rx={s * 0.35}
        fill="#fbbf24"
      />
    </g>
  )
}

/** A combo's outline segments: a dark band under its color. */
function OutlineLines({
  lines,
  color,
}: {
  lines: { x1: number; y1: number; x2: number; y2: number }[]
  color: string
}) {
  return (
    <>
      {lines.map((line, index) => (
        <line
          key={index}
          {...line}
          stroke="#18181b"
          strokeWidth={4.5}
          strokeLinecap="round"
        />
      ))}
      {lines.map((line, index) => (
        <line
          key={`c${index}`}
          {...line}
          stroke={color}
          strokeWidth={2.6}
          strokeLinecap="round"
        />
      ))}
    </>
  )
}

/** The locked slots: drawn once per size change, never interactive. */
const Locked = React.memo(function Locked({ size }: { size: number }) {
  return (
    <g pointerEvents="none" aria-hidden>
      {CENTERS.slice(size).map((_, index) => (
        <polygon
          key={size + index}
          points={CELL_POINTS[size + index]}
          className="fill-none stroke-foreground/10"
          strokeWidth={1}
          strokeDasharray="3 4"
        />
      ))}
    </g>
  )
})

function slotFromEvent(event: React.SyntheticEvent) {
  const element = (event.target as Element).closest("[data-slot]")
  if (!element) return null
  return Number((element as SVGElement).dataset.slot)
}

export interface HiveBoardProps {
  hive: Hive
  /** Open slots, from the bottom row up. */
  size: number
  active: ActiveCombo[]
  /** The selected slots, the last one picked last. */
  selection: readonly number[]
  /** Slots to bring forward, the rest dim (a combo being pointed at). */
  highlight: number[] | null
  preview: Preview | null
  /** A bee or combo is picked and waits for a slot. */
  armed: boolean
  /** Slots whose beequip doesn't count. */
  beequipIssues: ReadonlySet<number>
  /** Slots pinned for the optimizer: a padlock on each. */
  pinned: ReadonlySet<number>
  /** Slots a combo pointed at still needs: tinted red. */
  missing: readonly number[] | null
  onSlotPointerDown: (event: React.PointerEvent, slot: number) => void
  onSlotContextMenu: (event: React.MouseEvent, slot: number) => void
  onSlotClick: (event: React.MouseEvent, slot: number) => void
  onHover: (slot: number | null) => void
  className?: string
}

function HiveBoard({
  hive,
  size,
  active,
  selection,
  highlight,
  preview,
  armed,
  beequipIssues,
  pinned,
  missing,
  onSlotPointerDown,
  onSlotContextMenu,
  onSlotClick,
  onHover,
  className,
}: HiveBoardProps) {
  const lit = React.useMemo(
    () => (highlight ? new Set(highlight) : null),
    [highlight]
  )

  // One outline per combo spot; the same spot found twice draws once. Each
  // sits a little inside its cells, so two combos side by side both show.
  // Where two combos run along the same edge of the same cell, the second
  // goes one ring further in, so both stay visible; an edge no other combo
  // takes keeps the outer ring, so a combo only steps in where it must.
  // Bigger combos claim the outer ring first.
  const outlines = React.useMemo(() => {
    const seen = new Set<string>()
    const spots = active
      .filter((entry) => {
        const key = `${entry.combo.id}:${[...entry.slots].sort((a, b) => a - b).join(",")}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      .sort((a, b) => b.slots.length - a.slots.length)
    // How many combos already run along each cell edge, by "slot:edge".
    const along = new Map<string, number>()
    const rings = spots.map((entry) => {
      const inSpot = new Set(
        entry.slots.map((slot) => `${CENTERS[slot].c},${CENTERS[slot].up}`)
      )
      const ring = new Map<string, number>()
      for (const slot of entry.slots) {
        const { c, up } = CENTERS[slot]
        EDGES.forEach((edge, side) => {
          if (inSpot.has(`${c + edge.dc},${up + edge.du}`)) return
          const key = `${slot}:${side}`
          const count = along.get(key) ?? 0
          ring.set(key, Math.min(count, MAX_RING))
          along.set(key, count + 1)
        })
      }
      return ring
    })
    // A bee in two combos or more gets two lines along its edges: those
    // parts are drawn translucent, the rest of each outline stays solid.
    const combosAt = new Map<number, number>()
    for (const entry of spots)
      for (const slot of entry.slots)
        combosAt.set(slot, (combosAt.get(slot) ?? 0) + 1)
    // Smaller combos first, so the outer rings are drawn over their
    // neighbour's dark edge and every color keeps its full width.
    return spots
      .map((entry, index) => {
        const cells = entry.slots.map((slot) => CENTERS[slot])
        const inset = (cell: number, side: number) =>
          OUTLINE_INSET +
          (rings[index].get(`${entry.slots[cell]}:${side}`) ?? 0) * RING_STEP
        const shared = (cell: number) =>
          (combosAt.get(entry.slots[cell]) ?? 0) > 1
        return {
          key: `${entry.combo.id}:${entry.slots.join(",")}`,
          color: entry.combo.color,
          solid: clusterOutline(cells, R, inset, (cell) => !shared(cell)),
          shared: clusterOutline(cells, R, inset, shared),
        }
      })
      .reverse()
  }, [active])

  const { ghosts, valid, previewOutline } = React.useMemo(() => {
    const ghosts = new Map<number, HiveBee>()
    if (!preview) return { ghosts, valid: true, previewOutline: null }
    if (preview.kind === "bee") {
      ghosts.set(preview.slot, preview.bee)
      return { ghosts, valid: true, previewOutline: null }
    }
    const valid = preview.slots.every((slot) => slot !== null)
    preview.slots.forEach((slot, index) => {
      if (slot !== null) ghosts.set(slot, preview.bees[index])
    })
    return {
      ghosts,
      valid,
      previewOutline: valid
        ? clusterOutline(
            (preview.slots as number[]).map((slot) => CENTERS[slot]),
            R
          )
        : null,
    }
  }, [preview])

  return (
    <svg
      viewBox={`0 0 ${WIDTH.toFixed(1)} ${HEIGHT.toFixed(1)}`}
      className={cn("block w-full touch-none select-none", className)}
      role="grid"
      aria-label="Hive"
      onPointerDown={(event) => {
        const slot = slotFromEvent(event)
        if (slot !== null) onSlotPointerDown(event, slot)
      }}
      onClick={(event) => {
        const slot = slotFromEvent(event)
        if (slot !== null) onSlotClick(event, slot)
      }}
      onContextMenu={(event) => {
        const slot = slotFromEvent(event)
        if (slot === null) return
        event.preventDefault()
        onSlotContextMenu(event, slot)
      }}
      onPointerOver={(event) => onHover(slotFromEvent(event))}
      onPointerLeave={() => onHover(null)}
    >
      <Locked size={size} />
      {CENTERS.slice(0, size).map((_, slot) => (
        <Slot
          key={slot}
          slot={slot}
          bee={hive[slot]}
          ghost={ghosts.get(slot)}
          invalid={!valid && ghosts.has(slot)}
          dim={lit !== null && !lit.has(slot)}
          clickable={armed || hive[slot] !== null}
        />
      ))}

      {/* Combo outlines: a dark band under the combo's color, so a white
          combo still reads on a white bee. */}
      <g pointerEvents="none">
        {outlines.map((outline) => (
          <g key={outline.key}>
            <OutlineLines lines={outline.solid} color={outline.color} />
            {/* Translucent as a group, so corners where two segments
                overlap don't come out darker. */}
            <g opacity={0.5}>
              <OutlineLines lines={outline.shared} color={outline.color} />
            </g>
          </g>
        ))}
        {CENTERS.slice(0, size).map((_, slot) => (
          <SlotBadges
            key={slot}
            slot={slot}
            bee={hive[slot]}
            ghost={ghosts.get(slot)}
            invalid={!valid && ghosts.has(slot)}
            dim={lit !== null && !lit.has(slot)}
            beequipBad={beequipIssues.has(slot)}
          />
        ))}
        {previewOutline &&
          preview?.kind === "combo" &&
          previewOutline.map((line, index) => (
            <line
              key={index}
              {...line}
              stroke={preview.combo.color}
              strokeWidth={3}
              strokeDasharray="6 5"
              strokeLinecap="round"
            />
          ))}
        {missing?.map((slot) =>
          slot < size ? (
            <polygon
              key={`miss${slot}`}
              data-screenshot-skip
              points={CELL_POINTS[slot]}
              fill="#ef4444"
              fillOpacity={0.45}
              stroke="#f87171"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          ) : null
        )}
        {[...pinned].map((slot) =>
          slot < size ? <PinBadge key={`pin${slot}`} slot={slot} /> : null
        )}
        {/* Selection: a white ring on a dark band, so it reads over any
            combo outline; with several bees selected each also gets a
            light veil. */}
        {selection.map((slot) =>
          slot < size ? (
            <g key={slot} data-screenshot-skip>
              {selection.length > 1 && (
                <polygon
                  points={CELL_POINTS[slot]}
                  fill="rgba(250,250,250,0.28)"
                />
              )}
              <polygon
                points={RING_POINTS[slot]}
                fill="none"
                stroke="#18181b"
                strokeWidth={6}
                strokeLinejoin="round"
              />
              <polygon
                points={RING_POINTS[slot]}
                fill="none"
                stroke="#fafafa"
                strokeWidth={3}
                strokeLinejoin="round"
              />
            </g>
          ) : null
        )}
      </g>
    </svg>
  )
}

export default React.memo(HiveBoard)
