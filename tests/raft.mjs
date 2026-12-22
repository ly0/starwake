import assert from 'node:assert/strict'
import { Crust } from '../web/crust.js'
import { dot3, basis, unitPoint, offsetPoint } from '../web/geodesy.js'
import { line, stride } from '../web/heightfield.js'
import { volcanicFrame, packFloor } from '../web/magma.js'
import { chartworld } from './chartworld.mjs'

// A point seen at different oblique angles must have the same material
// coordinates. Cross both floating origins, plus a longitude seam.
const { chart } = await chartworld('cameraProof/cinder')
const c = new Crust(chart)
let rows = 0,
  worst = 0,
  seams = 0
for (const source of [
  c,
  ...[Math.PI / 2, -Math.PI / 2, 0.57, -0.53].map((lat, i) => {
    const p = [lat, Math.PI - 1e-6]
    return {
      pads: [unitPoint(p, c.R)],
      stoneAxes: [basis(p)],
      chart: { sites: [{ at: p }] },
      seed: i << 12,
      R: c.R,
    }
  }),
])
  for (const [site, pad] of source.chart.sites.entries()) {
    for (let i = 0; i < 12; i++)
      for (let j = -28; j <= 28; j++) {
        const angle = (Math.PI * i) / 6
        const radius = j * 614.295
        const at = offsetPoint(pad.at, Math.sin(angle) * radius, Math.cos(angle) * radius, source.R)
        const f = volcanicFrame(source, at)
        assert.equal(f.site, site)
        assert(Math.abs(f.east) <= 2 && Math.abs(f.north) <= 2)
        assert(Math.abs(dot3(f.along, f.across)) < 1e-12)
        const here = unitPoint(at, source.R)
        const local = basis(at)
        for (const [e, n] of [
          [0.3, 0.2],
          [14, -16],
          [-28, 639],
          [37, -416],
          [-270, 40],
          [842, -211],
        ]) {
          const there = offsetPoint(at, e, n, source.R)
          const b = volcanicFrame(source, there)
          const d = unitPoint(there, source.R).map((p, k) => p - here[k])
          const point = [dot3(d, local.e), dot3(d, local.u), -dot3(d, local.n)]
          const error = (axis, off, cell, ref) => {
            const v = dot3(axis, point) + off + ((4 * cell) % 16384) - ref
            if (Math.abs(v) > 8192) seams++
            return Math.abs(v - Math.round(v / 16384) * 16384)
          }
          worst = Math.max(worst, error(f.along, f.east, f.x, b.u), error(f.across, f.north, f.y, b.v))
          rows++
        }
      }
  }
assert(rows > 20000 && seams > 200 && worst < 1e-6)

const bed = new Float32Array(stride * line * line).fill(NaN)
const bytes = new Uint8Array(2 * line * line)
let quantization = 0
for (let i = 0; i < line * line; i++) bed[stride * i + 3] = (i * 0.0147 - 173) * (i & 1 ? -1 : 1)
packFloor(bytes, bed)
let wet = 0
for (let i = 0; i < line * line; i++) {
  const raw = bed[stride * i + 3]
  const h = Math.min(1023.96875, Math.max(-1024, raw))
  const value = (bytes[2 * i] * 256 + bytes[2 * i + 1] - 32768) / 32
  quantization = Math.max(quantization, Math.abs(h - value))
  if (raw < -0.016) {
    assert(value < 0)
    wet++
  }
  if (raw > 0.016) assert(value > 0)
}
assert(quantization <= 1 / 64)
console.log({ rows, seams, worst, posts: bytes.length / 2, wet, quantization })
