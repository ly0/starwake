import {
  drum,
  spire,
  truss,
  hangar,
  carapace,
  signs,
  pi,
  aluminium,
  nickel,
  slate,
  bronze,
  iron,
  sky,
  amber,
  ceramic,
  red,
  blue,
  clay,
  shadow,
} from './yardkit.js'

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
