// Install the heavy orbital marshalling ring and the transfer lanes.
// Elements use their bay's own basis. Flanges, lateral cable spacing,
// stair pitch and railings stay at a human scale on the largest derricks.
import { pinSeat } from './pinseat.js'

const metal = 0x838c90,
  ash = 0xa6aaa8,
  black = 0x242c33,
  tar = 0x384045,
  soot = 0x171d21,
  grey = 0x5f6b71,
  rust = 0x97593c,
  oxide = 0xb6703a,
  light = 0xffe4be,
  spot = 0xade3ff,
  lamp = 0xfe953e
const both = [-1, 1]
// The cap and its risers used to extend through both running tracks.
// Only lower the four piers actually carrying a level span. Keep the
// server's original collision envelope and the well below water intact.
export function bridgeSeat(parts, center, height) {
  const [x, y, z] = center
  for (const {
    kind,
    center: [a, b, c],
    size: [w, h, d],
    turn,
    lean,
  } of parts) {
    if (kind !== 'span' || turn || lean || Math.abs(a - x) > w / 2 || Math.abs(c - z) > d * 0.3) continue
    const rail = b + 0.303 * h - y
    const drop = height / 2 - rail + 9
    if (drop > 0 && drop < height) return { drop, rail, width: d, offset: c - z }
  }
}

