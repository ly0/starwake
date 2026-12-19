// Common materials for service ports. Dimensions before instancing are in metres.
export { spire, tram, hangar } from './ports.js'
export const pi = Math.PI,
  tau = 2 * pi
export const nickel = 0x9ca7a9,
  iron = 0x4e5863,
  aluminium = 0xe6e5da,
  slate = 0x28394b,
  shadow = 0x0a1019,
  bronze = 0xb68c58,
  brass = 0xe7ad57,
  ceramic = 0xd0c6b0,
  clay = 0xb95727,
  navy = 0x26364c,
  rust = 0x733e2a,
  white = 0xfff0d2,
  amber = 0xffb354,
  red = 0xff451b,
  sky = 0x5ee2ff,
  aqua = 0x77ffd3,
  blue = 0x4aa4ff
export const polar = (a, r, y) => [Math.cos(a) * r, y, Math.sin(a) * r]
export const signs = [-1, 1]

// Service cores include a pressure cylinder and independently lit floors.
export function drum(y, x, z, bottom, top, r, colour, glow, levels = 7) {
  const { metal: m, light: l, lamp, choose } = y
  const h = (top - bottom) / levels
  m.tower(x, z, bottom - 4, top + 4, r * 0.89, r * 0.89, slate, true, 22)
  for (let i = 0; i < levels; i++) {
    const b = bottom + i * h
    const q = r * (i % 4 === 1 ? 1.08 : i % 5 === 0 ? 1.04 : 0.98)
    m.tower(x, z, b, b + h * 0.73, q, q, choose([colour, colour, nickel, iron]), true, 24)
    m.tower(x, z, b + h * 0.73, b + h * 0.79, q + 3, q + 2, iron, false, 24)
    if (i % 3 === 1) l.tower(x, z, b + 0.87 * h, b + 0.928 * h, r * 0.91, r * 0.91, glow, false, 24)
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * tau) / 12
    const x1 = x + Math.cos(a) * 1.046 * r,
      z1 = z + Math.sin(a) * 1.046 * r
    m.box(
      x1,
      (bottom + top) / 2,
      z1,
      0.11 * r,
      top - bottom + 10,
      0.068 * r,
      j % 3 ? iron : bronze,
      a,
    )
    if (j % 3 === 0) lamp([x1, top + 7, z1], glow, 23)
  }
}

// Contiguous lattice girder with a light every other bay.
export function truss(y, a, b, depth, width, shade, light, count) {
  const { metal: m, light: l, lamp } = y
  const along = (s, v, d) => [
    a[0] + (b[0] - a[0]) * s,
    a[1] + (b[1] - a[1]) * s + v * depth,
    a[2] + (b[2] - a[2]) * s + d * width,
  ]
  for (const v of signs)
    for (const z of signs) m.beam(along(0, v, z), along(1, v, z), depth * 0.16, shade)
  for (const z of signs) {
    const start = along(0, 1, z)
    l.beam(start, along(1, 1, z), 1.7, light)
    for (let i = 0; i < count; i++) {
      const f = i / count,
        t = (i + 1) / count
      m.beam(along(f, -1, z), along(f, 1, z), depth * 0.12, iron)
      m.beam(along(f, -1, z), along(t, 1, z), depth * 0.113, nickel)
      m.beam(along(f, 1, z), along(t, -1, z), depth * 0.09, slate)
      if (i % 2 === 0) lamp(along(f, 1.1, z), light, 13)
      for (const v of signs) m.beam(along(f, v, z), along(f, v, 0), depth * 0.13, iron)
    }
  }
}

// Compact, bevelled pieces of the inhabited hull between arbitrary sections.
export function carapace(m, rail, colour, cap) {
  const after = ([x, y, z, d, h]) => [
    [x, y + h, z - d * 0.67],
    [x, y + h, z + d * 0.67],
    [x, y + h * 0.58, z + d],
    [x, y - h * 0.51, z + d],
    [x, y - h, z + d * 0.69],
    [x, y - h, z - d * 0.69],
    [x, y - h * 0.51, z - d],
    [x, y + h * 0.58, z - d],
  ]
  let a = after(rail[0])
  const end = (q, reverse) => {
    for (const [i, j, k, v] of [
      [0, 1, 2, 7],
      [7, 2, 3, 6],
      [6, 3, 4, 5],
    ]) {
      const f = reverse ? [v, k, j, i] : [i, j, k, v]
      m.face(q[f[0]], q[f[1]], q[f[2]], q[f[3]], cap)
    }
  }
  end(a, true)
  for (let i = 1; i < rail.length; i++) {
    const b = after(rail[i])
    for (let j = 0; j < 8; j++) {
      const k = (j + 1) % 8
      const side = j === 2 || j === 6
      m.face(a[j], a[k], b[k], b[j], side ? iron : colour, side, j === 4 ? 0.42 : j % 2 ? 0.78 : 1)
    }
    a = b
  }
  end(a, false)
}
