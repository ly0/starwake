// Each bough carries two folded halves. The same geometry and needle
// texture are used to make the oblique and overhead views at altitude.
import * as T from 'three'
import { jitter, saturate, tau } from './crust.js'

const { sin, cos, max, min } = Math
const pt = (angle, r, y) => [r * sin(angle), y, r * cos(angle)]
const tint = (h) => new T.Color(h)
function tuft(seed, coastal) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const q = canvas.getContext('2d')
  q.lineCap = 'round'
  let k = seed
  const rand = () => jitter(++k)
  function stroke(x, y, u, v, radius, value) {
    const c = Math.round(saturate(value) * 255)
    q.strokeStyle = 'rgb(' + c + ',' + c + ',' + c + ')'
    q.lineWidth = radius
    q.beginPath()
    q.moveTo(x, y)
    q.lineTo(u, v)
    q.stroke()
  }
  // Paint paired sprays with gaps down to the branch. Start at the
  // shadowed stem, then layer lighter side shoots over it.
  stroke(256, 508, 256, 14, 6, 0.38)
  const count = coastal ? 12 : 14
  for (let i = 0; i < count; i++) {
    const f = (i + 0.5) / count
    for (const side of [-1, 1]) {
      const root = 495 - 444 * f + 6 * rand()
      const spread = (0.84 + 0.212 * rand()) * (1 - 0.44 * Math.exp(-f * 8.5))
      const dx = side * 207 * spread * (1 - f) ** 0.48
      const dy = -(86 + 52 * rand()) * (1 - f) ** 0.56
      const curve = rand() * 28
      const tone = 0.403 + 0.35 * f + 0.24 * rand()
      let x = 256,
        y = root
      const n = coastal ? 11 : 14
      for (let j = 1; j <= n; j++) {
        const s = j / n,
          bend = sin(Math.PI * s)
        const tx = 256 + dx * s,
          ty = root + dy * s + curve * bend
        const vx = tx - x,
          vy = ty - y
        stroke(x, y, tx, ty, 3.6 - 1.8 * s, tone * 0.88)
        const tangent = Math.atan2(vy, vx)
        x = tx
        y = ty
        for (const sign of [-1, 1]) {
          const angle = tangent + sign * (0.84 - 0.26 * s + 0.28 * rand())
          const length = (24 + 12 * rand()) * (0.61 + 0.72 * (1 - s)) * Math.min(1, (1 - f) * 4 + 0.22)
          const u = cos(angle) * length,
            v = sin(angle) * length
          const lit = tone + 0.13 * s + 0.11 * rand()
          stroke(x, y, x + u, y + v, coastal ? 3.25 : 3.14, lit)
          for (let a = 0; a < 8; a++) {
            const r = a / 10
            const ax = x + u * r,
              ay = y + v * r
            const b = angle + (a % 2 ? 1 : -1) * (0.95 + 0.37 * rand())
            const d = (coastal ? 11.8 : 10.6) * (1 - 0.62 * r) * (0.94 + 0.17 * rand())
            stroke(
              ax,
              ay,
              ax + d * cos(b),
              ay + d * sin(b),
              coastal ? 2.52 : 2.48,
              lit + 0.17 * rand() + 0.171,
            )
          }
        }
      }
    }
  }
  return canvas
}
export function treeBark(coastal) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const ctx = canvas.getContext('2d')
  let k = coastal ? 74907 : 3238
  const twig = tuft(k, coastal)
  ctx.drawImage(twig, 0, 0)
  ctx.drawImage(tuft(k + 4220, coastal), 512, 0)
  // Bark and fissures. Padding avoids transparent mip bleed into a thin trunk.
  ctx.fillStyle = '#beafa2'
  ctx.fillRect(0, 512, 1024, 512)
  for (let i = 0; i < 370; i++) {
    const x = 256 + 256 * jitter(++k),
      y = 768 + 252 * jitter(++k)
    ctx.fillStyle = i % 3 ? '#54453755' : '#fff9d133'
    ctx.fillRect(x, y, 6 + 5 * jitter(++k), max(0, min(169 + 126 * jitter(++k), 1024 - y)))
  }
  const tex = new T.CanvasTexture(canvas)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

