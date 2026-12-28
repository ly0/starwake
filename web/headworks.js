// The heads of the radial tension piers and the refining district behind
// them. Modules are in metres in the terminal part's own frame. A riser
// is a mostly hollow cluster of narrow stems, not a stack of floors.
import { anchorLevel, crossheadLevel, pinSeat } from './pinseat.js'
const iron = 0x586066,
  zinc = 0x979e9e,
  buff = 0xc4c1b6,
  tar = 0x303941,
  dark = 0x1a232b
const rust = 0x904932,
  ochre = 0xb27340,
  warm = 0xffb25f,
  ice = 0xc9eeff
const sides = [-1, 1],
  tau = Math.PI * 2

export function headworks({ box, bar, pipe, pod, put, flare }) {
  function riser(x, y, z, width, height, turn, choice) {
    const r = width * 0.5
    const base = y - height
    // Upper two stages have different taper angles, a conical reducer
    // and a void under the cap ring. Wide return pipes step down into
    // the annulus at their own elevations.
    const split = base + height * (0.52 + 0.041 * (choice % 5))
    const crown = 0.44 + 0.029 * (choice % 4)
    const collar = split + height * 0.078
    const sleeve = (shape, c, a, b, R, style = 0) =>
      put(shape, c, x, (a + b) * 0.5, z, width * R, b - a, width * R, style, turn)
    sleeve('skirt', iron, base, base + height * 0.26, 0.807)
    sleeve('drum', choice % 3 ? zinc : iron, base + height * 0.248, split, 0.603)
    sleeve('funnel', tar, split - height * 0.058, split, 0.724)
    sleeve('skirt', dark, split, collar, 0.72, 1)
    sleeve('drum', iron, collar - 6, y - 18, crown)
    sleeve('skirt', choice % 3 ? buff : rust, y - height * 0.13, y - 10, crown * 1.091)
    sleeve('drum', tar, y - 19, y, crown * 0.961)
    sleeve('drum', dark, y - 0.2, y + 0.2, crown * 0.842)
    const n = (choice % 3) + 5
    for (let j = 0; j < n; j++) {
      const a = (j * tau) / n + turn,
        dx = Math.sin(a) * r,
        dz = Math.cos(a) * r
      const top = split + height * (0.1 + ((choice + j * 11) % 7) * 0.032)
      const lo = base + height * 0.021
      const colour = (choice + j) % 5 ? iron : rust
      bar(
        colour,
        [x + dx * 0.79, lo, z + dz * 0.79],
        [x + dx * 0.688, split, z + dz * 0.688],
        r * 0.245,
        r * 0.191,
        'duct',
      )
      const neck = split + height * 0.072
      bar(
        zinc,
        [x + dx * 0.688, split, z + dz * 0.688],
        [x + dx * 0.363, neck, z + dz * 0.363],
        r * 0.208,
        r * 0.208,
        'duct',
      )
      pipe(j % 4 ? zinc : ochre, x + dx * 0.363, (neck + top) * 0.5, z + dz * 0.363, r * 0.151, top - neck)
      bar(
        tar,
        [x + dx * 0.363, top, z + dz * 0.363],
        [x + dx * 0.219, top + 9, z + dz * 0.219],
        r * 0.164,
        r * 0.164,
        'duct',
      )
      if (j % 2 === 0) {
        const yy = (base + split) * 0.5
        bar(tar, [x + dx * 0.528, yy, z + dz * 0.528], [x + dx * 0.448, y - 19, z + dz * 0.448], r * 0.087)
        box(dark, x + dx * 0.419, top, z + dz * 0.419, r * 0.296, 32, r * 0.221, 1, a)
        box(warm, x + dx * 0.525, top - 8, z + dz * 0.525, r * 0.179, 2, 2, 2, a)
        flare(x + dx * 0.459, y, z + dz * 0.459, warm, 34)
      }
    }
    for (let j = 0; j < 6; j++) {
      const yy = base + height * [0.153, 0.236, 0.399, 0.474, 0.705, 0.871][j]
      const R = yy < split ? 0.796 : Math.max(crown, 0.55)
      sleeve('drum', tar, yy - 12, yy + 11, R, 1)
      sleeve('drum', j % 3 ? zinc : ochre, yy + 5, yy + 10, R * 1.117)
    }
  }
  function plant(w, h, d, kind, cell, datum) {
    const top = h * 0.5,
      level = -cell.y - datum
    const span = top - level
    const seed = Math.round(Math.abs(cell.x * 1.76 + cell.z * 0.751))
    const s = seed % 2 ? 1 : -1
    const head = kind === 'anchor'
    const offshore = kind === 'gantry'
    // Concrete fender, splayed seawall, protected machine floors.
    const deck = level + Math.min(span * 0.32, 299 + (seed % 3) * 32)
    const radius = Math.min(w, d)
    pod(tar, 0, (level - top) * 0.5, 0, w * 0.79, top + level + 39, d * 0.76)
    pod(iron, 0, level - 31, 0, w * 0.94, 207, d * 0.965)
    pod(tar, 0, (level + deck) * 0.5, 0, w * 0.816, deck - level, d * 0.866, 1)
    pod(zinc, 0, deck - 11, 0, w * 0.812, 22, d * 0.912)
    for (const sign of sides) {
      for (let i = 0; i < 9; i++) {
        const x = (i - 4) * w * 0.082
        const z = d * 0.431 * sign
        const y = deck - (i % 2 ? 27 : 49)
        bar(i % 3 ? iron : zinc, [x, level + 25, z * 1.055], [x, y, z * 0.9], w * 0.045, d * 0.043)
        box(ochre, x, level + 52, z * 1.041, w * 0.048, 17, d * 0.048)
        box(dark, x, deck - 47, z * 0.99, w * 0.047, 33, d * 0.022, 1)
        if (i % 4 == 1) flare(x, y, z * 1.01, ice, 36)
      }
    }
    const rise = top - deck
    if (offshore || head) {
      // An exposed lift has to be supported even when a distant viewer
      // hasn't loaded the machined fittings. Mount the clevis on a
      // transverse axle, with a pair of guided service cages on each face.
      const pin = pinSeat(kind, w, d)
      const y = head ? anchorLevel - cell.y : top - pin.drop
      const height = Math.min(span - 42, (head ? 5 : 3) * 306)
      const start = top - height
      pipe(tar, 0, y, 0, 83, (head ? d : w) - 49, 0, 0, head ? 0 : Math.PI / 2, head ? Math.PI / 2 : 0)
      for (const s of sides) {
        const x = s * (w * 0.5 - 49)
        if (head) {
          const axial = s * (d * 0.5 - 55)
          pod(tar, 0, y, axial, 173, 183, 68)
          pod(iron, 0, y + 81, axial, 168, 23, 71)
          pipe(iron, 0, y, axial, 106, 77, 0, 0, 0, Math.PI / 2)
        } else {
          pod(tar, x, y, 0, 56, 173, 148)
          pod(iron, x, y + 76, 0, 64, 25, 155)
          pipe(iron, x, y, 0, 106, 66, 0, 0, Math.PI / 2)
        }
        for (const t of sides) {
          const a = [s * w * 0.206, start, t * d * 0.115]
          const b = [x, y, t * 46]
          bar(tar, a, b, 42, 34)
          const q = t * d * pin.duct
          const z = s * (0.5 * d - 38)
          const h = top - height * 0.5 - 6
          box(tar, x, h, q, 43, height, w * 0.109, 1)
          box(iron, s * (w * 0.5 - 27), h, q, 13, height, w * 0.081)
          box(iron, t * w * 0.289, h, z, w * 0.115, height, 28)
          for (let j = 0; j < (head ? 4 : 3); j++) {
            const yy = y + ((start + 37 - y) * j) / (head ? 3 : 2)
            box(zinc, x * 0.643, yy, q, Math.abs(x) * 0.745, 22, 29)
            box(iron, t * w * 0.289, yy + 13, z * 0.687, 34, 14, Math.abs(z) * 0.699)
          }
          bar(iron, b, [x, y - 12, q], 24, 42)
          bar(tar, [t * w * 0.289, y, z], [t * w * 0.289, y, 0], 36, 44)
        }
        if (head) flare(0, y + 96, s * (d * 0.5 - 47), warm, 37)
        else flare(x, y + 96, 0, warm, 37)
      }
    }
    if (!head) {
      // Asymmetry is intentional. Each caisson serves both a pressure
      // column and an off-centre bank of smaller separation vessels.
      const shoulder = deck + rise * (0.133 + 0.052 * (seed % 4))
      pod(dark, 0, (deck + shoulder) * 0.5, 0, w * 0.74, shoulder - deck, d * 0.61, 1)
      pod(iron, 0, shoulder - 33, 0, w * 0.765, 59, d * 0.722)
      pod(zinc, 0, shoulder, 0, w * 0.77, 18, d * 0.73)
      const R = seed % 4 === 2 ? 0.415 : 0.503
      riser(-s * w * 0.169, top, -d * 0.083, radius * R, top - shoulder + 0.9, seed, seed)
      const height = rise * (0.215 + 0.073 * (seed % 5))
      for (let i = 0; i < 3; i++) {
        const x = w * 0.241 * s,
          z = (i - 1) * d * 0.239
        const H = height * (1 + ((seed + i * 5) % 4) * 0.123)
        const rr = radius * (0.137 + 0.016 * (i % 2))
        pipe(i === 1 ? iron : zinc, x, shoulder + H * 0.5, z, rr, H)
        pipe(tar, x, shoulder + H * 0.822, z, rr * 1.252, 23, 1)
        pipe(rust, x, shoulder + H - 43, z, rr * 1.005, 22)
        pipe(dark, x, shoulder + H, z, rr * 0.978, 6)
        for (const a of sides) {
          pipe(
            a === s ? zinc : iron,
            x + a * rr * 0.484,
            shoulder + H * 0.48,
            z + rr * 0.23,
            rr * 0.19,
            H * 0.942,
          )
          box(tar, x + a * rr * 0.32, shoulder + H * 0.43, z + rr * 0.448, rr * 0.38, 18, rr * 0.27, 1)
        }
        flare(x, shoulder + H + 2, z, ice, 51)
        if (i === 0 || i === 2) {
          const b = [-s * w * 0.169, shoulder + H * 0.847, z * 0.3]
          bar(tar, [x, shoulder + H * 0.827, z], b, 25, 45)
          bar(rust, [x, shoulder + H * 0.827 + 17, z], [b[0], b[1] + 17, b[2]], 9, 21)
        }
      }
      const px = -s * w * 0.188
      const upper = shoulder + (top - shoulder) * (0.536 + 0.072 * (seed % 4))
      for (let i = 0; i < 4; i++) {
        const H = (upper - shoulder) * (0.806 + 0.093 * ((i * 5 + seed) % 4))
        const x = px + (i - 1.5) * w * 0.074
        pipe(i % 2 ? zinc : iron, x, shoulder + H * 0.5, d * 0.267, w * 0.053, H)
        pipe(rust, x, shoulder + H - 42, d * 0.267, w * 0.056, 21)
        pipe(tar, x, shoulder + H - 9, d * 0.267, w * 0.061, 18)
      }
      if (offshore) {
        const support = top - 204
        for (let j = 0; j < 4; j++) {
          let y = deck + (support - deck) * (j + 0.315) * 0.25
          pod(dark, -w * 0.07 * s, y, -d * 0.041, w * (0.695 - j * 0.046), 32, d * 0.581, 1)
          pod(zinc, -w * 0.07 * s, y - 19, -d * 0.041, w * (0.704 - j * 0.046), 7, d * 0.587)
          flare(-s * w * 0.347, y, d * 0.051, ice, 47)
        }
      }
      return
    }

    // Ring anchor. The rail load follows two long shear webs instead
    // of a tower of independent storeys. The rakes meet at the crosshead.
    const shoe = crossheadLevel - cell.y
    const stem = shoe - deck
    const foot = deck + stem * 0.152
    const elbows = deck + stem * (0.55 + 0.029 * (seed % 5))
    const waist = deck + stem * 0.82
    put('skirt', iron, 0, (foot + deck) * 0.5, 0, w * 0.733, foot - deck, d * 0.767)
    put('skirt', tar, 0, (elbows + foot) * 0.5, 0, w * 0.401, elbows - foot, d * 0.482, 1)
    put('drum', iron, 0, (waist + elbows) * 0.5, 0, w * 0.289, waist - elbows, d * 0.303)
    put('funnel', tar, 0, (shoe + waist) * 0.5, 0, w * 0.471, shoe - waist, d * 0.485, 1)
    const stations = [
      [0.421, deck],
      [0.372, foot],
      [0.245, elbows],
      [0.251, waist],
      [0.33, shoe],
    ]
    for (const sx of sides)
      for (const sz of sides) {
        for (let i = 0; i < stations.length - 1; i++) {
          const [u, a] = stations[i],
            [v, b] = stations[i + 1]
          const x = sx * w,
            z = sz * d
          const point = (q, y, t = 0, r = 0) => [(q + t) * x, y, (q * 0.87 + r) * z]
          bar(tar, point(u, a), point(v, b), w * 0.117, d * 0.144)
          bar(zinc, point(u, a, 0.051), point(v, b, 0.051), w * 0.033, d * 0.163)
          bar(
            i === 1 && sx === s ? rust : iron,
            point(u, a, 0, 0.07),
            point(v, b, 0, 0.07),
            w * 0.112,
            d * 0.041,
          )
          const n = Math.ceil((b - a) / 402)
          for (let j = 0; j < n; j++) {
            const t = j / n,
              dt = 1 / n
            const p = point(u + (v - u) * t, a + (b - a) * t)
            const q = point(u + (v - u) * (t + dt), a + (b - a) * (t + dt))
            if ((j % 2 === 0) === sx > 0) bar(zinc, p, [-q[0], q[1], q[2]], 21, 30)
            if ((j % 2 === 1) === sz > 0) bar(iron, p, [q[0], q[1], -q[2]], 24, 27)
            if (j % 2 === 0) {
              box(iron, p[0], p[1] + 24, p[2], w * 0.139, 56, d * 0.162)
              box(rust, p[0], p[1] + 53, p[2], w * 0.143, 7, d * 0.165)
            }
          }
          for (let k = 0; k < 2; k++) {
            const off = 0.042 * k - 0.171
            bar(
              k ? iron : ochre,
              point(u, a, off, 0.013),
              point(v, b, off, 0.013),
              k ? 26 : 18,
              k ? 26 : 18,
              'duct',
            )
          }
        }
        for (const [u, y] of stations.slice(1)) {
          const q = sx * w * u,
            r = sz * d * u * 0.87
          pod(iron, q, y, r, w * 0.15, 132, d * 0.18)
          box(dark, q, y + 14, r, w * 0.153, 36, d * 0.193, 1)
          box(ice, q, y + 7, r + sz * d * 0.099, w * 0.066, 3, 4, 2)
          flare(q, y + 7, r + sz * d * 0.103, ice, 75)
          // Steady red obstruction lights on the two high collars.
          // Sit the lens in the outboard end of the existing housing.
          if (y === elbows || y === waist) {
            const x = q + sx * (.0765 * w + .83)
            const z = r + sz * .064 * d
            box(0xff4122, x, y + 17, z, 4, 4.61, 6.77, 2)
            flare(x + sx * 2.12, y + 17, z, 0xff4122, 48, true)
          }
        }
      }
    for (const [u, y] of stations.slice(1)) {
      const v = 2 * u + 0.143
      pod(iron, 0, y, 0, w * v, 98, d * (v - 0.031))
      pod(dark, 0, y + 47, 0, w * v * 0.99, 43, d * (v - 0.04), 1)
      pod(zinc, 0, y + 74, 0, w * v, 17, d * (v - 0.028))
      pod(ochre, 0, y - 52, 0, w * v * 0.99, 12, d * (v - 0.037))
    }
    const yard = (s > 0 ? elbows : waist) - 113
    pod(tar, s * 0.22 * w, yard, 0, w * 0.43, 221, d * 0.642, 1)
    pod(zinc, s * 0.22 * w, yard + 102, 0, w * 0.454, 27, d * 0.685)
    for (let i = -2; i <= 2; i++) {
      const z = d * 0.103 * i
      const x = s * 0.38 * w
      const H = (0.086 + ((seed + i + 5) % 3) * 0.031) * stem
      bar(iron, [x, yard - 87, z], [x * 0.43, yard - H, z], 39, 42)
      box(i === 1 ? rust : zinc, x, yard + 87, z, 54, 63, 38)
    }
    const delta = top - shoe - 78
    for (let j = 0; j < 3; j++) {
      const x = (j - 1) * 0.223 * w
      const h = delta * (j === 1 ? 0.922 : 0.46 + j * 0.127)
      pod(j === 1 ? iron : zinc, x, shoe + 78 + h * 0.5, 0, w * 0.159, h, d * 0.327)
      pod(rust, x, shoe + 53 + h, 0, w * 0.177, 16, d * 0.339)
      for (const z of sides) {
        pipe(tar, x, shoe + 78 + h * 0.5, d * 0.142 * z, w * 0.069, h)
        flare(x, shoe + 84 + h, d * 0.142 * z, warm, 92)
      }
    }
  }

  // A strip of workshops on a common breakwater. Vary the width and roof
  // elevation by bay. Ventilation sheds and racks break the waterline at
  // the same physical scale as the service craft, including at a distance.
  function quay(w, h, d, cell, datum) {
    const top = h / 2
    const seed = Math.floor(Math.abs(3 * cell.x + cell.z * 0.476))
    let noise = seed
    const rand = () => (noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0) / 4294967296
    const water = -cell.y - datum
    const deck = Math.min(top - 64, water + 128 + rand() * 99)
    const floor = deck - water
    const margin = Math.min(12, w * 0.01)
    pod(tar, 0, (deck - top) / 2, 0, w * 0.917, deck + top, d * 0.917)
    pod(iron, 0, water + 31, 0, w * 0.95, 91, d * 0.95)
    pod(dark, 0, deck - 28, 0, w * 0.945, 31, d * 0.945, 1)
    pod(zinc, 0, deck - 9, 0, w * 0.957, 14, d * 0.958)
    pod(iron, 0, deck - 1, 0, w * 0.924, 7, d * 0.924)
    const along = Math.max(3, Math.min(8, Math.round(w / 137)))
    const across = Math.max(2, Math.min(4, Math.round(d / 244)))
    const span = (w * 0.784) / along
    const depth = (d * 0.763) / across
    const max = top - deck
    for (let i = 0; i < along; i++) {
      const x = span * (i - (along - 1) * 0.5)
      for (const sign of sides) {
        const z = d * 0.461 * sign
        const col = (i + seed) % 3 ? iron : zinc
        box(col, x, deck - floor * 0.5, z, span * 0.143, floor, margin * 2.5)
        box(tar, x, deck - floor * 0.273, z, span * 0.19, 24, margin * 2.8)
        box(i % 3 ? ochre : zinc, x, deck - 18, z, span * 0.208, 8, margin * 3.12)
        box(warm, x, deck - 12, z, span * 0.083, 3, margin * 3.33, 2)
      }
      for (let j = 0; j < across; j++) {
        const z = depth * (j - (across - 1) * 0.5)
        const kind = (i * 11 + j * 7 + seed) % 7
        const H = max * (i === seed % along && j === 0 ? 0.84 : 0.12 + 0.534 * rand())
        const y = deck + H
        const width = span * (0.48 + rand() * 0.431),
          length = depth * (0.65 + rand() * 0.29)
        const centre = x + span * 0.096 * (rand() - 0.5)
        if (kind === 0 || kind === 1) {
          const r = Math.min(width, length * 0.517)
          for (const sign of sides) {
            const u = z + sign * r * 0.481
            pipe(kind === 0 ? iron : buff, x, deck + H * 0.5, u, r * 0.939, H)
            pipe(tar, x, y - 8, u, r * 0.973, 10, 1)
            pipe(zinc, x, y, u, r, 7)
            pipe(rust, x, y - H * 0.39, u, r * 0.952, 6)
          }
          continue
        }
        const colour = [iron, buff, tar, zinc, rust, iron, zinc][kind]
        box(colour, centre, deck + H * 0.5, z, width, H, length, 1)
        box(dark, centre, y - 5, z, width * 1.057, 11, length * 1.048, 1)
        box(kind % 2 ? zinc : iron, centre, y + 2, z, width * 1.098, 5, length * 1.076)
        if (kind === 3 || kind === 5) {
          for (let k = 0; k < 3; k++) {
            const t = width * (k - 1) * 0.254
            box(k % 2 ? iron : tar, centre + t, y + 5, z, width * 0.189, 4, length * 0.85)
          }
          if (kind === 3) flare(centre, y + 12, z, ice, 23)
        } else if (kind === 4) {
          const stack = top - y - 8
          pipe(tar, centre, y + stack * 0.5, z, 16, stack)
          pipe(ochre, centre, top - 16, z, 17, 12)
          flare(centre, top - 8, z, warm, 24)
        } else {
          const f = Math.min(42, max * 0.14)
          box(tar, centre, y + f * 0.45, z, width * 0.693, f, length * 0.36, 1)
          box(iron, centre, y + f, z, width * 0.76, 5, length * 0.371)
        }
      }
    }
    // Twin main pipes leave the saw-tooth roofs open to inspection.
    for (const sign of sides) {
      const x = sign * 0.409 * w
      box(tar, x, deck + 7, 0, 19, 14, d * 0.718)
      pipe(rust, x, deck + 18, 0, 13, d * 0.745, 0, 0, 0, Math.PI * 0.5)
      pipe(zinc, x + 11, deck + 15, 0, 7, d * 0.738, 0, 0, 0, Math.PI * 0.5)
    }
  }
  return { plant, quay }
}
