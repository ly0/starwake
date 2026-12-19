// Check the exported models including the simplified outline. A central
// ray misses an armour plate cutting into one side of the exhaust. Clip
// the metal triangles to the half space behind the luminous disk and
// measure their distance to the axis after projection onto its plane.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decode } from '../web/keel.js'
import { shipModel } from '../web/shipkeys.js'

function segment(a, b) {
  const dy = b[1] - a[1],
    dz = b[2] - a[2],
    len = dy * dy + dz * dz
  const t = len ? Math.min(1, Math.max(0, -(a[1] * dy + a[2] * dz) / len)) : 0
  return Math.hypot(a[1] + dy * t, a[2] + dz * t)
}
function clearance(triangle) {
  const polygon = []
  for (let i = 0; i < 3; i++) {
    const a = triangle[i],
      b = triangle[(i + 1) % 3]
    if (a[0] <= 0) polygon.push(a)
    if (a[0] <= 0 !== b[0] <= 0) {
      const t = a[0] / (a[0] - b[0])
      polygon.push([0, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
    }
  }
  let result = Infinity,
    positive = true,
    negative = true
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i],
      b = polygon[(i + 1) % polygon.length]
    const sign = a[1] * b[2] - a[2] * b[1]
    if (sign <= 0) positive = false
    if (sign >= 0) negative = false
    result = Math.min(result, segment(a, b))
  }
  return polygon.length && (positive || negative) ? 0 : result
}
// In front, crossed at the centre, hidden along one edge, and parallel.
assert.equal(
  clearance([
    [1, 1, 1],
    [1, -1, 1],
    [1, 0, -1],
  ]),
  Infinity,
)
assert.equal(
  clearance([
    [-1, 1, 1],
    [-1, -1, 1],
    [-1, 0, -2],
  ]),
  0,
)
assert.equal(
  clearance([
    [-1, 1, 1],
    [-1, -1, 1],
    [1, 0, 0],
  ]),
  0.5,
)
assert.equal(
  clearance([
    [-2, 3, 4],
    [-1, 3, 4],
    [1, 3, 4],
  ]),
  5,
)

function inspect(layer, [x, y, z, r]) {
  // thrust() uses .664 r for the emitter. The inscribed circle of the
  // coarsest twelve-sided disk covers .64 r, even after quantisation.
  const pass = 0.64 * r
  const pos = layer.attributes.position.array,
    index = layer.index.array
  for (let i = 0; i < index.length; i += 3) {
    const j = 3 * index[i],
      k = 3 * index[i + 1],
      m = 3 * index[i + 2]
    if (Math.min(pos[j], pos[k], pos[m]) > x) continue
    if (
      Math.min(pos[j + 1], pos[k + 1], pos[m + 1]) > y + pass ||
      Math.max(pos[j + 1], pos[k + 1], pos[m + 1]) < y - pass ||
      Math.min(pos[j + 2], pos[k + 2], pos[m + 2]) > z + pass ||
      Math.max(pos[j + 2], pos[k + 2], pos[m + 2]) < z - pass
    )
      continue
    const distance = clearance([j, k, m].map((t) => [pos[t] - x, pos[t + 1] - y, pos[t + 2] - z]))
    if (distance < pass)
      throw Error('Triangle ' + i / 3 + ' leaves ' + (distance / r).toFixed(3) + ' radii')
  }
}

// Find both rims independently. The two detail levels are recentered
// separately along X, so a near-model offset is unsafe on its proxy.
function disk(lights, [px, y, z, r], far) {
  const v = lights.attributes.position.array,
    planes = new Map()
  for (let i = 0; i < v.length; i += 3) {
    const x = v[i]
    if (
      Math.abs(x - px) > 0.234 ||
      Math.abs(Math.hypot(v[i + 1] - y, v[i + 2] - z) - 0.664 * r) > 0.000231
    )
      continue
    if (!planes.has(x)) planes.set(x, new Set())
    const angle = Math.atan2(v[i + 2] - z, v[i + 1] - y)
    const n = far ? 12 : 28
    planes.get(x).add((Math.round((n * angle) / (2 * Math.PI)) + n) % n)
  }
  const rims = [...planes]
    .filter(([, ring]) => ring.size === (far ? 12 : 28))
    .map(([x]) => x)
    .sort((a, b) => a - b)
  assert.equal(rims.length, 2, 'Expected a pair of complete circular rims')
  assert(Math.abs(rims[1] - rims[0] - 0.055 * r) < 0.00027)
  const start = rims[0] - 0.007 * r
  if (!far) assert(Math.abs(start - px) < 0.00018, 'Thrust origin out of alignment')
  return [start, y, z, r]
}

const root = 'web/media/hulls/'
const manifest = JSON.parse(readFileSync(root + 'manifest.json'))
const { hulls } = JSON.parse(readFileSync('internal/sim/catalog.json'))
let tested = 0
for (let hull = 100; hull <= 127; hull++) {
  const model = shipModel(hull)
  const { drives } = manifest[model]
  assert(drives.length)
  for (const far of [false, true]) {
    const file = root + model + (far ? '-far' : '') + '.bin'
    const { layers } = decode(new Uint8Array(readFileSync(file)).buffer, null)
    for (const [k, drive] of drives.entries()) {
      try {
        inspect(layers[0], disk(layers[1], drive, far))
        tested++
      } catch (error) {
        throw Error(hulls[hull].code + ' outlet ' + (k + 1) + ' in ' + file, { cause: error })
      }
    }
    layers.forEach((x) => x.dispose())
  }
}
console.log('PASS', tested, 'exhaust planes, emitter alignment and clearance')
