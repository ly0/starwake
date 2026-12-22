import assert from 'node:assert/strict'
import {
  localProjection,
  positionContacts,
  placeChannels,
  scopeIdentity,
  scopeZoom,
  stepScale,
  tilt,
  radius,
  bearingText,
  outsideBearing,
} from '../web/scopeframe.js'
import { gridPoint, gridDestination, bowAngle } from '../web/gridnorth.js'

const me = { id: 'self', kind: 'player', x: 5, y: -7, z: 1 }
const point = (id, x, y, z = 0, kind = 'raider') => ({ id, kind, x: x + me.x, y: y + me.y, z: z + me.z })
const w = point('wreck', 0, 62.3, 0, 'beacon')
const escorts = [point('a', 0, 12), point('b', 8, 0), point('c', 0, -7), point('d', -8, 0)]
const marked = (entities) => ({
  id: me.id,
  me,
  features: { justice: true },
  self: { action: 'idle', class: 3 },
  entities: [me, ...entities],
  scene: {
    sector: { id: 5, orbit: 1 },
    rift: { objective: { marks: escorts.map((e) => ({ id: e.id, role: 'guard' })) } },
  },
})
const state = marked([
  w,
  ...escorts,
  { ...w, id: 'out', remote: true },
  { ...w, id: 'lost', action: 'cross' },
  { ...w, id: 'tied', docked: true },
])
const plan = localProjection(state)
assert.equal(plan.extent, 16)
assert.equal(plan.all, 90)
assert.equal(plan.outside, 1)
assert.equal(plan.contacts.length, 5)
assert.deepEqual(plan.contacts.slice(1).map(bearingText), ['000°', '090°', '180°', '270°'])
assert.deepEqual(
  [1, -1, 0].map((dz) => bearingText({ dx: 0, dy: 0, dz })),
  ['正上', '正下', '同位'],
)
assert(plan.contacts[1].y < 0 && plan.contacts[3].y > 0)
assert.equal(outsideBearing(plan.contacts[0]), undefined)
assert.equal(localProjection(state, me, 0, 'all').outside, 0)
assert.equal(localProjection({ ...state, selected: w.id }).extent, 90)
const pressure = localProjection(
  { ...state, entities: [{ ...escorts[0], target: me.id, action: 'attack', hp: 10 }] },
  me,
  0,
  5,
)
assert.equal(pressure.contacts[0].pressure, 'active')
assert.equal(outsideBearing(pressure.contacts[0]), -Math.PI / 2)
assert.notEqual(scopeIdentity(state), scopeIdentity({ ...state, self: { class: 2 } }))
assert.notEqual(scopeIdentity(state), scopeIdentity({ ...state, scene: { sector: { id: 5, orbit: 3 } } }))
assert.equal(scopeIdentity({ ...state, self: { docked: true } }), undefined)
assert.equal(scopeIdentity({ ...state, self: { action: 'cross' } }), undefined)
assert.equal(scopeIdentity({ ...state, me: null }), undefined)
const waiting = { ...state, self: null }
assert.equal(scopeIdentity(waiting), undefined)
assert.equal(scopeIdentity({ ...waiting, self: undefined }), undefined)
waiting.self = state.self
assert.ok(scopeIdentity(waiting))
assert.equal(scopeIdentity(waiting), scopeIdentity(state))
waiting.self = null
assert.equal(scopeIdentity(waiting), undefined)
const fix = { ...escorts[0], distance: 11.98 }
const extrapolated = localProjection(state, me, 0, 16, [{ plot: point(fix.id, 2, 11, 2), e: fix }])
  .contacts[0]
