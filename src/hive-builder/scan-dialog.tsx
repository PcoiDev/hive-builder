// Reading a hive from a game screenshot: drop or paste the image, check the
// grid the reader laid over it (four handles move it), then each cell's bee,
// level, gifted star and mutation as read, fix what's off, and import. The
// reading itself is in scan.ts (the bees) and scan-marks.ts (the rest).

import { ImageUp, Loader2 } from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "@/components/ui/native-select"
import { Switch } from "@/components/ui/switch"
import { cn } from "@/lib/utils"

import { BEES, MAX_LEVEL } from "./bees"
import { hexPoints, MUTATION_COLORS } from "./draw"
import { BeeHex } from "./hex"
import {
  cellCenter,
  cellOf,
  COLS,
  emptyHive,
  isEventBee,
  MIN_SLOTS,
  mutationForGroup,
  mutationRange,
  SLOT_COUNT,
  TOP_UP,
  upOf,
} from "./hive"
import {
  guessCorners,
  hiveSize,
  faceOutline,
  readHive,
  type CellReading,
  type Corners,
  type Raster,
} from "./scan"
import { loadTemplates, rasterOf } from "./scan-load"
import { readMarks, type CellMarks } from "./scan-marks"
import type { Hive, HiveBee, Rarity } from "./types"

/** Below this, a reading is flagged for the visitor to check. */
const SURE = 0.5

const HANDLES = [
  { key: "bl", slot: 1 },
  { key: "br", slot: 5 },
  { key: "tl", slot: 46 },
  { key: "tr", slot: 50 },
] as const

const RARITIES: Rarity[] = [
  "Common",
  "Rare",
  "Epic",
  "Legendary",
  "Mythic",
  "Event",
]

const MUTATION_GROUPS = Object.keys(MUTATION_COLORS)
const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => i + 1)

// The small hive on the right, laid out like the board.
const R = 30
const APOTHEM = (R * Math.sqrt(3)) / 2
const PAD = 6
const WIDTH = (COLS - 1) * 1.5 * R + 2 * R + PAD * 2
const HEIGHT = (TOP_UP - upOf(1, 1)) * APOTHEM + 2 * APOTHEM + PAD * 2
const CENTERS = Array.from({ length: SLOT_COUNT }, (_, slot) => {
  const { c, r } = cellOf(slot)
  const { x, y } = cellCenter(c, r)
  return { x: x * R + R + PAD, y: y * R + APOTHEM + PAD }
})

/** Lets the "Reading…" state paint before a long synchronous read. */
const nextPaint = () => new Promise((resolve) => setTimeout(resolve, 30))

interface Loaded {
  url: string
  image: Raster
}

interface Reading {
  bees: CellReading[]
  marks: CellMarks[]
}

/** What a cell will import as. */
interface Cell {
  bee: string | null
  level: number
  gifted: boolean
  /** Mutation group, null for none. */
  mutation: string | null
}

const SLOTS = Array.from({ length: SLOT_COUNT }, (_, slot) => slot)

/** Reads every slot's bee, then its level, gifted star and mutation. */
async function readAll(image: Raster, corners: Corners): Promise<Reading> {
  const templates = await loadTemplates()
  const bees = readHive(image, corners, templates, SLOT_COUNT)
  await nextPaint()
  return { bees, marks: readMarks(image, corners, SLOTS) }
}

/** A cell as the hive stores it; a mutation rolls the middle of its range. */
function toHiveBee(cell: Cell): HiveBee | null {
  if (!cell.bee) return null
  const bee: HiveBee = { bee: cell.bee, gifted: cell.gifted, level: cell.level }
  const mutation = cell.mutation ? mutationForGroup(cell.mutation) : undefined
  if (mutation) {
    const { min, max } = mutationRange(mutation, cell.level)
    const value = (min + max) / 2
    bee.mutation = {
      id: mutation.id,
      value: Number(
        (Math.round(value / mutation.step) * mutation.step).toFixed(2)
      ),
    }
  }
  return bee
}

