import {
  Camera,
  Check,
  ClipboardCopy,
  Download,
  FileDown,
  FileUp,
  Link2,
  Redo2,
  ScanSearch,
  Trash2,
  Undo2,
  Wand2,
} from "lucide-react"
import { motion, type Variants } from "motion/react"
import * as React from "react"
import { createPortal } from "react-dom"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useIsomorphicLayoutEffect } from "@/hooks/use-isomorphic-layout-effect"
import { cn } from "@/lib/utils"
import { SITE } from "@/site"

import { AccountPanel } from "./account-panel"
import BeePalette, { type InHive } from "./bee-palette"
import { BeequipDialog } from "./beequip-editor"
import { MAX_LEVEL } from "./bees"
import ComboLibrary from "./combo-library"
import ComboShape from "./combo-shape"
import { ComparePanel, type CompareTarget } from "./compare-panel"
import { cleanAccount, emptyAccount, equippedProblem, overLimit } from "./equip"
import { exportHive, importHive } from "./exchange"
import { GroupPanel } from "./group-panel"
import { BeeHex, FaceFilters, GiftedStarIcon } from "./hex"
import {
  applyCombo,
  beeForCell,
  clampSize,
  COMBO_BY_ID,
  decodeHive,
  emptyHive,
  encodeHive,
  findCombos,
  isEventBee,
  MIN_SLOTS,
  placeCombo,
  setSlot,
  shiftSlot,
  SLOT_COUNT,
  withLevel,
  type NearCombo,
} from "./hive"
import HiveBoard, { type Preview } from "./hive-board"
import { resultSummary } from "./optimize"
import { OptimizePanel } from "./optimize-panel"
import { BeePanel } from "./panels"
import { PRESETS, type Preset } from "./presets"
import { PresetsPanel } from "./presets-panel"
import { ScanDialog } from "./scan-dialog"
import { takeScreenshot, type ScreenshotLayout } from "./screenshot"
import { SlotMenu, type SlotMenuState } from "./slot-menu"
import { hiveStats } from "./stats"
import { StatsPanel } from "./stats-panel"
import type { Account, Combo, Hive, HiveBee } from "./types"
import { ghostTransform, slotAt, useDrag, type DragItem } from "./use-drag"
import { useOptimizer } from "./use-optimizer"

// ---------------------------------------------------------------------------
// Undo: every edit is one step back.

interface History {
  past: Hive[]
  present: Hive
  future: Hive[]
}

const HISTORY_LIMIT = 100

function useHiveHistory(initial: () => Hive) {
  const [history, setHistory] = React.useState<History>(() => ({
    past: [],
    present: initial(),
    future: [],
  }))
  const commit = React.useCallback((edit: (hive: Hive) => Hive) => {
    setHistory((h) => {
      const next = edit(h.present)
      if (next === h.present) return h
      return {
        past: [...h.past, h.present].slice(-HISTORY_LIMIT),
        present: next,
        future: [],
      }
    })
  }, [])
  const undo = React.useCallback(() => {
    setHistory((h) =>
      h.past.length === 0
        ? h
        : {
            past: h.past.slice(0, -1),
            present: h.past[h.past.length - 1],
            future: [h.present, ...h.future],
          }
    )
  }, [])
  const redo = React.useCallback(() => {
    setHistory((h) =>
      h.future.length === 0
        ? h
        : {
            past: [...h.past, h.present],
            present: h.future[0],
            future: h.future.slice(1),
          }
    )
  }, [])
  return { history, commit, undo, redo }
}

// ---------------------------------------------------------------------------
// Saving: the hive lives in the link (?hive=…&slots=…) so the address bar is
// always a share link, and in local storage so it's still there next visit.
// The link wins when both have one. The page renders this island on the
// client only (client:only), so both can be read while the state is created.

const CURRENT_KEY = "hive-builder:current"
const SIZE_KEY = "hive-builder:slots"
const SAVED_KEY = "hive-builder:saved"
const ACCOUNT_KEY = "hive-builder:account"

interface SavedHive {
  name: string
  hive: string
  slots?: number
}

function readStorage(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Private mode or full: the link still carries the hive.
  }
}

function readInitialHive(): Hive {
  const params = new URLSearchParams(window.location.search)
  return (
    decodeHive(params.get("hive") ?? "") ??
    decodeHive(readStorage(CURRENT_KEY) ?? "") ??
    emptyHive()
  )
}

function readInitialSize() {
  const params = new URLSearchParams(window.location.search)
  const fromLink =
    params.get("slots") ?? (params.has("hive") ? null : undefined)
  // A shared hive without a size is a full one; otherwise the last one used.
  if (fromLink === null) return SLOT_COUNT
  return clampSize(Number(fromLink ?? readStorage(SIZE_KEY) ?? SLOT_COUNT))
}

function readAccount(): Account {
  try {
    return cleanAccount(JSON.parse(readStorage(ACCOUNT_KEY) ?? "null"))
  } catch {
    return emptyAccount()
  }
}

/** Hands the browser a file to save. */
function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const fileName = (name: string, extension: string) =>
  `${(name.trim() || "hive").replace(/[^\w-]+/g, "-").toLowerCase()}-${new Date().toISOString().slice(0, 10)}.${extension}`

function readSaved(): SavedHive[] {
  try {
    const parsed = JSON.parse(readStorage(SAVED_KEY) ?? "[]")
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

/**
 * A handler that always sees the latest render but never changes identity,
 * so passing it down doesn't redraw the memoized lists and hive.
 */
function useStable<A extends unknown[], R>(handler: (...args: A) => R) {
  const ref = React.useRef(handler)
  useIsomorphicLayoutEffect(() => {
    ref.current = handler
  })
  return React.useCallback((...args: A) => ref.current(...args), [])
}

// ---------------------------------------------------------------------------

const container: Variants = {
  hidden: {},
  visible: { transition: { staggerChildren: 0.08 } },
}

const item: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] },
  },
}

type Armed = { kind: "bee"; bee: string } | { kind: "combo"; combo: string }

/** Copied bees and the slots they came from, in slot order. */
interface Clip {
  slots: number[]
  bees: HiveBee[]
}

const NO_SLOTS: number[] = []

export default function HiveBuilder() {
  return (
    <>
      <FaceFilters />
      <Builder />
    </>
  )
}

