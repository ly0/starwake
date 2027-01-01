import * as T from 'three'
import { V, smooth } from './course.js'
import { X, Z, tau } from './foundry.js'
import { castings } from './loft.js'

// Calibrated exit planes on the six principal hulls. Local coordinates
// are fractions of hull length. Flight and exhibition emitters
// use these same dimensions.
export const optics = {
  beam: { x: 0.46, y: -0.0114, bore: 0.018, radius: 14.1, hue: 0xff6431 },
  lance: { x: 0.508, y: 0.048, bore: 0.015, radius: 13.6, hue: 0x62ccff },
  cone: { x: 0.508, y: 0.048, bore: 0.015, radius: 13.6, hue: 0xff883e },
  pulse: { x: 0.268, y: -0.00897, bore: 0.01, radius: 24.1, hue: 0x648aff },
  spool: { x: 0.268, y: -0.00897, bore: 0.01, radius: 24.1, hue: 0xff4836 },
  end: { x: 0.513, y: 0, bore: 0.018, radius: 14.15, hue: 0xbb90ff },
}

// Paint and edge stock follow each shipyard. A taper is built in hull
// coordinates and stays fixed while the small optical train traverses.
const gold = 0xb38445,
  satin = 0x847255,
  steel = 0x5a6469
const iron = 0x242633,
  blue = 0x21344a,
  seam = 0x0c101a,
  ceramic = 0xb2afa2
const wine = 0x651e1c,
  ember = 0xb4351c,
  bronze = 0x75542b
const line = 0x00ff00,
  lamp = 0x0000ff,
  focus = 0xff0000
const flanks = [-1, 1]

// The focusing forks end in flat cut planes on the base casting. Carry
// their profile round the end and back into the inner guiding edge.
function tuning(body, lit) {
  for (const side of flanks) {
    body.foil(
      [
        [336, 1.3, 55.1, 0.32, 0.63],
        [355, 5.39, 54.6, 2.31, 3.42],
        [362.4, 6.44, 54.19, 1.946, 3.387],
        [368.3, 7.24, 53.88, 1.315, 2.36],
        [378.4, 8.28, 53.27, 0.041, 0.102],
      ],
      blue,
      side,
    )
    body.foil(
      [
        [349, 4.99, 56.1, 0.12, 0.23],
        [360.5, 6.87, 57.074, 1.17, 0.63],
        [366, 7.27, 56.32, 0.97, 0.56],
        [374, 8.24, 54.21, 0.082, 0.092],
      ],
      bronze,
      side,
    )
    lit.foil(
      [
        [350, 4.309, 51.2, 0.061, 0.07],
        [359, 5.013, 50.79, 0.37, 0.31],
        [365.6, 6.628, 51.13, 0.41, 0.282],
        [374, 7.91, 52.19, 0.061, 0.1],
      ],
      line,
      side,
      0.731,
      8,
    )
  }
  for (const [x, y, h, w] of [
    [500, 49.114, 6.1, 11.12],
    [442.003, -43.172, 5.52, 6.82],
  ]) {
    const k = Math.sign(y)
    body.foil(
      [
        [x - 21, y + 3 * k, 0, 0.5 * h, 0.8 * w],
        [x - 2, y + 0.1 * k, 0, 1.048 * h, 1.04 * w],
        [x + 3, y - 0.59 * k, 0, 0.941 * h, 0.926 * w],
        [x + 11, y - 1.84 * k, 0, 0.441 * h, 0.67 * w],
        [x + 17, y - 3.12 * k, 0, 0.081, 0.21],
      ],
      iron,
      1,
      0.93,
      24,
    )
    body.foil(
      [
        [x - 10, y - 0.46 * h * k, 0, 1, 3.2],
        [x, y - 0.931 * h * k, 0, 0.821, 0.57 * w],
        [x + 9, y - 0.792 * h * k, 0, 0.918, 0.47 * w],
        [x + 16, y - 3.34 * k, 0, 0.091, 0.199],
      ],
      satin,
      1,
      0.88,
    )
  }
}

