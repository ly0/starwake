import { referenceHost } from './referencehost.mjs'
import { strict as assert } from 'node:assert'
import { stars } from '../web/galaxy.js'
import {
  dot,
  delta,
  distance,
  observer,
  pointOn,
  waypoint,
  ephemeris,
  orbitView,
  occulted,
  sideView,
  orbitThrough,
  projectOrbit,
} from '../web/orbitalframe.js'
import { screenOrbit, cutArcs } from '../web/trackplate.js'
const frames = [observer(), observer(0.7, Math.PI / 2), observer(-2.2, -0.4), observer(0.74, 1.123)]
const turns = [0, 1.233, 3.14159, 5.001]
const origin = [0, 0, 0]
let paths = 0,
  sites = 0,
  deep = 0,
  pairs = 0,
  worst = 0,
  maxPlane = 0
function close(a, b) {
  const err = Math.abs(a - b)
  if (!(err < 0.000038)) throw Error([a, b, err].join(' '))
  worst = Math.max(worst, err)
}
function check(path, expected, normal) {
  const a = pointOn(path, 0)
  close(distance(delta(a, expected)), 0)
  close(distance(delta(path.center, expected)), path.radius)
  close(distance(path.normal), 1)
  close(dot(path.normal, path.a), 0)
  close(dot(path.normal, path.b), 0)
  if (normal) assert.ok(dot(normal, path.normal) > 0)
  for (let j = 0; j < 4; j++) {
    const frame = frames[j],
      angle = turns[j],
      q = projectOrbit(frame, path)
    const point = pointOn(path, angle)
    close(distance(delta(point, path.center)), path.radius)
    const [x, y, z] = frame.project(point)
    close(x, q.x + q.ax * Math.cos(angle) + q.bx * Math.sin(angle))
    close(y, q.y + q.ay * Math.cos(angle) + q.by * Math.sin(angle))
    close(z, q.z + q.az * Math.cos(angle) + q.bz * Math.sin(angle))
    close(distance(delta(frame.world([x, y, z]), point)), 0)
    close(q.az * Math.cos(q.start) + q.bz * Math.sin(q.start), 0)
    assert.ok(q.az * Math.cos(q.start + 1) + q.bz * Math.sin(q.start + 1) >= -1e-5)
  }
}
for (const star of stars) {
  const { paths: tracks, sites: local, plane } = ephemeris(star)
  maxPlane = Math.max(Math.acos(plane[2]), maxPlane)
  assert.equal(tracks.length, star.bodies.length)
  for (const [j, path] of tracks.entries()) {
    const parent = j < star.planets ? -1 : star.ways[j + 5][2] - 1
    assert.equal(path.host, parent)
    assert.deepEqual(path.center, star.bodies[parent]?.slice(0, 3) || origin)
    check(path, star.bodies[j], tracks[parent]?.normal || plane)
    paths++
  }
  const positions = star.ways.map(waypoint)
  for (const [i, path] of local.entries()) {
    const w = star.ways[i]
    if (!w[2]) {
      if (star.gates.includes(i)) deep++
      assert.equal(path, null)
    } else {
      const parent = referenceHost(star, w) - 5
      assert.equal(path.host, parent)
      assert.deepEqual(path.center, star.bodies[parent].slice(0, 3))
      assert.ok(path.radius > star.bodies[parent][3])
      const camera = orbitView(path)
      const [u, v, depth] = camera.project(path.a)
      close(Math.hypot(u, v), path.radius)
      close(depth, 0)
      assert.ok(!occulted(camera, path, star.bodies[parent][3]))
      check(path, positions[i], tracks[parent].normal)
      sites++
    }
    for (const p of positions.slice(i + 1)) {
      const a = positions[i],
        b = p,
        d = delta(b, a)
      const [u, v, t] = sideView(a, b).project(d)
      close(t, 0)
      close(u, Math.hypot(d[0], d[1]))
      close(v, -d[2])
      close(Math.hypot(u, v), distance(d))
      pairs++
    }
  }
}
check(orbitThrough(origin, [0, 0, 5], [0, 0, 1]), [0, 0, 5])
assert.equal(paths, 83696)
assert.equal(sites, 104646)
assert.equal(deep, 2874)
assert.equal(pairs, 1650803)
console.log({ paths, sites, deep, pairs, worst, maxPlane })
// Independently sample the full conic at all phases. Include grazing
// views, deep zoom directly over a body and an almost straight line.
let samples = 0,
  found = 0
const track = orbitThrough([27, -41, 13], [1003, -517, 270], [0.05, 0.2, 1])
for (const frame of frames)
  for (const k of [0.01, 0.25, 0.39, 1.2, 5, 10, 40, 500, 4000000]) {
    for (const [i, t] of turns.entries()) {
      const at = frame.project(pointOn(track, t))
      const e = screenOrbit(frame, track, [0, 245, 348, 110][i] - at[0] * k, 181 - at[1] * k, k)
      const arcs = cutArcs(e, 364, 347, 0)
      for (const { a, b } of arcs) {
        assert.ok(Number.isFinite(a + b) && a < b)
        const d = (a + b) / 2
        const x = e.x + e.ax * Math.cos(d) + e.bx * Math.sin(d),
          y = e.y + e.ay * Math.cos(d) + e.by * Math.sin(d)
        assert.ok(x >= -1e-4 && x <= 364.0001 && y >= -1e-4 && y <= 347.0001)
      }
      for (let m = 0; m < 2550; m++) {
        const u = ((t + m * 0.067 - e.start + 2 * Math.PI) % (2 * Math.PI)) + e.start
        const x = e.x + e.ax * Math.cos(u) + e.bx * Math.sin(u),
          y = e.y + e.ay * Math.cos(u) + e.by * Math.sin(u)
        samples++
        if (x <= 0.001 || x >= 363.999 || y <= 0.001 || y >= 346.999) continue
        found++
        assert.ok(arcs.some(({ a, b }) => u >= a - 1e-9 && u <= b + 1e-9))
      }
    }
  }
console.log('PASS projected orbit guide visibility', found, samples)
