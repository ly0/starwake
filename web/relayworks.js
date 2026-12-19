// The two long-distance relays share the same optical bore, but their
// load paths are different. Dimensions are in yard metres, local -Y
// faces the approaching pilot. No part of either frame is a dock.
import {
  tau,
  polar,
  signs,
  carapace,
  nickel,
  iron,
  aluminium,
  slate,
  shadow,
  bronze,
  brass,
  ceramic,
  white,
  red,
  amber,
} from './yardkit.js'

const enamel = 0x417680,
  nacre = 0xcad8d3,
  midnight = 0x1f2639,
  violet = 0x555179
const mix = (a, b, p) => a + (b - a) * p
// A lamination follows the varying camber of a vane. Share the two
// shoulders with the octagonal box section so the veneer stays flush.
function tile(m, a, b, s, t, u, v, material, h = 2, back = false) {
  const point = (k, r) => {
    const [x, y, z, w, d] = a.map((q, i) => mix(q, b[i], k))
    return [x, y + (back ? 1 : -1) * (d + h), z + w * r * 0.687]
  }
  const p = point(s, u),
    q = point(t, u),
    r = point(t, v),
    l = point(s, v)
  if (back) m.face(l, r, q, p, material)
  else m.face(p, q, r, l, material)
}
// The optical plane at y=0 is supported by replaceable field coils.
// Leave the narrow insulating gap between coils visible at grazing angles.
function stator(y, tone, n, turn, depth, alloy, r = 614) {
  const { metal: m, light: l, lamp, choose } = y
  const pitch = tau / n
  m.arc(r + 24, r + 96, depth, 86, 0, tau, slate, true, 108)
  m.arc(r + 8, r + 44, depth + 41, 28, 0, tau, bronze, false, 108)
  m.arc(r + 89, r + 118, depth + 17, 19, 0, tau, alloy, false, 108)
  m.arc(r + 6, r + 27, depth - 43, 27, 0, tau, iron, false, 108)
  for (let i = 0; i < n; i++) {
    const c = turn + i * pitch,
      w = pitch * 0.476
    const arc = (mesh, a, b, y, h, d, color, glass = false) =>
      mesh.arc(r + a, r + b, depth + y, h, c - w * d, c + w * d, color, glass, 5)
    arc(m, -7, 36, -9, 72, 1, choose([nickel, alloy, ceramic]))
    arc(m, 25, 116, -55, 37, 0.97, iron, true)
    arc(m, 46, 103, -78, 15, 0.83, choose([bronze, alloy, alloy, nickel]))
    arc(m, 47, 97, 56, 24, 0.93, slate, true)
    arc(m, 67, 99, 71, 9, 0.89, nickel)
    arc(l, 9, 19, -61, 5, 0.88, tone)
    arc(l, -13, -6, 7, 22, 0.86, tone)
    arc(l, 15, 24, 60, 8, 0.94, tone)
    arc(l, 57, 65, -88, 6, 0.76, i % 3 === 2 ? amber : tone)
    for (const s of signs) {
      const a = c + s * pitch * 0.4
      m.radial(a, r + 55, depth - 78, 86, 18, 11, aluminium)
      m.radial(a, r + 94, depth - 86, 14, 24, 9, bronze)
      m.beam(polar(a, r + 64, depth + 61), polar(c, r + 145, depth + 21), 6, iron)
    }
    m.radial(c, r + 20, depth - 77, 57, 53, 24, midnight)
    m.radial(c, r + 8, depth - 105, 37, 8, 21, brass)
    l.radial(c, r - 6, depth - 111, 16, 4, 18, tone)
    lamp(polar(c, r - 7, depth - 116), tone, i % 2 ? 52 : 83)
    lamp(polar(c, r + 83, depth + 78), white, 35)
    for (const s of signs) y.runner(polar(c, r + 18, depth + 128 * s), tone, 88, 0)
  }
}

