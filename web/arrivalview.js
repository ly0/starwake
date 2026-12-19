// Use only the public chart, our ship's own arrival lane and the same
// quantisation as the incoming server snapshot. No actor lookups.
import { arrivalPoint as physicalArrival } from './clearray.js'
import { fieldAt, offset, radians, angles, framing } from './parallax.js'
import { localFix } from './shipview.js'
import { neighbourField, primaryView } from './neighbours.js'
import { wayAt, stars, gateDest } from './galaxy.js'
import { foreground, limbView } from './limbscope.js'

// Go math.Round rounds half away from zero, including at a negative X.
// Quantise all coordinates before subtracting, matching localFrame.
import { transmitted } from './endpoints.js'
export { transmitted }
export function approachOffset(plan, km) {
  const p = physicalArrival(plan, km),
    b = plan.hub
  const dx = transmitted(p.x) - transmitted(b.x)
  const dy = transmitted(b.y) - transmitted(p.y)
  const dz = transmitted(p.z || 0) - transmitted(b.z || 0)
  return dz ? { dx, dy, dz } : { dx, dy }
}
export function arrivalField(plan, km, origin = fieldAt(plan.id, plan.to), extra) {
  const { dx, dy, dz } = approachOffset(plan, km)
  return neighbourField(localFix(origin, dx, dy, dz).eye, extra)
}

// Group adjacent selectable kilometre marks. This is deliberately discrete.
// A clear interval is a list of selectable drops, not a navigation corridor.
export function intervals(entries) {
  const result = []
  for (const { km, code, screen } of entries) {
    const prev = result.at(-1)
    if (prev && prev.code === code && prev.screen === screen && km === prev.last + 1) prev.last = km
    else result.push({ first: km, last: km, code, screen })
  }
  return result
}
export const skyCode = (q) => (q.shadow?.full ? 'hidden' : q.shadow ? 'partial' : 'clear')
export function readSky(q) {
  return { code: skyCode(q), screen: q.shadow?.disc?.key || '' }
}
export function nearestClear(row, km) {
  if (!row) return null
  let near = null,
    d = Infinity
  for (const r of row.runs) {
    if (r.code !== 'clear') continue
    const k = Math.max(r.first, Math.min(km, r.last))
    if (Math.abs(k - km) < d) {
      d = Math.abs(k - km)
      near = k
    }
  }
  return near
}

function edgeFor(field, q, key) {
  if (!key) return null
  const disc = field.byKey.get(key)
  if (!disc || disc === q || disc.distance >= q.distance) return null
  const gap = offset(q.n, disc.n)
  if (gap >= Math.PI / 2) return null
  return { disc, delta: gap - disc.half, clearance: Math.sin(gap) * disc.distance - disc.radius }
}
const isBeacon = (q) => q.type === 'gate' || q.type === 'port'
export function arrivalSummary(fid, key, keep) {
  const target = fid.byKey.get(key)
  if (!target) return null
  const screen = target.shadow?.disc.key
  const edge = edgeFor(fid, target, screen || keep) || foreground(fid, target)
  return { field: fid, target, edge, ...readSky(target) }
}
function skyView(f, q) {
  const home = f.byKey.get(f.home)
  const ref = q.shadow?.disc || (q.remote != null ? q.gate : null) || home
  const small = 49 * radians
  if (ref && ref !== q && offset(q.n, ref.n) + ref.half + q.half < 93 * radians) {
    const pose = framing(f, q, ref)
    const sum = (p, other) =>
      offset(
        [Math.sin(p.yaw) * Math.cos(p.pitch), Math.sin(p.pitch), -Math.cos(p.yaw) * Math.cos(p.pitch)],
        other.n,
      )
    if (sum(pose, q) + q.half < pose.cone * 0.45 && sum(pose, ref) + ref.half < pose.cone * 0.45) {
      return { ...pose, cone: Math.max(small, pose.cone) }
    }
  }
  const p = q.remote != null ? primaryView(f, q) : framing(f, q)
  // Keep the star and the gate from defining an artificially tiny sky.
  const centered = q.half > 0 ? p : { ...angles(q.n), cone: small }
  return { ...centered, cone: Math.max(small, centered.cone) }
}
const order = { gate: 0, port: 1, stellar: 2, star: 3, planet: 4, moon: 5 }
export function arrivalSurvey(plan, from, extra) {
  const fixed = fieldAt(plan.id, plan.to)
  const origin = neighbourField(fixed, extra)
  const skies = new Map([[0, origin]])
  for (let km = plan.min; km <= plan.max; km++) skies.set(km, arrivalField(plan, km, fixed, extra))
  const craft = stars[plan.id]
  const returnKey = wayAt(craft, from)?.[5] || gateDest(craft, from) != null ? 'w' + from : null
  const exit = gateDest(craft, plan.to)
  const targets = origin.all.map((q) => {
    const key = q.key
    const readings = []
    for (const [km, f] of skies) {
      if (!km) continue
      const actual = f.byKey.get(key)
      readings.push({ km, ...readSky(actual) })
    }
    const runs = intervals(readings)
    const screen = runs.find((e) => e.screen)?.screen || q.shadow?.disc.key
    const variable = runs.some((v) => v.code !== runs[0].code)
    const near = foreground(origin, q, screen)
    const keep = screen || near?.disc.key
    const row = {
      q,
      key,
      runs,
      variable,
      keep,
      sky: skyView(origin, q),
      beacon: isBeacon(q),
      source: returnKey === key,
      destination: exit != null && q.remote === exit,
    }
    if (keep) {
      // Pick one field of view spanning all integer stops and the beacon.
      let cone = 0
      for (const f of skies.values()) {
        const target = f.byKey.get(key),
          edge = edgeFor(f, target, keep)
        if (edge) cone = Math.max(cone, limbView(target, edge).cone)
      }
      if (cone) row.cone = cone
    }
    return row
  })
  targets.sort((a, b) => order[a.q.type] - order[b.q.type] || a.q.distance - b.q.distance)
  const lookup = new Map(targets.map((q) => [q.key, q]))
  const changes = targets.filter((r) => r.variable)
  const initial =
    changes[0] || lookup.get(returnKey) || targets.find((r) => r.destination) || lookup.get(origin.home)
  const read = (key, km) => {
    const row = lookup.get(key),
      f = skies.get(km)
    if (!row || !f) return null
    const current = arrivalSummary(f, key, row.keep)
    return { ...current, row, km, origin }
  }
  return { plan, from, targets, lookup, initial, changes, read }
}
export function arrivalPose(reading, mode, site) {
  const { row, target, edge, field } = reading
  if (mode === 'rim' && edge && row.cone) return { ...angles(target.n), cone: row.cone }
  if (mode === 'detail') {
    if (site && !site.dark) return site.fit
    if (!site && !target.shadow?.full) return target.fit || framing(field, target)
    if (edge && row.cone) return { ...angles(target.n), cone: row.cone }
  }
  return row.sky
}