// Red hull. The original needle forms the upper jaw. These return
// vanes meet the lower edge of the two red cheeks aft of the sightline.
function keel(body, lit) {
  body.foil(
    [
      [477, 13.682, 0, 0.47, 0.71],
      [493, 12.41, 0, 3.74, 3.63],
      [500, 11.979, 0, 2.769, 2.685],
      [506, 11.377, 0, 1.83, 1.901],
      [516, 10.219, 0, 0.043, 0.075],
    ],
    iron,
    1,
    0.91,
    24,
  )
  body.foil(
    [
      [481, 11.638, 0, 0.14, 0.384],
      [494, 9.587, 0, 0.872, 2.294],
      [502, 9.59, 0, 0.521, 1.882],
      [514, 10.03, 0, 0.069, 0.16],
    ],
    bronze,
  )
  for (const side of flanks) {
    body.foil(
      [
        [227, -25, 47, 1, 1],
        [267, -21, 42, 10, 15],
        [315, -19, 34, 14, 14],
        [361, -16, 26, 13.7, 12.5],
        [408, -13, 18, 11, 8],
        [439, -11, 13, 11, 5.2],
        [468, -8, 12, 0.21, 0.31],
      ],
      iron,
      side,
      0.721,
    )
    body.foil(
      [
        [231, -22, 54, 0.12, 0.41],
        [276, -23, 45, 8.6, 13],
        [327, -20, 36, 13.2, 12.7],
        [371, -17, 29, 11.9, 9.8],
        [412, -14, 21, 9.6, 6.2],
        [435, -11, 17, 6.9, 4.2],
        [465, -8, 13, 0.14, 0.17],
      ],
      wine,
      side,
      0.77,
    )
    body.foil(
      [
        [242, -27, 49, 0.13, 0.07],
        [294, -30, 41, 1.14, 5.47],
        [345, -30, 34, 1.41, 4.41],
        [384, -26, 26, 1.34, 3.85],
        [429, -19, 17, 1.19, 2.58],
        [462, -8.71, 13, 0.17, 0.04],
      ],
      gold,
      side,
    )
    body.foil(
      [
        [285, -24, 56, 0.11, 0.07],
        [336, -22, 46, 1.377, 1.16],
        [378, -18.5, 37, 1.31, 1],
        [412, -16, 27, 0.94, 0.811],
        [463, -8.67, 13, 0.08, 0.083],
      ],
      bronze,
      side,
    )
    body.foil(
      [
        [283, -28, 53, 0.07, 0.1],
        [346, -26.33, 43, 3.53, 2.12],
        [393, -20.91, 31, 3.11, 2.04],
        [438, -11.31, 18, 2.62, 1.31],
        [463, -7.92, 13, 0.069, 0.081],
      ],
      ember,
      side,
    )
    lit.foil(
      [
        [289, -27, 53, 0.07, 0.1],
        [341, -26.8, 46, 0.673, 0.47],
        [388, -21.4, 34.2, 0.693, 0.491],
        [429, -14.38, 21.46, 0.51, 0.369],
        [459, -8, 13.792, 0.091, 0.06],
      ],
      line,
      side,
      0.71,
      6,
    )
    body.foil(
      [
        [311, -25, 27, 0.126, 0.11],
        [349, -27, 18, 3.07, 6.58],
        [396, -25.627, 12, 3.18, 5.69],
        [435, -22.79, 7, 2.37, 3.693],
        [456, -20.72, 4, 0.073, 0.131],
      ],
      satin,
      side,
    )
    for (let i = 0; i < 23; i++) {
      const u = i / 22,
        x = 319 + 103 * u,
        y = -21 + 5.23 * u,
        z = 47.7 - 22 * u - 2.751 * u * u
      body.foil(
        [
          [x - 4, y - 4, z - 1.6, 0.01, 0.03],
          [x - 1, y - 0.048, z + 1.27, 2.61, 0.85],
          [x + 0.47, y + 3.42, z + 0.731, 1.97, 0.737],
          [x + 1.37, y + 7, z - 2.6, 0.09, 0.09],
        ],
        i % 5 ? iron : gold,
        side,
        0.8,
        6,
        2,
      )
    }
  }
}

