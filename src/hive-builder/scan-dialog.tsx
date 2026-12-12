// Reading a hive from a game screenshot: drop or paste the image, check the
// grid the reader laid over it (four handles move it), fix the cells it
// wasn't sure about, then import. The reading itself is in scan.ts.

import { ImageUp, Loader2, RotateCcw, ScanSearch } from "lucide-react"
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
import { hexPoints } from "./draw"
import { BeeHex } from "./hex"
import {
  cellCenter,
  cellOf,
  COLS,
  emptyHive,
  isEventBee,
  MIN_SLOTS,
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
import type { Hive, Rarity } from "./types"

/** Below this, a cell is flagged for the visitor to check. */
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
  const [readings, setReadings] = React.useState<CellReading[] | null>(null)
  const [busy, setBusy] = React.useState<"loading" | "reading" | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [size, setSize] = React.useState(SLOT_COUNT)
  const [level, setLevel] = React.useState(defaults.level)
  const [gifted, setGifted] = React.useState(defaults.gifted)
  /** The visitor's corrections, by slot; null for an empty slot. */
  const [fixes, setFixes] = React.useState<Record<number, string | null>>({})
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
      const [image, templates] = await Promise.all([
        rasterOf(file),
        loadTemplates(),
      ])
      setBusy("reading")
      await nextPaint()
      const guess = guessCorners(image, SLOT_COUNT)
      const read = readHive(image, guess, templates, SLOT_COUNT)
      setLoaded({ url: URL.createObjectURL(file), image })
      setCorners(guess)
      setReadings(read)
      setSize(hiveSize(read))
      setFixes({})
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
      const templates = await loadTemplates()
      setReadings(readHive(loaded.image, next, templates, SLOT_COUNT))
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

  const beeAt = (slot: number): string | null =>
    slot in fixes ? fixes[slot] : (readings?.[slot]?.candidates[0]?.bee ?? null)
  const unsure = (slot: number) =>
    !!readings && !(slot in fixes) && readings[slot].confidence < SURE

  const choose = (slot: number, bee: string | null) => {
    const next = { ...fixes, [slot]: bee }
    // An event bee is one of a kind: it leaves any other cell it was on.
    if (bee && isEventBee(bee)) {
      for (let other = 0; other < SLOT_COUNT; other++)
        if (other !== slot && beeAt(other) === bee) next[other] = null
    }
    setFixes(next)
  }

  const slots = Array.from({ length: size }, (_, slot) => slot)
  const toCheck = slots.filter(unsure)
  const count = slots.filter((slot) => beeAt(slot)).length

  const importHive = () => {
    const hive = emptyHive()
    for (const slot of slots) {
      const bee = beeAt(slot)
      if (bee) hive[slot] = { bee, gifted, level }
    }
    onImport(hive, size)
  }

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Read a hive from a screenshot</DialogTitle>
          <DialogDescription>
            Face your hive in game, all of it in view. Check the amber cells,
            then import.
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

        {!loaded || !corners || !readings ? (
          <DropZone
            busy={busy}
            error={error}
            onFile={open}
            onBrowse={() => fileRef.current?.click()}
          />
        ) : (
          <div className="-mx-4 grid max-h-[65vh] gap-4 overflow-y-auto px-4 md:grid-cols-[minmax(0,1fr)_15rem]">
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

            <div className="flex min-w-0 flex-col gap-3">
              <svg
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                className="mx-auto w-full max-w-44"
                role="group"
                aria-label="What it read"
              >
                {CENTERS.map((center, slot) => {
                  const bee = slot < size ? beeAt(slot) : null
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
                      {bee && (
                        <BeeHex
                          bee={bee}
                          cx={center.x}
                          cy={center.y}
                          r={R * 0.96}
                          gifted={gifted}
                          level={level}
                          showLevel
                        />
                      )}
                      {(unsure(slot) && slot < size) || picked === slot ? (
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

              {picked !== null && picked < size ? (
                <CellFix
                  slot={picked}
                  reading={readings[picked]}
                  bee={beeAt(picked)}
                  onChoose={(bee) => choose(picked, bee)}
                />
              ) : (
                <p className="text-center text-xs text-muted-foreground">
                  {toCheck.length > 0
                    ? `${toCheck.length} cell${toCheck.length === 1 ? "" : "s"} to check. Click a cell to change its bee.`
                    : "Click a cell to change its bee."}
                </p>
              )}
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
                  <span className="text-muted-foreground">
                    Every bee's level
                  </span>
                  <NativeSelect
                    size="sm"
                    value={level}
                    onChange={(event) => setLevel(Number(event.target.value))}
                  >
                    {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map(
                      (value) => (
                        <NativeSelectOption key={value} value={value}>
                          Level {value}
                        </NativeSelectOption>
                      )
                    )}
                  </NativeSelect>
                </label>
                <label className="flex items-center justify-between gap-3 py-2">
                  <span className="text-muted-foreground">All gifted</span>
                  <Switch checked={gifted} onCheckedChange={setGifted} />
                </label>
              </div>
              <p className="text-xs text-muted-foreground">
                Levels and gifted aren't read: set them here.
              </p>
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
              <ImageUp />
              Another screenshot
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!readings || count === 0 || busy !== null}
            onClick={importHive}
          >
            <ScanSearch />
            Import {count} bee{count === 1 ? "" : "s"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
              Whole hive in view, no menu over it.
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
          <RotateCcw />
          Place it again
        </Button>
      </figcaption>
    </figure>
  )
}

/** One cell's guesses, and every bee to pick from. */
function CellFix({
  slot,
  reading,
  bee,
  onChoose,
}: {
  slot: number
  reading: CellReading
  bee: string | null
  onChoose: (bee: string | null) => void
}) {
  const guesses = reading.candidates.slice(0, 4)
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border/70 p-3">
      <p className="text-sm">
        <span className="font-medium">Slot {slot + 1}</span>{" "}
        <span className="text-muted-foreground">
          · {bee ? `${bee} Bee` : "Empty"}
        </span>
      </p>
      <div className="flex flex-wrap gap-1.5">
        {guesses.map((guess) => (
          <Button
            key={guess.bee ?? "empty"}
            variant={guess.bee === bee ? "secondary" : "outline"}
            size="xs"
            onClick={() => onChoose(guess.bee)}
          >
            {guess.bee ? (
              <svg viewBox="-1 -1 2 2" className="size-4" aria-hidden>
                <BeeHex bee={guess.bee} cx={0} cy={0} r={1} />
              </svg>
            ) : null}
            {guess.bee ?? "Empty"}
          </Button>
        ))}
      </div>
      <NativeSelect
        size="sm"
        aria-label="Another bee"
        value={bee ?? ""}
        onChange={(event) => onChoose(event.target.value || null)}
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
  )
}
