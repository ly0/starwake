// Measure the actual underside of all fully assembled meshes in the
// dry dock. No DOM, test stubs or bounding-box substitutes for the ray.
import assert from 'node:assert/strict'
import {
  liftSite,
  liftRun,
  liftPose,
  liftCamera,
  packPallets,
  track,
  cellar,
  palletCapacity,
} from '../web/liftmotion.js'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { shipModel } from '../web/shipkeys.js'
import { starterPorts, transferPorts } from '../web/transferports.js'
import { createShip } from '../web/ship.js'
import { decode } from '../web/keel.js'
import { calibrate } from '../web/keelscale.js'
import { cradle } from '../web/pier.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
assert.equal(starterPorts.length, 8)
assert.equal(transferPorts.length, catalog.hulls.length - 8)
function hull(id) {
  const model = id ? new T.Group() : createShip()
  const data = new Uint8Array(
    readFileSync('web/media/' + (id ? 'hulls/' + shipModel(id) + '.bin' : 'keel.bin')),
  ).buffer
  const { layers } = decode(data, id ? null : model.children[0].geometry.attributes.position.count)
  for (const geo of layers) model.add(new T.Mesh(geo))
  calibrate(model)
  const slip = cradle(id, catalog)
  model.scale.setScalar(slip.scale)
  model.rotation.set(0.033, 0.087, 0.021, 'YXZ')
  model.updateMatrixWorld(true)
  const parts = model.children.filter((part) => part.isMesh && !part.material?.isShaderMaterial)
  const ray = new T.Raycaster()
  function y(x, z = 0) {
    ray.set(new T.Vector3(x, -5, z), new T.Vector3(0, 1, 0))
    return ray.intersectObjects(parts, false)[0]?.point?.y
  }
  return { model, y, slip, parts }
}
const order = [
  { item: 0, move: -121 },
  { item: 2, move: 101 },
  { item: 4, move: -126 },
  { item: 7, move: 140 },
]
const packs = packPallets(order)
assert.deepEqual(
  packs.map((p) => p.units),
  [120, 120, 7, 120, 120, 1],
)
for (const { item, move } of order) {
  assert.equal(
    packs.reduce(
      (a, p) =>
        a + (p.loading ? 1 : -1) * p.items.filter((n) => n.item === item).reduce((n, q) => n + q.units, 0),
      0,
    ),
    move,
  )
}
assert.ok(packs.every((p) => p.units > 0 && p.units <= palletCapacity))
let worst = 0,
  tests = 0,
  misses = 0
for (let id = 0; id < catalog.hulls.length; id++) {
  const { slip, parts, y } = hull(id)
  assert.equal(slip.length, catalog.hulls[id].length)
  const site = liftSite(id, slip),
    m = site.metres
  const ray = new T.Raycaster()
  const underside = y(site.x - 0.18, site.z + 0.1) * m
  assert.ok(Math.abs(underside - site.keel) < 0.02, [id, site.keel, underside].join(' '))
  // The roof has room for the full 12.9 m by 4.15 m container even
  // where the underside slopes towards the aft corner of the hatch.
  for (const x of [-6.55, -3, 0, 3, 6.55])
    for (const z of [-2.21, 0, 2.21]) {
      const local = y(site.x - 0.18 + x / m, site.z + 0.1 + z / m) * m
      assert.ok(local >= site.keel - 1.91, [id, local, site.keel, x, z].join(' '))
    }
  const run = liftRun(site, order)
  assert.equal(run.trips.length, 10)
  let prev
  const dt = 1 / 120
  for (let k = 0; k <= Math.ceil(run.total / dt); k++) {
    const pose = liftPose(run, k * dt)
    assert.ok(pose.ship >= 0 && pose.ship <= site.rise && pose.vault >= -cellar && pose.vault <= 0)
    assert.ok(pose.z >= 0 && pose.z <= track)
    if (pose.z > 1e-7 && pose.z < track - 1e-7) {
      assert.ok(Math.abs(pose.y) < 1e-8)
      assert.equal(pose.clamp, 1)
    }
    if (pose.shipDoor < 1) assert.ok(pose.ship + 3.84 < site.rise - 1.31)
    if (pose.vaultDoor < 1) assert.ok(pose.vault - 1.1 > -3.74 || pose.vault + 3.84 < -4.32)
    if (k % 5 === 0) {
      for (let i = 0; i < 4; i++) {
        const tip = -1.038 - (3 - i) * 0.926 + (i + 1) * 0.25 * pose.ship
        const sleeve = i ? tip - 0.926 - pose.ship * 0.25 : -4.21
        assert.ok(tip - 12 < sleeve - 0.88 && tip > sleeve)
      }
    }
    if (prev) {
      const speed = Math.hypot(pose.y - prev.y, pose.z - prev.z) / dt
      worst = Math.max(speed, worst)
      assert.ok(speed < 14.5)
      if (pose.pallet !== prev.pallet) assert.ok(pose.y < -8 || pose.y > site.rise - 0.01)
    }
    prev = pose
  }
  // Trace all working viewpoints to the centre of the moving payload.
  // The final frame is intentionally inside the receiving lift.
  const at = (x, y, z) => new T.Vector3(site.x - 0.18 + x / m, site.y - 0.31 + y / m, site.z + 0.1 + z / m)
  for (const wide of [false, true]) {
    for (let k = 0; k <= 96; k++) {
      const pose = liftPose(run, (run.duration * k) / 96)
      if (pose.y < 0 || pose.y > site.rise - 3) continue
      const lens = liftCamera(site, pose, 16 / 9, wide, 0, 0, 1)
      const pos = at(lens.x, lens.y, lens.z)
      const target = at(0, pose.y + 1.86, pose.z)
      ray.far = pos.distanceTo(target)
      ray.set(pos, target.clone().sub(pos).normalize())
      if (ray.intersectObjects(parts, false).length) {
        misses++
        console.error('Obstructed', id, wide, k)
      }
      tests++
    }
  }
  for (const p of parts) {
    p.geometry.dispose()
    p.material.dispose()
  }
  console.log(
    'hull',
    id,
    'metres per slip unit',
    m,
    'keel',
    underside.toFixed(3),
    'rise',
    site.rise.toFixed(1),
  )
}
console.log(tests, 'payload lines of sight, peak carriage speed', worst.toFixed(2), 'm/s')
assert.equal(misses, 0)
