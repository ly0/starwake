// Boughs grow out of the trunk in three dimensions. Each carries a folded
// pair of tapered leaf fans. The last LOD reuses the same species' outline
// at a distance where the individual branchlets are smaller than a pixel.
import * as T from 'three'
import { jitter, saturate, tau } from './crust.js'

const { sin, cos, max, min } = Math
const pt = (angle, r, y) => [r * sin(angle), y, r * cos(angle)]
const tint = (h) => new T.Color(h)
function tuft(seed, coastal) {
  let k = seed
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 512
  const q = canvas.getContext('2d')
  q.lineCap = 'round'
  const paint = (x0, y0, x, y, w, strength) => {
    const a = Math.floor(Math.min(255, 255 * strength))
    q.strokeStyle = 'rgb(' + a + ',' + a + ',' + a + ')'
    q.lineWidth = w
    q.beginPath()
    q.moveTo(x0, y0)
    q.lineTo(x, y)
    q.stroke()
  }
  paint(256, 504, 256, 22, 7, 0.49)
  for (let i = 0; i < 24; i++) {
    const t = i / 24
    const dx = 136 * (1 - t) ** 0.39
    const dy = 134 * (1 - t) ** 0.338
    for (const s of [-1, 1]) {
      const x0 = 256,
        y0 = 495 - t * 426 + 4 * jitter(++k)
      const x1 = x0 + s * dx * (0.94 + 0.33 * jitter(++k)),
        y1 = y0 - dy * (0.67 + 0.28 * jitter(++k))
      const tint = 0.46 + 0.35 * t + 0.154 * jitter(++k)
      paint(x0, y0, x1, y1, 5, tint * 0.69)
      for (let j = 0; j < 15; j++) {
        const z = j / 15,
          depth = (1 - z) ** 0.69
        const x = x0 + (x1 - x0) * z,
          y = y0 + (y1 - y0) * z
        const radius = (0.7 + 0.31 * jitter(++k)) * (depth * 0.71 + 0.35)
        const dir = j % 2 ? 1 : -1
        const vx = (52 + 39 * dir) * s * radius
        const vy = (64 - 53 * dir) * radius
        if (coastal) {
          for (let a = 0; a < 5; a++)
            paint(
              x + vx * a * 0.17,
              y - vy * a * 0.17,
              x + vx * (a + 1) * 0.17,
              y - vy * (a + 1) * 0.17,
              9 + 0.65 * (4 - a),
              tint + (0.087 * jitter(++k) + 0.029 * a),
            )
        } else {
          paint(x, y, x + vx, y - vy, 4.6, tint + 0.11 * jitter(++k))
          for (let a = 0; a < 8; a++) {
            const ex = x + vx * (a / 12),
              ey = y - vy * (a / 12)
            paint(
              ex,
              ey,
              ex + vx * 0.19 + jitter(++k) * 23,
              ey - vy * 0.19 + jitter(++k) * 16,
              2.23,
              tint + 0.18 * jitter(++k) + 0.11,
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
  // Bark and fissures. Padding avoids transparent mip bleed into a thin trunk.
  ctx.fillStyle = '#beafa2'
  ctx.fillRect(0, 512, 512, 512)
  for (let i = 0; i < 370; i++) {
    const x = 256 + 256 * jitter(++k),
      y = 768 + 252 * jitter(++k)
    ctx.fillStyle = i % 3 ? '#54453755' : '#fff9d133'
    ctx.fillRect(x, y, 6 + 5 * jitter(++k), max(0, min(169 + 126 * jitter(++k), 1024 - y)))
  }
  // Paint the long-range crown from the same needle fans. Stagger
  // their droop and span so the horizon keeps individual boughs.
  ctx.save()
  ctx.beginPath()
  ctx.rect(523, 10, 490, 1005)
  ctx.clip()
  ctx.fillStyle = '#7b6351'
  ctx.beginPath()
  ctx.moveTo(757, 1014)
  ctx.lineTo(780, 1014)
  ctx.lineTo(768, 70)
  ctx.fill()
  for (let j = 0; j < 139; j++) {
    const t = j / 139,
      theta = j * 2.39996
    const arm = coastal ? 1.03 - 0.36 * t : 0.094 + 0.915 * (1 - t) ** 0.66
    const span = arm * (0.916 + 0.16 * jitter(++k)) * (0.91 + 0.09 * sin(t * 38))
    const baseY = (coastal ? 559 : 817) - t * (coastal ? 450 : 727) + 16 * jitter(++k)
    const reach = 213 * span
    const dx = sin(theta) * reach
    const dy =
      ((coastal ? 0.138 : -0.066) + t * 0.118 + 0.061 * jitter(++k)) * 911 + cos(theta) * 0.18 * reach
    const depth = Math.hypot(dx, dy) + 17 + 12 * span
    const wide = span * (coastal ? 156 : 117) + 20
    ctx.save()
    ctx.translate(768 + 4 * jitter(++k), baseY)
    ctx.rotate(Math.atan2(dx, dy))
    ctx.globalAlpha = 0.87 + 0.13 * t
    ctx.drawImage(twig, -wide * 0.5, -depth, wide, depth * 1.07)
    ctx.restore()
  }
  ctx.restore()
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
  const trunk = tint(coastal ? 0x6d5944 : 0x534535)
  const shade = tint(
    (coastal ? [0x1e4024, 0x214935, 0x1b532f, 0x284e34] : [0x153830, 0x273b2d, 0x34442c, 0x213c36])[v],
  )
  const sun = tint(
    (coastal ? [0x7ea84e, 0x4c9359, 0x81ac4b, 0x648d39] : [0x567759, 0x66915a, 0x79974d, 0x527353])[v],
  )
  const positions = [],
    normals = [],
    colors = [],
    uv = [],
    ix = []
  const rank = []
  let closeRank = -2
  function put(p, q, n, a, b, bright = 1) {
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
  if (lod === 2) {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3,
        r = 1.083 * (coastal ? 1 : 0.974)
      const n = pt(a - Math.PI * 0.5, 0.166, 0.986)
      quad()
      put(pt(a, -r, -0.086), shade, n, 0.505, 0.01, 0.66)
      put(pt(a, r, -0.086), shade, n, 0.995, 0.01, 0.66)
      put(pt(a, r, 1.02), sun, n, 0.995, 0.99, 1.13)
      put(pt(a, -r, 1.02), sun, n, 0.505, 0.99, 1.13)
    }
  }
  if (lod === 1) {
    const sides = 6
    for (let j = 0; j < sides; j++) {
      const a = (j * tau) / sides,
        b = ((j + 1) * tau) / sides
      const va = pt(a, 1, 0.06),
        vb = pt(b, 1, 0.06)
      quad()
      put(pt(a, 0.086, -0.326), trunk, va, 0.05, 0.062, 0.57)
      put(pt(b, 0.086, -0.326), trunk, vb, 0.37, 0.062, 0.57)
      put(pt(b, 0.026, 0.954), trunk, vb, 0.37, 0.43, 1.19)
      put(pt(a, 0.026, 0.954), trunk, va, 0.05, 0.43, 1.19)
    }
  }
  // Split a single crown into two sets. A common branch and trunk
  // must not change orientation, colour, or seed when the detail
  // worker replaces the other set.
  const limbs = lod === 2 ? 0 : coastal ? 92 : 139
  for (let i = 0; i < limbs; i++) {
    const a = i * 2.39996 + next() * 0.29,
      t = i / limbs
    const base = (coastal ? 0.41 : 0.124) + t * (coastal ? 0.48 : 0.803) + 0.019 * next()
    const length = (coastal ? 1.014 - 0.35 * t : 0.11 + 0.915 * (1 - t) ** 0.62) * (0.936 + 0.175 * next())
    const rise = (coastal ? 0.126 : -0.055) + 0.108 * t + 0.033 * next()
    const droop = (coastal ? 0.136 : 0.085) * length * (1 + 0.43 * next())
    const width = (coastal ? 0.521 : 0.39) * length * (0.89 + 0.17 * next())
    const drift = 0.21 * next()
    const tip = pt(a + drift, length, base + rise),
      root = pt(a, 0.015, base)
    const leaves = shade.clone().lerp(sun, saturate(t * 0.68 + 0.13 + next() * 0.139))
    const side = new T.Color().copy(leaves).lerp(sun, 0.35 + 0.27 * next())
    if ((i % (coastal ? 2 : 3) === 0) !== (lod === 1)) continue
    closeRank = jitter(88719 + i * 21 + 1341 * v)
    for (const sign of [-1, 1]) {
      const u = a + (sign * Math.PI) / 2
      const mid = pt(a + drift * 0.36, length * 0.043, base + 0.019)
      const p = pt(a + drift * 0.61, length * 0.913, base + rise * 0.94)
      const x = sin(u) * width,
        z = cos(u) * width
      const n = pt(u, 0.29, 0.934)
      quad()
      put(root, leaves, n, 0.25, 0.508, 0.69)
      put(tip, side, n, 0.25, 0.995, 1.47)
      put([p[0] + x, p[1] - droop, p[2] + z], side, n, 0.007, 0.995, 1.34)
      put([mid[0] + x, mid[1] - droop, mid[2] + z], leaves, n, 0.007, 0.508, 0.82)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setAttribute('bough', new T.Float32BufferAttribute(rank, 1))
  g.setIndex(ix)
  return g
}
