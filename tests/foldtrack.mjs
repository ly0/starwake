import assert from 'node:assert/strict'
import * as T from 'three'
import { arrivalPoint } from '../web/clearray.js'
import { warpSpeed, stars, gateDest } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
import { profile, driveCurve, timeAt, foldClock } from '../web/foldspeed.js'
import { exitVector, laneEndpoint, transitPower, makeTrack } from '../web/flyby.js'
import { approachOffset } from '../web/arrivalview.js'
import { finalApproach } from '../web/approachplan.js'
import { transferAt, aimAt } from '../web/sightline.js'
import { projectRange } from '../web/sliprig.js'
const close = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) <= tol, a + ' != ' + b + ' tol ' + tol)
// Replay ten different cadences with bursty snapshots and delayed samples.
let rendered = 0,
  held = 0
for (const fps of [6, 11, 15, 22, 24, 30, 50, 59.94, 75, 120]) {
  const clock = foldClock()
  for (const frames of [16, 36, 63, 198, 325]) {
    const duration = frames / 5
    let prev = 0
    const packets = Array.from({ length: frames }, (_, i) => ({
      at: i / 5 + (i % 9 === 8 ? 0.31 : (Math.sin(i * 33) + 1) * 0.022),
      sample: i / frames,
    }))
    packets.splice(7, 3)
    packets.sort((a, b) => a.at - b.at)
    let leading = 0,
      last = 0
    for (let t = 0; t < duration + 0.9; t += 1 / fps) {
      while (packets.length && packets[0].at <= t) last = packets.shift().sample
      leading = Math.max(last, leading)
      const now = clock(last, duration, t)
      assert.ok(now >= prev && now < 1 && now + 1e-10 >= leading)
      assert.ok((now - leading) * duration <= 0.20000001)
      if (prev === now) held++
      rendered++
      prev = now
    }
    const frozen = clock(last, duration, duration + 43)
    assert.ok(frozen >= prev && frozen < 1)
    close(clock(last, duration, duration + 45), frozen)
    assert.equal(clock(null, 0, 99), 0)
    assert.equal(clock(0, duration, 110), 0)
    close(clock(0.25, duration, 156), 0.25 + 0.2 / duration)
    clock(null, 0, 157)
  }
}
console.log(
  'PASS monotone visual samples',
  rendered,
  'held',
  held,
  'freeze, delayed sequence, resume and new leg',
)
let integrals = 0,
  worst = 0,
  maxSpeed = 0
for (const [id, from, to] of [
  [2179, 1, 7],
  [0, 0, 1],
  [0, 0, 18],
  [0, 0, 5],
  [0, 0, 34],
  [0, 0, 35],
  [0, 34, 35],
  [647, 22, 37],
  [1971, 3, 17],
]) {
  for (let hull = 0; hull < warpSpeed.length; hull++) {
    const { au, time, rate } = leg(id, from, to, hull)
    const duration = time - 2.6
    const f = (t) => profile(au, duration, rate, t / duration)
    const { kick, apron, ramp, entry, peak } = driveCurve(au, duration, rate)
    close(f(0).speed, 0)
    close(f(duration).speed, 0)
    close(f(kick).speed, entry)
    close(f(apron).speed, entry)
    close(f(ramp).speed, peak)
    close(f(duration / 2).at, au * 0.5)
    let prev = 0
    const n = 8000
    let area = 0
    for (let j = 1; j <= n; j++) {
      const t = (duration * j) / n,
        a = f(t),
        b = f(duration - t)
      assert.ok(a.at >= prev && a.left >= 0 && a.speed <= rate + 1e-10)
      close(a.at, b.left, 5e-10)
      close(a.speed, b.speed, 5e-10)
      if (j < n) worst = Math.max(worst, Math.abs(timeAt(au, duration, rate, a.fraction) - t))
      maxSpeed = Math.max(maxSpeed, a.speed / rate)
      area += (a.speed * duration) / n
      prev = a.at
    }
    // Integrate the returned speeds without using at() or timeAt().
    close(area / au, 1, 0.000025)
    integrals++
  }
}
assert.ok(worst < 1e-6)
console.log(
  'PASS independent speed integrals',
  integrals,
  'worst time difference',
  worst,
  'max speed / rating',
  maxSpeed,
)

