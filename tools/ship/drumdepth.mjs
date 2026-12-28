// node tools/ship/drumdepth.mjs, after arrestors.py and the manual's
// Sharp install. The four relief fields are drawn from the exact indexed
// flight geometry. Individual bytes hold height, accessibility and the
// amount of convex edge exposed to abrasion. No fixed light direction.
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { readArrestors } from '../../web/berthworks.js'

const sharp = createRequire(new URL('../../site/package.json', import.meta.url))('sharp')
const src = await readFile(new URL('../../web/media/arrestors.bin', import.meta.url))
const parts = readArrestors(src.buffer.slice(src.byteOffset, src.byteOffset + src.length))
const w = 896,
  h = 592,
  res = 2
const field = new Float32Array(w * h)
const pixels = Buffer.alloc(w * h * 12)
const sets = [
  ['office', 'recess', 'gantry', 'tender'],
  ['shunt', 'teeth', 'gantry'],
  ['hoist', 'rigging', 'gantry', 'chase', 'throat', 'drum', 'winding', 'ratchet'],
  ['buffer', 'hoses', 'gantry'],
]
function raster(key) {
  const { pos, index } = parts.get(key)
  const shift = ['drum', 'winding', 'ratchet'].includes(key) ? -72 : 0
  const x = (i) => (pos[i] + shift) * res + w / 2 - 0.5
  const y = (i) => pos[i + 1] * res + h / 2 - 0.5
  for (let i = 0; i < index.length; i += 3) {
    const a = 3 * index[i],
      b = 3 * index[i + 1],
      c = 3 * index[i + 2]
    const x0 = x(a),
      y0 = y(a),
      z = pos[a + 2]
    const xu = x(b) - x0,
      yu = y(b) - y0,
      zu = pos[b + 2] - z
    const xv = x(c) - x0,
      yv = y(c) - y0,
      zv = pos[c + 2] - z
    const det = xu * yv - xv * yu
    if (det < 1e-7) continue
    const firstX = Math.ceil(x0 + Math.min(0, xu, xv)),
      lastX = x0 + Math.max(0, xu, xv)
    const firstY = Math.ceil(y0 + Math.min(0, yu, yv)),
      lastY = y0 + Math.max(0, yu, yv)
    for (let t = firstY; t <= lastY; t++) {
      for (let s = firstX; s <= lastX; s++) {
        const u = ((s - x0) * yv - (t - y0) * xv) / det
        const v = ((t - y0) * xu - (s - x0) * yu) / det
        if (u < 0 || v < 0 || u + v > 1.0000001) continue
        const j = t * w + s
        field[j] = Math.max(field[j], z + zu * u + zv * v)
      }
    }
  }
}

// For a cosine-weighted hemisphere the obscured fraction in one
// azimuth is sin^2(alpha), alpha measured up from the local horizon.
const horizon = Array.from({ length: 16 }, (_, i) => {
  const a = (i * Math.PI) / 8
  return [0.58, 1.13, 2.1, 3.74, 6.11, 9.59, 14.99, 23.07, 35.6].map((d) => {
    const dx = Math.round(Math.cos(a) * d * res),
      dy = Math.round(Math.sin(a) * d * res)
    return { dx, dy, offset: dx + w * dy, inv: 1 / d, weight: Math.max(0, 1 - d / 43) }
  })
})
for (const [tile, names] of sets.entries()) {
  field.fill(-48)
  names.forEach(raster)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const j = y * w + x
      const top = field[j]
      let blocked = 0,
        edge = 0
      for (const ray of horizon) {
        let largest = 0,
          chamfer = 0
        for (const { dx, dy, offset, inv, weight } of ray) {
          if (x + dx < 0 || x + dx >= w || y + dy < 0 || y + dy >= h) break
          const height = field[j + offset] - top
          const slope = (height - 0.25) * inv
          if (slope > 0) {
            const s = slope * slope
            largest = Math.max(largest, (weight * s) / (1 + s))
          } else if (inv > 0.35) {
            chamfer = Math.max(chamfer, Math.min(1, (-height - 0.43) * inv) * Math.min(1, inv))
          }
        }
        blocked += largest
        edge += chamfer
      }
      // PNG is top-down. The shader uses a lower-left origin.
      const q = (x + (tile % 2) * w + (2 * h - 1 - y - (tile >> 1) * h) * 2 * w) * 3
      pixels[q] = Math.round(255 * (1 + top / 48))
      pixels[q + 1] = Math.round(63 * (1 - blocked / 16)) * 4
      pixels[q + 2] = Math.round(31 * Math.min(1, edge / 7)) * 8
    }
  }
}
const dest = fileURLToPath(new URL('../../web/media/yards/berth-depth.png', import.meta.url))
const info = await sharp(pixels, { raw: { width: 2 * w, height: 2 * h, channels: 3 } })
  .png({ compressionLevel: 9 })
  .toFile(dest)
console.log('Mooring arm relief', info.width, info.height, info.size)
