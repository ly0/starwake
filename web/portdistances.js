// Read the same immutable 3D grid as the helm. Never use projected pixel
// separations, rounded AU strings or the coordinates of a receiving star.
import { portList } from './galaxy.js'
import { leg, KM_AU } from './astrometry.js'
import { chartCharge } from './drivepower.js'

export function portDistances({ a, i, here, anchor }, v, drives, hull = 0) {
  const ports = portList(a.id),
    gates = a.gates
  const focused = [i, anchor, here].find((n) => ports.includes(n) || gates.includes(n))
  const within = v.gridHome === a.id
  const known = within && ports.includes(v.gridPort) && gates.includes(v.gridGate)
  let port = known ? v.gridPort : [i, anchor, here].find((n) => ports.includes(n))
  let gate = known ? v.gridGate : [i, anchor, here].find((n) => gates.includes(n))
  const origin = [anchor, here].find((n) => n === port || n === gate)
  const inbound =
    within && typeof v.inbound === 'boolean' ? v.inbound : gates.includes(origin ?? focused)
  const pairs = ports.flatMap((p) =>
    gates.map((g) => {
      const [from, to] = inbound ? [g, p] : [p, g]
      const { au, time } = leg(a.id, from, to, hull)
      const km = au * KM_AU
      return {
        port: p,
        gate: g,
        from,
        to,
        au,
        km,
        time,
        cost: chartCharge(drives, a.id, from, to, hull),
      }
    }),
  )
  const sort = [...pairs].sort((l, r) => l.km - r.km)
  // A gate can be the chart selection while the ship is on an unrelated
  // moon. In that case show the nearest harbour to this particular gate.
  if (port == null && gate == null) port = ports[0]
  const active = sort.find(
    (p) => (port == null || p.port === port) && (gate == null || p.gate === gate),
  )
  const fixed = within && pairs.find((p) => p.port === v.holdPort && p.gate === v.holdGate)
  // Without a pinned course, compare two ports to the same gate. Pick the
  // larger baseline so it remains informative in densely settled systems.
  const same = sort.filter((p) => p.gate === active.gate)
  const alter = active.km - same[0].km > same.at(-1).km - active.km ? same[0] : same.at(-1)
  const reference = fixed || alter
  const row = new Map(),
    column = new Map()
  for (const p of sort) {
    if (!row.has(p.port)) row.set(p.port, p)
    if (!column.has(p.gate)) column.set(p.gate, p)
  }
  const metric = ['time', 'cost'].includes(v.gridMetric) ? v.gridMetric : 'au'
  return {
    ports,
    gates,
    pairs,
    active,
    reference,
    pinned: !!fixed,
    metric,
    inbound,
    row,
    column,
    short: sort[0],
    long: sort.at(-1),
  }
}

export function gridSelection(a, p, inbound) {
  return { gridHome: a.id, gridPort: p.port, gridGate: p.gate, inbound }
}

export function sharedScale(first, second) {
  const longest = Math.max(first.au, second.au)
  // Keep nice tick intervals and room at the far end for both terminators.
  const step =
    [0.5, 1, 2, 2.5, 5, 10, 20, 25, 50, 100].find((n) => n * 6 >= longest) ?? Math.ceil(longest / 6)
  const count = Math.ceil(longest / step)
  return { max: count * step, step, count }
}
