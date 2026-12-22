// Old valley crowns grow around bent stems or replace a damaged top.
// All lengths are in the planted tree's own radius and height. Construct
// the same fork graph in every level, including the atlas pass.
import * as T from 'three'
import { jitter, saturate, tau } from './crust.js'
import { woodyLimbs } from './laterals.js'

const { sin, cos, hypot, min, max, atan2 } = Math
const move = ([x, y, z], a, r, h) => [x + r * sin(a), y + h, z + r * cos(a)]
const limit = ([x, y, z]) => {
  const s = max(1, hypot(x, z) / 0.998)
  return [x / s, min(1, max(0.002, y)), z / s]
}
const point = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
function at(stem, y) {
  let i = 1
  while (i + 1 < stem.length && stem[i][1] < y) i++
  return point(stem[i - 1], stem[i], saturate((y - stem[i - 1][1]) / (stem[i][1] - stem[i - 1][1])))
}

// Parallel transport of the cross-section keeps grooves in the bark
// continuous through a bend. Form tubes in approximately metric space,
// so that even a nearly horizontal arm has a round cut end.
function timber(positions, triangles, put, bark) {
  return (chain, sides, ribs = 0, dry = 0) => {
    const tangent = new T.Vector3(),
      u = new T.Vector3(1, 0, 0),
      v = new T.Vector3()
    const previous = new T.Vector3()
    const bend = new T.Quaternion()
    const d = new T.Vector3()
    // Normals are stored in the same planting coordinates as the tree,
    // so the inverse transpose of the instance carries them back to space.
    const planting = (x, y, z) => {
      const length = hypot(x, y * 3.2, z)
      return [x / length, (3.2 * y) / length, z / length]
    }
    const row = sides + 1
    for (let k = 0; k < chain.length; k++) {
      const p = chain[k],
        a = chain[max(0, k - 1)],
        b = chain[min(chain.length - 1, k + 1)]
      tangent.set(b[0] - a[0], (b[1] - a[1]) * 3.2, b[2] - a[2]).normalize()
      if (k) u.applyQuaternion(bend.setFromUnitVectors(previous, tangent))
      else {
        if (Math.abs(tangent.x) > 0.75) u.set(0, 0, 1)
        u.addScaledVector(tangent, -u.dot(tangent)).normalize()
      }
      v.crossVectors(tangent, u)
      previous.copy(tangent)
      const start = positions.length / 3
      const center = p.slice(0, 3)
      const cap = k === chain.length - 1 ? [] : null
      for (let j = 0; j <= sides; j++) {
        const s = j % sides,
          theta = (tau * s) / sides + 0.14 * k * min(1, ribs)
        d.copy(u).multiplyScalar(cos(theta)).addScaledVector(v, sin(theta))
        const lobe = s % 2 ? 0.13 : 1.13 + 0.38 * jitter(3431 + s * 197)
        const width =
          p[3] * (1 + 0.057 * jitter(s * 56 + 2309 + k * 19) + ribs * lobe * saturate((0.18 - p[1]) * 6))
        // The splinters run along the grain even on a sideways stub.
        const cut = cap ? dry * (ribs ? min(0.065, p[3] * 2.6) : p[3] * 0.35) * jitter(137 * s + 421) : 0
        const xyz = [
          p[0] + width * d.x + cut * tangent.x,
          min(1, p[1] + (width * d.y + cut * tangent.y) / 3.2),
          p[2] + width * d.z + cut * tangent.z,
        ]
        if (cap && s === j) cap.push(xyz)
        const light =
          (0.5 + 0.54 * saturate((p[1] + 0.045) * 4)) *
          (0.93 + 0.1 * lobe + 0.47 * dry + 0.099 * jitter(s * 93 + k))
        put(
          xyz,
          bark,
          planting(d.x, d.y, d.z),
          0.048 + (0.375 * j) / sides,
          0.061 + 0.368 * saturate((p[1] + 0.176) / 1.176),
          light,
          center,
        )
        if (k && j) {
          const n = start + j
          triangles.push(n - row - 1, n - row, n, n, n - 1, n - row - 1)
        }
      }
      if (cap) {
        const end = positions.length / 3
        const n = planting(tangent.x, tangent.y, tangent.z)
        for (let j = 0; j < sides; j++) {
          put(
            cap[j],
            bark,
            n,
            0.241 + 0.16 * cos((j * tau) / sides),
            0.238 + 0.16 * sin((j * tau) / sides),
            1.37 + 0.38 * dry,
            center,
          )
        }
        put(center, bark, n, 0.241, 0.238, 1.91 + 0.61 * dry, center)
        for (let j = 0; j < sides; j++) triangles.push(end + j, end + ((j + 1) % sides), end + sides)
      }
    }
  }
}
const stems = [
  [
    [0, 0.062, 0, 0.063],
    [0.027, 0.264, 0.003, 0.053],
    [-0.036, 0.516, 0.012, 0.041],
    [0.038, 0.67, -0.027, 0.039],
    [0.059, 0.778, -0.009, 0.032],
  ],
  [
    [0, 0.062, 0, 0.061],
    [-0.027, 0.343, 0.009, 0.048],
    [0.038, 0.539, 0.004, 0.037],
    [-0.021, 0.76, 0.026, 0.027],
    [0.016, 0.922, 0.005, 0.015],
    [0.127, 0.989, -0.021, 0.004],
  ],
  [
    [0, 0.061, 0, 0.076],
    [-0.043, 0.151, 0.02, 0.055],
    [0.024, 0.269, 0.064, 0.046],
    [0.161, 0.413, 0.063, 0.039],
    [0.229, 0.578, -0.044, 0.024],
    [0.199, 0.834, -0.074, 0.011],
  ],
  [
    [0, 0.072, 0, 0.082],
    [0.017, 0.252, -0.02, 0.067],
    [0.02, 0.543, 0.046, 0.06],
    [0.103, 0.691, 0.083, 0.042],
    [0.071, 0.834, 0.087, 0.035],
    [0.148, 0.9851, 0.115, 0.026],
  ],
]
const palette = [
  [0x8a7668, 0x15362e, 0x63845d],
  [0x736657, 0x0d332d, 0x508270],
  [0xa39c8e, 0x692d22, 0xbd701e],
  [0xb6ad98, 0x294135, 0x7f9659],
]

