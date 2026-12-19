// Recesses in structural material. Every original corner remains on
// the assembly. The new jambs and overlapping lips are strictly inside.
import * as T from 'three'
const V = () => new T.Vector3()
const limit = (x, a, b) => Math.min(b, Math.max(a, x))
// The index is in quad corners, shared by the four stream attributes.
function corners(pos, i) {
  return [0, 1, 2, 3].map((n) => V().fromArray(pos, 3 * (i + n)))
}
// A face that is exactly an integral number of bays must choose the same
// topology in Chromium and in the offline JS engine. Sub-micrometre
// variations in trig functions cannot be allowed to add a whole louvre.
const measured = (x) => Math.round(x * 1e6) / 1e6
function catalog(blocks, pos, tex) {
  const entries = []
  for (let j = 0; j < blocks.length; j += 2) {
    const i = blocks[j],
      thickness = blocks[j + 1]
    const [a, b, c, d] = corners(pos, i)
    const x = b.clone().sub(a)
    const y = d.clone().sub(a)
    const n = x.clone().cross(y).normalize()
    const u = measured(Math.min(x.length(), d.distanceTo(c))),
      v = measured(Math.min(y.length(), c.distanceTo(b)))
    const width = Math.min(u, v)
    if (width < 17 || Math.max(u, v) > width * 19) continue
    const glass = tex[2 * i + 1] < 0.49
    const seed = (Math.imul((i >>> 2) ^ 257, 0x9e3779b9) >>> 0) / 4294967296
    // Prefer outer, visible faces but retain detail on inner walls.
    const outward = measured(a.dot(n))
    const score = u * v * (glass ? 1.36 : 1) * (0.68 + seed * 0.58) * (outward < 0 ? 0.54 : 1)
    const depth = Math.min(0.26 * thickness, width * 0.14, 6.5)
    entries.push({ i, n, u, v, width, depth, glass, seed, score })
  }
  return entries
    .sort((a, b) => Math.round(b.score * 10) - Math.round(a.score * 10) || a.i - b.i)
    .slice(0, 336)
}

export function cutPlates(blocks, pos, col, tex, indices) {
  const items = catalog(blocks, pos, tex)
  for (const item of items) {
    const { i, n, u, v, width, depth, glass, seed } = item
    const quad = corners(pos, i)
    const [a, b, c, d] = quad
    const paint = col.slice(3 * i, 3 * i + 3)
    const steel = [0.209, 0.249, 0.274],
      alloy = [0.536, 0.513, 0.457],
      carbon = [0.035, 0.047, 0.067],
      seal = [0.012, 0.018, 0.025]
    const cap = seed > 0.74 ? [0.52, 0.26, 0.071] : seed > 0.45 ? steel : alloy
    const P = (x, y, z) =>
      a
        .clone()
        .lerp(b, x)
        .lerp(d.clone().lerp(c, x), y)
        .addScaledVector(n, -depth * z)
    const ring = (l, k, r, h, z) => [P(l, k, z), P(r, k, z), P(r, h, z), P(l, h, z)]
    let replace = true
    function panel(points, color, lit = false) {
      const next = replace ? i : pos.length / 3
      if (!replace) indices.push(next, next + 1, next + 2, next, next + 2, next + 3)
      const origin = tex[2 * i]
      const st = lit ? 0.15 : 0.63
      const ds = points[0].distanceTo(points[1]) / 490
      const dt = Math.min(0.29, points[0].distanceTo(points[3]) / 490)
      for (let k = 0; k < 4; k++) {
        const base = next + k
        points[k].toArray(pos, base * 3)
        col[3 * base] = color[0]
        col[3 * base + 1] = color[1]
        col[3 * base + 2] = color[2]
        tex[2 * base] = origin + (k === 1 || k === 2 ? ds : 0)
        tex[2 * base + 1] = st + (k > 1 ? dt : 0)
      }
      replace = false
    }
    function skirt(from, to, color) {
      for (let p = 0; p < 4; p++) {
        const q = (p + 1) & 3
        panel([from[p], from[q], to[q], to[p]], color)
      }
    }
    const edge = limit(width * (glass ? 0.052 : 0.091), 1.2, 6)
    const side = edge / u,
      top = edge / v
    const at = (s, z) => ring(side * s, top * s, 1 - side * s, 1 - top * s, z)
    const lintel = at(0.812, 0.024),
      gasket = at(1, 0.49)
    skirt(quad, lintel, paint)
    skirt(lintel, gasket, seed > 0.88 ? cap : steel)
    const inner = at(1.34, 1)
    skirt(gasket, inner, carbon)
    if (glass) {
      const bank = at(1.43, 0.73)
      skirt(inner, bank, cap)
      const slots = Math.min(5, Math.floor(u / 68))
      if (slots <= 1) panel(bank, paint, true)
      else {
        const min = side * 1.43,
          w = (1 - 2 * min) / slots,
          h = top * 1.43
        const rail = Math.min(2.5 / u, w * 0.082)
        for (let j = 0; j < slots; j++) {
          const x0 = min + j * w,
            x1 = x0 + w
          panel(
            ring(j ? x0 + rail : x0, h, j + 1 === slots ? x1 : x1 - rail, 1 - h, 0.73),
            paint,
            true,
          )
          if (j === 0) continue
          const column = (x, z, x2, z2) => [P(x, h, z), P(x2, h, z2), P(x2, 1 - h, z2), P(x, 1 - h, z)]
          panel(column(x0 - rail, 0.73, x0 - rail * 0.64, 0.15), steel)
          panel(column(x0 - rail * 0.64, 0.15, x0 + rail * 0.64, 0.15), cap)
          panel(column(x0 + rail * 0.64, 0.15, x0 + rail, 0.73), steel)
        }
      }
    } else if (seed < 0.276 && width > 26) {
      // A bank of oblique cooling vanes with dark reveals between them.
      const rows = limit(Math.floor(v / 13), 3, 8)
      const l = side * 1.34,
        bottom = top * 1.34
      const pitch = (1 - 2 * bottom) / rows
      const strip = (t, z, t2, z2) => [P(l, t, z), P(1 - l, t, z), P(1 - l, t2, z2), P(l, t2, z2)]
      for (let step = 0; step < rows; step++) {
        const y = step * pitch + bottom
        panel(strip(y, 1, y + pitch * 0.27, 1), seal)
        panel(strip(y + pitch * 0.27, 1, y + pitch * 0.36, 0.2), carbon)
        panel(strip(y + pitch * 0.36, 0.2, y + pitch * 0.49, 0.2), cap)
        panel(strip(y + pitch * 0.49, 0.2, y + pitch, 1), steel)
      }
    } else {
      const rim = at(1.42, 0.24)
      skirt(inner, rim, cap)
      const bed = at(1.66, 0.39)
      skirt(rim, bed, seed > 0.45 ? paint : steel)
      panel(bed, paint)
    }
  }
  return items.length
}
