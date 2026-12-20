import { northY } from './gridnorth.js'
// A local survey display over the public deposit readings. The pulse is a
// visual aid only. Neither the ore reserve nor targeting is gated by it.
// Use the same physical origin for its tactical section and its intersection
// with each real rotating mineral body, even if the pilot starts moving.
export function surveyPulse() {
  let wave
  function begin(p, t) {
    if (!p) return
    wave = { x: p.x, y: p.y, z: p.z || 0, started: t, radius: 0 }
  }
  function at(t) {
    if (!wave) return null
    const dt = t - wave.started
    if (dt > 4.6) wave = null
    if (!wave || dt < 0) return null
    wave.radius = dt * (2.3 + 5.35 * dt)
    return wave
  }
  return {
    begin,
    at,
    clear: () => {
      wave = null
    },
  }
}

export function drawSurvey(c, wave, x, y, k) {
  if (!wave) return
  x += wave.x * k
  y = northY(y, wave.y, k)
  const r = wave.radius * k
  if (r <= 0 || r > Math.hypot(c.canvas.width, c.canvas.height) * 2) return
  const inner = Math.max(0, r - 36)
  const gradient = c.createRadialGradient(x, y, inner, x, y, r)
  gradient.addColorStop(0, '#6dddda00')
  gradient.addColorStop(0.96, '#56e2e71e')
  gradient.addColorStop(1, '#98edff77')
  c.save()
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = gradient
  c.fill()
  c.strokeStyle = '#86e4ee8e'
  c.lineWidth = 1
  c.stroke()
  c.restore()
}