// Six swept vanes. At the root a pressure drum transfers the loads from
// two independent forks into the stator. In plan the gaps between vanes
// are as important as the surface of the vanes themselves.
export function vanes(y, tone) {
  const { metal: m, light: l, part, lamp, flood, choose, rand } = y
  const yaw = -0.28
  stator(y, tone, 24, yaw, 0, nacre)
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6 + yaw
    flood(...polar(a + 0.123, 878, -147), 291, tone, 2.34)
    const frame = [
      [657, -25, -24, 62, 61],
      [754, -44, 2, 142, 103],
      [828, -53, 34, 168, 97],
      [918, -66, 88, 147, 80],
      [1024, -75, 172, 106, 57],
      [1114, -61, 264, 72, 34],
      [1176, -36, 339, 38, 22],
      [1200, -18, 388, 19, 12],
    ]
    part(0, 0, 0, 0, -a, 0, () => {
      carapace(m, frame, iron, bronze)
      for (let j = 1; j < frame.length - 1; j++) {
        const a = frame[j],
          b = frame[j + 1]
        for (const back of [false, true]) {
          tile(m, a, b, 0.021, 0.98, -0.94, -0.34, j === 2 ? brass : nacre, 3, back)
          tile(
            m,
            a,
            b,
            0.021,
            0.98,
            0.04,
            0.93,
            j === 4 ? enamel : back ? nickel : aluminium,
            3,
            back,
          )
          tile(m, a, b, 0.047, 0.92, -0.31, 0.01, shadow, 3, back)
          tile(l, a, b, 0.084, 0.897, -0.212, -0.09, j === 1 ? white : tone, 4, back)
          if (j === 2 || j === 4) {
            for (let u = 0; u < 6; u++)
              tile(m, a, b, 0.064 + 0.14 * u, 0.117 + 0.14 * u, 0.2, 0.84, iron, 4, back)
          }
          if (j < 5)
            tile(m, a, b, 0.029, 0.234, -0.86, -0.42, choose([nickel, enamel, slate]), 4, back)
        }
        for (const s of signs) {
          const cheek = (q) => [q[0], q[1] - q[4] * 0.29, q[2] + s * (q[3] + 1)]
          m.beam(cheek(a), cheek(b), 9, j % 2 ? brass : ceramic)
        }
      }
      for (let j = 1; j < frame.length - 1; j++) {
        const a = frame[j],
          b = frame[j + 1]
        for (let k = 0; k < 4; k++) {
          const [x, cy, cz, d, h] = a.map((v, i) => mix(v, b[i], k * 0.25))
          const step = (j + k * 0.25) / 6.75
          for (const s of signs) y.runner([x, cy + (h + 12) * s, cz - 0.105 * d], tone, 55, step)
        }
      }
      // Structural web and the open slot below the leading edge.
      const baffle = [
        [717, 69, -41, 59, 43],
        [811, 73, -120, 82, 64],
        [933, 81, -126, 59, 54],
        [1083, 56, -61, 31, 34],
        [1177, 23, 44, 16, 24],
      ]
      carapace(m, baffle, nacre, slate)
      for (let k = 1; k < baffle.length; k++) {
        tile(m, baffle[k - 1], baffle[k], 0.06, 0.94, -0.81, 0.76, k === 2 ? enamel : iron)
        tile(l, baffle[k - 1], baffle[k], 0.11, 0.89, -0.47, -0.15, tone, 5)
      }
      for (let j = 0; j < 5; j++) {
        const t = j / 5
        m.beam(
          [926 + 170 * t, 76 - t * 31, -134 + 110 * t],
          [863 + t * 278, -28, -17 + t * 277],
          j % 2 ? 5 : 12,
          j % 2 ? bronze : iron,
        )
        m.beam(
          [893 + 202 * t, 71 - t * 31, -136 + 111 * t],
          [950 + t * 216, -33, 58 + t * 250],
          5,
          nickel,
        )
      }
      m.beam([1179, 21, 41], [1153, -23, 356], 8, bronze)
      m.beam([1119, 44, -9], [1055, -57, 168], 16, nickel)
      m.beam([1201, -18, 381], [1228, -7, 461], 4, nacre)
      lamp([1229, -7, 462], red, 47, 1)
      lamp([1198, -37, 381], tone, 68)
      lamp([1177, 21, 44], amber, 49)
      // Heat fins and nested service decks.
      for (let j = 0; j < 8; j++) {
        const len = 75 + 68 * Math.sin(j * 0.428)
        const x = 817 + j * 18,
          z = -149 + j * 4
        m.box(x, 75, z - len * 0.5, 11, 45, len, choose([iron, nickel, bronze]), 0.365)
        l.box(x + 12, 51, z - len * 0.61, 7, 5, 33, j % 3 ? tone : amber, 0.365)
      }
      for (const s of signs) {
        m.box(744, 1, s * 132, 107, 169, 36, slate, 0, true)
        m.box(744, -84, s * 130, 125, 16, 24, bronze)
        m.beam([703, -46, s * 82], [743, -142, s * 143], 12, nacre)
        for (let k = 0; k < 5; k++) {
          const h = 27 + rand() * 62
          m.box(713 + 16 * k, -84 - h / 2, 137 * s, 10, h, 17, choose([iron, nickel, bronze]))
          l.box(713 + 16 * k, -87 - h, 137 * s, 7, 5, 14, k === 3 ? amber : tone)
        }
        lamp([742, -169, 141 * s], tone, 84)
      }
      m.tower(786, -11, -183, 179, 77, 91, midnight, true, 20)
      for (let j = 0; j < 5; j++)
        m.tower(
          786,
          -11,
          98 + j * 17,
          109 + j * 17,
          104 - j * 5,
          105 - j * 5,
          j === 2 ? brass : iron,
          true,
          16,
        )
      m.tower(786, -11, -177, -155, 67, 91, nickel, false, 16)
      m.tower(786, -11, -188, -178, 56, 59, bronze, false, 16)
      l.tower(786, -11, -191, -188, 42, 42, tone, false, 16)
      m.tower(786, -11, -205, -188, 26, 33, slate, false, 16)
      lamp([786, -211, -11], white, 44)
      bearing(y, tone)
    })
    // Fine return rails cross the larger negative spaces.
    m.arc(767, 783, 63, 15, a + 0.11, a + 0.95, nickel, false, 18)
    m.arc(751, 767, 111, 9, a + 0.03, a + 0.98, bronze, false, 18)
    l.arc(758, 763, 104, 6, a + 0.22, a + 0.81, tone, false, 16)
    for (let k = 0; k < 9; k++) {
      const u = a + 0.18 + k * 0.081
      m.beam(polar(u, 718, 22), polar(u + 0.034, 776, 68), 5, iron)
      m.beam(polar(u, 761, 114), polar(u - 0.046, 779, 65), 5, nickel)
      if (k % 3 === 0) lamp(polar(u, 781, 68), amber, 37)
    }
  }
}

