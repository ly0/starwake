// The service scale is shared by all six industries. Window bays, transfer
// galleries, high-mast lighting and loading docks keep the same dimensions.
import { finish as F } from './monumentkit.js'
const both = [-1, 1]
const turn = Math.PI / 2

export function civilWorks(k) {
  const {
    box,
    drum,
    beam,
    tube,
    glow,
    effect,
    lod,
    around,
    group,
    spin,
    rng,
    plan,
    wreck,
    building,
    skin,
    shade,
    steel,
    black,
    silver,
    accent,
    white,
    amber,
  } = k

  function mast(x, y, z, h) {
    box(steel, F.metal, x, y + h * 0.27, z, 12, h * 0.54, 12)
    box(black, F.metal, x, y + h * 0.69, z, 5, h * 0.68, 5)
    lod(1, () => {
      for (let j = 0; j < 5; j++) {
        const w = 13 - j * 1.8
        box(j % 2 ? silver : accent, F.shell, x, y + h * (0.09 + j * 0.172), z, w, 0.076 * h, w)
      }
      for (const a of both) beam(shade, F.metal, [x, y + h * 0.71, z], [x + a * h * 0.146, y, z], 1.4)
    })
    glow(0xff3614, x, y + h * 1.03, z, 5, 6, 5, 2.4, true)
  }

  function rooms(x, y, z, w, h, d, sign = 1) {
    box(black, F.well, x, y, z, w, h, d)
    box(silver, F.rooms, x, y, z + sign * d * 0.49, w * 0.958, h * 0.68, d * 0.13)
    box(steel, F.metal, x, y + h * 0.5, z, w * 1.036, h * 0.114, d * 1.32)
    lod(2, () => {
      const n = Math.ceil(w / 51)
      for (let j = 1; j < n; j++) {
        box(shade, F.metal, x + w * (j / n - 0.5), y, z + sign * 0.54 * d, 2.1, h * 0.96, d * 0.134)
      }
      for (const v of both) box(black, F.metal, x, y + v * h * 0.44, z + sign * d * 0.59, w, 1.51, d * 0.17)
    })
  }

  // A Warren truss, with open webbing on both faces, deck drains, a line
  // of approach lights and racks of independent service lines underneath.
  // A damaged span retains its bottom chord. The snapped stays and the
  // unsupported part of the deck both hang inside the surveyed envelope.
  function rupture(w, h, d, sign) {
    const span = w * 0.79
    const rust = 0x7e462f
    for (let i = 0; i < 5; i++) {
      const centre = span * (rng() - 0.5) * 0.56
      const r = Math.min(span * 0.19, 139 + rng() * 163)
      const z = sign * d * (0.408 + rng() * 0.073)
      const y = h * (0.28 - 0.075 * i)
      const drop = h * (0.16 + rng() * 0.28)
      let prior
      for (let n = 0; n <= 12; n++) {
        const t = n / 12
        const p = [centre + r * (t * 2 - 1), y - 4 * t * (1 - t) * drop, z + Math.sin(t * Math.PI) * 8]
        if (prior) beam(i % 2 ? rust : black, F.metal, prior, p, 3.8 + i * 0.63)
        prior = p
      }
      const len = r * (0.11 + rng() * 0.41)
      const x = centre + r
      beam(steel, F.metal, [x, h * 0.4, z], [x - len, h * (0.31 - 0.49 * rng()), z + sign * 5], 14, 12)
    }
  }
  function trellis(w, h, d, n = Math.max(5, Math.ceil(w / 228)), lit = true) {
    const pitch = w / n
    for (const a of both) {
      const z = a * d * 0.431
      if (wreck && w > 560) rupture(w, h, d, a)
      for (const j of both)
        box(j > 0 ? shade : steel, F.metal, 0, j * h * 0.423, z, w, h * 0.115, d * 0.139)
      for (let i = 0; i < n; i++) {
        const x = i * pitch - w * 0.5
        const v = (i % 2 ? 1 : -1) * h * 0.41
        if (!wreck || rng() > 0.14)
          beam(steel, F.metal, [x, v, z], [x + pitch, -v, z], Math.min(h * 0.1, 18), d * 0.117)
        if (i % 2 === 0) box(shade, F.shell, x, 0, z, h * 0.068, h * 0.87, d * 0.135)
        lod(1, () => {
          box(black, F.well, x + pitch * 0.5, -h * 0.39, z * 1.068, pitch * 0.87, h * 0.15, d * 0.07)
          if (lit)
            glow(
              i % 3 ? white : amber,
              x + 0.42 * pitch,
              -0.399 * h,
              z * 1.16,
              Math.min(28, pitch * 0.4),
              3,
              4,
              1.39,
            )
          box(silver, F.metal, x, 0, z * 1.136, 3, h * 0.883, 2.2)
        })
      }
    }
    box(black, F.grate, 0, h * 0.365, 0, w, h * 0.121, d * 0.87)
    box(shade, F.well, 0, -h * 0.379, 0, w, h * 0.105, d * 0.8)
    lod(1, () => {
      const r = Math.min(21, h * 0.205, d * 0.13)
      for (let j = -2; j <= 2; j++)
        tube(
          j === 0 ? accent : steel,
          [-w / 2, (j % 2) * h * 0.064, j * d * 0.154],
          [w / 2, (j % 2) * h * 0.064, j * d * 0.154],
          r,
        )
      for (let i = 1; i < n; i += 2) {
        const x = i * pitch - w * 0.5
        box(black, F.well, x, 0, 0, h * 0.091, h * 0.93, d * 0.956)
        if (lit) rooms(x, -h * 0.394, 0, pitch * 0.72, Math.min(h * 0.21, 28), d * 0.99)
      }
    })
    lod(2, () => {
      for (let i = 0; i < n * 2; i++) {
        const x = ((i + 0.5) * pitch) / 2 - w * 0.5
        box(steel, F.metal, x, -h * 0.463, 0, 3, h * 0.085, d * 0.98)
        box(silver, F.metal, x, -h * 0.48, 0, 5, 1.93, d)
        for (const a of both)
          box(accent, F.shell, x, h * 0.33, d * a * 0.476, Math.min(31, pitch * 0.17), 4, 4)
      }
    })
  }

  function bridge(w, h, d, kind) {
    if (kind === 'bundles' || kind === 'pipes') {
      const n = 5
      for (let j = 0; j < n; j++)
        tube(
          j === 2 ? accent : steel,
          [-w / 2, 0, ((j - 2) * d) / n],
          [w / 2, 0, ((j - 2) * d) / n],
          Math.min(h * 0.73, (d / n) * 0.93),
        )
      for (let j = -4; j <= 4; j++) box(shade, F.metal, j * w * 0.116, 0, 0, 17, h * 0.89, d)
      box(black, F.well, 0, -h * 0.35, 0, w, 21, d)
      return
    }
    trellis(w, h, d)
    if (kind === 'conveyor' || kind === 'crossing') {
      const span = w * 0.85
      group(0, h * 0.343, 0, 0, 0, 0, () =>
        spin(
          null,
          0,
          () => {
            rooms(0, 0, 0, Math.min(141, w * 0.131), 31, d * 1.03)
            glow(amber, 51, 0, d * 0.576, 12, 3, 3)
          },
          (node, start, t) => {
            node.position.x = start.x + Math.sin(t * 0.052) * span * 0.47
          },
        ),
      )
      for (const a of both) box(silver, F.metal, 0, h * 0.421, d * a * 0.34, w, 7, 15)
    }
    if (kind === 'hotbridge') {
      box(shade, F.well, 0, 22, 0, w, h * 0.412, d * 0.57)
      for (const a of both) glow(0xff6513, 0, 0, a * d * 0.305, w * 0.91, 15, 14, 2.36)
    }
  }

  function foundation(width, depth, top, round = false) {
    const low = -plan.datum - 2070
    // A rocky slope can expose a kilometre of footing. Continue the load
    // paths and service floors down into it, including on the uphill side.
    const falling = top - low
    const courses = Math.max(1, Math.ceil((top + plan.datum + 96) / 337))
    const stone = k.terrain === 3 ? 0x78828b : k.terrain === 7 ? 0x546359 : 0x686668
    if (round) {
      drum(stone, F.stone, 0, (low + top) / 2, 0, width * 0.82, falling, 'facet')
      drum(shade, F.well, 0, top - 27, 0, width * 0.971, 48)
      drum(steel, F.metal, 0, top, 0, width * 1.013, 16)
      const n = Math.max(7, Math.ceil(width / 72))
      around(n, width * 0.442, top - 33, () => {
        box(shade, F.stone, 0, -falling * 0.48, 0, width * 0.073, falling * 0.948, width * 0.097)
        lod(1, () =>
          tube(
            steel,
            [0, -53, width * 0.05],
            [0, -falling * 0.93, width * 0.05],
            Math.min(22, width * 0.032),
          ),
        )
      })
      for (let j = 0; j < courses; j++) {
        const y = top - 81 - 337 * j
        drum(black, F.well, 0, y, 0, width * 0.901, 72, 'facet')
        drum(steel, F.metal, 0, y + 21, 0, width * 0.97, 14, 'collar')
        lod(1, () =>
          around(
            n,
            width * 0.451,
            y,
            (i) => {
              if (i % 3 === 0) glow(i % 2 ? white : amber, 0, 0, 16, 21, 4, 9, 1.21)
              box(steel, F.metal, 0, -26, 5, ((Math.PI * width) / n) * 0.849, 11, 19)
            },
            0.5,
          ),
        )
      }
    } else {
      box(stone, F.stone, 0, (low + top) / 2, 0, width * 0.734, falling, depth * 0.753)
      box(black, F.well, 0, top - 31, 0, width * 0.965, 54, depth * 0.959)
      box(steel, F.metal, 0, top, 0, width * 1.016, 19, depth * 1.012)
      for (let side = 0; side < 4; side++) {
        const w = side % 2 ? depth : width,
          d = side % 2 ? width : depth
        group(0, 0, 0, side * turn, 0, 0, () => {
          const n = Math.max(3, Math.min(8, Math.ceil(w / 195))),
            p = (w * 0.848) / (n - 1)
          for (let i = 0; i < n; i++) {
            const x = (i - (n - 1) * 0.5) * p
            const edge = i === 0 || i === n - 1
            box(
              edge ? stone : shade,
              F.stone,
              x,
              top - falling * 0.478 - 23,
              d * 0.417,
              Math.min(78, w * 0.109),
              falling * 0.934,
              d * 0.143,
            )
            lod(1, () => {
              box(steel, F.metal, x, top - falling * 0.482 - 39, d * 0.482, 16, falling * 0.912, d * 0.04)
              beam(shade, F.metal, [x, top - 69, d * 0.481], [x, top - 273, d * 0.398], 43, 35)
            })
          }
          for (let j = 0; j < courses; j++) {
            const y = top - 101 - j * 337
            box(black, F.well, 0, y, d * 0.396, w * 0.849, 118, 49)
            box(steel, F.grate, 0, y - 56, d * 0.44, w * 0.911, 18, d * 0.096)
            lod(1, () => {
              rooms(0, y + 4, d * 0.431, w * 0.799, 37, 26)
              if (j % 2 === 0) glow(amber, -w * 0.283, y - 73, d * 0.45, 44, 4, 13, 1.59)
              for (let i = 0; i < n - 1; i++) {
                const u = (i - (n - 1) * 0.5) * p
                beam(steel, F.metal, [u, y - 54, d * 0.4], [u + p, y - 278, d * 0.391], 18, 19)
              }
            })
          }
        })
      }
    }
  }

  function pier(w, h, d, { colors = [skin, shade], lean = false, flag = true } = {}) {
    const foot = Math.min(257, h * 0.197)
    foundation(w * 0.946, d * 0.93, foot)
    const span = h - foot
    const count = Math.max(2, Math.floor(span / 481))
    const gap = span / count
    box(black, F.well, 0, foot + span * 0.5, 0, w * 0.722, span, d * 0.733)
    for (let j = 0; j < count; j++) {
      const y = foot + gap * (j + 0.5)
      const taper = lean ? 1 - (0.245 * (j + 0.5)) / count : 1
      box(colors[j % 2], F.shell, 0, y, 0, w * 0.847 * taper, gap * 0.897, d * 0.842 * taper)
      box(steel, F.metal, 0, y + gap * 0.409, 0, w * 0.879 * taper, gap * 0.077, d * 0.873 * taper)
      for (const a of both) {
        const z = a * d * taper
        lod(1, () => {
          rooms(0, y - gap * 0.434, z * 0.427, w * 0.697 * taper, Math.min(gap * 0.094, 35), 31, a)
          box(black, F.grate, 0, y, z * 0.426, w * 0.51 * taper, 0.29 * gap, 11)
          for (let b = -1; b <= 1; b++)
            box(silver, F.metal, w * 0.16 * b * taper, y, z * 0.438, 8, 0.318 * gap, 13)
          glow(j % 2 ? white : amber, 0, y + gap * 0.199, z * 0.427, w * 0.415 * taper, 3.13, 4, 1.18)
        })
      }
    }
    for (const a of both) {
      for (const b of both) {
        const x = a * w * 0.394,
          z = b * d * 0.395
        const m = lean ? 0.69 : 1
        beam(shade, F.metal, [x, foot, z], [x * m, h, z * m], w * 0.164, d * 0.168)
        lod(1, () => {
          tube(steel, [x * 0.738, foot, z * 1.13], [x * 0.738 * m, h, z * 1.13 * m], 19)
          beam(silver, F.metal, [x * 1.215, foot, z], [x * 1.215 * m, h, z * m], 9, d * 0.092)
          box(accent, F.shell, x, foot + 26, z, w * 0.178, 41, d * 0.199)
        })
        lod(2, () => {
          for (let j = 1; j <= 7; j++) {
            const t = j / 8,
              f = 1 - (1 - m) * t
            box(steel, F.metal, x * f, foot + span * t, z * f, w * 0.18, 9, d * 0.19)
          }
        })
      }
      if (flag)
        box(
          colors[1],
          F.ident,
          0,
          foot + span * 0.669,
          a * d * 0.474,
          w * 0.594,
          Math.min(w * 0.283, span * 0.23),
          12,
          a < 0 ? Math.PI : 0,
        )
    }
    box(black, F.grate, 0, h - 13, 0, w * (lean ? 0.742 : 0.96), 33, d * (lean ? 0.74 : 0.96))
    if (flag) mast(w * 0.284, h, 0, 174)
  }

  function tower(y, r, h, n = 18) {
    drum(black, F.grate, 0, y, 0, r * 2, h * 0.911)
    for (const a of both) {
      drum(steel, F.metal, 0, y + h * 0.438 * a, 0, 2.035 * r, h * 0.125)
      lod(1, () => drum(silver, F.metal, 0, y + h * 0.291 * a, 0, 2.014 * r, h * 0.042))
    }
    lod(1, () =>
      around(n, r, y, (j) => {
        const w = (5.26 * r) / n
        if (j % 3 === 0) rooms(0, 0, 0, w, h * 0.46, 18)
        else box(shade, F.shell, 0, 0, 0, w, h * 0.691, 17)
        glow(j % 5 === 0 ? amber : white, -w * 0.31, -h * 0.302, 10, 14, 3.2, 3.1, 1.56)
        box(steel, F.metal, -w * 0.557, 0, 6, 8, h * 0.88, 18)
      }),
    )
  }

  // The small crane has a counterweight, travel carriage and hanging
  // service cage. Wrecks keep the foot and an incomplete, drooping jib.
  function crane(x, y, z, angle, size) {
    const h = 0.58 * size
    group(x, y, z, angle, 0, 0, () => {
      drum(shade, F.metal, 0, 0, 0, size * 0.23, size * 0.12, 'facet')
      for (const a of both)
        beam(accent, F.shell, [a * size * 0.075, 0, 0], [0, h, 0], size * 0.036, size * 0.088)
      group(0, h * 0.641, 0, 0, wreck ? -0.58 : 0.056, 0, () => {
        box(black, F.well, -size * 0.229, 0, 0, 0.19 * size, 0.14 * size, 0.179 * size)
        box(accent, F.metal, 0.312 * size, 0, 0, size * 1.13, size * 0.059, size * 0.068)
        tube(steel, [0, h * 0.321, 0], [size * 0.854, 0, 0], size * 0.009)
        rooms(0, -size * 0.033, 0, 0.14 * size, 0.085 * size, 0.164 * size)
        if (!wreck) {
          for (const a of both)
            box(steel, F.metal, 0.704 * size, a * h * 0.026, 0, 0.164 * size, size * 0.025, 0.053 * size)
          tube(black, [size * 0.719, 0, 0], [size * 0.719, -h * 0.49, 0], size * 0.007)
          box(accent, F.shell, size * 0.719, -h * 0.49, 0, 0.07 * size, size * 0.04, size * 0.043)
        }
        glow(0xff4617, 0.86 * size, 0.07 * size, 0, 4, 4, 4, 3, true)
      })
    })
  }

  function tornDeck(x, y, z, w, d, sign) {
    // The former machinery deck has slumped around the old bearing.
    // Leave the service lift hanging on its last pair of cables.
    const width = Math.min(0.82 * w, 522)
    group(x, y, z, sign > 0 ? 0.31 : -2.71, 0, 0, () => {
      drum(black, F.well, 0, 0, 0, 0.83 * width, 0.09 * width, 'facet')
      around(19, width * 0.37, 0, (i) => {
        const reach = (0.23 + 0.58 * rng()) * width
        if (i % 6 === 0 || i % 7 === 0) return
        const side = (rng() - 0.5) * width * 0.268
        const bend = (rng() - 0.26) * 0.21 * width
        const crest = [side, reach, bend]
        beam(i % 3 ? steel : 0x824029, F.metal, [0, -22, 0], crest, 13, 16)
        if (i % 4 === 0) {
          const top = [side + 13, reach + width * (0.12 + 0.31 * rng()), bend + width * 0.089]
          beam(black, F.metal, crest, top, 6)
          beam(silver, F.metal, [0, reach * 0.56, 0], top, 3)
        }
        for (let n = 0; n < 3; n++) {
          if (rng() < 0.38) continue
          const t = (n + 0.13) / 3
          box(
            n === 0 ? shade : steel,
            F.shell,
            side * t,
            reach * t,
            bend * t,
            width * 0.105,
            reach * 0.32,
            11,
            (rng() - 0.5) * 0.61,
            rng() * 0.48,
          )
        }
      })
      const edge = Math.min(d, width) * 0.442
      const twist = sign * 0.16
      beam(shade, F.metal, [-width * 0.39, 24, 0], [width * 0.16, width * 0.45, edge * 0.54], 35, 24)
      beam(
        steel,
        F.metal,
        [width * 0.16, width * 0.45, edge * 0.54],
        [width * 0.39, 0.21 * width, edge],
        27,
        24,
      )
      for (const a of both) {
        const u = width * (0.318 + a * 0.047)
        tube(black, [u, width * (0.282 - a * 0.051), edge], [u, 16, edge], 3.5)
      }
      box(0x7d3c24, F.enamel, width * 0.318, 18, edge, width * 0.129, width * 0.081, 31, 0, twist)
    })
  }
  // The erection collar is made of removable bays with diagonals,
  // hoist guides, floodlights and two working floors. The construction
  // lift runs while the machinery it services stays cold.
  function scaffold(x, z, top, w, d, a) {
    const brace = 0xbb5d25,
      light = 0xffb960
    const courses = Math.max(4, Math.min(12, Math.ceil(top / 205))),
      gap = (top + 64) / courses
    const lamp = (col, x, y, z, w, h, d, power = 2.18) =>
      box(col, F.worklight, x, y, z, w, h, d, 0, 0, 0, power)
    for (let side = 0; side < 4; side++) {
      const width = (side % 2 ? d : w) * 1.046,
        depth = (side % 2 ? w : d) * 1.041
      group(x, 0, z, side * turn, 0, 0, () => {
        const face = depth * 0.5
        for (const sign of both) {
          const b = width * 0.478 * sign
          box(brace, F.shell, b, top * 0.532, face, 31, top + 161, 31)
          box(silver, F.metal, b, top * 0.513, face + 21, 12, top + 153, 12)
          lamp(0xff5720, b, top + 104, face, 18, 11, 17, 3.46)
        }
        const bays = Math.max(2, Math.min(5, Math.ceil(width / 212)))
        for (let i = 0; i < courses; i++) {
          const y = (i + 0.15) * gap,
            deck = i === courses - 2 || i === Math.floor(courses / 3)
          box(deck ? brace : steel, F.metal, 0, y, face, width, deck ? 42 : 16, deck ? 59 : 24)
          if (deck) {
            box(black, F.grate, 0, y + 17, face, width * 1.01, 9, 71)
            box(brace, F.shell, 0, y + 32, face + 31, width * 1.01, 5, 4)
            for (let n = -2; n <= 2; n++)
              lamp(
                n === 0 ? white : light,
                n * width * 0.198,
                y - 5,
                face + 32,
                Math.min(74, width * 0.11),
                5,
                4,
              )
          }
          for (let n = 0; n < bays; n++) {
            const pitch = (width * 0.96) / bays,
              b = -width * 0.48 + n * pitch
            const rise = (i + n) % 2 ? 0 : gap
            beam(brace, F.metal, [b, y + rise, face], [b + pitch, y + gap - rise, face], 13, 17)
            lod(1, () => {
              beam(steel, F.metal, [b, y + gap - rise, face - 4], [b + pitch, y + rise, face - 4], 7)
              box(steel, F.metal, b, y + 0.5 * gap, face, 9, gap, 10)
            })
          }
        }
        if (side !== (a > 0 ? 0 : 2)) return
        const y = (courses - 1.85) * gap
        box(steel, F.metal, 0, y + 49, face + 18, 139, 52, 67)
        lamp(0xa0dcff, 28, y + 33, face + 54, 26, 17, 14, 4.55)
        effect('weld', 28, y + 29, face + 57, 126, 262, 112, white)
        for (const b of both) tube(black, [b * 37, -26, face + 38], [b * 37, top + 91, face + 38], 6)
        const lift = (node, start, t) => {
          node.position.y = start.y + 0.369 * top * Math.sin(t * 0.106 + a)
        }
        lift.service = true
        group(0, top * 0.467, face + 44, 0, 0, 0, () =>
          spin(
            null,
            0,
            () => {
              box(black, F.grate, 0, 0, 0, 98, 51, 37)
              for (const b of both) {
                box(brace, F.shell, 0, b * 23, 0, 107, 13, 44)
                lamp(white, b * 33, 0, 21, 31, 9, 6)
              }
            },
            lift,
          ),
        )
      })
    }
  }
  function worksSite() {
    // Small auxiliary buildings stay inside the reserved footing.
    if (!building && !wreck) return
    for (const a of both) {
      const p = plan.parts
        .filter((p) => p.center[0] * a > 0 && p.center[1] - p.size[1] * 0.5 < -1000)
        .sort((l, r) => r.center[1] + r.size[1] * 0.5 - (l.center[1] + l.size[1] * 0.5))[0]
      if (!p) continue
      const [x, y, z] = p.center,
        [w, h, d] = p.size
      const top = y + h / 2
      if (building) {
        crane(x, top, z, a > 0 ? 0 : Math.PI, Math.min(628, w * 1.178))
        scaffold(x, z, top, w, d, a)
      } else {
        // Snapped lifting booms, bent antennae and dead service lines.
        tornDeck(x, top, z, w, d, a)
        crane(x, top, z, a, Math.min(238, w * 0.518))
        for (let j = 0; j < 13; j++) {
          const b = x + (rng() - 0.5) * w * 0.5
          beam(steel, F.metal, [b, top, z], [b + 64 * rng(), top + 169 * rng(), z + 17], 6)
        }
      }
    }
  }
  return { rooms, trellis, bridge, pier, foundation, tower, crane, mast, worksSite }
}
