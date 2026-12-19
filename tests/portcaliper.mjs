// Exhaustively validate the identity and units of every permanent installation.
// Static drawings and the in-flight camera must use the same meshes.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { structure, dimensions, neighbouringSites } from '../web/dimensions.js'
import { observer, waypoint, distance, delta } from '../web/orbitalframe.js'
import { stars, portList, gateDest, gateWay } from '../web/galaxy.js'
import { KM_AU } from '../web/astrometry.js'
import { Euler, Vector3 } from 'three'
import { stationRadii } from '../web/stationgauge.js'
import { archAngles } from '../web/proportions.js'
import { footprint } from '../web/outlines.js'
import { silhouettes } from '../web/dockplans.js'
import { envelopes } from '../web/envelopes.js'
import { KM_LY, KM_UNIT } from '../web/lightyear.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const counts = {},
  spans = {}
let portGate = 0,
  ties = 0,
  station = 0,
  deep = 0,
  high = 0
let nearest = Infinity,
  longest = 0
const same = (a, b, note = '', epsilon = 1e-9) =>
  assert.ok(Math.abs(a - b) < epsilon, note + ' ' + a + ' vs ' + b)

for (const a of stars) {
  const id = a.id,
    ports = portList(id)
  const sel = [...ports, ...a.gates]
  assert.ok(ports.length && a.gates.length)
  for (const way of sel) {
    const m = structure(id, way, catalog),
      key = m.key
    assert.equal(m.gate, gateDest(a, way) != null)
    const plate = footprint(m.e, id, way, catalog)
    assert.equal(key, plate.key)
    assert.ok(
      !m.title.includes('undefined') && !m.host.includes('undefined') && m.note && m.design && m.text,
    )
    if (m.gate) assert.ok(m.span > 2 && m.span < 10)
    else {
      const diameter = stationRadii[m.style] / 500
      assert.ok(m.span > diameter * .72 && m.span <= diameter, key + ' ' + m.span + '/' + diameter)
    }
    if (spans[key] !== undefined) same(m.span, spans[key])
    spans[key] = m.span
    counts[key] = (counts[key] || 0) + 1
    assert.equal(m.points.length * 3, envelopes[key].length)
    const axis = observer(id * 0.56 + way, way * 0.23)
    const bounds = dimensions(m.points, axis)
    for (const dim of [bounds.width, bounds.height]) assert.ok(dim > 0 && dim <= m.span + 1e-7)
    // Independently rotate the local vertices as in the Three.js model.
    const matrix = observer(plate.yaw, 0)
    const i = 3 * ((way + id) % m.points.length)
    const xyz = envelopes[key].slice(i, i + 3).map((v) => v * plate.km * 5e-10)
    let p
    if (m.gate) {
      const n = new Vector3(0, -1, 0).applyEuler(new Euler(...archAngles(m.style)))
      const az = Math.atan2(n.x, -n.z)
      const altitude = Math.asin(n.y)
      const y = new Vector3(0, 1, 0)
      const q = new Vector3(...xyz)
        .applyAxisAngle(y, az)
        .applyAxisAngle(new Vector3(1, 0, 0), m.axis.altitude - altitude)
        .applyAxisAngle(y, -az - plate.yaw)
      p = [q.x, q.z, q.y]
    } else p = matrix.project([xyz[0], xyz[2], xyz[1]])
    same(distance(delta(p, m.points[i / 3])), 0, key + ' installation')
    const neighbours = neighbouringSites(m, way % 8)
    if (m.gate) {
      const pair = neighbours.shift()
      assert.equal(pair.id, m.dest)
      assert.equal(pair.way, gateWay(m.dest, id))
      const b = stars[m.dest]
      const shift = delta(waypoint(b.ways[pair.way]), waypoint(a.ways[way]))
      const gap = Math.hypot(
        (b.x - a.x) * KM_UNIT + shift[0],
        (b.y - a.y) * KM_UNIT + shift[1],
        (b.z - a.z) * KM_UNIT + shift[2],
      )
      same(pair.ly, gap / KM_LY)
      assert.ok(gap > KM_AU * 500)
      assert.match(pair.note, /门址/)
      if (a.ways[way][2]) high++
      else deep++
    } else station++
    assert.equal(neighbours.length, sel.length - 1)
    assert.equal(new Set(neighbours.map((x) => x.way)).size, neighbours.length)
    let previous = 0
    for (const other of neighbours) {
      assert.equal(other.id, id)
      assert.notEqual(other.way, way)
      const au = distance(delta(waypoint(a.ways[way]), waypoint(a.ways[other.way]))) / KM_AU
      same(other.au, au, key + ' xyz')
      assert.ok(au >= previous && other.time > 0)
      previous = au
      if (!m.gate && other.gate) {
        portGate++
        nearest = Math.min(nearest, au)
        longest = Math.max(longest, au)
      } else if (m.gate && other.gate && way < other.way) ties++
    }
  }
}
assert.equal(station, 15206)
assert.equal(high + deep, 11088)
assert.equal(high, 8214)
assert.equal(portGate, 42990)
assert.equal(ties, 11004)
assert.equal(nearest.toFixed(6), '1.264328')
assert.equal(longest.toFixed(6), '175.870662')
assert.equal(Object.keys(counts).length, silhouettes.length + 3)
assert.equal(structure(0, 1, catalog), null)
assert.equal(structure(-1, 0, catalog), null)
for (const key of Object.keys(spans).sort((x, y) => x.localeCompare(y, 'en', { numeric: true })))
  console.log(key, counts[key], Math.round(spans[key] * 1000) + 'm')
console.log({ station, high, deep, portGate, ties, nearest, longest })
console.log(
  'PASS each orbital site, station and gate chord, orientation, neighbour and gate-pair distance',
)
