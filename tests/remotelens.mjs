// Independent comparison in chart (east, south, height) coordinates.
import assert from 'node:assert/strict'
import { stars, gateWay, gateDest } from '../web/galaxy.js'
import { linkAxis } from '../web/gateaxis.js'
import { KM_UNIT, leg } from '../web/astrometry.js'
import { fieldAt, offset, lens } from '../web/parallax.js'
import { primary } from '../web/neighbours.js'
import { delta, sum, distance, unit, waypoint, dot } from '../web/orbitalframe.js'
import { remoteField, focusPoints, remotePose, baseline, orbitalRay } from '../web/remotelens.js'
const stats = {
  origins: 0,
  systems: 0,
  ports: 0,
  links: 0,
  high: 0,
  deep: 0,
  visible: 0,
  occluded: 0,
  planet: 0,
  fore: 0,
  measurements: 0,
}
const worst = {
  frame: 0,
  direction: 0,
  aperture: 0,
  relative: 0,
  ray: 0,
  transform: 0,
  angle: 0,
  orbit: 0,
}
const check = (key, d) => (worst[key] = Math.max(worst[key], Math.abs(d)))
const renderer = ([x, y, z]) => [x, z, y]
const hidden = []
const scaleOf = (a, b) => [(b.x - a.x) * KM_UNIT, (b.y - a.y) * KM_UNIT, (b.z - a.z) * KM_UNIT]
const full = process.argv.includes('--sweep')
function measure(a, i, from) {
  const b = stars[gateDest(a, i)],
    j = gateWay(b.id, a.id)
  const f = fieldAt(a.id, from)
  const c = remoteField(f, primary(f, b.id))
  assert.equal(c.back, j)
  assert.equal(c.star, b)
  assert.equal(c.gate.way, j)
  assert.equal(c.ports.length, b.ways.filter((q) => q[5]).length)
  assert.equal(c.gates.length, b.gates.length)
  assert.equal(c.planets.length, b.planets)
  assert.equal(c.bodies.length, b.bodies.length)
  const base = scaleOf(a, b),
    p = waypoint(a.ways[from])
  const gate = waypoint(b.ways[j])
  const expected = sum(base, delta(gate, p))
  check('relative', c.km / distance(expected) - 1)
  if (from === i) {
    const axis = linkAxis(a.id, i)
    check('aperture', offset(axis.n, c.gate.n))
    stats.links++
    if (c.gate.parent) stats.high++
    else stats.deep++
  }
  stats.origins++
  let closest = Infinity
  for (const q of c.all) {
    const local =
      q === c.sun ? [0, 0, 0] : q.radius ? b.bodies[q.way - 5].slice(0, 3) : waypoint(b.ways[q.way])
    const xyz = sum(base, delta(local, p))
    check('direction', offset(unit(renderer(xyz)), q.n))
    check('relative', distance(xyz) / q.distance - 1)
    check('ray', Math.sin(q.half) * q.distance - q.radius)
    if (q.path) check('orbit', offset(orbitalRay(c, q, 0), q.n))
    if (q !== c.gate) {
      const m = baseline(c, c.gate, q)
      check('angle', m.gap - offset(q.n, c.gate.n))
      check('transform', Math.hypot(m.depth, m.transverse) / m.km - 1)
      check('relative', m.km / distance(delta(gate, local)) - 1)
      if (!q.radius) {
        check('relative', m.au / leg(c.id, j, q.way).au - 1)
        if (q.type === 'port') {
          stats.ports++
          closest = Math.min(closest, m.km)
        }
      }
    }
    stats.measurements++
  }
  assert.equal(c.ports[0].fromGate, closest)
  // A line intercept must lie on the forward ray before the marker.
  let blocker = null,
    nearest = Infinity
  for (const disc of c.field.discs) {
    const forward = dot(c.gate.n, disc.n) * disc.distance
    if (forward <= 0) continue
    const d = distance(
      delta(
        disc.n.map((x) => x * disc.distance),
        c.gate.n.map((x) => x * forward),
      ),
    )
    if (d >= disc.radius) continue
    const at = forward - Math.sqrt(Math.max(0, disc.radius ** 2 - d ** 2))
    if (at <= 0 || at >= c.km || at >= nearest) continue
    nearest = at
    blocker = disc
  }
  assert.equal(c.gate.shadow?.disc ?? null, blocker, JSON.stringify([a.id, from, i, b.id]))
  if (blocker) {
    stats.occluded++
    if (blocker.host === b.id) stats.planet++
    else stats.fore++
    if (hidden.length < 12 && blocker.host === b.id) hidden.push([a.id, from, b.id, j, blocker.name])
  } else stats.visible++
  if (from !== i) return
  for (const [mode, q] of [
    ['pair', c.gate],
    ['region', c.gate],
    ['local', c.ports[0]],
    ['host', c.gate],
    ['host', c.ports[0]],
    ['disc', c.planets[0]],
  ]) {
    const spec = remotePose(c, q.key, mode)
    const view = lens(spec.yaw, spec.pitch, spec.cone, 492, 662)
    for (const t of mode === 'region' ? c.all : focusPoints(c, q.key, mode)) {
      const image = view.project(t.n)
      assert(image && image.x > 0 && image.x < 492 && image.y > 0 && image.y < 662)
      check('frame', offset(view.unproject(image.x, image.y), t.n))
    }
  }
}
for (const a of stars) {
  if (!full && ![0, 1, 16, 211, 221, 312, 423, 3661, 4095].includes(a.id)) continue
  stats.systems++
  for (const i of a.gates) {
    measure(a, i, i)
    measure(a, i, 0)
  }
}
console.log({ stats, worst, hidden })
for (const [key, e] of Object.entries(worst))
  assert(e < (key === 'ray' ? 1e-8 : key === 'relative' ? 2e-9 : 1e-11), key + ' ' + e)
if (full) {
  assert.deepEqual([stats.systems, stats.links, stats.high, stats.deep], [4096, 11088, 8214, 2874])
  assert(stats.fore > 0 && stats.planet > 0)
}
console.log(
  'PASS both receivers, angular separation, physical scale, foreground transits and depth ordering',
)
