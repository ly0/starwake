// Continuous clearance for the two coaxial bearings on a carrier. A face
// revolving about an axis has the same (axial, radial) projection at *all*
// angles. Enclose the actual triangles in short annular bands and prove
// that these supersets are disjoint, including the illuminated surfaces.
import * as T from 'three'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { decode } from '../web/keel.js'
import { separateRotors } from '../web/rotors.js'
import { shipModel } from '../web/shipkeys.js'
const V = T.Vector3
const manifest = JSON.parse(readFileSync('web/media/hulls/manifest.json'))
const [staged, keys] = process.argv.slice(2)
const root = staged || 'web/media/hulls'
const dot = (a, b) => a.x * b.x + a.y * b.y
const cross = (a, b) => a.x * b.y - a.y * b.x
function edge(a, b) {
  const x = b.x - a.x,
    y = b.y - a.y
  const t = Math.min(1, Math.max(0, -(a.x * x + a.y * y) / (x * x + y * y || 1)))
  return Math.hypot(a.x + x * t, a.y + y * t)
}
function range(a, b, c) {
  const ab = cross(a, b),
    bc = cross(b, c),
    ca = cross(c, a)
  const inside = (ab > 0 && bc > 0 && ca > 0) || (ab < 0 && bc < 0 && ca < 0)
  return [
    Math.min(a.z, b.z, c.z),
    Math.max(a.z, b.z, c.z),
    inside ? 0 : Math.min(edge(a, b), edge(b, c), edge(c, a)),
    Math.sqrt(Math.max(dot(a, a), dot(b, b), dot(c, c))),
  ]
}
assert.equal(range(new V(2, 0), new V(-1, 2), new V(-1, -2))[2], 0)
assert.equal(range(new V(1, -2), new V(1, 2), new V(2, 0))[2], 1)
function cut(a, b) {
  return new V().lerpVectors(a, b, 0.5)
}
function subdivide(a, b, c, child) {
  const ab = cut(a, b),
    bc = cut(b, c),
    ca = cut(c, a)
  child(a, ab, ca)
  child(b, bc, ab)
  child(c, ca, bc)
  child(ab, bc, ca)
}
let total = 0
for (const k of keys?.split(',').map(Number) || [186, 190, 191]) {
  const id = shipModel(k)
  const spec = staged ? JSON.parse(readFileSync(join(root, id + '.json'))) : manifest[id]
  const { layers } = decode(new Uint8Array(readFileSync(join(root, id + '.bin'))).buffer, null)
  const box = new T.Box3()
  for (const g of layers) box.union(new T.Box3().setFromBufferAttribute(g.attributes.position))
  const m = spec.length / (box.max.x - box.min.x)
  const rotors = separateRotors(layers, spec.rotors)
  assert.equal(rotors.length, 2)
  const { pivot, axis } = rotors[0]
  const normal = new V(Math.abs(axis.x) < 0.999 ? 1 : 0, Math.abs(axis.x) < 0.999 ? 0 : 1, 0)
    .cross(axis)
    .normalize()
  const transform = new T.Matrix4()
    .makeBasis(normal, new V().crossVectors(axis, normal), axis)
    .setPosition(pivot)
    .invert()
  const step = 2 / m,
    pad = 0.25 / m
  const bin = (v) => Math.floor(v / step)
  const all = []
  let seen = 0
  function faces(g, p, fn) {
    const a = new V(),
      b = new V(),
      c = new V(),
      index = g.index.array
    const corrected = transform.clone().multiply(new T.Matrix4().makeTranslation(...p.toArray()))
    const pts = g.attributes.position.clone().applyMatrix4(corrected)
    for (let j = 0; j < index.length; j += 3) {
      fn(
        a.fromBufferAttribute(pts, index[j]),
        b.fromBufferAttribute(pts, index[j + 1]),
        c.fromBufferAttribute(pts, index[j + 2]),
      )
      seen++
    }
  }
  for (const group of rotors) {
    assert(axis.distanceTo(group.axis) < 1e-8)
    assert(group.pivot.clone().sub(pivot).cross(axis).length() < 1e-8)
    const bands = new Map()
    let bottom = Infinity,
      top = -Infinity
    function record(a, b, c) {
      const [lo, hi, r, R] = range(a, b, c)
      if (hi - lo > step * 5 && R - r > step * 5) return subdivide(a, b, c, record)
      bottom = Math.min(bottom, lo - pad)
      top = Math.max(top, hi + pad)
      for (let z = bin(lo - pad); z <= bin(hi + pad); z++) {
        const v = bands.get(z)
        bands.set(z, [Math.min(v?.[0] ?? Infinity, r - pad), Math.max(v?.[1] ?? 0, R + pad)])
      }
    }
    for (const g of [group.steel, group.light]) faces(g, group.pivot, record)
    for (const other of all) {
      for (const [z, [r, R]] of bands) {
        const q = other.bands.get(z)
        assert(!q || r > q[1] || R < q[0], k + ' moving surfaces overlap at ' + z)
      }
    }
    all.push({ bands, bottom, top, name: group.name })
  }
  function clear(a, b, c, level = 0) {
    for (const { bands, bottom, top, name } of all) {
      if (Math.min(a.z, b.z, c.z) > top || Math.max(a.z, b.z, c.z) < bottom) continue
      const [lo, hi, r, R] = range(a, b, c)
      for (let i = bin(Math.max(lo, bottom)); i <= bin(Math.min(hi, top)); i++) {
        const s = bands.get(i)
        if (!s || r > s[1] || R < s[0]) continue
        if (level === 7)
          throw Error(
            k +
              ' ' +
              name +
              ' fixed face touches swept band ' +
              [lo, hi, r, R].map((x) => x.toFixed(4)) +
              ' / ' +
              s,
          )
        return subdivide(a, b, c, (x, y, z) => clear(x, y, z, level + 1))
      }
    }
  }
  for (const g of layers) faces(g, new V(), clear)
  // A translating panel sweeps a prism. Bound axial and radial motion
  // around the middle of the stroke, bisecting only ambiguous strokes.
  // The shaft bins cover the full turn, independent of shutter timing.
  function sweep(triangle, step, h = 0) {
    const half = step.clone().multiplyScalar(0.5)
    const middle = triangle.map((v) => v.clone().add(half))
    let [lo, hi, r, R] = range(...middle)
    lo -= Math.abs(half.z)
    hi += Math.abs(half.z)
    r -= Math.hypot(half.x, half.y)
    R += Math.hypot(half.x, half.y)
    for (const { bands, bottom, top, name } of all) {
      if (lo > top || hi < bottom) continue
      for (let i = bin(Math.max(lo, bottom)); i <= bin(Math.min(hi, top)); i++) {
        const row = bands.get(i)
        if (!row || row[1] < r || row[0] > R) continue
        assert(h < 10, k + ' ' + name + ' door sweep overlaps shaft')
        sweep(triangle, half, h + 1)
        sweep(middle, half, h + 1)
        return
      }
    }
  }
  for (const panel of spec.shutters) {
    const offset = new V(...panel.travel).applyMatrix3(new T.Matrix3().setFromMatrix4(transform))
    for (const [i, key] of ['steel', 'light'].entries()) {
      const g = layers[i]
      const [first, count] = panel[key]
      for (let j = first; j < first + count; j += 3) {
        const triangle = [0, 1, 2].map((t) =>
          new V().fromBufferAttribute(g.attributes.position, g.index.array[j + t]).applyMatrix4(transform),
        )
        sweep(triangle, offset)
      }
    }
  }
  assert.equal(seen, spec.triangles)
  total += seen
  console.log(
    'PASS all angles',
    k,
    seen,
    'triangles',
    all.map((g) => g.bands.size),
    'swept bands',
  )
}
console.log('PASS carrier bearings', total)
