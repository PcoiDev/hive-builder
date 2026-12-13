// Builds the faces the hive draws, in public/hive-builder/faces-wide, from
// the decals in public/hive-builder/faces.
//
// A decal is a 128px square smaller than the hexagon it's drawn on, and some
// run to its edge (Tabby's stripes, Precise's bar, Commander's band): drawn
// as they are, those stop in a straight line inside the cell. Here each
// decal gets a border of PAD pixels that repeats its edge pixels outward, so
// what touches the edge carries on to the hexagon's rim, where the drawing
// clips it. The decals themselves stay as they are: the screenshot scanner
// matches against them.
//
// Run with `node scripts/pad-faces.mjs` after adding or changing a decal.

import { mkdir, readdir } from "node:fs/promises"
import path from "node:path"

import sharp from "sharp"

/** Keep in step with FACE_PAD in src/hive-builder/draw.ts. */
const PAD = 36

const root = path.resolve(import.meta.dirname, "..", "public", "hive-builder")
const from = path.join(root, "faces")
const to = path.join(root, "faces-wide")
await mkdir(to, { recursive: true })

for (const name of await readdir(from)) {
  if (!name.endsWith(".webp")) continue
  const { data, info } = await sharp(path.join(from, name))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const { width, height } = info
  const outWidth = width + PAD * 2
  const outHeight = height + PAD * 2
  const out = Buffer.alloc(outWidth * outHeight * 4)
  for (let y = 0; y < outHeight; y++) {
    // The nearest pixel of the decal: itself inside, an edge pixel outside.
    const sy = Math.min(height - 1, Math.max(0, y - PAD))
    for (let x = 0; x < outWidth; x++) {
      const sx = Math.min(width - 1, Math.max(0, x - PAD))
      data.copy(
        out,
        (y * outWidth + x) * 4,
        (sy * width + sx) * 4,
        (sy * width + sx) * 4 + 4
      )
    }
  }
  await sharp(out, { raw: { width: outWidth, height: outHeight, channels: 4 } })
    .webp({ lossless: true })
    .toFile(path.join(to, name))
}
