// The runtime ships and the optical tags share the baked convex hulls.
// Draw a calibrated silhouette in tactical mode as well. Measurements
// continue to use the transponder centre, including a partially hidden hull.
import { hullAxes } from './hullaxes.js'
import { faceAngles } from './spatial.js'
import { vesselID } from './vessels.js'

export function commanded(e) {
  const { bearing = 0, pitch = 0 } = faceAngles(e.face) || {}
  const y = (Math.PI / 2 - bearing) * 0.5,
    z = pitch * 0.5
  const sy = Math.sin(y),
    cy = Math.cos(y),
    sz = Math.sin(z),
    cz = Math.cos(z)
  return { x: sy * sz, y: sy * cz, z: cy * sz, w: cy * cz }
}
export function hullOutline(q, view, flat) {
  const h = hullAxes[vesselID(q.e)]
  const { x, y, z, w } = q.attitude || commanded(q.e)
  const k = q.length * 1e-8
  const xx = (1 - 2 * (y * y + z * z)) * k,
    xy = 2 * (x * y - z * w) * k,
    xz = 2 * (x * z + y * w) * k
  const yx = 2 * (x * y + z * w) * k,
    yy = (1 - 2 * (x * x + z * z)) * k,
    yz = 2 * (y * z - x * w) * k
  const zx = 2 * (x * z - y * w) * k,
    zy = 2 * (y * z + x * w) * k,
    zz = (1 - 2 * (x * x + y * y)) * k
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  const pts = flat ? [] : null
  for (let i = 0; i < h.length; i += 3) {
    const a = h[i],
      b = h[i + 1],
      c = h[i + 2]
    const u = view.project([
      q.p[0] + xx * a + xy * b + xz * c,
      q.p[1] + yx * a + yy * b + yz * c,
      q.p[2] + zx * a + zy * b + zz * c,
    ])
    left = Math.min(left, u.x)
    right = Math.max(right, u.x)
    top = Math.min(top, u.y)
    bottom = Math.max(bottom, u.y)
    if (pts) pts.push(u)
  }
  return { left, right, top, bottom, pts }
}

export function convex(list) {
  const chain = (sorted) => {
    const out = []
    for (const p of sorted) {
      while (out.length > 1) {
        const a = out.at(-2),
          b = out.at(-1)
        if ((b.x - a.x) * (p.y - a.y) > (b.y - a.y) * (p.x - a.x)) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  list.sort((a, b) => a.x - b.x || a.y - b.y)
  return chain(list).concat(chain(list.reverse()))
}
