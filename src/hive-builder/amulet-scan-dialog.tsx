// Reading an amulet from a screenshot of its tooltip: drop, paste or pick the
// image, and the amulet it names is worn with the stats it shows. The reading
// itself is in amulet-scan.ts.

import { ImageUp, Loader2 } from "lucide-react"
import * as React from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

import {
  preloadAmuletReader,
  readAmulet,
  type AmuletReading,
} from "./amulet-scan"

export function AmuletScanDialog({
  onRead,
  onClose,
}: {
  onRead: (reading: AmuletReading) => void
  onClose: () => void
}) {
  const fileRef = React.useRef<HTMLInputElement>(null)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [over, setOver] = React.useState(false)

  // The OCR takes a few seconds to load the first time: start while the
  // player finds their screenshot.
  React.useEffect(preloadAmuletReader, [])

  const open = async (file: File) => {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const reading = await readAmulet(file)
      if (reading) onRead(reading)
      else
        setError(
          "No amulet's name in this picture. Hover the amulet in game and take the screenshot with its whole tooltip, name on top."
        )
    } catch {
      setError(
        "Couldn't read this picture. Check your connection, then try again."
      )
    } finally {
      setBusy(false)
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

  return (
    <Dialog open onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Read an amulet from a screenshot</DialogTitle>
          <DialogDescription>
            Hover your amulet in game and screenshot its tooltip. Its tier and
            stats fill in, you check them after.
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

        <div
          className={cn(
            "flex min-h-52 flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-6 text-center transition-colors",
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
            if (file) open(file)
          }}
        >
          {busy ? (
            <>
              <Loader2 className="size-8 animate-spin text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Reading…</p>
            </>
          ) : (
            <>
              <ImageUp className="size-8 text-muted-foreground" />
              <div className="flex flex-col gap-1">
                <p className="text-sm font-medium">
                  Drop a screenshot here, or paste one with Ctrl + V
                </p>
                <p className="text-xs text-muted-foreground">
                  The tooltip with the amulet's name and every stat line.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileRef.current?.click()}
              >
                Choose a file
              </Button>
              {error && (
                <p className="text-sm text-pretty text-destructive">{error}</p>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
