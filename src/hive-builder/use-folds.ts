// Which parts of the stats tab are folded. Kept on the device so the tab
// opens the way it was left, also after switching tabs (which unmounts the
// panel).

import * as React from "react"

const KEY = "hive-builder:stats-view"

interface View {
  /** Ids of the folded sections and categories. */
  folded: string[]
}

function readView(): View {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? "null")
    return {
      folded: Array.isArray(data?.folded)
        ? data.folded.filter((id: unknown) => typeof id === "string")
        : [],
    }
  } catch {
    return { folded: [] }
  }
}

export function useFolds() {
  const [view, setView] = React.useState(readView)

  const update = React.useCallback((next: (view: View) => View) => {
    setView((current) => {
      const value = next(current)
      try {
        localStorage.setItem(KEY, JSON.stringify(value))
      } catch {
        // Private mode or full: the folds just won't last.
      }
      return value
    })
  }, [])

  const folded = React.useMemo(() => new Set(view.folded), [view.folded])

  return {
    isFolded: (id: string) => folded.has(id),
    toggle: (id: string) =>
      update((current) => ({
        ...current,
        folded: current.folded.includes(id)
          ? current.folded.filter((other) => other !== id)
          : [...current.folded, id],
      })),
    /** Folds every id given, or unfolds everything. */
    foldAll: (ids: string[] | null) =>
      update((current) => ({ ...current, folded: ids ?? [] })),
  }
}

export type Folds = ReturnType<typeof useFolds>
