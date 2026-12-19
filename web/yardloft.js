// Hard-surface lofts in the station's Z-up frame, 1000 units per surveyed
// radius. The billet, windows and edges go to the same opaque quad stream
// as the rest of the yard. Only the luminous inlays are a second batch.
import { Color } from 'three'
export const tau = Math.PI * 2
export const axis = [0, 0, 1],
  across = [0, 1, 0]
export const radial = (a, r, z, side = 0) => [
  Math.cos(a) * r - Math.sin(a) * side,
  Math.sin(a) * r + Math.cos(a) * side,
  z,
]
export const add = (p, v, s = 1) => [p[0] + s * v[0], p[1] + s * v[1], p[2] + s * v[2]]
const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u]
const normal = (v) => {
  const s = 1 / Math.hypot(...v)
  return [s * v[0], s * v[1], s * v[2]]
}
export const mix = (a, b, t) => a + t * (b - a)
export const line = (p, q) => (t) => [mix(p[0], q[0], t), mix(p[1], q[1], t), mix(p[2], q[2], t)]
export const bow = (a, b, c) => (t) => {
  const l = (1 - t) ** 2,
    m = 2 * t * (1 - t),
    n = t * t
  return [a[0] * l + b[0] * m + c[0] * n, a[1] * l + b[1] * m + c[1] * n, a[2] * l + b[2] * m + c[2] * n]
}
export const dial =
  (r, z, start = 0, length = tau) =>
  (t) =>
    radial(start + length * t, r, z)
export const series = (n, fn) => {
  for (let i = 0; i < n; i++) fn((tau * i) / n, i)
}
export const pair = (fn) => {
  fn(-1)
  fn(1)
}
export const charcoal = 0x121c28,
  keel = 0x263646,
  iron = 0x405268,
  plate = 0x7b8d9a,
  silver = 0xb0bec4
export const china = 0xe9e4d6,
  brass = 0xc28d48,
  copper = 0xa65129,
  amber = 0xf4b563,
  clay = 0xae4428
export const teal = 0x317782,
  glacier = 0x80b7ca,
  tide = 0x224e6c,
  indigo = 0x263454
export const day = 0xffe9c4,
  white = 0xdaefff,
  fire = 0xff6926,
  warning = 0xff381d,
  ice = 0x67dfff
const edge = [
  [-0.68, -1],
  [0.68, -1],
  [1, -0.55],
  [1, 0.55],
  [0.68, 1],
  [-0.68, 1],
  [-1, 0.55],
  [-1, -0.55],
]
const pipe = (n) =>
  Array.from({ length: n }, (_, i) => [Math.cos((tau * i) / n), Math.sin((tau * i) / n)])
const sample = (k, t) => (typeof k === 'function' ? k(t) : k)
const tiny = 0.00001

