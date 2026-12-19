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
  aqua,
  clay,
  rust,
} from './yardkit.js'
// Densely layered outpost for unpatrolled routes. A continuous inhabited
// spine supports three short arms ending at shielded, recessed entry bays.
export function outpost(y) {
  const { metal: m, light: l, part, lamp, choose, rand } = y
  drum(y, 0, 0, -269, 456, 204, iron, amber, 14)
  drum(y, 0, 0, -351, 96, 249, rust, amber, 8)
  spire(y, 0, 0, 438, 369, 91, bronze, amber)
  spire(y, 0, 0, -327, -349, 98, iron, amber)
  for (let j = 0; j < 3; j++)
    part(0, 0, 0, 0, (tau * j) / 3, 0, () => {
      const x = 462,
        h = j === 0 ? 294 : j === 1 ? 104 : 228
      truss(y, [128, -89, 0], [785, -110, 0], 62, 123, rust, amber, 9)
      carapace(
        m,
        [
          [120, 62, 0, 137, 221],
          [442, 91, 0, 192, 209],
          [584, 0, 0, 172, 163],
          [756, -41, 0, 106, 94],
        ],
        iron,
        slate,
      )
      drum(y, x, 0, -243, h, 119, bronze, amber, 8)
      spire(y, x + 18, 0, h - 22, 204, 72, clay, amber)
      for (const s of signs) {
        for (let i = 0; i < 8; i++) {
          const u = 166 + i * 53
          const w = 38 - i,
            h = 115 + 125 * rand()
          const z = 188 * s
          m.box(u, 68, z, w, h + 166, 77, choose([iron, slate, slate, clay, iron]), 0, true)
          m.box(u, 130 + h * 0.22, z + s * 31, 42, h, 22, nickel, 0, true)
          m.box(u, 8 + h * 0.22, z + s * 31, w, 47, 29, choose([clay, iron, bronze]))
          l.box(u, 17 + h * 0.22, z + s * 48, w * 0.72, 4, 3, amber)
          if (i % 3 === 1) {
            spire(y, u, z, 193, h, 25, iron, amber)
            m.beam([u, -116, z], [u - 148, -356, z * 0.3], 9, bronze)
          }
        }
        m.beam([431, 118, 103 * s], [242, 401, 107 * s], 13, bronze)
        m.beam([311, 422, 52 * s], [123, 597, 31 * s], 7, nickel)
        m.beam([107, -494, 57 * s], [706, -153, 92 * s], 19, iron)
        m.beam([159, -371, 67 * s], [698, -129, 117 * s], 8, bronze)
        for (let k = 0; k < 5; k++) {
          const u = 746 - k * 43
          m.box(u, -24, s * 139, 39, 302 - k * 12, 53, k % 2 ? ceramic : clay, 0, true)
          m.box(u, -12, s * 169, 34, 89, 11, iron)
          lamp([u, 36, s * 181], amber, 26)
        }
      }
      hangar(y, 0, 853, -62, 201, iron, amber)
      for (let k = 0; k < 4; k++) {
        const z = (k - 1.5) * 97
        const h = k === 2 || k === 1 ? 287 : 344
        m.box(331, -h, z, 109, 132, 82, slate, 0, true)
        m.box(331, -h - 65, z, 89, 49, 69, nickel)
        m.beam([331, -h, z], [345, -116, z], 15, iron)
        l.box(379, -h - 68, z, 6, 18, 55, red)
        if (k % 3 === 0) spire(y, 340, z, -h - 83, -143, 17, clay, red)
      }
      for (let i = 0; i < 9; i++) {
        const a = 0.36 + i * 0.161
        const r = 176 + rand() * 123
        const height = 125 + rand() * 276
        m.radial(a, r, 236, 97, 322, 53, iron, true)
        const [x, , z] = polar(a, r, 0)
        spire(y, x, z, 321, height, 26, choose([nickel, clay, iron]), amber)
        m.radial(a, r + 56, 127, 43, 248, 43, clay, true)
        l.radial(a, r + 77, 111, 5, 11, 32, amber)
      }
      lamp([820, 62, 0], red, 52, 1)
    })
  for (let i = 0; i < 3; i++) {
    y.flood(...polar((tau * i) / 3, 892, 11), 443, amber, 2.8)
    y.flood(...polar((tau * (i + 0.5)) / 3, 427, 315), 311, 0xff612a, 1.76)
  }
  y.assembly.rotation.set(0.288, -0.269, -0.111, 'ZXY')
}

