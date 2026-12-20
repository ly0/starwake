// A short, double-walled cryogenic freight terminal. The protected
// manifold, vaulted insulation and open loading throat share one frame.
// Dimensions are normalised once in sortieDesign for flight and rendering.
const dark = 0,
  plate = 1,
  tin = 2,
  ivory = 3,
  copper = 4,
  navy = 5,
  glass = 6,
  blue = 8,
  lamp = 9,
  black = 11,
  red = 12
const turn = Math.PI * 2
const square = [
  [1, -1],
  [1, 1],
  [-1, 1],
  [-1, -1],
]
const ring = (steps) =>
  Array.from({ length: steps }, (_, i) => [Math.cos((turn * i) / steps), Math.sin((turn * i) / steps)])
export function coldStore(g) {
  const { at, keel, drum, arc, girder, spar, sheet } = g
  // Service spine with cut corners. The dark core is continuous between
  // the pressure vessels so no roof, cable or valve floats off the deck.
  const section = [
    [1, -0.4],
    [1, 0.4],
    [0.86, 0.89],
    [0.68, 1],
    [-0.68, 1],
    [-0.86, 0.89],
    [-1, 0.4],
    [-1, -0.4],
    [-0.88, -0.87],
    [-0.72, -1],
    [0.72, -1],
    [0.88, -0.87],
  ]
  keel(
    [dark, plate],
    [
      [-0.3, 0.67, 0.162],
      [-0.26, 0.775, 0.19],
      [-0.128, 0.82, 0.22],
      [0.142, 0.82, 0.19],
      [0.18, 0.79, 0.146],
    ],
    section,
  )
  const manifold = (row) => {
    // The pair of molybdenum-lined pressure vessels sits horizontally.
    // Service rails terminate underneath the two insulated end caps.
    at([-0.052, row * 0.245, -0.006], [0, Math.PI / 2, 0], () => {
      const n = 36
      keel(
        [black, plate],
        [
          [-0.815, 0.084],
          [-0.806, 0.109],
          [-0.781, 0.142],
          [-0.753, 0.168],
          [-0.706, 0.188],
          [-0.65, 0.204],
          [0.609, 0.204],
          [0.655, 0.193],
          [0.698, 0.178],
          [0.73, 0.16],
          [0.756, 0.137],
          [0.776, 0.1],
          [0.78, 0.072],
        ],
        ring(n),
      )
      for (let i = 0; i < 6; i++) {
        const z = -0.64 + 0.207 * i
        drum(i === 0 || i === 5 ? plate : dark, 0.218, 0.218, z, 0.195, n)
        for (let j = 0; j < 8; j++) {
          const shade = j === 2 || j === 6 ? navy : (i + j) % 4 === 0 ? tin : plate
          arc(shade, 0.219, z + 0.098, 0.014, 0.182, (j * turn) / 8 + 0.012, turn / 8 - 0.026, 5)
          if ((j + i) % 3 === 0)
            arc(
              copper,
              0.227,
              z + 0.158,
              0.004,
              0.012,
              (j * turn) / 8 + 0.044,
              turn / 8 - 0.114,
              4,
              square,
            )
        }
        arc(dark, 0.219, z, 0.036, 0.017, 0, turn, n)
        arc(tin, 0.237, z, 0.009, 0.008, 0, turn, n, square)
      }
      for (const side of [-1, 1]) {
        const z = side < 0 ? -0.817 : 0.782
        arc(copper, 0.096, z, 0.015, 0.017, 0, turn, 24)
        drum(black, 0.082, 0.082, z - 0.011, 0.022, 24)
        arc(tin, 0.058, z + side * 0.014, 0.011, 0.014, 0, turn, 24)
        arc(side > 0 ? lamp : blue, 0.044, z + side * 0.015, 0.004, 0.002, 0, turn, 24, square)
        drum(plate, 0.031, 0.031, z - 0.023, 0.046, 18)
      }
      for (let i = 0; i < 4; i++) {
        const a = (i < 2 ? 0.45 : 2.68) + (i % 2) * 0.106
        const x = Math.sin(a) * 0.25 * row,
          y = Math.cos(a) * 0.24
        spar(i % 2 ? dark : copper, [y, x, -0.64], [y, x, 0.625], 0.008, 0.008, 8)
      }
    })
  }
  for (const row of [-1, 1]) manifold(row)
  // A segmented, rounded sun shield spans the forward two thirds. It is
  // interrupted by a deep longitudinal clerestory above the control floor.
  at([0, 0, -0.22], [0, Math.PI / 2, 0], () => {
    for (const side of [-1, 1]) {
      const fl = side > 0 ? Math.PI - 0.98 : Math.PI + 0.068
      const span = 0.912
      arc(dark, 0.573, -0.056, 0.036, 1.276, fl, span, 19)
      for (let i = 0; i < 7; i++) {
        const z = -0.616 + i * 0.187
        const start = fl + (side < 0 ? 0.006 : 0.032)
        for (let j = 0; j < 3; j++) {
          const angle = start + j * 0.284
          arc(i === 1 || i === 5 ? tin : ivory, 0.601, z, 0.023, 0.18, angle, 0.276, 7)
          if (i !== 0 && i !== 6 && j === 1) {
            arc(plate, 0.615, z + 0.048, 0.005, 0.045, angle + 0.066, 0.144, 5, square)
            for (let q = 0; q < 5; q++)
              arc(dark, 0.619, z + 0.031 + q * 0.0084, 0.004, 0.003, angle + 0.073, 0.13, 4, square)
          }
        }
        for (let end = 0; end < 2; end++)
          arc(end ? copper : tin, 0.606, z, 0.028, 0.182, fl + (end ? 0.87 : 0.004), 0.035, 2)
      }
      for (const z of [-0.71, -0.524, 0.415, 0.603]) arc(plate, 0.601, z, 0.056, 0.022, fl, span, 20)
    }
  })
  girder(black, -0.043, 0, 0.249, 1.375, 0.112, 0.158)
  girder(glass, -0.047, 0, 0.327, 1.267, 0.086, 0.023)
  for (let j = 0; j < 31; j++) {
    const x = -0.646 + j * 0.04
    girder(j % 4 === 0 ? tin : navy, x, 0, 0.34, 0.018, 0.083, 0.013, square)
    for (const side of [-1, 1])
      girder((j + side) % 6 === 0 ? lamp : blue, x, side * 0.036, 0.349, 0.007, 0.003, 0.003, square)
  }
  // A recessed loading throat with paired amber guide strips, berthing
  // saddles and offset galleries. Long sightlines underneath are open.
  for (const side of [-1, 1]) {
    const y = side * 0.124
    girder(navy, 0.756, y, -0.025, 0.475, 0.079, 0.29)
    girder(tin, 0.836, y, -0.175, 0.359, 0.116, 0.057)
    girder(dark, 0.828, y, 0.125, 0.369, 0.138, 0.054)
    girder(black, 0.91, y * 0.7, -0.02, 0.159, 0.013, 0.181)
    girder(lamp, 0.908, y * 0.615, -0.103, 0.171, 0.009, 0.005, square)
    for (let i = 0; i < 4; i++)
      girder(lamp, 0.884 + i * 0.028, y * 0.617, 0.054, 0.011, 0.009, 0.004, square)
    for (let j = 0; j < 9; j++) {
      const x = 0.65 + j * 0.034
      girder(plate, x, y * 1.28, 0.014, 0.024, 0.018, 0.146)
      girder(j === 8 ? red : blue, x, y * 1.36, 0.072, 0.011, 0.004, 0.006, square)
    }
    // The lower exchanger fans are shallow, partially hidden between the
    // vessels and the armoured keel.
    girder(dark, -0.092, side * 0.145, -0.267, 1.15, 0.116, 0.088)
    for (let j = 0; j < 36; j++) {
      girder(
        j % 6 === 0 ? tin : plate,
        -0.624 + j * 0.031,
        side * 0.168,
        -0.29,
        0.013,
        0.142,
        0.102,
        square,
      )
    }
    for (const x of [-0.62, 0.037, 0.441]) {
      girder(dark, x, side * 0.397, 0.106, 0.107, 0.132, 0.125)
      girder(copper, x, side * 0.458, 0.092, 0.123, 0.025, 0.074)
      girder(black, x, side * 0.474, 0.103, 0.102, 0.01, 0.035, square)
      for (let j = 0; j < 5; j++)
        girder(
          j === 1 ? lamp : blue,
          x - 0.04 + 0.02 * j,
          side * 0.48,
          0.107,
          0.009,
          0.004,
          0.007,
          square,
        )
    }
  }
  girder(plate, 0.824, 0, 0.166, 0.338, 0.281, 0.043)
  girder(ivory, 0.79, 0, 0.204, 0.34, 0.242, 0.054)
  girder(glass, 0.914, 0, 0.203, 0.107, 0.259, 0.026)
  for (let i = 0; i < 14; i++)
    girder(i % 4 ? lamp : blue, 0.969, -0.092 + i * 0.014, 0.202, 0.005, 0.009, 0.005, square)
  girder(dark, 0.678, 0, 0.235, 0.213, 0.163, 0.042)
  girder(tin, 0.689, 0, 0.264, 0.14, 0.12, 0.027)
  girder(black, -0.802, 0, -0.022, 0.19, 0.185, 0.295)
  girder(navy, -0.843, 0, -0.044, 0.132, 0.176, 0.227)
  for (let i = 0; i < 9; i++) girder(plate, -0.907, 0, -0.139 + i * 0.024, 0.021, 0.158, 0.013, square)
  for (const side of [-1, 1]) {
    const y = side * 0.086
    sheet(copper, [-0.89, y, 0.07], [-0.89, y, -0.172], [-0.8, y, -0.146], [-0.8, y, 0.081])
  }
}
