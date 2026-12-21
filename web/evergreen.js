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
// A branching spray with light-facing leaves and a shaded centre.
// Bake into the spare section beside the bark so a stand of mixed
// species still needs a single sampler for color and shadow.
function summerLeaves(q, seed) {
  const rng = () => jitter(++seed)
  const light = (v) => {
    const n = Math.round(255 * saturate(v))
    return 'rgb(' + n + ',' + n + ',' + n + ')'
  }
  function sprig(x, y, angle, length, w, t) {
    const ex = x + cos(angle) * length,
      ey = y + sin(angle) * length
    q.strokeStyle = light(0.43 + t * 0.039)
    q.lineWidth = w
    q.beginPath()
    q.moveTo(x, y)
    q.lineTo(ex, ey)
    q.stroke()
    for (let j = 0; j < 7; j++) {
      const d = (j + 1) / 7
      const a = angle + (j % 2 ? 1 : -1) * (0.89 + 0.43 * rng()) * (1.19 - d * 0.48)
      const u = x + (ex - x) * d,
        v = y + (ey - y) * d
      if (t > 0) {
        sprig(u, v, a, length * (0.194 + 0.09 * rng() + 0.086 * (1 - d)), w * 0.54, t - 1)
      } else {
        const l = 10.1 + 4.5 * rng()
        q.save()
        q.translate(u, v)
        q.rotate(a)
        q.beginPath()
        q.moveTo(0, 0)
        q.bezierCurveTo(l * 0.45, l * 0.75, l * 1.26, l * 0.53, 2 * l, 0)
        q.bezierCurveTo(l * 1.52, -l * 0.52, 0.75 * l, -l * 0.73, 0, 0)
        q.fillStyle = light(0.71 + 0.205 * rng() + 0.08 * d)
        q.fill()
        q.restore()
      }
    }
  }
  q.save()
  q.translate(512, 512)
  q.beginPath()
  q.rect(5, 5, 502, 502)
  q.clip()
  q.clearRect(0, 0, 512, 512)
  sprig(256, 499, -Math.PI * 0.5, 436, 8, 3)
  q.restore()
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
  summerLeaves(ctx, k)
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
      ? 0.34
      : 0.22
    : (coastal ? [0.168, 0.382, 0.314, 0.186] : [0.126, 0.294, 0.155, 0.364])[v]
  const taper = broad ? 0.44 : (coastal ? [0.64, 0.47, 0.32, 0.81] : [0.69, 0.98, 0.58, 0.431])[v]
  const crosswind = broad ? 0.15 : (coastal ? [0.165, 0.213, 0.354, 0.133] : [0.12, 0.06, 0.16, 0.22])[v]
  const gust = 1.7 * v + 0.23
  for (let i = 0; i < limbs; i++) {
    const a = i * 2.39996 + next() * 0.4,
      t = i / (limbs - 1)
    const top = 1 - t
    const tier = Math.floor(i / (coastal ? 5 : 6))
    const tierShape = jitter(7147 + tier * 17 + 139 * v)
    const base = start + t * (0.947 - start) + (0.011 * next() + 0.016 * tierShape) * Math.sqrt(top)
    const downwind = cos(a - gust)
    const span = broad
      ? 0.37 + 0.72 * sin(Math.PI * 0.83 * (t + 0.06))
      : coastal
        ? 1.06 - 0.365 * Math.exp(-t * 9)
        : [1.03, 0.79 + 0.045 * t, 1.07 - 0.195 * Math.exp(-t * 8), 1.1 - 0.46 * Math.exp(-t * 8)][v]
    const aspect = (span * top ** taper + 0.082) * (0.967 + 0.225 * next() + 0.171 * tierShape)
    const length = min(0.997, aspect * (1 - crosswind * 0.41 + crosswind * downwind))
    const head = broad
      ? 0.087 + 0.11 * next() + 0.07 * (1 - t)
      : coastal
        ? -0.023 + 0.14 * t + 0.057 * next() + 0.031 * tierShape
        : -0.042 + 0.129 * t + 0.04 * next() + [0, 0.027, -0.019, 0.076][v] + 0.026 * tierShape
    const rise =
      i === limbs - 1
        ? 1 - base
        : min(1 - base - (0.086 + 0.039 * sin(a * 7)) * Math.sqrt(top), max(0.018 - base, head))
    const droop = min(base + 0.002, (broad ? 0.19 : coastal ? 0.098 : 0.086) * length * (1 + 0.42 * next()))
    const width = (broad ? 0.613 : coastal ? 0.501 : 0.395) * length * (0.92 + 0.24 * next())
    const drift = 0.312 * next() + crosswind * 0.46 * sin(gust - a)
    const tip = pt(a + drift, length, base + rise),
      root = pt(a, 0.009, base)
    const leaves = shade.clone().lerp(sun, saturate(t * 0.76 + 0.08 + next() * 0.162))
    const side = new T.Color().copy(leaves).lerp(sun, 0.31 + 0.185 * next())
    if ((i % (coastal ? 2 : 3) === 0) !== (lod === 1)) continue
    closeRank = jitter(88719 + i * 21 + 1341 * v)
    const axis = broad ? 0.75 : (i + v) % 2 ? 0.75 : 0.25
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