function Builder() {
  const { history, commit, undo, redo } = useHiveHistory(readInitialHive)
  // Bees on slots past the hive's size stay in the history, hidden, so
  // shrinking the hive and growing it back loses nothing.
  const [size, setSize] = React.useState(readInitialSize)
  const hive = React.useMemo(
    () =>
      size >= SLOT_COUNT
        ? history.present
        : history.present.map((bee, slot) => (slot < size ? bee : null)),
    [history.present, size]
  )

  // Bees picked from the list start with these.
  const [defaults, setDefaults] = React.useState({ gifted: false, level: 1 })
  // The selected slots, in the order they were picked; the last one is the
  // bee the panel shows when only one is selected.
  const [selection, setSelection] = React.useState<number[]>([])
  const selected = selection.length > 0 ? selection[selection.length - 1] : null
  const select = React.useCallback(
    (slot: number | null) => setSelection(slot === null ? [] : [slot]),
    []
  )
  const deselect = React.useCallback(
    (drop: (slot: number) => boolean) =>
      setSelection((current) => {
        const next = current.filter((slot) => !drop(slot))
        return next.length === current.length ? current : next
      }),
    []
  )
  const [armed, setArmed] = React.useState<Armed | null>(null)
  const [hoverSlot, setHoverSlot] = React.useState<number | null>(null)
  const [highlight, setHighlight] = React.useState<number[] | null>(null)
  // With a combo that's almost done pointed at: the slots it still needs,
  // tinted red on the hive. Only shown along with `highlight`.
  const [missing, setMissing] = React.useState<number[] | null>(null)
  const [leftTab, setLeftTab] = React.useState<"bees" | "combos" | "presets">(
    "bees"
  )
  const [rightTab, setRightTab] = React.useState<
    "bee" | "stats" | "account" | "optimize"
  >("stats")
  const [account, setAccount] = React.useState<Account>(readAccount)
  const [menu, setMenu] = React.useState<SlotMenuState | null>(null)
  /** The slot whose beequip dialog is open. */
  const [beequipSlot, setBeequipSlot] = React.useState<number | null>(null)
  const [scanning, setScanning] = React.useState(false)
  const [clipboard, setClipboard] = React.useState<Clip | null>(null)
  // Slots pinned from the slot menu: the optimizer leaves them as they are.
  // A pin belongs to the slot, not the bee, so moving a bee leaves it behind.
  const [pinned, setPinned] = React.useState<ReadonlySet<number>>(
    () => new Set()
  )
  const togglePin = (slots: readonly number[]) =>
    setPinned((current) => {
      const next = new Set(current)
      const all = slots.every((slot) => current.has(slot))
      for (const slot of slots) {
        if (all) next.delete(slot)
        else next.add(slot)
      }
      return next
    })
  // The slot under the pointer, for pasting where the pointer is. A ref, so
  // moving over the hive doesn't re-render it.
  const hoverRef = React.useRef<number | null>(null)
  const [shot, setShot] = React.useState<{ blob: Blob; url: string } | null>(
    null
  )
  const [shooting, setShooting] = React.useState(false)
  const [shotLayout, setShotLayout] = React.useState<ScreenshotLayout>("stats")
  const boardRef = React.useRef<HTMLDivElement>(null)
  const importRef = React.useRef<HTMLInputElement>(null)
  const [notice, setNotice] = React.useState<string | null>(null)
  const [comboQuery, setComboQuery] = React.useState("")
  const [saved, setSaved] = React.useState<SavedHive[]>(readSaved)
  const [saveName, setSaveName] = React.useState("")
  const [copied, setCopied] = React.useState(false)

  const code = React.useMemo(() => encodeHive(hive), [hive])
  React.useEffect(() => {
    writeStorage(CURRENT_KEY, code)
    writeStorage(SIZE_KEY, String(size))
    const url = new URL(window.location.href)
    if (code) url.searchParams.set("hive", code)
    else url.searchParams.delete("hive")
    if (size < SLOT_COUNT) url.searchParams.set("slots", String(size))
    else url.searchParams.delete("slots")
    window.history.replaceState(window.history.state, "", url)
  }, [code, size])

  React.useEffect(() => {
    writeStorage(ACCOUNT_KEY, JSON.stringify(account))
  }, [account])

  React.useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 2600)
    return () => clearTimeout(timer)
  }, [notice])

  const { active, near } = React.useMemo(
    () => findCombos(hive, size),
    [hive, size]
  )
  const uniqueActive = React.useMemo(
    () => [
      ...new Map(active.map((entry) => [entry.combo.id, entry.combo])).values(),
    ],
    [active]
  )
  const stats = React.useMemo(
    () => hiveStats(hive, uniqueActive, account),
    [hive, uniqueActive, account]
  )
  // Slots whose beequip doesn't count: the wrong bee, or one too many.
  const beequipIssues = React.useMemo(() => {
    const over = overLimit(hive)
    return new Set(
      hive.flatMap((bee, slot) =>
        bee && equippedProblem(bee, over) ? [slot] : []
      )
    )
  }, [hive])
  const activeIds = React.useMemo(
    () => new Set(uniqueActive.map((c) => c.id)),
    [uniqueActive]
  )
  const inHive = React.useMemo(() => {
    const map = new Map<string, InHive>()
    for (const bee of hive) {
      if (!bee) continue
      const entry = map.get(bee.bee) ?? { count: 0, gifted: false }
      entry.count++
      entry.gifted ||= bee.gifted
      map.set(bee.bee, entry)
    }
    return map
  }, [hive])

  // The optimizer. Its result shows on the hive until it's applied or
  // dropped; any edit to the hive, its size or the account drops it, since
  // it was worked out for the hive as it was.
  const optimizer = useOptimizer(defaults)
  const resetOptimizer = optimizer.reset
  React.useEffect(() => {
    resetOptimizer()
  }, [history.present, size, account, resetOptimizer])
  const optimized =
    optimizer.state.status === "done"
      ? (optimizer.state.outcome.proposals[optimizer.state.picked] ?? null)
      : null
  const optimizedGoal =
    optimizer.state.status === "done" ? optimizer.state.settings.goal : "combos"
  const shownHive = optimized ? optimized.hive : hive

  // What the stats tab can compare the hive with: the optimizer's proposal
  // while it's shown, the saved hives and the presets.
  const [compareId, setCompareId] = React.useState<string | null>(null)
  const compareTargets = React.useMemo(() => {
    const targets: CompareTarget[] = []
    if (optimized)
      targets.push({
        id: "proposal",
        label: "Optimizer proposal",
        group: "Optimizer",
        hive: optimized.hive,
        size,
      })
    for (const entry of saved) {
      const decoded = decodeHive(entry.hive)
      if (decoded)
        targets.push({
          id: `saved:${entry.name}`,
          label: entry.name,
          group: "Saved hives",
          hive: decoded,
          size: clampSize(entry.slots ?? SLOT_COUNT),
        })
    }
    for (const preset of PRESETS)
      targets.push({
        id: `preset:${preset.id}`,
        label: preset.name,
        group: "Presets",
        hive: preset.hive,
        size: preset.size,
      })
    return targets
  }, [optimized, saved, size])
  const shownActive = React.useMemo(
    () => (optimized ? findCombos(optimized.hive, size).active : active),
    [optimized, active, size]
  )

  // -------------------------------------------------------------------------
  // Handlers. They see the latest state but keep their identity (useStable),
  // so the memoized lists and the hive don't redraw when something else does.

  const newBee = useStable((id: string): HiveBee => ({
    bee: id,
    gifted: defaults.gifted,
    level: defaults.level,
  }))

  const dropCombo = useStable((combo: Combo, anchor: number, slot: number) => {
    const slots = placeCombo(combo, anchor, slot, size)
    if (slots.some((s) => s === null)) {
      setNotice(`${combo.name} doesn't fit there, it would hang off the hive.`)
      return false
    }
    commit((h) => applyCombo(h, combo, slots as number[], defaults))
    setNotice(`${combo.name} placed.`)
    setRightTab("stats")
    return true
  })

  const onDrop = useStable((dragged: DragItem, slot: number | null) => {
    if (dragged.kind === "combo") {
      if (slot !== null)
        dropCombo(COMBO_BY_ID[dragged.combo], dragged.anchor, slot)
      return
    }
    if (dragged.from !== undefined) {
      const from = dragged.from
      // Dropped off the hive: the bee goes.
      if (slot === null) {
        commit((h) => setSlot(h, from, null))
        deselect((current) => current === from)
        return
      }
      if (slot === from) return
      commit((h) => {
        const next = h.slice()
        next[slot] = h[from]
        next[from] = h[slot]
        return next
      })
      select(slot)
      return
    }
    if (slot === null) return
    commit((h) => setSlot(h, slot, newBee(dragged.bee)))
    select(slot)
  })

  const { drag, start, ghostRef } = useDrag(onDrop)

  const withModifier = (event: React.MouseEvent) =>
    event.shiftKey || event.ctrlKey || event.metaKey

  const onSlotClick = useStable((event: React.MouseEvent, slot: number) => {
    if (armed?.kind === "bee") {
      commit((h) => setSlot(h, slot, newBee(armed.bee)))
      select(slot)
      return
    }
    if (armed?.kind === "combo") {
      if (dropCombo(COMBO_BY_ID[armed.combo], 0, slot)) setArmed(null)
      return
    }
    // Shift + click was already handled when the button went down.
    if (withModifier(event)) return
    select(slot)
    setRightTab("bee")
  })

  /**
   * Shift (or Ctrl) + press on a slot adds it to the selection, or takes it
   * out if it was in; keep the button down and sweep to do the same to every
   * slot the pointer crosses. Empty slots count, so bees can be pasted into
   * them.
   */
  const startSweep = (event: React.PointerEvent, slot: number) => {
    event.preventDefault()
    const adding = !selection.includes(slot)
    const seen = new Set<number>()
    const touch = (at: number | null) => {
      if (at === null || at >= size || seen.has(at)) return
      seen.add(at)
      setSelection((current) =>
        adding
          ? current.includes(at)
            ? current
            : [...current, at]
          : current.filter((other) => other !== at)
      )
    }
    touch(slot)
    const move = (e: PointerEvent) => {
      // A release we never heard about (outside the window, say) ends the
      // sweep too, so plain hovering can't keep adding slots.
      if (e.buttons === 0) return stop()
      touch(slotAt(e.clientX, e.clientY))
    }
    const stop = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", stop)
      window.removeEventListener("pointercancel", stop)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", stop)
    window.addEventListener("pointercancel", stop)
    setRightTab("bee")
  }

  const onSlotPointerDown = useStable(
    (event: React.PointerEvent, slot: number) => {
      if (armed) return
      if (event.button === 0 && withModifier(event)) {
        startSweep(event, slot)
        return
      }
      const bee = hive[slot]
      if (!bee) return
      start(event, { kind: "bee", bee: bee.bee, from: slot })
    }
  )

  // Hovering the hive only matters while a pick waits for a slot.
  const onHover = useStable((slot: number | null) => {
    hoverRef.current = slot
    if (armed) setHoverSlot(slot)
  })

  const onBeePointerDown = useStable((event: React.PointerEvent, bee: string) =>
    start(event, { kind: "bee", bee })
  )
  const onArmBee = useStable((bee: string) =>
    setArmed((current) =>
      current?.kind === "bee" && current.bee === bee
        ? null
        : { kind: "bee", bee }
    )
  )

  const onComboPointerDown = useStable(
    (event: React.PointerEvent, combo: Combo) => {
      const cell = (event.target as Element).closest("[data-combo-cell]")
      const anchor = cell ? Number((cell as HTMLElement).dataset.comboCell) : 0
      start(event, { kind: "combo", combo: combo.id, anchor })
    }
  )
  const onArmCombo = useStable((combo: Combo) =>
    setArmed((current) =>
      current?.kind === "combo" && current.combo === combo.id
        ? null
        : { kind: "combo", combo: combo.id }
    )
  )
  // Pointing at a combo in the list lights it up in the hive: where it is,
  // or where it's close to being.
  const onHighlightCombo = useStable((combo: Combo | null) => {
    const slots = combo
      ? active
          .filter((entry) => entry.combo.id === combo.id)
          .flatMap((entry) => entry.slots)
      : []
    const close = combo && near.find((entry) => entry.combo.id === combo.id)
    const almost = slots.length === 0 && close
    if (almost) slots.push(...close.slots)
    setHighlight(slots.length > 0 ? slots : null)
    setMissing(almost ? close.missing.map((index) => close.slots[index]) : null)
  })

  const completeNear = useStable((entry: NearCombo) => {
    commit((h) =>
      entry.missing.reduce((next, index) => {
        const slot = entry.slots[index]
        const cell = entry.combo.slots[index]
        return setSlot(
          next,
          slot,
          beeForCell(next[slot], cell, entry.combo, defaults)
        )
      }, h)
    )
    setNotice(`${entry.combo.name} completed.`)
  })

  const onChangeSelected = useStable((bee: HiveBee) => {
    if (selected !== null) commit((h) => setSlot(h, selected, bee))
  })
  const onRemoveSelected = useStable(() => {
    if (selected !== null) commit((h) => setSlot(h, selected, null))
  })
  const onCloseSelected = useStable(() => select(null))
  const onOpenBeequip = useStable(() => setBeequipSlot(selected))
  const onSelectSlot = useStable((slot: number) => {
    select(slot)
    setRightTab("bee")
  })

  // Changes to several bees at once: one undo step for all of them.
  const editSlots = useStable(
    (slots: readonly number[], edit: (bee: HiveBee) => HiveBee) =>
      commit((h) => {
        const next = h.slice()
        let changed = false
        for (const slot of slots) {
          const bee = next[slot]
          if (!bee) continue
          next[slot] = edit(bee)
          changed = true
        }
        return changed ? next : h
      })
  )
  const removeSlots = useStable((slots: readonly number[]) => {
    commit((h) => {
      if (slots.every((slot) => !h[slot])) return h
      const next = h.slice()
      for (const slot of slots) next[slot] = null
      return next
    })
    deselect((slot) => slots.includes(slot))
  })
  const onEditGroup = useStable((edit: (bee: HiveBee) => HiveBee) =>
    editSlots(selection, edit)
  )
  const onRemoveGroup = useStable(() => removeSlots(selection))
  const selectAll = useStable(() => {
    setSelection(
      hive.flatMap((bee, slot) => (bee && slot < size ? [slot] : []))
    )
    setRightTab("bee")
  })

  // Copy, cut and paste. Several bees paste in the shape they were copied
  // in; one bee pastes into every slot it is given.
  const copySlots = useStable((slots: readonly number[]) => {
    const picked = slots
      .filter((slot) => slot < size && hive[slot])
      .sort((a, b) => a - b)
    if (picked.length === 0) return false
    setClipboard({
      slots: picked,
      bees: picked.map((slot) => ({ ...hive[slot]! })),
    })
    setNotice(
      picked.length === 1
        ? `${hive[picked[0]]!.bee} Bee copied.`
        : `${picked.length} bees copied.`
    )
    return true
  })
  const cutSlots = useStable((slots: readonly number[]) => {
    const count = slots.filter((slot) => slot < size && hive[slot]).length
    if (!copySlots(slots)) return
    removeSlots(slots)
    setNotice(count === 1 ? "Bee cut." : `${count} bees cut.`)
  })
  /**
   * Pastes the clipboard. One copied bee goes into each of `fill`; several
   * go in their copied shape with the first of them on `anchor` (or where
   * they came from, without one).
   */
  const pasteClip = useStable(
    (anchor: number | null, fill: readonly number[]) => {
      if (!clipboard) return
      const placements: [number, HiveBee][] = []
      let lost = 0
      if (clipboard.bees.length === 1 && fill.length > 0) {
        for (const slot of fill)
          if (slot < size) placements.push([slot, clipboard.bees[0]])
      } else {
        const from = clipboard.slots[0]
        const to = anchor ?? from
        clipboard.slots.forEach((slot, index) => {
          const placed = shiftSlot(slot, from, to, size)
          if (placed === null) lost++
          else placements.push([placed, clipboard.bees[index]])
        })
      }
      if (placements.length === 0) {
        setNotice("The copied bees don't fit there.")
        return
      }
      commit((h) =>
        placements.reduce(
          (next, [slot, bee]) => setSlot(next, slot, { ...bee }),
          h
        )
      )
      setSelection(placements.map(([slot]) => slot))
      setNotice(
        `Pasted ${placements.length === 1 ? "1 bee" : `${placements.length} bees`}.` +
          (lost > 0 ? ` ${lost} fell off the hive.` : "")
      )
    }
  )

  // The right-click menu. A long press that already started a drag doesn't
  // open it too.
  const onSlotContextMenu = useStable(
    (event: React.MouseEvent, slot: number) => {
      if (drag) return
      setMenu({ slot, x: event.clientX, y: event.clientY })
    }
  )
  const closeMenu = useStable(() => setMenu(null))

  const runOptimizer = useStable(() => {
    setHighlight(null)
    optimizer.run(hive, size, account, selection, pinned)
  })
  const applyOptimized = useStable(() => {
    if (!optimized) return
    commit((h) => {
      const next = h.slice()
      for (let slot = 0; slot < size; slot++) next[slot] = optimized.hive[slot]
      // An event bee is one of a kind: one the result uses can't also wait
      // in a hidden slot past the hive's size.
      const used = new Set(
        next
          .slice(0, size)
          .flatMap((bee) => (bee && isEventBee(bee.bee) ? [bee.bee] : []))
      )
      for (let slot = size; slot < SLOT_COUNT; slot++)
        if (next[slot] && used.has(next[slot]!.bee)) next[slot] = null
      return next
    })
    select(null)
    setNotice(
      `Optimized: ${optimized.after.combos} combo${optimized.after.combos === 1 ? "" : "s"}.`
    )
  })
  const onFilterCombos = useStable((query: string) => {
    setComboQuery(query)
    setLeftTab("combos")
  })
  // A combo named in the bee tab: the combos with that bee, scrolled to it.
  const [comboFocus, setComboFocus] = React.useState<{
    id: string
    at: number
  } | null>(null)
  const onShowCombo = useStable((id: string) => {
    const bee = selected === null ? null : hive[selected]
    if (bee) setComboQuery(bee.bee)
    setLeftTab("combos")
    setComboFocus({ id, at: Date.now() })
  })
  // Done once it has been shown: reopening the tab later shouldn't jump.
  React.useEffect(() => {
    if (!comboFocus) return
    const timer = setTimeout(() => setComboFocus(null), 2000)
    return () => clearTimeout(timer)
  }, [comboFocus])

  // -------------------------------------------------------------------------
  // What a drag (or an armed pick hovering the hive) would do

  const dragItem = drag?.item ?? null
  const target = drag ? drag.over : armed ? hoverSlot : null
  const preview = React.useMemo((): Preview | null => {
    const pending: DragItem | null =
      dragItem ??
      (armed?.kind === "bee"
        ? { kind: "bee", bee: armed.bee }
        : armed?.kind === "combo"
          ? { kind: "combo", combo: armed.combo, anchor: 0 }
          : null)
    if (!pending || target === null) return null
    if (pending.kind === "bee") {
      const bee =
        pending.from !== undefined
          ? hive[pending.from]
          : { bee: pending.bee, ...defaults }
      return bee && pending.from !== target
        ? { kind: "bee", slot: target, bee }
        : null
    }
    const combo = COMBO_BY_ID[pending.combo]
    const slots = placeCombo(combo, pending.anchor, target, size)
    return {
      kind: "combo",
      combo,
      slots,
      bees: combo.slots.map((cell, index) =>
        beeForCell(
          slots[index] === null ? null : hive[slots[index]!],
          cell,
          combo,
          defaults
        )
      ),
    }
  }, [dragItem, armed, target, hive, defaults, size])

  // -------------------------------------------------------------------------
  // Keys: undo/redo, delete the selected bee, Escape to let go.

  const onKey = useStable((event: KeyboardEvent) => {
    const el = event.target instanceof Element ? event.target : null
    if (el?.closest("input, textarea, select, [contenteditable=true]")) return
    // Keys go to an open dialog or menu, not the hive under it: Escape
    // closing the menu mustn't also clear the selection.
    if (menu || el?.closest("[role=dialog], [role=menu]")) return
    const mod = event.metaKey || event.ctrlKey
    const key = event.key.toLowerCase()
    if (mod && key === "z") {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
    } else if (mod && key === "y") {
      event.preventDefault()
      redo()
    } else if (mod && (key === "c" || key === "x" || key === "v")) {
      // Copying text the user selected on the page stays the browser's job.
      const text = window.getSelection()
      if (key !== "v" && text && !text.isCollapsed) return
      const hovered = hoverRef.current
      if (key === "v") {
        if (!clipboard) return
        event.preventDefault()
        // Under the pointer, unless the pointer is on the selection (or off
        // the hive): then into the selection.
        const onSelection =
          hovered === null || selection.includes(hovered) ? selection : null
        pasteClip(
          hovered ?? (selection.length > 0 ? Math.min(...selection) : null),
          onSelection ?? [hovered!]
        )
        return
      }
      const slots =
        selection.length > 0 ? selection : hovered !== null ? [hovered] : []
      if (slots.length === 0) return
      event.preventDefault()
      if (key === "c") copySlots(slots)
      else cutSlots(slots)
    } else if (mod && key === "a" && stats.count > 0) {
      event.preventDefault()
      selectAll()
    } else if (
      (event.key === "Delete" || event.key === "Backspace") &&
      selection.length > 0
    ) {
      event.preventDefault()
      removeSlots(selection)
    } else if (event.key === "Escape") {
      setArmed(null)
      select(null)
    }
  })
  React.useEffect(() => {
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [onKey])

  // -------------------------------------------------------------------------
  // Toolbar

  const allGifted = stats.count > 0 && stats.gifted === stats.count
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      setNotice("Couldn't copy, copy the address bar instead.")
    }
  }
  const saveHive = () => {
    const name = saveName.trim() || `Hive ${saved.length + 1}`
    const next = [
      ...saved.filter((entry) => entry.name !== name),
      { name, hive: code, slots: size },
    ]
    setSaved(next)
    writeStorage(SAVED_KEY, JSON.stringify(next))
    setSaveName("")
    setNotice(`Saved as ${name}.`)
  }
  const deleteSaved = (name: string) => {
    const next = saved.filter((entry) => entry.name !== name)
    setSaved(next)
    writeStorage(SAVED_KEY, JSON.stringify(next))
  }
  const screenshot = async (layout: ScreenshotLayout = shotLayout) => {
    const svg = boardRef.current?.querySelector("svg")
    if (!svg) return
    setShooting(true)
    setShotLayout(layout)
    setHighlight(null)
    try {
      const blob = await takeScreenshot({
        svg,
        stats,
        size,
        combos: uniqueActive,
        title: saveName.trim() || "My hive",
        layout,
      })
      // A new layout replaces the picture shown.
      setShot((old) => {
        if (old) URL.revokeObjectURL(old.url)
        return { blob, url: URL.createObjectURL(blob) }
      })
    } catch {
      setNotice("Couldn't take the screenshot.")
    } finally {
      setShooting(false)
    }
  }
  const closeShot = () => {
    if (shot) URL.revokeObjectURL(shot.url)
    setShot(null)
  }
  const copyShot = async () => {
    if (!shot) return
    try {
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": shot.blob }),
      ])
      setNotice("Screenshot copied.")
      closeShot()
    } catch {
      setNotice("Couldn't copy the image, download it instead.")
    }
  }
  const openImport = () => importRef.current?.click()
  const exportJson = () => {
    const file = exportHive(history.present, size, account)
    download(
      new Blob([JSON.stringify(file, null, 2)], { type: "application/json" }),
      fileName(saveName, "json")
    )
    setNotice("Hive exported.")
  }
  const importJson = async (file: File) => {
    try {
      const loaded = importHive(await file.text())
      commit(() => loaded.hive)
      setSize(loaded.size)
      setAccount(loaded.account)
      select(null)
      setNotice(`Imported ${file.name}.`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Couldn't read it.")
    }
  }
  const importScan = (scanned: Hive, scannedSize: number) => {
    commit(() => scanned)
    setSize(scannedSize)
    select(null)
    setScanning(false)
    const count = scanned.filter(Boolean).length
    setNotice(
      `Read ${count} bee${count === 1 ? "" : "s"} from the screenshot. Ctrl + Z undoes it.`
    )
  }
  const loadPreset = (preset: Preset) => {
    commit(() => preset.hive.map((bee) => (bee ? { ...bee } : null)))
    setSize(preset.size)
    select(null)
    setNotice(`Loaded ${preset.name} by ${preset.author}. Ctrl + Z undoes it.`)
  }
  const changeSize = (next: number) => {
    setSize(clampSize(next))
    deselect((slot) => slot >= next)
  }

  const selectedBee = selected === null ? null : hive[selected]
  // What the right-click menu acts on: the whole selection when the slot is
  // part of it, else that slot alone.
  const menuSlots =
    menu && selection.length > 1 && selection.includes(menu.slot)
      ? selection
      : menu
        ? [menu.slot]
        : NO_SLOTS

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={container}
      className="flex flex-col gap-4"
    >
      {/* Bees, combos and presets hug the left edge, the bee and hive stats
          the right one, and the hive takes the room in between. On wide
          screens the side columns are exactly as tall as the hive's card:
          their content is laid over the cell, so it can't stretch the row,
          and scrolls inside. */}
      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)_23rem] xl:grid-cols-[22rem_minmax(0,1fr)_27rem] 2xl:grid-cols-[28rem_minmax(0,1fr)_31rem]">
        {/* Bees and combos to place */}
        <motion.div variants={item} className="lg:relative">
          <div className="flex flex-col gap-4 lg:absolute lg:inset-0">
            <div className="@container flex flex-col rounded-2xl border border-border/70 bg-card p-4 shadow-sm lg:min-h-0 lg:flex-1">
              <Tabs
                value={leftTab}
                onValueChange={(value) => setLeftTab(value as typeof leftTab)}
                className="gap-3 lg:min-h-0 lg:flex-1"
              >
                <TabsList className="w-full">
                  <TabsTrigger value="bees">Bees</TabsTrigger>
                  <TabsTrigger value="combos">
                    Combos
                    {uniqueActive.length > 0 && (
                      <span className="rounded-full bg-emerald-500/15 px-1.5 text-[0.65rem] text-emerald-600 tabular-nums dark:text-emerald-400">
                        {uniqueActive.length}
                      </span>
                    )}
                  </TabsTrigger>
                  <TabsTrigger value="presets">Presets</TabsTrigger>
                </TabsList>
                <TabsContent value="bees" className="lg:min-h-0">
                  <BeePalette
                    defaults={defaults}
                    onDefaultsChange={setDefaults}
                    inHive={inHive}
                    armed={armed?.kind === "bee" ? armed.bee : null}
                    onPointerDown={onBeePointerDown}
                    onArm={onArmBee}
                  />
                </TabsContent>
                <TabsContent value="combos" className="lg:min-h-0">
                  <ComboLibrary
                    query={comboQuery}
                    onQueryChange={setComboQuery}
                    activeIds={activeIds}
                    near={near}
                    armed={armed?.kind === "combo" ? armed.combo : null}
                    onPointerDown={onComboPointerDown}
                    onArm={onArmCombo}
                    onHighlight={onHighlightCombo}
                    onComplete={completeNear}
                    focus={comboFocus}
                  />
                </TabsContent>
                <TabsContent value="presets" className="lg:min-h-0">
                  <PresetsPanel onLoad={loadPreset} />
                </TabsContent>
              </Tabs>
            </div>

            <div className="flex shrink-0 flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
              <div className="flex flex-col gap-0.5">
                <h2 className="text-sm font-medium">Saved hives</h2>
                <p className="text-xs text-muted-foreground">
                  Kept on this device.
                </p>
              </div>
              <form
                className="flex gap-2"
                onSubmit={(event) => {
                  event.preventDefault()
                  saveHive()
                }}
              >
                <Input
                  value={saveName}
                  onChange={(event) => setSaveName(event.target.value)}
                  placeholder="Hive name"
                  aria-label="Hive name"
                />
                <Button
                  type="submit"
                  variant="outline"
                  disabled={stats.count === 0}
                >
                  Save
                </Button>
              </form>
              {saved.length > 0 && (
                <ul className="-mr-2 flex max-h-40 flex-col divide-y divide-border/60 overflow-y-auto pr-2 text-sm">
                  {saved.map((entry) => {
                    const count = entry.hive ? entry.hive.split("_").length : 0
                    return (
                      <li
                        key={entry.name}
                        className="flex items-center gap-2 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const loaded = decodeHive(entry.hive)
                            if (loaded) commit(() => loaded)
                            if (entry.slots) changeSize(entry.slots)
                            setNotice(`Loaded ${entry.name}.`)
                          }}
                          className="min-w-0 flex-1 truncate text-left hover:underline"
                        >
                          {entry.name}
                        </button>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {count} bees
                        </span>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => deleteSaved(entry.name)}
                          aria-label={`Delete ${entry.name}`}
                        >
                          <Trash2 />
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        </motion.div>

        {/* Hive. On a phone it comes first, above the bee list, and the
            credits come last. */}
        <motion.div variants={item} className="order-first lg:order-none">
          <div className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-sm">
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={undo}
                disabled={history.past.length === 0}
                aria-label="Undo"
              >
                <Undo2 />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={redo}
                disabled={history.future.length === 0}
                aria-label="Redo"
              >
                <Redo2 />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={stats.count === 0}
                onClick={() =>
                  commit((h) =>
                    h.map((bee, slot) =>
                      bee && slot < size ? { ...bee, gifted: !allGifted } : bee
                    )
                  )
                }
              >
                <GiftedStarIcon />
                {allGifted ? "Ungift all" : "Gift all"}
              </Button>
              <NativeSelect
                size="sm"
                value=""
                disabled={stats.count === 0}
                onChange={(event) => {
                  const level = Number(event.target.value)
                  if (level)
                    commit((h) =>
                      h.map((bee, slot) =>
                        bee && slot < size ? withLevel(bee, level) : bee
                      )
                    )
                }}
                aria-label="Set every bee's level"
              >
                <NativeSelectOption value="">Level all</NativeSelectOption>
                {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map(
                  (level) => (
                    <NativeSelectOption key={level} value={level}>
                      Level {level}
                    </NativeSelectOption>
                  )
                )}
              </NativeSelect>
              <Button
                variant="ghost"
                size="icon-sm"
                className="ml-auto text-muted-foreground hover:text-destructive"
                disabled={stats.count === 0}
                onClick={() => {
                  commit(() => emptyHive())
                  select(null)
                  setNotice("Hive cleared. Ctrl + Z brings it back.")
                }}
                aria-label="Clear the hive"
                title="Clear the hive"
              >
                <Trash2 />
              </Button>
            </div>

            <label className="flex items-center gap-3 rounded-xl border border-input bg-input/20 px-3 py-1.5 text-sm">
              <span className="text-muted-foreground">Slots</span>
              <input
                type="range"
                min={MIN_SLOTS}
                max={SLOT_COUNT}
                step={1}
                value={size}
                onChange={(event) => changeSize(Number(event.target.value))}
                className="h-1 flex-1 cursor-pointer accent-foreground"
                aria-label="Hive slots"
              />
              <span className="w-6 text-right font-medium tabular-nums">
                {size}
              </span>
            </label>

            {optimized && (
              <div className="flex items-center gap-1.5 rounded-xl bg-emerald-500/10 py-1 pr-1 pl-2.5 text-xs ring-1 ring-emerald-500/30">
                <Wand2 className="size-3.5 shrink-0 text-emerald-500" />
                <span className="min-w-0 flex-1 truncate">
                  Preview · {resultSummary(optimized, optimizedGoal)}
                  {optimizer.state.status === "done" &&
                    optimizer.state.outcome.proposals.length > 1 &&
                    ` · option ${optimizer.state.picked + 1} of ${optimizer.state.outcome.proposals.length}`}
                </span>
                <Button size="xs" onClick={applyOptimized}>
                  Apply
                </Button>
                <Button size="xs" variant="ghost" onClick={optimizer.reset}>
                  Drop
                </Button>
              </div>
            )}

            <div
              ref={boardRef}
              className={cn(
                "relative rounded-xl bg-black/15 p-2 ring-1 ring-amber-200/10",
                optimized && "ring-2 ring-emerald-400/50"
              )}
            >
              <HiveBoard
                hive={shownHive}
                size={size}
                active={shownActive}
                selection={optimized ? NO_SLOTS : selection}
                highlight={highlight}
                preview={preview}
                armed={armed !== null}
                beequipIssues={beequipIssues}
                pinned={pinned}
                missing={highlight ? missing : null}
                onSlotPointerDown={onSlotPointerDown}
                onSlotContextMenu={onSlotContextMenu}
                onSlotClick={onSlotClick}
                onHover={onHover}
                className={cn(
                  // The hive is about twice as tall as it is wide, so on wide
                  // screens its height follows the window and its width follows.
                  "mx-auto max-w-[20rem] lg:h-[max(30rem,calc(100vh-20rem))] lg:w-auto lg:max-w-full",
                  optimized && "pointer-events-none"
                )}
              />
            </div>

            <div className="flex min-h-5 items-center justify-between gap-3 text-xs text-muted-foreground">
              {notice ? (
                <span className="text-foreground">{notice}</span>
              ) : armed ? (
                <span>
                  Tap a slot to place{" "}
                  {armed.kind === "bee"
                    ? `a ${armed.bee} Bee`
                    : COMBO_BY_ID[armed.combo].name}
                  .{" "}
                  <button
                    type="button"
                    className="underline underline-offset-2 hover:text-foreground"
                    onClick={() => setArmed(null)}
                  >
                    Done
                  </button>
                </span>
              ) : (
                <span>
                  Drag to swap, Shift + click to select, right-click for more.
                </span>
              )}
              <span className="shrink-0 tabular-nums">
                {stats.count}/{size} · {uniqueActive.length} combo
                {uniqueActive.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="flex flex-wrap justify-center gap-1.5 border-t border-border/60 pt-3">
              <Button
                variant="outline"
                size="sm"
                onClick={copyLink}
                disabled={stats.count === 0}
              >
                {copied ? <Check /> : <Link2 />}
                {copied ? "Copied" : "Share"}
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => screenshot()}
                disabled={stats.count === 0 || shooting}
              >
                <Camera />
                {shooting ? "Taking…" : "Screenshot"}
              </Button>
              <Button variant="outline" size="sm" onClick={exportJson}>
                <FileDown />
                Export
              </Button>
              <Button variant="outline" size="sm" onClick={openImport}>
                <FileUp />
                Import
              </Button>
              <input
                ref={importRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) importJson(file)
                  event.target.value = ""
                }}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => setScanning(true)}
              >
                <ScanSearch />
                Read a hive from a game screenshot
              </Button>
            </div>
          </div>
        </motion.div>

        {/* The selected bee, and the hive's stats with its combos */}
        <motion.div variants={item} className="lg:relative">
          <div className="flex flex-col gap-4 rounded-2xl border border-border/70 bg-card p-4 shadow-sm lg:absolute lg:inset-0">
            <Tabs
              value={rightTab}
              onValueChange={(value) => setRightTab(value as typeof rightTab)}
              className="gap-4 lg:min-h-0 lg:flex-1"
            >
              <TabsList className="w-full">
                <TabsTrigger value="bee">
                  Bee
                  {selection.length > 1 && (
                    <span className="rounded-full bg-foreground/10 px-1.5 text-[0.65rem] tabular-nums">
                      {selection.length}
                    </span>
                  )}
                </TabsTrigger>
                <TabsTrigger value="stats">Stats</TabsTrigger>
                <TabsTrigger value="account">Account</TabsTrigger>
                <TabsTrigger value="optimize">Optimize</TabsTrigger>
              </TabsList>
              {/* The negative margins give the rings of the buttons at the
                  edges room to show: a scroller clips what sticks out. */}
              <div className="@container lg:-mx-1 lg:-my-1 lg:min-h-0 lg:flex-1 lg:overflow-x-hidden lg:overflow-y-auto lg:py-1 lg:pr-2 lg:pl-1">
                <TabsContent value="bee">
                  {selection.length > 1 ? (
                    <GroupPanel
                      slots={selection}
                      hive={hive}
                      perBee={stats.perBee}
                      onEdit={onEditGroup}
                      onRemove={onRemoveGroup}
                      onSelectOnly={onSelectSlot}
                      onClear={onCloseSelected}
                    />
                  ) : (
                    <BeePanel
                      slot={selected}
                      bee={selectedBee}
                      stats={selected === null ? null : stats.perBee[selected]}
                      combos={active}
                      near={near}
                      beequipProblem={
                        selectedBee
                          ? equippedProblem(selectedBee, overLimit(hive))
                          : null
                      }
                      onChange={onChangeSelected}
                      onOpenBeequip={onOpenBeequip}
                      onRemove={onRemoveSelected}
                      onClose={onCloseSelected}
                      onHighlight={setHighlight}
                      onFilterCombos={onFilterCombos}
                      onShowCombo={onShowCombo}
                    />
                  )}
                </TabsContent>
                <TabsContent value="stats" className="flex flex-col gap-6">
                  <ComparePanel
                    stats={stats}
                    combos={uniqueActive}
                    account={account}
                    targets={compareTargets}
                    value={compareId}
                    onChange={setCompareId}
                  />
                  <StatsPanel
                    stats={stats}
                    size={size}
                    active={active}
                    onHighlight={setHighlight}
                    onSelect={onSelectSlot}
                  />
                </TabsContent>
                <TabsContent value="account">
                  <AccountPanel account={account} onChange={setAccount} />
                </TabsContent>
                <TabsContent value="optimize">
                  <OptimizePanel
                    settings={optimizer.settings}
                    onSettingsChange={optimizer.setSettings}
                    state={optimizer.state}
                    selectionCount={selection.length}
                    beeCount={stats.count}
                    size={size}
                    pinnedCount={
                      [...pinned].filter((slot) => slot < size).length
                    }
                    onUnpinAll={() => setPinned(new Set())}
                    onRun={runOptimizer}
                    onPick={optimizer.pick}
                    onStop={optimizer.reset}
                    onApply={applyOptimized}
                    onDiscard={optimizer.reset}
                  />
                </TabsContent>
              </div>
            </Tabs>
          </div>
        </motion.div>

        {/* Credits, under the hive */}
        <motion.div
          variants={item}
          className="order-last -mt-1 flex flex-col gap-1 lg:order-none lg:col-start-2"
        >
          <p className="px-1 text-center text-xs text-pretty text-muted-foreground/70">
            A fan-made tool, not affiliated with Onett or Roblox Corporation.
            Bee Swarm Simulator belongs to Onett; Roblox is a trademark of
            Roblox Corporation. Beequip, amulet and tool stats and pictures come
            from the{" "}
            <a
              href="https://bee-swarm-simulator.fandom.com/wiki/Beequip"
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              Bee Swarm Simulator wiki
            </a>{" "}
            (CC BY-SA).
          </p>
          <p className="px-1 text-center text-xs text-pretty text-muted-foreground/70">
            Hive Builder is open source (AGPL-3.0): the code is on{" "}
            <a
              href={SITE.repo}
              target="_blank"
              rel="noreferrer"
              className="underline underline-offset-2 hover:text-foreground"
            >
              GitHub
            </a>
            .
          </p>
        </motion.div>
      </div>

      {menu && (
        <SlotMenu
          menu={menu}
          bee={hive[menu.slot]}
          group={
            menuSlots.length > 1
              ? menuSlots.flatMap((slot) => (hive[slot] ? [hive[slot]!] : []))
              : null
          }
          count={menuSlots.length}
          copied={
            clipboard === null
              ? null
              : clipboard.bees.length === 1
                ? `${clipboard.bees[0].gifted ? "gifted " : ""}${clipboard.bees[0].bee} Bee`
                : `${clipboard.bees.length} bees`
          }
          onEdit={(edit) => editSlots(menuSlots, edit)}
          onRemove={() => removeSlots(menuSlots)}
          pinned={menuSlots.every((slot) => pinned.has(slot))}
          onTogglePin={() => togglePin(menuSlots)}
          onSelectSame={() => {
            const id = hive[menu.slot]?.bee
            setSelection(
              hive.flatMap((bee, slot) =>
                bee?.bee === id && slot < size ? [slot] : []
              )
            )
            setRightTab("bee")
          }}
          onSelectOnly={() => onSelectSlot(menu.slot)}
          onCopy={() => copySlots(menuSlots)}
          onCut={() => cutSlots(menuSlots)}
          onPaste={() =>
            pasteClip(
              menuSlots.length > 1 ? Math.min(...menuSlots) : menu.slot,
              menuSlots
            )
          }
          onBeequip={() => {
            onSelectSlot(menu.slot)
            setBeequipSlot(menu.slot)
          }}
          onClose={closeMenu}
        />
      )}

      {scanning && (
        <ScanDialog
          defaults={defaults}
          onClose={() => setScanning(false)}
          onImport={importScan}
        />
      )}
      {beequipSlot !== null && (
        <BeequipDialog
          key={beequipSlot}
          onClose={() => setBeequipSlot(null)}
          slot={beequipSlot}
          bee={hive[beequipSlot]}
          problem={
            hive[beequipSlot]
              ? equippedProblem(hive[beequipSlot]!, overLimit(hive))
              : null
          }
          onChange={(beequip) =>
            commit((h) =>
              h[beequipSlot]
                ? setSlot(h, beequipSlot, { ...h[beequipSlot]!, beequip })
                : h
            )
          }
        />
      )}

      <Dialog
        open={shot !== null}
        onOpenChange={(open) => !open && closeShot()}
      >
        <DialogContent className="sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Screenshot</DialogTitle>
            <DialogDescription>
              {shotLayout === "hive"
                ? "The hive alone, ready to share."
                : "The hive with its stats, ready to share."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-1.5" role="radiogroup">
            {(
              [
                ["hive", "Hive"],
                ["stats", "Hive + stats"],
              ] as const
            ).map(([layout, label]) => (
              <Button
                key={layout}
                size="sm"
                role="radio"
                aria-checked={shotLayout === layout}
                variant={shotLayout === layout ? "default" : "outline"}
                disabled={shooting}
                onClick={() => shotLayout !== layout && screenshot(layout)}
              >
                {label}
              </Button>
            ))}
          </div>
          {shot && (
            <img
              src={shot.url}
              alt={
                shotLayout === "hive" ? "The hive" : "The hive and its stats"
              }
              className={cn(
                "max-h-[65vh] w-full rounded-lg object-contain ring-1 ring-foreground/10 transition-opacity",
                shooting && "opacity-50"
              )}
            />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={copyShot}>
              <ClipboardCopy />
              Copy image
            </Button>
            <Button
              onClick={() => {
                if (shot) download(shot.blob, fileName(saveName, "png"))
              }}
            >
              <Download />
              Download
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {drag &&
        createPortal(
          <div
            ref={ghostRef}
            className="pointer-events-none fixed top-0 left-0 z-50 opacity-90 drop-shadow-lg"
            style={{ transform: ghostTransform(drag.x, drag.y) }}
          >
            {drag.item.kind === "bee" ? (
              <svg viewBox="-26 -26 52 52" className="size-14" aria-hidden>
                <BeeHex
                  bee={drag.item.bee}
                  cx={0}
                  cy={0}
                  r={25}
                  gifted={
                    drag.item.from !== undefined
                      ? hive[drag.item.from]?.gifted
                      : defaults.gifted
                  }
                />
              </svg>
            ) : (
              // About the size of a hive cell (r = 20 here, 12px on screen).
              <ComboShape combo={COMBO_BY_ID[drag.item.combo]} scale={0.6} />
            )}
          </div>,
          document.body
        )}
    </motion.div>
  )
}