export function ScanDialog({
  onClose,
  defaults,
  onImport,
}: {
  onClose: () => void
  defaults: { level: number; gifted: boolean }
  onImport: (hive: Hive, size: number) => void
}) {
  const [loaded, setLoaded] = React.useState<Loaded | null>(null)
  const [corners, setCorners] = React.useState<Corners | null>(null)
  const [reading, setReading] = React.useState<Reading | null>(null)
  const [busy, setBusy] = React.useState<"loading" | "reading" | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [size, setSize] = React.useState(SLOT_COUNT)
  /** The visitor's changes, by slot, over what was read. */
  const [edits, setEdits] = React.useState<Record<number, Partial<Cell>>>({})
  /** A level or gifted state for every bee, over what was read. */
  const [allLevel, setAllLevel] = React.useState<number | null>(null)
  const [allGifted, setAllGifted] = React.useState<boolean | null>(null)
  const [picked, setPicked] = React.useState<number | null>(null)
  const fileRef = React.useRef<HTMLInputElement>(null)

  // The screenshot's object URL goes with it.
  const url = loaded?.url
  React.useEffect(() => {
    if (!url) return
    return () => URL.revokeObjectURL(url)
  }, [url])

  const open = async (file: Blob) => {
    if (!file.type.startsWith("image/")) {
      setError("That isn't an image.")
      return
    }
    setError(null)
    setBusy("loading")
    try {
      const [image] = await Promise.all([rasterOf(file), loadTemplates()])
      setBusy("reading")
      await nextPaint()
      const guess = guessCorners(image, SLOT_COUNT)
      const read = await readAll(image, guess)
      setLoaded({ url: URL.createObjectURL(file), image })
      setCorners(guess)
      setReading(read)
      setSize(hiveSize(read.bees))
      setEdits({})
      setAllLevel(null)
      setAllGifted(null)
      setPicked(null)
    } catch {
      setError("Couldn't read that image. Try a PNG or JPEG screenshot.")
    } finally {
      setBusy(null)
    }
  }

  const reread = async (next: Corners) => {
    if (!loaded) return
    setBusy("reading")
    await nextPaint()
    try {
      setReading(await readAll(loaded.image, next))
    } finally {
      setBusy(null)
    }
  }

  // Pasting an image anywhere while the dialog is open reads it.
  const openRef = React.useRef(open)
  React.useEffect(() => {
    openRef.current = open
  })
  React.useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      const item = Array.from(event.clipboardData?.items ?? []).find((entry) =>
        entry.type.startsWith("image/")
      )
      const file = item?.getAsFile()
      if (!file) return
      event.preventDefault()
      openRef.current(file)
    }
    window.addEventListener("paste", paste)
    return () => window.removeEventListener("paste", paste)
  }, [])

  const cellAt = (slot: number): Cell => {
    const bees = reading?.bees[slot]
    const marks = reading?.marks[slot]
    const edit = edits[slot] ?? {}
    return {
      bee:
        "bee" in edit ? (edit.bee ?? null) : (bees?.candidates[0]?.bee ?? null),
      level: edit.level ?? allLevel ?? marks?.level ?? defaults.level,
      gifted: edit.gifted ?? allGifted ?? marks?.gifted ?? defaults.gifted,
      mutation:
        "mutation" in edit
          ? (edit.mutation ?? null)
          : (marks?.mutation ?? null),
    }
  }
  /** What's worth a second look in a cell: its bee, its level. */
  const doubts = (slot: number) => {
    if (!reading || slot >= size) return { bee: false, level: false }
    const edit = edits[slot] ?? {}
    const bee = !("bee" in edit) && reading.bees[slot].confidence < SURE
    const level =
      !!cellAt(slot).bee &&
      edit.level === undefined &&
      allLevel === null &&
      (reading.marks[slot].level === null ||
        reading.marks[slot].levelConfidence < SURE)
    return { bee, level }
  }
  const unsure = (slot: number) => {
    const doubt = doubts(slot)
    return doubt.bee || doubt.level
  }

  const edit = (slot: number, change: Partial<Cell>) => {
    const next = { ...edits, [slot]: { ...edits[slot], ...change } }
    // An event bee is one of a kind: it leaves any other cell it was on.
    if (change.bee && isEventBee(change.bee)) {
      for (let other = 0; other < SLOT_COUNT; other++)
        if (other !== slot && cellAt(other).bee === change.bee)
          next[other] = { ...next[other], bee: null }
    }
    setEdits(next)
  }

  const slots = SLOTS.slice(0, size)
  const toCheck = slots.filter(unsure)
  const cells = slots.map(cellAt)
  const count = cells.filter((cell) => cell.bee).length
  const placed = cells.filter((cell) => cell.bee)
  const levels = placed.map((cell) => cell.level)
  const levelText = levels.length
    ? Math.min(...levels) === Math.max(...levels)
      ? `level ${levels[0]}`
      : `levels ${Math.min(...levels)} to ${Math.max(...levels)}`
    : null
  const giftedCount = placed.filter((cell) => cell.gifted).length
  const mutatedCount = placed.filter((cell) => cell.mutation).length

  const importHive = () => {
    const hive = emptyHive()
    slots.forEach((slot) => {
      hive[slot] = toHiveBee(cellAt(slot))
    })
    onImport(hive, size)
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Read a hive from a screenshot</DialogTitle>
          <DialogDescription>
            Face your hive in game, all of it in view. Bees, levels, gifted and
            mutations are read; check the amber cells, then import.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (file) open(file)
            event.target.value = ""
          }}
        />

        {!loaded || !corners || !reading ? (
          <DropZone
            busy={busy}
            error={error}
            onFile={open}
            onBrowse={() => fileRef.current?.click()}
          />
        ) : (
          <div className="-mx-4 grid max-h-[70vh] gap-5 overflow-y-auto px-4 md:grid-cols-[minmax(0,1fr)_19rem]">
            <div className="flex min-w-0 flex-col gap-4">
              <Overlay
                loaded={loaded}
                corners={corners}
                size={size}
                picked={picked}
                unsure={unsure}
                busy={busy === "reading"}
                onCorners={setCorners}
                onRelease={reread}
                onRefit={() => {
                  const guess = guessCorners(loaded.image, SLOT_COUNT)
                  setCorners(guess)
                  reread(guess)
                }}
                onPick={setPicked}
              />
              {picked !== null && picked < size && (
                <CellFix
                  slot={picked}
                  reading={reading.bees[picked]}
                  cell={cellAt(picked)}
                  doubt={doubts(picked)}
                  onChange={(change) => edit(picked, change)}
                  onClose={() => setPicked(null)}
                />
              )}
            </div>

            <div className="flex min-w-0 flex-col gap-3">
              <div className="flex flex-wrap gap-1.5 text-xs">
                <Chip>
                  {count} bee{count === 1 ? "" : "s"}
                </Chip>
                {levelText && <Chip>{levelText}</Chip>}
                <Chip>{giftedCount} gifted</Chip>
                {mutatedCount > 0 && <Chip>{mutatedCount} mutated</Chip>}
                {toCheck.length > 0 && (
                  <Chip tone="warn">{toCheck.length} to check</Chip>
                )}
              </div>

              <svg
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                className="mx-auto w-full max-w-52"
                role="group"
                aria-label="What it read"
              >
                {CENTERS.map((center, slot) => {
                  const cell = slot < size ? cellAt(slot) : null
                  return (
                    <g
                      key={slot}
                      className={slot < size ? "cursor-pointer" : undefined}
                      onClick={() => slot < size && setPicked(slot)}
                    >
                      <polygon
                        points={hexPoints(center.x, center.y, R * 0.96)}
                        className={
                          slot < size
                            ? "fill-muted stroke-border"
                            : "fill-transparent stroke-border/40"
                        }
                        strokeDasharray={slot < size ? undefined : "3 3"}
                      />
                      {cell?.bee && (
                        <BeeHex
                          bee={cell.bee}
                          cx={center.x}
                          cy={center.y}
                          r={R * 0.96}
                          gifted={cell.gifted}
                          level={cell.level}
                          mutationGroup={cell.mutation}
                          showLevel
                        />
                      )}
                      {unsure(slot) || picked === slot ? (
                        <polygon
                          points={hexPoints(center.x, center.y, R * 0.98)}
                          fill="none"
                          strokeWidth={picked === slot ? 4 : 3}
                          className={
                            picked === slot
                              ? "stroke-foreground"
                              : "stroke-amber-400"
                          }
                        />
                      ) : null}
                    </g>
                  )
                })}
              </svg>

              {picked === null || picked >= size ? (
                <p className="text-center text-xs text-pretty text-muted-foreground">
                  {toCheck.length > 0
                    ? "Amber cells were hard to read. Click one to check it."
                    : "Click a cell to change it."}
                </p>
              ) : null}
              {toCheck.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setPicked(
                      toCheck.find((slot) => slot > (picked ?? -1)) ??
                        toCheck[0]
                    )
                  }
                >
                  Next to check
                </Button>
              )}

              <div className="flex flex-col divide-y divide-border/60 text-sm">
                <label className="flex items-center justify-between gap-3 py-2">
                  <span className="text-muted-foreground">Hive slots</span>
                  <NativeSelect
                    size="sm"
                    value={size}
                    onChange={(event) => {
                      setSize(Number(event.target.value))
                      setPicked(null)
                    }}
                  >
                    {Array.from(
                      { length: SLOT_COUNT - MIN_SLOTS + 1 },
                      (_, i) => MIN_SLOTS + i
                    ).map((value) => (
                      <NativeSelectOption key={value} value={value}>
                        {value} slots
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </label>
                <label className="flex items-center justify-between gap-3 py-2">
                  <span className="text-muted-foreground">Levels</span>
                  <NativeSelect
                    size="sm"
                    value={allLevel ?? ""}
                    onChange={(event) => {
                      const value = event.target.value
                      setAllLevel(value ? Number(value) : null)
                      // A level for all replaces the ones set by hand.
                      setEdits((old) =>
                        Object.fromEntries(
                          Object.entries(old).map(([slot, change]) => [
                            slot,
                            { ...change, level: undefined },
                          ])
                        )
                      )
                    }}
                  >
                    <NativeSelectOption value="">As read</NativeSelectOption>
                    {LEVELS.map((value) => (
                      <NativeSelectOption key={value} value={value}>
                        All level {value}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </label>
                <label className="flex items-center justify-between gap-3 py-2">
                  <span className="text-muted-foreground">Gifted</span>
                  <NativeSelect
                    size="sm"
                    value={allGifted === null ? "" : allGifted ? "all" : "none"}
                    onChange={(event) => {
                      const value = event.target.value
                      setAllGifted(value ? value === "all" : null)
                      setEdits((old) =>
                        Object.fromEntries(
                          Object.entries(old).map(([slot, change]) => [
                            slot,
                            { ...change, gifted: undefined },
                          ])
                        )
                      )
                    }}
                  >
                    <NativeSelectOption value="">As read</NativeSelectOption>
                    <NativeSelectOption value="all">
                      All gifted
                    </NativeSelectOption>
                    <NativeSelectOption value="none">
                      None gifted
                    </NativeSelectOption>
                  </NativeSelect>
                </label>
              </div>
            </div>
          </div>
        )}

        <DialogFooter>
          {loaded && (
            <Button
              variant="ghost"
              className="sm:mr-auto"
              onClick={() => fileRef.current?.click()}
            >
              Another screenshot
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!reading || count === 0 || busy !== null}
            onClick={importHive}
          >
            Import {count} bee{count === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Chip({
  children,
  tone,
}: {
  children: React.ReactNode
  tone?: "warn"
}) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 tabular-nums ring-1",
        tone === "warn"
          ? "bg-amber-400/10 text-amber-500 ring-amber-400/40"
          : "bg-foreground/5 text-muted-foreground ring-foreground/10"
      )}
    >
      {children}
    </span>
  )
}

function DropZone({
  busy,
  error,
  onFile,
  onBrowse,
}: {
  busy: "loading" | "reading" | null
  error: string | null
  onFile: (file: File) => void
  onBrowse: () => void
}) {
  const [over, setOver] = React.useState(false)
  return (
    <div
      className={cn(
        "flex min-h-64 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-6 text-center transition-colors",
        over ? "border-foreground/40 bg-muted" : "border-border"
      )}
      onDragOver={(event) => {
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        const file = event.dataTransfer.files[0]
        if (file) onFile(file)
      }}
    >
      {busy ? (
        <>
          <Loader2 className="size-8 animate-spin text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            {busy === "loading" ? "Loading the bees' faces…" : "Reading…"}
          </p>
        </>
      ) : (
        <>
          <ImageUp className="size-8 text-muted-foreground" />
          <div className="flex flex-col gap-1">
            <p className="text-sm font-medium">
              Drop a screenshot here, or paste one with Ctrl + V
            </p>
            <p className="text-xs text-muted-foreground">
              Whole hive in view, no menu over it. Levels read best up close.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={onBrowse}>
            Choose a file
          </Button>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </>
      )}
    </div>
  )
}

/** The screenshot with the grid over it, its four corners draggable. */
function Overlay({
  loaded,
  corners,
  size,
  picked,
  unsure,
  busy,
  onCorners,
  onRelease,
  onRefit,
  onPick,
}: {
  loaded: Loaded
  corners: Corners
  size: number
  picked: number | null
  unsure: (slot: number) => boolean
  busy: boolean
  onCorners: (corners: Corners) => void
  onRelease: (corners: Corners) => void
  onRefit: () => void
  onPick: (slot: number) => void
}) {
  const { width, height } = loaded.image
  const [dragging, setDragging] = React.useState<keyof Corners | null>(null)
  const latest = React.useRef(corners)
  React.useEffect(() => {
    latest.current = corners
  })

  // A cell's radius on the image, for the handles' size.
  const radius =
    Math.hypot(corners.br.x - corners.bl.x, corners.br.y - corners.bl.y) / 6

  const toLocal = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return {
      x: ((event.clientX - box.left) / box.width) * width,
      y: ((event.clientY - box.top) / box.height) * height,
    }
  }

  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <div className="relative mx-auto w-fit max-w-full">
        <img
          src={loaded.url}
          alt="Your screenshot"
          className="block max-h-[52vh] w-auto max-w-full rounded-lg"
          draggable={false}
        />
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="absolute inset-0 size-full touch-none"
          // A dark halo keeps the outlines readable on a bright screenshot.
          style={{ filter: "drop-shadow(0 0 1.5px rgb(0 0 0 / 0.9))" }}
          onPointerMove={(event) => {
            if (!dragging) return
            onCorners({ ...latest.current, [dragging]: toLocal(event) })
          }}
          onPointerUp={() => {
            if (!dragging) return
            setDragging(null)
            onRelease(latest.current)
          }}
        >
          {Array.from({ length: size }, (_, slot) => {
            const points = faceOutline(corners, slot)
            const flagged = unsure(slot)
            return (
              <polygon
                key={slot}
                points={points}
                vectorEffect="non-scaling-stroke"
                className={cn(
                  "cursor-pointer fill-transparent hover:fill-white/15",
                  picked === slot
                    ? "stroke-white"
                    : flagged
                      ? "stroke-amber-400"
                      : "stroke-white/80"
                )}
                strokeWidth={picked === slot ? 3 : flagged ? 2.5 : 1.25}
                onClick={() => onPick(slot)}
              />
            )
          })}
          {HANDLES.map(({ key, slot }) => {
            const point = corners[key]
            return (
              <g
                key={key}
                className="cursor-grab active:cursor-grabbing"
                onPointerDown={(event) => {
                  event.preventDefault()
                  event.currentTarget.ownerSVGElement?.setPointerCapture(
                    event.pointerId
                  )
                  setDragging(key)
                }}
              >
                <circle
                  cx={point.x}
                  cy={point.y}
                  r={radius * 0.42}
                  className="fill-emerald-400/90 stroke-white"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={2}
                />
                <text
                  x={point.x}
                  y={point.y}
                  dy="0.35em"
                  textAnchor="middle"
                  fontSize={radius * 0.4}
                  className="pointer-events-none fill-black font-semibold"
                >
                  {slot}
                </text>
              </g>
            )
          })}
        </svg>
        {busy && (
          <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-background/40">
            <Loader2 className="size-6 animate-spin" />
          </div>
        )}
      </div>
      <figcaption className="flex items-start justify-between gap-3 text-xs text-muted-foreground">
        <span>
          If the outlines don't sit on the faces, drag the green dots onto the
          centers of slots 1, 5, 46 and 50 (where they'd be if you don't have
          them yet).
        </span>
        <Button
          variant="outline"
          size="xs"
          className="shrink-0"
          disabled={busy}
          onClick={onRefit}
        >
          Place it again
        </Button>
      </figcaption>
    </figure>
  )
}

