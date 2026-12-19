import assert from 'node:assert/strict'
import { altitude, range3, attitudeOf, sectionOf, skyBearing, crossRadius } from '../web/spatial.js'
import { localFrame, relative, starPosition } from '../web/nearspace.js'
import { flightPaths } from '../web/motion.js'
import { localFix, residual, shipView } from '../web/shipview.js'
import { fieldAt } from '../web/parallax.js'
import { stars, gateKey } from '../web/galaxy.js'
import { crossings } from '../web/gateevents.js'
import { radialPoint } from '../web/racepath.js'
import { envelope, sliceOf } from '../web/elevation.js'
const root = { kind: 'gate', id: gateKey(0, 16), x: -7.8, y: 10.4, variant: 17 },
  ship = { ...root, kind: 'player', id: 'ship', z: 8, action: 'idle' }
const state = {
  id: 'ship',
  scene: { sector: { id: 0, orbit: 34 } },
  me: ship,
  self: ship,
  entities: [ship, root],
}
const near = (x, y, bound = 1e-8) => assert.ok(Math.abs(x - y) < bound, [x, y, bound])
const fix = localFrame(state, 0)
assert.equal(range3(ship, root), 8)
assert.equal(altitude(root, ship), -8)
assert.equal(relative(fix.pilot, fix.center).km, 8)
assert.equal(skyBearing(relative(fix.pilot, fix.center)), '正下方')
assert.equal(skyBearing(relative(fix.center, fix.pilot)), '正上方')
assert.equal(skyBearing(relative(fix.center, fix.center)), '同位')
assert.deepEqual(starPosition(fix, fix.pilot), [fix.origin[0], fix.origin[1], fix.origin[2] + 8])
const ref = shipView(state)
const sample = ref.sample()
assert.equal(sample.travel, 8)
assert.equal(sample.eye.origin[1], sample.reference.origin[1] + 8)
state.me.z = -8
state.scene = { ...state.scene }
assert.equal(ref.sample().eye.origin[1], sample.reference.origin[1] - 8)
assert.equal(envelope(root), 2.5)
assert.equal(envelope({ kind: 'station' }), 1)
assert.equal(crossRadius(2.5, 2), 1.5)
assert.equal(crossRadius(2.5, -8), null)
assert.equal(crossRadius(2.5, -2.5), 0)
assert.deepEqual(attitudeOf(ship, root, 0.81), { bearing: 0.81, pitch: -Math.PI * 0.5 })
near(radialPoint({ ...root, radius: 2.5 }, ship).z, -2.5)
const tracks = flightPaths()
const at = (frame, z, action = 'move', orbit = 34) =>
  tracks.receive(
    { frame, sector: { id: 0, orbit }, entities: [{ ...ship, z, action }] },
    frame * 200,
  )
at(1, -4)
at(2, -3.64)
const edge = tracks.at(ship, 400).z
assert.equal(edge, -4)
assert.ok(tracks.at(ship, 470).z > edge)
assert.equal(tracks.at(ship, 544).z, -3.64)
at(3, -3.28)
assert.ok(tracks.at(ship, 631).z > -3.64)
at(4, undefined, 'idle', 35)
assert.equal(tracks.at(ship, 810).z, undefined)
const pulse = { ship: 'a', km: 2.5, z: 2.5, x: root.x, y: root.y, frame: 22 }
const before = { ...state.scene, frame: 21, entities: [root, ship] }
const after = { ...before, frame: 22, pulses: [pulse] }
assert.equal(crossings(before, after, 'observer', 33).length, 1)
pulse.z = 8
assert.equal(crossings(before, after, 'observer', 33).length, 0)
let sections = 0,
  n = 0,
  peak = 0
for (const h of [-48, -2.5, -0.01, 0, 0.01, 2, 2.5, 48]) {
  for (const x of [-48, 0, 48])
    for (const y of [-48, 0, 48]) {
      const span = sectionOf({ x, y, z: h }, root)
      const q = sliceOf(root, span, 300, 106)
      near(Math.hypot(q.u - q.x, q.v - q.y), span.range * q.k)
      assert.ok(q.x > 0 && q.x < 300 && q.y > 0 && q.y < 106)
      assert.ok(q.u - q.r > 0 && q.u + q.r < 300 && q.v - q.r > 0 && q.v + q.r < 106)
      sections++
    }
}
for (const star of stars) {
  for (const i of [0, star.gates[0]]) {
    const base = fieldAt(star.id, i)
    const t = localFix(base, 13.23, -24.3, 26.45)
    const [a, b, c] = base.origin
    assert.deepEqual(t.eye.origin, [a + 13.23, b + 26.45, c - 24.3])
    for (const disc of base.discs) {
      const d = residual(t, disc.key)
      assert(d)
      const err = Math.abs(d.difference - (d.target.distance - d.base.distance))
      peak = Math.max(peak, err)
      near(d.difference, d.target.distance - d.base.distance, 0.000025)
      assert.ok(Number.isFinite(d.turn))
      n++
    }
  }
}
console.log('PASS altitude, moving origin, isotropic cuts and independent slant ranges', {
  sections,
  n,
  peak,
})
