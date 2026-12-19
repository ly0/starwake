// Independent check of both optical frames. The offsets are in the server
// plane and converted to 3D before subtracting distant absolute positions.
import assert from 'node:assert/strict'
import { stars, gateDest } from '../web/galaxy.js'
import { neighbourField } from '../web/neighbours.js'
import { fieldAt, lens, offset, radians } from '../web/parallax.js'
import { starPosition, localFrame } from '../web/nearspace.js'
import { shipView, localFix, residual } from '../web/shipview.js'
import { finalApproach } from '../web/approachplan.js'
import { arcPoints, comparison, sharedForeground, limbView } from '../web/limbscope.js'
import { signedLength, angularShift } from '../web/sensors.js'

const catalog = { sectors: [{ portClass: 0 }] }
const sweep = process.argv.includes('--sweep')
const changes = [0, 0, 0, 0]
let worst = 0,
  position = 0,
  chords = 0,
  arcs = 0,
  mark = 0,
  stops = 0
const distance = (v) => Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2)
const approx = (d, r, tol = 1e-9) => assert(Math.abs(d - r) < tol, `${d} expected ${r} tolerance ${tol}`)
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)
function arc(disc, cam) {
  const points = arcPoints(cam, disc)
  for (const p of points) {
    const ray = cam.unproject(p.x, p.y)
    approx(offset(ray, disc.n), disc.half, 3e-10)
    arcs++
  }
  return points.length
}
function inspect(id, way) {
  const entry = finalApproach(id, way, 'p1', catalog)
  const x = entry ? entry.hub.x : -9,
    y = entry ? entry.hub.y : 8
  const target = entry?.point(40) || { x: 6.8, y: -13.4 }
  const me = { id: 'craft', x: target.x, y: target.y, action: 'idle' }
  const hub = { rimM: entry?.hub.rimM || 0, kind: entry?.hub.kind || 'landmark', id: 'hub', x, y }
  const s = {
    me,
    id: 'craft',
    self: me,
    entities: [me, hub],
    scene: { sector: { id, orbit: way } },
  }
  const sample = shipView(s)
  const local = localFrame(s, id)
  const [xp, yp, zp] = starPosition(local, local.pilot)
  const fix = sample.sample()
  const { eye, reference } = fix
  assert.deepEqual(eye.origin, [xp, zp, yp])
  assert.equal(sample.visual(id, way), eye)
  assert.equal(sample.sample(id + 1, way), null)
  s.trueSky = s.anchorView = true
  assert.equal(sample.visual(id, way), reference)
  s.scene = { ...s.scene }
  assert.equal(fix, sample.sample())
  assert.equal(localFix(reference, 0, 0).eye, reference)
  approx(fix.travel, entry ? 40 + hub.rimM / 1000 : Math.hypot(15.8, 21.4))
  position++
  if (entry) stops++
  for (const b of eye.all) {
    const v = [b.xyz[0] - xp, b.xyz[1] - zp, b.xyz[2] - yp],
      len = distance(v)
    const r = residual(fix, b.key)
    const q = r.base
    const delta = len - q.distance
    const err = Math.abs(delta - r.difference)
    worst = Math.max(worst, err)
    assert(err < 0.00004 && Math.abs(q.distance - b.distance) <= fix.travel + 0.00004)
    approx(r.turn, offset(q.n, b.n), 3e-8)
    assert(b.distance > b.radius)
    chords++
    if (b.radius) continue
    // Different derivation: project the centre onto a finite segment in km.
    const occluded = (field, dest) =>
      field.discs.some((d) => {
        const v = d.xyz.map((p, i) => p - field.origin[i])
        const k = Math.max(0, Math.min(dest.distance, dot(v, dest.n)))
        return distance(v.map((x, i) => x - k * dest.n[i])) < d.radius
      })
    const blocked = occluded(eye, b)
    const baseBlocked = occluded(reference, q)
    assert.equal(!!b.shadow?.full, blocked)
    assert.equal(!!q.shadow?.full, baseBlocked)
    mark++
    if (!entry || blocked === baseBlocked) continue
    changes[(entry.gate ? 2 : 0) + (gateDest(stars[id], b.way) != null ? 1 : 0)]++
    const d = b.shadow?.disc || q.shadow.disc
    const edge = sharedForeground(eye, b, fix)
    assert.equal(edge.disc.key, d.key)
    for (const site of [eye, reference]) {
      const view = neighbourField(site)
      const shared = sharedForeground(view, view.byKey.get(b.key), fix)
      assert.equal(shared.disc.key, d.key)
      assert.equal(shared.clearance < 0, site === eye ? blocked : !blocked)
    }
    const data = comparison(fix, b.key, edge, true)
    assert.equal(edge.clearance < 0, blocked)
    assert.equal(data.alternate.clearance < 0, !blocked)
    const pos = limbView(b, edge, data.alternate)
    const vcam = lens(pos.yaw, pos.pitch, pos.cone, 1160, 795)
    assert(arc(edge.disc, vcam) > 0)
    assert(arc(data.alternate.disc, vcam) > 0)
    for (const c of [edge, data.alternate]) {
      const d = c.disc
      for (const ext of [0.6, 1.5]) arc(d, lens(d.yaw, d.pitch, ext * d.half, 720, 1370))
    }
  }
  me.action = 'cross'
  assert.equal(sample.sample(), null)
}
for (const a of stars) {
  if (!sweep && ![0, 19, 209, 403, 1344, 3243, 4095].includes(a.id)) continue
  for (let way = 0; way < a.ways.length; way++) inspect(a.id, way)
}
const spawn = localFix(fieldAt(0, 0), 7, 5)
const q = residual(spawn, 'b7')
approx(q.difference, 6.831663, 0.00001)
assert.equal(signedLength(q.difference), '+6.83 km')
assert.equal(angularShift(q.turn), '28.55″')
approx((q.turn / radians) * 3600, 28.549714, 0.001)
assert.equal(signedLength(-0.009), '−10 m')
assert.equal(signedLength(0.003), '0 m')
assert.equal(residual(spawn, 'w0'), null)
assert(changes[1] && arcs)
if (sweep) {
  assert.equal(position, 115712)
  assert.equal(stops, 26294)
  assert.equal(mark, 721077)
  // Measured after the planet and gate relocations, with both ray
  // endpoints verified above using the same absolute kilometre model.
  assert.deepEqual(changes, [111, 70, 8, 2])
}
console.log('PASS local 3D sightlines, installed sites, limb projections, fixed lane visibility changes', {
  position,
  stops,
  chords,
  arcs,
  mark,
  changes,
  worstMetres: worst * 1000,
})
