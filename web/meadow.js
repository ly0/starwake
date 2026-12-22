// Curved meadow blades and seed heads for the middle distance. Straight
// UV bands let a curved blade lean without kinking at the shared edge.
import * as T from 'three'
import { jitter } from './crust.js'

export function seedGrass(seed, lush = false) {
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
    for (let i = 0; i < (lush ? 87 : 53); i++) {
      const base = 255 + (rnd() - 0.5) * (lush ? 141 : 79)
      const root = 483 + 18 * rnd()
      const length = 116 + 282 * rnd() + 56 * Math.sin((i + 6 * j) * 0.468)
      const drift = (rnd() - 0.5) * 337 + (base - 255) * (lush ? 0.635 : 1.31)
      const tip = Math.min(494, Math.max(16, base + drift))
      const height = root - length
      const width = 2.68 + rnd() * 4.21
      const bow = base + (tip - base) * (0.06 + 0.28 * rnd())
      const weft = base + (tip - base) * 0.63
      const bend = height - ((10 + rnd() * 107) * Math.abs(tip - base)) / 135
      const dry = rnd() < 0.041 + j * 0.036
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
      for (let i = 0; i < (j === 2 ? 6 : 3); i++) {
        const base = 227 + rnd() * 56,
          tip = base + (rnd() - 0.5) * 273,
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
export function grassTuft(seed, lush = false) {
  const p = [],
    normal = [],
    colors = [],
    uv = [],
    foot = [],
    indices = []
  const rnd = () => jitter(++seed)
  // A scatter point carries several tussocks. Each one has a compact,
  // buried foot shared by three spreading fans. They lean away from
  // their common axis, so a steep view can see down into the crown.
  const count = lush ? 10 : 7
  for (let n = 0; n < count; n++) {
    const az = n * 2.399963 + 0.41 * rnd()
    const r = Math.sqrt(n / (count - 1)) * ((lush ? 0.957 : 0.881) + 0.09 * rnd())
    const x = Math.sin(az) * r,
      z = Math.cos(az) * r
    const turn = az + 1.33 * rnd()
    const rise = (lush ? 1.18 : 0.899) + 0.247 * rnd()
    const density = 0.886 + 0.196 * rnd()
    const size = (lush ? 0.392 : 0.265) + 0.067 * rnd()
    for (let j = 0; j < 3; j++) {
      const face = turn + (j * Math.PI * 2) / 3 + 0.213 * rnd()
      const dx = Math.cos(face),
        dz = Math.sin(face)
      const width = size * (1 + 0.128 * rnd())
      const h = rise * (1 + 0.179 * rnd())
      const reach = ((lush ? 0.311 : 0.214) + 0.08 * rnd()) * Math.sqrt(h)
      const base = p.length / 3
      const tile = (3 * n + j) % 4
      for (let t = 0; t <= 1; t++)
        for (let s of [-1, 1]) {
          const a = s * width
          const d = t * reach
          foot.push(x, z, n)
          p.push(x + dx * a - dz * d, h * t - 0.103, z + dz * a + dx * d)
          normal.push(-dz * 0.384, 0.923333092, dx * 0.384)
          const light = (0.322 + 1.14 * t + 0.157 * rnd()) * density
          colors.push(0.924 * light, light, 0.881 * light)
          uv.push(0.5 * ((tile % 2) + (s === 1 ? 0.994 : 0.006)), 0.5 * ((tile >> 1) + 0.006 + t * 0.988))
        }
      indices.push(base, base + 1, base + 2, base + 2, base + 1, base + 3)
    }
  }
  const g = new T.BufferGeometry()
  for (const [key, points] of Object.entries({ position: p, normal, color: colors, uv }))
    g.setAttribute(key, new T.Float32BufferAttribute(points, key === 'uv' ? 2 : 3))
  g.setAttribute('tussock', new T.Float32BufferAttribute(foot, 3))
  g.setIndex(indices)
  return g
}

// Each tile has its own elevation attributes. Hold them for the life of
// the pooled mesh so reversing course does not create GPU allocations.
export function grassCell(source, capacity) {
  const g = source.clone()
  for (const attr of ['footA', 'footB', 'footC'])
    g.setAttribute(
      attr,
      new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage),
    )
  return g
}

// Project the clump itself, rather than extending the plane under the
// scatter point past a break in the slope. Positions in m are relative
// to tile.x and tile.z. The survey grid is gnomonic, at two metre steps.
export function settleGrass(tile, m, count, radius, geo, tileSize) {
  const { tussock, footA, footB, footC } = geo.attributes
  const k = tussock.array
  const grid = tile.loose
  const side = tileSize / 2 + 3
  for (let i = 0; i < count; i++) {
    const b = i * 16
    const centerX = tile.x + m[b + 12],
      centerZ = tile.z + m[b + 14]
    for (let t = 0, j = 0; t < k.length; t += 36, j++) {
      const x = k[t],
        z = k[t + 1]
      const y = m[b + 13] + m[b + 1] * x + m[b + 9] * z
      const proj = radius / (radius + y)
      const u = (centerX + m[b] * x + m[b + 8] * z) * proj
      const v = (centerZ + m[b + 2] * x + m[b + 10] * z) * proj
      const gx = (u - tile.x + side - 1) * 0.5,
        gz = (v - tile.z + side - 1) * 0.5
      const col = Math.floor(gx),
        row = Math.floor(gz)
      const sx = gx - col,
        sz = gz - row
      const r = col + row * side
      let d = 0
      if (grid) {
        const a = grid[r],
          b = grid[r + side + 1]
        // The two triangles share the north-west to south-east diagonal.
        const h =
          sx < sz
            ? a + (b - a) * sx + (grid[r + side] - a) * (sz - sx)
            : a + (b - a) * sz + (grid[r + 1] - a) * (sx - sz)
        d = h - y
      }
      const buf = j < 4 ? footA : j < 8 ? footB : footC
      buf.array[i * 4 + (j & 3)] = (d - 0.0025) / m[b + 5]
    }
  }
  for (const attr of [footA, footB, footC]) {
    attr.clearUpdateRanges()
    attr.addUpdateRange(0, count * 4)
    attr.needsUpdate = true
  }
}
