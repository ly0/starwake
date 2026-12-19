import assert from 'node:assert/strict'
import { coursePlane, courseSegment } from '../web/coursehalo.js'
import { normalFor } from '../web/wingpace.js'
import { range3 } from '../web/spatial.js'
import { dialSlot, dialSize, dialScale, dragDistance } from '../web/rosedial.js'

const close = (x, y) => assert(Math.abs(x - y) < 1e-7, x + ' vs ' + y)
let samples = 0,
  visible = 0
for (const rimM of [0, 1333, 2085, 2287]) {
  const hub = { x: -7.8, y: 10.4, z: 0, rimM }
  for (const me of [
    { x: 0, y: 0 },
    { x: hub.x, y: hub.y, z: 161 },
    { x: hub.x, y: hub.y, z: -50 },
    { x: 141, y: -171, z: -186 },
    { x: 0, y: 50, z: 1.7 },
    { ...hub, rimM: 0 },
  ]) {
    const normal = normalFor({ me }, hub)
    for (const km of [1, 2, 5, 17, 24, 48, 100]) {
      const plane = coursePlane(me, hub, km, normal)
      close(range3(plane.stop, hub), km)
      for (let deg = 0; deg <= 360; deg++) {
        const p = plane.at((deg * Math.PI) / 180)
        close(range3(p, hub), km)
        close(normal[0] * (p.x - hub.x) + normal[1] * (p.y - hub.y) + normal[2] * (p.z - hub.z), 0)
        samples++
      }
    }
  }
}
const width = 1440,
  height = 940
assert.deepEqual(courseSegment({ x: -30, y: 100 }, { x: 1470, y: 100 }, width, height), [0, 100, 1440, 100])
assert.equal(courseSegment({ x: 0, y: 0, depth: -0.1 }, { x: 0, y: 0, depth: -2 }, width, height), undefined)
let seed = 14
const rng = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
for (let n = 0; n < 30000; n++) {
  const point = () => ({
    x: (rng() - 0.5) * width * 10,
    y: (rng() - 0.5) * height * 10,
    depth: rng() * 8 - 3,
  })
  const a = point(),
    b = point()
  const segment = courseSegment(a, b, width, height)
  const reverse = courseSegment(b, a, width, height)
  if (!segment) {
    assert(!reverse)
    continue
  }
  for (const [i, n] of segment.entries()) {
    assert(Number.isFinite(n) && n >= -1e-6 && n <= (i % 2 ? height : width) + 1e-6)
    close(n, reverse[(i + 2) % 4])
  }
  visible++
}
assert(visible > 3000)
for (const [w, h] of [
  [320, 568],
  [393, 852],
  [1024, 712],
  [568, 320],
  [844, 390],
  [1620, 928],
]) {
  for (const x of [0, w / 2, w])
    for (const y of [0, h / 2, h]) {
      const d = dialSize(w, h, x, y)
      assert(d.x >= d.radius && d.x <= w - d.radius)
      assert(d.y >= d.radius && d.y <= h - d.radius)
      for (let i = 0; i < 8; i++) {
        const scale = dialScale(d, i, w, h)
        assert.equal(dialSlot(0, 0, d.radius, i), -1)
        assert.equal(dialSlot(scale.x * 95, scale.y * 95, d.radius), i)
        for (const bounds of [
          { min: 1, max: 24, initial: 5 },
          { min: 2, max: 100, initial: 20 },
        ]) {
          assert.equal(dragDistance(bounds, scale, scale.start - 1), bounds.initial)
          const seen = new Set()
          for (let j = 1; j < 1000; j++)
            seen.add(dragDistance(bounds, scale, scale.start + (scale.length * j) / 997))
          assert.equal(seen.size, bounds.max - bounds.min + 1)
          assert.equal(dragDistance(bounds, scale, scale.start + 5000), bounds.max)
        }
      }
    }
}
console.log('PASS', samples, 'ring points, 30000 clip trials,', visible, 'visible, 432 directional scales')
