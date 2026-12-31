import * as T from 'three'
import { V } from './course.js'

// The factory flight-deck asset has an opaque back wall immediately
// behind its moving doors. Bore the reload galleries into this copy of
// the actual metal and lamp meshes. The same triangles are then used
// for contact tests, the visible pass and shadows. No shader cutout.
const planned = new WeakMap()
function pocket(src, matrix) {
  const points = src.attributes.position
  const ids = src.index.array,
    count = src.index.count
  const local = new Float32Array(points.count * 3)
  const code = new Uint8Array(points.count)
  const p = V()
  for (let i = 0; i < points.count; i++) {
    p.fromBufferAttribute(points, i).applyMatrix4(matrix)
    p.toArray(local, i * 3)
    code[i] =
      (p.x < -1 ? 1 : p.x > 1 ? 2 : 0) | (p.y < -1 ? 4 : p.y > 1 ? 8 : 0) | (p.z < -1 ? 16 : p.z > 1 ? 32 : 0)
  }
  const triangles = [],
    added = [],
    cuts = []
  // Each added vertex is an interpolation of an earlier edge. Reuse the
  // same parameters for position, normals, UVs, paint and runway lights.
  const value = (i, axis) => (i < points.count ? local[3 * i + axis] : added[(i - points.count) * 3 + axis])
  function edge(a, b, t) {
    if (t <= 0.0000001) return a
    if (t >= 0.9999999) return b
    const id = points.count + cuts.length
    for (let j = 0; j < 3; j++) added.push(value(a, j) * (1 - t) + value(b, j) * t)
    cuts.push({ a, b, t })
    return id
  }
  for (let i = 0; i < count; i += 3) {
    const a = ids[i],
      b = ids[i + 1],
      c = ids[i + 2]
    if (code[a] & code[b] & code[c]) {
      triangles.push(a, b, c)
      continue
    }
    if (!(code[a] | code[b] | code[c])) continue
    let poly = [a, b, c]
    for (let face = 0; face < 6 && poly.length >= 3; face++) {
      const outside = [],
        inside = []
      const axis = face >> 1,
        sign = face % 2 ? 1 : -1
      let last = poly[poly.length - 1]
      let d = 1 - sign * value(last, axis)
      for (const next of poly) {
        const f = 1 - sign * value(next, axis)
        if (d < 0 !== f < 0) {
          const k = edge(last, next, d / (d - f))
          outside.push(k)
          inside.push(k)
        }
        if (f < 0) outside.push(next)
        else inside.push(next)
        last = next
        d = f
      }
      for (let j = 2; j < outside.length; j++) {
        const u = outside[0],
          v = outside[j - 1],
          w = outside[j]
        if (u !== v && v !== w && w !== u) triangles.push(u, v, w)
      }
      poly = inside
    }
  }
  const geo = new T.BufferGeometry()
  for (const [name, attr] of Object.entries(src.attributes)) {
    const n = attr.itemSize
    const data = new attr.array.constructor((points.count + cuts.length) * n)
    data.set(attr.array)
    for (const [k, { a, b, t }] of cuts.entries())
      for (let j = 0; j < n; j++)
        data[(points.count + k) * n + j] = data[a * n + j] * (1 - t) + data[b * n + j] * t
    geo.setAttribute(name, new T.BufferAttribute(data, n, attr.normalized))
  }
  geo.setIndex(triangles)
  return geo
}

export function deckFrame(lock) {
  const scale = lock[6]
  const lip = V().fromArray(lock)
  const axis = V().fromArray(lock, 3).normalize()
  const starboard = axis.clone().cross(V(0, 1)).normalize()
  const up = starboard.clone().cross(axis).normalize()
  return { lip, axis, starboard, up, scale }
}

export function rearm(actor) {
  const solid = actor.obj.userData.solid
  const locks = solid.userData.flightLocks
  if (!locks) return
  const bays = locks.filter((v) => v[3] > 0)
  for (const mesh of solid.children[0].children.slice(0, 2)) {
    const original = mesh.geometry
    let lined = planned.get(original)
    if (!lined) {
      lined = original
      for (const lock of bays) {
        const { lip, axis, up, starboard, scale } = deckFrame(lock)
        const matrix = new T.Matrix4().makeBasis(axis, up, starboard)
        matrix.scale(V(0.354, 0.122, 0.251).multiplyScalar(scale))
        matrix.setPosition(lip.addScaledVector(axis, -0.692 * scale).addScaledVector(up, -0.009 * scale))
        lined = pocket(lined, matrix.invert())
      }
      planned.set(original, lined)
    }
    mesh.geometry = lined
  }
}
