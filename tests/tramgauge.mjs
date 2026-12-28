// Prove gauge in the coordinates of the actual four viaducts and eight
// inclines. A vertex limit alone would miss a cable catching a sloping
// brace. Reject any triangle that could overlap the return beam in YZ.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { castingGeometry } from '../web/castingstock.js'
import { castingSeats, readCastings, readSaddles } from '../web/trunnions.js'
import { chartworld } from './chartworld.mjs'
import { assembleTerminal } from '../web/foundry.js'
import { freightLens, lineSchedule, moveTrams, readTrams, receivingBays, haulLimits } from '../web/oretram.js'
import { bridgeFreight } from '../web/liftport.js'

const { chart } = await chartworld('cameraProof/terminal')
export { chart }
const data = new Uint8Array(await readFile(new URL('../web/media/oretram.bin', import.meta.url)))
const kit = readTrams(data.buffer)
assert.equal(kit.size, 14)
assert.throws(() => readTrams(data.slice(0, -2).buffer))
const corrupt = data.slice()
new DataView(corrupt.buffer).setFloat32(8 + 24, 54, true)
assert.throws(() => readTrams(corrupt.buffer), /loading gauge/)
const coat = new T.MeshStandardMaterial()
const work = assembleTerminal(chart.terminal, coat)
const rows = work.carriers
const cars = lineSchedule(rows)
const proxy = bridgeFreight(rows, coat)
assert.equal(rows.filter((r) => r.rope).length, 8)
assert.equal(rows.filter((r) => !r.rope).length, 4)
assert.equal(cars.length, 32)
assert.equal(proxy.mesh.count, 352)
let checks = 0,
  gap = Infinity,
  headroom = Infinity,
  walk = Infinity
const totals = [0, 0]
for (const row of rows) {
  const line = cars.filter((q) => q.row === row)
  const { w, h, d, rope } = row
  const lead = line[0]
  const order = rope
    ? { hanger: [0], tank: [-43.68, 0, 43.68] }
    : { chassis: [0], cab: [0], pan: [-28, 4], ore: [-28, 4] }
  for (const [name, seats] of Object.entries(order))
    for (const far of [0, 1]) {
      const { pos, index } = kit.get((far ? 'far_' : '') + name)
      let minY = Infinity,
        maxY = -Infinity
      for (const car of line) {
        if (car.sign < 0 && name === 'ore') continue
        for (const x of seats) {
          totals[far] += index.length / 3
          for (let i = 0; i < index.length; i += 3) {
            let high = -Infinity,
              low = Infinity,
              right = -Infinity,
              left = Infinity
            for (let j = 0; j < 3; j++) {
              const k = 3 * index[i + j]
              const y = pos[k + 1] + car.ride
              const z = pos[k + 2] + car.track * car.sign
              const reach = Math.abs(car.centre + car.sign * (x + pos[k])) + car.length / 2
              assert(reach < w / 2)
              high = Math.max(high, y)
              low = Math.min(low, y)
              right = Math.max(right, z)
              left = Math.min(left, z)
            }
            checks++
            minY = Math.min(minY, low)
            maxY = Math.max(maxY, high)
            headroom = Math.min(headroom, h / 2 - high, low + h / 2)
            gap = Math.min(gap, 2 * left)
            if (rope) {
              // The upper crossbar, central post, crosshead and higher of the two
              // lower guideways. The second beam is lower AND narrower.
              const beam = Math.max(low + 0.2095 * h, (0.284 - 0.048) * d - right)
              walk = Math.min(walk, 0.1565 * h - high, left - 0.0475 * d, low + 0.2775 * h, beam)
              assert(high <= 0.1075 * h + 0.002)
            } else {
              // Inside edge of the longitudinal and its inspection walk.
              walk = Math.min(walk, 0.3095 * d - right)
              assert(low >= 0.303 * h - 0.002)
              if (low < 0.303 * h + 0.006)
                assert(Math.max(right - car.sign * car.track, car.sign * car.track - left) <= 0.033 * d)
            }
          }
        }
      }
      if (name === 'chassis') assert(Math.abs(minY - 0.303 * h) < 0.002)
      if (name === 'hanger') assert(Math.abs(maxY - 0.1075 * h) < 0.002)
    }
  assert.equal(line.length, rope ? 2 : 4)
  if (!rope) {
    moveTrams(cars, 0.712, 0)
    const start = lead.place.clone()
    moveTrams(cars, 22.543, 0)
    assert(start.equals(lead.place))
    moveTrams(cars, 22.543, 1)
    const inverse = row.matrix.clone().invert()
    const dx = (car) => inverse.clone().multiply(car.place).elements[12] - car.centre
    assert(Math.abs(dx(lead) - 34) < 0.001)
    assert(Math.abs(dx(line[2]) + 34 + 0.037 * lead.length) < 0.001)
    assert(lead.length / 2 - 94 > 80)
  }
}
// Transform the *rendered* bridge, service racks, piers and castings
// into each line. Check the swept gauge for every point of travel, not
// just the positions sampled at the timetable ticks below.
const { hoods } = receivingBays(rows)
assert.equal(hoods.length, 16)
const fetchStock = async (name, read) =>
  read(new Uint8Array(await readFile(new URL('../web/media/' + name + '.bin', import.meta.url))).buffer)