/** One cell: its bee (the guesses first, then every bee), level, gifted
 * star and mutation, each as read until changed. */
function CellFix({
  slot,
  reading,
  cell,
  doubt,
  onChange,
  onClose,
}: {
  slot: number
  reading: CellReading
  cell: Cell
  doubt: { bee: boolean; level: boolean }
  onChange: (change: Partial<Cell>) => void
  onClose: () => void
}) {
  const guesses = reading.candidates.slice(0, 4)
  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-border/70 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-sm">
          <span className="font-medium">Slot {slot + 1}</span>{" "}
          <span className="text-muted-foreground">
            · {cell.bee ? `${cell.bee} Bee` : "Empty"}
          </span>
          {doubt.bee && (
            <span className="text-xs text-amber-500">
              {" "}
              · not sure of the bee
            </span>
          )}
        </p>
        <Button variant="ghost" size="xs" onClick={onClose}>
          Done
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {guesses.map((guess) => (
          <Button
            key={guess.bee ?? "empty"}
            variant={guess.bee === cell.bee ? "secondary" : "outline"}
            size="xs"
            onClick={() => onChange({ bee: guess.bee })}
          >
            {guess.bee ? (
              <svg viewBox="-1 -1 2 2" className="size-4" aria-hidden>
                <BeeHex bee={guess.bee} cx={0} cy={0} r={1} />
              </svg>
            ) : null}
            {guess.bee ?? "Empty"}
          </Button>
        ))}
        <NativeSelect
          size="sm"
          aria-label="Another bee"
          value={cell.bee ?? ""}
          onChange={(event) => onChange({ bee: event.target.value || null })}
        >
          <NativeSelectOption value="">Empty</NativeSelectOption>
          {RARITIES.map((rarity) => (
            <NativeSelectOptGroup key={rarity} label={rarity}>
              {BEES.filter((entry) => entry.rarity === rarity).map((entry) => (
                <NativeSelectOption key={entry.id} value={entry.id}>
                  {entry.id} Bee
                </NativeSelectOption>
              ))}
            </NativeSelectOptGroup>
          ))}
        </NativeSelect>
      </div>
      {cell.bee && (
        <div className="flex flex-wrap items-end gap-x-3 gap-y-2">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            <span className={cn(doubt.level && "text-amber-500")}>
              {doubt.level ? "Level, not sure" : "Level"}
            </span>
            <NativeSelect
              size="sm"
              value={cell.level}
              onChange={(event) =>
                onChange({ level: Number(event.target.value) })
              }
            >
              {LEVELS.map((value) => (
                <NativeSelectOption key={value} value={value}>
                  Level {value}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Mutation
            <NativeSelect
              size="sm"
              value={cell.mutation ?? ""}
              onChange={(event) =>
                onChange({ mutation: event.target.value || null })
              }
            >
              <NativeSelectOption value="">None</NativeSelectOption>
              {MUTATION_GROUPS.map((group) => (
                <NativeSelectOption key={group} value={group}>
                  {group}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
          <label className="flex h-7 items-center gap-2 text-xs text-muted-foreground">
            Gifted
            <Switch
              checked={cell.gifted}
              onCheckedChange={(gifted) => onChange({ gifted })}
            />
          </label>
        </div>
      )}
    </div>
  )
}
