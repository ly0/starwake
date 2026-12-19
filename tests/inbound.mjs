import assert from 'node:assert/strict'
import { courseSpeed, coursePhase } from '../web/course.js'
import { leg } from '../web/astrometry.js'
import { profile, timeAt, KM_AU } from '../web/foldspeed.js'
import { transferAt } from '../web/sightline.js'
import { makeTrack } from '../web/flyby.js'
import { coursePercent } from '../web/passage.js'

// Reference run with an equipped industrial capital. The closing leg
// has no cruise plateau. The observer must see its entire deceleration.
const fixture = {
  port: { id: 'yard-11', variant: 5334, rimM: 150000, pad: [0, 0, 0] },
  rate: 1.5,
  rise: 14.417353807358927,
  coast: 0,
  fall: 44.062991638293106,
  ticks: 293,
  entry: 54,
  exit: 36,
  peak: 133186302755.9621,
  dock: true,
  gap: 2508,
}
const id = 1,
  from = 0,
  to = 194195552,
  hull = 152
const course = leg(id, from, to, hull, fixture)
const seconds = course.time - 2.6,
  au = course.au,
  metres = KM_AU * 1000
assert.equal(seconds, 58.6)
const close = (v, target, err) => assert.ok(Math.abs(v - target) <= err, `${v} != ${target} ± ${err}`)
const sample = (phase) => profile(au, seconds, course.rate, phase, fixture)
close(sample(0).speed * metres, 54, 1e-9)
close(sample(1).speed * metres, 36, 1e-9)
assert.equal(courseSpeed(sample(1).speed), '36 m/s')
assert.equal(sample(1).left, 0)
assert.equal(sample(0).at, 0)
close(sample(fixture.rise / (fixture.rise + fixture.fall)).speed * metres, fixture.peak, 1e-3)
const state = {
  scene: { sector: { id } },
  catalog: { sectors: [{ portClass: 0 }] },
  id: 'pilot',
  self: { class: hull, inbound: fixture, fix: { id, orbit: to, x: 150, y: 20, z: -19 } },
  me: { x: 0, y: 0, z: 0 },
}
const track = makeTrack(state, id, from, to, { n: [1, 0, 0] }, { n: [1, 0, 0] })
assert.equal(track.b.hub.variant, 5334)
assert.equal(track.b.citadel, true)
let previous = -1
for (let i = 0; i <= fixture.ticks; i++) {
  const t = i / fixture.ticks,
    f = sample(t)
  assert.ok(f.fraction > previous && f.fraction <= 1)
  previous = f.fraction
  close(timeAt(au, seconds, course.rate, f.fraction, fixture), seconds * t, 2e-5)
  const replay = coursePhase({ km: au * KM_AU, at: (u) => u }, seconds, course.rate, t, fixture)
  close(replay.fraction, f.fraction, 1e-12)
  const view = transferAt(id, from, to, hull, t, track.path, fixture)
  close(view.speed, f.speed, 1e-12)
  close(view.elapsed, seconds * t, 1e-10)
  close(view.remaining, f.left * KM_AU, 1e-5)
  const pose = track.frame(view, t)
  assert.ok(Number.isFinite(pose.yaw) && Number.isFinite(pose.pitch))
  if (i > fixture.ticks * 0.8)
    assert.ok(!pose.departing && pose.site.citadel && pose.shift.every(Number.isFinite))
}
assert.equal(coursePercent({ ...sample(0.5), inbound: fixture, phase: 0.5, au }), 50)
console.log(
  'PASS inbound clock, industry hull exit, inverse timeline, exterior, instruments and arrival pose',
)
