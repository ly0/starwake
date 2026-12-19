// A received report is a frozen reading, never a second tactical overview.
// Filters and beam adjustments can preview public chart data. They cannot
// synthesize other ships or merge two observations into a target marker.
import { stars, wayAt } from './galaxy.js'
import { KM_AU } from './astrometry.js'
import { waypoint, unit, delta, distance } from './orbitalframe.js'
import { rangeCeiling, radioSites, sampling, fittedRadius } from './beam.js'
import { routeEchoes } from './broadcast.js'

export function firstTuning(id, way, eye, target) {
  const a = stars[id]
  const all = radioSites(a, way, sampling(eye, [1, 0, 0], rangeCeiling, 3600))
  const r =
    all.find((q) => q.i === target) ||
    all.find((q) => q.kind === 'gate' && q.inside) ||
    all.find((q) => q.kind === 'station' && q.inside) ||
    all[0]
  const small = r.i === target && r.km < KM_AU
  return {
    aim: r.i,
    rangeKm: small
      ? fittedRadius(r.km)
      : Math.round(Math.min(24, Math.max(12, Math.ceil(r.km / KM_AU))) * KM_AU),
    angle: 300,
  }
}
export function focusBeam(id, eye, setting) {
  const { aim, axis, rangeKm, angle } = setting
  if (aim < 0) return sampling(eye, axis, rangeKm, angle)
  const v = delta(waypoint(wayAt(stars[id], aim)), eye)
  // The receiver can pass directly through a chart anchor. Match the
  // simulator's direction for a coincident position.
  return sampling(eye, distance(v) < 1e-9 ? [1, 0, 0] : unit(v), rangeKm, angle)
}
export function prepareSignal(model, eye) {
  model.beam = focusBeam(model.id, eye, model)
  model.sites = radioSites(stars[model.id], model.moving ? -1 : model.way, model.beam)
  model.live = false
  model.traffic = []
  model.shown = new Set()
}
export function readSignal(model, data, lines) {
  if (
    !model ||
    data.system !== model.id ||
    data.way !== model.way ||
    data.ref !== model.ref ||
    data.problem
  )
    return false
  const s = stars[model.id]
  model.beam = sampling(data.eye, data.axis, data.rangeKm, data.angle)
  model.sites = radioSites(s, data.ride ? -1 : data.way, model.beam)
  model.shown = new Set(data.beacons)
  model.traffic = routeEchoes(lines, data)
  model.live = true
  model.history.unshift(data)
  if (model.history.length > 16) model.history.length = 16
  return true
}
export const crewTotal = (d) => d.crews.reduce((v, t) => v + t.anchored + t.crossing, 0)
export function comparePulse(a, b) {
  const before = new Set(b.beacons)
  const after = new Set(a.beacons)
  const entrants = a.beacons.filter((i) => !before.has(i)),
    leaves = b.beacons.filter((i) => !after.has(i))
  const gain = a.traffic.filter((v) => !b.traffic.includes(v)),
    lost = b.traffic.filter((v) => !a.traffic.includes(v))
  const same =
    a.rangeKm === b.rangeKm &&
    a.angle === b.angle &&
    (a.angle === 3600 ||
      (a.aim === b.aim && (a.aim >= 0 || a.axis.every((q, i) => Math.abs(q - b.axis[i]) < 1e-8))))
  return { entrants, leaves, gain, lost, same, diff: crewTotal(a) - crewTotal(b) }
}
export function encodedBeam(model) {
  const { id, way, ref, aim, axis, angle, rangeKm } = model
  return {
    op: 'sweep',
    origin: id + 1,
    item: way,
    ref,
    rangeKm,
    slot: angle,
    ...(aim >= 0
      ? { mode: 'way', value: aim }
      : { mode: 'axis', x: axis[0], y: axis[1], z: axis[2] }),
  }
}
