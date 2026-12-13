// How a bee is drawn: a hexagon in its rarity's color with its face on top,
// a star when gifted, a radiation mark in the mutation's color, its beequip,
// its level.
// Shared by the hive, the bee list and the combo cards, all plain SVG.

import * as React from "react"

import {
  FACE_PAD,
  FACE_SIZE,
  FACE_TINTS,
  hexPoints,
  MUTATION_COLORS,
  radiationPath,
  RARITY_COLORS,
  starPoints,
  wideFaceUrl,
} from "./draw"
import { BEEQUIP_BY_ID } from "./equip"
import { BEE_BY_ID, MUTATION_BY_ID } from "./hive"

// ---------------------------------------------------------------------------
// Faces. The face images are white-on-transparent decals, copied from Roblox
// into /hive-builder/faces; the SVG filters below recolor them (a filter
// keeps working when the hive is drawn into a screenshot, a CSS mask
// wouldn't). The hive draws the padded copies (see scripts/pad-faces.mjs),
// clipped to the colored hexagon, so what runs to a decal's edge reaches the
// hexagon's rim and nothing spills onto the gifted ring or the next cell.

/** The decal's side, as a share of the cell's circumradius. */
const FACE_SCALE = 1.15
/** The face sits this far above the cell's center, same unit. */
const FACE_LIFT = 0.04
/** The padded image's side, same unit. */
const WIDE_SCALE = (FACE_SCALE * (FACE_SIZE + 2 * FACE_PAD)) / FACE_SIZE
/** The colored hexagon's circumradius, same unit, without and with the gifted ring. */
const INNER = { plain: 0.86, gifted: 0.8 }

/**
 * The colored hexagon in the padded image's own box (0 to 1), which works
 * for every cell size: one clip path per ring for the whole page.
 */
function faceClipPoints(inner: number) {
  const cx = 0.5
  const cy = 0.5 + FACE_LIFT / WIDE_SCALE
  const radius = inner / WIDE_SCALE
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i
    return `${(cx + radius * Math.cos(a)).toFixed(4)},${(cy + radius * Math.sin(a)).toFixed(4)}`
  }).join(" ")
}

/** The tint filters and the star's gradient, once for every SVG on the page. */
export function FaceFilters() {
  return (
    <svg
      width="0"
      height="0"
      aria-hidden
      className="absolute"
      data-face-filters
    >
      <defs>
        <linearGradient id="gifted-star" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3a3" />
          <stop offset="0.45" stopColor="#ffd509" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
        {(["plain", "gifted"] as const).map((ring) => (
          <clipPath
            key={ring}
            id={`bee-face-clip-${ring}`}
            clipPathUnits="objectBoundingBox"
          >
            <polygon points={faceClipPoints(INNER[ring])} />
          </clipPath>
        ))}
        {Object.entries(FACE_TINTS).map(([tint, color]) =>
          color ? (
            <filter
              key={tint}
              id={`bee-face-${tint}`}
              colorInterpolationFilters="sRGB"
            >
              <feFlood floodColor={color} result="tint" />
              <feComposite in="tint" in2="SourceAlpha" operator="in" />
            </filter>
          ) : null
        )}
      </defs>
    </svg>
  )
}

export interface BeeHexProps {
  bee: string
  cx: number
  cy: number
  /** Circumradius. */
  r: number
  gifted?: boolean
  level?: number
  /** Mutation id. */
  mutation?: string
  /** Mutation group, when there's no exact mutation (combo cards). */
  mutationGroup?: string | null
  /** Draw the level badge. */
  showLevel?: boolean
  /** The beequip worn, drawn as a badge. */
  beequip?: string
  /** The beequip doesn't count: its badge turns red. */
  beequipBad?: boolean
  opacity?: number
  /**
   * Which part to draw. The hive draws the badges in a layer of their own,
   * above every cell and combo outline, so a neighbour never covers them.
   */
  layer?: "all" | "base" | "badges"
}

