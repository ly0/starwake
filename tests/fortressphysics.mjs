// Contact geometry and kinematics are tested independently of bloom.
import assert from 'node:assert/strict'
import * as T from 'three'
import { fixturePoint, pointOnHull } from '../web/hardpoints.js'
import {
  V,
  ringAngle,
  port,
  tower,
  wallAngle,
  altar,
  cutStart,
  portBreak,
  towerBreak,
} from '../web/siege/course.js'
import { workshop, assemble, finish, pose, coast, tracer } from '../web/siege/foundry.js'
import { incision } from '../web/siege/incision.js'
import { ringPort } from '../web/siege/ringport.js'
import { bastion } from '../web/siege/bastion.js'
import { vents, detach } from '../web/siege/spall.js'
import { aperture } from '../web/siege/singularity.js'
import { blade } from '../web/siege/ships.js'

const near = (a, b, tol = 1e-6) => assert(a.distanceTo(b) < tol, JSON.stringify([a, b]))
const grid = workshop()
const first = grid.section('front', V(0, 0, 3), 1, V(-2, 0, 1), V(0, 2), 0.6)
grid.frame(V(0, 0, 3)).hoop(0, 0, 0, 4, 4, 0.27, finish.nickel)
const last = grid.section('rear', V(), 4)
grid.frame(V()).slab(0, 0, 0, 1, 2, 0.2, finish.enamel)
const probe = tracer(grid)
const axis = V(0, 0, -1)
assert.equal(probe(V(1.84, 0, 10), axis).part, first.id)
assert.equal(probe(V(0, 0, 10), axis).part, last.id)
assert.equal(probe(V(0, 0, 10), axis, 8), null)
assert.equal(probe(V(1.1, 0, 10), axis), null)
assert.equal(probe(V(1.84, 0, 10), axis, 12, last.id), null)
near(probe(V(0, 0, 10), axis).normal, V(0, 0, 1))
near(probe(V(0, 0, 10), axis).point, V(0, 0, 0.1))

const arm = V(0.8, 0.1, 3.17)
const normal = V(1)
for (const t of [1.7, 4, 1.3, 11, 0.89, 1.6, 1.6, 1.045]) {
  const step = 1e-5
  const a = detach(first, arm, normal, t)
  const p = detach(first, arm, normal, t - step).p
  const q = detach(first, arm, normal, t + step).p
  near(a.velocity, q.sub(p).divideScalar(2 * step), 0.0001)
  assert(Math.abs(a.axis.length() - 1) < 1e-7)
  pose(first, t)
  const c = first.center.clone().applyQuaternion(first.rotation).add(first.offset)
  near(c, first.center.clone().addScaledVector(first.velocity, coast(t - first.at, 0.6)))
  assert(Math.abs(c.distanceTo(a.p) - first.center.distanceTo(arm)) < 1e-7)
}
assert.equal(coast(0, 0.6), 0)
assert(Math.abs(coast(0.6, 0.6) - 0.3) < 1e-8)
assert(Math.abs(coast(2.6, 0.6) - coast(1.6, 0.6) - 1) < 1e-12)

const ring = ringPort(),
  wall = bastion()
