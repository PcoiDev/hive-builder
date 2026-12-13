// The menu a right click (or a long press) on a hive slot opens: make the bee
// gifted, change its level, open its beequip, copy it, select every bee of
// its kind, remove it. On a slot that is one of several selected, the same
// actions apply to every selected bee. On an empty slot it offers to paste
// what was copied. Opens at the pointer, stays on screen, closes on Escape, a
// click elsewhere or a scroll.

import {
  ClipboardPaste,
  Copy,
  Scissors,
  Crown,
  Gift,
  ListChecks,
  Lock,
  LockOpen,
  Minus,
  MousePointerClick,
  Plus,
  Shirt,
  Trash2,
  X,
} from "lucide-react"
import * as React from "react"
import { createPortal } from "react-dom"

import { cn } from "@/lib/utils"

import { MAX_LEVEL } from "./bees"
import { withLevel } from "./hive"
import type { HiveBee } from "./types"

export interface SlotMenuState {
  slot: number
  x: number
  y: number
}

export interface SlotMenuProps {
  menu: SlotMenuState
  bee: HiveBee | null
  /** Every selected bee, when the slot is one of several selected. */
  group: HiveBee[] | null
  /** How many slots the menu acts on: the selection, or this slot alone. */
  count: number
  /** What is waiting to be pasted ("Basic Bee", "3 bees"), if anything. */
  copied: string | null
  /** Changes the bee, or every selected bee in a group. */
  onEdit: (edit: (bee: HiveBee) => HiveBee) => void
  /** Removes the bee, or every selected bee in a group. */
  onRemove: () => void
  /** Every slot the menu acts on is pinned for the optimizer. */
  pinned: boolean
  /** Pins the slots, or unpins them if they all are. */
  onTogglePin: () => void
  /** Selects every bee of this bee's kind. */
  onSelectSame: () => void
  /** Leaves only this slot selected. */
  onSelectOnly: () => void
  onCopy: () => void
  onCut: () => void
  onPaste: () => void
  onBeequip: () => void
  onClose: () => void
}

function Item({
  icon: Icon,
  children,
  onSelect,
  danger,
  hint,
}: {
  icon: React.ComponentType<{ className?: string }>
  children: React.ReactNode
  onSelect: () => void
  danger?: boolean
  hint?: React.ReactNode
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent",
        danger &&
          "text-rose-600 hover:bg-rose-500/10 focus-visible:bg-rose-500/10 dark:text-rose-400"
      )}
    >
      <Icon className="size-4 shrink-0 opacity-70" />
      <span className="flex-1">{children}</span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </button>
  )
}