export const BeeHex = React.memo(function BeeHex({
  bee,
  cx,
  cy,
  r,
  gifted,
  level,
  mutation,
  mutationGroup,
  showLevel,
  beequip,
  beequipBad,
  opacity,
  layer = "all",
}: BeeHexProps) {
  const info = BEE_BY_ID[bee]
  if (!info) return null
  const tint = FACE_TINTS[info.faceTint]
  const group = mutation ? MUTATION_BY_ID[mutation]?.group : mutationGroup
  const mutationColor = group ? MUTATION_COLORS[group] : undefined
  const size = r * WIDE_SCALE

  // Badges sit inside the hexagon: the star and the beequip in the top
  // corners, the mutation on the left, the level at the bottom.
  const base = (
    <>
      <polygon
        points={hexPoints(cx, cy, r * 0.96)}
        fill={gifted ? "#ffd509" : "#3f3f46"}
      />
      <polygon
        points={hexPoints(cx, cy, r * (gifted ? INNER.gifted : INNER.plain))}
        fill={RARITY_COLORS[info.rarity]}
      />
      <image
        href={wideFaceUrl(bee)}
        x={cx - size / 2}
        y={cy - size / 2 - r * FACE_LIFT}
        width={size}
        height={size}
        filter={tint ? `url(#bee-face-${info.faceTint})` : undefined}
        clipPath={`url(#bee-face-clip-${gifted ? "gifted" : "plain"})`}
        preserveAspectRatio="xMidYMid meet"
      />
    </>
  )
  const badges = (
    <>
      {gifted && (
        <GiftedStar cx={cx + r * 0.36} cy={cy - r * 0.5} r={r * 0.19} />
      )}
      {mutationColor && (
        <g>
          <circle cx={cx - r * 0.62} cy={cy} r={r * 0.2} fill="#18181b" />
          <path
            d={radiationPath(cx - r * 0.62, cy, r * 0.16)}
            fill={mutationColor}
          />
        </g>
      )}
      {beequip && (
        <BeequipBadge
          id={beequip}
          cx={cx - r * 0.4}
          cy={cy - r * 0.5}
          r={r * 0.24}
          bad={beequipBad}
        />
      )}
      {showLevel && level !== undefined && (
        <g>
          <rect
            x={cx - r * 0.3}
            y={cy + r * 0.44}
            width={r * 0.6}
            height={r * 0.34}
            rx={r * 0.1}
            fill="#18181b"
            opacity={0.88}
          />
          <text
            x={cx}
            y={cy + r * 0.615}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={r * 0.27}
            fontWeight={700}
            fill="#fafafa"
          >
            {level}
          </text>
        </g>
      )}
    </>
  )

  return (
    <g opacity={opacity}>
      {layer !== "badges" && base}
      {layer !== "base" && badges}
    </g>
  )
})

/** A plump gold star with a dark rim and a highlight, for gifted bees. */
export function GiftedStar({
  cx,
  cy,
  r,
}: {
  cx: number
  cy: number
  r: number
}) {
  const points = starPoints(cx, cy + r * 0.06, r, r * 0.5)
  return (
    <g>
      <polygon
        points={points}
        fill="#4a3305"
        stroke="#4a3305"
        strokeWidth={r * 0.34}
        strokeLinejoin="round"
      />
      <polygon
        points={points}
        fill="url(#gifted-star)"
        stroke="url(#gifted-star)"
        strokeWidth={r * 0.1}
        strokeLinejoin="round"
      />
      <ellipse
        cx={cx - r * 0.18}
        cy={cy - r * 0.12}
        rx={r * 0.16}
        ry={r * 0.09}
        fill="#fffbe6"
        opacity={0.75}
        transform={`rotate(-30 ${cx - r * 0.18} ${cy - r * 0.12})`}
      />
    </g>
  )
}

/** The gifted star as an inline icon, for buttons and labels. */
export function GiftedStarIcon({
  className,
  label,
}: {
  className?: string
  label?: string
}) {
  return (
    <svg
      viewBox="-10 -10 20 20"
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <GiftedStar cx={0} cy={0} r={8.2} />
    </svg>
  )
}

/** The radiation mark of a mutation, as an inline icon in its color. */
export function MutationIcon({
  group,
  className,
}: {
  group: string
  className?: string
}) {
  return (
    <svg viewBox="-10 -10 20 20" className={className} aria-hidden>
      <circle r={10} fill="#18181b" />
      <path d={radiationPath(0, 0, 8)} fill={MUTATION_COLORS[group]} />
    </svg>
  )
}

function BeequipBadge({
  id,
  cx,
  cy,
  r,
  bad,
}: {
  id: string
  cx: number
  cy: number
  r: number
  bad?: boolean
}) {
  const image = BEEQUIP_BY_ID[id]?.image
  return (
    <g>
      <title>{id}</title>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="#18181b"
        stroke={bad ? "#f43f5e" : "#38bdf8"}
        strokeWidth={r * 0.22}
      />
      {image ? (
        <image
          href={image}
          x={cx - r * 0.8}
          y={cy - r * 0.8}
          width={r * 1.6}
          height={r * 1.6}
          preserveAspectRatio="xMidYMid meet"
          data-remote
        />
      ) : (
        <text
          x={cx}
          y={cy}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={r}
          fontWeight={700}
          fill="#e0f2fe"
        >
          {id[0]}
        </text>
      )}
    </g>
  )
}
