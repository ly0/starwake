// About 20 metres across. The ladder pitch, the rail height and the door
// recess are common to all eight plots. Keep the base silhouette readable
// from altitude and place these parts at the tail of the instance batches.
export function fitOut(kind, { box, pipe, lamp, rail, bar, badge }) {
  const black = 0x1b2429,
    slate = 0x374751,
    tin = 0x80939c,
    lime = 0xbebca7
  const ochre = 0xcf832f,
    rust = 0x883720,
    brass = 0x886849,
    white = 0xd8d5c7
  const amber = 0xffd492,
    milk = 0xc5dfe8
  const half = Math.PI / 2,
    tau = 2 * Math.PI
  function ladder(x, z, from, to) {
    for (const d of [-0.32, 0.32]) {
      box(tin, x + d, (from + to) / 2, z, 0.058, to - from, 0.071)
      for (let y = from + 0.35; y < to - 0.33; y += 1.67) box(slate, x + d, y, z - 0.14, 0.067, 0.112, 0.35)
    }
    for (let y = from + 0.11; y < to; y += 0.284) box(tin, x, y, z, 0.62, 0.041, 0.072)
    for (let y = from + 2.38; y < to - 0.16; y += 1.07) {
      box(ochre, x, y, z + 0.69, 0.94, 0.046, 0.047)
      for (const d of [-0.46, 0.46]) box(ochre, x + d, y, z + 0.27, 0.045, 0.046, 0.88)
    }
    if (to - from > 2.92)
      for (const d of [-0.46, 0, 0.46])
        box(slate, x + d, (from + to + 2.38) / 2, z + 0.68, 0.038, to - from - 2.38, 0.041)
  }
  function motor(x, y, z, r = 1) {
    const w = 2.27 * r
    box(slate, x, y + 0.11, z, w + 0.28, 0.22, w + 0.11)
    box(tin, x, y + 0.44, z, w, 0.51, w)
    for (let j = 0; j < 4; j++) box(black, x, y + 0.288 + j * 0.107, z + w * 0.5, w - 0.28, 0.069, 0.085)
    pipe(black, x, y + 0.73, z, r, 0.17)
    pipe(slate, x, y + 0.815, z, r * 0.29, 0.08)
    for (let i = 0; i < 6; i++) {
      const a = (tau * i) / 6
      box(
        tin,
        x + r * 0.53 * Math.sin(a),
        y + 0.831,
        z + r * 0.53 * Math.cos(a),
        r * 0.286,
        0.05,
        r * 0.72,
        0.049,
        a,
        0.16,
      )
    }
    for (let i = -4; i <= 4; i++) {
      const d = i * 0.215
      box(slate, x + d * r, y + 0.884, z, 0.036, 0.039, 2 * r * Math.sqrt(1 - d * d))
    }
    box(lime, x, y + 0.91, z, 2 * r, 0.06, 0.043)
  }
  function stack(x, y, z, r) {
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8,
        u = Math.sin(a),
        v = Math.cos(a)
      box(slate, x + (r + 0.14) * u, y + 0.77, z + (r + 0.14) * v, 0.135, 1.39, 0.31, 0, a)
      box(tin, x + (r + 0.24) * u, y + 0.28, z + (r + 0.24) * v, 0.194, 0.21, 0.32, 0, a)
      box(brass, x + (r + 0.07) * u, y + 5.36, z + (r + 0.07) * v, 0.095, 1.28, 0.08, 0, a)
    }
    for (const h of [1.5, 3.61, 4.15, 5.09, 6.89]) pipe(slate, x, y + h, z, r + 0.076, 0.086)
  }
  function railing(x, y, z, r, steps) {
    const w = 2 * r * Math.sin(Math.PI / steps)
    for (let i = 0; i < steps; i++) {
      const a = (tau * i) / steps,
        u = Math.sin(a),
        v = Math.cos(a)
      if (i === 0) continue
      box(slate, x + r * u, y + 0.45, z + r * v, 0.054, 0.91, 0.055, 0, a)
      for (const q of [0.07, 0.54, 0.92])
        box(
          q === 0.92 ? ochre : slate,
          x + r * u,
          y + q,
          z + r * v,
          w + 0.075,
          q < 0.1 ? 0.105 : 0.042,
          0.053,
          0,
          a,
        )
    }
  }
  function cylinder(x, z, r, h) {
    for (const off of [-1, 1]) {
      const b = x + off * 0.42 * r,
        a = z + r * 0.935
      bar(off < 0 ? brass : slate, b, h * 0.475, a, 0.056, h * 0.95)
      for (const t of [0.14, 0.38, 0.61, 0.9]) box(tin, b, t * h, a, 0.151, 0.071, 0.158)
    }
    for (const y of [0.18, h - 0.74]) pipe(black, x, y, z, r + 0.052, 0.126)
    bar(rust, x, 1.05, z + r + 1.09, 0.172, 0.16, half)
    box(slate, x, h + 0.97, z, 0.45, 0.12, 0.44)
    bar(black, x, h + 0.57, z + r * 0.557, 0.057, 0.691)
    lamp(amber, x, h + 0.953, z + r * 0.557, 0.093, 0.084, 0.101)
    bar(brass, x, h + 1.09, z, 0.094, 0.32)
  }
  function workshop(x, z, w, h, d) {
    const f = z + d * 0.5
    for (const s of [-1, 1]) {
      const bx = x + s * (w / 2 + 0.135)
      box(tin, bx, h - 0.18, z, 0.22, 0.19, d + 0.16)
      box(black, bx, h - 0.38, z, 0.15, 0.16, d + 0.16)
      for (let j = 0; j < 4; j++) {
        box(slate, bx, h - 1.32, z + d * ((j + 0.5) / 4 - 0.5), 0.31, 1.73, 0.198)
        box(ochre, bx, h - 2.1, z + d * ((j + 0.5) / 4 - 0.5), 0.3, 0.18, 0.23)
      }
      box(slate, x + s * 1.137, 1.49, f + 0.394, 0.15, 2.87, 0.168)
      box(ochre, x + s * 1.135, 0.63, f + 0.401, 0.163, 0.51, 0.17)
      box(black, x + s * 1.135, 0.71, f + 0.408, 0.171, 0.112, 0.174)
      box(tin, x + s * 1.29, 2.781, f + 0.423, 0.12, 0.92, 0.11, 0.78)
      for (let i = 0; i < 6; i++) box(black, x + s * 0.82, 0.62 + i * 0.33, f + 0.44, 0.053, 0.078, 0.053)
      box(slate, x + s * (w * 0.5 - 0.33), h - 0.49, f + 0.39, 0.56, 0.22, 0.14)
      box(white, x + s * (w * 0.5 - 0.33), h - 0.59, f + 0.398, 0.4, 0.034, 0.159)
    }
    // Lintel, shutter motor, electrical isolator and weather seal.
    box(black, x, 3.016, f + 0.72, 2.29, 0.13, 0.39)
    box(tin, x + 1.52, 1.28, f + 0.17, 0.41, 0.61, 0.29)
    box(black, x + 1.52, 1.32, f + 0.327, 0.327, 0.43, 0.035)
    lamp(amber, x + 1.52, 1.423, f + 0.356, 0.142, 0.046, 0.032)
    box(tin, x, 2.69, f + 0.414, 2.18, 0.132, 0.17)
    box(black, x, 2.255, f + 0.436, 1.83, 0.16, 0.08)
    for (let i = -2; i <= 2; i++) box(slate, x + i * 0.315, 2.24, f + 0.471, 0.201, 0.131, 0.032)
    box(ochre, x, 0.137, f + 0.601, 2.43, 0.23, 1.11)
    box(black, x, 0.27, f + 0.562, 2.354, 0.037, 1.038)
    box(slate, x, h - 1.79, f + 0.199, w - 0.49, 0.155, 0.34)
    box(black, x, h - 0.564, f + 0.24, w - 0.43, 0.117, 0.47)
    box(tin, x, h - 0.103, f + 0.218, w + 0.31, 0.166, 0.454)
    for (let i = 0; i < 5; i++) {
      const b = x + w * ((i + 0.5) / 5 - 0.5)
      box(slate, b, h - 0.35, f + 0.192, 0.131, 0.62, 0.402)
      box(slate, b, h + 0.36, z - d * 0.5, 0.17, 0.532, 0.251)
    }
    // Long cable raceway over the blind wall.
    for (const y of [h - 0.75, h - 1.34, h - 1.61])
      bar(y === h - 1.34 ? brass : tin, x, y, z - d / 2 - 0.132, 0.091, w + 0.26, 0, half)
    for (const k of [-0.47, -0.28, 0.05, 0.21, 0.45])
      box(slate, x + k * w, h - 1.28, z - d / 2 - 0.131, 0.112, 1.29, 0.31)
    box(tin, x, h + 0.41, z - d / 2 + 0.87, w - 0.73, 0.23, 0.491)
    box(black, x, h + 0.53, z - d / 2 + 0.85, w - 0.47, 0.081, 0.414)
    for (const s of [-0.41, 0.27, 0.41])
      box(ochre, x + w * s, h + 0.55, z - d / 2 + 0.87, 0.182, 0.157, 0.47)
    box(black, x, 4.518, f + 0.183, 3.21, 0.071, 0.439)
    for (const s of [-1, 1]) {
      lamp(amber, x + s * 0.915, 4.472, f + 0.29, 0.721, 0.044, 0.118)
      box(black, x + s * (w / 2 - 0.51), h - 1.977, f + 0.441, 0.419, 0.171, 0.347)
      lamp(milk, x + s * (w / 2 - 0.51), h - 2.081, f + 0.509, 0.301, 0.068, 0.182)
    }
    badge(kind, x, 3.969, f + 0.18, 3.08, 0.91)
    badge('entry', x, 2.86, f + 0.461, 1.45, 0.226)
  }

  // Mooring shoes and hinges on both ends of the platform.
  for (const s of [-1, 1]) {
    for (const x of [-9.24, -4.7, 4.7, 9.24]) {
      box(black, x, -0.41, s * 8.56, 0.53, 0.77, 0.42)
      box(tin, x, -0.32, s * 8.78, 0.322, 0.276, 0.033)
      box(tin, x, -0.89, s * 7.92, 0.36, 0.39, 1.31, 0.32 * s)
    }
    for (const x of [-10.52, 10.52]) {
      box(black, x, 0.344, s * 7.76, 0.473, 0.68, 0.47)
      pipe(slate, x, 2.32, s * 7.76, 0.21, 0.05)
      pipe(black, x, 1.96, s * 7.76, 0.21, 0.091)
      box(ochre, x, 0.45, s * 7.76, 0.49, 0.129, 0.49)
    }
    for (let i = 0; i < 10; i++) box(slate, s * 10.92, -0.396, -7.7 + 1.72 * i, 0.49, 0.64, 0.29)
    for (let k = 1; k < 7; k++)
      box(tin, s * (1.89 + k * 0.26), 0.041, 7.57, 0.102, 0.035, 0.61, 0, -0.4 * s)
  }

  if (kind === 'center') {
    workshop(-0.8, -1.3, 12.8, 6.12, 8.1)
    cylinder(8, -3.1, 1.55, 5.4)
    pipe(slate, -0.8, 9.571, -0.7, 4.731, 0.362)
    railing(-0.8, 9.77, -0.7, 4.61, 22)
    for (let j = 0; j < 12; j++) {
      const a = (tau * j) / 12
      box(slate, -0.8 + 3.48 * Math.sin(a), 8.19, -0.7 + 3.48 * Math.cos(a), 0.236, 2.69, 0.202, 0.631, a)
    }
    motor(-5.49, 6.5, -3.61, 0.83)
    ladder(4.84, 3.34, 0.5, 7.44)
    for (const x of [-8, 8]) {
      box(black, x, 6.93, 4.87, 0.246, 0.07, 1.56)
      bar(tin, x + 0.137, 5.09, 4.87, 0.052, 8.2)
      box(slate, x, 0.53, 4.87, 0.637, 1.06, 0.558)
    }
  } else if (kind === 'mine' || kind === 'ecu') {
    workshop(5.4, -1.24, 6.73, 5.98, 7.13)
    motor(4.37, 6.35, -1.18, 0.942)
    motor(6.65, 6.35, -1.19, 0.772)
    ladder(7.91, 2.9, 0.62, 7.17)
    cylinder(2.61, -5.31, 1.26, 7.06)
    for (const x of [-7, -2.3]) {
      for (const z of [-3.4, 2.69]) {
        for (const y of [0.35, 2.87, 4.93, 8.23, 11.84, 14.27]) box(slate, x, y, z, 0.793, 0.132, 0.875)
        bar(brass, x - 0.21, 9.21, z + 0.36, 0.067, 12.28)
      }
      for (let i = 0; i < 4; i++)
        for (const s of [-1, 1]) box(slate, x, 4.12 + i * 3.19, -0.36, 0.143, 6.8, 0.156, s * 1.093)
    }
    for (const h of [3.23, 9.69, 14.53]) {
      box(black, -4.65, h, 3.45, 6.49, 0.192, 1.089)
      rail(-4.65, h + 0.07, 3.94, 6.19)
      pipe(slate, -4.65, h, -0.34, 1.883, 0.116)
      box(slate, -4.65, h, -3.4, 5.7, 0.244, 0.43)
      for (const x of [-7.02, -4.65, -2.29]) {
        box(slate, x, h - 0.34, 3.38, 0.19, 0.849, 0.163, 0.87)
        box(black, x, h - 0.15, 3.87, 0.619, 0.191, 0.249)
        lamp(amber, x, h - 0.22, 3.91, 0.45, 0.081, 0.152)
      }
    }
    badge('shaft', -4.65, 16.35, 3.68, 4.96, 0.81)
    ladder(-7.58, 2.98, 0.51, 17.83)
    motor(-4.65, 17.36, -0.45, 1.53)
    rail(-4.65, 16.85, -4.07, 6.59)
    for (const x of [-7.79, -1.47]) rail(x, 16.85, -0.35, 7.51, half)
    for (let i = 0; i < 7; i++) {
      const x = -7.49 + i * 2.39
      for (const s of [-1, 1]) {
        box(black, x + s * 0.492, 2.628, 5.73, 0.118, 0.795, 1.035)
        box(tin, x + s * 0.49, 2.78, 6.266, 0.132, 0.088, 0.071)
      }
      box(slate, x, 1.795, 6.38, 0.91, 0.21, 0.304)
      box(black, x, 0.189, 5.73, 0.592, 0.327, 1.61)
      badge('freight', x, 2.65, 6.231, 0.712, 0.267)
    }
    for (const z of [5.14, 6.32]) bar(tin, 0, 2.139, z, 0.069, 17.208, 0, half)
  } else if (kind === 'storage') {
    workshop(0, -3.88, 17.81, 6.6, 5.72)
    for (const x of [-6.37, -3.49, 3.49, 6.37]) motor(x, 6.99, -4.82, 1.04)
    rail(0, 6.98, -1.16, 17.69)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2 + (i % 3); j++) {
        const x = -6.69 + i * 4.48,
          y = 1.04 + j * 2.09
        box(black, x, y + 0.91, 5.977, 4.187, 0.162, 0.114)
        for (const s of [-1, 1]) {
          box(slate, x + s * 2.055, y, 3.26, 0.12, 2.017, 5.562)
          box(slate, x + s * 0.84, y, 6.03, 0.072, 1.78, 0.079)
          box(tin, x + s * 0.693, y - 0.26, 6.112, 0.369, 0.061, 0.078)
          for (const b of [-1, 1]) box(ochre, x + s * 1.937, y + 0.81 * b, 6.042, 0.252, 0.157, 0.078)
        }
        badge('freight', x, y + 0.239, 6.072, 1.21, 0.482)
        badge('rating', x + 1.452, y - 0.519, 6.071, 0.831, 0.253)
      }
    for (const x of [-8.93, 9.03]) {
      for (let j = 0; j < 4; j++) box(slate, x, 0.41 + j * 3.207, 1.47, 0.82, 0.422, 1.074)
      for (const s of [-1, 1]) box(tin, x + s * 0.27, 5.89, 1.97, 0.059, 11.35, 0.081)
      box(black, x, 11.83, 1.47, 1.09, 0.525, 1.83)
    }
    box(black, -2.64, 11.87, 1.47, 4.26, 0.38, 1.63)
    for (const x of [-3.68, -1.61]) pipe(slate, x, 12.11, 1.47, 0.42, 2.03, 0, half)
    badge('storage', 3.13, 11.45, 2.17, 2.612, 0.733)
    badge('shaft', -2.64, 8.55, 2.02, 2.75, 0.45)
    rail(0, 11.91, 2.09, 18.63)
  } else if (kind === 'pad') {
    for (const x of [-7.76, 7.76]) {
      for (const s of [-1, 1]) {
        box(tin, x + s * 0.613, 9.8, -1.61, 0.156, 19.31, 0.21)
        bar(brass, x + s * 0.316, 9.2, -1.614, 0.089, 18.05)
      }
      for (let i = 0; i < 7; i++) {
        const y = 1.92 + i * 2.62
        box(black, x, y, -1.38, 2.17, 0.53, 0.392)
        box(slate, x, y + 0.29, -1.487, 2.34, 0.093, 0.611)
        for (const s of [-1, 1])
          box(slate, x + s * 0.34, y - 1.08, -1.44, 0.093, 2.25, 0.154, 0, 0, s * 0.49)
        lamp(i % 3 ? amber : milk, x, y, -1.163, 0.89, 0.077, 0.077)
      }
      ladder(x, -0.72, 0.272, 20.471)
      box(slate, x, 19.4, -2.66, 2.55, 0.34, 2.79)
      box(tin, x, 19.77, -3.46, 1.51, 0.57, 0.81)
      motor(x, 0.32, 2.14, 1.22)
    }
    for (let j = 0; j < 12; j++) {
      const a = (j * tau) / 12
      box(slate, 3.81 * Math.sin(a), 0.86, 3.81 * Math.cos(a), 0.12, 0.087, 2.64, 0, a)
      box(black, 5.97 * Math.sin(a), 1.02, 5.97 * Math.cos(a), 0.33, 0.46, 0.444, 0, a)
    }
    pipe(black, 0, 1.092, 0, 2.67, 0.573)
    stack(0, 1.33, 0, 2.05)
    for (const x of [-0.87, 0.87]) bar(slate, x, 8.28, 1.975, 0.063, 10.08)
    badge('pad', 0, 10.15, 2.081, 1.642, 0.621)
  } else {
    workshop(0, -1.18, 13.73, 7.68, 8.37)
    for (const x of [-8.31, 8.31]) {
      cylinder(x, 1.96, 1.26, 6.29)
      cylinder(x, -2.08, 1.26, 8.57)
      rail(x, 5.42, -4.164, 2.91)
      box(slate, x, 5.31, -3.61, 3.15, 0.191, 1.46)
      ladder(x, -4.61, 0.54, 6.41)
    }
    const count = kind === 'tech' ? 3 : kind === 'advanced' ? 2 : 1
    for (let j = 0; j < count; j++) {
      const x = (j - (count - 1) / 2) * 4.19
      stack(x, 8.08, -1.81, 1.67)
      pipe(slate, x, 11.35, -1.81, 2.094, 0.141)
      for (const s of [-1, 1]) lamp(amber, x + s * 1.21, 11.211, -0.283, 0.231, 0.067, 0.118)
      railing(x, 11.43, -1.81, 2.01, 18)
      ladder(x, 0.113, 8.13, 12.49)
      pipe(black, x, 18.371, -1.81, 0.922, 0.246)
      pipe(tin, x, 18.51, -1.81, 0.849, 0.079)
      pipe(black, x, 18.544, -1.81, 0.718, 0.035)
      for (const a of [0, 2.094, 4.189]) {
        const sx = x + 0.678 * Math.sin(a),
          sz = -1.81 + 0.678 * Math.cos(a)
        bar(slate, sx, 18.64, sz, 0.063, 0.371)
        lamp(amber, sx, 18.84, sz, 0.116, 0.157, 0.121)
      }
    }
    const n = count === 1 ? [-5.32, -2.84, 2.84, 5.32] : [-5.32, 5.32]
    for (const x of n) motor(x, 8.079, 1.59, 0.891)
    rail(0, 8.063, -5.33, 13.57)
    for (const x of [-6.7, 6.7]) rail(x, 8.063, -1.18, 8.285, half)
    for (const z of [0.82, 1.26, 1.64]) bar(z === 1.26 ? brass : tin, 0, 8.44, z, 0.125, 5.23, 0, half)
    ladder(2.643, 3.651, 0.312, 9.41)
    for (const x of [-4.81, 4.81]) {
      box(slate, x, 3.925, 3.21, 3.541, 0.194, 0.599)
      for (const s of [-1, 1]) box(black, x + s * 1.55, 2.56, 3.251, 0.133, 2.59, 0.355)
      badge('danger', x, 3.916, 3.52, 2.93, 0.159)
    }
    for (const x of [-6.371, -2.211, 2.211, 6.371]) {
      bar(tin, x, 3.014, 3.35, 0.091, 4.287)
      for (const z of [3.17, 3.89, 4.61, 5.33]) bar(slate, x, 1.068, z, 0.22, 0.173, half)
      bar(brass, x, 1.068, 4.33, 0.16, 2.35, half)
    }
    for (let j = 0; j < 12; j++) {
      if (j === 5 || j === 6) continue
      const x = -7.18 + j * 1.31
      box(black, x, 1.82, 6.69, 0.692, 0.12, 0.122)
      box(slate, x, 1.08, 6.684, 0.736, 0.692, 0.117)
      for (let i = 0; i < 4; i++) box(tin, x, 0.851 + i * 0.139, 6.742, 0.63, 0.05, 0.076, 0.151)
      box(black, x, 0.349, 6.512, 1.029, 0.223, 0.512)
      lamp(j % 4 ? milk : amber, x + 0.209, 1.829, 6.766, 0.073, 0.052, 0.045)
      if (j % 3 === 0) badge('load', x, 1.559, 6.689, 0.717, 0.196)
    }
    for (const s of [-1, 1]) {
      for (const k of [2.943, 5.531]) {
        box(black, s * k, 0.163, 6.83, 0.53, 0.177, 0.238)
        lamp(amber, s * k, 0.136, 6.967, 0.38, 0.075, 0.054)
      }
      box(black, s * 4.87, 2.166, 5.62, 6.39, 0.121, 1.693)
      for (const z of [4.95, 5.23, 5.76, 6.23]) {
        bar(z < 5.6 ? tin : brass, s * 4.86, 2.321, z, 0.087, 5.91, 0, half)
        bar(slate, s * 1.91, 2.28, z, 0.109, 0.31)
      }
      for (let j = 0; j < 5; j++) box(slate, s * (2.42 + j * 1.302), 2.36, 5.62, 0.114, 0.17, 1.59)
      box(black, s * 1.51, 0.661, 6.46, 0.253, 1.333, 0.232)
      box(ochre, s * 1.51, 0.622, 6.46, 0.271, 0.309, 0.254)
      lamp(amber, s * 1.51, 1.29, 6.46, 0.261, 0.086, 0.247)
      box(lime, s * 1.23, 0.042, 5.856, 0.081, 0.027, 4.29)
      for (let j = 0; j < 4; j++)
        box(ochre, s * 0.598, 0.041, 5.01 + 0.371 * j, 0.927, 0.033, 0.123, 0, s * 0.167)
    }
  }
}
