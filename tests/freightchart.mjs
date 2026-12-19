import { strict as assert } from 'node:assert'
import { transferFrame, flightSheets } from '../web/freightchart.js'
import { stars, portList } from '../web/galaxy.js'
import { waypoint } from '../web/orbitalframe.js'
import { compareFlights } from '../web/fastest.js'

let error = 0,
  count = 0
for (const a of stars) {
  const both = a.gates.concat(portList(a.id))
  for (const origin of both) {
    const start = waypoint(a.ways[origin])
    for (const last of both) {
      const end = waypoint(a.ways[last])
      const m = transferFrame(a, origin, last)
      const [x, y] = m.point(end)
      const length = Math.hypot(...end.map((v, j) => v - start[j]))
      const sun = m.point([0, 0, 0])
      error = Math.max(
        error,
        Math.abs(x - length),
        Math.abs(y),
        Math.abs(Math.hypot(...sun) - Math.hypot(...start)),
        Math.abs(Math.hypot(sun[0] - x, sun[1] - y) - Math.hypot(...end)),
      )
      if (origin !== last) count++
    }
  }
}
// Ordered pairs of gates, stations and mixed endpoints on the enlarged chart.
assert.equal(count, 2 * (11004 + 22728 + 42990))
assert.ok(error < 0.0001, 'distance error ' + error)
const plan = compareFlights(0, 0, [1421], { arrival: 19, safe: true, speed: 1800, hull: 0 })
for (const scale of [false, true]) {
  const markup = flightSheets(plan.short, scale)
  assert.doesNotMatch(markup, /NaN|Infinity|undefined/)
  const sizes = [...markup.matchAll(/data-ruler d="M([\d.]+) 47 H([\d.]+)"/g)].map(
    ([, x, z]) => +z - +x,
  )
  assert.equal(sizes.length, 3)
  const dist = plan.short.report.legs.concat(plan.short.report.landing).map((l) => l.au)
  for (const [n, size] of sizes.entries())
    assert.ok(Math.abs(size / 520 - (scale ? 1 : dist[n] / Math.max(...dist))) < 1e-6)
  console.log('ruler', scale ? 'fit' : 'common', sizes)
}
console.log('PASS heliocentric plane', count, 'transfers, max error', error, 'km')