// The two long gold shoulders on the lance hull converge on its
// upturned stem. The area projector has separate hinged shutters.
function prow(body, lit) {
  for (const side of flanks) {
    body.foil(
      [
        [257, 47, 73, 0.17, 1],
        [316, 56, 58, 8.18, 13.3],
        [366, 52, 46, 13.27, 13.4],
        [418, 46, 35, 13.9, 10.6],
        [464, 43, 19, 11.3, 7.811],
        [494, 46, 11, 6.1, 3.61],
        [509, 48, 9, 0.21, 0.24],
      ],
      blue,
      side,
      0.661,
    )
    body.foil(
      [
        [298, 61, 69, 0.1, 0.3],
        [350, 58.3, 57, 5.33, 7.8],
        [405, 50.2, 43.8, 6.1, 5.3],
        [452, 48, 27.7, 5.21, 4.051],
        [491, 49, 13.98, 3.412, 2.091],
        [509, 48, 9, 0.093, 0.113],
      ],
      bronze,
      side,
    )
    body.foil(
      [
        [288, 66, 66, 0.11, 0.07],
        [353, 59, 61, 1.77, 4.91],
        [403, 52, 47, 1.74, 2.99],
        [455, 49, 29.19, 1.331, 2.109],
        [495, 49, 14, 0.88, 1.04],
        [508, 48, 9, 0.06, 0.01],
      ],
      gold,
      side,
    )
    body.foil(
      [
        [347, 43, 57, 0.083, 0.044],
        [392, 38, 48, 1.4, 3.8],
        [432, 36, 36, 1.2, 4.1],
        [467, 36, 21.21, 1.02, 2.817],
        [502, 43, 10, 0.132, 0.09],
      ],
      satin,
      side,
    )
    lit.foil(
      [
        [312, 52, 67, 0.113, 0.1],
        [365, 48, 58, 0.623, 0.54],
        [412, 44, 46.48, 0.79, 0.502],
        [455, 43.1, 29.56, 0.718, 0.51],
        [484, 45, 18.118, 0.534, 0.392],
        [508, 48, 9, 0.08, 0.08],
      ],
      line,
      side,
      0.81,
      6,
    )
    for (let i = 0; i < 20; i++) {
      const u = i / 19,
        x = 366 + u * 99,
        z = 57.4 - 24.1 * u - 8.2 * u * u,
        y = 46.62 - 5.91 * u
      body.foil(
        [
          [x - 4, y - 8, z - 3, 0.04, 0.08],
          [x - 0.3, y - 4, z + 1.27, 1.31, 0.66],
          [x + 2.1, y + 1, z - 1.916, 0.051, 0.11],
        ],
        i % 4 ? iron : steel,
        side,
        0.57,
        6,
        3,
      )
    }
  }
}

// Violet capital ship. Six inlaid conductors follow the long central
// prow; the gold spine and the split side returns stay visible.
function cathedral(body, lit) {
  for (const side of flanks) {
    body.foil(
      [
        [246, 18, 78, 0.13, 0.1],
        [317, 23, 64, 12.7, 12.81],
        [371, 17, 49, 11.81, 12.34],
        [416, 10.7, 36, 12, 10.74],
        [463, 4, 22, 11.83, 7.738],
        [495, 1.1, 13.4, 8.11, 5.44],
        [516, 0, 8, 0.08, 0.07],
      ],
      iron,
      side,
      0.87,
    )
    body.foil(
      [
        [286, 33, 80, 0.134, 0.4],
        [354, 28, 59, 4.24, 8.413],
        [405, 20, 42, 4.36, 6.57],
        [463, 12.81, 25.11, 3.427, 4.33],
        [501, 5.62, 12.91, 2.43, 3.12],
        [516, 0, 8, 0.07, 0.09],
      ],
      satin,
      side,
    )
    body.foil(
      [
        [289, 33, 81, 0.161, 0.069],
        [352, 29, 62, 2.1, 5.896],
        [408, 21, 43, 1.83, 4.614],
        [464, 13.1, 24.41, 1.66, 3.3],
        [501, 7, 13.7, 0.96, 2.012],
        [516, 0, 8, 0.07, 0.06],
      ],
      gold,
      side,
    )
    for (const [k, y] of [-1, 0, 1].entries()) {
      const rail = [
        [317, 24 + 7 * y, 76, 0.22, 0.11],
        [366, 17.9 + 7 * y, 61.42, 1.25, 1.742],
        [413, 10.33 + 6 * y, 46.3, 1.217, 1.43],
        [462, 5.2 + 4.7 * y, 29.66, 1.03, 1.36],
        [497, 1.641 + 3.2 * y, 17.6, 0.917, 1],
        [512, 2.67 * y, 10.3, 0.071, 0.101],
      ]
      body.foil(rail, k === 1 ? gold : blue, side, 0.63, 8)
      lit.foil(
        rail.map(([x, y, z, h, w]) => [x, y, z + w, h * 0.428, w * 0.223]),
        line,
        side,
        0.87,
        6,
      )
    }
    for (let k = 0; k < 12; k++) {
      const x = 427 + 5.658 * k,
        z = 40.91 - 1.874 * k
      lit.foil(
        [
          [x, -1, z, 0.1, 0.1],
          [x + 0.33, 0.117, z, 0.369, 0.437],
          [x + 0.386, 1.41, z, 0.083, 0.09],
        ],
        lamp,
        side,
        0.871,
        5,
        2,
      )
    }
  }
}

