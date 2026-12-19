import assert from 'node:assert/strict'
import { stars, portList, warpSpeed } from '../web/galaxy.js'
import { KM_AU } from '../web/astrometry.js'
import { chartCharge } from '../web/drivepower.js'
import { portDistances, sharedScale, gridSelection } from '../web/portdistances.js'

// Use directly subtracted XYZ positions in km, independently of leg().
// Full tests for the server-supplied power curves run in foldrates.mjs.
const drives = warpSpeed.map((rate, i) => ({
  start: i + 1,
  halfKm: Math.round((12 + 5 * rate) * KM_AU),
}))
let pairs = 0,
  maxRelative = 0,
  roundedTies = 0,
  extreme = 0
const km = (a, n, m) => {
  const x = a.ways[n],
    y = a.ways[m]
  return Math.sqrt((x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[6] - y[6]) ** 2)
}
for (const a of stars) {
  const m = { a, i: 0, anchor: -1, here: 0 }
  const hull = a.id % drives.length
  const build = (v = {}, ctx = m) => portDistances(ctx, v, drives, hull)
  const out = build()
  assert.equal(out.active.from, 0)
  const rev = build({ gridHome: a.id, inbound: true })
  assert.equal(out.inbound, false)
  assert.equal(rev.inbound, true)
  assert.deepEqual(out.ports, portList(a.id))
  assert.deepEqual(out.gates, a.gates)
  assert.equal(out.active, out.row.get(0))
  assert.equal(out.pairs.length, a.gates.length * out.ports.length)
  for (const [i, x] of out.pairs.entries()) {
    const y = rev.pairs[i],
      actual = km(a, x.port, x.gate)
    const diff = Math.abs(x.km / actual - 1)
    assert(diff < 1e-12)
    maxRelative = Math.max(maxRelative, diff)
    assert.equal(x.from, y.to)
    assert.equal(y.from, x.to)
    assert.equal(x.km, y.km)
    assert(x.km > KM_AU)
    assert.equal(x.time, y.time)
    assert.equal(x.cost, chartCharge(drives, a.id, x.port, x.gate, hull))
    assert.equal(y.cost, x.port === 0 ? 0 : x.cost)
    assert(out.row.get(x.port).km <= x.km)
    assert(rev.column.get(x.gate).km <= x.km)
    const side = build(gridSelection(a, x, false))
    assert.deepEqual(side.active, x)
    assert.equal(side.reference.gate, x.gate)
    assert.notEqual(side.reference.port, x.port)
    const scale = sharedScale(x, side.reference)
    assert(scale.max >= x.au && scale.max >= side.reference.au && scale.count <= 6)
    const anchor = build({}, { a, i: x.port, anchor: x.gate, here: -1 })
    assert.deepEqual(anchor.active, y)
    assert.equal(anchor.inbound, true)
    const pinned = build({
      ...gridSelection(a, x, true),
      holdGate: out.long.gate,
      holdPort: out.long.port,
    })
    assert.equal(pinned.reference.km, out.long.km)
    assert(pinned.pinned)
    if (x.au.toFixed(2) === side.reference.au.toFixed(2)) roundedTies++
    pairs++
  }
  extreme = Math.max(extreme, out.pairs.length)
  const edge = out.gates.at(-1)
  const remote = build(
    {
      gridHome: (a.id + 1) % 4096,
      inbound: false,
      gridPort: 0,
      gridGate: edge,
      holdPort: 0,
      holdGate: edge,
    },
    { ...m, i: edge, here: -1 },
  )
  assert.equal(remote.inbound, true)
  assert.equal(remote.active, remote.column.get(edge))
  assert(!remote.pinned)
}
assert.equal(pairs, 42990)
assert.equal(extreme, 54)
console.log('PASS both directions, selection, comparison, reciprocal cost, nearest and scale', {
  systems: stars.length,
  pairs,
  extreme,
  roundedTies,
  maxRelative,
})