export function loft(yard) {
  const { metal, light, lamp, runner, loading } = yard
  // Sections are generated once per knot. An explicit reference vector
  // keeps the illuminated edge continuous through straight sections.
  function track(path, w, h, n, up = axis, twist = 0) {
    const rows = []
    for (let k = 0; k <= n; k++) {
      const t = k / n,
        tangent = normal(add(path(t + tiny), path(t - tiny), -1))
      const u = normal(cross(up, tangent)),
        v = cross(tangent, u)
      const a = sample(twist, t),
        c = Math.cos(a),
        s = Math.sin(a)
      const p = path(t),
        width = sample(w, t),
        height = sample(h, t)
      const at = (x, y) =>
        add(add(p, u, width * x * c - height * y * s), v, width * x * s + height * y * c)
      rows.push({ at, p, width, height })
    }
    return rows
  }
  function skin(
    rows,
    colors,
    { cut = edge, open = false, windows = false, glow = false, depth = true } = {},
  ) {
    const target = glow ? light : metal
    const count = cut.length
    const color = (i, j) =>
      typeof colors === 'function'
        ? colors(i, j)
        : Array.isArray(colors)
          ? colors[j % colors.length]
          : colors
    const polygon = (row) => cut.map(([x, y]) => row.at(x, y))
    let a = polygon(rows[0])
    // Quad fans at the ends keep both triangles well defined for even,
    // convex sections. End plates never receive cutouts.
    function cap(ring, tint) {
      for (let j = 1; j < count - 1; j += 2)
        target.face(ring[0], ring[j], ring[j + 1], ring[j + 2], tint)
    }
    if (!open) cap(a.slice().reverse(), color(0, 0))
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i],
        b = polygon(row)
      const thick = depth ? Math.min(row.width, row.height) : 0
      for (let j = 0; j < count; j++) {
        const k = (j + 1) % count,
          tint = color(i - 1, j)
        const glass = windows === true ? j % 4 === 2 : windows && windows(i - 1, j)
        target.face(
          a[j],
          a[k],
          b[k],
          b[j],
          tint,
          glass,
          glow ? 1 : 0.86 + (0.14 * ((i * 17 + j * 31) % 13)) / 12,
          thick,
        )
      }
      a = b
    }
    if (!open) cap(a, color(rows.length - 2, 0))
    return rows
  }
  function sweep(path, w, h, color, n = 1, options = {}) {
    const rows = track(path, w, h, n, options.up, options.twist)
    if (options.round) options = { ...options, cut: pipe(options.round) }
    return skin(rows, color, options)
  }
  // Inlays follow the exact knots of the host wall. Offsets are in
  // section half-widths, so even narrowing tips keep a visible stripe.
  function seam(rows, x, y, X, Y, tint, first = 0, last = rows.length - 1) {
    for (let i = first; i < last; i++) {
      const a = rows[i],
        b = rows[i + 1]
      light.face(a.at(x, y), a.at(X, Y), b.at(X, Y), b.at(x, y), tint)
    }
  }
  function beacons(rows, x, y, color, every = 1, size = 12, flow = false) {
    rows.forEach(({ at }, i) => {
      if (i % every) return
      const p = at(x, y)
      if (flow) runner(p, color, size, i / (rows.length - 1))
      else lamp(p, color, size, i % 5 === 0 ? 0.76 : 0)
    })
  }
  function rail(f, w, h, shell, n, tint, options = {}) {
    const trim = options.trim || silver
    const row = sweep(
      f,
      w,
      h,
      (i, j) => {
        if (j % 4 === 2) return i % 6 === 0 ? iron : keel
        if (j === 0) return iron
        return j === 4 || i % 5 ? shell : trim
      },
      n,
      { windows: true, ...options },
    )
    if (tint) {
      seam(row, 1.015, -0.12, 1.015, 0.12, tint)
      seam(row, -1.015, 0.12, -1.015, -0.12, tint)
      beacons(row, -0.66, 1.04, tint, 2, 16, true)
    }
    return row
  }
  function hoop(r, z, w, h, color, tint, n = 64, options = {}) {
    return rail(dial(r, z), w, h, color, n, tint, { open: true, ...options })
  }
  function strut(p, q, w, c = plate) {
    metal.beam(p, q, w, c)
  }
  // A vented, tapered pressure vessel about an arbitrary axis. Shoulder
  // coordinates are absolute radii along the shaft between p and q.
  function barrel(p, q, sections, steps = 16, up = across) {
    const path = line(p, q)
    const tangent = normal(add(q, p, -1))
    const u = normal(cross(up, tangent)), v = cross(tangent, u)
    const rows = sections.map(([t, r]) => {
      const origin = path(t)
      const at = (x, y) => add(add(origin, u, r * x), v, r * y)
      return { p: origin, width: r, height: r, at }
    })
    skin(rows, (i, j) => sections[i][2] || (j % 3 ? plate : silver), {
      cut: pipe(steps),
      windows: (i, j) => !!sections[i][3] && j % 4 !== 0,
    })
    return rows
  }
  function spire(p, q, w, c = china, tint = white, up = across) {
    const f = line(p, q)
    const floors = barrel(
      p,
      q,
      [
        [0, w, iron],
        [0.14, w, c],
        [0.23, w * 0.8, c],
        [0.61, w * 0.59, keel, true],
        [0.73, w * 0.56, c],
        [0.79, w * 0.39, c],
        [0.92, w * 0.27, iron],
        [1, w * 0.22, c],
      ],
      8,
      up,
    )
    strut(f(0.89), f(1.13), Math.min(2.8, w * 0.11), silver)
    lamp(f(1.14), tint, 17, 0.7)
    for (const row of floors.slice(3, 5))
      series(8, (a) => lamp(row.at(1.04 * Math.cos(a), 1.04 * Math.sin(a)), tint, 7))
  }
  function flood(p, r, hex, power = 1) {
    const i = loading.findIndex((v, j) => j % 2 === 0 && !v.w)
    if (i < 0 || i >= 8) return
    const color = new Color(hex).multiplyScalar(power)
    loading[i].set(...p, 1 / (r * r))
    loading[i + 1].set(color.r, color.g, color.b, 1)
  }
  return { sweep, rail, hoop, strut, spire, seam, beacons, barrel, flood, lamp, runner }
}
