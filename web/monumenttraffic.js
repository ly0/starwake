// Small, automated service tenders circulate outside the surveyed bore.
// These are part of the plant, with no inventory or combat identity.
import { offsetPoint } from './geodesy.js'
import { finish as F } from './monumentkit.js'
const tau = 2 * Math.PI
const both = [-1, 1]

export function serviceBoats(c, k) {
  const { plan, steel, skin, black, silver, amber, white, shade, box, glow, spin, lod } = k
  if (!k.on && !k.building) return
  const { bearing, datum, at } = plan
  const co = Math.cos(bearing),
    si = Math.sin(bearing)
  const angle = ((c.chart.seed % 419) + 67 * plan.index) * 0.034
  // Long, near-level straights across either end. Survey the orbit at
  // build time so the ships clear the taller hills on the far side.
  const a = 2570,
    b = 2490
  let deck = 0
  for (let j = 0; j < 56; j++) {
    const phi = (tau * j) / 56
    const x = a * Math.sin(phi),
      z = b * Math.cos(phi)
    const p = offsetPoint(at, x * co - z * si, -x * si - z * co, c.R)
    deck = Math.max(deck, c.level(p) - datum)
  }
  const ceiling = Math.max(726, deck + 317)
  const paint = k.building ? 0xe88227 : 0xbd6334
  function tender(loaded) {
    // Spine, armored cockpit, forked tail and four cantilevered pods.
    box(steel, F.metal, 0, 1, -1, 9, 8, 56)
    box(skin, F.shell, 0, 2, -22, 16, 9, 17, 0, 0, 0.086)
    box(black, F.glass, 0, 4, -30, 14, 5, 7, 0, 0, -0.29)
    box(paint, F.shell, 0, 7, -23, 12, 2, 11)
    if (loaded) {
      for (let j = -1; j <= 1; j++) {
        box(j ? shade : paint, F.shell, 0, -2, 4 + 13 * j, 21, 13, 12.3)
        box(silver, F.metal, 0, -1, 10 + 13 * j, 22, 14, 1.2)
        box(black, F.grate, 0, -8, 4 + 13 * j, 22, 2, 10)
      }
    } else {
      box(shade, F.metal, 0, 4, 2, 12, 6, 24)
      box(white, F.shell, 0, -4, 2, 16, 4, 19)
      box(paint, F.shell, 0, 9, 3, 6, 4, 11)
    }
    for (const sign of both) {
      box(steel, F.shell, sign * 6, 1, 22, 6, 6, 22)
      box(paint, F.enamel, sign * 8, 9, 24, 2.4, 15, 10, 0, sign * -0.36, 0.47)
      box(black, F.well, sign * 6, 1, 32, 5.8, 6.4, 4)
      glow(0xa2deff, sign * 6, 1, 34, 4.9, 4.8, 2.2, 4.8)
      glow(white, sign * 5, -1, -31, 4.3, 2.2, 2.2, 4)
      for (const u of both) {
        const z = u * 15 + 1
        box(shade, F.metal, sign * 13, 2, z, 21, 3.4, 7, sign * -0.24)
        const x = sign * 22
        box(steel, F.metal, x, 1, z + 3, 7.7, 7.8, 18)
        box(paint, F.shell, x, 2, z - 2, 8, 7, 6)
        box(black, F.well, x, -3, z + 6, 6.9, 6, 7)
        glow(0x8cd5ff, x, -6.5, z + 6, 4.9, 1.5, 4.7, 3.2)
        glow(sign > 0 ? 0x6be6aa : 0xff4524, x + sign * 4.1, 3, z + 4, 1.8, 1.8, 3.5, 3.1)
        lod(2, () => {
          for (let j = -1; j <= 1; j++) box(black, F.grate, x, 5, z + 5 + j * 2, 6, 0.76, 1.5)
          box(silver, F.metal, x, -1, z + 9, 8.5, 7, 2)
        })
      }
    }
    glow(amber, 0, 8, -22, 2, 1.6, 3, 4, true)
  }
  const groups = k.building ? 1 : 2
  for (let i = 0; i < groups; i++) {
    const sign = i ? -1 : 1
    const rate = sign * (i ? 0.032 : 0.025)
    const bank = sign * Math.min(0.47, Math.atan((a * rate * rate) / c.chart.gravity))
    for (let j = 0; j < (i ? 1 : 3); j++) {
      const rx = a + 82 * i + 41 * j,
        rz = b + 111 * i + 52 * j
      const h = ceiling + i * 544 + j * 32
      const offset = angle + i * 2.859 - j * 0.089
      const fly = (node, _, t) => {
        const p = offset + t * rate,
          u = Math.sin(p),
          v = Math.cos(p)
        node.position.set(rx * u, h + 103 * Math.sin(p * 2), rz * v)
        node.rotation.set(
          Math.atan2(206 * sign * Math.cos(p * 2), Math.hypot(rx * v, rz * u)),
          Math.atan2(-sign * rx * v, sign * rz * u),
          bank,
          'YXZ',
        )
      }
      fly.service = true
      spin(null, 0, () => lod(1, () => tender(!i && j !== 2)), fly)
    }
  }
}
