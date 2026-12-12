// The portfolio's footer: the name, which links back to the portfolio, and the
// social icons. They sit in one row while they fit, stacked otherwise.

import { useLayoutEffect, useRef, useState } from "react"

import { cn } from "@/lib/utils"
import { SITE, SOCIAL_LINKS } from "@/site"

/** The least room between the name and the icons before they stack. */
const MIN_GAP = 24

const year = new Date().getFullYear()

export default function Footer({ className }: { className?: string }) {
  const [fits, setFits] = useState(true)

  const rowRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLParagraphElement>(null)
  const iconsRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const row = rowRef.current
    const text = textRef.current
    const icons = iconsRef.current
    if (!row || !text || !icons) return

    function measure() {
      if (!row || !text || !icons) return
      const rowStyle = getComputedStyle(row)
      const available =
        row.clientWidth -
        parseFloat(rowStyle.paddingLeft) -
        parseFloat(rowStyle.paddingRight)
      const needed = text.offsetWidth + icons.offsetWidth + MIN_GAP
      setFits(needed <= available)
    }

    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    return () => observer.disconnect()
  }, [])

  return (
    <footer className="relative text-muted-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-t from-background/60 via-background/60 via-60% to-transparent backdrop-blur-md"
      />
      <div
        className={cn(
          "mx-auto max-w-3xl border-t border-border/40 px-6",
          className
        )}
      >
        <div
          ref={rowRef}
          className={cn(
            "flex py-6",
            fits
              ? "flex-row items-center justify-between gap-4"
              : "flex-col items-center gap-3 text-center"
          )}
        >
          <p ref={textRef} className="text-sm whitespace-nowrap">
            © {year}{" "}
            <a
              href={SITE.url}
              className="font-bold text-foreground hover:underline"
            >
              {SITE.author}
            </a>
            , All rights reserved.
          </p>
          <div ref={iconsRef} className="flex items-center gap-4">
            {SOCIAL_LINKS.map(({ label, url, icon }) => (
              <a
                key={label}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="text-muted-foreground hover:text-foreground"
              >
                <svg
                  role="img"
                  viewBox="0 0 24 24"
                  width={20}
                  height={20}
                  className="fill-current transition"
                >
                  <title>{label}</title>
                  <path d={icon.path} />
                </svg>
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  )
}
