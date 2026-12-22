import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { coastField } from '../web/pali.js'
import { Crust, offsetPoint } from '../web/crust.js'
import { groundBlock, shift, stride } from '../web/heightfield.js'
import { chartworld } from './chartworld.mjs'

const bytes = await readFile(new URL('../internal/sim/pali.bin', import.meta.url))
const tile = coastField()
assert.equal(tile.length, 768 * 768)
assert.equal(bytes.length, tile.length * 2)
assert.equal(
  createHash('sha256').update(bytes).digest('hex'),
  '79c5f6107632697b151957da90b20e1ecf7bed06082307fb024d8cfe6b181543',
)
for (let i = 0; i < tile.length; i++) assert.equal(tile[i], bytes.readInt16LE(2 * i))

const { chart } = await chartworld('cameraProof/coral')
const c = new Crust(chart),
  home = chart.sites[2].at
const at = (x, y) => offsetPoint(home, x, y, c.R)
const along = (deg, d) => {
  const a = (deg * Math.PI) / 180
  const p = at(d * Math.sin(a), d * Math.cos(a))
  const { h, water, wet } = c.surface(p)
  assert.equal(c.level(p), Math.max(h, water))
  assert.equal(wet, h <= water)
  return h
}
const head = along(300, 3890),
  bay = along(150, 1800),
  offshore = along(150, 4800)
assert(head > 850 && bay < 0 && bay > -25 && offshore < -120)
const spans = []
for (let deg = 0; deg < 360; deg += 2) {
  let shore = 0
  for (let d = 165; d <= 1900; d += 5) {
    if (along(deg, d) <= 0) {
      shore = d
      break
    }
  }
  if (shore > 0) spans.push(shore)
}
assert(spans.length > 140 && Math.max(...spans) - Math.min(...spans) > 340)
let dry = 0,
  wet = 0,
  shared = 0
// Move across the shallows and the entrance of the boat channel at
// three resolutions. Wetness is derived from local stage, not sea level.
const values = new Map()
const build = groundBlock(c, home)
for (const step of [2, 4, 8]) {
  const size = step * shift
  for (let z = -256; z < 512; z += size) {
    for (let x = 384; x < 896; x += size) {
      const { vertices } = build(x, z, step, 0)
      for (let j = 0; j <= shift; j++)
        for (let k = 0; k <= shift; k++) {
          const key = (z + j * step) * 4096 + x + k * step
          const off = (j * (shift + 1) + k) * stride
          const prev = values.get(key)
          if (prev) {
            for (let ch = 0; ch < 7; ch++) assert.equal(vertices[off + ch], prev[ch])
            shared++
          } else values.set(key, vertices.slice(off, off + 7))
          if (vertices[off + 3] < 0) wet++
          else dry++
        }
    }
  }
}
console.log({ head, bay, offshore, land: [Math.min(...spans), Math.max(...spans)], dry, wet, shared })
assert(dry > 10000 && wet > 10000 && shared > 23000)
