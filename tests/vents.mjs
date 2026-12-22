import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { Crust, offsetPoint } from '../web/crust.js'
import { branches, mouths, sources, blast } from '../web/fissures.js'
import { spatter, sprayPattern } from '../web/spatter.js'

const charts = await chartworld('terrainProof')
const { chart } = await chartworld('cameraProof/cinder')
const c = new Crust(chart)
const pattern = sprayPattern()
assert(pattern.length > 700)
const main = mouths(c, 1)
assert(main.some((v) => v.main) && main.length > 5)
assert.deepEqual(main, mouths(c, 1))

let wet = 0,
  worlds = 0,
  aprons = 0,
  valves = 0,
  pieces = 0,
  maximum = -Infinity,
  leap = 0,
  fast = 0
for (const [source] of [...charts, [chart]]) {
  const world = new Crust(source)
  if (!world.solid || source.terrain !== 2) {
    assert(!spatter(world))
    assert.deepEqual(mouths(world, 0), [])
    continue
  }
  worlds++
  for (let site = 0; site < source.sites.length; site++) {
    const lines = mouths(world, site)
    if (lines.length) aprons++
    for (const vent of lines) {
      valves++
      assert(world.at(vent.at) < -23.99)
      // Independent ring search between the throat and splash envelope.
      for (let r = 1.5; r <= 22.5; r += 3)
        for (let i = 0; i < 24; i++) {
          const a = ((i + 0.625) * Math.PI) / 12
          const pos = offsetPoint(vent.at, r * Math.sin(a), r * Math.cos(a), world.R)
          const floor = world.at(pos)
          assert(floor < 0)
          maximum = Math.max(maximum, floor)
          wet++
        }
      for (const now of [0, 51.672, 6782.142, 1954497123.478]) {
        const v = blast(vent, now)
        assert(v.age >= 0 && v.age < vent.period)
        assert(v.pulse >= 0 && v.pulse <= 1)
        assert(v.apex < 48.0001)
        leap = Math.max(leap, v.apex)
        const g = vent.gravity
        for (const [delay, fraction, range, , radius, stretch, start] of pattern) {
          const launch = v.speed * Math.min(1, fraction)
          const arrival = (2 * launch) / g
          const high = launch * arrival * 0.5 - g * arrival * arrival * 0.125
          assert(Math.abs(launch * arrival - 0.5 * g * arrival * arrival) < 1e-9)
          assert(launch > 0 && high > 0 && high <= v.apex + 1e-8)
          assert(delay + arrival < vent.period)
          assert(range + start + radius * stretch * vent.size < 22.5)
          pieces++
          fast = Math.max(fast, range / arrival)
        }
      }
    }
  }
}
assert(valves >= 7 && pieces > 20000)
const start = main.find((v) => v.main)
const t = 3 * start.period - start.phase + 1
const scene = spatter(c)
const near = sources(c)(start.at, 40, t)
assert(near.length <= branches && near[0].v.band === start.band)
assert(Math.abs(near[0].y + 40) < 1e-6)
assert(near[0].pulse > 0.99)
scene.update(start.at, 40, t)
const numbers = scene.field.slice()
assert(numbers[3] > 1)
assert.equal(scene.root.geometry.instanceCount, near.length * pattern.length)
scene.update(start.at, 7500, t)
assert(!scene.root.visible)
assert(!scene.field.some((x) => x !== 0))
scene.update(start.at, 40, t)
assert.deepEqual(scene.field, numbers)
scene.dispose()
console.log({ worlds, aprons, valves, pieces, wet, maximum, leap, fast })
