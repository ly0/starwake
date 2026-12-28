// node tools/ship/railpress.mjs after installing the handbook dependencies.
// Stamp absolute coordinates onto the folds of the pans and the curved
// shell. No written labels or inspection marks are baked into the grime.
import { start, stamp, turn, stud, hatch, grille, finish, writeSheet } from './diestock.mjs'

const sides = [-1, 1]

function label(x, y, width, rows = 3) {
  stamp(x, y, width, 0.685, -0.051, 0.21, 0.064)
  for (let i = 0; i < rows; i++) {
    const w = width * (0.86 - 0.139 * i)
    stamp(x - 0.41 * width + 0.5 * w, y + 0.194 - 0.181 * i, w, 0.076, 0.013, 0.83, 0.03)
  }
  stamp(x + width * 0.29, y - 0.192, width * 0.166, 0.106, 0.016, 0.62)
}
function clamp(x, y, r) {
  turn(x, y, r, -0.091, 0.11)
  turn(x, y, r * 0.931, 0.029, 0.72)
  turn(x, y, r * 0.796, -0.047, 0.278)
  turn(x, y, r * 0.651, 0.067, 0.619)
  turn(x, y, r * 0.547, 0.069, 0.27)
  for (let j = 0; j < 8; j++) {
    const a = Math.PI * 0.25 * j
    stud(x + Math.sin(a) * r * 0.769, y + Math.cos(a) * r * 0.769, 0.112)
  }
  stamp(x, y, r * 0.772, r * 0.314, 0.17, 0.79, 0.092, 0.041, 0.51)
}
function edge(x, y, a, b, cut = 0.179) {
  stamp(x, y, a, b, -0.048, 0.201, cut)
  stamp(x, y, a - 0.112, b - 0.112, 0.028, 0.651, cut)
  stamp(x, y, a - 0.229, b - 0.229, 0.004, 0.489, cut)
}

// Pilot deck, x = 20..46. Two separate enclosures behind the bumper.
start(26, 16, 4)
edge(0.03, 10.09, 24.88, 10.13, 0.81)
for (let i = 0; i < 16; i++) {
  const x = i * 1.53 - 11.4
  stud(x, 5.79, 0.09)
  stud(x, 12.311, 0.106)
  if (i < 3 || i > 7) stamp(x, 18.44, 0.94, 0.071, -0.101, 0.211)
}
for (let i = 0; i < 4; i++) {
  const x = -10.86 + i * 1.197
  hatch(x, 11.37, 1.16, 9.211)
  for (let k = 0; k < 9; k++) stamp(x, 7.79 + k * 0.887, 0.69, 0.21, -0.061, 0.061, 0.072)
}
edge(-4.33, 13.91, 3.17, 6.66, 0.31)
label(-4.31, 12.56, 1.711)
for (let i = 0; i < 6; i++) {
  const x = -2.112 + 2.27 * i
  hatch(x, 10.11, 2.291, 1.678)
  stamp(x, 10.12, 1.85, 0.864, 0.057, i % 2 ? 0.73 : 0.671, 0.16)
}
grille(5.28, 7.72, 5.26, 2.336, 7)
edge(1.345, 7.794, 2.211, 2.194)
label(1.315, 8.12, 1.47)
edge(10.496, 8.261, 3.87, 4.57, 0.54)
clamp(10.53, 8.18, 1.198)
stamp(-0.096, 17.911, 12.76, 0.072, -0.074, 0.188)
for (const s of sides) {
  for (let i = 0; i < 3; i++) {
    const x = -3.77 + i * 3.71
    hatch(x, 12 + s * 5.44, 3.62, 2.693)
    for (let j = -3; j < 4; j++) stamp(x + j * 0.314, 12 + s * 5.44, 0.156, 1.461, 0.13, 0.64, 0.034)
  }
}
finish(0)

