import * as T from 'three'
import { finish as F } from './monumentkit.js'
const both = [-1, 1],
  turn = Math.PI / 2,
  spinAxis = new T.Vector3(0, 1, 0)
const xenon = 0x83dafa,
  tungsten = 0xcb8e42

export function oreWorks(k, c) {
  const {
    skin,
    shade,
    black,
    white,
    amber,
    accent,
    steel,
    silver,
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
  const { rooms, trellis, foundation, crane, mast, pier } = c
  function cutter(width, d, side) {
    const r = width * 0.5
    // Local Y is the wheel axle. Each scoop is an open shovel with a
    // separate lip, teeth, heel and two triangular reinforcing sidewalls.
    group(0, 0, 0, 0, 0, 0, () =>
      spin(spinAxis, -0.039, () => {
        for (const b of both) {
          const y = b * d * 0.239
          drum(black, F.well, 0, y, 0, width * 0.88, 73, 'collar')
          drum(steel, F.metal, 0, y, 0, width * 0.769, 59, 'collar')
          drum(silver, F.metal, 0, y, 0, width * 0.512, 47, 'belt')
          lod(1, () => drum(accent, F.metal, 0, y + b * 37, 0, width * 0.851, 19, 'belt'))
        }
        around(22, 0, 0, (i) => {
          const x0 = i % 2 === 0 ? -1 : 1
          for (const b of both) {
            const y = b * d * 0.232
            beam(i % 3 ? steel : accent, F.metal, [0, y * 0.48, r * 0.102], [0, y, r * 0.801], 39, 52)
            beam(shade, F.metal, [0, y, r * 0.762], [r * 0.086, -y, r * 0.819], 31, 26)
            if (i % 2 === 0) beam(shade, F.metal, [0, y, r * 0.75], [r * 0.222, y, r * 0.795], 49)
            lod(1, () => {
              beam(silver, F.metal, [0, y, r * 0.489], [x0 * 92, y, r * 0.718], 13)
              box(black, F.grate, 0, y, r * 0.622, 72, 79, 112)
              tube(steel, [0, y, 197], [x0 * 118, y, 417], 14)
            })
          }
          if (k.wreck && (i === 3 || i === 4 || i === 9 || (i >= 15 && i <= 18))) return
          group(0, 0, r * 0.883, 0, 0, 0, () => {
            box(accent, F.shell, 0, 0, -28, 147, 339, 84, -0.13)
            box(0x302d27, F.well, 8, 0, 27, 110, 267, 27, -0.2)
            box(steel, F.metal, -57, 0, 45, 36, 331, 124, -0.22)
            box(silver, F.metal, 73, 0, 44, 41, 342, 68, 0.52)
            for (const b of both) {
              box(steel, F.metal, -18, b * 168, 32, 172, 32, 94)
              box(black, F.well, 0, b * 181, -57, 117, 26, 127, -0.15)
              lod(1, () => box(accent, F.metal, 0, b * 198, -64, 96, 16, 38))
            }
            lod(1, () => {
              for (let j = -3; j <= 3; j++) box(silver, F.metal, 92, j * 43, 68, 45, 26, 44, 0.51)
            })
          })
        })
      }),
    )
    drum(shade, F.grate, 0, 0, 0, 442, d, 'facet')
    for (const b of both) {
      drum(steel, F.metal, 0, b * d * 0.424, 0, 473, 78, 'facet')
      drum(accent, F.metal, 0, b * d * 0.489, 0, 377, 38, 'collar')
      mount('pressure', 0, b * d * 0.499, 0, 1.47, 0, -b * turn)
      around(14, 207, b * d * 0.472, () => {
        box(black, F.metal, 0, 0, 0, 41, 56, 38)
        glow(amber, 0, b * 34, 0, 13, 7, 12, 2)
      })
    }
  }
  function hopper(w, h, d, side) {
    box(black, F.grate, 0, 0, 0, w * 0.794, h * 0.79, d * 0.874)
    for (const b of both) {
      const y = h * 0.19
      beam(skin, F.shell, [b * w * 0.44, h * 0.47, 0], [b * w * 0.24, -h * 0.316, 0], 91, d * 0.871)
      box(steel, F.metal, 0, y, b * d * 0.411, w * 0.837, 226, 73)
      mount('shutters', 0, y, b * d * 0.452, 1.41, b < 0 ? Math.PI : 0)
      rooms(0, y - 147, b * d * 0.44, w * 0.811, 45, 84, b)
      box(accent, F.shell, 0, y + 168, b * d * 0.448, w * 0.88, 69, 42)
    }
    for (let i = -3; i <= 3; i++) {
      tube(black, [w * 0.415, h * 0.397, i * d * 0.131], [-w * 0.415, h * 0.397, i * d * 0.131], 56)
    }
    crane(58 * side, h * 0.481, d * 0.238, side > 0 ? turn : -turn, 328)
    mast(-174 * side, h * 0.46, -226, 220)
  }
  function segment(w, h, d, x, y, z) {
    // Tangential X, outward Y. Break up the circumference into removable
    // induction jackets with their own bus bars and clamping plates.
    const angle = Math.atan2(x, y - 825),
      j = Math.round((10 * angle) / Math.PI - 0.5)
    const layer = Math.round(z / 767)
    const bright = (j + 20 + layer * 2) % 5 === 0
    const color = bright ? tungsten : Math.abs(j) % 3 ? steel : shade
    box(black, F.well, 0, 0, 0, w * 0.944, h * 0.794, d * 0.666)
    box(color, F.shell, 0, 27, 0, w * 0.887, h * 0.434, d * 0.884)
    box(steel, F.metal, 0, h * 0.42, 0, w * 0.964, 31, d * 0.821)
    box(xenon, F.charge, 0, -h * 0.389, 0, w * 0.788, 34, d * 0.732, 0, 0, 0, 2.18)
    for (const b of both) {
      box(shade, F.metal, 0, -h * 0.302, b * d * 0.396, w * 0.862, 93, 48)
      box(silver, F.metal, 0, -h * 0.451, b * d * 0.307, w * 0.852, 24, 37)
      if (bright) box(black, F.well, 0, h * 0.15, b * d * 0.416, w * 0.536, 154, 44)
      lod(1, () => {
        box(black, F.grate, 0, 41, b * d * 0.46, w * 0.612, 98, 12)
        for (let i = -2; i <= 2; i++) box(steel, F.metal, i * 31, 36, b * d * 0.482, 12, 96, 15)
        glow(j % 3 ? white : amber, 0, -h * 0.218, b * d * 0.484, w * 0.47, 4, 5, 1.39)
        tube(0xa16a42, [-w * 0.412, h * 0.386, b * d * 0.366], [w * 0.412, h * 0.386, b * d * 0.366], 12)
      })
    }
    if (bright) {
      box(black, F.grate, 0, h * 0.46, 0, w * 0.464, 68, d * 0.984)
      if (Math.abs(layer) === 2)
        mount('bundle', 0, 0, d * 0.469 * Math.sign(layer), 0.719, layer < 0 ? Math.PI : 0)
    }
    if (j % 3 === 1) lod(2, () => mount('shutters', 0, 36, d * 0.479, 0.75))
  }
  function carriage(d, side) {
    const x = side * 58
    for (const a of both) {
      box(steel, F.metal, x, a * 66, 0, 73, 39, d)
      box(xenon, F.charge, x - side * 41, a * 66, 0, 17, 14, d, 0, 0, 0, 1.81)
    }
    group(x, 0, 0, 0, 0, 0, () =>
      spin(
        null,
        0,
        () => {
          box(shade, F.grate, 0, 0, 0, 74, 117, 257)
          box(accent, F.shell, 0, 0, 0, 86, 87, 229)
          for (const a of both) glow(xenon, 0, 0, a * 129, 51, 43, 11, 2.67)
        },
        (node, start, t) => {
          node.position.z = start.z + side * 1492 * Math.sin(0.186 * t)
        },
      ),
    )
  }
  return (name, w, h, d, x, y, z) => {
    const side = Math.sign(x)
    switch (name) {
      case 'wheel':
        cutter(w, h, side)
        break
      case 'crusher':
        // The buckets dip into a recessed breaker. Keep the edge galleries
        // above the slot and carry their load down to the local rock bed.
        foundation(w, d, h - 263)
        box(black, F.well, 0, h - 206, 0, w * 0.945, 102, d * 0.889)
        for (const a of both) {
          box(steel, F.metal, a * w * 0.413, h - 128, 0, w * 0.152, 238, d * 0.992)
          box(shade, F.grate, a * w * 0.417, h - 8, 0, w * 0.162, 21, d)
          box(accent, F.shell, a * w * 0.427, h - 44, 0, w * 0.156, 42, d * 0.963)
          box(black, F.metal, 0, h - 124, a * d * 0.439, w * 0.879, 244, d * 0.117)
          box(skin, F.shell, 0, h - 14, a * d * 0.434, w * 0.948, 31, d * 0.119)
          lod(1, () => {
            rooms(0, h - 85, a * d * 0.486, w * 0.775, 59, 44, a)
            for (let i = -5; i <= 5; i++) {
              const z = i * d * 0.081
              box(steel, F.metal, a * w * 0.463, h - 129, z, 58, 262, 47)
              glow(amber, a * w * 0.496, h - 19, z, 7, 14, 31, 2)
              box(black, F.metal, a * w * 0.431, h - 6, z, 97, 42, 71)
              tube(silver, [a * w * 0.47, h - 31, z], [a * w * 0.47, h - 193, z], 11)
            }
          })
          if (a === side) effect('ore', 0, h + 251, a * 649, 225, 359, 84, 0xb79066)
        }
        break
      case 'crawler':
        foundation(w, d, h * 0.31)
        for (const a of both) {
          beam(shade, F.metal, [side * 41, h * 0.149, a * d * 0.347], [0, h * 0.885, 0], w * 0.56, 332)
          beam(accent, F.metal, [side * 196, h * 0.226, a * d * 0.38], [side * 109, h * 0.956, 0], 84)
          lod(1, () => tube(steel, [side * 229, h * 0.251, a * d * 0.34], [side * 219, h * 0.887, 0], 52))
        }
        group(0, 0, 0, turn, 0, 0, () => {
          for (const a of both) {
            box(black, F.grate, 0, h * 0.278, a * w * 0.387, d * 0.864, 182, 107)
            for (let j = -4; j <= 4; j++) box(steel, F.metal, 142 * j, 354, a * w * 0.436, 111, 171, 44)
            box(accent, F.ident, 0, 773, a * w * 0.314, 297, 162, 44, a < 0 ? Math.PI : 0)
          }
          group(0, h * 0.629, 0, 0, 0, 0, () => trellis(d * 0.883, 158, w * 0.71))
        })
        box(black, F.well, 0, h * 0.7, 0, w * 0.962, h * 0.47, d * 0.463)
        break
      case 'hopper':
        hopper(w, h, d, side)
        break
      case 'rail':
        pier(w, h, d, { flag: false, colors: [shade, skin] })
        group(side * 0.417 * w, h * 0.7, 0, side * turn, 0, 0, () => mount('bundle', 0, 0, 19, 1.161))
        if (z === 0) mast(side * 76, h, 0, 382)
        break
      case 'coil':
        segment(w, h, d, x, y, z)
        break
      case 'bus':
        carriage(d, side)
        break
    }
  }
}