// All profiles below are fractions of the optical travel and half-span.
// The last hot surface is recessed behind x = 1. The rim is continuous
// with the bow, with two brake shoes flanking the swivelling glass.
function mirror(body, lit, r, h, style) {
  const beam = style === 'beam'
  const end = style === 'end'
  const cone = style === 'cone'
  const shape = end
    ? { petals: 3, rise: 0.164, power: 1 }
    : beam
      ? { petals: 2, rise: 0.047, power: 1.33 }
      : cone
        ? { petals: 2, power: 0.53 }
        : { petals: 2, power: 1.41 }
  function metal(c, rows) {
    const sheet = c === line || c === focus ? lit : body
    sheet.vault(
      rows.map(([x, y, z, k = 0]) => [x * h, y * r, z * r, k * h]),
      c,
      shape,
    )
  }
  if (beam) {
    // Tall scan slit beneath the bifurcated stem. Hide the traverse
    // in a dark saddle. Only the two edges of the mirror catch light.
    metal(iron, [
      [-1.12, 0.69, 0.56],
      [-0.47, 0.91, 0.84],
      [0.23, 0.949, 0.727],
      [0.72, 0.802, 0.512, 0.09],
      [0.936, 0.688, 0.342, 0.051],
      [0.944, 0.593, 0.298, 0.051],
      [0.761, 0.541, 0.217],
      [0.233, 0, 0],
    ])
    metal(wine, [
      [-0.27, 0.967, 0.841],
      [0.097, 1, 0.799],
      [0.446, 0.933, 0.673, 0.052],
      [0.763, 0.769, 0.498, 0.073],
      [0.849, 0.702, 0.413, 0.077],
      [0.707, 0.731, 0.434, 0.069],
    ])
    metal(bronze, [
      [0.751, 0.779, 0.503, 0.074],
      [0.81, 0.753, 0.482, 0.074],
      [0.854, 0.719, 0.425, 0.072],
      [0.826, 0.676, 0.393, 0.072],
    ])
    metal(seam, [
      [0.853, 0.718, 0.427, 0.072],
      [0.934, 0.676, 0.365, 0.056],
      [0.951, 0.58, 0.299, 0.048],
      [0.766, 0.478, 0.217],
    ])
    metal(ember, [
      [0.874, 0.562, 0.273, 0.044],
      [0.919, 0.571, 0.293, 0.051],
      [0.933, 0.536, 0.241, 0.049],
      [0.81, 0.491, 0.215, 0.012],
    ])
    metal(line, [
      [0.899, 0.548, 0.251, 0.049],
      [0.927, 0.526, 0.241, 0.041],
      [0.914, 0.512, 0.208, 0.044],
    ])
    metal(satin, [
      [0.914, 0.512, 0.208, 0.044],
      [0.826, 0.487, 0.172, 0.043],
      [0.679, 0.368, 0.161],
    ])
    metal(focus, [
      [0.731, 0.441, 0.162],
      [0.896, 0.381, 0.107],
      [0.919, 0, 0],
    ])
  } else if (end) {
    // Three fluted abutments taper to a dark central recess. The
    // return edge of each gold arch projects past the violet inlay.
    metal(iron, [
      [-0.8, 0.81, 0.74],
      [-0.149, 0.92, 0.94],
      [0.274, 0.826, 0.862, 0.091],
      [0.612, 0.695, 0.69, 0.17],
      [0.781, 0.586, 0.582, 0.203],
      [0.786, 0.493, 0.49, 0.207],
      [0.61, 0.476, 0.453, 0.113],
      [0.314, 0, 0],
    ])
    metal(ceramic, [
      [-0.12, 0.936, 0.938],
      [0.193, 0.907, 0.904, 0.062],
      [0.514, 0.802, 0.778, 0.167],
      [0.687, 0.675, 0.692, 0.185],
      [0.663, 0.584, 0.591, 0.188],
    ])
    metal(gold, [
      [0.446, 0.84, 0.817, 0.142],
      [0.519, 0.792, 0.788, 0.177],
      [0.543, 0.744, 0.75, 0.178],
    ])
    metal(bronze, [
      [0.663, 0.68, 0.697, 0.19],
      [0.704, 0.645, 0.661, 0.192],
      [0.772, 0.61, 0.603, 0.197],
      [0.791, 0.562, 0.574, 0.198],
      [0.749, 0.549, 0.551, 0.197],
    ])
    metal(seam, [
      [0.702, 0.581, 0.609, 0.189],
      [0.803, 0.547, 0.542, 0.193],
      [0.813, 0.436, 0.431, 0.183],
      [0.662, 0.37, 0.362, 0.117],
      [0.541, 0, 0],
    ])
    metal(line, [
      [0.788, 0.551, 0.551, 0.197],
      [0.809, 0.517, 0.52, 0.186],
      [0.81, 0.502, 0.493, 0.18],
    ])
    metal(steel, [
      [0.726, 0.438, 0.441, 0.108],
      [0.769, 0.427, 0.425, 0.103],
      [0.801, 0.38, 0.379, 0.093],
      [0.744, 0.313, 0.332, 0.091],
      [0.647, 0.258, 0.277, 0.081],
    ])
    metal(line, [
      [0.722, 0.322, 0.337, 0.09],
      [0.743, 0.299, 0.311, 0.071],
      [0.707, 0.257, 0.268, 0.057],
    ])
    metal(focus, [
      [0.623, 0.282, 0.278],
      [0.765, 0.161, 0.159],
      [0.799, 0, 0],
    ])
  } else {
    // Long accelerator blades and the wide mouth of the disperser
    // share a base casting on this hull. Their exit profiles differ.
    const d = cone ? 0.801 : 0.371
    const w = cone ? 0.78 : 1.071
    metal(blue, [
      [-0.97, 1.19, 1.1],
      [-0.246, 1.04, 1.019],
      [0.22, 0.827, 0.89],
      [0.671, d * 1.08, w * 0.88, -0.067],
      [0.912, d, w * 0.754, -0.077],
      [0.918, d * 0.7, w * 0.647, -0.076],
      [0.446, d * 0.444, w * 0.49],
      [0.261, 0, 0],
    ])
    metal(satin, [
      [-0.45, 1.119, 1.061],
      [-0.094, 1.016, 1.036],
      [0.173, 0.904, 1],
      [0.391, 0.702, 0.917, -0.043],
      [0.496, d * 0.737, w * 0.653, -0.093],
    ])
    metal(iron, [
      [0.107, 0.951, 1.021],
      [0.346, 0.767, 1, -0.066],
      [0.631, d * 1.106, w * 0.941, -0.092],
      [0.847, d * 1.034, w * 0.863, -0.113],
      [0.868, d * 0.76, w * 0.674, -0.112],
      [0.629, d * 0.739, w * 0.616, -0.091],
    ])
    metal(bronze, [
      [0.676, d * 1.09, w * 0.931, -0.089],
      [0.773, d * 1.093, w * 0.902, -0.104],
      [0.846, d * 1.048, w * 0.873, -0.107],
      [0.866, d * 0.986, w * 0.794, -0.108],
      [0.794, d * 0.894, w * 0.77, -0.09],
    ])
    metal(seam, [
      [0.781, d * 1.012, w * 0.816, -0.107],
      [0.871, d * 0.958, w * 0.791, -0.093],
      [0.88, d * 0.796, w * 0.651, -0.074],
      [0.561, d * 0.637, w * 0.531, -0.056],
      [0.41, 0, 0],
    ])
    metal(gold, [
      [0.852, d * 0.946, w * 0.818, -0.108],
      [0.887, d * 0.904, w * 0.796, -0.102],
      [0.896, d * 0.846, w * 0.77, -0.087],
      [0.823, d * 0.828, w * 0.736, -0.083],
    ])
    metal(line, [
      [0.837, d * 0.808, w * 0.691, -0.078],
      [0.887, d * 0.75, w * 0.651, -0.076],
      [0.881, d * 0.71, w * 0.638, -0.076],
    ])
    metal(steel, [
      [0.868, d * 0.72, w * 0.647, -0.071],
      [0.795, d * 0.592, w * 0.546, -0.061],
      [0.757, d * 0.551, w * 0.512, -0.041],
      [0.671, d * 0.442, w * 0.416],
    ])
    metal(focus, [
      [0.711, d * 0.54, w * 0.51],
      [0.839, d * 0.341, w * 0.332],
      [0.861, 0, 0],
    ])
    if (!cone)
      for (const side of flanks) {
        const rail = [
          [-5, 0, 12, 3.31, 1.11],
          [0.112 * h, 0, 13, 4.41, 2.05],
          [0.64 * h, 0, 13.29, 3.88, 1.66],
          [0.93 * h, 0, 12.677, 2.06, 1.18],
          [1.151 * h, 0, 10.83, 0.17, 0.082],
        ]
        body.foil(rail, blue, side, 0.615)
        body.foil(
          rail.map(([x, y, z, y1, z1]) => [x, y + 0.713 * y1, z, 0.319 * y1, 0.929 * z1]),
          gold,
          side,
        )
        lit.foil(
          rail.map(([x, y, z, y1, z1]) => [x, y, z + z1, 0.132 * y1, 0.135 * z1]),
          line,
          side,
          0.711,
          6,
        )
      }
  }
}

