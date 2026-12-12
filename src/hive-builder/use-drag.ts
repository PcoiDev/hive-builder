// Pointer-driven drag and drop, for bees and combos alike. HTML5 drag and
// drop has no touch support and draws its own ghost; this follows the pointer
// itself and asks the page which hive slot is under it (every open slot
// carries a `data-slot`).
//
// Only two things re-render the page: the drag starting or ending, and the
// pointer crossing into another slot. The ghost follows the pointer through a
// ref, written straight to its style, so a drag doesn't redraw the hive and
// both lists on every mouse move.
//
// A mouse drag starts once the pointer has moved a few pixels, so a plain
// click still clicks. On touch a quick swipe scrolls the list as usual and a
// short press picks the item up; from then on scrolling is held off.

import * as React from "react"

export type DragItem =
  | { kind: "bee"; bee: string; from?: number }
  | { kind: "combo"; combo: string; anchor: number }

export interface DragState {
  item: DragItem
  /** The hive slot under the pointer, if any. */
  over: number | null
  /** The pointer when `over` last changed; the ghost moves on its own since. */
  x: number
  y: number
}

const MOUSE_THRESHOLD = 4
const TOUCH_HOLD_MS = 220
const TOUCH_SLOP = 8

export function slotAt(x: number, y: number): number | null {
  const element = document.elementFromPoint(x, y)?.closest("[data-slot]")
  if (!element) return null
  const slot = Number((element as HTMLElement).dataset.slot)
  return Number.isInteger(slot) ? slot : null
}

export const ghostTransform = (x: number, y: number) =>
  `translate(${x}px, ${y}px) translate(-50%, -50%)`

export function useDrag(onDrop: (item: DragItem, slot: number | null) => void) {
  const [drag, setDrag] = React.useState<DragState | null>(null)
  /** Attach to the ghost; its position is kept up to date from here. */
  const ghostRef = React.useRef<HTMLDivElement>(null)
  const onDropRef = React.useRef(onDrop)
  React.useEffect(() => {
    onDropRef.current = onDrop
  })
  const cleanup = React.useRef<(() => void) | null>(null)
  React.useEffect(() => () => cleanup.current?.(), [])

  const start = React.useCallback(
    (event: React.PointerEvent, item: DragItem) => {
      if (event.button !== 0) return
      cleanup.current?.()
      const startX = event.clientX
      const startY = event.clientY
      const pointerId = event.pointerId
      const touch = event.pointerType === "touch"
      let dragging = false
      let over: number | null = null
      let holdTimer: ReturnType<typeof setTimeout> | null = null

      const follow = (x: number, y: number) => {
        if (ghostRef.current)
          ghostRef.current.style.transform = ghostTransform(x, y)
        const next = slotAt(x, y)
        if (next !== over || !dragging) {
          over = next
          dragging = true
          setDrag({ item, over, x, y })
        }
      }
      if (touch)
        holdTimer = setTimeout(() => follow(startX, startY), TOUCH_HOLD_MS)

      const move = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return
        if (!dragging) {
          const moved = Math.hypot(e.clientX - startX, e.clientY - startY)
          if (touch) {
            if (moved > TOUCH_SLOP) stop()
            return
          }
          if (moved < MOUSE_THRESHOLD) return
        }
        follow(e.clientX, e.clientY)
      }
      const up = (e: PointerEvent) => {
        if (e.pointerId !== pointerId) return
        const wasDragging = dragging
        stop()
        if (!wasDragging) return
        // The click that follows the release would select whatever is under
        // the pointer; swallow it.
        window.addEventListener("click", swallow, { capture: true, once: true })
        setTimeout(() => window.removeEventListener("click", swallow, true), 0)
        onDropRef.current(item, slotAt(e.clientX, e.clientY))
      }
      const cancel = (e: PointerEvent) => {
        if (e.pointerId === pointerId) stop()
      }
      // Once a touch drag is on, the page must not scroll under it.
      const holdScroll = (e: TouchEvent) => {
        if (dragging) e.preventDefault()
      }
      const swallow = (e: MouseEvent) => {
        e.stopPropagation()
        e.preventDefault()
      }

      function stop() {
        if (holdTimer) clearTimeout(holdTimer)
        window.removeEventListener("pointermove", move)
        window.removeEventListener("pointerup", up)
        window.removeEventListener("pointercancel", cancel)
        window.removeEventListener("touchmove", holdScroll)
        cleanup.current = null
        if (dragging) setDrag(null)
        dragging = false
      }

      window.addEventListener("pointermove", move)
      window.addEventListener("pointerup", up)
      window.addEventListener("pointercancel", cancel)
      window.addEventListener("touchmove", holdScroll, { passive: false })
      cleanup.current = stop
    },
    []
  )

  return { drag, start, ghostRef }
}
