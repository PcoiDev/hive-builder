// A beequip's or a tool's picture, straight from the wiki, with its initials
// on a tinted tile underneath for when the picture doesn't load.

import * as React from "react"

import { cn } from "@/lib/utils"

import { RARITY_COLORS } from "./draw"

const RARITY_TINT: Record<string, string> = RARITY_COLORS

const initials = (name: string) =>
  name
    .split(/[\s-]+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase()

export function GearImage({
  src,
  name,
  rarity,
  className,
}: {
  src: string | null
  name: string
  rarity?: string
  className?: string
}) {
  const [failed, setFailed] = React.useState(false)
  const tint = rarity ? RARITY_TINT[rarity] : undefined
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-foreground/5 ring-1 ring-foreground/10",
        className
      )}
      style={
        tint
          ? { background: `color-mix(in oklab, ${tint} 18%, transparent)` }
          : undefined
      }
    >
      {src && !failed ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(true)}
          className="size-full object-contain p-0.5"
        />
      ) : (
        <span className="text-[0.65rem] font-semibold text-foreground/70">
          {initials(name)}
        </span>
      )}
    </span>
  )
}
