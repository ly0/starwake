import { position3 } from './spatial.js'
import { stars, gateDest, stationName } from './galaxy.js'
import { KM_AU, orbitOf } from './astrometry.js'
import { compareFlights } from './fastest.js'
import { stopAt } from './destination.js'

export const racing = (r) => r?.stage === 'waiting' || r?.stage === 'flying'
export const local = (s, mark) => mark.id === s.scene.sector.id && mark.orbit === orbitOf(s)
export const door = ({ id, orbit }) => gateDest(stars[id], orbit)
export function label(mark) {
  const { id, orbit } = mark,
    where = stars[id].name
  const to = door(mark)
  return to != null
    ? stars[to].name.replace(/星系$/, '') + '门'
    : stationName(id, orbit)
        .replace(where + ' · ', '')
        .replace(where + ' ', '')
}
export const target = (s, mark) =>
  local(s, mark) && s.entities.find((e) => e.kind === (door(mark) != null ? 'gate' : 'station'))
export function lineArrival(mark) {
  return stopAt(mark.orbit, door(mark) != null ? 0 : 3)
}

export function plotCourse(open, mark) {
  open('map', { tab: 'planner', item: mark.id, arrival: lineArrival(mark) })
}

// The launch button and the review itinerary both delegate to the ordinary
// planner. Athlete positions and all timing come back from the simulation.
export function order(s, mark, { select, act, open, route }) {
  if (!mark) return
  const site = target(s, mark)
  if (site) {
    if (!s.self.docked) {
      select(site.id)
      act('approach')
    }
    return
  }
  if (s.scene.sector.id === mark.id && !route.active() && ['idle', 'docked'].includes(s.self.action)) {
    return route.start([], true, lineArrival(mark))
  }
  plotCourse(open, mark)
}

export const currentTrial = (s) => s.brief?.trial
export function selected(s, v) {
  return v.cup ?? currentTrial(s)?.course ?? 1
}
export function elapsed(s, r) {
  return r.stage === 'flying' && s.scene?.frame >= r.start
    ? Math.max(r.ticks, s.scene.frame - r.start + 1)
    : r.ticks
}
export const splitTime = (ticks, ms) => ((ticks * ms) / 1000).toFixed(1)
export const rating = (ticks, c, ms) =>
  !ticks ? 0 : ticks * ms <= c.gold * 1000 ? 3 : ticks * ms <= c.silver * 1000 ? 2 : 1
export const medal = ['未完赛', '铜标', '银标', '金标']
export function timeText(ticks, ms) {
  const tenths = Math.round((ticks * ms) / 100)
  return (
    String(Math.floor(tenths / 600)).padStart(2, '0') +
    ':' +
    String(Math.floor(tenths / 10) % 60).padStart(2, '0') +
    '.' +
    (tenths % 10)
  )
}
export function courseName(c) {
  const a = stars[c.path[0].id],
    b = stars[c.path.at(-1).id]
  return a === b
    ? a.name.replace(/星系$/, '') + ' · 星系内'
    : a.name.replace(/星系$/, '') + ' → ' + b.name.replace(/星系$/, '')
}

// Re-use a reference line for a given hull and top speed. It is a forecast
// for an all-high-security run, independent of player exclusions and stops.
const cache = new WeakMap()
export function reference(c, hull = 0, speed = 1800, drive) {
  const old = cache.get(c)
  if (
    old &&
    hull === old.hull &&
    speed === old.speed &&
    drive?.mass === old.drive?.mass &&
    drive?.warp === old.drive?.warp &&
    drive?.inertia === old.drive?.inertia
  )
    return old
  let jumps = 0,
    time = 0,
    au = 0,
    ly = 0,
    folds = 0
  const stages = [],
    events = []
  let range = 0
  for (let i = 1; i < c.path.length; i++) {
    const a = c.path[i - 1],
      b = c.path[i]
    const sample = compareFlights(a.id, a.orbit, [b.id], {
      arrival: lineArrival(b),
      safe: true,
      hull,
      speed,
      drive,
      range,
    })
    if (!sample) return null
    const best = sample.quick
    for (const [j, leg] of best.report.legs.entries()) {
      const seconds = best.time.approaches[j]
      events.push({
        at: time,
        jump: leg.id,
        exit: leg.from,
        au: leg.au,
        ly: leg.d,
        span: leg.time + seconds,
        travel: leg.time,
      })
      time += leg.time + seconds
    }
    const last = best.report.landing
    if (last?.time) {
      events.push({ at: time, exit: b.id, au: last.au, span: last.time, travel: last.time })
      time += last.time
    }
    stages.push({ sample, time, at: b })
    range = last?.time ? 7.8 : 12
    au += best.report.au
    ly += best.report.length
    jumps += best.path.length
    folds += best.report.warps
  }
  const forecast = { hull, speed, drive, stages, events, au, ly, time, jumps, folds }
  cache.set(c, forecast)
  return forecast
}
export function scoreSummary(r) {
  return `${r.jumps} 跳　${(r.km / KM_AU).toFixed(2)} AU${r.uly ? '　' + (r.uly / 1e6).toFixed(2) + ' 光年' : ''}`
}

