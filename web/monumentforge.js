import * as T from 'three'
import { finish as F } from './monumentkit.js'
const both = [-1, 1],
  turn = Math.PI / 2,
  vertical = new T.Vector3(0, 1, 0)
const ember = 0xff5514,
  sun = 0xffb24d,
  coal = 0x322e2c

export function forgeWorks(k, c) {
  const {
    shade,
    black,
    amber,
    accent,
    steel,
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
    rng,
  } = k
  const { rooms, trellis, foundation, tower, pier, crane, mast } = c
  function pour(w, h, side) {
    // Suspension dogs straddle the open crucible. A staggered refractory
    // lining catches the incandescent light above the throat.
    drum(black, F.well, 0, 158, 0, w * 0.81, 469)
    drum(coal, F.shell, 0, -97, 0, w * 0.866, 429, 'flare')
    drum(shade, F.grate, 0, -303, 0, w * 0.55, 311, 'flare')
    drum(0xff6d23, F.melt, 0, -437, 0, 312, 126)
    for (const j of [-1, 0, 1]) {
      const y = 35 + j * 216,
        r = 347 + (j < 0 ? -35 : 0)
      tower(y, r, 77, 19)
      drum(ember, F.charge, 0, y - 52, 0, r * 1.94, 29, 'collar')
    }
    around(18, 315, 0, (i) => {
      box(i % 3 ? coal : accent, F.shell, 0, 114, 0, 82, 511, 72)
      beam(shade, F.metal, [0, 91, 55], [0, -419, -116], 42, 75)
      box(black, F.grate, 0, 162, 49, 79, 193, 42)
      lod(1, () => {
        if (i % 3 === 0) mount('bundle', 0, 154, 72, 0.661)
        else for (let j = -2; j <= 2; j++) box(steel, F.metal, 0, 157 + 29 * j, 73, 76, 9, 12)
        glow(ember, 0, -7, 39, 59, 17, 13, 1.51)
        tube(steel, [-39, -183, -13], [-39, 421, 33], 16)
      })
    })
    for (const a of both) {
      box(black, F.well, 0, 244, a * 316, 380, 491, 126)
      group(0, 165, a * 378, a < 0 ? Math.PI : 0, 0, 0, () => {
        drum(steel, F.metal, 0, -148, 0, 237, 37, 'facet')
        mount('pressure', 0, 24, 4, 1.18)
        rooms(0, 161, 3, 327, 34, 32)
        glow(amber, 0, -139, 31, 264, 5, 7, 1.8)
      })
    }
    group(0, -422, 0, 0, 0, 0, () =>
      spin(vertical, 0.057 * side, () => {
        around(18, 167, 0, (i) => {
          box(i % 3 === 0 ? accent : steel, F.metal, 0, 0, 0, 43, 137, 53, 0, -0.16)
          glow(sun, 0, -57, 26, 27, 11, 11, 2.3)
        })
      }),
    )
    effect('slag', 0, -467, 0, 293, 516, 307, sun, 2.1)
    effect('embers', 0, -506, 0, 172, 468, 177, ember)
    for (const a of both) effect('smoke', a * 201, 297, -75, 396, 1486, 487, 0x926859, 1.19)
  }
  function castingBed(w, h, d) {
    foundation(w * 0.937, d * 0.948, h * 0.46)
    drum(black, F.well, 0, h * 0.657, 0, w * 0.941, h * 0.444, 'facet')
    drum(0xff791b, F.melt, 0, h * 0.89, 0, w * 0.677, 37)
    drum(coal, F.shell, 0, h * 0.899, 0, w * 0.941, 63, 'collar')
    tower(h * 0.572, w * 0.479, 59, 21)
    around(18, w * 0.401, h * 0.833, (i) => {
      box(i % 3 ? shade : accent, F.metal, 0, 11, 0, 95, 103, 111)
      glow(ember, 0, 15, 58, 67, 11, 6, 1.56)
      if (i % 3 === 0) effect('smoke', 0, 32, 0, 246, 380, 248, 0x8f6359, 0.83)
    })
    effect('spray', 0, h * 0.669, 0, 766, 454, 785, 0xff8044, 1.07)
    effect('fountain', 0, h, 0, 297, 289, 298, 0xff802d)
  }
  function shield(w, h, d, side, z) {
    const high = Math.abs(z) < 490
    const skirt = Math.min(538, h * 0.287)
    foundation(w, d * 0.972, skirt)
    box(black, F.well, side * 42, h * 0.487, 0, w * 0.744, h * 0.855, d * 0.77)
    // A narrow, vertical heat gap is framed on both sides. The
    // radiators taper toward the rim of each stepped reactor bank.
    group(-side * w * 0.38, 0, 0, -side * turn, 0, 0, () => {
      box(ember, F.melt, 0, h * 0.549, 63, d * 0.34, h * 0.76, 51)
      for (const a of both) {
        const x = a * d * 0.284
        beam(coal, F.metal, [x, 44, 72], [x * 0.72, h - 20, -6], d * 0.247, 184)
        box(shade, F.shell, x, h * 0.54, 62, d * 0.19, h * 0.757, 94)
        tube(steel, [x * 1.26, skirt, 118], [x * 1.14, h * 0.902, 47], 31)
        lod(1, () => {
          for (let j = 0; j < 9; j++) {
            box(steel, F.metal, x, skirt + ((h - skirt) * (j + 0.31)) / 9, 105, 102, 21, 54)
          }
        })
      }
      for (let j = 0; j < 10; j++) {
        const y = h * (0.192 + 0.079 * j)
        box(black, F.grate, 0, y, 109, d * 0.613, h * 0.058, 84, 0, 0.015, 0.47)
        box(steel, F.metal, 0, y + h * 0.012, 162, d * 0.582, 12, 19)
        glow(ember, 0, y - h * 0.027, 123, d * 0.364, 24, 19, 1.75)
        if (j === 2 || j === 7) rooms(0, y, 134, 390, 47, 66)
      }
      mount('shutters', 0, skirt + 71, 173, 1.38)
      effect('smoke', 0, h * 0.911, 108, 444, 1213, 532, 0x766464, 1.32)
      effect('embers', 0, h * 0.86, 163, 364, h * 0.662, 119, ember)
    })
    for (const a of both) {
      const y = h * 0.583
      box(0x4a413e, F.shell, side * 82, y, a * d * 0.376, w * 0.607, h * 0.711, 92)
      for (let j = -2; j <= 2; j++) {
        const x = j * w * 0.112 + 68 * side
        box(j === 0 ? accent : shade, F.metal, x, y, a * d * 0.453, w * 0.064, h * 0.661, 41)
      }
      if (Math.abs(z) > 800 && a * z > 0) {
        mount('pressure', 0, y, a * d * 0.486, 1.62, a < 0 ? Math.PI : 0)
        box(steel, F.ident, 0, h * 0.31, a * d * 0.488, 384, 168, 31, a < 0 ? Math.PI : 0)
      }
    }
    group(0, h * 0.88, 0, 0, 0, 0, () => {
      box(black, F.grate, 0, 0, 0, w * 0.784, 174, d * 0.932)
      box(coal, F.metal, 0, 122, 0, w * 0.683, 112, d * 0.661)
      if (high) for (const a of both) mast(a * 218, 165, 0, 214)
      for (let j = -2; j <= 2; j++) {
        box(steel, F.metal, j * 96, 205, 0, 51, 71, d * 0.531)
        glow(ember, j * 96, 244, 0, 21, 6, d * 0.412, 1.75)
      }
    })
  }
  return (name, w, h, d, x, y, z) => {
    const side = Math.sign(x)
    switch (name) {
      case 'furnaceLeg':
        pier(w, h, d, { lean: true, colors: [coal, shade], flag: z > 0 && x > 0 })
        for (const a of both) {
          group(0, 0, a * d * 0.459, a < 0 ? Math.PI : 0, 0, 0, () => {
            for (let i = 0; i < 3; i++) {
              const y = h * (0.273 + i * 0.228)
              box(shade, F.well, 0, y, 7, 258, 258, 42)
              mount(i === 1 ? 'pressure' : 'bundle', 0, y, 42, 1.03)
              glow(ember, 0, y - 131, 31, 185, 8, 7, 1.34)
            }
          })
        }
        crane(0, h - 6, 0, side < 0 ? 0 : Math.PI, 276)
        effect('smoke', 0, h, 0, 487, 1706, 469, 0x645753, 1.08)
        break
      case 'trunk':
        group(0, 0, 0, turn, 0, 0, () => trellis(d, h, w, 8))
        box(coal, F.metal, 0, h * 0.069, 0, w * 0.793, h * 0.66, d)
        break
      case 'ladle':
        pour(w, h, side)
        break
      case 'mould':
        castingBed(w, h, d)
        break
      case 'mantle':
        shield(w, h, d, side, z)
        break
      case 'radiator':
        box(shade, F.grate, 0, 0, 0, w * 0.739, h * 0.926, d * 0.744)
        for (const a of both) box(steel, F.metal, 0, 0, d * a * 0.386, w * 0.817, h * 0.977, 22)
        for (let j = 0; j < 12; j++) {
          const t = h * ((j + 0.5) / 12 - 0.5)
          box(coal, F.metal, side * w * 0.353, t, 0, w * 0.236, h * 0.042, d * 0.913, 0, -side * 0.118)
          lod(1, () => glow(ember, side * w * 0.384, t - h * 0.026, 0, 41, 18, d * 0.64, rng() + 0.49))
        }
        break
    }
  }
}
