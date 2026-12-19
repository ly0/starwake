// Analytic turn hints vs independent, tickwise 3D trajectories. No scene
// or known ship heading is assumed, so directly astern is included.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { turnTime, deviation, indicatedAxis, bearingText } from '../web/vectorhelm.js'
import { driveLoad, resolveDrive } from '../web/propulsion.js'

const { hulls, modules } = JSON.parse(readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
const north = indicatedAxis([36000, 0])
assert.equal(bearingText(north), '000°  /  0.0°')
assert.equal(bearingText(indicatedAxis([9000, 0])), '090°  /  0.0°')
assert.equal(bearingText(indicatedAxis([1, -9000])), '—  /  -90.0°')
assert.equal(indicatedAxis([0, 0]), null)
assert.equal(deviation(north, null), null)
assert(Math.abs(deviation(north, indicatedAxis([18000, 0])) - 180) < 1e-7)

let seed = 36277
const sample = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
const axis = () => indicatedAxis([1 + Math.floor(sample() * 36000), Math.floor(18001 * sample()) - 9000])
let trials = 0,
  trims = 0,
  reverse = 0,
  longest = 0
for (const ship of hulls) {
  for (let i = 0; i < 2048; i++) {
    const fit = [[], [5], [17], [18], [19], [20]][i % 6]
    const d = resolveDrive(ship.drive, ship.speed, fit, modules, Array(14).fill(i % 6))
    const pulse = Math.floor(31 * sample())
    const speed = 1 + Math.floor(d.peak * sample()),
      pct = 1 + Math.floor(100 * sample())
    const back = i % 11 === 0
    const v = back ? north : axis()
    const dest = back ? { x: 0, y: -1, z: 0 } : axis()
    if (back) reverse++
    const predicted = turnTime(d, dest, v, speed, pct, pulse / 5)
    let x = speed * v.x,
      y = speed * v.y,
      z = speed * v.z
    // After the pulse both residual velocity components decay with tau.
    // Bound each by peak * exp(-t/tau), allowing for a full reversal.
    // A capital turning on 1% throttle can need more than five minutes.
    const worstRatio = (d.peak * (1 + 1 / Math.tan(Math.PI / 36))) / (d.cruise * (pct / 100))
    const maxTicks = pulse + Math.ceil(((d.mass * d.inertia) / 200000) * Math.log1p(worstRatio)) + 1
    assert(Number.isSafeInteger(maxTicks) && maxTicks > 0)
    let ticks = 0
    while (x * dest.x + y * dest.y + z * dest.z < Math.hypot(x, y, z) * Math.cos(Math.PI / 36)) {
      const mass = ticks < pulse ? d.hotMass : d.mass
      const damping = Math.exp(-200000 / (mass * d.inertia))
      const command = (pct / 100) * (ticks < pulse ? d.peak : d.cruise)
      x = damping * x + (1 - damping) * command * dest.x
      y = damping * y + (1 - damping) * command * dest.y
      z = damping * z + (1 - damping) * command * dest.z
      if (++ticks > maxTicks)
        throw Error('no convergence ' + JSON.stringify({ ship: ship.name, pct, maxTicks }))
    }
    assert.equal(predicted, ticks / 5, JSON.stringify({ pct, speed, pulse, d, dest, v, ticks, predicted }))
    if (pulse > 0 && ticks > pulse) trims++
    trials++
    longest = Math.max(longest, ticks / 5)
    const self = { action: 'cruise', target: String(pct), speed }
    assert.equal(driveLoad({ self }), pct / 100)
    self.action = 'idle'
    assert.equal(driveLoad({ self }), 0)
  }
}
assert.equal(trials, hulls.length * 2048)
assert(trims > 4000 && reverse > 1200 && longest > 300)
console.log('PASS turn, pulse expiry, astern and engine power', { trials, trims, reverse, longest })
