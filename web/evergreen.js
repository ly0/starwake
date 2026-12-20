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
  ctx.fillStyle = '#776b60'
  ctx.fillRect(759, 88, 18, 911)
  for (let j = 0; j < 138; j++) {
    const theta = j * 2.39996,
      t = j / 138
    const span = coastal ? 0.51 + sin(t * 3.14) * 0.42 : 0.1 + 0.91 * (1 - t) ** 0.68
    const x = 768 + sin(theta) * 129 * span,
      y = (coastal ? 650 : 830) - t * (coastal ? 519 : 745)
    const r = span * (138 + 54 * jitter(++k))
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate((1.1 + (0.46 - 0.38 * t) + jitter(++k) * 0.57) * sin(theta))
    ctx.globalAlpha = 0.76 + 0.24 * t
    ctx.drawImage(twig, -r * 0.54, -1.21 * r, 1.08 * r, 1.46 * r)
    ctx.restore()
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
  function put(p, q, n, a, b, bright = 1) {
    positions.push(...p)
    normals.push(...n)
    colors.push(q.r * bright, q.g * bright, q.b * bright)
    uv.push(a, b)
  }
  function quad() {
    const k = positions.length / 3
    ix.push(k, k + 1, k + 2, k + 2, k + 3, k)
  }
  const trees = lod === 2 ? 1 : lod === 1 ? 0.674 : 0
  if (trees) {
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3,
        r = 1.09 * (coastal ? 1 : 0.86)
      const n = pt(a - Math.PI * 0.5, 0.021, 0.995)
      quad()
      put(pt(a, -r, -0.086), shade, n, 0.505, 0.01, 0.66)
      put(pt(a, r, -0.086), shade, n, 0.995, 0.01, 0.66)
      put(pt(a, r, 1.02), sun, n, 0.995, 0.99, 1.18)
      put(pt(a, -r, 1.02), sun, n, 0.505, 0.99, 1.18)
    }
  }
  if (lod < 2) {
    const sides = lod === 0 ? 7 : 4
    for (let j = 0; j < sides; j++) {
      const a = (j * tau) / sides,
        b = ((j + 1) * tau) / sides
      const va = pt(a, 1, 0.06),
        vb = pt(b, 1, 0.06)
      quad()
      put(pt(a, 0.078, -0.186), trunk, va, 0.05, 0.062, 0.57)
      put(pt(b, 0.078, -0.186), trunk, vb, 0.37, 0.062, 0.57)
      put(pt(b, 0.016, 0.954), trunk, vb, 0.37, 0.43, 1.19)
      put(pt(a, 0.016, 0.954), trunk, va, 0.05, 0.43, 1.19)
    }
  }
  const limbs = lod === 0 ? (coastal ? 92 : 139) : lod === 1 ? 46 : 0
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
  g.setIndex(ix)
  return g
}
