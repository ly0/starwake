import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolveDrive } from '../web/propulsion.js'
import { pursuitHead, sightBearing } from '../web/pursuit.js'
const { hulls, modules } = JSON.parse(readFileSync('internal/sim/catalog.json'))
const d2r = Math.PI / 180
const angle = (x) => Math.abs(Math.atan2(Math.sin(x), Math.cos(x)))
const start = 32.51 * d2r
let steady = 0,
  flights = 0,
  spread = 0
function flight(d, hot, fps) {
  const head = pursuitHead()
  let y = 0,
    p = 0,
    max = 0,
    first = 0,
    half = 0,
    then = 0,
    coast = 0
  for (let i = 0; i < fps * 9; i++) {
    const time = i / fps
    const stop = time >= 5 && time < 6
    const dest = time < 4 ? start : time < 6 ? -2.94 : 0.63
    const pose = head.step(y, p, dest, time < 4 ? 0 : 0.38, 1 / fps, d, hot, stop, false)
    const speed = Math.hypot(pose.yaw - y, pose.pitch - p) * fps
    if (i > 0) assert(Math.abs(speed - then) * fps < 4.2)
    then = speed
    max = Math.max(max, speed)
    assert(speed <= 1.22)
    assert(Number.isFinite(pose.yaw + pose.pitch))
    if (time < 4) {
      assert(pose.yaw + 1e-6 >= y)
      assert(pose.yaw < start + 1e-3)
      if (time <= 0.1 - 1e-10) first = pose.yaw
      if (!half && pose.yaw >= start * 0.5) half = (i + 1) / fps
    }
    if (i === 4 * fps - 1) assert(Math.abs(pose.yaw - start) < 0.0002)
    if (i === 6 * fps - 1) coast = speed
    p = pose.pitch
    y = pose.yaw
  }
  assert(first < 1.18 * d2r)
  assert(coast < 0.02 && half > 0 && half < 1.1)
  head.clear()
  const released = head.step(y, p, -1.5, 0.85, 1 / fps, d, hot, true, false)
  assert.equal(released.yaw, y)
  assert.equal(released.pitch, p)
  flights++
  return { first, half, max }
}
for (const h of hulls) {
  for (const hot of [false, true]) {
    const cases = []
    for (const slots of [[], [5], [17], [17, 17]]) {
      const d = resolveDrive(h.drive, h.speed, slots, modules, [])
      const samples = [20, 30, 60, 90, 120, 240].map((fps) => flight(d, hot, fps))
      const dates = samples.map((q) => q.half)
      const diffusion = Math.max(...dates) - Math.min(...dates)
      assert(diffusion <= 0.055)
      spread = Math.max(diffusion, spread)
      cases.push(dates.at(-1))
    }
    assert(cases[0] <= cases[1] && cases[0] >= cases[2])
    if (cases[0] !== cases[1] && cases[0] !== cases[2]) steady++
  }
}
const head = pursuitHead()
let y = 179 * d2r,
  p = 0
const d = resolveDrive(hulls[0].drive, hulls[0].speed, [], modules, [])
for (let i = 0; i < 280; i++) {
  const a = head.step(y, p, -179 * d2r, 0, 1 / 60, d, false, false, true)
  assert(a.yaw >= y - 1e-7)
  y = a.yaw
  p = a.pitch
}
assert(angle(y + 179 * d2r) < 1e-6)
const star = sightBearing(0, 50, 0, y, p)
assert.equal(star.yaw, y)
assert(star.pitch < 0 && star.pitch > -Math.PI / 2)
const south = sightBearing(0, -50, 0, y, p)
assert(south.pitch > 0 && south.pitch < Math.PI / 2)
assert.deepEqual(sightBearing(0, 0, 0, y, p), { yaw: y, pitch: p })
// Noise across the anti-meridian cannot make the camera hunt.
head.clear()
let a = 0
for (let i = 0; i < 700; i++) {
  const goal = i % 2 ? Math.PI - 1e-5 : -Math.PI + 1e-5
  const q = head.step(a, 0, goal, 0, 1 / 120, d, false, false, true)
  assert(q.yaw >= a - 1e-6)
  a = q.yaw
}
assert(angle(a - Math.PI) < 0.0005)
console.log('PASS inertial camera head', { flights, steady, spread, heading: a / d2r })
