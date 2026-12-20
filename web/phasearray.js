// A 640 m waveguide, cast in the same coordinates as the navigation mesh.
// The concave mirror, ribs, service levels and receiver are all physical.
const graphite = 0,
  steel = 1,
  alloy = 2,
  ceramic = 3,
  foil = 4,
  glaze = 5,
  blue = 6,
  white = 8,
  amber = 9,
  optics = 10,
  shade = 11,
  red = 12
export const waveMount = [1.04, -0.26, 0.66]
const tau = Math.PI * 2
const point = (r, a, z) => [r * Math.cos(a), r * Math.sin(a), z]
const curve = (r) => 0.36 * r * r - 0.24
export function phaseArray(g) {
  const { arc, drum, wheel, girder, spar, at, sheet } = g
  // Two very broad continuous fairings meet at the thin gold rim. The
  // scallops behind the rim leave the coolant manifolds visible obliquely.
  function leaf(r0, r1, phase, span, z0, z1, h, i, n, m) {
    for (let j = 0; j < n; j++) {
      const a = phase + (span * j) / n,
        b = phase + (span * (j + 1)) / n
      const corners = (z) => [
        point(r0, a, z0 + z),
        point(r1, a, z1 + z),
        point(r1, b, z1 + z),
        point(r0, b, z0 + z),
      ]
      const top = corners(0),
        back = corners(-h)
      sheet(m, ...top)
      sheet(i, ...back.reverse())
      back.reverse()
      for (const k of [1, 3, ...(j === 0 ? [0] : []), ...(j === n - 1 ? [2] : [])]) {
        const l = (k + 1) % 4
        sheet(i, top[l], top[k], back[k], back[l])
      }
    }
  }
  at([0, 0, 0], waveMount, () => {
    const N = 24
    for (let i = 0; i < N; i++) {
      const a = (tau * i) / N,
        w = tau / N
      for (let k = 0; k < 7; k++) {
        const r = 0.183 + k * 0.099,
          t = r + 0.0976
        const finish = [13, 14, 14, 15, 14, 13][(i * 7 + 3 * k + (k % 3) * i) % 6]
        leaf(r, t, a + 0.0012, w - 0.0024, curve(r), curve(t), 0.016, graphite, 4, finish)
      }
      for (const j of [1, 3, 5]) {
        const r = 0.181 + j * 0.099
        arc(j === 5 && i % 3 === 0 ? white : foil, r, curve(r) + 0.001, 0.006, 0.004, a, w - 0.004, 5)
      }
      const A = (k) => point(k, a, curve(k) - 0.037)
      const B = (k) => point(k, a, curve(k) - 0.086)
      for (const k of [0.24, 0.45, 0.66]) {
        spar(steel, A(k), A(k + 0.21), 0.013)
        spar(alloy, B(k), B(k + 0.21), 0.009)
        spar(i % 4 === 0 ? foil : steel, B(k), A(k + 0.21), 0.009)
        spar(steel, B(k), A(k), 0.008)
      }
      // A double skin, with an open stripe of trusswork towards the rim.
      const m = i % 6 === 0 ? glaze : i % 3 ? ceramic : alloy
      leaf(
        0.259,
        0.454,
        a + 0.006,
        w - 0.012,
        curve(0.26) - 0.092,
        curve(0.454) - 0.082,
        0.01,
        m,
        5,
        graphite,
      )
      leaf(
        0.468,
        0.752,
        a + 0.004,
        w - 0.008,
        curve(0.469) - 0.08,
        curve(0.752) - 0.083,
        0.012,
        m,
        6,
        graphite,
      )
      leaf(
        0.796,
        0.872,
        a + 0.004,
        w - 0.008,
        curve(0.8) - 0.083,
        curve(0.87) - 0.092,
        0.012,
        steel,
        5,
        graphite,
      )
    }
    arc(steel, 0.188, -0.237, 0.033, 0.088, 0, tau, 48)
    arc(foil, 0.207, -0.22, 0.014, 0.015, 0, tau, 64)
    // Inner suspension over an axial service gallery.
    drum(graphite, 0.158, 0.238, -0.565, 0.108, 32)
    drum(steel, 0.239, 0.28, -0.46, 0.116, 36)
    drum(glaze, 0.275, 0.245, -0.34, 0.093, 36)
    for (const [z, r] of [
      [-0.553, 0.169],
      [-0.5, 0.211],
      [-0.462, 0.238],
      [-0.356, 0.272],
    ]) {
      arc(foil, r, z, 0.02, 0.013, 0, tau, 48)
    }
    wheel(12, (i) => {
      arc(i % 3 === 0 ? glaze : alloy, 0.21, -0.474, 0.037, 0.044, -0.237, 0.474, 5)
      girder(i % 2 ? amber : white, 0.236, 0, -0.47, 0.009, 0.044, 0.008)
      arc(shade, 0.264, -0.416, 0.038, 0.043, -0.24, 0.48, 5)
      for (let j = 0; j < 4; j++)
        girder(
          j === 0 && i % 3 === 0 ? white : steel,
          0.285,
          -0.044 + j * 0.029,
          -0.411,
          0.012,
          0.023,
          0.013,
        )
      arc(steel, 0.164, -0.56, 0.06, 0.042, -0.224, 0.448, 4)
    })
    drum(blue, 0.152, 0.152, -0.587, 0.022, 40)
    for (let k = 0; k < 3; k++) arc(k === 2 ? amber : steel, 0.05 + k * 0.034, -0.592, 0.013, 0.009)
    drum(shade, 0.185, 0.125, -0.233, 0.113, 40)
    drum(glaze, 0.125, 0.079, -0.121, 0.07, 40)
    drum(optics, 0.079, 0.079, -0.05, 0.015, 40)
    arc(foil, 0.124, -0.11, 0.014, 0.013)
    // The heavy rim has two opposing maintenance bays, no radial spikes.
    arc(graphite, 0.91, 0.045, 0.114, 0.136, 0, tau, 128)
    arc(foil, 0.879, 0.119, 0.04, 0.016, 0, tau, 128)
    arc(steel, 0.912, -0.027, 0.098, 0.019, 0, tau, 128)
    arc(foil, 0.96, 0.012, 0.022, 0.024, 0, tau, 128)
    wheel(32, (i) => {
      arc(i % 8 === 0 ? foil : i % 3 ? ceramic : alloy, 0.932, 0.116, 0.095, 0.04, -0.096, 0.192, 5)
      arc(i % 4 ? steel : graphite, 0.959, 0.082, 0.046, 0.035, -0.094, 0.188, 4)
      arc(i % 4 ? glaze : alloy, 0.964, 0.004, 0.038, 0.042, -0.095, 0.19, 4)
      arc(i % 3 === 0 ? amber : white, 0.969, 0.046, 0.007, 0.005, -0.072, 0.126, 5)
      arc(i % 2 ? foil : steel, 0.888, -0.04, 0.046, 0.026, -0.09, 0.18, 5)
      if (i % 4 === 1) girder(red, 0.964, 0, 0.139, 0.014, 0.018, 0.008)
    })
    wheel(2, () => {
      arc(graphite, 0.965, 0.015, 0.067, 0.129, -0.27, 0.54, 14)
      arc(foil, 0.985, 0.089, 0.039, 0.014, -0.25, 0.5, 14)
      arc(blue, 0.998, 0.01, 0.021, 0.075, -0.211, 0.422, 12)
      for (let j = -6; j <= 6; j++) {
        const a = j * 0.031
        arc(j % 3 ? alloy : steel, 1.01, 0.024, 0.015, 0.053, a - 0.009, 0.018, 2)
        arc(j % 3 ? amber : white, 1.013, -0.012, 0.018, 0.005, a - 0.011, 0.022, 2)
      }
    })
    // Three pairs of curved, bolted ribs carry the focus above the dish.
    wheel(
      3,
      () => {
        for (const side of [-1, 1]) {
          const curve = [
            [0.905, 0.145 * side, 0.118],
            [0.82, 0.133 * side, 0.237],
            [0.56, 0.085 * side, 0.367],
            [0.185, 0.047 * side, 0.465],
            [0.083, 0.041 * side, 0.458],
          ]
          for (let j = 0; j < curve.length - 1; j++) {
            spar(
              j === 0 ? alloy : steel,
              curve[j],
              curve[j + 1],
              0.019 - j * 0.002,
              0.018 - j * 0.002,
              8,
            )
            spar(
              foil,
              curve[j].map((x, i) => (i === 2 ? x + 0.015 : x)),
              curve[j + 1].map((x, i) => (i === 2 ? x + 0.015 : x)),
              0.005,
            )
          }
        }
        for (let j = 0; j < 5; j++) {
          const x = 0.208 + 0.087 * j,
            y = 0.047 + 0.0087 * j,
            z = 0.46 - 0.022 * j
          spar(steel, [x, -y, z], [x, y, z], 0.006)
        }
      },
      Math.PI / 6,
    )
    drum(blue, 0.066, 0.111, 0.39, 0.045, 28)
    drum(steel, 0.107, 0.106, 0.432, 0.037, 32)
    drum(ceramic, 0.108, 0.077, 0.469, 0.046, 32)
    drum(foil, 0.077, 0.063, 0.515, 0.029, 32)
    arc(amber, 0.109, 0.451, 0.006, 0.005)
    drum(optics, 0.044, 0.039, 0.543, 0.007, 24)
    arc(foil, 0.069, 0.399, 0.018, 0.015)
    drum(optics, 0.053, 0.051, 0.388, 0.007, 32)
    // Separate baffle vanes keep the receiver legible at long range.
    wheel(8, (i) => {
      arc(i % 2 ? foil : glaze, 0.109, 0.472, 0.021, 0.036, -0.27, 0.54, 4)
      girder(white, 0.12, 0, 0.47, 0.004, 0.012, 0.006)
    })
  })
}
