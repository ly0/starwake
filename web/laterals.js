// Close limbs share their centreline with the large sprays, right down
// to the wind phase and the kink halfway along each branch. They can
// contract back to those lines without changing the survey dimensions.
import { jitter, tau } from './crust.js'

const { sin, cos, hypot, max, min } = Math
const constrain = ([x, y, z]) => {
  const s = max(1, hypot(x, z) / 0.998)
  return [x / s, max(0.002, min(0.999, y)), z / s]
}
const move = ([x, y, z], a, r, d) => [x + r * sin(a), y + d, z + r * cos(a)]
const blend = (a, b, v) => [a[0] + (b[0] - a[0]) * v, a[1] + (b[1] - a[1]) * v, a[2] + (b[2] - a[2]) * v]

export function woodyLimbs(positions, index, put, trunk) {
  function stem(a, b, start, end, tint, sides = 4, cap = false) {
    const yaw = Math.atan2(b[0] - a[0], b[2] - a[2])
    const dx = cos(yaw),
      dz = -sin(yaw)
    const stride = positions.length / 3
    const tilt = Math.atan2((b[1] - a[1]) * 3.2, hypot(b[0] - a[0], b[2] - a[2]))
    for (let i = 0; i <= sides; i++) {
      const theta = (tau * i) / sides
      const w = sin(theta),
        c = cos(theta)
      const n = [dx * c + dz * w * sin(tilt), w * cos(tilt), dz * c - dx * w * sin(tilt)]
      const rough = 1 + 0.124 * cos(3 * theta + yaw)
      const offset = (p, d) =>
        constrain([p[0] + d * n[0] * rough, p[1] + d * n[1] * 0.314 * rough, p[2] + d * n[2] * rough])
      const u = 0.041 + (0.393 * i) / sides
      put(offset(a, start), trunk, n, u, 0.078, tint * (0.93 + 0.14 * w), a)
      const cut = cap ? move(b, yaw, end * 1.06 * cos(3 * theta + 0.34), end * 0.26 * c) : b
      put(offset(cut, end), trunk, n, u, 0.413, tint * (1.17 + 0.11 * w), b)
      if (i !== sides) {
        const k = stride + 2 * i
        index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
        if (cap) index.push(k + 1, k + 3, stride + sides * 2 + 2)
      }
    }
    if (cap) put(move(b, yaw, -end * 0.44, 0), trunk, [sin(yaw), 0.1, cos(yaw)], 0.242, 0.274, 2.75, b)
  }
  function close(seed, broad, axis, root, elbow, tip, length, t, tint, side) {
    const variation = () => jitter(++seed)
    const mid = elbow || blend(root, tip, 0.478)
    const radius = (broad ? 0.0197 : 0.0125) * (0.44 + 0.67 * length) * (0.88 + 0.11 * variation())
    const tone = 0.64 + 0.29 * t
    const angle = Math.atan2(tip[0] - root[0], tip[2] - root[2])
    const inside = constrain(
      move(blend(root, mid, 0.38), angle + Math.PI * 0.5, 0.015 * variation() * length, -0.005 * length),
    )
    stem(root, inside, radius * 1.22, radius * 0.78, tone * 0.97, 5)
    stem(inside, mid, radius * 0.8, radius * 0.46, tone)
    const end = blend(mid, tip, 0.816)
    stem(mid, end, 0.49 * radius, 0.00136, tone * 1.17, 3)
    // Small paired sprays rise across the last length of stem. A
    // single horizontal fan disappears when the camera looks along it.
    if (!broad) {
      for (const sign of [-1, 1]) {
        const joint = blend(mid, end, 0.57 + 0.22 * sign)
        const a = angle + sign * (0.61 + 0.26 * variation())
        const l = length * (0.202 + 0.015 * sign)
        const q = constrain(move(joint, a, l, l * (0.044 + 0.161 * variation())))
        const k = positions.length / 3
        for (const s of [-1, 1]) {
          const n = [cos(a) * s * 0.66, 0.73, -sin(a) * s * 0.66]
          put(
            constrain(move(joint, a + 1.57, s * l * 0.223, s * l * 0.054)),
            tint,
            n,
            axis + s * 0.234,
            0.514,
            0.93,
            joint,
          )
          put(
            constrain(move(q, a + 1.57, s * l * 0.353, sign * s * l * 0.124)),
            side,
            n,
            axis + s * 0.234,
            0.984,
            1.22,
            q,
          )
        }
        index.push(k, k + 1, k + 2, k + 2, k + 1, k + 3)
      }
    }
    const satellites = broad ? 8 : t > 0.73 ? 4 : 6
    for (let k = 0; k < satellites; k++) {
      const sign = k % 2 ? 1 : -1
      const f =
        ((k + 0.48 + variation() * 0.25) / satellites) * (broad ? 0.541 : 0.846) + (broad ? 0.401 : 0.109)
      // Walk the actual elbow and the bend inside the limb. A straight
      // interpolation to the midpoint leaves a visible sliver of sky.
      const p =
        f < 0.19
          ? blend(root, inside, f / 0.19)
          : f < 0.5
            ? blend(inside, mid, (f - 0.19) / 0.31)
            : blend(mid, end, Math.min(1, (f - 0.5) / 0.408))
      const yaw = Math.atan2(tip[0] - root[0], tip[2] - root[2])
      const a = yaw + sign * (1.14 + variation() * 0.449 - f * 0.578)
      const run = (broad ? 0.321 : 0.269) * length * (0.99 + 0.35 * variation()) * (1 - 0.43 * f)
      const lift = broad ? 0.216 + 0.409 * variation() : (k % 3 === 1 ? 0.073 : -0.237) + 0.228 * variation()
      const high = run * lift
      const across = run * (broad ? 0.733 : 0.524) * (0.87 + 0.29 * variation())
      const edge = a + Math.PI * 0.5 + 0.222 * variation()
      const bend = 0.241 * variation()
      const q = constrain(move(p, a, run, high))
      const centre = constrain(move(blend(p, q, 0.54), a + 0.81, bend * run, -run * 0.13))
      const lean = (variation() * 0.21 + (broad ? 0.133 : 0.109)) * across
      if (k < 2 && t < 0.71) stem(p, centre, radius * 0.324, radius * 0.092, tone, 3)
      const base = positions.length / 3,
        light = 0.81 + 0.278 * f + 0.131 * variation()
      for (let j = 0; j < 3; j++) {
        const point = j === 0 ? p : j === 1 ? centre : q
        const height = j === 0 ? 0.014 : j === 1 ? 0.25 : 0.488
        const width = (j === 0 ? 0.151 : j === 1 ? 1 : 0.56) * across
        const rise = (j === 0 ? 0.15 : j === 1 ? 0.62 : 0.97) * lean
        const m = j === 0 ? tint : side
        for (const s of [-1, 1]) {
          const n = [sin(edge) * s * 0.47 + sin(a) * 0.22, 0.85, cos(edge) * s * 0.47 + cos(a) * 0.22]
          const vertex = constrain(
            move(point, edge + sign * height * 0.36, width * s, rise * s - sign * 0.022 * run * j),
          )
          put(vertex, m, n, axis + s * 0.238, height + (broad ? 0 : 0.5), light * (0.75 + 0.32 * j), point)
        }
        if (j < 2) {
          const i = base + j * 2
          index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
        }
      }
    }
  }
  function stub(order, first, top, variant) {
    const seed = order + variant * 319
    const az = order * 2.399963 + 0.5 * jitter(seed + 1105)
    const y = 0.069 + ((0.969 * first - 0.069) * (order + 0.41 * jitter(seed + 2001))) / top
    const bottom = move([0, y, 0], az, 0.025, 0)
    const split = jitter(seed + 651) > 0.281
    const length = (split ? 0.124 : 0.049) + 0.067 * (1 + jitter(seed + 2301))
    const incline = 0.041 + 0.114 * jitter(seed + 2296)
    const bend = 0.23 * jitter(seed + 931)
    const elbow = constrain(move(bottom, az, length * 0.33, length * 0.21 * incline))
    const joint = constrain(move(elbow, az + bend, length * 0.31, length * (incline - 0.016) * 0.4))
    const end = constrain(move(joint, az + bend * 1.75, length * 0.36, length * (incline + 0.01) * 0.6))
    const across = (split ? 0.0136 : 0.018) * (0.92 + 0.18 * jitter(seed + 13))
    stem(bottom, elbow, across * 1.19, across * 0.92, 1.03, 6)
    stem(elbow, joint, across, across * 0.58, 1.05, 5)
    stem(joint, end, across * 0.68, across * (split ? 0.132 : 0.47), 1.31, 5, true)
    if (split) {
      const spur = constrain(move(joint, az + 1.03, length * 0.22, length * 0.033))
      const bone = constrain(move(spur, az + 0.71, length * 0.266, length * 0.028))
      stem(joint, spur, 0.0076, 0.004, 0.97, 4)
      stem(spur, bone, 0.004, 0.0012, 1.32, 3, true)
      stem(
        elbow,
        constrain(move(elbow, az - 0.97, length * 0.287, length * 0.048)),
        0.0082,
        0.002,
        1.27,
        4,
        true,
      )
    }
  }
  return { close, stub }
}