export function conifer(c, lod, v) {
  const coastal = c.terrain === 0
  let seed = (coastal ? 3279 : 937) + v * 900
  const next = () => jitter(++seed)
  const trunk = tint(coastal ? 0x604b3a : 0x534535)
  const shade = tint(
    (coastal ? [0x183630, 0x203926, 0x303a26, 0x193632] : [0x153830, 0x273b2d, 0x34442c, 0x213c36])[v],
  )
  const sun = tint(
    (coastal ? [0x637c52, 0x506f54, 0x77824d, 0x497057] : [0x57785b, 0x62875c, 0x75894e, 0x547857])[v],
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
    const sides = 6
    for (let j = 0; j < sides; j++) {
      const a = (j * tau) / sides,
        b = ((j + 1) * tau) / sides
      const va = pt(a, 1, 0.06),
        vb = pt(b, 1, 0.06)
      quad()
      put(pt(a, 0.077, -0.176), trunk, va, 0.05, 0.062, 0.57)
      put(pt(b, 0.077, -0.176), trunk, vb, 0.37, 0.062, 0.57)
      put(pt(b, 0.018, 0.96), trunk, vb, 0.37, 0.43, 1.19)
      put(pt(a, 0.018, 0.96), trunk, va, 0.05, 0.43, 1.19)
    }
  }
  // Split a single crown into two sets. A common branch and trunk
  // must not change orientation, colour, or seed when the detail
  // worker replaces the other set.
  const limbs = coastal ? 92 : 139
  // Distinct heights below the first live whorl, crown profiles and
  // exposure to the wind. Distances are fractions of the survey radius
  // and height. Leave a leader at the top of even the narrowest crown.
  const start = (coastal ? [0.214, 0.286, 0.276, 0.161] : [0.125, 0.19, 0.14, 0.233])[v]
  const taper = (coastal ? [0.46, 0.42, 0.35, 0.61] : [0.67, 0.76, 0.55, 0.66])[v]
  const crosswind = (coastal ? [0.165, 0.213, 0.354, 0.133] : [0.12, 0.06, 0.16, 0.22])[v]
  const gust = 1.7 * v + 0.23
  for (let i = 0; i < limbs; i++) {
    const a = i * 2.39996 + next() * 0.4,
      t = i / (limbs - 1)
    const top = 1 - t
    const tier = Math.floor(i / (coastal ? 5 : 6))
    const tierShape = jitter(7147 + tier * 17 + 139 * v)
    const base = start + t * (0.947 - start) + (0.011 * next() + 0.016 * tierShape) * Math.sqrt(top)
    const downwind = cos(a - gust)
    const span = coastal ? 1.06 - 0.365 * Math.exp(-t * 9) : 0.948
    const aspect = (span * top ** taper + 0.082) * (0.947 + 0.15 * next() + 0.1 * tierShape)
    const length = min(0.997, aspect * (1 - crosswind * 0.41 + crosswind * downwind))
    const head = coastal
      ? -0.023 + 0.14 * t + 0.057 * next() + 0.031 * tierShape
      : -0.042 + 0.117 * t + 0.031 * next()
    const rise =
      i === limbs - 1 ? 1 - base : min(1 - base - (0.086 + 0.039 * sin(a * 7)) * Math.sqrt(top), head)
    const droop = min(base + 0.002, (coastal ? 0.098 : 0.086) * length * (1 + 0.42 * next()))
    const width = (coastal ? 0.501 : 0.395) * length * (0.92 + 0.24 * next())
    const drift = 0.312 * next() + crosswind * 0.46 * sin(gust - a)
    const tip = pt(a + drift, length, base + rise),
      root = pt(a, 0.009, base)
    const leaves = shade.clone().lerp(sun, saturate(t * 0.76 + 0.08 + next() * 0.162))
    const side = new T.Color().copy(leaves).lerp(sun, 0.31 + 0.185 * next())
    if ((i % (coastal ? 2 : 3) === 0) !== (lod === 1)) continue
    closeRank = jitter(88719 + i * 21 + 1341 * v)
    const axis = (i + v) % 2 ? 0.75 : 0.25
    const elbow = pt(
      a + drift * 0.28,
      length * 0.507,
      max(0.025, base + rise * 0.47 - (0.015 + 0.052 * closeRank) * length),
    )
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
        const fold = [x / extent, max(0.004, basePoint[1] - flat * droop), z / extent]
        const n = pt(curl, 0.36, 0.93)
        const shaft = pt(a, 0.18, 0.98)
        const y = j === 0 ? 0.508 : last ? 0.995 : 0.762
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