// A cup cut into the centre of the host plate, with an actual clear
// bore. The innermost reflective element sits just behind the exit.
function throat(body, lit, r, h) {
  const sectors = 14
  const trim = bronze
  body.revolve(
    [
      [-r * 0.64, r * 0.63],
      [-r * 0.21, r * 0.911],
      [h * 0.14, r * 0.95],
      [h * 0.54, r * 0.84],
      [h * 0.92, r * 0.712],
      [h * 0.947, r * 0.611],
      [h * 0.63, r * 0.541],
      [h * 0.347, r * 0.55],
      [h * 0.254, 0],
    ],
    iron,
    0,
    tau,
    64,
  )
  body.ring(0.27 * h, 0.916 * r, 0.093 * h, 0.106 * r, trim)
  body.ring(0.71 * h, 0.804 * r, 0.071 * h, 0.124 * r, steel)
  body.ring(0.92 * h, 0.69 * r, 0.075 * h, 0.096 * r, gold)
  body.ring(0.86 * h, 0.647 * r, 0.058 * h, 0.118 * r, seam)
  lit.ring(0.837 * h, 0.564 * r, 0.031 * h, 0.061 * r, line)
  body.ring(0.599 * h, 0.556 * r, 0.177 * h, 0.068 * r, satin)
  for (let i = 0; i < sectors; i++) {
    const span = tau / sectors,
      a = span * i
    body.ring(0.712 * h, 0.544 * r, 0.061 * h, 0.106 * r, i % 2 ? gold : trim, a, span * 0.846, 6)
    body.ring(0.37 * h, 0.872 * r, 0.611 * h, 0.158 * r, i % 3 ? trim : gold, a, span * 0.696, 7, -0.162 / r)
    lit.ring(0.808 * h, 0.72 * r, 0.093 * h, 0.072 * r, line, a + 0.741 * span, span * 0.173, 3)
  }
  body.revolve(
    [
      [0.31 * h, 0.48 * r],
      [0.42 * h, 0.41 * r],
      [0.44 * h, 0],
    ],
    seam,
  )
  lit.ring(0.531 * h, 0.423 * r, 0.107 * h, 0.071 * r, line)
  lit.revolve(
    [
      [0.516 * h, 0.336 * r],
      [0.612 * h, 0.191 * r],
      [0.637 * h, 0],
    ],
    focus,
  )
}

