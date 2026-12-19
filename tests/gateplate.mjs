import assert from 'node:assert/strict'
import { gatePixels } from '../web/gateplate.js'
import { structure, dimensions } from '../web/dimensions.js'
import { observer } from '../web/orbitalframe.js'
import { plateWidth, objectScale } from '../web/proportions.js'
import { game } from './harness.mjs'
const samples = [
  [0, 32],
  [0, 33],
  [0, 34],
  [0, 35],
  [0, 36],
  [16, 28],
  [3661, 31],
]
const n = 896
let error = 0
const sizes = []
const check = (id, way, data) => {
  const info = structure(id, way, {})
  const k = n / (objectScale(info.e, info.style) * plateWidth('gate', info.style))
  const exact = dimensions(info.points, observer(0, 0))
  let left = n,
    right = 0,
    top = n,
    bottom = 0,
    pixels = 0
  for (let i = 0; i < n * n; i++) {
    if (data[i * 4 + 3] !== 255) continue
    const x = i % n,
      y = Math.floor(i / n)
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
    pixels++
  }
  assert(left > 0 && right < n - 1 && top > 0 && bottom < n - 1 && pixels > 17500)
  const actual = { left, right, top, bottom }
  for (const key in actual) {
    const diff = Math.abs(exact[key] * k + n * 0.5 - 0.5 - actual[key])
    error = Math.max(error, diff)
    assert(diff < 3, JSON.stringify({ id, way, diff, key }))
  }
  return pixels
}
for (const [id, way] of samples) {
  const data = gatePixels(structure(id, way, {}).axis, n)
  sizes.push(check(id, way, data))
}
// Opposite ends have identical absolute elevation, but present opposite
// sides of asymmetric detail, so the opaque area can differ at the rim.
assert(sizes[4] < sizes[2] / 2 && Math.abs(sizes[5] / sizes[2] - 1) < 0.001)
console.log('PASS physical hull on north-up plans including former plate angles and reverse link', {
  sizes,
  error,
})
// Exercise actual textures, cache eviction and reentry without a GPU.
await game(
  async (pilot) => {
    const { p } = await pilot(1072, 748)
    const result = await p.evaluate(async (input) => {
      const { gatePlate } = await import('/gateplate.js')
      const { linkAxis } = await import('/gateaxis.js')
      function plate([id, way]) {
        const a = gatePlate(linkAxis(id, way)),
          b = gatePlate(linkAxis(id, way))
        let opaque = 0,
          hash = 0
        const data = a.getContext('2d').getImageData(0, 0, a.width, a.height).data
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] === 255) opaque++
          hash = (Math.imul(hash, 31) + data[i] + 3 * data[i + 1] + data[i + 2]) | 0
        }
        return { cached: a === b, opaque, hash }
      }
      return input.concat([input[0]]).map(plate)
    }, samples)
    assert(result.every((q) => q.cached))
    assert.deepEqual(
      result.slice(0, -1).map((q) => q.opaque),
      sizes,
    )
    assert.equal(result[0].hash, result.at(-1).hash)
    assert.equal(new Set(result.map((q) => q.hash)).size, samples.length)
    console.log('PASS textured unaccelerated plates, distinct sites, eviction and rebuild')
  },
  { gpu: false },
)