for (const [model, angle, origin, reach, when] of [
  [ring, ringAngle, port, 32, portBreak],
  [wall, wallAngle, tower, 330, towerBreak],
]) {
  const sites = vents(model, angle, origin, reach)
  const mass = model.sections.reduce((n, b) => n + b.mass, 0)
  const times = new Set([when - 0.61, when + 23, when + 0.03, when + 1.12, when + 13])
  for (const s of model.sections) for (const f of [0, 0.47, 1, 2]) times.add(s.at + f * s.delay)
  for (const t of times) {
    const linear = V(),
      angular = V(),
      shift = V()
    for (const s of model.sections) {
      pose(s, t)
      const c = s.center.clone().applyQuaternion(s.rotation).add(s.offset)
      linear.addScaledVector(s.instant, s.mass / mass)
      angular.addScaledVector(V().crossVectors(c, s.instant), s.mass / mass)
      const thrust = T.MathUtils.clamp((t - s.at) / s.delay, 0, 1)
      angular.addScaledVector(s.spin, (s.inertia * thrust) / mass)
      shift.addScaledVector(c.sub(s.center), s.mass / mass)
      if (t >= s.at + s.delay) near(s.instant, s.velocity)
    }
    near(linear, V(), 1e-8)
    near(angular, V(), 1e-8)
    near(shift, V(), 1e-8)
  }
  assert(sites.length > 10)
  assert.equal(sites.length, model.marks.length)
  assert(model.sections.every((s) => s.at >= when && s.delay > 0))
  for (const site of sites) {
    near(site.p, site.emit(site.at).p)
    assert(Math.abs(site.axis.length() - 1) < 1e-6)
  }
  const mesh = assemble(model, new T.MeshBasicMaterial())
  assert(mesh.userData.triangles >= 300000)
  assert(mesh.userData.fittings > 9000)
  assert(mesh.children.length < 48)
  console.log('Foundry', mesh.userData, model.sections.length, 'sections', sites.length, 'vents')
}
const source = aperture.clone().sub(tower).applyQuaternion(wallAngle.clone().invert())
const target = altar.clone().sub(tower).applyQuaternion(wallAngle.clone().invert())
near(tracer(wall)(source, target.clone().sub(source)).point, target)

const pivot = blade.clone().add(V(14.24 * (0.592 - 1.54 * 0.049)))
const score = incision(ring, pivot)
const mesh = assemble(ring, new T.MeshBasicMaterial({ side: T.DoubleSide }))
mesh.updateMatrixWorld()
const ray = new T.Raycaster()
const inv = ringAngle.clone().invert()
const start = pivot.clone().sub(port).applyQuaternion(inv)
const parts = new Set()
for (let i = 0; i <= 96; i++) {
  const t = cutStart + ((portBreak - cutStart) * i) / 96
  const { h, point, axis } = score.ray(t)
  assert(h)
  const d = axis.clone().applyQuaternion(inv)
  assert(h.normal.dot(d) <= 0)
  near(point, h.point.clone().applyQuaternion(ringAngle).add(port))
  parts.add(h.part)
  if (i % 4 === 0) {
    // Independent Three intersection on the actual instanced draw meshes.
    ray.set(start, d)
    const check = ray.intersectObject(mesh, true)[0]
    assert(check)
    near(h.point, check.point, 0.0001)
  }
}
assert(parts.size >= 9)
assert.equal(ring.sections[score.ray(portBreak - 0.01).h.part].at, portBreak)
assert(score.contacts.every((c) => c.at >= cutStart && c.at < portBreak))

// A serviceable live installation can have an empty centre, transparent
// skins, moving instances, a rotated parent and more than one LOD.
const body = new T.Group()
const art = (body.userData.solid = new T.Group())
body.add(art)
body.position.set(7, -3, 5)
body.rotation.y = Math.PI / 2
body.scale.setScalar(2.7)
const plates = new T.InstancedMesh(new T.BoxGeometry(2, 1, 1), new T.MeshStandardMaterial(), 2)
plates.setMatrixAt(0, new T.Matrix4().makeTranslation(0, 0, 0.5))
plates.setMatrixAt(1, new T.Matrix4().makeTranslation(0, 0, 2))
art.add(plates)
const fake = new T.Mesh(new T.BoxGeometry(7, 7, 7), new T.MeshBasicMaterial({ transparent: true }))
art.add(fake)
const event = { effect: 'prism' },
  from = V(21, -3, 5),
  out = V(),
  face = V()