function apertureRing(body, lit, r, h, n) {
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n,
      step = tau / n
    // Matched blades are milled from one curved profile. Their edges
    // roll into an open centre and never cross the optical axis.
    body.revolve(
      [
        [0.446 * h, 0.422 * r],
        [0.752 * h, 0.445 * r],
        [0.827 * h, 0.407 * r],
        [0.834 * h, 0.353 * r],
        [0.582 * h, 0.281 * r],
        [0.446 * h, 0.301 * r],
        [0.446 * h, 0.422 * r],
      ],
      i % 3 ? steel : gold,
      a,
      0.847 * step,
      5,
      0.427 / h,
    )
    lit.ring(0.697 * h, 0.354 * r, 0.106 * h, 0.049 * r, line, a + 0.04, 0.342 * step, 4, 0.427 / h)
  }
}

function wing(body, lit, side) {
  // Nested along the gold hull at rest; hinge about the buried end.
  const rows = [
    [0, 0, 0, 1.2, 0.7],
    [23, 1.27, 1.86, 5.643, 3.44],
    [68, 2.44, 2.41, 7.5, 4.86],
    [111, 1.21, 1.92, 5.18, 3.078],
    [148, -1.38, 0, 2, 1.77],
    [164, -2.2, -1, 0.043, 0.082],
  ]
  body.foil(rows, blue, side)
  body.foil(
    rows.map(([x, y, z, h, w]) => [x, y + 0.756 * h, z + 0.597 * w, 0.34 * h, 0.67 * w]),
    gold,
    side,
    0.71,
    10,
  )
  lit.foil(
    rows.map(([x, y, z, h, w]) => [x, y + 0.12 * h, z + 1.031 * w, 0.13 * h, 0.104 * w]),
    line,
    side,
    0.74,
    6,
  )
  for (let i = 0; i < 19; i++) {
    const x = 29 + 5.41 * i
    body.foil(
      [
        [x - 5, -1, 3, 0.08, 0.12],
        [x, -3.5, 6, 1.37, 0.846],
        [x + 3, -2.156, 5.42, 0.061, 0.104],
      ],
      i % 5 ? iron : gold,
      side,
      0.689,
      6,
      2,
    )
  }
}
function point(actor, p) {
  return p.clone().multiplyScalar(actor.size).applyQuaternion(actor.obj.quaternion).add(actor.obj.position)
}