const steel = new Map([
  ...(await fetchStock('castings', readCastings)),
  ...(await fetchStock('saddles', readSaddles)),
])
const fittings = []
for (const [name, seats] of Object.entries(castingSeats(chart.terminal))) {
  const geo = castingGeometry(steel.get(name))
  fittings.push({ name, geo, seats })
}
const portals = []
for (const [i, name] of ['hood', 'far_hood'].entries()) {
  const geo = castingGeometry(kit.get(name))
  portals.push({ name, geo, seats: hoods.map((b) => b.place) })
  totals[i] += (hoods.length * geo.index.count) / 3
}
const broad = new T.Box3(),
  tri = new T.Triangle(),
  tf = new T.Matrix4()
let candidates = 0,
  faces = 0
for (const row of rows) {
  const { centre, length } = haulLimits(row)
  const inverse = row.matrix.clone().invert()
  const car = cars.find((x) => x.row === row)
  const clear = (volume, shear) => {
    const intersect = (label, geo, xf) => {
      candidates++
      if (!geo.boundingBox) geo.computeBoundingBox()
      tf.multiplyMatrices(inverse, xf)
      if (shear) tf.premultiply(shear)
      broad.copy(geo.boundingBox).applyMatrix4(tf)
      if (!volume.intersectsBox(broad)) return
      const p = geo.attributes.position,
        ix = geo.index
      for (let j = 0; j < (ix?.count ?? p.count); j += 3) {
        tri.a.fromBufferAttribute(p, ix ? ix.getX(j) : j).applyMatrix4(tf)
        tri.b.fromBufferAttribute(p, ix ? ix.getX(j + 1) : j + 1).applyMatrix4(tf)
        tri.c.fromBufferAttribute(p, ix ? ix.getX(j + 2) : j + 2).applyMatrix4(tf)
        faces++
        if (volume.intersectsTriangle(tri))
          throw Error([label, tri.a.toArray(), volume.min.toArray(), volume.max.toArray()].join(' '))
      }
    }
    const matrix = new T.Matrix4()
    for (const mesh of work.root.children) {
      if (!mesh.isInstancedMesh) continue
      for (let k = 0; k < mesh.count; k++) {
        mesh.getMatrixAt(k, matrix)
        intersect(mesh.name, mesh.geometry, matrix)
      }
    }
    for (const { name, geo, seats } of [...fittings, ...portals])
      for (const xf of seats) intersect(name, geo, xf)
  }
  for (const sign of [-1, 1]) {
    const check = (low, high, left, right) => {
      const reach = length / 2 + (row.rope ? 70 : 47)
      clear(
        new T.Box3(
          new T.Vector3(centre - reach, low, sign > 0 ? left : -right),
          new T.Vector3(centre + reach, high, sign > 0 ? right : -left),
        ),
      )
    }
    // A sightline sweeps out a parallelogram as the active car moves.
    // Shear the bay along that ray so the same box/triangle test checks
    // the whole interval, including positions between timetable samples.
    const watched = row.rope
      ? sign < 0 && row === rows.find((r) => r.rope)
      : sign > 0 && row === rows.find((r) => !r.rope && r.w === 1780)
    if (watched) {
      const eye = new T.PerspectiveCamera()
      const target = new T.Vector3()
      const lens = freightLens(cars)
      lens(row.rope ? 10 : 9, inverse, 0, 0, eye, target, 0, 0, 1, false)
      const p = eye.position
      const ray = target.sub(p)
      const a = ray.x / ray.z,
        b = ray.y / ray.z
      const reach = row.rope ? length / 2 : length / 4
      const width = (row.rope ? 14.36 - car.track : car.track) - p.z
      moveTrams(cars, 0, 0)
      const active = cars.find((c) => c.row === row && c.sign === sign)
      const shift = p.x - inverse.clone().multiply(active.place).elements[12] + centre
      const shear = new T.Matrix4().set(
        1,
        0,
        -a,
        a * p.z - shift,
        0,
        1,
        -b,
        b * p.z - p.y,
        0,
        0,
        1,
        -p.z,
        0,
        0,
        0,
        1,
      )
      const beam = new T.Box3(
        new T.Vector3(-reach, -0.75, Math.min(width, 0)),
        new T.Vector3(reach, 0.75, Math.max(width, 0)),
      )
      clear(beam, shear)
    }
    // Retain a few mm of tolerance only at intentional contact faces.
    const z = car.track
    if (row.rope) {
      check(-16.962, car.ride + 8.702, z - 23.41, z + 4.99)
      check(-19.31, -16.962, z - 22.82, z - 5.81)
    } else check(car.ride + 0.005, car.ride + 20.4, z - 9.77, z + 9.77)
  }
}
for (const { geo } of [...fittings, ...portals]) geo.dispose()
assert(candidates > 700000 && faces > 15000)
assert(headroom > 1.6 && gap > 17 && walk > 1.5)
assert(totals[1] < 83000 && totals[0] < 960000)
// The fixed lens must hold as two trains exchange places. Over a full
// flight, the moving lens stays relative to the same rig, even at the
// reversal. With reduced motion the landscape stays fixed instead.
const lens = freightLens(cars)
const port = new T.Matrix4().makeRotationY(1.396).setPosition(221, -370, 118)
const cam = new T.PerspectiveCamera(64, 1.73)
const aim = new T.Vector3()
const subject = cars.find((q) => q.row.rope && q.sign === -1)
function inspect(mode, t, quiet = false, yaw = 0, pitch = 0, scale = 1) {
  const focus = new T.Vector3()
  const zoom = lens(mode, port, t, t, cam, aim, yaw, pitch, scale, quiet, focus)
  const at = cam.position.clone(),
    direction = aim.clone().sub(at)
  assert(Math.abs(direction.length() - 1) < 1e-8)
  assert(at.distanceTo(focus) > 100 && at.distanceTo(focus) < 148)
  if (!yaw && !pitch) assert(focus.clone().sub(at).normalize().distanceTo(direction) < 1e-8)
  return { at, direction, zoom, focus }
}
const berth = inspect(9, 23)
const close = inspect(9, 81, false, 0.24, 0.13, 0.5)
assert(close.at.equals(berth.at) && close.direction.angleTo(berth.direction) > 0.2)
assert.equal(close.zoom, 2 * berth.zoom)
assert(berth.focus.equals(close.focus))
const rope = inspect(10, 0)
const anchor = new T.Vector3()
const inverse = new T.Matrix4()
let radius = 0
for (let j = 0; j <= 960; j++) {
  const t = j / 2
  moveTrams(cars, t, t)
  const fixed = inspect(10, t, true)
  assert(fixed.at.equals(rope.at) && fixed.direction.equals(rope.direction))
  const ride = inspect(10, t)
  const relative = ride.at.clone().applyMatrix4(inverse.multiplyMatrices(port, subject.place).invert())
  if (!j) anchor.copy(relative)
  assert(relative.distanceTo(anchor) < 0.0001 && ride.direction.distanceTo(rope.direction) < 0.000001)
  radius = Math.max(radius, ride.at.distanceTo(rope.at))
}
assert(radius > 320)
lens(0)
assert(berth.at.distanceTo(inspect(9, 13).at) > 100)