export function shipways({ box, pod, pipe, bar, flare }) {
  function run(w, h, d, kind) {
    if (kind === 'ribbon' || kind === 'cablecar') {
      const sling = kind === 'cablecar'
      const n = Math.ceil(w / (sling ? 234 : 157))
      const z = d * 0.284
      const dist = w / n
      // Clamped lines and a small central service path, seen edge-on
      // from the low approach. The inclined line has a return track.
      for (const sign of both) {
        const side = z * sign
        for (let j = 0; j < 3; j++) {
          const a = (j - 1) * h * 0.097,
            y = (sling ? 0.238 : -0.073) * h
          box(j === 2 ? ash : tar, 0, y + a, side, w, h * 0.067, d * 0.076)
        }
        box(soot, 0, -h * 0.235, side, w, h * 0.051, d * 0.096)
        box(metal, 0, -h * 0.274, side, w, h * 0.03, d * 0.089)
        if (!sling) {
          for (let k = 0; k < 4; k++) {
            const z0 = sign * d * (0.028 + 0.055 * k)
            pipe(k === 2 ? rust : grey, 0, -h * 0.294, z0, d * 0.043, w, 0, 0, Math.PI / 2)
          }
          box(black, 0, h * 0.262, side, w, h * 0.146, d * 0.186, 1)
          box(metal, 0, h * 0.339, side, w, h * 0.053, d * 0.228)
        }
      }
      if (!sling) {
        box(tar, 0, h * 0.083, 0, w, h * 0.345, d * 0.504, 1)
        box(ironTone(n), 0, h * 0.244, 0, w, h * 0.033, d * 0.525)
      }
      for (let i = 0; i < n; i++) {
        const x = (i / n - 0.5) * w
        box(grey, x, h * 0.231, 0, sling ? 9 : 17, h * 0.149, d * 0.781)
        box(i % 5 ? ash : oxide, x, h * 0.303, 0, sling ? 7 : 18, h * 0.07, d * 0.805)
        if (!sling || i % 2 === 0) {
          // The lower guides hang from the clear space between the
          // two lines. Seat the crosshead under both beams, keeping
          // the outer faces of the moving pods open to the sky.
          if (sling) {
            box(tar, x, -h * 0.059, 0, 7, h * 0.5, d * 0.095)
            box(grey, x, -h * 0.31, 0, 8, h * 0.065, d * 0.727)
            if (i % 4 === 2) {
              // Alternate the two ends of the yoke. Leave the moving
              // pods clear and keep the red lens below the running rail.
              const side = i % 8 === 2 ? 1 : -1
              const z = side * (.3635 * d + .77)
              box(0xff4122, x, -h * .31, z, 5.64, 3.74, 3.1, 2)
              flare(x, -h * .31, z + side * 1.69, 0xff4122, 42, true)
            }
          }
          for (const s of both) {
            const dz = s * z * 1.28
            if (!sling) {
              box(tar, x, 0, dz, 17, h * 0.647, d * 0.051)
              bar(ash, [x, h * 0.257, dz], [x + dist, -h * 0.227, dz], 6, 8)
            }
            if (i % 4 === 0) {
              box(s === 1 ? lamp : spot, x, -h * 0.318, dz, sling ? 4 : 10, 3, 6, 2)
              flare(x, -h * 0.356, dz, s === 1 ? lamp : spot, 37)
            }
          }
        }
      }
      return
    }
    if (kind === 'stays') {
      for (const sign of both) {
        bar(black, [-w / 2, 0, d * 0.414 * sign], [w / 2, 0, d * 0.414 * sign], h * 0.26)
        for (let k = 0; k < 3; k++) {
          const z = (0.045 + 0.118 * k) * d * sign
          const y = (k - 1) * 0.2 * h
          bar(k === 1 ? metal : grey, [-w / 2, y, z], [w / 2, y, z], h * 0.118)
        }
      }
      const count = Math.ceil(w / 216)
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) * w) / count - w / 2
        box(tar, x, 0, 0, 0.27 * h, 0.74 * h, d * 0.95)
        box(i % 3 ? ash : oxide, x + 1, h * 0.31, 0, 0.12 * h, 0.18 * h, d * 0.97)
        if (i % 4 === 1) flare(x + 1, h * .40 + .12, 0, lamp, 31)
      }
      return
    }
    const rim = kind === 'rimway',
      rack = kind === 'rack'
    const n = Math.ceil(w / (rim ? 215 : Math.max(58, h * 0.81)))
    const dx = w / n
    const y = h * 0.358
    // Stagger the two chords. Several narrow pipes and a suspended
    // permanent-way deck cast long, separate shadows onto each other.
    box(black, 0, -0.239 * h, 0, w, 0.101 * h, 0.71 * d)
    box(grey, 0, -0.285 * h, 0, w, 0.03 * h, 0.78 * d)
    box(ash, 0, 0.282 * h, 0, w, 0.12 * h, 0.75 * d)
    box(soot, 0, 0.366 * h, 0, w, 0.055 * h, 0.58 * d, 1)
    box(metal, 0, 0.434 * h, 0, w, 0.059 * h, 0.64 * d)
    for (const side of both) {
      const z = side * d * 0.393
      const thick = rim ? 23 : rack ? 5 : 9
      for (const sign of both) {
        box(grey, 0, y * sign, z, w, 0.089 * h, 0.092 * d)
        box(ash, 0, (y + 0.048 * h) * sign, z, w, 0.033 * h, 0.113 * d)
      }
      for (let i = 0; i < n; i++) {
        const a = (i / n - 0.5) * w,
          b = a + dx,
          u = (i % 2 ? 1 : -1) * y
        bar(i % 3 ? metal : ash, [a, u, z], [b, -u, z], thick, thick * 1.4)
        bar(tar, [a, y * 0.92, z], [a, -y * 0.95, z], thick * 0.51, thick * 1.4)
        if (i % 2 === 0) {
          box(black, b, -y, z, 6.4, 0.18 * h, d * 0.128)
          box(i % 4 === 0 ? light : spot, b, -y - 0.09 * h, z, 4, 0.026 * h, d * 0.091, 2)
        }
        bar(black, [a, -y, z], [b, -y, -z], thick * 0.55)
        if (rim) {
          box(soot, a + 0.5 * dx, 0.08 * h, z, dx * 0.64, 108, 47, 1)
          box(metal, a + 0.5 * dx, 0.27 * h, z, dx * 0.81, 24, 70)
          box(i % 3 ? ash : rust, a + 0.5 * dx, -0.112 * h, z, dx * 0.66, 12, 55)
          for (let j = -1; j <= 1; j++) {
            box(tar, a + 0.5 * dx + 36 * j, 0.107 * h, z + 35 * side, 27, 154, 23)
            box(metal, a + 0.5 * dx + 36 * j, 0.164 * h, z + 41 * side, 24, 109, 16)
          }
          flare(a, -y, z * 1.1, light, 51)
        }
      }
      for (let i = 0; i < (rim ? 5 : 3); i++) {
        const z = side * d * (0.064 + 0.054 * i),
          y = (-0.369 - (i % 2) * 0.052) * h
        pipe(i === 2 ? rust : metal, 0, y, z, 0.057 * Math.min(h, d), w, 0, 0, Math.PI / 2)
      }
      if (!rim && !rack && w < 1600) {
        box(black, 0, -0.035 * h, 0.14 * d * side, w, 0.14 * h, 0.135 * d)
        box(rust, 0, -0.11 * h, 0.168 * d * side, w, 0.029 * h, 0.139 * d)
      }
    }
  }
  function tower(w, h, d, y0, seat) {
    const drop = seat?.drop ?? 0
    const top = h * 0.5 - drop
    const height = y0 + top
    const run = height + 390
    // At the waterline, battered walls and heat exchangers. The upper
    // structure is open on all four sides, with a recessed core and a
    // constant-thickness lattice instead of a solid rectangular tower.
    pod(tar, 0, -drop / 2, 0, w * 0.36, h - drop, d * 0.38)
    pod(grey, 0, top - height - 100, 0, w * 0.918, 428, d * 0.91)
    const levels = Math.max(2, Math.ceil(run / 124))
    const pitch = run / levels
    const classID = Math.abs(Math.floor(y0 * 3.17))
    for (const side of both) {
      box(ironTone(classID), 0, top - run * 0.5, d * 0.177 * side, w * 0.22, run, 0.072 * d)
      for (const sign of both) {
        const x = w * 0.318 * sign,
          z = d * 0.313 * side
        const lean = 0.09
        const a = [x, top - run, z],
          b = [x * (1 - lean), top - 58, z * (1 - lean)]
        bar(tar, a, b, w * 0.18, d * 0.135)
        bar(
          metal,
          [x * 1.146, top - run, z],
          [x * (1.14 - lean), top - 52, z * (1 - lean)],
          w * 0.052,
          d * 0.19,
        )
        bar(
          ash,
          [x, top - run, z * 1.19],
          [x * (1 - lean), top - 63, z * (1.19 - lean)],
          w * 0.095,
          d * 0.047,
        )
        for (let j = 0; j < levels; j++) {
          const u = top - (j + 1) * pitch
          const radius = 1 - (1 - j / levels) * lean
          let x0 = x * radius,
            z0 = z * radius
          bar(j % 2 ? ash : grey, [x0, u, z0], [-x0, u + pitch, z0], 5)
          if (side === 1) bar(black, [x0, u, z0], [x0, u + pitch, -z0], 4)
          if (j % 2) box(j % 3 ? metal : rust, x0, u, z0, w * 0.201, pitch * 0.21, d * 0.212)
        }
      }
    }
    for (let j = 0; j < levels; j++) {
      const y = top - pitch * (j + 0.19)
      const span = 0.774 + (0.197 * j) / levels
      const beam = (j + classID) % 3 === 0
      pod(black, 0, y, 0, w * span, pitch * 0.123, d * span, 1)
      box(beam ? ash : metal, 0, y - 0.078 * pitch, 0, span * w, pitch * 0.032, span * d)
      for (const s of both) {
        if ((j + classID) % 3 === 1) {
          box(soot, s * 0.249 * w, y - 0.184 * pitch, 0.15 * d, 0.342 * w, pitch * 0.214, d * 0.352, 1)
          box(grey, s * 0.248 * w, y - 0.299 * pitch, 0.152 * d, 0.369 * w, 0.04 * pitch, d * 0.371)
          box(
            s < 0 ? oxide : metal,
            s * 0.248 * w,
            y - 0.281 * pitch,
            0.348 * d,
            0.339 * w,
            pitch * 0.045,
            d * 0.032,
          )
        }
        if (beam || j === 0) {
          box(black, s * w * 0.31, y, d * span * 0.49, w * 0.126, 24, d * 0.041)
          box(j % 2 ? light : spot, s * w * 0.31, y - 6, d * span * 0.51, 15, 2.5, 4, 2)
          flare(s * w * 0.31, y - 8, d * span * 0.52, light, 40)
        }
      }
    }
    // Tie both pin ends to the load columns with a transverse shaft.
    // The castings can stream out on a distant pass, leaving the sleeve.
    const { drop: below, recess, scale } = pinSeat('abutment', w, d)
    const section = top - below
    pipe(tar, 0, section, 0, 81 * scale, w - 2 * recess, 0, 0, Math.PI / 2)
    for (const side of both) {
      const x = side * (w / 2 - recess)
      box(soot, x - side * 27, section, 0, 53, 175 * scale, 161 * scale)
      pipe(ironTone(classID), x - side * 9, section, 0, 113 * scale, 26, 0, 0, Math.PI / 2)
    }
    box(soot, 0, top - 42, 0, w * 0.783, 65, d * 0.78, 1)
    box(metal, 0, top - 12, 0, w * 0.833, 12, d * 0.811)
    box(ash, 0, top - 3, 0, w * 0.751, 5, d * 0.718)
    if (seat) {
      // The canopy has 4.5 metres of clearance above the highest ore.
      const { rail, width, offset } = seat
      box(tar, 0, rail + 28.3, offset, w * 0.674, 4.6, width * 0.607, 1)
      box(metal, 0, rail + 31.1, offset, w * 0.709, 1.257, width * 0.622)
      for (const s of both)
        for (const end of both) {
          box(grey, end * w * 0.307, rail + 8, offset + s * (width * 0.194 + 15.7), 8.41, 37.91, 5.17)
          box(
            end === s ? spot : lamp,
            end * w * 0.326,
            rail + 25.431,
            offset + s * width * 0.194,
            2.33,
            1.42,
            17.12,
            2,
          )
        }
    }
  }
  function ironTone(k) {
    return [ash, rust, grey, metal, black][k % 5]
  }
  return { run, tower }
}