// The exhibition Titan has three launch cells in the existing prow.
// Cell centres are in hull lengths, shared by the steel and ejectors.
export const cruiseCells = [0, 1, 2].map((i) => {
  const angle = i * tau / 3
  return V(0, 0.0071 * Math.cos(angle), 0.0071 * Math.sin(angle))
})

function magazine(body, lit, r, h) {
  // Recessed breech, stepped blast shields and independent guide rails.
  body.revolve([[-h, r * .94], [1, r], [3, r * .92], [3, 0]], iron)
  for (let i = 0; i < 24; i++) {
    const angle = i * tau / 24
    body.revolve([[1, r], [4, r * .98], [12, r * .88], [13, r * .81], [3, r * .83]],
      i % 4 ? steel : gold, angle, .234, 4)
    lit.revolve([[6, r], [6.32, r]], line, angle, .182, 4)
  }
  for (const cell of cruiseCells) {
    const y = cell.y * 1000, z = cell.z * 1000
    const cast = (mesh, ring, tint, turn = 0, arc = tau, count = 40) =>
      mesh.revolve(ring, tint, turn, arc, count, 0, y, z)
    cast(body, [[2, 4.85], [9, 4.74], [13, 4.23], [h, 3.87], [h, 3.04], [3, 3.04], [3, 0]], iron)
    cast(body, [[11, 4.65], [13, 4.61], [14, 4.26]], bronze)
    cast(body, [[15, 4.18], [h, 3.95], [h, 3.45], [17.71, 3.11]], ceramic)
    for (let i = 0; i < 8; i++) {
      const turn = i * tau / 8
      cast(body, [[4, 3.13], [4, 2.71], [16, 2.71], [h, 3.06]], steel, turn, .142, 4)
      cast(lit, [[17.5, 3.15], [h, 3.17]], line, turn + .16, .41, 5)
      cast(body, [[7, 4.93], [11, 4.81], [15, 4.29], [17, 4.11]], satin, turn, .18, 4)
    }
  }
}