export function SlotMenu({
  menu,
  bee,
  group,
  count,
  copied,
  onEdit,
  onRemove,
  pinned,
  onTogglePin,
  onSelectSame,
  onSelectOnly,
  onCopy,
  onCut,
  onPaste,
  onBeequip,
  onClose,
}: SlotMenuProps) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [position, setPosition] = React.useState({ x: menu.x, y: menu.y })

  // Keep the menu on screen, then focus its first item.
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const { width, height } = element.getBoundingClientRect()
    setPosition({
      x: Math.max(8, Math.min(menu.x, window.innerWidth - width - 8)),
      y: Math.max(8, Math.min(menu.y, window.innerHeight - height - 8)),
    })
    element
      .querySelector<HTMLElement>("[role=menuitem]")
      ?.focus({ preventScroll: true })
  }, [menu.x, menu.y])

  React.useEffect(() => {
    const close = (event: Event) => {
      if (ref.current?.contains(event.target as Node)) return
      onClose()
    }
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return
      event.preventDefault()
      const items = [
        ...(ref.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ??
          []),
      ]
      const at = items.indexOf(document.activeElement as HTMLElement)
      const next =
        event.key === "ArrowDown"
          ? (at + 1) % items.length
          : (at - 1 + items.length) % items.length
      items[next]?.focus({ preventScroll: true })
    }
    window.addEventListener("pointerdown", close, true)
    window.addEventListener("scroll", onClose, true)
    window.addEventListener("resize", onClose)
    window.addEventListener("keydown", key)
    return () => {
      window.removeEventListener("pointerdown", close, true)
      window.removeEventListener("scroll", onClose, true)
      window.removeEventListener("resize", onClose)
      window.removeEventListener("keydown", key)
    }
  }, [onClose])

  const act = (action: () => void) => () => {
    action()
    onClose()
  }
  const pasteItem = (where: string) =>
    copied && (
      <Item icon={ClipboardPaste} onSelect={act(onPaste)} hint="Ctrl+V">
        Paste {copied} {where}
      </Item>
    )
  const pinItem = (
    <Item
      icon={pinned ? LockOpen : Lock}
      onSelect={act(onTogglePin)}
      hint="optimizer"
    >
      {pinned ? "Unpin" : "Pin"}
      {count > 1 ? ` ${count} slots` : ""}
    </Item>
  )
  const levels = group?.map((b) => b.level) ?? []
  const low = Math.min(...levels)
  const high = Math.max(...levels)
  const allGifted = group?.every((b) => b.gifted) ?? false

  const stepper = (
    label: React.ReactNode,
    value: React.ReactNode,
    step: (by: number) => void
  ) => (
    <div className="flex items-center gap-1 px-2 py-1 text-sm">
      <span className="flex-1">{label}</span>
      <button
        type="button"
        role="menuitem"
        onClick={() => step(-1)}
        className="flex size-6 items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:bg-accent"
        aria-label="Level down"
      >
        <Minus className="size-3.5" />
      </button>
      <span className="min-w-6 text-center font-semibold tabular-nums">
        {value}
      </span>
      <button
        type="button"
        role="menuitem"
        onClick={() => step(1)}
        className="flex size-6 items-center justify-center rounded-md outline-none hover:bg-accent focus-visible:bg-accent"
        aria-label="Level up"
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  )

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={
        group
          ? `${count} selected slots`
          : bee
            ? `${bee.bee} Bee, slot ${menu.slot + 1}`
            : `Slot ${menu.slot + 1}`
      }
      onContextMenu={(event) => event.preventDefault()}
      style={{ left: position.x, top: position.y }}
      className="fixed z-50 w-56 animate-in rounded-lg bg-popover p-1 text-popover-foreground shadow-lg ring-1 ring-foreground/10 fade-in-0 zoom-in-95"
    >
      <div className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">
        {group
          ? group.length === count
            ? `${count} bees selected`
            : `${count} slots selected · ${group.length} with a bee`
          : bee
            ? `${bee.gifted ? "Gifted " : ""}${bee.bee} Bee · slot ${menu.slot + 1}`
            : `Empty slot ${menu.slot + 1}`}
      </div>
      {group && group.length === 0 ? (
        <>
          {pasteItem(`into the ${count} slots`)}
          {pinItem}
          <Item icon={MousePointerClick} onSelect={act(onSelectOnly)}>
            Select only this slot
          </Item>
        </>
      ) : group ? (
        <>
          <Item
            icon={Gift}
            onSelect={act(() => onEdit((b) => ({ ...b, gifted: !allGifted })))}
            hint={
              allGifted ? "all" : group.some((b) => b.gifted) ? "some" : "none"
            }
          >
            Gifted
          </Item>
          {stepper("Level", low === high ? low : `${low}–${high}`, (by) =>
            onEdit((b) => withLevel(b, b.level + by))
          )}
          <Item
            icon={Crown}
            onSelect={act(() => onEdit((b) => withLevel(b, MAX_LEVEL)))}
          >
            Max level
          </Item>
          {group.some((b) => b.beequip) && (
            <Item
              icon={X}
              onSelect={act(() =>
                onEdit((b) => ({ ...b, beequip: undefined }))
              )}
            >
              Take beequips off
            </Item>
          )}
          <Item icon={Copy} onSelect={act(onCopy)} hint="Ctrl+C">
            Copy {group.length} bees
          </Item>
          <Item icon={Scissors} onSelect={act(onCut)} hint="Ctrl+X">
            Cut {group.length} bees
          </Item>
          {pasteItem("here")}
          {pinItem}
          <Item icon={MousePointerClick} onSelect={act(onSelectOnly)}>
            Select only this bee
          </Item>
          <div className="my-1 h-px bg-border" />
          <Item icon={Trash2} onSelect={act(onRemove)} danger hint="Del">
            Remove {group.length} bees
          </Item>
        </>
      ) : bee ? (
        <>
          <Item
            icon={Gift}
            onSelect={act(() => onEdit((b) => ({ ...b, gifted: !b.gifted })))}
            hint={bee.gifted ? "on" : "off"}
          >
            Gifted
          </Item>
          {stepper("Level", bee.level, (by) =>
            onEdit((b) => withLevel(b, b.level + by))
          )}
          <Item
            icon={Crown}
            onSelect={act(() => onEdit((b) => withLevel(b, MAX_LEVEL)))}
          >
            Max level
          </Item>
          <Item
            icon={Shirt}
            onSelect={act(onBeequip)}
            hint={bee.beequip ? bee.beequip.id : undefined}
          >
            {bee.beequip ? "Edit beequip" : "Add beequip"}
          </Item>
          {bee.beequip && (
            <Item
              icon={X}
              onSelect={act(() =>
                onEdit((b) => ({ ...b, beequip: undefined }))
              )}
            >
              Take beequip off
            </Item>
          )}
          <Item icon={Copy} onSelect={act(onCopy)} hint="Ctrl+C">
            Copy bee
          </Item>
          <Item icon={Scissors} onSelect={act(onCut)} hint="Ctrl+X">
            Cut bee
          </Item>
          {pasteItem("here")}
          {pinItem}
          <Item icon={ListChecks} onSelect={act(onSelectSame)}>
            Select every {bee.bee} Bee
          </Item>
          <div className="my-1 h-px bg-border" />
          <Item icon={Trash2} onSelect={act(onRemove)} danger hint="Del">
            Remove bee
          </Item>
        </>
      ) : (
        <>
          {copied ? (
            pasteItem("here")
          ) : (
            <p className="px-2 pb-1.5 text-xs text-muted-foreground">
              Copy a bee to paste it here.
            </p>
          )}
          {pinItem}
        </>
      )}
    </div>,
    document.body
  )
}