// Diagonally braced return hoop, recessed from the primary field by
// 280 metres. The large square braces on the outside carry the busbars.
function bus(y, tone, turn) {
  const { metal: m, light: l, lamp } = y
  for (let k = 0; k < 4; k++) {
    const a = (k * tau) / 4 + turn
    const arc = (b, i, j, depth, h, start, end, color, win = false) =>
      b.arc(i, j, depth, h, a + start, a + end, color, win, 24)
    arc(m, 652, 752, 280, 104, -0.011, 1.582, iron, true)
    arc(m, 631, 676, 327, 24, 0.045, 1.525, bronze)
    arc(m, 625, 652, 244, 54, 0.16, 1.41, aluminium)
    arc(l, 618, 629, 242, 21, 0.19, 1.38, tone)
    arc(l, 624, 638, 337, 21, 0.103, 1.468, tone)
    arc(m, 758, 781, 276, 41, 0.136, 1.433, nickel)
    arc(m, 807, 847, 215, 31, 0.124, 1.448, bronze)
    arc(m, 886, 907, 90, 45, 0.19, 1.38, iron, true)
    arc(m, 915, 930, 61, 17, 0.255, 1.32, aluminium)
    arc(l, 889, 899, 64, 9, 0.31, 1.255, tone)
    arc(m, 859, 870, -48, 11, 0.15, 1.418, brass)
    for (let j = 0; j < 11; j++) {
      const c = a + 0.175 + j * 0.122
      m.beam(polar(c, 700, 29), polar(c + 0.034, 740, 292), 11, nickel)
      m.beam(polar(c + 0.102, 711, 72), polar(c + 0.032, 743, 272), 6, bronze)
      m.beam(polar(c, 761, 306), polar(c + 0.04, 899, 101), 6, iron)
      m.beam(polar(c, 711, 41), polar(c - 0.025, 865, -45), 4, bronze)
      m.radial(c, 738, 327, 133, 32, 46, slate, true)
      m.radial(c, 694, 349, 75, 18, 32, nickel)
      if (j % 2 === 0) {
        m.radial(c, 827, 82, 171, 37, 21, iron)
        m.radial(c, 900, 68, 66, 61, 14, ceramic)
        m.beam(polar(c, 898, 96), polar(c + 0.022, 865, -46), 7, nickel)
        lamp(polar(c, 853, -56), tone, 43)
      }
      if (j % 3 === 2) lamp(polar(c, 749, 356), amber, 48)
    }
    for (const sign of signs) {
      const c = a + tau / 8 + sign * 0.095
      m.radial(c, 828, 104, 236, 121, 54, midnight, true)
      m.radial(c, 852, 38, 216, 42, 48, bronze)
      m.radial(c, 924, 87, 126, 81, 46, ceramic)
      m.beam(polar(c, 887, 93), polar(c, 737, 316), 26, slate)
      m.beam(polar(c, 811, -44), polar(c, 693, 293), 16, nickel)
      m.radial(c, 912, 21, 73, 12, 21, shadow)
      l.radial(c, 928, 11, 34, 7, 11, amber)
      lamp(polar(c, 925, 6), amber, 53)
    }
  }
}

