// Same departure system and ship. Two fresh pilots on a scratch server.
import assert from 'node:assert/strict'
import { universe } from './host.mjs'
import { flightCost, fastest } from '../web/fastest.js'
import { courseReport, route } from '../web/graph.js'
import { gateKey, gateWay, high } from '../web/galaxy.js'

await universe(async ({ connect, wait }) => {
  // From this dock the 7-jump itinerary crosses two long systems.
  // The 8-jump itinerary can save a full gate approach and more.
  const end = 686
  const [a, b] = await Promise.all([connect('浮灯'), connect('松纹')])
  a.send('brief')
  b.send('brief')
  await wait(() => a.brief?.stats.drive && b.brief?.stats.drive, 9000, 'fitted drives')
  const paths = [
    route(0, end, true),
    fastest(0, 0, [end], { arrival: 0, safe: true, drive: b.brief.stats.drive }),
  ]
  const start = Math.max(a.scene.frame, b.scene.frame)
  async function ride(p, path) {
    assert.equal(p.scene.sector.id, 0)
    assert.equal(p.self.class ?? 0, 0)
    const report = courseReport(0, 0, path, 0, 0)
    const plan = flightCost(report, p.self.maxSpeed, undefined, 0, p.brief.stats.drive)
    const tag = path.length + ' jumps'
    console.log(tag, path, report.au.toFixed(2), 'AU', plan.seconds, 's')
    let elapsed = 0
    for (const [i, target] of path.entries()) {
      elapsed += report.legs[i].time + plan.approaches[i]
      assert.ok(high(target))
      const id = p.scene.sector.id
      await wait(() => p.self.energy >= 28)
      // Compare both star chart estimates with the automated 10 km approach.
      p.send('jump', { origin: id + 1, value: target, target: gateKey(id, target), mode: 'auto' })
      await wait(() => p.scene.sector.id === target, 65000)
      assert.equal(p.scene.sector.orbit, gateWay(target, id))
      assert(p.scene.reception[p.self.id] > 0)
      const actual = (p.scene.frame - start) / 5
      assert(Math.abs(actual - elapsed) <= 1.2, 'cumulative ETA drift at ' + target)
      console.log(tag, target, actual, p.self.energy)
    }
    p.send('dock', { origin: end + 1, value: 0, item: p.scene.sector.orbit, mode: 'port' })
    await wait(() => p.self.docked, 47000)
    assert.equal(p.scene.sector.orbit || 0, 0)
    const total = (p.scene.frame - start) / 5
    assert(Math.abs(total - plan.seconds) <= 2.0)
    console.log('berth', tag, total, 's')
    return total
  }
  const times = await Promise.all([ride(a, paths[0]), ride(b, paths[1])])
  assert(paths[0].length < paths[1].length)
  assert(times[1] < times[0] - 4)
  console.log('PASS time comparison', times)
})
