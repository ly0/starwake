// Optional, optically thin monochromatic test line. Do not infer a
// physical colour/temperature from the tone-mapped gas texture.
// Integrated, unresolved flux uses g^4 emissivity dOmega. See Muller
// & Camenzind, A&A 413 (2004), eq. 41. Our radial weighting is chosen
// for this game, and the observer is many millions of Rs away.
import { critical, pathAt } from './bentlight.js'
const pi = Math.PI
export const gMin = 0.4,
  gMax = 1.5
const N = 220
export const axis = (g) => (g - gMin) / (gMax - gMin)
const binOf = (g) => Math.max(0, Math.min(N, Math.round(N * axis(g))))

// Integrate image-plane area b db dtheta. Use smaller angular cells
// close to the major axis to resolve thin edge-on images, and a cubic
// radial grid to resolve the returning arc near the critical curve.
export function lineProfile(lat, indirect = false, order = 1) {
  const nz = Math.sin(lat),
    cy = Math.cos(lat)
  const az = 32 * order,
    steps = 192 * order
  const flux = new Float64Array(N + 1),
    best = new Array(N + 1)
  const polars = []
  let total = 0,
    count = 0
  for (let i = 0; i < az; i++) {
    const left = 0.5 * pi * (i / az) ** 2,
      right = 0.5 * pi * ((i + 1) / az) ** 2
    const angle = (right + left) / 2
    const x = Math.cos(angle)
    for (const y of [Math.sin(angle), -Math.sin(angle)]) {
      const phase = Math.atan2(Math.max(0.006, Math.abs(nz)), -y * cy * (nz < -1e-6 ? -1 : 1))
      polars.push({ x, y, phase, da: right - left })
    }
  }
  function add(b, area, d, u, armIndex) {
    if (u < 0.045 || u > 1 / 3) return
    const radius = 3 * u
    const power = radius ** 3 * (1 - Math.sqrt(radius))
    const omega = u * Math.sqrt(0.5 * u)
    const f = Math.sqrt(1 - 1.5 * u)
    for (let sign = -1; sign <= 1; sign += 2) {
      const x = sign * b * d.x
      const g = f / (1 + critical * x * cy * omega)
      const radiance = power * g ** 4
      const weight = area * d.da * radiance
      const bin = binOf(g)
      total += weight
      count++
      flux[bin] += weight
      const score = radiance / (1 + Math.abs(N * axis(g) - bin))
      if (!best[bin] || best[bin].score < score) best[bin] = { x, y: b * d.y, g, armIndex, score }
    }
  }
  for (let j = 0; j < steps; j++) {
    const a = (3 * j) / steps - 1,
      tail = (3 * (j + 1)) / steps - 1
    const l = 1 + a ** 3,
      r = 1 + tail ** 3,
      b = (l + r) / 2
    if (indirect && b <= 1) continue
    const area = 0.5 * (r * r - l * l)
    const path = pathAt(b)
    for (const d of polars) {
      if (!indirect) add(b, area, d, path.sample(d.phase), 0)
      const k = Math.floor((path.end - d.phase) / pi)
      if (k > 0) add(b, area, d, path.sample(d.phase + k * pi), k)
    }
  }
  // A Hermite-free, positive broadening kernel. The horizontal coordinate
  // is always the frequency ratio; changing the zoom cannot move a peak.
  const kernel = Array.from({ length: 17 }, (_, i) => Math.exp(-0.5 * ((i - 8) / 2.6) ** 2))
  const curve = flux.map((_, i) => kernel.reduce((sum, w, k) => sum + w * (flux[i + k - 8] || 0), 0))
  const peak = Math.max(...curve)
  const samples = best.filter(Boolean)
  function nearest(g) {
    let point,
      delta = Infinity
    for (const p of samples) {
      const d = Math.abs(g - p.g)
      if (d < delta) {
        point = p
        delta = d
      }
    }
    return point
  }
  return { curve, peak, total, count, samples, nearest }
}

export function plotProfile(canvas, profile, image) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h || !profile) return
  const dpr = Math.min(2, devicePixelRatio || 1)
  const width = Math.round(w * dpr),
    height = Math.round(h * dpr)
  if (width !== canvas.width || height !== canvas.height) {
    canvas.width = width
    canvas.height = height
  }
  const c = canvas.getContext('2d')
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  const { curve, peak } = profile
  const base = h - 18,
    range = base - 7
  const paint = (a, b) => {
    const p = c.createLinearGradient(0, 0, w, 0)
    for (const [v, k] of [
      [0, a],
      [axis(0.86), a],
      [axis(0.989), '#e3e3dd'],
      [axis(1.011), '#e3e3dd'],
      [axis(1.14), b],
      [1, b],
    ])
      p.addColorStop(v, k)
    return p
  }
  const trace = paint('#ffa56c', '#67deff')
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(0, base + 0.5)
  c.lineTo(w, base + 0.5)
  for (let i = 4; i <= 15; i++) {
    const x = axis(i / 10) * w
    c.moveTo(x, i === 10 ? 0 : base - 3)
    c.lineTo(x, base + 3)
  }
  c.strokeStyle = '#85adc257'
  c.stroke()
  c.fillStyle = '#91acbc'
  c.font = '10px system-ui,sans-serif'
  c.textAlign = 'center'
  c.fillText('0.5', axis(0.5) * w, h - 3)
  c.fillText('1.0', axis(1) * w, h - 3)
  c.textAlign = 'right'
  c.fillText('1.5', w - 2, h - 3)
  c.beginPath()
  for (let i = 0; i <= N; i++) c.lineTo((w * i) / N, base - (range * curve[i]) / peak)
  c.lineWidth = 1.35
  c.strokeStyle = trace
  c.stroke()
  c.lineTo(w, base)
  c.lineTo(0, base)
  c.fillStyle = trace
  c.globalAlpha = 0.21
  c.fill()
  c.globalAlpha = 1
  if (!image) return
  const x = axis(image.g) * w,
    y = base - (range * curve[binOf(image.g)]) / peak
  c.strokeStyle = '#f3f6f7ca'
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(x, 2)
  c.lineTo(x, base)
  c.stroke()
  c.fillStyle = '#07131f'
  c.beginPath()
  c.arc(x, y, 3, 0, Math.PI * 2)
  c.fill()
  c.stroke()
}