function breakwater(y, tone, long) {
  const { metal: m, light: l, lamp, choose, rand } = y
  const end = long ? 1284 : 1032
  const spar = long ? 1205 : 1006
  const shell = [
    [683, 71, 0, 121, 102],
    [770, 71, 0, 177, 185],
    [831, 72, 0, 191, 203],
    [918, 88, 0, 149, 174],
    [spar, 97, 0, long ? 81 : 106, 94],
    [end, 104, 0, 48, 71],
  ]
  carapace(m, shell, midnight, bronze)
  for (let j = 1; j < shell.length - 1; j++) {
    for (const f of signs) {
      const a = shell[j],
        b = shell[j + 1]
      const side = (u, v, h, col) => tile(m, a, b, 0.041, 0.955, u, v, col, h, f === 1)
      side(-0.95, -0.53, 4, bronze)
      side(0.53, 0.95, 4, nickel)
      side(-0.51, 0.51, 4, violet)
      tile(l, a, b, 0.05, 0.93, -0.08, 0.08, tone, 6, f === 1)
    }
  }
  // A through-going bridge, ending in a twin field fork on each tower.
  m.box(809, 35, 0, 107, 497, 166, iron, 0, true)
  m.box(814, 64, 0, 86, 558, 114, bronze)
  m.box(812, 87, 0, 52, 585, 76, midnight)
  for (const z of signs) {
    const rail = [
      [671, -124, 62 * z, 37, 64],
      [757, -167, 85 * z, 59, 77],
      [816, -173, 91 * z, 68, 91],
      [881, -151, 86 * z, 51, 83],
      [spar, -83, 46 * z, 26, 48],
      [end, -29, 36 * z, 17, 27],
    ]
    carapace(m, rail, nickel, iron)
    for (let j = 0; j < rail.length - 1; j++) {
      const a = rail[j],
        b = rail[j + 1]
      tile(m, a, b, 0.015, 0.98, -0.96, 0.96, j === 2 ? brass : j === 3 ? midnight : ceramic)
      if (j === 3) {
        for (let k = 0; k < 8; k++) {
          tile(m, a, b, k / 8 + 0.005, k / 8 + 0.113, -0.93, 0.93, k % 4 === 0 ? bronze : slate, 4)
          tile(l, a, b, k / 8 + 0.011, k / 8 + 0.117, -0.23, 0.23, tone, 7)
        }
      } else {
        tile(m, a, b, 0.021, 0.98, -0.49, 0.49, iron, 4)
        tile(l, a, b, 0.069, 0.89, -0.19, 0.19, j === 1 ? amber : tone, 7)
      }
      const n = j === 3 && long ? 9 : 4
      for (let k = 0; k < n; k++) {
        const [x, cy, cz, , h] = a.map((v, i) => mix(v, b[i], k / n))
        y.runner([x, cy - h - 11, cz], tone, 52, (x - 610) / (end - 610))
      }
      m.beam(
        [a[0], a[1], a[2] + z * a[3]],
        [b[0], b[1], b[2] + z * b[3]],
        9,
        j === 3 ? brass : bronze,
      )
    }
    m.box(799, -127, 155 * z, 76, 222, 44, iron, 0, true)
    for (let j = 0; j < 6; j++) {
      const x = 775 + j * 16,
        d = 69 + rand() * 94
      m.box(x, -178 - d / 2, 164 * z, 13, d, 18, j % 2 ? iron : ceramic)
      l.box(x, -185 - d, 164 * z, 9, 7, 14, j % 2 ? tone : amber)
      if (j === 2) lamp([x, -194 - d, 164 * z], tone, 62)
    }
    const tip = long ? 1340 : 1123
    m.beam([862, 119, z * 143], [tip, 21, 66 * z], 17, iron)
    m.beam([895, 131, 148 * z], [end - 21, 101, 46 * z], 10, nickel)
    m.beam([tip, 23, 66 * z], [end, -36, 32 * z], 12, bronze)
    lamp([tip, 22, 66 * z], red, 63, 1)
    for (let j = 0; j < 7; j++) {
      const x = 895 + ((spar - 865) * j) / 7
      const side = 146 - (57 * j) / 6
      m.box(x, 59, side * z, j % 2 ? 18 : 13, 174 - 9 * j, 44, j % 2 ? slate : nickel, 0, true)
      l.box(x, -30 + 4.5 * j, side * z, 10, 4, 34, amber)
    }
    // The break in these ribbons is deliberate: at this scale one
    // second of service traffic translates into a row of windows.
    const knee = end - 77
    const p = [874, 202, 132 * z],
      q = [knee, 147, 62 * z]
    m.beam(p, q, 13, iron)
    m.beam([876, 192, z * 132], [knee, 125, 63 * z], 7, ceramic)
    for (let j = 0; j < 11; j++) {
      const u = j / 11
      const x = mix(p[0], q[0], u),
        cy = mix(p[1], q[1], u),
        side = mix(p[2], q[2], u)
      m.box(x, cy, side, 12, 28, 15, choose([bronze, nickel, iron]))
      l.box(x, cy + 16, side, 9, 4, 10, j % 4 === 3 ? amber : white)
      if (j % 4 === 3) lamp([x, cy + 24, side], amber, 25)
      if (j % 2 === 0) m.beam([x, cy, side], [x - 24, cy - 35, side - 22 * z], 4, slate)
    }
    m.beam([knee, 147, 62 * z], [end - 11, 119, 23 * z], 11, nickel)
    m.beam([knee, 147, 62 * z], [781, 351, 128 * z], 3.4, brass)
    m.beam([knee, 147, 62 * z], [828, 321, 153 * z], 3.1, nickel)
    // Parallel service galleries run down to the second ring.
    m.box(785, 152, 172 * z, 104, 343, 58, iron, 0, true)
    m.box(775, 288, 188 * z, 116, 128, 61, slate, 0, true)
    m.box(770, 212, 212 * z, 53, 240, 13, bronze)
    for (let j = 0; j < 7; j++)
      m.box(787, 50 + j * 37, z * 213, 93, 12, 24, choose([ceramic, iron, nickel]))
    m.beam([742, 78, 118 * z], [853, 308, 109 * z], 19, slate)
    m.beam([869, 4, 87 * z], [799, 312, 121 * z], 15, nickel)
    lamp([771, 356, 185 * z], amber, 55)
    lamp([830, -266, 75 * z], white, 72)
  }
  // Axial conduits in the dark slot. Keep these visible when the
  // secondary ring is backlit or when viewing from its side.
  for (let j = 1; j < shell.length - 1; j++) {
    const a = shell[j],
      b = shell[j + 1]
    const count = Math.ceil((b[0] - a[0]) / 31)
    for (let k = 0; k < count; k++) {
      const [x, cy, , , h] = a.map((v, i) => mix(v, b[i], k / count))
      y.runner([x, cy + h + 12, 0], tone, 56, (x - 610) / (end - 610))
    }
  }
  m.beam([709, -201, 0], [end, -51, 0], 23, shadow)
  l.beam([729, -222, 0], [end, -73, 0], 11, tone)
  for (let j = 0; j < 8; j++) {
    const x = 721 + j * 22,
      h = 187 - Math.abs(3 - j) * 25
    m.box(x, 262 + h * 0.24, 0, 17, h, 118 - j * 5, choose([bronze, ceramic, iron]), 0, true)
    m.box(x, 268 + h * 0.74, 0, 16, 7, 59, midnight)
    l.box(x, 274 + h * 0.74, 0, 12, 7, 27, tone)
  }
  m.tower(778, 0, -292, -224, 51, 68, iron, true, 12)
  m.tower(778, 0, -308, -292, 51, 54, bronze, false, 12)
  l.tower(778, 0, -311, -306, 38, 38, tone, false, 12)
  m.tower(778, 0, -317, -312, 19, 23, shadow, false, 12)
  lamp([778, -330, 0], tone, 125)
  lamp([end, -83, 0], tone, 81)
}

