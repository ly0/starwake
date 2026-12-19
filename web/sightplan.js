import { adjustedLeg } from './propulsion.js'
// Route selection for double-station parallax work. The plan predicts a
// normal 7.8 km drop, but only a recorded exposure counts as a reading.
import { wayAt, stars, gateDest, gateWay, portList } from './galaxy.js'
import { fieldAt } from './parallax.js'
import { localFix } from './shipview.js'
import { leg, orbitOf } from './astrometry.js'
import { finalApproach } from './approachplan.js'
import { approachOffset } from './arrivalview.js'
import { chartRim } from './installation.js'
import {
  observeAt,
  surveyField,
  surveyStars,
  reducePair,
  rewardPreview,
  restorePair,
} from './triangulation.js'

// Optical reduction always uses the original XYZ vector. A ship's
// working range, including the 20 m quantisation allowance, is a gap.
export function surveyRange(field, x, y, z = 0) {
  return Math.max(0, Math.hypot(x, y, z) - chartRim(stars[field.id], field.way))
}
const meters = new WeakMap()
const isPort = (id, i) => !!wayAt(stars[id], i)?.[5]
const known = (id, i) => isPort(id, i) || gateDest(stars[id], i) != null
function preferences(s, id) {
  if (s.plateChoice?.system === id && s.plateChoice.pilot === s.id) return s.plateChoice
  // Keep optional route choices through a page reload, never observations.
  // All saved values are validated against the active chart below.
  let prior = null
  try {
    prior = JSON.parse(sessionStorage.getItem('swSurveyChoice'))
  } catch {}
  if (
    prior?.system === id &&
    prior.pilot === s.id &&
    surveyStars(id).includes(prior.star) &&
    (prior.port == null || (Number.isInteger(prior.port) && isPort(id, prior.port))) &&
    (prior.gate == null || stars[id].gates.includes(prior.gate))
  )
    return (s.plateChoice = prior)
  return (s.plateChoice = { system: id, pilot: s.id })
}
export function chooseSurvey(s, values) {
  const system = s.scene.sector.id
  s.plateChoice = { ...preferences(s, system), ...values }
  try {
    sessionStorage.setItem('swSurveyChoice', JSON.stringify(s.plateChoice))
  } catch {}
}
const hereFirst = (r, here) => r.a.way === here || r.b.way === here
const bestOrder = (here) => (a, b) =>
  Number(b.clean) - Number(a.clean) ||
  Number(hereFirst(b, here)) - Number(hereFirst(a, here)) ||
  b.milliarcs - a.milliarcs

function table(s, id, here, fix, started) {
  const system = stars[id]
  const brief = s.brief.career
  const last = brief.plates?.find((f) => f.system === id)
  const a = started?.a?.[0] - 1,
    b = started?.b?.[0] - 1
  const ports = portList(id)
  const corridor = [...ports, ...system.gates]
  const sources = new Map()
  for (const i of corridor) {
    let source
    if (i === a || i === b) {
      const record = i === a ? started.a : started.b
      source = {
        field: surveyField(id, record, started),
        dx: record[1] / 100,
        dy: record[2] / 100,
        dz: (record[3] || 0) / 100,
        kind: 'saved',
      }
    } else if (i === here && fix) {
      if (s.self.docked)
        source = { field: localFix(fix.reference, 1, 1).eye, dx: 1, dy: 1, kind: 'undock' }
      else source = { field: fix.eye, dx: fix.dx, dy: fix.dy, dz: fix.dz, kind: 'actual' }
    } else {
      const goal = finalApproach(id, i, s.id, s.catalog)
      const { dx, dy } = approachOffset(goal, 7.8)
      source = { field: localFix(fieldAt(id, i), dx, dy).eye, dx, dy, kind: 'plan' }
    }
    sources.set(i, source)
  }
  const targets = surveyStars(id).map((t) => {
    const gate = gateWay(id, t)
    const sites = new Map()
    for (const [i, f] of sources) {
      sites.set(i, {
        ...observeAt(f.field, t),
        kind: f.kind,
        dx: f.dx,
        dy: f.dy,
        dz: f.dz || 0,
        port: isPort(id, i),
      })
    }
    const pairs = []
    for (const i of ports)
      for (const k of system.gates) {
        const port = sites.get(i),
          relay = sites.get(k)
        const first = started?.star === t ? a : here
        pairs.push(first === k ? reducePair(relay, port) : reducePair(port, relay))
      }
    const fixed = started?.star === t
    const choices = fixed
      ? pairs.filter((p) => p.a.way === a && (!started.b || p.b.way === b))
      : pairs
    choices.sort(bestOrder(here))
    const best = choices[0]
    return {
      star: t,
      gate,
      sites,
      choices,
      best,
      distance: best.a.q.stellar,
      gateRange: gate == null ? Infinity : leg(id, Math.max(0, here), gate).au,
      local: !!best?.clean && hereFirst(best, here),
    }
  })
  targets.sort(
    (a, b) =>
      Number(b.local) - Number(a.local) ||
      Number(b.best.clean) - Number(a.best.clean) ||
      a.gateRange - b.gateRange ||
      a.distance - b.distance,
  )
  return { targets, ports, gates: system.gates, here, id, last, stored: restorePair(last) }
}

export function masterTable(s) {
  const id = s.scene.sector.id,
    here = orbitOf(s)
  const career = s.brief.career
  const sheet = career.exposure
  const started = sheet?.system === id ? sheet : null
  const coords = known(id, here) ? s.skySensor.sample() : null
  const key = [
    s.id,
    id,
    here,
    coords?.dx,
    coords?.dy,
    coords?.dz,
    +!!s.self.docked,
    started?.ref,
    ...(started?.b || []),
    career.serial,
    career.plates?.length,
    career.plates?.find((p) => p.system === id)?.b,
  ].join('|')
  let old = meters.get(s)
  if (old?.key !== key) {
    old = { key, result: table(s, id, here, coords, started) }
    meters.set(s, old)
  }
  return old.result
}
export function surveyPlan(s) {
  const grid = masterTable(s)
  const { targets, id, here, stored } = grid
  const sheet = s.brief.career.exposure
  const started = sheet?.system === id ? sheet : null
  const prefs = preferences(s, id)
  const star = started?.star ?? prefs.star
  const subject = targets.find((row) => row.star === star) || targets[0]
  const { choices } = subject
  const fixed = subject.star === prefs.star
  const port = fixed ? prefs.port : null,
    gate = fixed ? prefs.gate : null
  const pair =
    choices.find(
      (r) =>
        (port == null || r.a.way === port || r.b.way === port) &&
        (gate == null || r.a.way === gate || r.b.way === gate),
    ) || subject.best
  const station = pair.a.port ? pair.a : pair.b
  const relay = pair.a.port ? pair.b : pair.a
  const complete = !!started?.b
  const next = complete ? station : started ? pair.b : pair.a
  const other = sheet && sheet.system !== id ? sheet : null
  const pay = rewardPreview(id, pair, stored)
  const travel = adjustedLeg(leg(id, here, next.way, s.self.class), s.brief?.stats?.drive)
  const stationHere = isPort(id, here)
  const inRange = next.way === here && surveyRange(next.field, next.dx, next.dy, next.dz) <= 40.02 + 1e-9
  return {
    ...grid,
    pair,
    subject,
    started,
    station,
    relay,
    next,
    other,
    complete,
    pay,
    stationHere,
    inRange,
    travel,
  }
}
