// Test the two shipped game meshes, not only the shipwright's reference
// curves. The entire rectangular channel must be empty from the internal
// latch to open space. Material on either side or above/below is allowed.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import * as T from 'three'
import { decode } from '../web/keel.js'
import { shipModel } from '../web/shipkeys.js'

const [path, filter] = process.argv.slice(2)
const base = path || 'web/media/hulls'
const read = (name) => JSON.parse(readFileSync(name))
const { hulls } = read('internal/sim/catalog.json')
const full = read('web/media/hulls/manifest.json')
const routes = [
  [0.62, 0.12, 1],
  [0.62, 0.12, -1],
  [-0.48, -0.08, 1],
  [-0.48, -0.08, -1],
  [1, 0.3, 0],
]
const checks = { ships: 0, locks: 0, vertices: 0, triangles: 0 }
let errors = 0
const V = T.Vector3
const starboard = new V(),
  up = new V(),
  fore = new V(),
  point = new V(),
  origin = new V(),
  axis = new V(0, 1, 0)
const triangle = new T.Triangle(),
  test = new T.Box3(),
  position = new V(),
  color = new T.Color()
const ray = new T.Ray(new V(0, 0, 0), new V(-1, 0, 0))
const zero = new V()
const rnd = (v) => v.toArray().map((n) => +n.toFixed(4))
function check(layers, lock, m, tag) {
  const hit = new Map()
  let n = 0,
    depth = Infinity,
    furthest = -Infinity,
    warning = ''
  const size = lock[6]
  origin.fromArray(lock)
  fore.fromArray(lock, 3)
  starboard.crossVectors(axis, fore).normalize()
  up.crossVectors(fore, starboard)
  // Include one metre for the packed vertices. The half-width and
  // half-height bounds cover all fighter racks, including a full wing.
  test.min.set(-0.307 * size, -Math.max(0.091 * size, 22 / m), -Math.max(0.221 * size, 62 / m))
  test.max.set(12, -test.min.y, -test.min.z)
  const transform = new T.Matrix4().makeBasis(fore, up, starboard).setPosition(origin).invert()
  for (const g of layers) {
    const pts = g.attributes.position.clone().applyMatrix4(transform)
    const f = g.index.array
    checks.vertices += pts.count
    for (let i = 0; i < f.length; i += 3) {
      triangle.a.fromBufferAttribute(pts, f[i])
      triangle.b.fromBufferAttribute(pts, f[i + 1])
      triangle.c.fromBufferAttribute(pts, f[i + 2])
      const { a, b, c } = triangle
      if (
        Math.max(a.y, b.y, c.y) < test.min.y ||
        Math.min(a.y, b.y, c.y) > test.max.y ||
        Math.max(a.z, b.z, c.z) < test.min.z ||
        Math.min(a.z, b.z, c.z) > test.max.z
      )
        continue
      if (ray.intersectTriangle(a, b, c, false, point)) depth = Math.min(depth, point.distanceTo(zero))
      if (!test.intersectsTriangle(triangle)) continue
      n++
      const shade = color.fromBufferAttribute(g.attributes.color, f[i]).getHexString()
      hit.set(shade, (hit.get(shade) || 0) + 1)
      if (Math.max(a.x, b.x, c.x) <= furthest) continue
      furthest = Math.max(a.x, b.x, c.x)
      position.fromBufferAttribute(g.attributes.position, f[i])
      warning =
        'layer ' +
        layers.indexOf(g) +
        ' ' +
        rnd(position) +
        ' local ' +
        rnd(a) +
        ' ' +
        rnd(b) +
        ' ' +
        rnd(c) +
        ' #' +
        color.fromBufferAttribute(g.attributes.color, f[i]).getHexString()
    }
  }
  if (n || depth < 0.307 * size || depth > 0.605 * size) {
    console.error(tag, n, [...hit], 'intersections, centre depth', +(depth / size).toFixed(3), warning)
    errors++
  }
}
for (const [i, h] of hulls.entries()) {
  if (!['CV', 'CC', 'SC', 'XC'].includes(h.line)) continue
  if (filter && !filter.split(',').includes(String(i))) continue
  const id = shipModel(i)
  const spec = path ? read(join(base, id + '.json')) : full[id]
  const total = h.capital === 2 ? 5 : 4
  assert.equal(spec.locks?.length, total, h.code)
  checks.ships++
  for (const [tube, L] of spec.locks.entries()) {
    assert.equal(L.length, 7)
    assert(L.every(Number.isFinite) && L[6] > 0)
    assert(fore.fromArray(L, 3).distanceTo(new V(...routes[tube]).normalize()) < 2e-6)
    checks.locks++
  }
  for (const suffix of ['', '-far']) {
    const { layers } = decode(new Uint8Array(readFileSync(join(base, id + suffix + '.bin'))).buffer, null)
    const box = new T.Box3()
    for (const g of layers) {
      g.computeBoundingBox()
      box.union(g.boundingBox)
      checks.triangles += g.index.count / 3
    }
    const metres = h.length / (box.max.x - box.min.x)
    for (const [k, lock] of spec.locks.entries()) check(layers, lock, metres, h.code + suffix + ' #' + (k + 1))
    for (const g of layers) g.dispose()
  }
}
assert.equal(errors, 0)
if (!filter) assert(checks.ships === 14 && checks.locks === 62)
console.log('PASS flight channels', JSON.stringify(checks))