export function optic(actor, spec) {
  const root = actor.obj,
    key = root.name
  const small = !spec
  const round = key === 'spool' || key === 'pulse'
  const { x, y, bore, radius, hue } = spec || { y: 0, radius: 5.13, hue: 0xffb481 }
  const seat = actor.skin.bore(V(0, y, 0), X)
  if (!seat) throw Error('缺少炮膛 ' + key)
  const mount = seat.point.clone()
  if (spec) mount.x = x - bore
  const size = small ? 5.13 : radius
  const height = small ? 3.8 : bore * 1000
  const { make, current } = castings(actor, hue)
  const fins = []
  if (key === 'beam' || key === 'lance' || key === 'cone' || key === 'end') {
    const form = key === 'beam' ? keel : key === 'end' ? cathedral : prow
    make(root, 'skin:' + key, '一体式导能脊', form)
  }
  if (round) make(root, 'forks', '导能叉', tuning)
  if (key === 'cone') {
    for (const side of flanks) {
      const node = make(root, 'guide' + side, '偏转翼', (body, lit) => wing(body, lit, side))
      node.position.set(0.342, 0.048, 0.047 * side)
      fins.push({ side, node })
    }
  }
  const tubes = key === 'end' && actor.model === 213
  const gun = make(root, tubes ? 'cruise' : small ? 'port' : 'optic:' + key, tubes ? '三联巡航弹舱' : '轴向光室', (body, lit) => {
    if (tubes) return magazine(body, lit, size, height)
    if (small) {
      body.revolve(
        [
          [-2, 1.6],
          [0.65, 5.13],
          [2.271, 4.613],
          [3.8, 2.9],
          [3.7, 2.227],
          [1.26, 2.071],
          [0.39, 0],
        ],
        iron,
        0,
        tau,
        12,
      )
      body.ring(2.882, 3.893, 0.481, 1.01, bronze, 0, tau, 12)
      lit.revolve(
        [
          [1.296, 2.121],
          [1.97, 0],
        ],
        focus,
        0,
        tau,
        12,
      )
    } else if (round) throat(body, lit, size, height)
    else mirror(body, lit, size, height, key)
  })
  gun.position.copy(mount)
  const iris = round
    ? make(gun, 'iris:' + key, '聚焦叶片', (body, lit) => apertureRing(body, lit, size, height, 9))
    : null
  const tip = new T.Object3D()
  tip.name = tubes ? '弹舱口基准面' : '出射面'
  tip.quaternion.setFromUnitVectors(Z, X)
  tip.position.x = height * 0.001
  gun.add(tip)
  const inv = new T.Quaternion()
  const local = V()
  function charge(heat) {
    current.value = heat
    if (iris) iris.rotation.x = smooth(heat, 0, 1) * 1.731
    for (const { side, node } of fins) node.rotation.y = side * (0.246 - 0.803 * smooth(heat, 0.137, 0.954))
  }
  function park() {
    gun.quaternion.identity()
    charge(0)
  }
  function aim(direction, heat = 0) {
    local.copy(direction).applyQuaternion(inv.copy(root.quaternion).invert()).normalize()
    gun.quaternion.setFromUnitVectors(X, local)
    charge(heat)
    return tip.getWorldPosition(V())
  }
  park()
  return {
    gun,
    tip,
    seat: seat.point,
    pivot: mount,
    aim,
    park,
    reach: actor.size * height * 0.001,
    point: () => point(actor, mount),
  }
}
