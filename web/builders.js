import {
  drum,
  spire,
  tram,
  truss,
  hangar,
  carapace,
  signs,
  tau,
  pi,
  polar,
  aluminium,
  nickel,
  slate,
  bronze,
  brass,
  iron,
  sky,
  amber,
  ceramic,
  red,
  blue,
  clay,
  shadow,
} from './yardkit.js'

// A long, open customs exchange, its paired boarding piers cradled
// between a gold arch, a deep rail bridge and two stacks of hotels.
export function interchange(y) {
  const { metal: m, light: l, lamp, rand, choose, part } = y
  drum(y, 0, 0, -345, 314, 176, ceramic, sky, 12)
  drum(y, 0, 0, -476, -333, 92, nickel, amber, 4)
  spire(y, 0, -3, 310, 359, 88, ceramic, sky)
  spire(y, 0, 0, -458, -211, 36, nickel, amber)
  for (let i = 0; i < 18; i++) {
    const a = (i * tau) / 18
    spire(
      y,
      Math.cos(a) * 124,
      Math.sin(a) * 124,
      269,
      46 + rand() ** 2 * 234,
      12 + rand() * 19,
      choose([iron, nickel, bronze]),
      amber,
    )
  }
  tram(y, 265, 2, 88, 17, bronze, sky)
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8
    m.radial(a, 226, 4, 146, 44, 36, nickel, true)
    m.beam(polar(a, 165, -142), polar(a, 263, -21), 10, iron)
    m.beam(polar(a, 164, 167), polar(a, 263, 34), 6, brass)
  }
  for (const side of signs)
    part(0, 0, 0, 0, side < 0 ? pi : 0, 0, () => {
      const chine = (x) => -43 + 0.00049 * (x - 515) ** 2
      for (const z of signs) {
        const at = 148 * z
        truss(y, [90, -122, at], [944, 89, at], 21, 19, nickel, sky, 16)
        for (const a of [23, 107, -68]) {
          m.beam([170, a, at - 10 * z], [958, 97 + a * 0.31, at + 47 * z], 6, a < 0 ? iron : nickel)
        }
        const arc = (x) => [
          x,
          382 * Math.sqrt(Math.max(0, 1 - ((x - 135) / 880) ** 2)) + 18,
          at * 0.58,
        ]
        for (let i = 0; i < 24; i++) {
          const x = 115 + i * 37,
            j = x + 37
          const a = arc(x),
            b = arc(j)
          m.beam(a, b, 17 - i * 0.25, i % 5 === 0 ? bronze : ceramic)
          m.beam([x, a[1] - 27, a[2]], [j, b[1] - 27, b[2]], 6, iron)
          l.beam([x, a[1] + 17, a[2] + 12 * z], [j, b[1] + 17, b[2] + 12 * z], 1.4, amber)
          if (i % 3 === 0) {
            lamp([x, a[1] + 19, a[2]], i % 6 ? amber : red, 29, i % 6 ? 0 : 1)
            m.beam(a, [x - 42, chine(x) + 18, at], 2, aluminium)
            m.beam(a, [x + 89, chine(x + 89) + 12, at], 2, i % 2 ? iron : nickel)
          }
        }
        m.beam(arc(1003), [941, 62, at], 14, bronze)
        for (let i = 0; i < 23; i++) {
          const x = 155 + i * 35,
            h = chine(x)
          const r = 164 - i * 2.44
          m.box(x, h - 33, z * r, 28, 61, 40, choose([slate, nickel, ceramic, bronze]), 0, true)
          m.box(x, h + 20, z * r, 27, 34, 36, nickel, 0, true)
          m.box(x, h - 69, z * r, 33, 8, 46, iron)
          if (i % 3 !== 0) l.box(x, h + 7, z * (r + 25), 26, 5, 4, sky)
          if (i % 5 === 0) lamp([x, h + 10, z * (r + 27)], sky, 33)
        }
      }
      const rail = (x) => [x, chine(x), 0, 202 - x * 0.084, 95 - x * 0.039]
      for (let i = 0; i < 14; i++) {
        const x = 128 + i * 57
        carapace(
          m,
          [rail(x), rail(x + 54)],
          choose([ceramic, aluminium, iron, nickel, nickel]),
          slate,
        )
        if (i > 0) m.box(x - 5, chine(x), 0, 25, 112, 223, iron, true)
        for (let k = 0; k < 6; k++) {
          const z = -76 + k * 30,
            h = 20 + 60 * rand()
          m.box(
            x + 29,
            chine(x) + 68 + h * 0.5,
            z,
            46,
            h,
            27,
            choose([iron, nickel, ceramic, brass]),
            0,
            true,
          )
          m.box(x + 29, chine(x) + 68 + h, z, 30, 5, 26, slate)
        }
        if (i % 4 === 1) {
          const h = chine(x)
          spire(
            y,
            x + 17,
            85 * side,
            h + 76,
            (i > 10 ? 57 : 127) * (0.75 + 0.54 * rand()),
            22,
            nickel,
            sky,
          )
          m.box(x + 23, h - 130, 0, 47, 140, 167, iron, 0, true)
          m.box(x + 23, h - 190, 0, 55, 62, 179, nickel)
          m.box(x + 23, h - 177, 0, 58, 22, 176, bronze)
        }
      }
      hangar(y, 0, 981, 77, 175, aluminium, sky)
      spire(y, 908, 1, 128, 227, 40, nickel, sky)
      spire(y, 915, 7, 34, -226, 27, iron, amber)
      for (const dir of signs) {
        truss(y, [177, -272, dir * 111], [784, -37, dir * 136], 27, 19, bronze, amber, 15)
        m.beam([172, -386, dir * 77], [719, -55, dir * 136], 6, iron)
        m.beam([171, -390, dir * 77], [175, -260, dir * 119], 7, ceramic)
      }
    })
  for (const a of [pi * 0.5, pi * 1.5]) {
    m.radial(a, 277, -76, 384, 94, 214, iron, true)
    hangar(y, a, 486, -64, 181, nickel, amber)
    spire(y, 0, 278 * Math.sin(a), -79, -212, 35, ceramic, amber)
  }
  for (const s of signs) {
    y.flood(s * 481, 116, 187, 381, sky, 1.9)
    y.flood(s * 221, 249, -28, 275, amber, 1.65)
    y.flood(s * 681, -141, -225, 302, blue, 1.61)
  }
  y.assembly.rotation.set(0.229, -0.58, -0.171, 'ZXY')
}

