// The very first objects seen from a ship are the cap, skyline and
// front apron. Design them around the actual lane. All are rigid. The
// smallest mouth has room for its crown because the terraces step down
// with the measured spherical envelope, including the oblique galleries.
import {
  tau,
  radial,
  add,
  brass,
  copper,
  clay,
  iron,
  silver,
  plate,
  china,
  teal,
  glacier,
  keel,
  indigo,
  tide,
  ice,
  fire,
  warning,
  day,
  white,
  amber,
} from './yardloft.js'

// Each architect specifies the number of districts, angular occupancy,
// turn, width of the shoulders, facing, descent, height and coatings.
// The width is sampled in local azimuth, never per draw or per player.
const oval = (x, y) => (a) => x + (y - x) * Math.sin(a) ** 2
const star = (n, x, y) => (a) => x + (y - x) * (0.5 + 0.5 * Math.cos(n * a)) ** 2
const wedge = (x, y) => (a) => x + (y - x) * (0.5 + 0.5 * Math.cos(a))
const designs = [
  null,
  null,
  null,
  [12, 0.94, 0.27, star(3, 175, 326), 0.16, 34, 147, teal, china, 0x80f5b4],
  [4, 0.63, 0.82, 149, 0, 129, 225, indigo, silver, ice],
  null,
  [16, 0.78, 0.02, 107, 0.13, 156, 108, brass, china, day],
  [9, 0.89, 0.03, star(3, 118, 287), -0.34, 171, 61, brass, indigo, amber],
  [5, 0.78, 0.33, 194, 0.48, 69, 253, glacier, teal, ice],
  null,
  null,
  [3, 0.83, 0.17, star(3, 112, 234), 0.49, 75, 206, brass, china, amber],
  [3, 0.62, 0.52, star(3, 133, 296), -0.47, 38, 193, glacier, tide, ice],
  [18, 0.89, 0.09, 171, 0.08, 73, 121, china, brass, day],
  [2, 0.57, -0.03, oval(287, 62), -0.09, 148, 247, indigo, glacier, ice],
  [4, 0.81, 0.04, star(4, 107, 224), 0, 93, 187, copper, clay, fire],
  [4, 0.57, 0.76, 205, -0.15, 71, 121, china, brass, amber],
  [6, 0.71, 0.17, star(3, 145, 282), 0.34, 54, 203, glacier, tide, ice],
  [6, 0.86, 0.14, 151, 0, 67, 116, iron, copper, fire],
  [2, 0.74, 0.22, oval(248, 77), 0.03, 94, 238, clay, iron, fire],
  null,
  [5, 0.84, 2.94, wedge(91, 403), -0.18, 130, 191, iron, brass, day],
  [11, 0.59, 0.11, 139, 0.39, 71, 243, glacier, china, ice],
  null,
  [12, 0.91, 0.01, 193, 0.03, 223, 86, brass, indigo, white],
]
export function upperDistricts(id, kit, yard, { top, lip }) {
  const { metal, light } = yard
  const { strut, spire, lamp, runner } = kit
  if (!designs[id]) return
  const [count, fill, turn, width, twist, fall, height, outer, trim, beam] = designs[id]
  const div = Math.ceil(63 / count)
  const pitch = tau / count
  const paint = [trim, outer, plate, outer, trim, keel, iron, trim, outer, keel]
  for (let i = 0; i < count; i++) {
    const centre = turn + pitch * i
    const row = (t, dr = 0) => {
      const a = centre + pitch * fill * (t - 0.5)
      const w = (typeof width === 'function' ? width(a - turn) : width) * (1 - (t - 0.5) ** 2 * 0.32)
      const shoulder = lip + w
      const high = Math.min(top - fall, Math.sqrt(965 ** 2 - (shoulder + 12) ** 2) - 16)
      const low = high - height
      // The last pair of rows disappears into the existing load path.
      const at = (r, z, s = 0) => radial(a + s * twist, r + dr, z)
      return [
        at(0.968 * lip, top - 37),
        at(lip + 17, top - 24),
        at(lip + 0.64 * w, high + 17, 0.32),
        at(shoulder - 12, high, 0.45),
        at(shoulder, high - 14, 0.52),
        at(shoulder - 2, high - height * 0.41, 0.58),
        at(shoulder - 10, high - height * 0.74, 0.76),
        at(shoulder - 18, low, 0.91),
        at(lip + 0.24 * w, low - 71, 1),
        at(lip * 0.92, low - 129, 0.4),
      ]
    }
    let f = row(0)
    for (let j = 1; j <= div; j++) {
      const u = j / div,
        v = (j - 1) / div,
        b = row(u)
      for (let k = 0; k < f.length; k++) {
        const q = (k + 1) % f.length
        const glass = k === 5 || (k === 3 && (j + i) % 5 === 0)
        const c = k === 2 && j % 5 ? outer : k === 1 && j % 4 === 0 ? trim : paint[k]
        metal.face(f[k], f[q], b[q], b[k], c, glass, 0.84 + 0.04 * ((i * 7 + j) % 5), 16)
      }
      for (let k = 1; k < 9; k += 2) {
        if (j === 1) metal.face(f[0], f[k + 2], f[k + 1], f[k], iron, k === 5)
        if (j === div) metal.face(b[0], b[k], b[k + 1], b[k + 2], iron, k === 5)
      }
      const offset = (p, q, t) => add(p, add(q, p, -1), t)
      const a = row(v, 2),
        d = row(u, 2)
      if (j % 6 !== 3)
        light.face(
          offset(a[5], a[6], 0.13),
          offset(a[5], a[6], 0.27),
          offset(d[5], d[6], 0.27),
          offset(d[5], d[6], 0.13),
          beam,
        )
      if ((i + j) % 3 === 0)
        light.face(
          offset(a[5], a[6], 0.71),
          offset(a[5], a[6], 0.76),
          offset(d[5], d[6], 0.76),
          offset(d[5], d[6], 0.71),
          white,
        )
      for (let n = 0; n < 9; n++) {
        const p = offset(a[5], d[5], (n + 0.5) / 9),
          q = offset(a[6], d[6], (n + 0.5) / 9)
        lamp(offset(p, q, 0.52), n % 4 ? day : beam, 6.4)
      }
      strut(f[1], f[3], 3, j % 3 ? plate : trim)
      if (j % 4 === 1) strut(f[2], b[2], 6, trim)
      strut(b[4], b[7], j % 4 ? 3 : 7, iron)
      runner(b[3], beam, 15, u)
      if ((i * div + j) % 3 === 1) {
        const p = b[2],
          r2 = p[0] ** 2 + p[1] ** 2
        const h = Math.min(173, (top - p[2] + 20) * 0.63, (Math.sqrt(978 ** 2 - r2) - p[2]) * 0.78)
        if (h > 44) {
          const tip = add(p, [0, 0, h])
          spire(add(p, [0, 0, -22]), tip, 12 + (j % 7), outer, (j + i) % 5 ? white : warning)
          strut(add(p, [0, 0, h * 0.65]), b[3], 3, trim)
          const side = offset(p, b[1], 0.28)
          const roof = add(side, [0, 0, h * 0.38])
          strut(p, roof, 6, trim)
          strut(roof, add(p, [0, 0, h * 0.29]), 4.5, plate)
          lamp(roof, beam, 11, 0.61)
        }
      }
      f = b
    }
  }
}
