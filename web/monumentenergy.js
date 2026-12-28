// The third plant on a district supplies the local grid. Each generator
// has its own massing, moving assemblies, service access and process heat.
import { Vector3 } from 'three'
import { finish as F } from './monumentkit.js'
const both = [-1, 1],
  axis = new Vector3(0, 1, 0)
const polar = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r]

export function powerWorks(k, c) {
  const {
    skin,
    shade,
    black,
    white,
    amber,
    accent,
    steel,
    silver,
    fluor,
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
    grow,
    wreck,
  } = k
  const { rooms, trellis, foundation, tower, crane, mast, pier } = c

  // Wet generator and superconducting rotor both expose the axle, brake
  // callipers and cooling loops. Y is local to the inclined bearing.
  function rotor(w, h, side, ice) {
    const r = w / 2,
      fill = ice ? 0x81ead9 : fluor
    for (const a of both) {
      drum(black, F.metal, 0, a * h * 0.238, 0, w, h * 0.45, 'collar')
      drum(fill, F.charge, 0, a * h * 0.354, 0, w * 0.891, h * 0.157, 'belt')
      drum(steel, F.metal, 0, a * h * 0.219, 0, w * 0.759, h * 0.21, 'belt')
      drum(silver, F.metal, 0, a * h * 0.397, 0, w * 0.277, h * 0.178)
    }
    around(ice ? 36 : 24, 0, 0, (j) => {
      const width = w * (ice ? 0.079 : 0.125)
      box(j % 4 === 1 ? accent : shade, F.metal, 0, 0, r * 0.863, width, 0.64 * h, 0.21 * r)
      box(black, F.grate, 0, 0, r * 0.867, width * 0.91, h * 0.958, 0.157 * r)
      lod(1, () => {
        box(silver, F.shell, 0, 0, r * 0.882, width * 0.627, h * 0.982, 0.128 * r)
        for (const a of both) {
          glow(j % 3 === 0 ? amber : fill, 0, a * h * 0.494, r * 0.882, width * 0.52, 5, 8, 1.82)
          tube(steel, [0, a * h * 0.347, r * 0.93], [width * 0.415, a * h * 0.265, r * 0.97], 8)
        }
      })
    })
    spin(axis, side * (ice ? 0.142 : 0.293), () => {
      drum(steel, F.metal, 0, 0, 0, r * 0.616, h * 0.742)
      const n = ice ? 9 : 14
      around(n, 0, 0, (j) => {
        if (wreck && j % 3 === 0) return
        const tip = polar(ice ? 0.139 : 0.23, 0.79 * r, 0)
        beam(accent, F.metal, [0, 0, r * 0.244], tip, 0.065 * r, 0.09 * r)
        beam(shade, F.shell, [-0.14 * r, 0.01 * h, r * 0.33], tip, 0.06 * r, 0.132 * r)
        if (ice) {
          box(fill, F.charge, 0.13 * r, 0, 0.624 * r, 0.027 * r, 0.294 * h, 0.21 * r, 0.15, 0, 0, 1.8)
          lod(1, () => tube(silver, [0.14 * r, 0.11 * h, 0.668 * r], [0.023 * r, 0.31 * h, 0.263 * r], 11))
        } else box(steel, F.shell, -0.031 * r, 0, 0.531 * r, 0.293 * r, 0.086 * h, 0.41 * r, 0.24, -0.48, 0)
      })
    })
    if (ice) {
      for (const a of both) effect('jet', r * 0.024, 0, r * a * 0.911, 354, 361, 336, 0x80cbea, 0.69)
    }
  }

  function dock(w, h, d, side) {
    const face = -side * w * 0.473
    box(shade, F.well, 0, -18, 0, w * 0.868, h * 0.733, d)
    box(steel, F.grate, 0, h * 0.332, 0, w * 0.994, h * 0.131, d)
    box(skin, F.shell, 0, 0.437 * h, 0, w, 0.175 * h, d)
    for (const a of both) {
      box(black, F.well, 0, 0, a * d * 0.466, w * 0.823, h * 0.88, 186)
      rooms(0, 63, a * d * 0.496, w * 0.742, 44, 46, a)
      box(accent, F.ident, side * 122, -44, a * d * 0.498, 216, 111, 13, a > 0 ? 0 : Math.PI)
      box(black, F.grate, -side * 225, -60, a * d * 0.498, 343, 132, 16)
      glow(amber, 0, 27, a * d * 0.501, w * 0.485, 5, 9, 1.36)
      group(0, 0, a * d * 0.356, 0, 0, 0, () => crane(-side * 295, h * 0.512, 0, a * 1.19, 242))
    }
    for (let i = -7; i <= 7; i++) {
      const z = i * 228
      box(i % 3 ? skin : accent, F.shell, face * 0.98, -17, z, 61, 192, 179)
      box(black, F.grate, face * 1.044, -61, z, 26, 89, 142)
      beam(steel, F.metal, [face * 0.677, -185, z], [face, -48, z], 58)
      glow(i % 2 ? white : amber, face * 1.05, 52, z, 7, 5, 111, 2.43)
      lod(1, () => {
        for (const a of both) {
          box(black, F.well, face * 0.418, 207, z + 63 * a, 471, 13, 52)
          box(steel, F.metal, face * 0.545, 212, z + 63 * a, 117, 13, 16)
        }
        rooms(face * 1.042, 97, z, 39, 37, 109)
        if (i % 3 === 0) mount('shutters', face * 1.049, 4, z, 1.12, (-side * Math.PI) / 2)
      })
    }
    box(silver, F.metal, face * 0.65, 221, 0, 17, 24, d * 0.98)
    group(face * 0.63, 233, 0, 0, 0, 0, () =>
      spin(
        null,
        0,
        () => {
          box(shade, F.grate, 0, 0, 0, 51, 12, 269)
          for (const a of both) {
            box(accent, F.shell, 0, 21, a * 69, 40, 38, 122)
            glow(a > 0 ? white : 0xf75834, 0, 16, a * 134, 32, 5, 7, 2.2)
          }
        },
        (node, start, time) => {
          node.position.z = start.z + 1478 * Math.sin(0.064 * time * side)
        },
      ),
    )
  }

  function cooler(w, h) {
    const r = w / 2,
      tall = h > 2600
    foundation(w, w, h * 0.105, true)
    const radius = (t) => r * (0.36 + 0.574 * Math.sqrt(0.26 + 2.34 * (t - 0.615) ** 2))
    const rows = 10,
      sections = tall ? 36 : 27,
      elevation = (t) => h * (0.127 + 0.85 * t)
    const ember = 0xff873e
    for (let j = 0; j < rows; j++) {
      const y = elevation(j / rows),
        next = elevation((j + 1) / rows)
      const a = radius(j / rows),
        b = radius((j + 1) / rows)
      const width = (a + b) * Math.tan(Math.PI / sections) * 1.052
      const tilt = Math.atan2(b - a, next - y)
      const span = Math.hypot(next - y, b - a) * 1.04
      around(sections, 0, 0, (i) => {
        if (wreck && ((i + 2 * j) % 11 === 0 || rng() < 0.085)) return
        const soot = (i + 3 * j) % 7 === 0 ? 0x52433a : j === 8 || j === 1 ? 0x934b32 : 0x847d71
        box(soot, F.shell, 0, (y + next) / 2, (a + b) / 2, width, span, 37, 0, 0, tilt)
        box(shade, F.metal, width * 0.487, (y + next) / 2, (a + b) / 2 + 16, 12, span, 28, 0, 0, tilt)
        if ((i + 1) % 4 === 0) {
          box(black, F.grate, 0, (y + next) / 2, (a + b) / 2 + 23, width * 0.321, span, 15, 0, 0, tilt)
          tube(accent, [0, y, a + 36], [0, next, b + 36], 17)
        }
        lod(1, () => {
          if (i % 2 === 0) {
            box(silver, F.metal, 0, y + 10, a + 23, width, 13, 10)
            if (j % 3 === 1) glow(amber, -width * 0.31, y + 21, a + 31, 26, 5, 6, 1.49)
          }
        })
      })
      if (j % 3 === 0) drum(steel, F.metal, 0, y + 0.03 * span, 0, a * 2.089, 39, 'belt')
    }
    const rim = radius(1)
    drum(black, F.well, 0, h * 0.619, 0, r * 1.241, 34)
    drum(ember, F.melt, 0, 0.646 * h, 0, r * 1.21, 16)
    drum(steel, F.grate, 0, h * 0.982, 0, 2.095 * rim, 65, 'collar')
    drum(silver, F.metal, 0, 0.999 * h, 0, 2.104 * rim, 12, 'belt')
    around(sections, r * 0.821, 0, (j) => {
      const width = (5.1 * r) / sections
      const h1 = elevation(0)
      beam(shade, F.metal, [-width * 0.57, h * 0.072, -0.046 * r], [width * 0.57, h1 + 37, 0.161 * r], 54)
      beam(steel, F.metal, [width * 0.57, h * 0.065, 0], [-width * 0.61, h1 + 21, 0.22 * r], 37)
      box(ember, F.melt, 0, h * 0.107, -0.193 * r, width * 1.07, h * 0.107, 81)
      if (j % 3 === 1)
        lod(1, () => {
          rooms(0, h * 0.96, -r * 0.246, width * 1.41, 32, 84)
          glow(0xff4617, 0, h * 1.007, -r * 0.296, 6, 7, 6, 3.2, true)
        })
    })
    for (let i = -1; i <= 1; i++)
      effect(
        'stack',
        rim * 0.491 * i,
        h * 0.949,
        0,
        rim * 1.4,
        h * (0.694 + 0.18 * rng()),
        rim * 1.48,
        0xb8aca5,
        1.4,
      )
    effect('smoke', 0, h * 0.853, rim * 0.392, rim * 1.59, h * 0.698, rim * 1.51, 0x89786f, 0.72)
    effect('embers', 0, h * 0.145, r * 0.701, r * 0.53, h * 0.16, r * 0.55, ember)
  }

  // Segmented paraboloid, absorber yoke, ribs and secondary focus.
  function collector(w, h, side) {
    const r = w / 2,
      focus = h * 0.44
    const y = (t) => h * (-0.385 + 0.578 * t * t)
    const count = 40
    drum(black, F.well, 0, -0.33 * h, 0, r * 0.618, h * 0.321, 'facet')
    for (let j = 1; j < 7; j++) {
      const a = j / 7,
        b = (j + 1) / 7,
        inner = a * r,
        outer = b * r
      const slope = -Math.atan2(y(b) - y(a), outer - inner)
      const mid = (y(a) + y(b)) * 0.5,
        range = (inner + outer) * 0.5
      const width = range * Math.tan(Math.PI / count) * 2.02
      const span = Math.hypot(y(a) - y(b), outer - inner)
      around(count, 0, 0, (i) => {
        if (wreck && (rng() < 0.21 || i === Math.floor(count * 0.52))) return
        const plate = (i + j * 3) % 7 ? 0xb6a288 : 0x886e4b
        box(shade, F.metal, 0, mid - 14, range, width, 32, span * 1.04, 0, 0, slope)
        box(plate, F.foil, 0, mid + 7, range, width * 0.963, 14, span * 0.941, 0, 0, slope)
        beam(steel, F.metal, [0, y(a) - 35, inner], [0, y(b) - 35, outer], 18, 16)
        if (!(i % 4)) beam(accent, F.metal, [0, y(a) - 57, inner], [0, y(b) - 57, outer], 24, 29)
        lod(1, () => {
          beam(steel, F.metal, [0, y(a) - 37, inner], [width * 0.93, y(b) - 28, outer], 8)
          box(black, F.metal, width * 0.27, mid + 17, range, 3, 4, span * 0.97, 0, 0, slope)
        })
      })
    }
    drum(steel, F.metal, 0, y(1), 0, w, 42, 'belt')
    drum(amber, F.charge, 0, -h * 0.232, 0, 183, 48, 'collar')
    around(8, r * 0.83, 0, (i) => {
      beam(steel, F.metal, [0, y(0.83), 0], [0, focus, -r * 0.79], 25)
      tube(silver, [0, y(0.83) + 28, 0], [0, focus + 18, -r * 0.79], 7)
      glow(i % 2 ? fluor : white, 0, y(1) + 18, 0.147 * r, 12, 5, 9, 2)
    })
    drum(accent, F.shell, 0, focus - 33, 0, 216, 92, 'neck')
    drum(white, F.charge, 0, focus + 11, 0, 95, 24)
    around(4, 98, focus - 21, (i) => {
      box(black, F.grate, 0, 0, 0, 75, 72, 41)
      glow(amber, 0, 0, 24, 42, 6, 12)
    })
  }

  function helix(w, h, side) {
    const r = w * 0.465
    drum(steel, F.metal, 0, 0, 0, 0.31 * w, h * 0.954)
    for (const s of both) {
      tower(s * 0.44 * h, w * 0.27, h * 0.104)
      drum(accent, F.metal, 0, s * 0.415 * h, 0, w * 0.914, 33, 'belt')
    }
    spin(axis, side * 0.063, () => {
      for (let branch = 0; branch < 3; branch++) {
        const a = (branch * Math.PI * 2) / 3
        const n = 29
        const points = (j, inner = 0, trim = 0) => {
          const t = j / n
          const radius = r * (0.591 + 0.376 * Math.sin(t * Math.PI)) - inner
          return polar(a + t * 2.62 + trim, radius, (t - 0.5) * 0.856 * h)
        }
        for (let j = 0; j < n; j++) {
          if (wreck && branch === 1 && j > 14) continue
          const first = points(j),
            last = points(j + 1)
          const edge = points(j, 136, 0.081),
            next = points(j + 1, 136, 0.081)
          const mid = points(j + 0.5, 61, 0.034)
          beam(j % 12 === 1 ? accent : skin, F.shell, first, last, 77, 87)
          beam(steel, F.metal, edge, next, 61, 67)
          beam(0x954a29, F.enamel, points(j, 26, -0.036), points(j + 1, 26, -0.036), 25)
          beam(shade, F.metal, first, next, 49, 54)
          beam(j % 4 ? steel : silver, F.grate, first, edge, 36)
          if (j % 7 === 0) {
            beam(black, F.metal, edge, [0, mid[1], 0], 41, 53)
            beam(steel, F.metal, first, [0, mid[1] + (j < n / 2 ? 174 : -174), 0], 18)
          }
          lod(1, () => {
            beam(silver, F.metal, points(j, 9, 0.071), points(j + 1, 9, 0.071), 12)
            beam(accent, F.metal, points(j, 94, -0.024), points(j + 1, 94, -0.024), 18)
            if (j % 3 === 0) glow(amber, first[0], first[1], first[2], 99, 7, 99, 1.62)
          })
        }
      }
    })
    around(9, w * 0.234, h * 0.48, (j) => {
      box(black, F.grate, 0, 0, 0, 61, 78, 58)
      if (j % 3 === 0) effect('dust', 0, -h * 0.629, 0, 468, h * 0.48, 427, 0xdab685, 0.72)
    })
  }

  function terrace(w, h) {
    const r = w * 0.5
    drum(steel, F.metal, 0, -41, 0, w * 0.964, 114, 'flare')
    drum(0x265039, F.crop, 0, 26, 0, w * 0.975, 49)
    drum(silver, F.metal, 0, 34, 0, w, 44, 'collar')
    around(23, r * 0.867, 41, (j) => {
      const ht = 43 + 57 * rng()
      grow(0, 0, 0, ht * 0.38, ht, j % 2 ? 4 : 3)
      grow(9, -4, -62, ht * 0.28, ht * 0.74, 5)
      if (j % 3 === 0) {
        rooms(0, -71, r * 0.063, 131, 39, 88)
        glow(amber, 0, -90, r * 0.144, 46, 7, 11, 1.76)
      }
      if (j % 6 === 0) effect('pollen', 0, 119, 0, 311, 201, 209, fluor)
      lod(1, () => {
        box(shade, F.metal, 0, -81, 0, 82, 123, 106)
        beam(steel, F.metal, [0, -104, 0], [0, -21, r * 0.107], 27)
        box(j % 2 ? skin : accent, F.enamel, 0, -29, r * 0.141, 106, 52, 16)
      })
    })
  }

  return (name, w, h, d, x, y, z) => {
    const side = Math.sign(x) || Math.sign(z)
    switch (name) {
      case 'wellhead':
        foundation(w, d, h * 0.234, true)
        tower(h * 0.651, w * 0.419, h * 0.814)
        drum(black, F.well, 0, h * 0.394, 0, w * 0.86, h * 0.218, 'facet')
        drum(accent, F.enamel, 0, h * 0.511, 0, w * 0.889, 41)
        around(12, w * 0.423, h * 0.41, (j) => {
          box(steel, F.grate, 0, 0, 0, 98, 221, 66)
          glow(white, 0, 74, 39, 42, 6, 8)
          if (j % 4 === 0) mount('bundle', 0, 0, 40, 0.86)
        })
        break
      case 'lockwall':
        dock(w, h, d, side)
        break
      case 'davit':
      case 'electrode':
        pier(w, h, d, { lean: true })
        mast(0, h, 0, 133)
        if (name === 'electrode') {
          around(4, 0, h * 0.756, (i) => {
            box(black, F.grate, 0, 0, d * 0.416, w * 0.377, 641, 64)
            for (let j = -3; j <= 3; j++)
              box(fluor, F.charge, 0, 77 * j, d * 0.477, w * 0.291, 31, 25, 0, 0, 0, 1.7)
            effect('stack', 0, h * 0.197, 71, 339, 699, 303, 0xb3e2f8, 1.12)
          })
        }
        break
      case 'headrace':
        box(shade, F.shell, 0, 0, 0, w, h, d)
        tower(h * 0.46, w * 0.412, 84)
        mast(0, h * 0.531, 0, 216)
        for (const a of both) {
          rooms(0, 21, a * d * 0.49, w * 0.778, 82, 73, a)
          mount('pressure', 0, -103, a * d * 0.5, 1.28, a > 0 ? 0 : Math.PI)
          effect('jet', 0, 11, a * d * 0.392, 153, 285, 118, 0xd5ebf5)
        }
        break
      case 'impeller':
        rotor(w, h, side, false)
        break
      case 'hyperbola':
        cooler(w, h)
        break
      case 'inductor':
        rotor(w, h, side, true)
        break
      case 'spindle':
        group(0, 0, 0, 0, 0, Math.PI * 0.5, () => {
          drum(steel, F.metal, 0, 0, 0, w, d)
          for (let j = -4; j <= 4; j++)
            drum(j % 2 ? fluor : shade, j % 2 ? F.charge : F.grate, 0, j * 241, 0, w * 1.06, 72)
        })
        break
      case 'pivot':
      case 'cell':
      case 'windbase':
      case 'bark': {
        const trees = name === 'bark'
        foundation(w, d, h * 0.29, true)
        drum(shade, F.well, 0, h * 0.58, 0, w * 0.793, h * 0.799, 'facet')
        const count = Math.max(2, Math.round(h / 506))
        for (let j = 0; j < count; j++) {
          const gap = (h * 0.78) / count,
            mid = h * 0.212 + gap * (j + 0.5)
          tower(mid, w * (0.41 + (j % 2) * 0.051), gap * 0.757, 17)
          drum(trees ? 0x24714e : accent, F.metal, 0, mid - gap * 0.38, 0, w * 0.973, 31)
          if (trees && j === count - 1) {
            effect('stack', 0, h, 0, w * 0.669, 665, w * 0.656, 0xbcecd6, 0.88)
          }
        }
        if (!trees)
          around(10, 0.416 * w, h * 0.544, (i) => {
            tube(i % 3 ? steel : accent, [0, -h * 0.36, 0], [0, h * 0.303, 0], 41)
            lod(1, () => mount('shutters', 0, -112, 23, 0.88))
          })
        break
      }
      case 'conduit':
      case 'supply':
        group(0, 0, 0, Math.PI * 0.5, 0, 0, () => {
          trellis(d, h, w)
          for (const a of both)
            tube(
              name === 'supply' ? accent : silver,
              [-d * 0.47, h * 0.13, w * a * 0.256],
              [d * 0.47, h * 0.13, w * a * 0.256],
              h * 0.313,
            )
        })
        break
      case 'terrace':
        terrace(w, h)
        break
      case 'collectorDish':
        collector(w, h, side)
        break
      case 'helix':
        helix(w, h, side)
        break
    }
  }
}
