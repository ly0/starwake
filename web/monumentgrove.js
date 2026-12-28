import { finish as F } from './monumentkit.js'
const both = [-1, 1],
  quarter = Math.PI / 2
const moss = 0x4a773e,
  aqua = 0x719f99

export function gardenWorks(k, c) {
  const {
    skin,
    shade,
    black,
    white,
    accent,
    steel,
    silver,
    fluor,
    grow,
    box,
    group,
    glow,
    drum,
    mount,
    lod,
    around,
    effect,
    beam,
    tube,
    part,
    rng,
  } = k
  const { trellis, foundation, tower } = c
  function canopy(x, y, z, size) {
    const height = size * (0.76 + 0.37 * rng())
    const r = height * (0.261 + 0.174 * rng())
    grow(x, y - 4, z, r, height, rng() > 0.57 ? 4 : 6)
    grow(x - r * 0.816, y - 7, z - 5, r * 0.71, height * 0.719, 3)
    if (rng() > 0.42) grow(x + r * 0.71, y - 8, z + 5, r * 0.53, height * 0.55, 5)
  }
  function beds(w, h, d, side, z) {
    foundation(w, d, 188)
    drum(shade, F.well, 0, h * 0.52, 0, w * 0.657, h * 0.943, 'facet')
    for (let i = 0; i < 3; i++) {
      const y = h * (0.314 + 0.294 * i),
        r = w * (0.459 - i * 0.048)
      group(-side * i * 27, y, 0, 0, 0, 0, () => {
        drum(steel, F.grate, 0, 0, 0, 2 * r, 107, 'flare')
        tower(43, r, 71)
        drum(moss, F.crop, 0, 76, 0, 1.91 * r, 28)
        drum(silver, F.enamel, 0, 89, 0, r * 1.98, 21, 'belt')
        around(13, r * 0.813, 89, (j) => {
          const s = 49 + 67 * rng()
          canopy(0, 0, 0, s)
          if (j % 4 === 1) effect('pollen', 0, 96, 0, 244, 202, 176, fluor)
          lod(1, () => {
            canopy(r * 0.096, 0, 11, s * 0.831)
            grow(0, -13, 36, 26, 37, 5)
          })
        })
      })
    }
    group(-side * w * 0.398, h * 0.471, 0, -side * quarter, 0, 0, () => {
      box(shade, F.well, 0, 14, 0, 177, 441, 87)
      mount('bundle', 0, 86, 42, 1.16)
      mount('shutters', 0, -93, 41, 0.811)
      effect('spray', 0, -167, 65, 386, 223, 244, 0x98ccc1, 0.581)
      effect('drip', 0, 193, 63, 135, 493, 122, 0x97cfc7, 0.788)
    })
  }
  function vault(w, h, d, x, y, z) {
    const n = Math.abs(x) / 1076
    for (const a of both) {
      box(skin, F.enamel, 0, 0, a * d * 0.411, w, h * 0.824, 31)
      box(shade, F.metal, 0, -h * 0.352, a * d * 0.399, w, 36, 57)
      box(silver, F.metal, 0, h * 0.407, a * d * 0.39, w, 20, 49)
      beam(
        steel,
        F.metal,
        [-w * 0.481, h * 0.341, a * d * 0.434],
        [w * 0.481, -h * 0.34, a * d * 0.443],
        15,
        22,
      )
    }
    for (let j = -2; j <= 2; j++) {
      const i = j * w * 0.18
      box(j === 0 ? accent : shade, F.metal, i, h * 0.304, 0, 11, 37, d * 0.784)
      box(aqua, F.glass, i, h * 0.436, 0, w * 0.174, 9, d * 0.669)
      if (j % 2 === 0) lod(1, () => tube(steel, [i, h * 0.235, -d * 0.386], [i, h * 0.235, d * 0.386], 8))
    }
    box(black, F.grate, 0, -19, 0, w * 0.96, h * 0.231, d * 0.617)
    box(fluor, F.charge, 0, -h * 0.178, 0, w * 0.774, 29, d * 0.484)
    for (const a of both) box(shade, F.metal, 0, -h * 0.252, a * d * 0.314, w * 0.917, 43, 11)
    if (n < 0.49) {
      if (Math.abs(z) < 1000) effect('shaft', 0, -77, 0, 418, 1008, 358, 0xbeecac, 0.68)
      if (z === 0) mount('shutters', 0, 0, 131, 1.06)
    }
  }
  function stem(w, h, d, side) {
    foundation(w, d, h * 0.188, true)
    drum(shade, F.grate, 0, h * 0.49, 0, w * 0.526, h * 0.897)
    const count = 9
    for (let j = 0; j < count; j++) {
      const a = (Math.PI * 2 * j) / count
      const pt = (r, y, t) => [Math.cos(a + t) * r, y, Math.sin(a + t) * r]
      const from = pt(158, h * 0.083, 0),
        to = pt(124, h * 0.835, 0.914)
      beam(j % 3 ? skin : accent, F.enamel, from, to, 52)
      tube(silver, pt(179, h * 0.14, 0), pt(146, h * 0.817, 0.914), 17)
      beam(steel, F.metal, pt(92, h * 0.564, 0.757), pt(183, h * 0.956, 1.12), 42)
    }
    for (let j = 0; j < 4; j++) {
      const y = h * (0.202 + j * 0.163),
        r = w * (0.47 - j * 0.03)
      tower(y, r, 79, 12)
      if (j % 2 === 0) around(7, r * 0.94, y + 24, () => canopy(0, 0, 0, 54 + rng() * 57))
    }
    tower(h * 0.891, w * 0.478, 121)
    group(-side * 174, h * 0.589, 0, -side * quarter, 0, 0, () => mount('bundle', 0, 0, 0, 1.131))
    effect('jet', 0, h * 0.667, 180, 338, 381, 336, 0x8ec9cb, 0.831)
  }
  function sail(w, h, d, side, cy) {
    // A leaf is built from offset, ribbed catchment trays. The sloping
    // leading edge empties into a runnel above the suspended reservoir.
    box(shade, F.metal, 0, -42, 0, w * 0.919, 88, 115)
    for (let i = -6; i <= 6; i++) {
      const t = i / 6,
        x = side * w * i * 0.073
      const span = d * (0.269 + 0.671 * Math.sqrt(1 - t * t))
      const y = 72 * t * t - 26
      for (const a of both) {
        const start = [x, y - 62, 0],
          end = [x + w * 0.045 * side, y + 54, a * span * 0.5]
        beam(steel, F.metal, start, end, 29, 41)
        part(
          'slab',
          i % 3 === 0 ? skin : aqua,
          F.glass,
          x + 42 * side,
          y + 11,
          a * span * 0.237,
          w * 0.069,
          33,
          span * 0.476,
          side * a * 0.164,
          0.072,
          -a * 0.21,
        )
        lod(1, () => {
          tube(silver, [x + 18, y - 39, 0], [x + 101, y + 89, a * span * 0.471], 15)
          glow(white, x + 61 * side, y + 21, a * span * 0.437, 24, 4, 5, 0.99)
        })
      }
      if (i % 2 === 0) {
        beam(shade, F.metal, [x, -62 + 57 * t * t, 0], [x, y - 31, 0], 44, 86)
        box(black, F.grate, x, -72, 0, 68, 61, 159)
        glow(fluor, x, -105, 0, 18, 8, 72, 1.15)
      }
    }
    group(-side * 386, -98, 0, 0, 0, 0, () => {
      drum(shade, F.shell, 0, 0, 0, 308, 129, 'neck')
      tower(-64, 145, 54, 13)
      mount('pressure', 0, -83, 0, 0.719, 0, quarter)
    })
    for (const a of both) {
      beam(skin, F.metal, [-side * w * 0.426, 92, 0], [side * w * 0.084, 88, a * d * 0.332], 45)
      beam(shade, F.metal, [side * w * 0.425, 83, 0], [-side * w * 0.116, 83, a * d * 0.332], 36)
      tube(silver, [-side * w * 0.381, -29, 0], [side * w * 0.282, -48, a * d * 0.304], 24)
    }
    effect('stack', 0, 28, 0, 1210, 483, 934, 0xc3efeb, 0.597)
    effect('pollen', 0, -278, 0, 1387, 431, 716, fluor)
  }
  return (name, w, h, d, x, y, z) => {
    const side = Math.sign(x)
    switch (name) {
      case 'habitat':
        beds(w, h, d, side, z)
        break
      case 'vault':
        vault(w, h, d, x, y, z)
        break
      case 'orchard':
        group(0, 0, 0, quarter, 0, 0, () => trellis(d, h, w, 13))
        box(shade, F.metal, 0, 76, 0, w * 0.742, 39, d)
        for (let i = -7; i <= 7; i++) {
          canopy(0, 88, i * 211, 134 + rng() * 107)
          if (i % 4 === 1) effect('jet', -side * 78, 151, i * 211, 256, 471, 257, 0xc5f9e1)
        }
        break
      case 'stem':
        stem(w, h, d, side)
        break
      case 'leaf':
        sail(w, h, d, side, y)
        // Gravity is vertical even when the catchment tray is inclined.
        group(-side * 392, -182, 0, 0, -side * 0.32, 0, () => {
          effect('drip', 0, 0, 0, 259, y - 217, 275, 0xafe8ed, 1.23)
          effect('spray', 0, -y + 305, 0, 719, 422, 563, 0xabe6d8, 1.23)
        })
        break
    }
  }
}