assert(fixturePoint(event, body, from, V(1), false, out, face))
near(out, V(13.75, -3, 5))
near(face, V(1))
plates.setMatrixAt(1, new T.Matrix4().makeTranslation(0, 0.13, 1.5))
assert(fixturePoint(event, body, null, V(1), false, out, face))
near(out, V(12.4, -2.649, 5))
plates.visible = false
assert(!fixturePoint(event, body, from, V(1), false, out, face))
const loop = new T.Mesh(new T.TorusGeometry(1, 0.11, 12, 32), new T.MeshStandardMaterial())
art.add(loop)
assert(fixturePoint(event, body, from, V(1), false, out, face))
assert(out.distanceTo(body.position) > 2)
// These three overlapping sheets share one geometry. The outermost is
// hidden from +Z by its winding, and the middle one is glass. A change
// to the visible group or draw range must also invalidate a cached hit.
const pier = new T.Group()
const sheets = new T.BufferGeometry()
const vertices = []
for (const z of [0, 1, 2]) vertices.push(-1, -1, z, 1, -1, z, 0, 1, z)
sheets.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
sheets.setIndex([0, 1, 2, 3, 4, 5, 8, 7, 6])
for (let i = 0; i < 3; i++) sheets.addGroup(i * 3, 3, i)
const skins = [
  new T.MeshBasicMaterial(),
  new T.MeshBasicMaterial({ transparent: true }),
  new T.MeshBasicMaterial(),
]
const bay = new T.Mesh(sheets, skins)
pier.userData.solid = bay
pier.add(bay)
const beam = {}
function shoot(z, expected) {
  const sign = Math.sign(z)
  assert(fixturePoint(beam, pier, V(0, 0, z), V(0, 0, sign), false, out, face))
  near(out, V(0, 0, expected))
  near(face, V(0, 0, sign))
}
shoot(5, 0)
skins[0].visible = false
assert(!fixturePoint(beam, pier, V(0, 0, 5), V(0, 0, 1), false, out, face))
skins[2].side = T.BackSide
shoot(5, 2)
sheets.setDrawRange(0, 6)
assert(!fixturePoint(beam, pier, V(0, 0, 5), V(0, 0, 1), false, out, face))
skins[1].transparent = false
shoot(5, 1)
skins[0].visible = true
skins[1].depthWrite = false
shoot(5, 0)
sheets.setDrawRange(0, Infinity)
skins[0].side = T.DoubleSide
shoot(-5, 0)
skins[0].side = T.FrontSide
skins[2].side = T.DoubleSide
shoot(-5, 2)
for (let i = 6; i < 9; i++) sheets.attributes.position.setZ(i, 3)
sheets.attributes.position.needsUpdate = true
shoot(-5, 3)
// The widest surface faces away. The small off-axis plate can still
// intercept a shot when the sightline through the hub is clear.
const pair = new T.Group()
const back = new T.Mesh(new T.PlaneGeometry(7, 6), new T.MeshBasicMaterial())
back.rotation.y = Math.PI
const plate = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial())
plate.position.set(2, 0, -1)
pair.add(back, plate)
const bridge = new T.Group()
bridge.userData.solid = pair
bridge.add(pair)
assert(fixturePoint({}, bridge, V(0, 0, 4), V(0, 0, 1), false, out, face))
assert(out.x >= 1.5 && out.x <= 2.5 && Math.abs(out.z + 1) < 1e-7)
console.log('PASS fixture face winding, active material groups, sidedness and clipped geometry')

const hull = new T.Group()
hull.add(new T.Mesh(new T.BoxGeometry(10, 3, 2), new T.MeshStandardMaterial()))
const reference = V()
for (let i = 0; i < 7; i++) {
  assert(
    pointOnHull({ seq: 145 + i, bank: 1 }, body, hull, V(0.2, 0.95, 0.02).normalize(), 3.7, true, out, face),
  )
  if (!i) reference.copy(out)
  else near(reference, out)
}
console.log(
  'PASS first triangle, clear bores, inertial drift on seek, heated segments, fixture contact and fixed sockets',
)
