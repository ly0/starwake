import assert from 'node:assert/strict'
import { lineAxis, lineState, radialPoint, trackRange, elapsed } from '../web/racepath.js'

let frames = 0,
  samples = 0
for (const [w, h] of [
  [320, 548],
  [390, 840],
  [841, 395],
  [900, 970],
  [978, 549],
  [1120, 755],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2456, 1287],
  [3840, 1620],
]) {
  const small = w / h < 1.15
  const f = h / (2 * Math.tan(((small ? 65 : 51) * Math.PI) / 360))
  const cx = (small ? 0.505 : 0.463) * w
  const limit = w - (w >= 900 ? Math.min(395, Math.max(285, 0.209 * w)) : 0)
  for (const d of [0, 1.02, 3, 7.8, 8.6, 12, 12.5, 12.52, 17, 23, 40, 66]) {
    for (let n = 0; n < 32; n++) {
      const q = { radius: 12.5, x: -7.218, y: 6.69 }
      const me = { x: q.x + d * Math.cos(n * 2.4), y: q.y + d * Math.sin(n * 2.4) }
      const r = radialPoint(q, me)
      assert.ok(Math.abs(Math.hypot(r.x - q.x, r.y - q.y) - 12.5) < 1e-8)
      assert.ok(Math.abs(Math.hypot(r.x - me.x, r.y - me.y) - Math.abs(12.5 - d)) < 1e-8)
      const a = lineAxis(q, me),
        yaw = a.yaw,
        pitch = 0.876
      const range = trackRange(a, w, h, pitch)
      frames++
      function inside(px, py) {
        const x = px - a.x,
          z = -py - a.z
        const lateral = x * Math.cos(yaw) + z * Math.sin(yaw),
          radial = x * Math.sin(yaw) - z * Math.cos(yaw)
        const scale = f / (range + radial * Math.cos(pitch))
        const screen = cx + scale * lateral,
          y = 0.5 * h - scale * radial * Math.sin(pitch)
        assert.ok(
          scale > 0 && screen > 28 && screen < limit - 62 && y > h * 0.173 && y < h * 0.825,
          JSON.stringify({ px, py, d, w, h, yaw, screen, y }),
        )
        samples++
      }
      inside(me.x, me.y)
      for (let i = 0; i < 256; i++) {
        const u = (i * Math.PI) / 128
        inside(q.x + q.radius * Math.cos(u), q.y + q.radius * Math.sin(u))
      }
    }
  }
}
const flight = { stage: 'waiting', course: 0, start: 0, count: 0, ticks: 0, split: [0, 0, 0, 0] }
const s = {
  brief: { trial: flight },
  self: { action: 'idle' },
  scene: { sector: { id: 0, orbit: 0 }, frame: 234 },
  entities: [{ id: 'port', kind: 'station', x: -7, y: 5, distance: 8.6 }],
  regatta: {
    radius: 12.5,
    ms: 200,
    courses: [
      {
        path: [
          { id: 0, orbit: 0 },
          { id: 0, orbit: 34 },
        ],
      },
    ],
  },
}
assert.equal(lineState(s).armed, true)
assert.equal(elapsed(s, flight), 0)
flight.stage = 'flying'
flight.start = 235
assert.equal(lineState(s), null)
s.scene.sector.orbit = 34
s.scene.frame = 283
s.entities = [{ id: 'gate', kind: 'gate', x: 8, y: -9, distance: 23 }]
assert.equal(elapsed(s, flight), 49)
assert.equal(lineState(s).delta, 10.5)
s.self.action = 'cross'
assert.equal(lineState(s), null)
s.self.action = 'idle'
Object.assign(flight, { count: 1, ticks: 80, stage: 'finished', split: [80, 0, 0, 0] })
s.scene.frame = 314
assert.equal(lineState(s).passed, true)
s.scene.frame = 330
assert.ok(lineState(s).alpha < 1)
s.scene.frame = 343
assert.equal(lineState(s), null)
assert.equal(elapsed(s, flight), 80)
console.log(
  'PASS',
  frames,
  'trial camera placements and',
  samples,
  'independent projected limits; ship, centre and circle positions verified',
)