export function gantries(y, tone) {
  const turn = -0.087
  stator(y, tone, 28, turn, -38, bronze)
  bus(y, tone, turn)
  for (let i = 0; i < 4; i++) {
    const a = turn + (tau * i) / 4
    y.part(0, 0, 0, 0, -a, 0, () => breakwater(y, tone, i % 2 === 1))
    y.flood(...polar(a, 958, -239), 303, tone, 2.93)
  }
}

// View from the receiver side. Inside the six terminal drums concentric
// ceramic rings alternate with copper rails and maintenance scaffolds.
function bearing(y, tone) {
  const { metal: m, light: l, lamp } = y
  m.tower(786, -11, 178, 186, 77, 70, ceramic, false, 20)
  m.tower(786, -11, 185, 191, 64, 64, midnight, false, 20)
  l.tower(786, -11, 192, 194, 53, 53, tone, false, 20)
  m.tower(786, -11, 193, 202, 47, 43, bronze, false, 20)
  m.tower(786, -11, 202, 212, 31, 27, iron, true, 12)
  l.tower(786, -11, 211, 215, 19, 18, amber, false, 12)
  m.tower(786, -11, 215, 241, 8, 3, slate, false, 8)
  for (let j = 0; j < 10; j++) {
    const a = (tau * j) / 10
    const [x, , z] = polar(a, 70, 0)
    m.box(786 + x, 181, z - 11, 24, 25, 13, j % 2 ? iron : bronze, a)
    m.beam([786 + x * 1.41, 104, z * 1.41 - 11], [786 + x, 193, z - 11], 5, nickel)
    if (j % 2 === 1) lamp([786 + x, 198, z - 11], white, 19)
  }
  // Antenna yard on one shoulder. Two thin lightning conductors run
  // over the rear tip. The beams are static geometry, not trajectories.
  for (let j = 0; j < 5; j++) {
    const x = 899 + 18 * j,
      z = 63 + 14 * j
    const h = 128 + 74 * Math.cos(j * 0.69)
    m.box(x, 59, z, 18, 157, 32, j % 2 ? iron : nickel, 0, true)
    m.beam([x, 118, z], [x + 2, h + 57, z + 6], 5, bronze)
    if (j === 1) lamp([x + 2, h + 57, z + 6], red, 36, 1)
  }
  m.beam([919, 243, 84], [1183, 23, 339], 2.6, ceramic)
  m.beam([919, 243, 84], [972, 102, -110], 3.6, nickel)
  m.beam([919, 243, 84], [718, 168, 3], 3, nickel)
  for (const k of signs) {
    const z = k * 105
    m.box(895, -137, z + 73, 53, 16, 19, iron, 0.41, true)
    m.box(899, -151, z + 71, 38, 11, 14, ceramic, 0.41)
    l.box(902, -159, z + 72, 29, 3, 9, amber, 0.41)
    for (let j = 0; j < 3; j++) {
      const x = 884 + j * 12
      m.beam([x, -159, z + 61 + 6 * j], [x, -191 - 28 * (j % 2), z + 61 + 6 * j], 4, nickel)
    }
    lamp([896, -221, z + 67], red, 33, 1)
  }
  lamp([786, 242, -11], amber, 48)
}
