// Reference computation independent of the installation transform.
// Every camera, both directions of the link and the "opposite gate" landing
// lane use the same signed chord, including the offset of the far gate.
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { stars, gateDest, gateWay } from '../web/galaxy.js'
import { linkAxis, gateSight, formatAxis } from '../web/gateaxis.js'
import { KM_LY, KM_UNIT } from '../web/astrometry.js'
import { finalApproach } from '../web/approachplan.js'
import { fieldAt, offset, angle } from '../web/parallax.js'
import { director } from '../web/skyframe.js'
import { axes } from '../web/pilotspace.js'
import { orientation } from '../web/yardlens.js'
import { observer } from '../web/orbitalframe.js'
import { structure } from '../web/dimensions.js'
import { direction } from '../web/firmament.js'
const errors = { sky: 0, chart: 0, lane: 0, normal: 0, side: 0, flip: 0, centre: 0, relative: 0 }
const mark = (key, value) => (errors[key] = Math.max(errors[key], Math.abs(value)))
const deviations = [],
  elevations = []
let count = 0,
  steep = 0
const eye = new Vector3()
for (const a of stars) {
  assert.equal(linkAxis(a.id, 0), null)
  for (const i of a.gates) {
    const id = a.id,
      b = stars[gateDest(a, i)],
      j = gateWay(b.id, id),
      from = a.ways[i],
      to = b.ways[j]
    const axis = linkAxis(id, i),
      reverse = linkAxis(b.id, j)
    assert.equal(axis.dest, b.id)
    assert.equal(axis.back, j)
    assert.equal(axis.ly, reverse.ly)
    assert(axis.bearing >= 0 && axis.bearing < 360)
    const v = new Vector3(
      (b.x - a.x) * KM_UNIT + to[0] - from[0],
      (b.z - a.z) * KM_UNIT + to[6] - from[6],
      (b.y - a.y) * KM_UNIT + to[1] - from[1],
    )
    mark('relative', v.length() / (axis.ly * KM_LY) - 1)
    const n = v.normalize().toArray()
    mark(
      'flip',
      offset(
        reverse.n,
        n.map((x) => -x),
      ),
    )
    const ref = finalApproach(id, i, 'pilot', {}, 0, 4)
    mark('lane', offset(n, [ref.dx, ref.dz, -ref.dy]))
    const { yaw, pitch } = gateSight(axis)
    mark('normal', offset(n, axes(yaw, pitch).forward))
    const m = structure(id, i, {})
    const front = observer(...orientation(m, 'front'))
    const side = observer(...orientation(m, 'end'))
    const ray = [n[0], n[2], n[1]]
    mark('chart', front.project(ray)[2] + 1)
    mark('side', side.project(ray)[2])
    const field = fieldAt(id, i)
    for (const portrait of [0, 0.5, 1]) {
      const rot = director(field, portrait)
      mark('sky', offset(eye.fromArray(n).applyQuaternion(rot).toArray(), n))
    }
    const sun = direction(id, b.id, field.origin)
    const centre = [sun.x, sun.y, sun.z]
    const expected = new Vector3(
      (b.x - a.x) * KM_UNIT - from[0],
      (b.z - a.z) * KM_UNIT - from[6],
      (b.y - a.y) * KM_UNIT - from[1],
    )
      .normalize()
      .toArray()
    mark('centre', offset(centre, expected))
    deviations.push(offset(n, centre))
    elevations.push(Math.abs(axis.elevation))
    if (Math.abs(axis.elevation) > 45) steep++
    if (id === 0)
      console.log(i, b.name, formatAxis(axis), axis.ly.toFixed(6), angle(deviations.at(-1)))
    count++
  }
}
const median = (values) => values.sort((a, b) => a - b)[values.length / 2]
console.log({
  count,
  steep,
  median: median(elevations),
  max: elevations.at(-1),
  stellarOffset: angle(median(deviations)),
  maximumOffset: angle(deviations.at(-1)),
  errors,
})
assert.equal(count, 11088)
for (const v of Object.values(errors)) assert(v < 1e-12)
assert(deviations[0] > 0 && deviations.at(-1) > 0.0001)
console.log(
  'PASS all links, opposed directions, local incident lanes, independent sky and instrument bearings',
)
