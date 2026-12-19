import { strict as assert } from 'node:assert'
import { firstClose, changeOfCourse, forecastKeels } from '../web/keelpanel.js'
import { flightPaths } from '../web/motion.js'
import { passingSample } from '../web/passcourse.js'

const hull = { mass: 1200000, hotMass: 1700000, inertia: 1.5 }
function scene(track, k, ms, x, v, remote, keel, orbit = 0) {
  const ship = { id: 'test', kind: 'player', action: 'cruise', x, y: 0, z: 3 }
  const helm = {
    position: [Math.round(x * 1e6), 0, 3000000],
    motion: [Math.round(v * 1000), 0, 0],
    command: [Math.round(v * 1000), 0, 0],
    percent: 100,
  }
  if (keel) {
    helm.contact = [Math.round(keel.x * 1e6), 0, 3000000]
    helm.keel = { at: keel.at, count: 1, peer: 'other', frame: k }
  }
  if (remote) ship.wake = [Math.round(v * 10), 0, 0, 15]
  const owner = remote ? { id: 'watch' } : { id: ship.id, action: ship.action, speed: Math.abs(v), helm }
  track.receive({ frame: k, sector: { id: 0, orbit }, entities: [ship], owner }, ms, owner, hull)
  return (dt) => track.at(ship, ms + dt).x
}

let steps = 0,
  worst = 0
for (const remote of [false, true]) {
  for (const sign of [1, -1])
    for (const rate of [17000, 18000, 24500, 29530, 36000, 40000]) {
      const speed = sign * rate,
        paths = flightPaths()
      scene(paths, 0, 0, 0, speed, remote)
      for (let i = 1; i <= 12; i++) {
        const distance = speed * 0.0002 * i
        const show = scene(paths, i, i * 200, distance, speed, remote)
        let prev = show(0)
        for (let step = 1; step <= 40; step++) {
          const now = show(step * 5)
          assert.ok((now - prev) * sign > 0, 'unexpected jump or stall ' + [remote, speed, i, step, now, prev])
          const expected = (i - 1 + step / 40) * speed * 0.0002
          const error = Math.abs(now - expected) * 1000
          worst = Math.max(worst, error)
          assert(error < 0.01, [i, step, now, expected, remote, speed])
          steps++
          prev = now
        }
      }
      // A new grid, even with a matching ID and high velocity, has no chord.
      assert.equal(scene(paths, 13, 2600, 17, speed, remote, null, 2)(0), 17)
    }
}
let turns = 0
for (const period of [200, 400, 600, 1000])
  for (let at = 5000; at < 200000; at += 2500) {
    const track = flightPaths()
    scene(track, 1, 10, 20, 1800, false)
    const show = scene(track, 1 + period / 200, 10 + period, 19.991, -650, false, { x: 20.1, at })
    const hit = period - 200 + at / 1000
    assert(Math.abs(show(hit) - 20.1) < 1e-7)
    assert(show(hit - 2) < 20.1 && show(hit + 2) < 20.1)
    turns++
  }

const mark = (x, y = 0, z = 0) => ({ x, y, z })
const run = [mark(-1), mark(1)]
const stationary = [mark(0), mark(0)]
assert(Math.abs(firstClose(run, stationary, 0.12, 2) - 0.088) < 1e-12)
assert.equal(firstClose(run, [mark(0, 0, 0.2), mark(0, 0, 0.2)], 0.12, 2), undefined)
assert.equal(firstClose(run, run, 0.12, 2), 0)
assert.equal(firstClose(run, stationary, 0.12, 1), undefined)
const local = { id: 'alpha', kind: 'player', action: 'cruise' }
const other = { id: 'beta', kind: 'player', action: 'hold' }
const state = { self: { action: 'cruise', speed: 1800 }, me: local, entities: [local, other], keelRadii: [88993] }
const test = () => {
  const path = { course: run },
    target = { course: stationary }
  const q = { target, current: { path, ...passingSample(path, target) } }
  forecastKeels(state, other, q)
  return q.current.close
}
assert(test() > 0 && test() < 0.1)
state.entities.push({ ...mark(0), kind: 'station' })
assert.equal(test(), undefined)
state.entities.pop()
other.action = 'jump'
assert.equal(test(), undefined)
other.action = 'idle'
assert.equal(test(), undefined)
other.wake = [0, 10000, 0, 0]
assert(test() > 0)
state.keelRadii = null
assert.equal(test(), undefined)
assert.deepEqual(changeOfCourse({ before: [1000000, 0, 0], after: [0, 0, -1000000] }), {
  before: 1000,
  after: 1000,
  angle: 90,
  delta: 1414,
})
assert.equal(changeOfCourse({ before: [0, 0, 0], after: [10000, 0, 0] }).angle, null)
console.log('PASS fast flight and time of contact', JSON.stringify({ steps, worst, turns }))
