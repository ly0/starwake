import * as T from 'three'
import { finish as F } from './monumentkit.js'
const both = [-1, 1],
  turn = Math.PI / 2,
  vertical = new T.Vector3(0, 1, 0)
export function iceWorks(k, c) {
  const {
    skin,
    shade,
    black,
    white,
    accent,
    steel,
    silver,
    fluor,
    glass,
    box,
    group,
    glow,
    drum,
    mount,
    lod,
    around,
    effect,
    spin,
    beam,
    tube,
  } = k
  const { rooms, trellis, foundation, tower, crane, mast } = c
  function derrick(w, h, d, side, z) {
    foundation(w, d, 221)
    box(shade, F.grate, 0, h * 0.433, 0, w * 0.289, h * 0.775, d * 0.236)
    const crown = h * 0.845
    for (const a of both)
      for (const b of both) {
        const x = a * w * 0.362,
          t = b * d * 0.364
        beam(skin, F.metal, [x, 107, t], [x * 0.49, crown, t * 0.49], 59, 59)
        beam(steel, F.shell, [x * 0.49, crown, t * 0.49], [x * 0.18, h, t * 0.18], 49, 49)
        lod(1, () => tube(black, [x * 1.165, 116, t], [x * 0.53, crown, t], 23))
      }
    const steps = 9,
      rise = (crown - 107) / steps
    for (let i = 0; i < steps; i++) {
      const y = 107 + i * rise,
        r = w * (0.36 - (0.178 * i) / steps),
        q = r - (0.178 * w) / steps
      const sign = i % 2 ? 1 : -1
      for (let j = 0; j < 4; j++)
        group(0, 0, 0, j * turn, 0, 0, () => {
          beam(i % 4 === 2 ? accent : steel, F.metal, [-sign * r, y, r], [sign * q, y + rise, q], 32, 29)
          box(shade, F.shell, 0, y, r, r * 2.14, 34, 47)
          lod(1, () => {
            beam(steel, F.metal, [sign * r, y, r], [-sign * q, y + rise, q], 12)
            glow(white, sign * r * 0.59, y, r + 24, 41, 4, 4, 1.23)
          })
        })
    }
    for (const y of [481, 1351, 2130]) {
      const s = w * (1.02 - y / 7400)
      box(steel, F.metal, 0, y, 0, s, 112, s)
      box(black, F.well, 0, y - 32, 0, s * 1.061, 33, s * 1.061)
      for (const a of both) rooms(0, y + 18, a * s * 0.486, s * 0.881, 37, 35, a)
      mount('shutters', 0, y - 87, Math.sign(z) * s * 0.36, 0.83, z < 0 ? Math.PI : 0)
    }
    box(shade, F.ident, 0, 929, Math.sign(z) * 178, 291, 117, 37, z < 0 ? Math.PI : 0)
    drum(black, F.well, 0, h - 29, 0, w * 0.438, 151, 'facet')
    mast(0, h, 0, 184)
    crane(0, h - 18, 0, side > 0 ? Math.PI : 0, 246)
  }
  function auger(w, h, side) {
    const pitch = 424,
      steps = 24
    drum(shade, F.grate, 0, 0, 0, w * 0.56, h)
    group(0, 0, 0, 0, 0, 0, () =>
      spin(vertical, side * 0.126, () => {
        around(16, w * 0.296, 0, (j) => {
          box(j % 4 === 1 ? accent : steel, F.metal, 0, 0, 0, 64, h * 0.957, 88)
          lod(1, () => tube(silver, [31, -h * 0.42, 57], [31, h * 0.42, 57], 17))
        })
        // A helical flight is a chain of overlapping metal cutters. Both the
        // serrated rim and its roots turn with the same shaft.
        for (let i = 0; i < steps * 3; i++) {
          const t = (i + 0.5) / steps
          const y = (t - 1.5) * pitch - 92
          const a = t * 2 * Math.PI
          group(342 * Math.sin(a), y, 342 * Math.cos(a), a, 0, 0, () => {
            box(i % 8 === 0 ? accent : skin, F.metal, 0, 0, -56, 102, 57, 157, 0, 0.208)
            box(black, F.metal, 0, -27, 14, 99, 31, 37, 0, 0.208)
            lod(1, () => {
              box(silver, F.metal, 0, 0, 26, 102, 38, 16, 0, 0.208)
              for (const j of both) box(steel, F.shell, j * 25, -39, 19, 21, 31, 18, 0, 0.41)
            })
          })
        }
      }),
    )
    tower(h * 0.385, w * 0.473, 207)
    tower(h * 0.289, w * 0.437, 74)
    drum(skin, F.shell, 0, h * 0.464, 0, w * 0.836, h * 0.089, 'flare')
    around(9, w * 0.436, h * 0.372, (j) => {
      box(j % 2 ? shade : accent, F.shell, 0, 0, 0, 126, 138, 65)
      if (j % 3 === 0) mount('bundle', 0, 0, 31, 0.542)
      effect('jet', 0, -85, 42, 199, 437, 251, 0xbde4ff, 0.89)
    })
  }
  function vents(w, h, d, side, z) {
    box(black, F.well, 0, 0, 0, w * 0.443, h * 0.934, d * 0.74)
    for (const a of both) {
      const x = a * w * 0.344
      beam(steel, F.metal, [x, -h * 0.5, 0], [x * 0.14, h * 0.5, 0], 97, d * 0.791)
      beam(skin, F.enamel, [x * 1.147, -h * 0.476, 0], [x * 0.34, h * 0.271, 0], 73, d * 0.828)
      beam(glass, F.glass, [x * 0.747, -h * 0.47, 0], [x * 0.179, h * 0.448, 0], 94, d * 0.911)
      lod(1, () => {
        tube(silver, [x, -h * 0.422, 0], [x * 0.27, h * 0.42, 0], 54)
        glow(fluor, x * 0.621, -h * 0.055, d * 0.488, 4, h * 0.513, 6, 0.82)
      })
    }
    const n = 13
    for (let j = 0; j < n; j++) {
      const v = (j + 0.5) / n,
        t = h * (v - 0.5),
        size = w * (1.01 - 0.755 * v)
      box(j === 3 ? accent : skin, F.enamel, 0, t, 0, size, h * 0.021, d * 0.941)
      box(shade, F.metal, -side * size * 0.411, t, 0, size * 0.185, h * 0.037, d)
      lod(1, () => {
        box(steel, F.grate, 0, t - h * 0.013, 0, size * 0.916, h * 0.014, d * 0.98)
        glow(white, -side * size * 0.304, t, d * 0.486, size * 0.221, 3, 4, 1.351)
      })
    }
    for (const j of both) box(silver, F.metal, 0, 0, j * d * 0.45, 74, h * 0.953, 29)
    mount('bundle', -side * 71, -h * 0.223, d * 0.485, 0.86)
    if (Math.abs(z) > 1400)
      mount('shutters', 0, h * 0.08, Math.sign(z) * d * 0.5, 1.146, z < 0 ? Math.PI : 0)
    effect('stack', 0, h * 0.484, 0, 366, 625, 318, 0xb6dbff, 1.08)
    effect('snow', -side * w * 0.318, h * 0.269, 0, 449, h * 0.651, 485, white)
    if (!z) mast(0, h * 0.5, 0, 139)
  }
  return (name, w, h, d, x, y, z) => {
    const side = Math.sign(x)
    switch (name) {
      case 'trestle':
        derrick(w, h, d, side, z)
        break
      case 'gantry':
        if (d > w) group(0, 0, 0, turn, 0, 0, () => trellis(d, h, w, 9))
        else trellis(w, h, d, 11)
        box(shade, F.well, 0, 0, 0, w * 0.863, h * 0.45, d * 0.823)
        for (const a of both) rooms(0, h * 0.19, a * d * 0.428, w * 0.813, 41, 77, a)
        if (d > w) mount('pressure', 0, -h * 0.459, 0, 1, 0, turn)
        break
      case 'auger':
        auger(w, h, side)
        break
      case 'bore':
        foundation(w, d, h * 0.69, true)
        tower(h * 0.711, w * 0.473, 80)
        drum(silver, F.metal, 0, h, 0, w, 77, 'collar')
        around(9, w * 0.434, h, () => {
          box(steel, F.grate, 0, 13, 0, 119, 112, 128)
          effect('spray', 0, 39, 0, 422, 428, 348, 0x9fd1ff, 1.26)
          effect('snow', 0, 256, 0, 196, 319, 237, white)
        })
        break
      case 'icefoot':
        foundation(w, d, h * 0.661)
        box(shade, F.well, 0, h * 0.717, 0, w * 0.961, h * 0.44, d * 0.881)
        group(-side * w * 0.468, h * 0.617, 0, -side * turn, 0, 0, () => {
          rooms(0, 97, 0, d * 0.848, 49, 72)
          mount('pressure', 0, -59, 19, 1.03)
          effect('jet', 0, -116, 61, 248, 596, 306, 0xb1d5ff, 0.65)
        })
        break
      case 'gill':
        vents(w, h, d, side, z)
        break
      case 'rib':
        box(steel, F.metal, 0, 0, 0, w, h * 0.426, d)
        box(black, F.well, 0, 0, 0, w, h, d * 0.462)
        box(skin, F.shell, 0, -h * 0.461, 0, w, 21, d * 0.944)
        glow(fluor, 0, -h * 0.519, 0, w * 0.841, 7, 7, 1.34)
        lod(1, () => {
          for (let j = -5; j <= 5; j++)
            box(shade, F.metal, j * w * 0.086, 0, 0, 22, h * 0.932, d * 0.967, 0, -side * 0.38)
        })
        break
    }
  }
}
