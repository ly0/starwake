// Folded armour courses defined in the local coordinates of a station.
// A section lists the station along the run, two centre coordinates,
// two half spans and optionally the rake of the lower and upper corners.
// Plane changes carve terraces, light wells and loading ledges into the
// outline. The surface coordinates stay attached to the physical wall.
import { line, mix, keel, plate, iron } from './yardloft.js'

export const upright = (h, x, y) => [x, y, h]
export const broadside = (x, y, z) => [x, y, z]
export const crosswise = (y, z, x) => [x, y, z]

export function facades(yard) {
  const { metal, light, runner, lamp } = yard
  function course(place, sections, paint, glass = () => false) {
    const edge = ([t, x, y, w, h, low = 0.22, top = low]) => {
      const p = (a, b) => place(t, x + a * w, y + b * h)
      return [
        p(low - 1, -1),
        p(1 - low, -1),
        p(1, low - 1),
        p(1, 1 - top),
        p(1 - top, 1),
        p(top - 1, 1),
        p(-1, 1 - top),
        p(-1, low - 1),
      ]
    }
    const colour = (i, j) => (typeof paint === 'function' ? paint(i, j) : paint)
    const faces = []
    function cap(ring, tint) {
      for (let j = 1; j < 7; j += 2) metal.face(ring[0], ring[j], ring[j + 1], ring[j + 2], tint)
    }
    let a = edge(sections[0])
    cap(a.slice().reverse(), colour(0, 1))
    for (let i = 0; i < sections.length - 1; i++) {
      const b = edge(sections[i + 1])
      const row = []
      const depth = Math.min(10, ...sections[i].slice(3, 5).map((x) => x * 0.59))
      for (let j = 0; j < 8; j++) {
        const n = (j + 1) % 8
        // The outwards displacement is in drawing units along the local
        // face normal. Small offsets never depend on the camera distance.
        const A = a[j],
          B = a[n],
          C = b[n],
          D = b[j]
        const p = A.map((x, k) => B[k] - x),
          q = A.map((x, k) => D[k] - x)
        const v = p.map((_, k) => p[(k + 1) % 3] * q[(k + 2) % 3] - q[(k + 1) % 3] * p[(k + 2) % 3])
        const m = Math.hypot(...v)
        const normal = v.map((x) => x / m)
        const at = (s, t, h = 0) =>
          A.map((x, k) => mix(mix(x, B[k], s), mix(D[k], C[k], s), t) + h * normal[k])
        row.push(at)
        const tint = colour(i, j)
        const finish = glass(i, j)
        if (finish === 3) {
          const u = Math.min(1, Math.hypot(...p) / 1140)
          const v = Math.min(360, Math.hypot(...q) * 0.49)
          metal.skin(A, B, C, D, tint, null, 3, [
            [0, 0],
            [u, 0],
            [u, v],
            [0, v],
          ])
        } else metal.face(A, B, C, D, tint, !!finish, 1, depth)
      }
      faces.push(row)
      a = b
    }
    cap(a, colour(sections.length - 2, 3))
    return faces
  }

  function strip(at, u, v, w, h, c, off = 0.59) {
    light.face(at(u, v, off), at(u + w, v, off), at(u + w, v + h, off), at(u, v + h, off), c)
  }

  // Narrow insulated mounting strips separate luminous passenger
  // information from the windows on either side.
  function fascia(at, u, v, w, h) {
    const quad = (l, b, r, t, d) => [at(l, b, d), at(r, b, d), at(r, t, d), at(l, t, d)]
    const frame = (s) =>
      quad(u - w * s, v - h * s, u + w * (1 + s), v + h * (1 + s), s === 0 ? 3.7 : 1.5)
    const back = frame(0.064)
    const front = frame(0)
    metal.face(...front, keel)
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4
      metal.face(back[j], back[k], front[k], front[j], j % 2 ? plate : iron)
      const x = j === 1 || j === 2 ? u + w : u
      const y = j >= 2 ? v + h : v
      metal.beam(at(x, y, -2), at(x, y, 2), 1.9, keel)
    }
    light.board(...quad(u, v, u + w, v + h, 4.1))
  }
  function windows(at, first, last, n, color, thickness = 0.016, travel = false) {
    const route = line(first, last)
    for (let k = 0; k < n; k++) {
      const [x, y] = route((k + 0.12) / n)
      const [u, v] = route((k + 0.9) / n)
      strip(at, x, y, u - x || thickness, v - y || thickness, k % 6 ? color : 0xf4f8f9)
      const p = at(x, y, 1.68)
      if (travel) runner(p, color, 10, k / n)
      else lamp(p, color, k % 3 ? 7 : 11)
    }
  }
  return { course, strip, fascia, windows }
}
