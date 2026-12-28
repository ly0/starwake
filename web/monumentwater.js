// Hulls are assembled about each survey envelope; +Z faces the arriving ship.
// The caissons have actual weirs between the bulkheads. Water spills from
// the side galleries, leaving the centre of the channel open to flight.
import * as T from 'three'
import { finish as F } from './monumentkit.js'
const both = [-1, 1]
const yAxis = new T.Vector3(0, 1, 0)

export function marineWorks(k, c) {
  const {
    box,
    beam,
    tube,
    group,
    drum,
    around,
    lod,
    glow,
    effect,
    spin,
    mount,
    plan,
    skin,
    steel,
    shade,
    black,
    white,
    amber,
    accent,
    fluor,
    silver,
  } = k
  const { tower, mast, foundation, rooms, crane, trellis } = c
  function caisson(w, h, d, sx, sz) {
    const side = Math.sign(sx),
      outer = sz > 0,
      open = sz !== 0
    foundation(w, d, 187)
    box(0x595956, F.stone, 0, h * 0.329, 0, w * 0.79, h * 0.571, d * 0.802)
    box(black, F.well, 0, h * 0.614, 0, w * 0.55, h * 0.776, d * 0.964)
    for (const a of both) {
      for (const b of both) {
        const x = a * w * 0.391,
          z = b * d * 0.413
        beam(skin, F.shell, [x, 49, z], [x * 0.77, h, z * 0.78], 116, 138)
        lod(1, () => {
          tube(steel, [x * 0.63, 110, z * 1.186], [x * 0.5, h * 0.81, z * 1.179], 22)
          beam(black, F.metal, [x * 0.968, 52, z * 1.261], [x * 0.78, h, z * 1.06], 30, 20)
          for (let i = 0; i < 6; i++)
            box(shade, F.metal, x * (1 - 0.035 * i), 257 + (i * (h - 377)) / 6, z, 118, 17, 141)
        })
      }
      const z = a * d * 0.484
      for (let i = 0; i < 4; i++) {
        box(i === 2 ? accent : shade, F.shell, 0, h * (0.34 + 0.146 * i), z * 0.97, w * 0.364, h * 0.11, 41)
        lod(1, () => {
          for (let j = -2; j <= 2; j++)
            box(black, F.grate, j * w * 0.067, h * (0.34 + 0.146 * i), z, 29, h * 0.078, 29)
          rooms(0, h * (0.406 + 0.146 * i), z, w * 0.382, 22, 22, a)
        })
      }
      if (outer && a > 0 && side > 0) box(shade, F.ident, 0, h * 0.86, z, w * 0.393, 138, 32)
      else if (open) mount('shutters', 0, h * 0.86, z + 14 * a, 1.16, a < 0 ? Math.PI : 0)
      if (open && a === Math.sign(sz)) {
        box(black, F.grate, 0, 306, z, w * 0.572, 261, 44)
        for (const j of both) {
          glow(j > 0 ? white : amber, 0, 310 + 123 * j, z + 23 * a, 184, 4, 5, 1.22)
          box(steel, F.metal, 0, 310 + 136 * j, z + 16 * a, w * 0.589, 17, 61)
        }
        mount('pressure', 0, 310, z + 22 * a, 1.03, a < 0 ? Math.PI : 0)
        for (const b of both) {
          const x = b * w * 0.255
          tube(steel, [x, 135, z + 25 * a], [x, h * 0.66, z + 25 * a], 43)
          for (const j of [183, 220, 385, 424, h * 0.64]) box(shade, F.metal, x, j, z + 25 * a, 49, 13, 56)
        }
      }
    }
    const tall = sz < 0 || (side < 0 && outer)
    const inner = -side
    for (const a of both) {
      const x = a * w * 0.418
      box(black, F.well, x, h * 0.478, 0, 43, h * 0.689, d * 0.763)
      lod(1, () => {
        for (let i = 0; i < 7; i++) box(steel, F.metal, x, h * 0.172 + i * h * 0.097, 0, 76, 21, d * 0.77)
        for (let j = -1; j <= 1; j++)
          tube(j === 0 ? accent : steel, [x + a * 32, 112, j * 173], [x + a * 22, h * 0.95, j * 173], 33)
        for (let j = 0; j < 6; j++) {
          const u = j % 2 ? 1 : -1
          beam(
            steel,
            F.metal,
            [x + 53 * a, h * 0.226 + j * h * 0.102, 170 * u],
            [x + 53 * a, h * 0.328 + j * h * 0.102, -170 * u],
            16,
          )
        }
      })
      group(x, h * 0.55, 0, (a * Math.PI) / 2, 0, 0, () => {
        for (let j = 0; j < 3; j++) {
          const y = h * (j * 0.155 - 0.148)
          box(shade, F.shell, 0, y, 32, 221, 152, 64)
          box(black, F.grate, 0, y, 64, 182, 116, 11)
          if (j === 1) mount('shutters', 0, y, 75, 0.856)
          else if (a === inner) mount('bundle', 0, y, 74, 0.728)
        }
        for (const j of both) {
          rooms(10, j * h * 0.25, 49, 320, 28, 85)
          glow(amber, 0, j * h * 0.25 - 19, 87, 115, 3, 5, 1.46)
        }
      })
      beam(shade, F.metal, [x + a * 32, 108, -262], [x - a * 29, h * 0.86, -148], 63, 93)
      beam(shade, F.metal, [x + a * 32, 108, 262], [x - a * 29, h * 0.86, 148], 63, 93)
    }
    box(steel, F.metal, 0, h - 54, 0, w * 0.752, 113, d * 0.773)
    box(shade, F.well, 0, h - 21, 0, w * 0.836, 36, d * 0.85)
    for (const a of both) {
      rooms(0, h - 73, a * d * 0.421, w * 0.756, 39, 66, a)
      box(black, F.well, 0, h - 37, a * d * 0.408, w * 0.813, 26, 126)
      lod(1, () => {
        for (let j = -3; j <= 3; j++)
          beam(steel, F.metal, [j * 65, h - 38, a * d * 0.47], [j * 65, h - 178, a * d * 0.349], 11, 12)
      })
    }
    const height = tall ? 251 : 114
    group(side * 58, h, outer ? -51 : 82, side * 0.012, 0, 0, () => {
      drum(black, F.well, 0, height * 0.319, 0, 334, height * 0.68, 'facet')
      drum(skin, F.shell, 0, height * 0.708, 0, 293, height * 0.596, 'neck')
      tower(height * 0.54, 159, 49, 12)
      drum(black, F.well, 0, height, 0, 209, 38)
      drum(steel, F.metal, 0, height + 22, 0, 211, 28, 'collar')
      mount('pressure', 0, height + 20, 0, 0.83, 0, -Math.PI / 2)
      if (tall) effect('stack', 0, height + 47, 0, 242, 508, 242, 0xb0c9d3, 0.77)
      around(12, 157, 0, () => beam(steel, F.metal, [0, 0, 24], [0, height, -51], 11))
    })
    mast(-side * 162, h, -189, outer ? 257 : 141)
    lod(1, () => {
      crane(-side * 177, h, 156, side < 0 ? 0.35 : -2.6, 212)
      for (let i = -2; i <= 2; i++) {
        box(i % 2 ? steel : shade, F.grate, side * 205, h + 23, i * 84, 69, 45, 62)
        for (let j = -1; j <= 1; j++) box(silver, F.metal, side * 205, h + 48, i * 84 + j * 19, 51, 7, 9)
      }
    })
  }
  function sluice(w, h, d, y) {
    trellis(w, h, d, 8)
    for (const a of both) {
      const x = w * 0.399 * a
      box(steel, F.shell, x, -h * 0.017, 0, 0.183 * w, h, d)
      box(black, F.grate, x, 0, d * 0.5, 0.168 * w, h * 0.843, 22)
      lod(1, () => {
        for (let j = 0; j < 5; j++) box(silver, F.metal, x, 47 * j - 96, d * 0.54, 0.158 * w, 13, 13)
      })
      glow(white, x, -h * 0.461, d * 0.515, 132, 6, 10, 1.9)
      const drop = y - h * 0.408 + Math.min(plan.datum, 360)
      effect('curtain', x, -h * 0.408, d * 0.3, 185, drop * 1.14, 119, 0x86a9bb, 1.28)
      effect('spray', x, -y - Math.min(12, 0.1 * drop), d * 0.3, 412, 213, 422, 0xbfd4dc, 1.74)
      effect('spray', x, -y - 8, d * 0.4, 606, 116, 527, 0x9bbecf, 1.8)
      effect('foam', x, -y - plan.datum, d * 0.35, 359, 4, 355, white)
      mount('shutters', x, 2, d * 0.55, 0.72)
      for (let j = -1; j <= 1; j++) {
        const z = 0.33 * d + j * 17
        tube(steel, [x - a * 83, -0.31 * h, z], [x - a * 83, -h * 0.565, z], 14)
        tube(steel, [x + a * 83, -0.31 * h, z], [x + a * 83, -h * 0.565, z], 14)
      }
      lod(1, () => {
        for (let j = 0; j < 5; j++) {
          const u = x - a * (107 + 13 * j)
          tube(j === 1 ? accent : steel, [u, -h * 0.34, d * 0.54], [u, 0.14 * h, d * 0.54], 9)
          tube(steel, [u, 0.14 * h, d * 0.54], [u, 0.22 * h, d * 0.381], 9)
        }
      })
    }
    for (const j of [-1, 0, 1]) {
      const x = w * 0.153 * j
      group(x, -h * 0.38, 0, 0, 0, 0, () => {
        drum(black, F.well, 0, -2, 0, 145, 64)
        drum(steel, F.metal, 0, -29, 0, 151, 18, 'collar')
        drum(fluor, F.lamp, 0, -31, 0, 131, 8, 'belt')
        mount('pressure', 0, -31, 0, 0.542, 0, Math.PI / 2)
        lod(1, () =>
          around(12, 67, -20, (i) => {
            box(i % 3 ? steel : accent, F.metal, 0, 0, 0, 15, 32, 16)
          }),
        )
      })
    }
  }

  function column(w, h) {
    const r = w * 0.5,
      slim = 0.72
    foundation(w, 0, Math.max(259, h * 0.098), true)
    drum(black, F.well, 0, h * 0.49, 0, w * 0.73, h * 0.966)
    drum(steel, F.shell, 0, h * 0.242, 0, w, h * 0.32, 'neck')
    tower(h * 0.361, r * 0.845, 185)
    // A hyperboloid of inclined struts around the pressure jacket.
    const low = h * 0.386,
      top = h * 0.782,
      n = 27
    for (const b of both) {
      for (let i = 0; i < n; i++) {
        if (k.wreck && (i + (b === 1 ? 3 : 0)) % 8 < 2) continue
        const u = (i * Math.PI * 2) / n,
          v = u + b * 1.452
        const x = Math.cos(u),
          z = Math.sin(u)
        beam(
          b === 1 ? skin : shade,
          F.metal,
          [x * r * 0.89, low, z * r * 0.89],
          [Math.cos(v) * r * 0.93, top, Math.sin(v) * r * 0.93],
          26,
          29,
        )
      }
    }
    lod(1, () => {
      around(28, r * slim + 3, h * 0.581, (i) => {
        if (k.wreck && i % 6 < 2) return
        box(i % 5 === 0 ? accent : shade, F.grate, 0, 0, 0, 68, h * 0.34, 24)
        tube(silver, [-40, -h * 0.172, 11], [-40, h * 0.182, 11], 12)
        for (let j = -2; j <= 2; j++) glow(white, -17, h * j * 0.061, 17, 22, 4, 8, 1.36)
      })
      for (let i = 0; i < 5; i++) {
        const y = h * (0.447 + i * 0.071)
        const diameter = w * (0.751 + Math.abs(i - 2) * 0.052)
        drum(silver, F.metal, 0, y, 0, diameter, 13, 'belt')
      }
    })
    tower(h * 0.776, r * 0.943, h * 0.07)
    drum(skin, F.shell, 0, h * 0.864, 0, w * 0.923, h * 0.143, 'flare')
    drum(black, F.well, 0, h * 0.94, 0, w * 0.96, h * 0.104)
    tower(h * 0.95, r * 0.976, 142)
    drum(steel, F.metal, 0, h - 28, 0, w, 53, 'collar')
    drum(fluor, F.charge, 0, h - 29, 0, w * 0.783, 24, 'collar')
    around(16, r * 0.846, h - 103, (i) => {
      box(i % 4 ? shade : accent, F.metal, 0, 0, 0, 64, 245, 121)
      if (i % 4 === 0) mast(0, 131, 0, 146)
      lod(1, () => {
        beam(steel, F.metal, [0, -23, 0], [0, -109, -r * 0.591], 23)
        box(black, F.grate, 0, 61, 0, 121, 115, 89)
        glow(amber, 0, 65, 46, 68, 7, 6, 2)
      })
    })
    // Twin annular pumps feed the lower manifolds.
    around(14, r * 0.826, h * 0.223, (i) => {
      tube(steel, [0, -h * 0.092, 27], [0, h * 0.146, -22], 39)
      box(black, F.grate, 0, 0, 49, 124, 218, 123)
      box(i % 3 ? shade : accent, F.shell, 0, 67, 105, 99, 45, 29)
      if (i % 3 === 2) mount('shutters', 0, 1, 141, 0.66)
      if (i % 3 === 1) effect('jet', 0, 94, 116, 147, 357, 99, 0xb5dfed)
      lod(1, () => {
        for (let j = 0; j < 5; j++) box(silver, F.metal, 0, -69 + j * 21, 114, 104, 6, 6)
        rooms(0, -125, 63, 136, 32, 91)
      })
    })
    for (const y of [0.129, 0.288, 0.411, 0.833]) tower(y * h, r * (y < 0.3 ? 0.944 : 0.834), 63)
    effect('stack', 0, h, 0, w * 0.675, 1437, w * 0.675, 0xdbeff3, 0.93)
  }
  function pump(w, h) {
    foundation(w, w, h * 0.19, true)
    drum(shade, F.grate, 0, h * 0.515, 0, w * 0.733, h * 0.833)
    around(13, w * 0.413, h * 0.485, (i) => {
      box(i % 4 ? steel : accent, F.shell, 0, 0, 0, w * 0.137, h * 0.66, 61)
      lod(1, () => tube(black, [0, -h * 0.33, 46], [0, h * 0.322, 46], 32))
    })
    tower(h * 0.337, w * 0.492, 148)
    tower(h * 0.81, w * 0.488, 167)
    drum(skin, F.shell, 0, h * 0.89, 0, w * 0.944, h * 0.178, 'neck')
    group(0, h * 0.973, 0, 0, 0, 0, () =>
      spin(yAxis, 0.066, () => {
        around(14, w * 0.225, 0, () => box(steel, F.metal, 0, 0, 0, 48, 41, 0.268 * w, 0.26))
      }),
    )
    effect('stack', 0, h * 0.986, 0, w * 0.391, 832, w * 0.351, 0xaccddd, 0.77)
  }
  return (name, w, h, d, x, y, z) => {
    switch (name) {
      case 'caisson':
        caisson(w, h, d, x, z)
        break
      case 'sluice':
        sluice(w, h, d, y)
        break
      case 'race':
        box(shade, F.well, 0, 0, 0, w, h, d)
        break
      case 'pump':
        pump(w, h)
        break
      case 'still':
        column(w, h)
        break
      case 'intake':
        pump(w, h)
        break
      case 'feed':
        for (let j = -1; j <= 1; j++)
          tube(j ? steel : accent, [j * w * 0.282, 0, -d * 0.5], [j * w * 0.282, 0, d * 0.5], w * 0.256)
        for (let j = -2; j <= 2; j++) box(shade, F.well, 0, 0, d * j * 0.185, w, h, 28)
        break
    }
  }
}
