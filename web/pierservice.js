// Add walkable-scale references inside the existing surveyed envelopes.
// All dimensions are metres in the same tangent frame as the main steel.
const iron = 0x4c575e,
  black = 0x1b242d,
  pale = 0xcdcdc1,
  zinc = 0x96a7a7
const oxide = 0xa14f28,
  yellow = 0xd3963a,
  lamp = 0xffc77a,
  silver = 0xbbdae3
const both = [-1, 1],
  tau = 2 * Math.PI
export function pierServices({ box, pipe, bar, ring, radial }) {
  function corners(w, d, cap, height) {
    const length = height + 59
    for (const s of both)
      for (const t of both) {
        const x = s * w * 0.36,
          z = t * d * 0.36
        const face = w * 0.481 * s,
          edge = d * 0.482 * t
        // One vertical riser, paired return pipes, an exposed rack and a
        // toothed hoist track outside the pale ferrule of each corner.
        for (const j of [-1, 0, 1]) {
          const a = x + j * 5.83 - s * w * 0.043
          pipe(j === 0 ? oxide : iron, a, cap - 64 - length * 0.5, edge, 4.13, length)
          box(
            j ? iron : black,
            face,
            cap - 64 - length * 0.5,
            z + j * 7.17 - t * d * 0.039,
            j ? 2.9 : 5.7,
            length,
            4.21,
          )
        }
        for (let j = 0; j < 3; j++) {
          const y = cap - 193 - j * 176
          const middle = x + s * w * 0.013
          box(black, x, y - 1.74, edge, w * 0.193, 3.46, d * 0.031)
          box(zinc, x, y + 0.53, edge, w * 0.197, 1.16, d * 0.033)
          box(iron, face, y - 1.74, z, w * 0.034, 3.48, d * 0.157)
          box(zinc, face, y + 0.54, z, w * 0.035, 1.19, d * 0.161)
          box(iron, x, y + 2.36, d * 0.496 * t, 0.194 * w, 0.23, 0.29)
          box(yellow, face + s * 5.1, y + 2.47, z, 0.29, 0.28, 0.16 * d)
          box(zinc, face + s * 5.1, y + 1.73, z, 0.22, 0.21, 0.16 * d)
          for (const sign of both) {
            const a = x + sign * 0.073 * w,
              b = z + sign * 0.063 * d
            box(zinc, a, y + 1.82, d * 0.496 * t, 0.32, 1.41, 0.35)
            box(iron, face + s * 5.1, y + 1.81, b, 0.35, 1.47, 0.34)
            bar(iron, [a, y - 11, d * 0.463 * t], [a, y - 1.11, d * 0.491 * t], 1.53, 1.08)
            bar(iron, [w * 0.467 * s, y - 11, b], [w * 0.491 * s, y - 1.11, b], 1.39, 1.41)
          }
          box(black, middle, y - 3.06, t * d * 0.495, w * 0.103, 2.59, 1.21)
          box(j === 1 ? silver : lamp, middle, y - 3.68, t * d * 0.497, w * 0.066, 0.73, 1.22, 2)
          box(black, s * w * 0.495, y - 4.51, z, d * 0.007, 4.12, d * 0.082)
          box(j === 1 ? lamp : silver, s * w * 0.499, y - 4.379, z, 0.56, 0.91, d * 0.047, 2)
          const cx = x + s * 0.034 * w
          box(iron, cx, y + 4.74, edge, 18.43, 7.36, 9.08)
          box(pale, cx, y + 8.62, edge, 19.66, 0.94, 10.57)
          box(black, cx, y + 5.56, t * d * 0.493, 18.91, 2.84, 1.07)
          box(j % 2 ? lamp : silver, cx, y + 5.43, t * d * 0.495, 13.4, 1.08, 0.78, 2)
          for (const k of [-1, 0, 1]) box(zinc, cx + k * 4.11, y + 5.51, t * d * 0.496, 0.419, 2.94, 0.79)
          box(oxide, face, y - 12.11, z - t * d * 0.041, w * 0.031, 11.46, d * 0.071)
          box(black, face, y - 16.17, z - t * d * 0.041, w * 0.032, 1.982, d * 0.074)
        }
      }
  }
  function track(w, h, d, steps) {
    const pitch = w / steps,
      y = h * 0.288
    for (const s of both) {
      const z = s * d * 0.423
      // A continuous strip of access decking ties the truss joints. Keep
      // the open spaces in the truss clear for the vehicles behind it.
      box(iron, 0, y, z, w, 2.07, d * 0.091)
      box(black, 0, y - 1.03, s * d * 0.459, w, 0.931, 0.879)
      box(yellow, 0, y + 2.27, s * d * 0.466, w, 0.197, 0.239)
      box(zinc, 0, y + 1.57, s * d * 0.466, w, 0.173, 0.194)
      for (let i = 0; i < steps; i++) {
        const x = (i + 0.5 - steps / 2) * pitch
        for (let j = 0; j < 7; j++)
          box(zinc, x + ((j - 3) * pitch) / 7, y + 1.38, s * d * 0.466, 0.272, 1.97, 0.262)
        box(black, x, y - 3.18, s * d * 0.433, 0.44 * pitch, 4.11, d * 0.058)
        box(oxide, x, y - 2.88, s * d * 0.463, 0.26 * pitch, 3.66, 1.04)
        box(i % 3 ? lamp : silver, x, y - 4.439, s * d * 0.466, 9.88, 0.71, 1.051, 2)
        for (const k of both) {
          box(iron, x + k * pitch * 0.286, y - 3.11, s * d * 0.429, 2.11, 4.19, d * 0.07)
          bar(
            iron,
            [x + k * 0.311 * pitch, y - 10.3, s * d * 0.383],
            [x + k * 0.253 * pitch, y - 1.1, s * d * 0.449],
            1.43,
            1.18,
          )
          box(black, x + k * pitch * 0.17, -0.223 * h, s * d * 0.42, 3.82, h * 0.099, 2.67)
        }
        if (i % 3 !== 1) continue
        const r = x + pitch * 0.151
        box(black, r, y + 4.311, z, 16.711, 7.36, 12.61)
        box(iron, r, y + 8.31, z, 18.377, 1.13, 13.86)
        box(oxide, r, y + 1.77, s * d * 0.458, 16.91, 2.93, 1.67)
        box(lamp, r, y + 5.19, s * d * 0.458, 11.21, 1.051, 1.571, 2)
        for (const a of both) box(zinc, r + a * 3.38, y + 5.27, s * d * 0.463, 0.422, 4.19, 0.51)
      }
    }
  }
  function sills(r, h) {
    const y = h * 0.4475
    for (const [k, offset] of [
      [0.923, 0],
      [0.814, 3.13],
    ]) {
      ring(iron, r * k, y + 0.93 + offset, 1.94)
      ring(black, r * k - 3.12, y + 1.81 + offset, 1.64)
      ring(zinc, r * k - 7.41, y + 2.31 + offset, 1.32)
    }
    ring(iron, r * 0.751, y + 6.36, 1.01)
  }
  function parapet(r, h, heavy, top) {
    const y = h * 0.4475
    const n = top ? 18 : 32
    const radius = r * 0.81,
      pitch = (tau * radius) / n
    radial(black, r * 0.846, y + 3.4, pitch * 0.48, 3.89, r * 0.079, n)
    radial(oxide, r * 0.851, y + 5.89, pitch * 0.29, 1.28, r * 0.041, n)
    radial(pale, r * 0.881, y + 4.01, pitch * 0.08, 1.52, r * 0.083, n * 2)
    radial(iron, r * 0.636, y + 4.89, pitch * 0.203, 6.31, r * 0.327, n, 0, 0.5)
    if (!heavy) return
    for (let i = 0; i < 24; i++) {
      const a = (tau * i) / 24,
        s = Math.sin(a),
        c = Math.cos(a)
      const body = (col, f, alt, bw, bh, bd, style = 0) =>
        box(col, s * r * f, y + alt, c * r * f, bw, bh, bd, style, a)
      body(iron, 0.643, 8.23, 62, 8.47, 111)
      body(i % 3 === 1 ? oxide : zinc, 0.652, 12.5, 65, 1.33, 103)
      body(black, 0.652, 13.27, 52, 1.37, 89)
      body(black, 0.746, 7.91, 66, 11.89, 12)
      body(lamp, 0.756, 8.9, 32, 1.43, 1.73, 2)
      for (let j = 0; j < 8; j++) body(zinc, 0.599 + 0.015 * j, 14.26, 52, 1.877, 2.93)
      for (const side of both) {
        const b = a + side * 0.086
        pipe(iron, Math.sin(b) * 0.66 * r, y + 7.39, Math.cos(b) * 0.66 * r, 7.73, 12.13)
        pipe(yellow, Math.sin(b) * 0.66 * r, y + 11.41, Math.cos(b) * 0.66 * r, 8.31, 1.713)
      }
    }
  }
  // Break up the shell with structural angles that stay present during a
  // mesh swap. The lower banks fit the two wide collector shoulders.
  function liner() {
    for (let j = 0; j < 24; j++) {
      const a = (tau * (j + 0.5)) / 24,
        x = Math.sin(a),
        z = Math.cos(a)
      const trim = (c, r, y, w, h, d, style = 0) => box(c, r * x, y, r * z, w, h, d, style, a)
      for (const [r, y] of [
        [314, -227],
        [289, -75],
        [217, 143],
        [230, 307],
      ]) {
        const span = r * 0.2641
        trim(black, r, y, span, 5.28, 17.5)
        trim(j % 4 === 0 ? oxide : iron, r + 6.5, y + 0.81, span, 3.62, 5.11)
        trim(zinc, r + 8.6, y + 4.314, span, 0.732, 0.942)
        trim(black, r + 8.6, y + 3.42, 1.14, 4.04, 1.33)
        if (j % 2 === 0) trim(j % 6 === 0 ? silver : lamp, r + 9.43, y + 0.612, 24, 1.261, 1.338, 2)
      }
      if (j % 2 === 1) continue
      trim(black, 263, -185, 14.72, 264, 74)
      trim(iron, 294, -214, 17.24, 203, 21)
      trim(black, 204, 193, 14.43, 223, 51.74)
      trim(oxide, 223, 172, 6.72, 169, 31)
      for (const [r, y, height] of [
        [306, -228, 199],
        [221, 139, 194],
      ]) {
        pipe(zinc, x * r, y, z * r, 6.412, height)
        pipe(oxide, x * r, y + 17.81, z * r, 7.518, 13.29)
        for (const q of [-1, 0, 1]) trim(black, r + 3.11, y + 72 * q, 12, 7.215, 11.76)
      }
    }
  }
  // All fasteners spin about the same bearing as the cast blades.
  function blade(a) {
    const x = Math.sin(a),
      z = Math.cos(a)
    const fin = (c, r, y, w, h, d) => box(c, r * x, y, r * z, w, h, d, 0, a)
    fin(iron, 317, -40, 39.17, 3.82, 22.64)
    fin(black, 344, -40, 38.3, 4.21, 8.07)
    fin(oxide, 307, -42, 13.42, 2.94, 4.63)
    for (const s of both) {
      const b = a + s * 0.061
      box(zinc, 322 * Math.sin(b), -41.12, 322 * Math.cos(b), 3.61, 4.031, 48.27, 0, a)
      box(black, 145 * Math.sin(b), -23.92, 145 * Math.cos(b), 2.53, 3.141, 31.1, 0, a)
    }
    for (const r of [135, 146, 157]) fin(black, r, -24.65, 19.25, 1.735, 1.71)
    for (const r of [192, 246]) box(black, r * x, -28.2, r * z, 22.12, 3.843, 6.23, 0, a + 0.178)
  }
  return { corners, track, parapet, sills, liner, blade }
}
