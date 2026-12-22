// Each bough carries two folded halves. The same geometry and needle
// texture are used to make the oblique and overhead views at altitude.
import * as T from 'three'
import { oldCrown } from './oldwood.js'
import { islandCrown } from './coastal.js'
import { woodyLimbs } from './laterals.js'
import { foliage } from './needles.js'
import { jitter, saturate, tau } from './crust.js'

const { sin, cos, max, min } = Math
const pt = (angle, r, y) => [r * sin(angle), y, r * cos(angle)]
const tint = (h) => new T.Color(h)
export function treeBark(coastal) {
  const canvas = document.createElement('canvas')
  canvas.width = 1536
  canvas.height = 1536
  const ctx = canvas.getContext('2d')
  let k = coastal ? 74907 : 3238
  ctx.scale(1.5, 1.5)
  foliage(ctx, 0, k, coastal)
  foliage(ctx, 1, k + 4263, coastal)
  // Bark and fissures. Padding avoids transparent mip bleed into a thin trunk.
  ctx.fillStyle = '#beafa2'
  ctx.fillRect(0, 512, 1024, 512)
  for (let i = 0; i < 370; i++) {
    const x = 256 + 256 * jitter(++k),
      y = 768 + 252 * jitter(++k)
    ctx.fillStyle = i % 3 ? '#54453755' : '#fff9d133'
    ctx.fillRect(x, y, 6 + 5 * jitter(++k), max(0, min(169 + 126 * jitter(++k), 1024 - y)))
  }
  foliage(ctx, 3, k, coastal)
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

export function conifer(c, lod, v, portrait = false) {
  if (v >= 6) return c.terrain === 7 ? oldCrown(lod, v) : islandCrown(lod, v, portrait)
  const coastal = c.terrain === 0
  let seed = (coastal ? 3279 : 937) + v * 900
  const next = () => jitter(++seed)
  const broad = v >= 4
  const trunk = tint(broad ? 0xbcb39e : coastal ? 0x93816d : 0x827366)
  const shade = tint(
    broad
      ? v === 4
        ? 0x485127
        : 0x204a37
      : (coastal ? [0x183630, 0x203926, 0x303a26, 0x193632] : [0x153830, 0x273b2d, 0x34442c, 0x213c36])[v],
  )
  const sun = tint(
    broad
      ? v === 4
        ? 0xc4a846
        : 0x75944b
      : (coastal ? [0x637c52, 0x506f54, 0x77824d, 0x497057] : [0x57785b, 0x62875c, 0x75894e, 0x547857])[v],
  )
  const positions = [],
    normals = [],
    colors = [],
    uv = [],
    ix = []
  const rank = [],
    spine = []
  let closeRank = -2
  function put(p, q, n, a, b, bright = 1, axis = [0, p[1], 0]) {
    spine.push(...axis)
    rank.push(closeRank)
    positions.push(...p)
    normals.push(...n)
    colors.push(q.r * bright, q.g * bright, q.b * bright)
    uv.push(a, b)
  }
  function quad() {
    const k = positions.length / 3
    ix.push(k, k + 1, k + 2, k + 2, k + 3, k)
  }
  if (lod === 1) {
    // Buttress roots extend below the possible height correction on a
    // changing hillside. Rotate the lobes through the lower rings. Do
    // not consume the random stream shared by both halves of a crown.
    const sides = 14
    const foot = [0.68, 0.85, 0.73, 0.92, 0.64, 0.73][v]
    const rings = [
      [-0.176, 0.152, 0.107, 0.41],
      [-0.014, 0.14, 0.136, 0.63],
      [0.012, 0.086, 0.065, 0.76],
      [0.058, 0.069, 0.019, 0.87],
      [0.183, 0.058, 0.007, 0.97],
      [0.51, 0.042, 0.003, 1.08],
      [0.96, 0.014, 0.002, 1.12],
    ]
    const lobes = Array.from(
      { length: sides },
      (_, i) => (i % 2 ? 0.06 : 0.84) + 0.22 * jitter(v * 158 + 719 + i),
    )
    function ring(i, k) {
      const [y, w, r, brightness] = rings[k]
      const j = i % sides
      const a = ((j + 0.14 * jitter(v * 471 + 359 + j)) * tau) / sides + 0.16 * Math.min(1, k * 0.315)
      const radius = foot * (w + r * lobes[j])
      const n = pt(a, 1, [0.025, 0.257, 0.38, 0.26, 0.076, 0.04, 0.03][k])
      const vertex = pt(a, radius, y)
      put(
        vertex,
        trunk,
        n,
        0.048 + (0.375 * i) / sides,
        0.061 + (0.368 * (y + 0.176)) / 1.136,
        brightness * (1 + 0.15 * lobes[j]),
      )
    }
    for (let j = 0; j < sides; j++)
      for (let k = 1; k < rings.length; k++) {
        quad()
        ring(j, k - 1)
        ring(j + 1, k - 1)
        ring(j + 1, k)
        ring(j, k)
      }
  }
  // Split a single crown into two sets. A common branch and trunk
  // must not change orientation, colour, or seed when the detail
  // worker replaces the other set.
  const limbs = broad ? 72 : coastal ? 92 : 139
  // Distinct heights below the first live whorl, crown profiles and
  // exposure to the wind. Distances are fractions of the survey radius
  // and height. Leave a leader at the top of even the narrowest crown.
  const start = broad
    ? v === 4
      ? 0.238
      : 0.138
    : (coastal ? [0.168, 0.382, 0.314, 0.186] : [0.126, 0.294, 0.155, 0.364])[v]
  const taper = broad
    ? v === 4
      ? 0.234
      : 0.158
    : (coastal ? [0.64, 0.47, 0.32, 0.81] : [0.69, 0.98, 0.58, 0.431])[v]
  const crosswind = broad ? 0.15 : (coastal ? [0.165, 0.213, 0.354, 0.133] : [0.12, 0.06, 0.16, 0.22])[v]
  const gust = 1.7 * v + 0.23
  const detail = lod === 3 ? woodyLimbs(positions, ix, put, trunk) : null
  if (detail && !broad) {
    const knots = Math.round(start * 39)
    for (let j = 0; j < knots; j++) {
      closeRank = jitter(1776 + v * 819 + j)
      detail.stub(j, start, knots, v)
    }
  }
  for (let i = 0; i < limbs; i++) {
    const fork = i % (v === 4 ? 7 : 9)
    const a = (broad ? fork : i) * 2.39996 + next() * (broad ? 0.354 : 0.4),
      t = i / (limbs - 1)
    const top = 1 - t
    const tier = Math.floor(i / (coastal ? 5 : 6))
    const tierShape = jitter(7147 + tier * 17 + 139 * v)
    // Deciduous limbs collect in separate fans around a handful of
    // leaders. The open gaps between them survive the distant captures.
    const bias = broad ? jitter(fork * 19 + 739 * v) : 0
    const base =
      start +
      t * ((broad ? 0.81 : 0.947) - start) +
      ((broad ? 0.046 : 0.011) * next() + 0.016 * tierShape + 0.094 * bias) * Math.sqrt(top)
    const downwind = cos(a - gust)
    const span = broad
      ? 0.713 + 0.351 * sin(Math.PI * 0.86 * (t + 0.15)) + bias * 0.14
      : coastal
        ? 1.06 - 0.365 * Math.exp(-t * 9)
        : [1.03, 0.79 + 0.045 * t, 1.07 - 0.195 * Math.exp(-t * 8), 1.1 - 0.46 * Math.exp(-t * 8)][v]
    const aspect = (span * top ** taper + 0.082) * (0.967 + 0.225 * next() + 0.171 * tierShape)
    const length = min(0.997, aspect * (1 - crosswind * 0.41 + crosswind * downwind))
    const head = broad
      ? 0.196 + 0.119 * next() + 0.128 * top + 0.061 * bias
      : coastal
        ? -0.023 + 0.14 * t + 0.057 * next() + 0.031 * tierShape
        : -0.042 + 0.129 * t + 0.04 * next() + [0, 0.027, -0.019, 0.076][v] + 0.026 * tierShape
    const rise =
      i === limbs - 1
        ? 1 - base
        : min(1 - base - (0.086 + 0.039 * sin(a * 7)) * Math.sqrt(top), max(0.018 - base, head))
    const droop = min(base + 0.002, (broad ? 0.114 : coastal ? 0.098 : 0.086) * length * (1 + 0.42 * next()))
    const width = (broad ? 0.518 : coastal ? 0.501 : 0.395) * length * (0.92 + 0.24 * next())
    const drift = (broad ? 0.432 : 0.312) * next() + crosswind * 0.46 * sin(gust - a)
    const tip = pt(a + drift, length, base + rise),
      root = pt(a, 0.009, base)
    const leaves = shade.clone().lerp(sun, saturate(t * 0.76 + 0.08 + next() * 0.162))
    const side = new T.Color().copy(leaves).lerp(sun, 0.31 + 0.185 * next())
    const primary = i % (coastal ? 2 : 3) === 0
    if (!detail && primary !== (lod === 1)) continue
    closeRank = jitter(88719 + i * 21 + 1341 * v)
    const axis = broad ? 0.75 : (i + v) % 2 ? 0.75 : 0.25
    const elbow = pt(
      a + drift * 0.28,
      length * 0.507,
      max(
        0.025,
        base + rise * (broad ? 0.584 : 0.47) - ((broad ? -0.032 : 0.015) + 0.052 * closeRank) * length,
      ),
    )
    if (detail) {
      detail.close(
        v * 32000 + 102 + i * 117,
        broad,
        axis,
        root,
        primary ? null : elbow,
        tip,
        length,
        t,
        leaves,
        side,
      )
      continue
    }
    const fine = lod === 0
    const stem = fine ? [root, elbow, tip] : [root, tip]
    for (const sign of [-1, 1]) {
      const u = a + (sign * Math.PI) / 2,
        edge = axis + 0.243 * sign
      for (let j = 0; j < stem.length; j++) {
        const last = j === stem.length - 1
        const basePoint = stem[j]
        const flat = j === 0 ? 0.36 : last ? 0.84 : 1.14
        const curl = u + drift * 0.59 + sign * (j === 0 ? -0.19 : last ? 0.28 : 0.0)
        const x = basePoint[0] + sin(curl) * width * flat
        const z = basePoint[2] + cos(curl) * width * flat
        const extent = max(1, Math.hypot(x, z))
        const driftY = broad ? sign * 0.071 * closeRank * flat : 0
        const fold = [x / extent, min(0.999, max(0.004, basePoint[1] - flat * droop + driftY)), z / extent]
        const n = pt(curl, 0.36, 0.93)
        const shaft = pt(a, 0.18, 0.98)
        const y = (j === 0 ? 0.508 : last ? 0.995 : 0.762) - (broad ? 0.5 : 0)
        if (!last) {
          const k = positions.length / 3
          ix.push(k, k + 2, k + 3, k + 3, k + 1, k)
        }
        const color = j === 0 ? leaves : side
        put(basePoint, color, shaft, axis, y, j === 0 ? 0.52 : last ? 1.45 : 0.87, basePoint)
        put(fold, color, n, edge, y, j === 0 ? 0.59 : last ? 1.33 : 1.06, basePoint)
      }
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('bough', new T.Float32BufferAttribute(rank, 1))
  g.setAttribute('spine', new T.Float32BufferAttribute(spine, 3))
  g.setIndex(ix)
  return g
}
