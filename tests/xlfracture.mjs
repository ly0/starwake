import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { unpackCasting, template, castingBounds } from '../web/partsweep.js'
import { fixtureMesh } from '../web/hardpoints.js'
import { exposedPlate, portRound, travelTime } from '../web/fortressfall.js'
import { initialYaw } from '../web/proportions.js'
import { restPort } from '../web/fallenport.js'
import { ruinNumber } from '../web/berthspec.js'
import { splitInstallation, fallSeconds } from '../web/xlfracture.js'
import { rotateTensor } from '../web/siege/momentum.js'
const V = (x, y, z) => new T.Vector3(x, y, z)
async function casting(id) {
  const file = await readFile(new URL('../web/art/mill/' + id + '.bin', import.meta.url))
  const { parts } = unpackCasting(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
    10000 + id,
  )
  const frames = parts.map(template)
  const { center, radius } = castingBounds(frames)
  const actor = new T.Group(),
    art = new T.Group(),
    pedestal = new T.Group(),
    body = new T.Group()
  actor.add(art)
  actor.userData.solid = art
  art.add(pedestal)
  pedestal.add(body)
  const metal = new T.MeshStandardMaterial()
  for (const [i, geometry] of frames.entries()) {
    const mesh = new T.Mesh(geometry, metal)
    mesh.name = parts[i].role
    body.add(mesh)
  }
  body.position.copy(center).negate()
  pedestal.scale.setScalar(1 / radius)
  pedestal.rotation.x = -Math.PI / 2
  actor.rotation.y = initialYaw
  actor.scale.setScalar(150)
  actor.updateMatrixWorld()
  return { actor, body, center, radius }
}

// The public landmark can enter the scene after a reconnect, with no
// detonation, live model or previous camera. Both observers must see
// exactly the same placement of the surviving banks and loose plates.
for (let variant = 5332; variant <= 5345; variant++) {
  const wreck = { kind: 'wreck', id: 'ruin-f3', variant }
  const seed = ruinNumber(wreck)
  assert.equal(seed, 243)
  for (const change of [{ kind: 'habitat' }, { id: 'yard-f3' }, { variant: 5346 }])
    assert.equal(ruinNumber({ ...wreck, ...change }), 0)
  const first = await casting(variant)
  const second = await casting(variant)
  // A normal cruise round ends on a real, frontmost plate of every
  // installation. Neither the grid centre nor propellant expiry is a hit.
  const shooter = new T.Vector3(100, 50, 800)
  const launch = { ship: 'titan', seq: 15, start: 100, end: 260, from: [100, -800, 50], step: [0, 10, 0] }
  const round = portRound(launch, launch.start, first.actor, shooter, null, 150)
  assert.equal(round.ticks, Math.ceil((shooter.length() - 150) / 10))
  assert.equal(round.wave.end, launch.start + round.ticks)
  assert.equal(launch.end, 260)
  assert.equal(round.wave.seq, launch.seq)
  assert.equal(portRound(launch, 102, first.actor, shooter, null, 150), undefined)
  const ray = new T.Raycaster(shooter, round.end.clone().sub(shooter).normalize())
  const contact = ray.intersectObject(first.actor, true)[0]
  near(round.end, contact.point, 0.0001)
  const pose = ({ actor, body, center, radius }) => {
    const count = body.children.length
    const release = restPort(body, variant, actor.scale.x, { center, radius }, seed)
    actor.updateMatrixWorld()
    assert.equal(body.children.length, count + 1)
    const plates = body.children.at(-1)
    assert(plates.isInstancedMesh && plates.count > 0)
    const state = body.children.flatMap((part) => part.matrix.elements)
    assert(state.every(Number.isFinite))
    const origin = new T.Matrix4()
    assert(body.children.slice(0, count).some((part) => !part.matrix.equals(origin)), 'intact port ' + variant)
    assert(plates.instanceMatrix.array.every(Number.isFinite))
    release()
    return { state, plates: plates.instanceMatrix.array }
  }
  const a = pose(first)
  const b = pose(second)
  assert.deepEqual(a.plates, b.plates)
  assert.deepEqual(a.state, b.state)
}
console.log('PASS independent wreck placement for all 14 port models and XL cruise contacts')