// Through-dock for shipbuilding. The partially plated liner is attached
// to its keel blocks: no ship entity is generated at the mooring beacon.
export function slipway(y) {
  const { metal: m, light: l, part, rand, choose, lamp } = y
  for (const z of signs)
    part(0, 0, 0, 0, z < 0 ? pi : 0, 0, () => {
      const rail = 252
      truss(y, [-923, -127, rail], [924, -127, rail], 44, 46, nickel, sky, 34)
      truss(y, [-847, 151, rail], [901, 151, rail], 17, 17, iron, amber, 33)
      m.box(0, -188, rail, 1742, 48, 115, iron, 0, true)
      m.box(0, -204, rail + 37, 1697, 17, 81, nickel)
      l.box(0, -176, rail + 59, 1718, 4, 4, amber)
      m.box(0, -214, 183, 1718, 48, 126, iron, 0, true)
      truss(y, [-842, -226, 104], [861, -226, 104], 29, 21, nickel, sky, 22)
      for (let p = 0; p < 17; p++) {
        const x = -809 + p * 101
        m.box(x, -219, 113, 23, 25, 278, bronze)
        m.box(x, -247, 205, 91, 18, 64, p % 3 === 0 ? nickel : slate)
        m.box(x, -260, 211, 78, 7, 31, iron)
        for (let i = 0; i < 4; i++) {
          m.box(x + i * 18 - 24, -262, 169, 11, 10 + rand() * 24, 71, nickel)
        }
        if (p % 3 === 0) {
          m.box(x + 17, -263, 103, 62, 48, 135, slate, 0, true)
          m.box(x + 17, -289, 103, 74, 10, 131, ceramic)
          m.box(x + 17, -297, 103, 53, 6, 117, iron)
          l.box(x + 17, -300, 137, 47, 4, 9, sky)
        }
      }
      for (let i = 0; i < 22; i++) {
        const x = -855 + i * 81
        m.box(x, 51, rail, 33, 270, 36, choose([nickel, iron, slate]))
        m.box(x, 78, rail + 17, 17, 144, 17, clay)
        m.beam([x, -196, rail + 89], [x, 69, rail], 8, iron)
        m.beam([x - 73, -129, rail + 57], [x, -61, rail + 41], 5, bronze)
        m.box(x, -145, rail + 58, 68, 114, 43, choose([nickel, slate, ceramic, clay]), 0, true)
        m.box(x, -104, rail + 81, 72, 28, 13, iron, 0, true)
        if (i % 3 === 1) l.box(x, -99, rail + 89, 53, 5, 4, sky)
        if (i % 2 === 0) {
          m.box(x, -148, 122, 29, 46, 326, iron)
          m.box(x, -101, 107, 27, 78, 42, bronze)
          l.box(x, 93, rail - 21, 8, 66, 5, sky)
        }
        if (i % 5 === 0) {
          m.box(x, -217, rail, 76, 51, 144, bronze)
          spire(y, x, rail, -198, -(i === 0 ? 80 : 144), 27, nickel, amber)
        }
        if (i % 5 === 0) {
          m.box(x, 25, rail + 54, 74, 256, 71, nickel, 0, true)
          m.box(x, 153, rail + 28, 93, 71, 111, iron, 0, true)
          m.box(x, 164, rail + 27, 79, 45, 126, clay)
          m.box(x, 253, rail, 27, 240, 36, clay)
          m.beam([x, 352, rail], [x, 113, rail + 76], 10, bronze)
          m.beam([x, 360, rail], [x, 185, rail - 100], 9, nickel)
          lamp([x, 377, rail], red, 39, 1)
          lamp([x, 145, rail - 46], sky, 57)
        }
      }
      for (const x of [-762, -122, 526]) {
        const high = x < 0 ? 314 : 283
        m.box(x, high - 86, rail, 77, high - 108, 76, clay)
        m.box(x, high, rail, 127, 107, 121, iron, 0, true)
        m.box(x, high - 7, rail, 138, 48, 142, nickel, 0, true)
        l.box(x, high + 24, rail, 136, 6, 144, sky)
        for (const s of signs) {
          m.beam([x + 45 * s, high, rail + 21], [x + 45 * s, high, 23], 14, clay)
          m.beam([x + 45 * s, high + 57, rail + 23], [x + 45 * s, high + 23, 40], 7, ceramic)
          m.beam([x + 45 * s, high - 4, 35], [x + 45 * s, high + 31, 35], 6, nickel)
        }
        m.box(x, high - 1, 29, 126, 52, 55, bronze)
        m.box(x, high - 31, 29, 72, 21, 66, iron)
        m.box(x, high - 76, 29, 21, 92, 21, slate)
        m.box(x, high - 119, 29, 87, 14, 72, clay)
        l.box(x, high - 129, 29, 54, 6, 45, sky)
        lamp([x, high - 132, 29], sky, 72)
      }
    })
  carapace(
    m,
    [
      [-659, 29, 0, 139, 99],
      [-551, 21, 0, 149, 110],
      [-371, 13, 0, 174, 115],
      [-302, 8, 0, 156, 98],
      [168, 0, 0, 114, 72],
      [471, -9, 0, 76, 52],
      [602, -26, 0, 71, 27],
    ],
    slate,
    iron,
  )
  for (let i = 0; i < 14; i++) {
    const x = i * 78 - 558
    const w = 125 - i * 4.2,
      h = 111 - i * 4
    carapace(
      m,
      [
        [x, 6, 0, w * 1.19, h],
        [x + 66, 3, 0, w * 1.12, h - 3],
      ],
      i < 8 ? ceramic : iron,
      slate,
    )
    for (const s of signs) {
      m.box(x, 4, w * s * 1.09, 11, 118 - i * 5, 21, bronze)
      if (i >= 7) continue
      m.box(x + 39, 11, w * s * 1.093, 57, 45, 26, nickel, 0, true)
      for (let j = 0; j < 5; j++) {
        m.box(
          x + 37,
          h * 0.91 + 9,
          s * (j * 15),
          62,
          12 + rand() * 14,
          12,
          choose([aluminium, iron, nickel, bronze]),
        )
      }
    }
  }
  for (let i = 0; i < 18; i++) {
    const x = -606 + i * 65
    const z = 105 - i * 2.6
    const height = i < 4 ? 144 : i < 10 ? 133 : 122 - i * 2
    m.box(x, height - 24, 0, 58, 42, z * 1.74, i % 4 ? slate : iron)
    m.box(x, height - 1, 0, 54, 7, z, choose([ceramic, nickel, iron]))
    l.box(x, height + 4, z * 0.67, 39, 3, 3, sky)
    for (const s of signs) {
      m.box(x, height + 3, z * 0.54 * s, 41, 11, 13, bronze)
      m.box(x, height + 6, z * 0.32 * s, 27, 11, 17, nickel)
      if (i % 5 === 0) m.box(x, height + 12, z * 0.32 * s, 21, 7, 35, slate)
    }
  }
  for (const z of [-88, 0, 88])
    part(-659, 22, z, 0, 0, pi / 2, () => {
      m.tower(0, 0, -9, 63, 35, 39, iron)
      m.tower(0, 0, 57, 76, 27, 42, nickel)
      m.tower(0, 0, 75, 79, 32, 34, shadow)
    })
  part(0, 0, 0, 0, 0.5 * pi, 0, () => {
    truss(y, [-257, -162, 535], [257, -162, 535], 71, 51, nickel, sky, 11)
    truss(y, [-257, -162, -520], [257, -162, -520], 71, 51, nickel, sky, 11)
  })
  for (const [x, z] of [
    [-383, 351],
    [465, -368],
  ]) {
    drum(y, x, z, -247, 113, 124, iron, sky, 9)
    spire(y, x, z, 83, x < 0 ? 352 : 172, 51, ceramic, sky)
    spire(y, x, z, -224, -169, 35, bronze, amber)
    part(x, -127, z, 0, z < 0 ? pi * 0.5 : -pi * 0.5, 0, () =>
      hangar(y, 0, 276, 34, 165, aluminium, amber),
    )
  }
  for (const s of signs) {
    y.flood(s * 341, 228, 0, 494, sky, 2.07)
    y.flood(s * 645, 122, s * 305, 321, amber, 2.31)
    y.flood(s * 183, -330, -s * 119, 417, blue, 2.03)
  }
  y.assembly.rotation.set(0.457, -0.972, 0.135, 'ZXY')
}