// Two rolled edges, three stages of liner wear under the material stream.
start(30, 14, 5)
for (let i = 0; i < 7; i++) {
  const x = (i - 3) * 4.67
  edge(x, 12.36, 4.586, 8.71, 0.332)
  for (const s of sides) {
    stamp(x + s * 1.922, 12.38, 0.137, 7.83, 0.118, 0.718, 0.044)
    for (let k = 0; k < 6; k++) stud(x + s * 1.686, 9.07 + k * 1.341, 0.09)
    stamp(x, 12.38 + s * 3.47, 2.76, 0.102, -0.082, 0.239)
  }
  if (i === 0 || i === 6) continue
  hatch(x, 14.69, 2.51, 1.6)
  stamp(x, 14.69, 1.83, 0.61, 0.071, 0.489, 0.137)
  if (i % 2) label(x, 13.369, 2.43)
  else {
    for (let k = 0; k < 5; k++) stamp(x - 0.97 + k * 0.497, 12.3, 0.107, 1.34, -0.064, 0.192, 0.049)
  }
  for (let j = 0; j < 3; j++) stamp(x, 9.769 + j * 0.271, 2.52, 0.111, 0.088, 0.69, 0.055)
}
for (let i = 0; i < 12; i++) {
  const x = (i - 5.5) * 2.411
  edge(x, 17.112, 2.326, 0.878, 0.13)
  for (const s of sides) stud(x + s * 0.753, 17.133, 0.097)
}
finish(1)

// End pressure doors, two valve cupboards and jacking points.
start(18, 24, -17)
edge(0, -5.71, 15.07, 20.661, 1.93)
for (let j = 0; j < 2; j++) {
  for (const s of sides) {
    const z = s * (2.41 + 3.171 * j)
    hatch(z, -11.11, 3.076, 4.033)
    for (let k = 0; k < 5; k++) stamp(z, -12.3 + k * 0.589, 1.896, 0.248, -0.19, 0.087, 0.086)
    hatch(z, 2.343, 2.983, 2.776)
    stamp(z, 2.142, 1.808, 1.337, -0.161, 0.093, 0.082)
    for (let k = 0; k < 6; k++) stamp(z - 0.782 + 0.31 * k, 2.13, 0.123, 1.16, 0.098, 0.586)
  }
}
for (const s of sides) {
  const z = 4.844 * s
  edge(z, -5.11, 4.79, 6.94, 0.47)
  clamp(z, -6.09, 1.436)
  hatch(z, -2.69, 4.39, 1.716)
  label(z, -2.61, 2.142)
  for (let i = 0; i < 11; i++) stud(s * 7.113, -13.19 + i * 1.412, 0.142)
  for (let i = 0; i < 3; i++) stamp(s * (3.31 + i * 1.424), -14.2, 1.017, 1.02, 0.154, 0.712, 0.171)
}
grille(0, -4.761, 4.36, 8.431, 18)
label(0, 0.112, 2.212)
finish(2)

// Unrolled service tank. A stack of four seams across each hoop.
const turnSpan = 2 * Math.PI * 7.82
start(38, turnSpan, -turnSpan / 2)
for (let j = 0; j < 8; j++) {
  const y = turnSpan * ((j + 0.5) / 8 - 0.5)
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 9.46
    edge(x, y, 9.42, turnSpan / 8 - 0.063, 0.143)
    for (const s of sides) {
      for (let k = 0; k < 6; k++) stud(x + s * 4.276, y + (0.97 * k - 2.425), 0.117)
      stamp(x, y + 2.68 * s, 7.294, 0.137, -0.085, 0.126)
    }
    const mid = x - (i < 2 ? -1 : 1)
    if ((j + i) % 4 === 1) {
      hatch(mid, y, 3.38, 3.92)
      clamp(mid, y, 1.316)
    } else if ((j + i) % 2) {
      hatch(mid, y - 0.174, 5.063, 3.819)
      label(mid, y - 0.869, 2.96)
      for (let k = -2; k <= 2; k++) stamp(mid + k * 0.592, y + 0.469, 0.28, 1.109, 0.068, 0.63, 0.061)
    } else {
      for (const s of sides) stamp(x + s * 2.61, y, 0.192, 4.498, 0.043, 0.667)
    }
  }
}
finish(3)
await writeSheet('web/media/yards/railpress.webp')