// Verify arbitrary clearances, including exactly parallel vectors.
let tangents = 0
const v3 = (n) => new T.Vector3().fromArray(n)
const rng = (k) => 0.5 + 0.5 * Math.sin(3323.17 * k)
for (let i = 1; i <= 12000; i++) {
  const axis = new T.Vector3(Math.sin(i * 0.271), Math.sin(i * 0.76), Math.cos(i * 0.271)).normalize()
  const r = rng(i) * 82
  const goal = axis.clone().multiplyScalar(r)
  const radius = 2.6 + rng(i + 17) * 3
  const heading =
    i % 7 ? new T.Vector3(Math.sin(i * 0.37), rng(i * 0.28) - 0.5, Math.cos(i * 0.37)).normalize() : axis
  const n = v3(exitVector(heading.toArray(), goal.toArray(), radius))
  close(n.length(), 1, 1e-9)
  const closest = goal.clone().sub(n.clone().multiplyScalar(Math.max(0, goal.dot(n))))
  assert.ok(closest.length() + 1e-6 >= Math.min(r, radius))
  tangents++
}
const catalog = { sectors: [{ portClass: 0 }] }
let endpoints = 0,
  offices = 0,
  gates = 0
for (const a of stars)
  for (let way = 0; way < a.ways.length; way++) {
    if (!a.ways[way][5] && gateDest(a, way) == null) continue
    const pilot = 'demo-' + a.id.toString(36)
    const p = finalApproach(a.id, way, pilot, catalog)
    if (p.gate) gates++
    else offices++
    for (const km of [p.min, p.gate ? 7.8 : 3, 23, 40]) {
      const point = laneEndpoint(a.id, way, pilot, catalog, null, km)
      const expected = approachOffset(p, km)
      close(point.beacon[0], -expected.dx)
      close(point.beacon[1], -(expected.dz || 0))
      close(point.beacon[2], -expected.dy)
      close(point.gap, km, 0.015)
      close(point.radius, km + (p.hub.rimM || 0) / 1000, 0.015)
      const release = laneEndpoint(a.id, way, pilot, catalog, arrivalPoint(p, km))
      close(v3(point.delta).distanceTo(v3(release.delta)), 0)
      const u = v3(point.lane),
        v = v3(point.delta)
      close(u.length(), 1)
      assert.ok(v.dot(u) > 0)
      endpoints++
    }
  }
assert.equal(offices, 15206)
assert.equal(gates, 11088)
console.log(
  'PASS exterior tangent clearances',
  tangents,
  'handoff offsets',
  endpoints,
  offices,
  'ports',
  gates,
  'gates',
)
let views = 0
const camera = new T.PerspectiveCamera(51, 1.7, 0.003, 420)
const position = new T.Vector3(12.3, -0.82, -7.1)
camera.position.copy(position)
for (const range of [2, 8, 30, 160, 480, 1550, 5999]) {
  const shift = new T.Vector3(1, 1, -3).setLength(range)
  const scale = projectRange(range)
  camera.lookAt(position.clone().add(shift))
  camera.updateMatrixWorld()
  for (let i = 0; i < 300; i++) {
    const vector = shift
      .clone()
      .add(new T.Vector3(Math.sin(i), Math.sin(i * 0.37), Math.cos(i)).multiplyScalar(0.77))
    const exact = position.clone().add(vector).project(camera)
    const fit = position.clone().addScaledVector(vector, scale).project(camera)
    close(exact.x, fit.x, 2e-12)
    close(exact.y, fit.y, 2e-12)
    assert.ok(fit.z < 1 && fit.z > -1)
    views++
  }
}
console.log('PASS screen-angle invariance across depth range', views)
const pilot = { me: { x: 0, y: 0 }, self: {}, id: 'flight-demo', catalog }
for (const to of [34, 35, 18, 1, 5]) {
  const n = aimAt(0, 0, to),
    track = makeTrack(pilot, 0, 0, to, n, n)
  let old
  for (let i = 0; i <= 1000; i++) {
    const transfer = transferAt(0, 0, to, 0, i / 1000)
    const f = track.frame(transfer, i / 1000)
    assert.ok(transitPower(transfer) >= 0 && f.power <= 1)
    if (i === 500) {
      if (to === 18) assert.ok(f.power < 0.15)
      if (to === 34) assert.ok(f.power > 0.99)
    }
    if (!i || i === 1000) assert.equal(f.power, 0)
    if (old) assert.ok(v3(f.n).distanceTo(v3(old.n)) < 0.014)
    old = f
    if (f.site) {
      assert.ok(f.shift.every(Number.isFinite))
      if (i === 0 || i === 1000) close(v3(f.shift).distanceTo(v3(f.site.delta)), 0)
    }
  }
}
console.log('PASS continuous lane axes and range-sensitive exposure')