const body = new T.Matrix4(),
  origin = new T.Vector3()
for (let j = 0; j < 721; j++) {
  const t = j * 0.53
  moveTrams(cars, t, t)
  proxy.update(t, t)
  let id = 0
  for (const c of cars) {
    const { row, place, sign, track, ride, length } = c
    body.copy(row.matrix).invert().multiply(place)
    const e = body.elements
    assert(
      Math.abs(e[12] - c.centre) <= length / 2 + 0.001 &&
        Math.abs(e[13] - ride) < 0.001 &&
        Math.abs(e[14] - track) < 0.001,
    )
    assert(Math.abs(e[0] - sign) < 0.001)
    proxy.mesh.getMatrixAt(id, body)
    origin.setFromMatrixPosition(body).applyMatrix4(body.copy(place).invert())
    assert(
      Math.abs(origin.x) < 0.001 &&
        Math.abs(origin.z) < 0.001 &&
        Math.abs(origin.y - (row.rope ? 7.2 : 2.91)) < 0.001,
    )
    id += row.rope ? 18 : 4
  }
  assert.equal(id, proxy.mesh.count)
}
console.log('PASS twin haul roads and ropeways', { checks, gap, walk, headroom, totals, candidates, faces })
proxy.dispose()
work.dispose()
coat.dispose()
