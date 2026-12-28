import * as T from 'three'
import { finish as F } from './monumentkit.js'
const both = [-1, 1],
  turn = Math.PI / 2,
  axle = new T.Vector3(0, 1, 0)

export function desertWorks(k, c) {
  const {
    skin,
    shade,
    black,
    white,
    amber,
    accent,
    steel,
    silver,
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
    part,
  } = k
  const { foundation, tower, pier } = c
  function rotor(w, h, side) {
    // The pitch of each airfoil twists from root to tip. Light can pass
    // between vanes, but the flight controller guards the entire rotor disc.
    const r = w * 0.5
    drum(shade, F.metal, 0, 0, 0, w, h * 0.629, 'collar')
    for (const b of both) {
      drum(steel, F.metal, 0, b * h * 0.267, 0, w * 0.98, 47, 'belt')
      drum(0xc48039, F.metal, 0, b * h * 0.179, 0, w * 0.929, 34, 'belt')
    }
    around(36, r * 0.945, 0, (i) => {
      box(i % 6 ? steel : accent, F.grate, 0, 0, 0, r * 0.119, h * 0.629, r * 0.097)
      box(black, F.well, 0, h * 0.233, 0, r * 0.074, h * 0.189, r * 0.113)
      if (i % 3 === 0) {
        glow(amber, 0, h * 0.337, 0, 41, 9, 16, 1.71)
        if (i % 6 === 0) mount('shutters', 0, h * 0.309, 0, 0.479, 0, -turn)
      }
      lod(1, () => {
        box(silver, F.metal, -r * 0.06, 0, 0, r * 0.017, h * 0.674, r * 0.106)
        for (let j = 0; j < 4; j++) box(shade, F.metal, j * 19 - 29, h * 0.246, 35, 8, h * 0.134, 39)
      })
    })
    const n = side ? 15 : 9
    group(0, 0, 0, 0, 0, 0, () =>
      spin(axle, (side || -1) * 0.097, () => {
        around(n, 0, 0, (i) => {
          // Swept, tapered blades with visible gaps, tips and leading edges.
          for (let j = 0; j < 6; j++) {
            const t = j / 5,
              x = r * (t * t * 0.159 - 0.045)
            const z = r * (0.23 + 0.116 * t * 5)
            const chord = r * (0.077 + 0.128 * Math.sin(0.44 + t * 2.498))
            const sweep = 0.49 * t - 0.17
            const pitch = 0.55 - 0.339 * t
            part(
              'slab',
              j === 5 ? accent : i % 4 ? skin : steel,
              F.shell,
              x,
              0,
              z,
              chord,
              24,
              r * 0.136,
              sweep,
              pitch,
            )
            lod(1, () => {
              part(
                'slab',
                silver,
                F.metal,
                x - 0.409 * chord,
                1 - pitch * chord * 0.41,
                z + 0.151 * chord,
                0.098 * chord,
                23,
                r * 0.126,
                sweep,
                pitch,
              )
              part(
                'slab',
                black,
                F.metal,
                x + 0.321 * chord,
                14 + pitch * chord * 0.311,
                z - 0.071 * chord,
                0.037 * chord,
                7,
                r * 0.104,
                sweep,
                pitch,
              )
            })
          }
          box(shade, F.grate, 0, 0, r * 0.211, 81, 108, 0.183 * r)
          glow(white, 0, 58, r * 0.239, 21, 5, 15, 0.839)
        })
        drum(black, F.grate, 0, 0, 0, r * 0.457, h * 0.724)
        drum(skin, F.shell, 0, h * 0.193, 0, r * 0.432, h * 0.447, 'neck')
        drum(steel, F.metal, 0, h * 0.394, 0, r * 0.302, 29, 'collar')
      }),
    )
    drum(shade, F.well, 0, -h * 0.365, 0, r * 0.45, 129)
    drum(black, F.grate, 0, h * 0.419, 0, r * 0.31, 38)
    mount('pressure', 0, h * 0.458, 0, w / 1634, 0, -turn)
    around(6, 0, 0, () => {
      beam(black, F.metal, [0, -h * 0.393, r * 0.179], [r * 0.171, -h * 0.371, r * 0.942], 43, 46)
      lod(1, () => tube(steel, [17, -h * 0.421, r * 0.179], [r * 0.227, -h * 0.391, r * 0.942], 24))
    })
  }
  function array(w, h, d, side, z) {
    box(shade, F.grate, 0, -42, 0, w * 0.916, 36, d * 0.133)
    for (const a of both) {
      beam(steel, F.metal, [0, -99, 0], [a * w * 0.391, 22, 0], 36, 96)
      beam(steel, F.metal, [0, -99, 0], [0, 0, a * d * 0.468], 53, 44)
    }
    // A shallow concentrator. Each tracked row has a different resting
    // elevation. Access gaps between petals carry insulated feed pipes.
    for (let j = -4; j <= 4; j++) {
      const n = j / 4
      const angle = side * 0.136 * n
      group(j * 201, 55 * n * n, 0, 0, angle, 0, () => {
        const span = d * (1 - 0.497 * Math.pow(Math.abs(n), 2.4))
        box(black, F.well, 0, -17, 0, 158, 39, span)
        for (let i = -3; i <= 3; i++) {
          const y = 19 + (29 * i * i) / 9
          const pitch = -0.101 * i
          const m = span / 7
          part('slab', glass, F.foil, 0, y, i * m, 181, 19, m * 0.934, 0, 0, pitch)
          lod(1, () => {
            for (const b of both) part('slab', silver, F.metal, b * 91, y + 1, i * m, 6, 18, m, 0, 0, pitch)
            part('slab', steel, F.metal, 0, -40, i * m, 137, 21, 21, 0, 0, pitch)
          })
        }
      })
    }
    for (const a of both)
      group(w * 0.213 * a, 0, 0, 0, 0, 0, () => mount('bundle', 0, -79, 0, 0.81, 0, turn))
  }
  function receiver(w, h) {
    drum(black, F.metal, 0, 0, 0, w * 0.51, h * 0.936, 'facet')
    tower(0, w * 0.291, h * 0.289, 22)
    drum(0xffbe5e, F.melt, 0, 0, 0, w * 0.627, 131)
    for (const a of both) {
      drum(steel, F.metal, 0, a * 138, 0, w * 0.742, 63, 'collar')
      drum(shade, F.grate, 0, a * 217, 0, w * 0.505, 147, 'facet')
      drum(0xcd9054, F.metal, 0, a * 277, 0, w * 0.817, 34, 'belt')
      drum(amber, F.charge, 0, a * 304, 0, w * 0.478, 57, 'collar')
      group(0, a * 368, 0, 0, 0, 0, () =>
        spin(axle, 0.062 * a, () => {
          around(16, 183, 0, (i) => {
            box(i % 2 ? shade : steel, F.metal, 0, 0, 0, 47, 33, 302, 0.319)
          })
        }),
      )
    }
    around(19, w * 0.335, 0, (i) => {
      for (const a of both) {
        beam(accent, F.metal, [0, a * 72, 51], [0, a * 326, -137], 41, 67)
        box(i % 4 ? skin : shade, F.enamel, 0, a * 93, 0, 88, 61, 136)
        box(steel, F.metal, 0, a * 156, 149, 43, 162, 49)
        glow(amber, 0, a * 139, 168, 17, 47, 16, 2.13)
      }
      if (i % 2) mount('bundle', 0, 0, 157, 0.688)
      lod(1, () => tube(silver, [0, -269, 69], [0, 269, 69], 14))
    })
    effect('stack', 0, h * 0.358, 0, 704, 1172, 706, 0xf7bc7a, 0.599)
    effect('shaft', 0, -h * 0.419, 0, 686, 1472, 699, 0xffc473, 0.83)
  }
  return (name, w, h, d, x, y, z) => {
    const side = Math.sign(x)
    switch (name) {
      case 'fan':
        rotor(w, h, side)
        break
      case 'vane':
        if (!side) {
          box(shade, F.grate, 0, 0, 0, w, h, d)
          mount('shutters', 0, 0, d * 0.411, 1)
        } else {
          pier(w, h, d, { lean: true, colors: [skin, shade] })
          mount('bundle', 0, 611, d * 0.49, 1.682)
          effect('dust', 0, 0, d * 0.47, 1288, 831, 1400, 0xcc8550, 1.24)
          effect('sand', 0, 303, d * 0.427, 1016, 545, 1321, 0xd9a879)
        }
        break
      case 'bin':
        foundation(w, d, h * 0.28, true)
        drum(shade, F.well, 0, h * 0.534, 0, w * 0.919, h * 0.58, 'neck')
        tower(h * 0.679, w * 0.447, 126)
        drum(skin, F.shell, 0, h * 0.852, 0, w * 0.848, 249, 'neck')
        effect('dust', 0, h * 0.939, 0, 723, 1129, 678, 0xdd9852, 1.63)
        break
      case 'mirror':
        array(w, h, d, side, z)
        break
      case 'obelisk':
        pier(w, h, d, { lean: true, colors: [shade, skin] })
        for (const a of both) {
          beam(0x9b6537, F.metal, [side * 242, 38, a * 268], [-side * 71, h * 0.964, a * 183], 62)
          mount('shutters', 0, h * 0.589, a * 304, 1.079, a < 0 ? Math.PI : 0)
          mount('pressure', 0, h * 0.728, a * 283, 1.05, a < 0 ? Math.PI : 0)
        }
        drum(steel, F.metal, 0, h - 4, 0, 354, 186, 'neck')
        tower(h + 62, 152, 46)
        break
      case 'mirrorbase':
        foundation(w, d, h * 0.419, true)
        drum(black, F.grate, 0, h * 0.617, 0, w * 0.511, h * 0.742)
        tower(h * 0.5, w * 0.423, 93, 13)
        break
      case 'solar':
        receiver(w, h)
        break
    }
  }
}