assert.equal(extrapolated.range, 11.98)
assert.equal(extrapolated.dx, 2)
assert.equal(extrapolated.dy, 11)
assert(extrapolated.y < extrapolated.base)
const preview = localProjection(
  { ...state, commandRose: { preview: () => ({ op: 'orbit', km: 19, id: 'b' }) } },
  me,
  0,
  1,
)
assert(preview.extent >= 27)
assert.equal(preview.focus.e.id, 'b')
const hysteresis = (x) => localProjection(marked([w, point('b', x, 0)]), me, 16).extent
assert.equal(hysteresis(10.6), 16)
assert.equal(hysteresis(8.8), 12)
const zoom = scopeZoom()
assert.equal(zoom.step(90, 0), 90)
assert.equal(zoom.step(16, 300), 90)
const middle = zoom.step(16, 460)
assert(middle > 16 && middle < 90 && zoom.moving())
assert.equal(zoom.step(30, 460), middle)
assert.equal(zoom.step(30, 780), 30)
assert(!zoom.moving())
assert.equal(zoom.step(3, 781, true), 3)
assert.equal(stepScale(0.5, false), 0.5)
assert.equal(stepScale(16, true), 20)
assert.equal(stepScale(16, false), 12)
for (let a = 1; a <= 36000; a += 13) {
  const rad = (a * Math.PI) / 18000
  const x = 12 * Math.sin(rad),
    y = 12 * Math.cos(rad)
  const pt = gridPoint(x, y, 240, 182, 8)
  const [east, north] = gridDestination(pt.x, pt.y, 240, 182, 8)
  assert(Math.hypot(east - x, north - y) < 1e-10)
  const projected = bowAngle([a, 0], tilt)
  assert(Math.abs(Math.sin(projected) * y * tilt - Math.cos(projected) * x) < 1e-9)
  assert(Math.sin(projected) * x + Math.cos(projected) * y * tilt > 0)
}
// Overlaid contacts cannot take the centre of a button or cover the
// heading mark. The reader still has the physical fix for every contact.
const cluster = Array.from({ length: 128 }, (_, i) => point('v' + i, 0, 0))
let frames = 0
for (const width of [136, 153, 173, 229, 320, 402]) {
  let previous = new Map()
  const large = width >= 300
  const channels = large ? 14 : 6
  for (let t = 0; t < 160; t++) {
    const s = marked(
      cluster.map((p, i) =>
        point(p.id, Math.sin(t * 0.03) * Math.sin(i) * 6, Math.sin(t * 0.03) * Math.cos(i) * 9),
      ),
    )
    s.self.sensors = { fire: 'v1' }
    s.selected = 'v1'
    s.sensorTrack = (id) =>
      Number(id.slice(1)) < channels ? { id, channel: Number(id.slice(1)) + 1 } : undefined
    s.scene.rift.objective.marks = cluster.map((e) => ({ id: e.id, role: 'guard' }))
    const crowded = localProjection(s)
    positionContacts(crowded, Math.max(16, crowded.extent))
    const before = crowded.contacts.map((p) => [p.x, p.y, p.range])
    const seats = placeChannels(crowded, width, large, previous)
    assert(
      Array.from({ length: channels }, (_, i) => seats.has('v' + i)).every(Boolean),
      [width, t, seats.size, ...seats.keys()].join(','),
    )
    const used = []
    for (const p of seats.values()) {
      assert(
        Math.abs(p.x) + p.size / 2 < width / 2 &&
          Math.abs(p.y) + p.size / 2 < (width * 150) / 480 - (large ? 26 : 17),
      )
      assert(Math.hypot(p.x, p.y) > p.size / 2 + width * 0.03)
      for (const q of used) assert(Math.hypot(p.x - q.x, p.y - q.y) >= p.size + 1.99)
      used.push(p)
    }
    for (const p of crowded.contacts) assert(Math.hypot(p.x, p.y / tilt) <= radius + 0.001)
    assert.deepEqual(
      crowded.contacts.map((p) => [p.x, p.y, p.range]),
      before,
    )
    previous = seats
    frames++
  }
}
console.log('PASS bearings, zoom, 3D fixes, concealed threats and', frames, 'crossing plots of 128 contacts')
