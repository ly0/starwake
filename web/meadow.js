// Arching grass, dried stalks and seed heads. Four distinct sprays on
// folded ribbons share the same bending field and instance transforms.
import * as T from 'three'
import { jitter } from './crust.js'

export function seedGrass(seed) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ink = canvas.getContext('2d')
  const rnd = () => 0.5 + 0.5 * jitter(++seed)
  const gray = (t, dry) => {
    const n = Math.floor(255 * Math.min(1, t))
    return (
      'rgb(' + n + ',' + Math.round(n * (dry ? 0.86 : 1)) + ',' + Math.round(n * (dry ? 0.61 : 0.93)) + ')'
    )
  }
  for (let j = 0; j < 4; j++) {
    ink.save()
    ink.translate(512 * (j % 2), 512 * (j >> 1))
    ink.beginPath()
    ink.rect(6, 5, 500, 502)
    ink.clip()
    for (let i = 0; i < 143; i++) {
      const base = 255 + (rnd() - 0.5) * 362
      const root = 483 + 18 * rnd()
      const length = 95 + 255 * rnd() + 50 * Math.sin((i + 6 * j) * 0.468)
      const drift = (rnd() - 0.52) * 194 + (base - 255) * 0.24
      const tip = Math.min(494, Math.max(16, base + drift))
      const height = root - length
      const width = 1.6 + rnd() * 4
      const bow = base + (tip - base) * (0.06 + 0.28 * rnd())
      const weft = base + (tip - base) * 0.63
      const bend = height - ((10 + rnd() * 107) * Math.abs(tip - base)) / 135
      const dry = rnd() < 0.07 + j * 0.056
      const tone = 0.75 + rnd() * 0.52
      const ramp = ink.createLinearGradient(base, root, tip, height)
      ramp.addColorStop(0, gray(0.25 * tone, dry))
      ramp.addColorStop(0.47, gray(0.74 * tone, dry))
      ramp.addColorStop(0.84, gray(0.95 * tone, dry))
      ramp.addColorStop(1, gray(0.86 * tone, dry))
      ink.fillStyle = ramp
      ink.beginPath()
      ink.moveTo(base - width, root)
      ink.bezierCurveTo(bow - width * 0.74, root - length * 0.6, weft - width * 0.52, bend, tip, height)
      ink.bezierCurveTo(
        weft + width * 0.6,
        bend + 2,
        bow + width * 0.47,
        root - length * 0.58,
        base + width,
        root,
      )
      ink.closePath()
      ink.fill()
    }
    if (j === 2 || j === 3)
      for (let i = 0; i < (j === 2 ? 11 : 5); i++) {
        const base = 87 + rnd() * 337,
          tip = base + (rnd() - 0.5) * 145,
          high = 63 + 168 * rnd()
        ink.strokeStyle = '#dbc888'
        ink.lineWidth = 2
        ink.beginPath()
        ink.moveTo(base, 501)
        ink.quadraticCurveTo(base, 299, tip, high)
        ink.stroke()
        for (let t = 0; t < 13; t++) {
          const f = t / 13,
            s = (t % 2 ? 1 : -1) * (1 - f)
          ink.fillStyle = gray(0.82 + 0.17 * rnd(), true)
          ink.beginPath()
          ink.ellipse(
            tip + s * 3,
            high - 46 * f,
            1.3 + 1.4 * rnd(),
            5.33 + 4.9 * rnd(),
            s * 0.52,
            0,
            2 * Math.PI,
          )
          ink.fill()
        }
      }
    ink.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy = 4
  // Linear luminance across the clump. Instance color sets the hue.
  return texture
}
export function grassTuft(seed) {
  const p = [],
    normal = [],
    colors = [],
    uv = [],
    indices = []
  const rnd = () => jitter(++seed)
  for (let n = 0; n < 7; n++) {
    const az = n * 2.399963 + rnd() * 0.34
    const along = az + 1.1 + rnd() * 1.87
    const dx = Math.cos(along),
      dz = Math.sin(along)
    const a = Math.sin(az) * (n ? 0.78 + 0.33 * rnd() : 0)
    const b = Math.cos(az) * (n ? 0.78 + 0.33 * rnd() : 0)
    const width = 0.47 + 0.14 * rnd()
    const h = 0.83 + 0.28 * rnd()
    const reach = (0.16 + 0.07 * rnd()) * h
    const base = p.length / 3
    for (let k = 0; k < 3; k++)
      for (let s of [-1, 1]) {
        const t = k * 0.5
        const q = s * width * (0.68 + 0.48 * t)
        p.push(a + q * dx - dz * t * t * reach, h * t - 0.064, b + q * dz + dx * t * t * reach)
        normal.push(-dz * 0.3, 0.95394, dx * 0.3)
        const shade = 0.42 + 1.02 * t + 0.09 * rnd()
        colors.push(shade * 0.91, shade, shade * 0.85)
        uv.push(0.5 * ((n % 2) + (s === 1 ? 0.994 : 0.006)), 0.5 * (((n >> 1) % 2) + 0.006 + t * 0.988))
      }
    indices.push(
      base,
      base + 1,
      base + 2,
      base + 2,
      base + 1,
      base + 3,
      base + 2,
      base + 3,
      base + 4,
      base + 4,
      base + 3,
      base + 5,
    )
  }
  const g = new T.BufferGeometry()
  for (const [key, points] of Object.entries({ position: p, normal, color: colors, uv }))
    g.setAttribute(key, new T.Float32BufferAttribute(points, key === 'uv' ? 2 : 3))
  g.setIndex(indices)
  return g
}