// Rendering is intentionally downstream of scoring. Show the start while
// armed, the next control during a flight and a short afterglow at the
// mark the server just accepted. The centre is the authoritative beacon,
// not the offset world-space centre of the visual station mesh.
export function lineState(s) {
  const r = currentTrial(s)
  const c = s.regatta?.courses?.[r?.course]
  if (!c || !s.scene || !s.self || s.self.docked || s.self.action === 'cross' || r.stage === 'retired')
    return null
  const finish = r.stage === 'finished'
  let n = r.stage === 'waiting' ? 0 : r.count + 1
  let alpha = 1,
    crossed = false
  if (r.count && local(s, c.path[r.count])) {
    const elapsed = ((s.scene.frame - r.start + 1 - r.split[r.count - 1]) * s.regatta.ms) / 1000
    if (elapsed >= 5) return null
    n = r.count
    crossed = true
    alpha = Math.min(1, (5 - elapsed) / 2)
  } else if (finish) return null
  const mark = c.path[n]
  const e = mark && target(s, mark)
  if (!e) return null
  const radius = s.regatta.radius
  return {
    x: e.x,
    y: e.y,
    radius,
    passed: crossed,
    armed: n === 0,
    alpha,
    id: e.id,
    delta: e.distance - radius,
  }
}

// Compose the actual local ship and full control radius in physical km.
// Place the baseline nearly parallel to the long dimension of the screen.
export function lineAxis(point, me) {
  const x = me.x - point.x,
    z = point.y - me.y
  const d = Math.hypot(x, z)
  const shift = d ? (Math.max(0, d - point.radius) * 0.5) / d : 0
  return {
    mode: 'race',
    x: point.x + x * shift,
    z: -point.y + z * shift,
    yaw: d ? Math.atan2(-x, z) + Math.PI * 0.5 - 0.18 : 0,
    radius: point.radius,
    hub: [-x * shift, -z * shift],
    ship: [x * (1 - shift), z * (1 - shift)],
  }
}

export function radialPoint(q, me) {
  const dx = me.x - q.x,
    dy = me.y - q.y
  const z = me.z || 0
  const d = Math.hypot(dx, dy, z)
  return d
    ? position3(q.x + (dx * q.radius) / d, q.y + (dy * q.radius) / d, (z * q.radius) / d)
    : { x: q.x + q.radius, y: q.y }
}

// Solve the support function for a horizontal ring against each of the
// four inset camera frustum planes. The right inset reserves the overview.
// A fixed camera multiplier clips distant ships on narrow workstations.
export function trackRange(axis, w, h, pitch) {
  const small = w / h < 1.15
  const x = w * (small ? 0.505 : 0.463)
  const tan = Math.tan(((small ? 65 : 51) * Math.PI) / 360)
  const focal = h / (2 * tan)
  const aside = w >= 900 ? Math.min(395, Math.max(285, 0.209 * w)) : 0
  const bounds = [Math.max(68, w - x - aside - 77), x - Math.min(130, w * 0.14), h * 0.307, h * 0.31]
  const { hub, ship, yaw, radius } = axis
  const co = Math.cos(yaw),
    si = Math.sin(yaw),
    sinP = Math.sin(pitch),
    cosP = Math.cos(pitch)
  let result = 0
  for (let i = 0; i < 4; i++) {
    const k = (focal / bounds[i]) * (i % 2 ? -1 : 1)
    const a = k * (i < 2 ? co : si * sinP) - si * cosP
    const b = k * (i < 2 ? si : -co * sinP) + co * cosP
    result = Math.max(
      result,
      a * hub[0] + b * hub[1] + Math.hypot(a, b) * radius,
      a * ship[0] + b * ship[1],
    )
  }
  return result * 1.035
}
