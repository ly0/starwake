import { faceAngles } from './spatial.js'
import { tau } from './propulsion.js'

const deg = 180 / Math.PI
const neg = (q) => ({ x: -q.x, y: -q.y, z: -q.z })
export function indicatedAxis(face) {
  const c = faceAngles(face)
  if (!c) return null
  const l = Math.cos(c.pitch)
  return { x: l * Math.sin(c.bearing), y: l * Math.cos(c.bearing), z: Math.sin(c.pitch) }
}
export function helmAxis(v) {
  if (!v) return null
  const length = Math.hypot(...v)
  return length ? { x: v[0] / length, y: v[1] / length, z: v[2] / length } : null
}
export const motionVector = (m, me) =>
  helmAxis(m?.helm?.motion) || (m?.speed ? indicatedAxis(me?.face) : null)
export const speedMetres = (m) => (m?.helm?.motion ? Math.hypot(...m.helm.motion) / 1000 : m?.speed || 0)
export function deviation(a, b) {
  if (!a || !b) return null
  return deg * Math.acos(Math.max(-1, Math.min(1, a.x * b.x + a.y * b.y + a.z * b.z)))
}
export function bearingText(v) {
  const tilt = deg * Math.asin(Math.max(-1, Math.min(1, v.z)))
  const flat = Math.hypot(v.x, v.y)
  const heading =
    flat < 0.00001
      ? '—'
      : String((Math.round(deg * Math.atan2(v.x, v.y)) + 360) % 360).padStart(3, '0') + '°'
  return heading + '  /  ' + (tilt >= 0.05 ? '+' : '') + (Math.abs(tilt) < 0.05 ? 0 : tilt).toFixed(1) + '°'
}

// Estimated time to put the velocity direction within five degrees
// of a pilot's command. Uses the actual speed, never the visual turn
// of the rendered ship. The mass & limit can change part way through.
export function turnTime(d, axis, track, speed, n, boost = 0) {
  if (!d || !axis || !track || !speed || !n) return 0
  const target = Math.cos(5 / deg)
  const c = Math.min(1, Math.max(-1, axis.x * track.x + axis.y * track.y + axis.z * track.z))
  if (c >= target) return 0
  // The longitudinal projection must first overtake the projection at
  // the angular boundary. This quantity evolves like a scalar velocity.
  let gap = speed * (Math.sqrt(Math.max(0, 1 - c * c)) / Math.tan(5 / deg) - c)
  let elapsed = 0
  for (const hot of boost > 0 ? [true, false] : [false]) {
    const limit = ((hot ? d.peak : d.cruise) * n) / 100
    const k = tau(d, hot)
    const t = k * Math.log1p(gap / limit)
    if (!hot || t <= boost) return Math.ceil((elapsed + t) * 5 - 1e-9) / 5
    gap -= (gap + limit) * -Math.expm1(-boost / k)
    elapsed += boost
  }
}

export function handBearing(s) {
  let axis,
    site,
    confirmed,
    at = 0
  const address = () => s.scene?.sector.id + '/' + (s.scene?.sector.orbit || 0)
  const manual = () => s.self?.action === 'cruise'
  function cancel() {
    axis = null
    confirmed = false
  }
  function issue(opts) {
    if (!axis || !manual() || site !== address()) axis = indicatedAxis(s.me?.face)
    if (opts.mode === 'along') axis = { x: opts.x, y: opts.y, z: opts.z }
    if (opts.mode === 'reverse' && axis) axis = neg(axis)
    site = address()
    at = performance.now()
    confirmed = false
  }
  function update() {
    if (!axis && manual() && s.self.helm?.command) {
      axis = helmAxis(s.self.helm.command)
      site = address()
    }
    if (!axis) return
    if (site !== address() || s.self?.docked || !s.me) return cancel()
    if (manual()) confirmed = true
    else if (confirmed || performance.now() - at > 1800) cancel()
  }
  function report() {
    if (!axis || !manual()) return ''
    const m = s.self
    const track = motionVector(m, s.me)
    const angle = deviation(axis, track)
    const left = turnTime(
      s.brief?.stats?.drive,
      axis,
      track,
      speedMetres(m),
      +m.target,
      (m.boostTicks || 0) / 5,
    )
    return (
      bearingText(axis) +
      (angle == null
        ? '　起步'
        : angle <= 5
          ? '　航向稳定'
          : '　差 ' + Math.round(angle) + '°　约 ' + left.toFixed(1) + ' s')
    )
  }
  function draw(ctx, project, w, h, right, show) {
    if (!axis || !manual() || !s.me || document.body.classList.contains('cinema')) return
    const age = (performance.now() - at) / 1000
    const track = s.self.speed > 10 ? motionVector(s.self, s.me) : null
    const angle = deviation(axis, track)
    if (!show && age > 4.5 && (!angle || angle <= 5)) return
    // Project two directions at infinity. Amber marks the order, cyan
    // the instantaneous velocity (last step's track on older hosts).
    const a = project(axis),
      b = track ? project(track) : null
    const bottom = h - (w < 900 ? 154 : 188),
      top = w < 900 ? 102 : 64
    const inside = (p) => p && !p.back && p.x > 36 && p.x < right - 16 && p.y > top && p.y < bottom
    if (!inside(a)) return
    const arc = (p, r, from = 0, to = 2 * Math.PI) => {
      ctx.beginPath()
      ctx.arc(p.x, p.y, r, from, to)
      ctx.stroke()
    }
    ctx.save()
    ctx.globalAlpha = show || angle > 5 ? 1 : Math.min(1, Math.max(0, (4.5 - age) * 2))
    ctx.shadowColor = '#000'
    ctx.shadowBlur = 3
    ctx.lineWidth = 1.1
    if (inside(b) && Math.hypot(b.x - a.x, b.y - a.y) > 32) {
      const u = Math.atan2(a.y - b.y, a.x - b.x),
        dx = Math.cos(u),
        dy = Math.sin(u)
      ctx.strokeStyle = '#8ce7fb9c'
      ctx.setLineDash([2, 5])
      ctx.beginPath()
      ctx.moveTo(a.x - dx * 21, a.y - dy * 21)
      ctx.lineTo(b.x + dx * 12, b.y + dy * 12)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.strokeStyle = '#8fe6ff'
      arc(b, 5.5)
      ctx.beginPath()
      ctx.moveTo(b.x - 13, b.y)
      ctx.lineTo(b.x - 6, b.y)
      ctx.moveTo(b.x + 13, b.y)
      ctx.lineTo(b.x + 6, b.y)
      ctx.moveTo(b.x, b.y - 6)
      ctx.lineTo(b.x, b.y - 11)
      ctx.stroke()
    }
    ctx.strokeStyle = '#ffdb9b'
    for (let k = 0; k < 4; k++) arc(a, 13, (k * 0.5 + 0.088) * Math.PI, (k * 0.5 + 0.412) * Math.PI)
    ctx.fillStyle = '#ffdb9b'
    ctx.fillRect(a.x - 1.5, a.y - 1.5, 3, 3)
    ctx.textAlign = a.x < right - 151 ? 'left' : 'right'
    ctx.font = '500 12px "DIN Alternate", system-ui'
    ctx.fillText('航向  ' + bearingText(axis), a.x + (ctx.textAlign === 'left' ? 21 : -21), a.y + 4)
    ctx.restore()
  }
  return { issue, cancel, update, report, draw }
}
