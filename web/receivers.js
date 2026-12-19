import {
  drum,
  spire,
  tram,
  truss,
  hangar,
  signs,
  tau,
  pi,
  polar,
  aluminium,
  nickel,
  slate,
  bronze,
  iron,
  sky,
  amber,
  ceramic,
  red,
} from './yardkit.js'

// A segmented, shallow dish with illuminated optical fibre around the rim.
// Both the reflector and the receiver frame rotate about the same pivot.
function mirror(y, size) {
  const { metal: m, light: l, choose, lamp } = y
  const seat = (a) => [size * Math.cos(a), size * 0.348, size * Math.sin(a)]
  const sample = (fraction, angle, offset) =>
    polar(angle, fraction * size, offset + size * 0.348 * fraction * fraction)
  for (let i = 0; i < 30; i++) {
    const a = (tau * i) / 30,
      b = (tau * (i + 0.972)) / 30
    for (let j = 1; j < 7; j++) {
      const low = j / 7,
        high = (j + 0.982) / 7
      const points = [sample(low, a, 0), sample(low, b, 0), sample(high, b, 0), sample(high, a, 0)]
      m.face(...points, choose([aluminium, nickel, 0xc5d8e0, 0xffffff, 0x819aa9]))
      m.face(...points.reverse(), slate)
      m.beam(sample(low, a, -1), sample(high, a, -1), 1.92, bronze)
    }
    if (i % 3 === 0) {
      m.beam([0, -39, 0], seat(a), 6, iron)
      m.beam(sample(0.36, a, -48), sample(0.4, a, -1), 4, ceramic)
      lamp(seat(a), sky, 23)
    }
    if (i % 10 === 0) {
      m.beam(seat(a), [0, 173, 0], 4, bronze)
      m.beam(seat(b), [0, 173, 0], 2, iron)
    }
  }
  m.arc(size - 5, size + 11, 0.349 * size, 17, 0, tau, bronze, false, 60)
  l.arc(size + 11, size + 13, 0.349 * size, 7, 0, tau, sky, false, 60)
  m.tower(0, 0, -28, 11, 56, 46, iron)
  m.tower(0, 0, 154, 189, 18, 13, aluminium)
  l.tower(0, 0, 144, 156, 14, 18, sky)
  lamp([0, 144, 0], 0xadccff, 59)
}
export function tides(y) {
  const { metal: m, light: l, part, lamp, choose } = y
  drum(y, 0, 0, -328, 245, 147, aluminium, sky, 12)
  spire(y, 0, 0, 228, 478, 53, bronze, sky)
  spire(y, 0, 0, -278, -478, 81, nickel, sky)
  tram(y, 305, 6, 104, 18, ceramic, sky)
  for (let i = 0; i < 3; i++) {
    const a = (tau * i) / 3
    part(0, 0, 0, 0, a, 0, () => {
      truss(y, [125, 3, 0], [621, -16, 0], 49, 42, nickel, sky, 11)
      truss(y, [71, -221, 0], [653, -127, 0], 26, 64, iron, amber, 10)
      for (const s of signs) {
        m.beam([101, 237, 83 * s], [605, 15, 54 * s], 13, iron)
        m.beam([80, 279, 58 * s], [396, 41, 54 * s], 7, nickel)
        m.beam([67, -464, 35 * s], [627, -113, 71 * s], 11, nickel)
        m.beam([123, -247, 64 * s], [486, 11, 61 * s], 12, bronze)
        l.beam([117, 219, 85 * s], [602, -4, 69 * s], 3, sky)
        for (let j = 0; j < 8; j++) {
          const x = 149 + j * 41
          m.box(x, 11, 52 * s, 32, 67, 42, choose([iron, ceramic, bronze]), 0, true)
        }
      }
      drum(y, 635, 0, -242, 58, 92, nickel, amber, 6)
      spire(y, 635, 0, -222, -158, 38, iron, sky)
      part(636, 128, 0, 0.892, -a, 0.17, () => {
        mirror(y, 223)
        m.tower(0, 0, -116, -27, 62, 48, iron, true, 21)
        l.tower(0, 0, -76, -70, 57, 57, amber, false, 21)
      })
      for (let j = 0; j < 7; j++) {
        const t = 0.189 + j * 0.071
        const [x, , z] = polar(t, 255, 35)
        spire(y, x, z, 16, 126 + (j % 4) * 34, 17, ceramic, sky)
      }
      m.radial(pi / 3, 243, -92, 244, 84, 126, iron, true)
      hangar(y, pi / 3, 449, -51, 166, ceramic, sky)
      lamp([713, -264, 0], red, 42, 1)
    })
    y.flood(...polar(-a, 550, 219), 439, 0x57baff, 2.08)
    y.flood(...polar(-a + 0.69, 376, -244), 444, amber, 1.49)
  }
  y.assembly.rotation.set(0.406, -0.417, 0.269, 'ZXY')
}
