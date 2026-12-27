// One sheet of shoots for the close branches, their shadow and the
// oblique crown views. Leaves are laid out along the veins of each fork.
// Work in a 512-unit square with a gutter for anisotropic filtering.
import { jitter } from './crust.js'

const { cos, sin, min, max, PI } = Math
const gray = (value, warm = 0) => {
  const c = min(255, max(0, Math.round(255 * value)))
  const r = Math.min(255, Math.round(c * (1 + warm * 0.135)))
  const b = Math.min(255, Math.round(c * (1 - warm * 0.266)))
  return `rgb(${r},${c},${b})`
}

export function foliage(q, cell, seed, coastal) {
  q.save()
  q.translate((cell % 2) * 512, (cell >> 1) * 512)
  // The broadleaf cell shares its row with the opaque bark texture.
  // Clear its gutter before clipping the strokes, or the branch edges
  // sample a solid frame from the bark underneath.
  q.clearRect(0, 0, 512, 512)
  q.beginPath()
  q.rect(8, 8, 496, 496)
  q.clip()
  const rand = () => jitter(++seed)
  const line = (start, end, r, tone, warm = 0) => {
    q.lineWidth = r
    q.strokeStyle = gray(tone, warm)
    q.beginPath()
    q.moveTo(...start)
    q.lineTo(...end)
    q.stroke()
  }
  const shift = ([x, y], theta, d) => [x + cos(theta) * d, y + sin(theta) * d]
  const blade = (p, t, length, w) => {
    const [a, b] = shift(p, t, length)
    const [x, y] = p
    const s = sin(t) * w,
      c = cos(t) * w
    q.moveTo(x - s, y + c)
    q.lineTo(a, b)
    q.lineTo(x + s, y - c)
    q.closePath()
  }
  const broad = cell === 3
  function leaf(p, t, size, tone) {
    const [x, y] = p
    const dx = size * cos(t),
      dy = size * sin(t)
    const width = 0.36 + 0.08 * rand(),
      w = width * size
    const warm = rand() * 0.67 + 0.36
    q.fillStyle = gray(tone, warm)
    q.beginPath()
    q.moveTo(x, y)
    q.bezierCurveTo(
      x + dx * 0.46 - dy * width,
      y + dy * 0.46 + dx * width,
      x + dx * 0.91 - dy * width * 0.77,
      y + dy * 0.91 + dx * width * 0.77,
      x + dx,
      y + dy,
    )
    q.bezierCurveTo(
      x + dx * 0.94 + dy * width * 0.64,
      y + dy * 0.94 - dx * width * 0.64,
      x + dx * 0.31 + dy * width * 0.83,
      y + dy * 0.31 - dx * width * 0.83,
      x,
      y,
    )
    q.fill()
    if (w > 5) line([x, y], [x + dx * 0.86, y + dy * 0.86], 0.7, tone * 1.24, warm)
  }
  function pine(p, t, length, tone) {
    const n = max(7, Math.round(length * 0.498))
    const size = (coastal ? 14.8 : 12.4) * (1 + 0.23 * rand())
    const warm = rand() * 0.62 + 0.16
    line(p, shift(p, t, length), 1.74, tone * 0.65, 0.74)
    for (let j = 0; j < 2; j++) {
      const sign = j ? 1 : -1
      q.fillStyle = gray(tone * (0.976 + sign * 0.107 + 0.13 * rand()), warm)
      q.beginPath()
      for (let k = 0; k < n; k++) {
        const u = (k + 0.45 + 0.34 * rand()) / n
        const a = t + sign * (1.14 + 0.24 * rand() - u * u * 0.54)
        const h = size * (0.78 + 0.22 * rand()) * (1 - 0.52 * u ** 4)
        blade(shift(p, t, u * length), a, h, 0.97 + 0.24 * rand())
      }
      q.fill()
    }
  }
  function willow(p, t, length, tone) {
    const n = 5
    line(p, shift(p, t, length), 1.37, tone * 0.74, 0.72)
    for (let k = 1; k <= n; k++) {
      const a = t + (k % 2 ? 1 : -1) * (0.99 + 0.29 * rand()) * (1 - (0.47 * k) / n)
      leaf(shift(p, t, (k * length) / n), a, 13.8 + 4.2 * rand(), tone + 0.147 * rand())
    }
  }
  const end = broad ? willow : pine
  // Side shoots are irregular, sometimes interrupted by a broken tip.
  const order = broad ? 9 : cell === 1 ? 10 : coastal ? 9 : 8
  const trunk = (f) => [256 + 4.4 * sin(4 * f + cell * 3) * min(f * 6, 1), 499 - f * 459]
  q.lineCap = 'round'
  for (let j = 0; j < 20; j++)
    line(trunk(j / 20), trunk((j + 1) / 20), 5.1 - j * 0.186, 0.43 + 0.011 * j, 1.61)
  for (let i = 0; i < order; i++)
    for (const sign of [-1, 1]) {
      const f = (i + 0.58 + 0.199 * rand()) / order
      const p = trunk(f * 0.935)
      const stretch = (1 - 0.48 * Math.exp(-f * 8)) * (1 - f) ** 0.45
      const dx = sign * (204 + 28 * rand()) * stretch
      const dy = -(cell === 1 ? 139 : 118) * (1 + 0.195 * rand()) * (1 - f) ** 0.63
      const bow = (0.13 + 0.098 * rand()) * Math.abs(dx)
      const tone = 0.743 + f * 0.114 + 0.102 * rand()
      const vein = (s) => [p[0] + dx * s, p[1] + dy * s + bow * sin(s * PI)]
      const taps = max(5, Math.floor(14 * stretch))
      let last = p
      for (let k = 1; k <= taps; k++) {
        const v = k / taps
        const pt = vein(v)
        const theta = Math.atan2(pt[1] - last[1], pt[0] - last[0])
        line(last, pt, 2.51 - 1.37 * v, tone * 0.65, 1.74)
        last = pt
        for (const side of [-1, 1]) {
          if (k < taps - 1 && rand() > 0.84) continue
          const a = theta + side * (0.91 - v * 0.43 + 0.29 * rand())
          const distance =
            (broad ? 39 : 47) * (0.97 + 0.32 * rand()) * (0.43 + 0.61 * stretch) * (1 - v * v * 0.415)
          end(pt, a, distance, tone + 0.155 * v + 0.08 * rand())
        }
      }
    }
  end(trunk(0.958), -PI / 2, 30, 0.96)
  q.restore()
}