export function oldCrown(lod, v) {
  const kind = v - 6
  const broad = kind === 2,
    broken = kind === 0,
    high = kind === 1,
    snag = kind === 3
  const [bark, cold, lit] = palette[kind].map((x) => new T.Color(x))
  const positions = [],
    indices = [],
    normals = [],
    colors = [],
    uv = [],
    spines = [],
    phases = []
  let phase = -2
  function put(p, q, n, a, b, light = 1, pivot = p) {
    positions.push(...p)
    colors.push(q.r * light, q.g * light, q.b * light)
    normals.push(...n)
    uv.push(a, b)
    spines.push(...pivot)
    phases.push(phase)
  }
  const tube = timber(positions, indices, put, bark)
  const detail = lod === 3 ? woodyLimbs(positions, indices, put, bark) : null
  const w = [1, 0.84, 0.85, 1.1][kind]
  const bole = [
    [0, -0.176, 0, 0.146 * w],
    [0, -0.008, 0, 0.113 * w],
    [0, 0.012, 0, 0.077 * w],
    ...stems[kind],
  ]
  if (lod === 1) tube(bole, 12, 0.94, snag ? 0.95 : broken ? 0.53 : 0)
  let seed = 94822 + v * 9381,
    id = 0
  const next = () => jitter(++seed)
  // Each spray is tethered to one exact point on a fork or on the bole.
  // Use a shared seed, including for the branches which this draw omits.
  function spray(p, a, r, lift, sag, breadth, weight, main) {
    const i = ++id
    const angle = a + 0.32 * jitter(7683 + 127 * i)
    const tip = limit(move(p, angle, r, lift))
    const reach = hypot(tip[0] - p[0], tip[2] - p[2])
    const bow = move(point(p, tip, 0.535), a + 1.571, r * 0.094 * jitter(83216 + i * 437), sag)
    const mid = main ? point(p, tip, 0.5) : limit(bow)
    if (!detail && main !== (lod === 1)) return
    const tint = cold.clone().lerp(lit, saturate(0.68 * weight + 0.17 + 0.13 * jitter(1786 + i * 842)))
    const side = tint.clone().lerp(lit, 0.32 + 0.17 * jitter(97627 + i * 689))
    const axis = broad ? 0.75 : i % 2 ? 0.25 : 0.75
    phase = jitter(7885 + 1341 * v + i * 539)
    if (detail) {
      detail.close(16000 * v + i * 129, broad, axis, p, mid, tip, reach, weight, tint, side)
      return
    }
    // Roll and bend the two halves separately. Both retreat to the same
    // centre line as their extra wood and small leaflets disappear.
    const yaw = atan2(tip[0] - p[0], tip[2] - p[2])
    for (const sign of [-1, 1]) {
      const edge = axis + 0.243 * sign
      for (const [j, q] of [p, mid, tip].entries()) {
        // The sprays which remain at ridge distance have a straight
        // rachis, so the middle pair would be an extra row on a line.
        if (main && j === 1) continue
        const turn = yaw + sign * (1.53 - 0.31 * (j - 1)) + 0.29 * phase
        const flat = breadth * (main ? (j ? 0.862 : 0.518) : [0.24, 1, 0.69][j])
        const fall =
          flat * (broad ? 0.18 * sign * phase - 0.113 : high ? -0.38 : -0.19) +
          flat * 0.115 * jitter(425 + i * 43 + j * 9)
        const outer = limit(move(q, turn, flat, fall))
        const n = [sin(turn) * 0.354, 0.935, cos(turn) * 0.354]
        const y = [0.507, 0.755, 0.995][j] - (broad ? 0.5 : 0)
        const k = positions.length / 3
        const color = j ? side : tint
        put(q, color, [sin(yaw) * 0.27, 0.965, cos(yaw) * 0.27], axis, y, [0.49, 0.93, 1.28][j], q)
        put(outer, color, n, edge, y, [0.67, 1.07, 1.36][j], q)
        if (j) indices.push(k - 2, k, k + 1, k + 1, k - 1, k - 2)
      }
    }
  }
  // Reiterated crowns and coppice: each shoot turns upwards after growing
  // away from the parent stem. A scar or a fork remains visible in a gap.
  function offshoot(height, azimuth, spread, top, calibre, n, turn) {
    const foot = at(bole, height),
      delta = top - height
    const fork = [
      [...foot, calibre],
      [...move(foot, azimuth, spread * (broad ? 0.294 : 0.45), delta * 0.168), calibre * 0.856],
      [
        ...move(foot, azimuth + turn * (broad ? 0.734 : 0.33), spread * (broad ? 0.79 : 0.86), delta * 0.451),
        calibre * 0.647,
      ],
      [...move(foot, azimuth + turn, spread * (broad ? 1.031 : 0.93), delta * 0.76), calibre * 0.421],
      [...move(foot, azimuth + turn * (broad ? 0.592 : 0.715), spread, delta), 0.0045],
    ]
    phase = -2
    if (lod === 1) tube(fork, 4)
    // Wide secondary forks carry the lower edge of the canopy. Share
    // their attachment with the first ring of each fan.
    if (broad) {
      for (const turn of [-1, 1]) {
        const origin = at(fork, height + (turn < 0 ? 0.312 : 0.519) * delta)
        const a = azimuth + turn * 1.307
        const joint = limit(move(origin, a, 0.153, 0.094))
        const end = limit(move(joint, a - 0.468 * turn, 0.178, 0.047))
        phase = -2
        if (lod === 1)
          tube(
            [
              [...origin, 0.018],
              [...joint, 0.012],
              [...end, 0.006],
            ],
            4,
          )
        for (let j = 0; j < 3; j++) {
          const p = point(joint, end, j * 0.5)
          spray(
            p,
            a + turn * (j * 1.377 - 1.45),
            0.319 + 0.071 * next(),
            0.066 + 0.067 * next(),
            0.018 * next(),
            0.295,
            0.43 + 0.14 * next(),
            j === 0,
          )
        }
      }
    }
    for (let k = 0; k < n; k++) {
      const s = k / (n - 1)
      const t = (broad ? 0.334 : 0.28) + s * (broad ? 0.666 : 0.72)
      const p = at(fork, height + t * delta)
      const a = azimuth + 2.39996 * k + next() * 0.49 + turn * t
      const r =
        (broad ? 0.507 : 0.419) *
          (0.745 + 0.255 * cos(a - azimuth)) *
          (1 - (broad ? 0.318 : 0.51) * s) *
          (0.93 + 0.27 * next()) +
        0.109
      const lift = (broad ? 0.052 : 0.012) + 0.066 * next() + 0.053 * s
      const shade = 0.75 * p[1] + 0.18 * s + 0.128 * next()
      spray(p, a, r, lift, -0.023 + 0.031 * next(), r * (broad ? 0.71 : 0.552), shade, k % 3 === 0)
    }
  }

  if (broad) {
    offshoot(0.112, 4.14, 0.618, 0.71, 0.039, 18, 0.695)
    offshoot(0.065, 2.4, 0.657, 0.573, 0.034, 14, -0.821)
    offshoot(0.19, 0.748, 0.588, 0.708, 0.035, 17, 0.821)
    offshoot(0.28, 5.75, 0.462, 0.797, 0.032, 17, -0.632)
    offshoot(0.389, 2.091, 0.35, 0.718, 0.024, 13, -0.062)
    offshoot(0.53, 4.31, 0.207, 0.927, 0.021, 15, 0.68)
  } else {
    if (broken) {
      offshoot(0.544, 1.8, 0.298, 0.937, 0.039, 25, 0.163)
      offshoot(0.634, 4.5, 0.378, 0.91, 0.033, 21, -0.56)
      offshoot(0.396, 0.087, 0.422, 0.698, 0.026, 14, 0.114)
    }
    if (snag) {
      offshoot(0.421, 2.14, 0.487, 0.726, 0.038, 18, 0.27)
      offshoot(0.511, 5.243, 0.385, 0.661, 0.028, 13, -0.3)
    }
    // Missing whorls expose the bole. On sheltered peaks a single narrow
    // spire carries hanging sprays ending in a recurved top.
    const tiers = high ? 27 : broken ? 12 : 9
    for (let j = 0; j < tiers; j++) {
      const t = j / (tiers - 1)
      const y = high ? 0.145 + 0.825 * t : broken ? 0.287 + 0.381 * t : 0.271 + 0.262 * t
      const a = 2.39996 * j + 0.62 * next()
      const knots = high ? 5 : broken ? 6 : 5
      const width = high ? 0.908 * (1 - 0.889 * t) ** 0.66 : 1 - 0.244 * t
      const step = width * (0.85 + 0.193 * next())
      for (let k = 0; k < knots; k++) {
        const bearing = a + (tau * k) / knots + 0.291 * next()
        const r = step * (1 + 0.155 * next()) * (1 + (snag ? 0.39 : 0.108) * cos(bearing - 2))
        const origin = at(bole, y + next() * (high ? 0.019 : 0.017))
        const curve = high ? -0.104 + 0.201 * t : broken ? -0.053 + 0.121 * t : -0.082 + 0.162 * t
        spray(
          origin,
          bearing,
          r,
          curve + 0.061 * next(),
          high ? -0.039 * r : 0.024 * next() - 0.015,
          r * (high ? 0.39 : 0.44),
          t * 0.721 + 0.154 * next(),
          k % 3 === 0,
        )
      }
    }
    // Leafless snags and stubs attached to the surviving tree. Keep the
    // stout ones in the portraits; small splinters are close detail.
    const n = snag ? 26 : high ? 9 : 16
    for (let k = 0; k < n; k++) {
      const s = (k + 0.45) / n
      const y = 0.077 + s * (snag ? 0.872 : high ? 0.142 : 0.402)
      const a = k * 2.39996 + 0.394 * next()
      const r = (0.242 + 0.136 * next()) * (snag ? 1.48 : 0.737)
      const p = at(bole, y)
      const q = move(p, a, r * 0.51, r * (next() * 0.085 + 0.062))
      const end = limit(move(q, a + next() * 0.391, r * 0.43, r * (next() * 0.136 + 0.059)))
      const big = (snag && (k > 15 || k % 4 === 0)) || (broken && k % 5 === 0)
      if (big ? lod !== 1 : !detail) continue
      phase = big ? -2 : jitter(93134 + k * 761)
      const w = big ? 0.026 : 0.014
      tube(
        [
          [...p, w],
          [...q, w * 0.55],
          [...end, 0.005],
        ],
        big ? 4 : 3,
        0,
        0.58,
      )
    }
  }
  const g = new T.BufferGeometry()
  const set = (name, data, width = 3) => g.setAttribute(name, new T.Float32BufferAttribute(data, width))
  set('position', positions)
  set('color', colors)
  set('normal', normals)
  set('uv', uv, 2)
  set('spine', spines)
  set('bough', phases, 1)
  g.setIndex(indices)
  return g
}
