import { position3, altitude, liftOf, rim } from './spatial.js'
// Bridge the heliocentric chart (km, Z normal to the map) and a live
// server volume (km, +Y north, +Z above the chart). The chart coordinate denotes the installation,
// NOT (0,0) in the local simulation. Subtract the facility first. Keeping
// the local offset separate preserves sub-metre precision far from the star.
import { inDeep, wayAt, stars, gateDest } from './galaxy.js'
import { orbitOf } from './astrometry.js'

export function localFrame(s, system) {
  if (!s.scene || s.scene.sector.id !== system || !s.me || s.self?.action === 'cross') return null
  const way = orbitOf(s)
  const star = stars[system],
    base = wayAt(star, way)
  if (!base) return null
  const deep = inDeep(way)
  const kind = deep
    ? 'fix'
    : gateDest(star, way) != null
      ? 'gate'
      : base[5]
        ? 'station'
        : 'landmark'
  const hub = deep
    ? { kind, id: 'reference', name: '深空坐标原点', x: 0, y: 0, z: 0 }
    : s.entities.find((e) => e.kind === kind)
  if (!hub) return null
  const offset = (e) => position3(e.x - hub.x, hub.y - e.y, altitude(e, hub))
  const origin = [base[0], base[1], base[6]]
  const points = (deep ? [hub, ...s.entities] : s.entities)
    .filter((e) => e.action !== 'cross' && (!e.docked || e.id === s.id))
    .map((e) => ({
      ...offset(e),
      e,
      me: e.id === s.id,
      hub: e.id === hub.id,
    }))
  const pilot = points.find((p) => p.me)
  if (!pilot) return null
  const center = points.find((p) => p.hub)
  return {
    system,
    way,
    origin,
    points,
    pilot,
    center,
    kind,
    sampled: s.scene.sampled,
    selected: s.selected,
  }
}
export function starPosition(frame, p) {
  return [frame.origin[0] + p.x, frame.origin[1] + p.y, frame.origin[2] + liftOf(p)]
}
export function relative(a, b) {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = altitude(b, a)
  const center = Math.hypot(x, y, z)
  const offset = rim(a.e) + rim(b.e)
  return {
    ...position3(x, y, z),
    km: Math.max(0, center - offset),
    ...(offset ? { center } : {}),
    bearing: x === 0 && y === 0 ? null : ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360,
  }
}
export function planeVector(x, y, turn = 0, incline = 1) {
  return [
    x * Math.cos(turn) - y * incline * Math.sin(turn),
    x * Math.sin(turn) + y * incline * Math.cos(turn),
  ]
}
export function metricStep(k, limit = 66) {
  const d = limit / k
  const unit = 10 ** Math.floor(Math.log10(d))
  return unit * ([1, 2, 5, 10].find((x) => x * unit >= d) || 10)
}
export function measure(km) {
  return km < 1
    ? (km * 1000).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' m'
    : km.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' km'
}
export function fitsLocal(frame, w, h) {
  // Keep the pilot and the local reference visible at every flight distance.
  const left = w < 490 ? 18 : 46,
    top = h < 450 ? 60 : 90,
    bottom = h < 450 ? 64 : 93
  const { x, y } = frame.pilot
  const dx = w - left - 56,
    dy = h - top - bottom
  const gate = frame.kind === 'gate'
  const r = gate ? 14 + rim(frame.center.e) : 8
  const span = gate ? 35 : 49
  const a = Math.min(-r, x - 2),
    b = Math.max(r, x + 2),
    c = Math.min(-r, y - 2),
    d = Math.max(r, y + 2)
  const k = Math.min(
    Math.max(120, dx) / (b - a),
    Math.max(105, dy) / (d - c),
    Math.min(w, h) / span,
  )
  return {
    x: (a + b) / 2 + ((56 - left) * 0.5) / k,
    y: (c + d) / 2 + ((bottom - top) * 0.5) / k,
    k,
  }
}