// A sparsely inhabited station on the last leg of a line. Curved rectangular
// foil patches are attached at four corners to the radial spar and stays.
export function windward(y) {
  const { metal: m, light: l, part, choose, lamp, rand } = y
  drum(y, 0, 0, -347, 319, 138, nickel, sky, 12)
  spire(y, 0, 0, -307, -350, 65, ceramic, aqua)
  spire(y, 0, 0, 286, 146, 57, bronze, aqua)
  tram(y, 268, -75, 59, 15, nickel, sky)
  for (let j = 0; j < 3; j++)
    part(0, 0, 0, 0, (tau * j) / 3, 0, () => {
      truss(y, [117, -41, 0], [913, 114, 0], 22, 18, ceramic, aqua, 18)
      truss(y, [118, -144, 0], [657, -22, 0], 13, 24, iron, sky, 10)
      m.beam([68, -286, 0], [855, 105, 0], 9, nickel)
      m.beam([66, 208, 0], [572, 46, 0], 12, bronze)
      hangar(y, 0, 478, -76, 132, aluminium, sky)
      spire(y, 366, 0, -124, -244, 37, bronze, aqua)
      drum(y, 611, 0, -73, 134, 63, ceramic, sky, 6)
      const foil = (u, v) => {
        const width = 582 * (1 - v * 0.956)
        return [
          305 + u * width + 93 * v,
          22 + v * 782 - u * (1 - v) * 0.63 * 88 + 104 * u,
          49 + 123 * Math.sin(pi * u) * Math.sin(pi * v) - 134 * v + 17 * u,
        ]
      }
      for (const v of [0, 1]) {
        for (let i = 0; i < 18; i++)
          m.beam(
            foil(v, i / 18),
            foil(v, (i + 1) / 18),
            v === 0 ? 11 : 5,
            v === 0 ? nickel : aluminium,
          )
        m.beam(foil(0, v), foil(1, v), 7, bronze)
        m.beam([286, 0, -52], foil(0, v), 8, ceramic)
        m.beam([234, -128, 39], foil(1, v), 3, nickel)
      }
      m.beam(foil(1, 0), [923, 114, 0], 8, nickel)
      m.beam([127, 180, 0], foil(0, 1), 4, bronze)
      m.beam([126, 88, 11], foil(0, 0.67), 3, bronze)
      const grid = 14
      for (let u = 0; u < grid; u++)
        for (let v = 0; v < grid; v++) {
          const xa = u / grid,
            xb = (u + 0.976) / grid,
            ya = v / grid,
            yb = (v + 0.96) / grid
          const corners = [foil(xa, ya), foil(xa, yb), foil(xb, yb), foil(xb, ya)]
          const tint = choose(
            u % 4 === 0 ? [brass, ceramic, bronze] : [0x6cbccc, 0x94bac4, 0x55b6bf, 0xb1c8c7],
          )
          m.face(...corners, tint, false, 1)
          m.face(...corners.reverse(), tint, false, 0.87)
          if (u % 3 === 0) {
            l.beam(foil(xa, ya), foil(xa, yb), 0.96, aqua)
            m.beam(foil(xa, ya), foil(xa, yb), 1.21, bronze)
          }
          if (v % 4 === 0 && u % 3 === 0) lamp(foil(xa, ya), sky, 9 + rand() * 12)
        }
      for (const s of signs) {
        m.radial(s * 0.35, 186, 16, 123, 95, 66, iron, true)
        m.beam([167, -74, s * 203], [83, -251, s * 69], 5, nickel)
        spire(y, 166, s * 117, 26, 167, 26, bronze, aqua)
      }
      lamp(foil(0.5, 1), aqua, 47)
      lamp([928, 117, 0], red, 32, 1)
    })
  for (let i = 0; i < 3; i++) {
    y.flood(...polar((tau * i) / 3 - 0.41, 420, 358), 578, aqua, 1.94)
    y.flood(...polar((tau * i) / 3 + 0.26, 231, -179), 307, amber, 1.46)
  }
  y.assembly.rotation.set(0.23, -0.894, 0.171, 'ZXY')
}
