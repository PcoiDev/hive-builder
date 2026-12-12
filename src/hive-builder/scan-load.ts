// The page's side of reading a screenshot: pixels out of image files, and
// the bees' templates built once from their face decals.

import { BEES } from "./bees"
import { faceUrl } from "./draw"
import { buildTemplates, type BeeTemplate, type Raster } from "./scan"

/**
 * An image file's pixels, scaled down so its longer side is at most
 * `longest`: a 4K screenshot reads no better than a 1600 px one, only
 * slower.
 */
export async function rasterOf(file: Blob, longest = 1600): Promise<Raster> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, longest / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext("2d", { willReadFrequently: true })
  if (!context) throw new Error("No canvas.")
  context.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
  return { width, height, data: context.getImageData(0, 0, width, height).data }
}

let templates: Promise<BeeTemplate[]> | null = null

/** Every bee's template, loaded on first use and kept. */
export function loadTemplates() {
  templates ??= Promise.all(
    BEES.map(async (bee) => {
      const response = await fetch(faceUrl(bee.id))
      if (!response.ok) throw new Error(`No face for ${bee.id}.`)
      return [bee.id, await rasterOf(await response.blob(), 128)] as const
    })
  )
    .then((faces) => buildTemplates(Object.fromEntries(faces)))
    .catch((error) => {
      // Let the next try fetch again.
      templates = null
      throw error
    })
  return templates
}
