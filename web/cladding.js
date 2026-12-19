// Rolled panels for the large, uninterrupted load-bearing shells. Each
// station supplies its own sections. Only the outer skin follows the
// tangent field. Reveals, plate edges and braces retain their hard normals.
import { mix, iron, keel, silver, plate, white } from './yardloft.js'

const rad = Math.PI / 180
const identity = (x, y, z) => [x, y, z]
const difference = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a, b) => [a[1] * b[2] - b[1] * a[2], a[2] * b[0] - b[2] * a[0], a[0] * b[1] - b[0] * a[1]]
function normalized(v) {
  const k = 1 / Math.hypot(...v)
  return [v[0] * k, v[1] * k, v[2] * k]
}
function interpolate(knots, t) {
  const n = knots.length - 1
  const i = Math.min(n - 1, Math.max(0, Math.floor(t * n)))
  const a = knots[Math.max(0, i - 1)],
    b = knots[i],
    c = knots[i + 1],
    d = knots[Math.min(i + 2, n)]
  const u = t * n - i
  const p = -0.5 * u * (1 - u) ** 2
  const q = 0.5 * u * u * (u - 1)
  const l = (1 - u) ** 2 * (1 + 2 * u) - q
  const h = u * u * (3 - 2 * u) - p
  return b.map((x, j) => a[j] * p + x * l + c[j] * h + d[j] * q)
}

// Knots supply station position, two radii and optional roll. The
// section normal uses both tangents, including taper and sweep.
export function cladding(yard, knots, place = identity) {
  const { metal, light, lamp, runner } = yard
  const curve = (t) => {
    const [x, y, z, w, h, roll = 0] = interpolate(knots, t)
    const c = Math.cos(roll * rad),
      s = Math.sin(roll * rad)
    return (angle, offset = 0) => {
      const a = angle * rad
      const u = (w + offset) * Math.cos(a),
        v = (h + offset) * Math.sin(a)
      return place(x, y + c * u - s * v, z + c * v + s * u)
    }
  }
  const at = (t, a, o) => curve(t)(a, o)
  const bevel = (a, b, c, d, color) => metal.face(a, b, c, d, color)
  // A skin patch, optionally with a returned edge into the substrate.
  // Normals are shared mathematically across seams, never across corners.
  function sheet(from, to, left, right, tone, material, along, around, offset = 0, seat = null) {
    let last
    for (let i = 0; i <= along; i++) {
      const t = mix(from, to, i / along)
      const point = curve(t),
        lo = curve(t - 1e-5),
        hi = curve(t + 1e-5)
      const edge = typeof left === 'function' ? left(t) : left
      const opposite = typeof right === 'function' ? right(t) : right
      const row = []
      for (let j = 0; j <= around; j++) {
        const theta = mix(edge, opposite, j / around)
        const p = point(theta, offset)
        const foot = seat == null ? null : point(theta, seat)
        const normal =
          material > 0
            ? normalized(
                cross(
                  difference(point(theta + 0.002, offset), point(theta - 0.002, offset)),
                  difference(hi(theta, offset), lo(theta, offset)),
                ),
              )
            : null
        row.push({ p, foot, normal, uv: [t, theta] })
        if (i && j) {
          const a = last[j - 1],
            b = last[j],
            c = row[j],
            d = row[j - 1]
          const color = typeof tone === 'function' ? tone(i - 1, j - 1) : tone
          if (material < 0) light.face(a.p, b.p, c.p, d.p, color)
          else if (material === 0) metal.face(a.p, b.p, c.p, d.p, color, true, 1, 8)
          else
            metal.skin(a.p, b.p, c.p, d.p, color, [a.normal, b.normal, c.normal, d.normal], material, [
              a.uv,
              b.uv,
              c.uv,
              d.uv,
            ])
          if (seat != null) {
            if (i === 1) bevel(a.foot, b.foot, b.p, a.p, iron)
            if (i === along) bevel(d.p, c.p, c.foot, d.foot, keel)
            if (j === 1) bevel(a.p, d.p, d.foot, a.foot, plate)
            if (j === around) bevel(b.foot, c.foot, c.p, b.p, iron)
          }
        }
      }
      last = row
    }
  }
  function core(color = keel, n = 30, m = 28) {
    sheet(0, 1, 0, 360, color, 3, n, m)
    for (const end of [0, 1]) {
      const p = curve(end)
      const a = Array.from({ length: m }, (_, k) => p((360 * k) / m))
      if (!end) a.reverse()
      for (let j = 1; j < m - 1; j += 2) metal.face(a[0], a[j], a[j + 1], a[j + 2], silver)
    }
  }
  function windows(from, to, a, b, count, color, tint, raise = 2) {
    sheet(from, to, a, b, color, 0, count, 2, raise, -2)
    if (tint) sheet(from, to, a, a + (b - a) * 0.084, tint, -1, count, 1, raise + 1.1)
    for (let i = 0; i < count; i++) {
      const u = mix(from, to, (i + 0.5) / count)
      const p = curve(u)
      for (let j = 0; j < 5; j++) {
        const q = p(mix(a, b, 0.21 + 0.15 * j), raise + 1.4)
        if (j === 2 && tint) runner(q, tint, 9, (i + 0.5) / count)
        else lamp(q, j % 4 ? white : tint || white, 5.9)
      }
    }
  }
  function pin(from, to, a, width, color, raise, n = 34) {
    sheet(from, to, a, a + width, color, 2, n, 2, raise, raise - 3)
  }
  function clad(cuts, a, b, color, material = 1, height = 8, m = 9, gap = 0.002) {
    for (let i = 1; i < cuts.length; i++) {
      const l = cuts[i - 1] + gap,
        r = cuts[i] - gap
      sheet(
        l,
        r,
        a,
        b,
        Array.isArray(color) ? color[(i - 1) % color.length] : color,
        material,
        Math.max(3, Math.ceil((r - l) * 50)),
        m,
        height,
        -0.5,
      )
    }
  }
  return { at, core, windows, clad, pin, sheet }
}