// Use the actual two dockyard meshes at an off-axis berth. Check both
// a direct shot and one through the hollow central approach. A loose
// bounding box cannot identify the failed deck in the latter case.
function near(a, b, d = 1e-7) {
  assert(a.distanceTo(b) <= d, a.toArray() + ' != ' + b.toArray())
}
let total = 0
for (const id of [5334, 5340]) {
  const { actor, body } = await casting(id)
  actor.position.set(4731.7, 521.1, -166.34)
  const point = V(0.76, 0.114, 1).setLength(244).add(actor.position)
  let face, plate
  for (const [key, start] of [V(-107, 84, -193).add(actor.position), point].entries()) {
    const shot = { sender: 'titan', key }
    face = exposedPlate(actor, shot, start)
    plate = fixtureMesh(face)
    assert(body.children.includes(plate))
    const incident = V().subVectors(face.point, start).normalize()
    const ray = new T.Raycaster(start, incident)
    const hit = ray.intersectObject(actor, true)[0]
    assert.equal(hit.object, plate)
    near(hit.point, face.point, 1e-4)
    assert(face.normal.dot(incident) < 0)
    const fixed = face.point.clone()
    assert.equal(exposedPlate(actor, shot, start), face)
    near(face.point, fixed)
  }
  const before = body.children.map((m) => m.matrixWorld.clone())
  assert(!splitInstallation(body, 5333, actor.position, face, plate))
  const { grid, sites, move } = splitInstallation(body, id, actor.position, face, plate)
  const {
    sections,
    mass,
    score: { links },
  } = grid
  assert.equal(sections.length, id === 5334 ? 19 : 23)
  assert.equal(sites[0].part.mesh, plate)
  near(sites[0].p, face.point)
  assert.equal(sites.filter((s) => s.primary).length, 1)
  assert(links[0].at > 2.8 && links.at(-1).at > 10)
  const budget = links.reduce((n, e) => n + e.work, 0)
  for (const s of sites) {
    near(s.emit(s.at).p, s.p)
    assert(Math.abs(s.axis.length() - 1) < 1e-6)
    assert(s.at < fallSeconds)
  }
  for (const t of [
    0,
    0.75,
    2.78,
    11,
    fallSeconds - 1,
    1,
    ...links.flatMap((e) => [e.at - 1e-6, e.at, e.at + 0.017]),
    ...Array.from({ length: 172 }, (_, i) => i * 0.18),
  ]) {
    move(t)
    actor.updateMatrixWorld(true)
    const P = V(),
      L = V(),
      drift = V()
    let energy = 0
    for (const s of sections) {
      const c = s.center.clone().applyQuaternion(s.rotation).add(s.offset)
      const spin = rotateTensor(V(), s.rotation, s.tensor, s.angular)
      const w = s.mass / mass
      P.addScaledVector(s.instant, w)
      L.addScaledVector(V().crossVectors(c, s.instant), w).addScaledVector(spin, 1 / mass)
      drift.addScaledVector(c.sub(s.center), w)
      energy += 0.5 * (s.instant.lengthSq() * s.mass + spin.dot(s.angular))
      assert(s.mesh.matrixWorld.elements.every(Number.isFinite))
      if (t < links[0].at) {
        before[s.id].elements.forEach((v, n) => assert(Math.abs(v - s.mesh.matrixWorld.elements[n]) < 1e-6))
      }
    }
    near(P, V())
    near(L, V())
    near(drift, V())
    assert(energy >= 0 && energy < budget * 1.001)
    if (t < links[0].at) assert(energy < 1e-14)
    if (t > 25) assert(energy > budget * 0.91)
    total++
  }
}
assert(travelTime(7651, 150) > travelTime(7651, 85))
assert(travelTime(7648, 150) < travelTime(7651, 85))
console.log('XL citadel meshes, contact, inertia and energy verified at', total, 'poses')
