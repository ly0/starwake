// Replay both five-lap rosters. Check actual skin vertices in the
// coach frame, and contact points in the stationary terminal frame.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import * as T from 'three'
import { marshal, readPassengers, soleHeight, dutyCamera } from '../web/marshal.js'
import { passengers, riderPose } from '../web/passengers.js'
import { flightBlend } from '../web/flightbuffer.js'
import { carModels, readRoad } from '../web/airside.js'
const folder = await mkdtemp(join(tmpdir(), 'starwake-transit-'))
const binary = process.env.SW_TEST_PROJECTOR
const tape = join(folder, 'riders.json'),
  road = join(folder, 'road.json')
let rows, line, crew
const stations = join(folder, 'crew.json')
try {
  const test = '^TestTerrain(PassengerTrips|Marshals)$'
  execFileSync(
    binary || 'go',
    binary ? ['-test.run=' + test] : ['test', '-count=1', '-run', test, './internal/sim'],
    {
      env: { ...process.env, SW_TEST_MARSHALS: stations, SW_TEST_COACHES: road, SW_TEST_PASSENGERS: tape },
      stdio: 'inherit',
    },
  )
  crew = JSON.parse(await readFile(stations, 'utf8'))
  rows = JSON.parse(await readFile(tape, 'utf8'))
  line = JSON.parse(await readFile(road, 'utf8'))
} finally {
  await rm(folder, { recursive: true, force: true })
}
async function bytes(file) {
  const b = await readFile(new URL('../web/media/descent/' + file + '.bin', import.meta.url))
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)
}
const base = await bytes('marshal'),
  trim = await bytes('passengers')
const fleet = carModels(readRoad(await bytes('airside')))
const shuttle = fleet.vehicles[0]
const tread = shuttle.root.getObjectByName('Sliding tread')
assert.throws(() => readPassengers(base, trim.slice(0, -1)))
assert.throws(() => readPassengers(base, trim.slice(2)))
const geometry = readPassengers(base, trim)
const rig = marshal(geometry, 4)
const group = new T.Group()
const seats = passengers(geometry, null, group)
const riders = group.children.filter((o) => o.isGroup)
const g = geometry.attributes
const shells = rig.mesh.skeleton.bones.map(() => [])
for (let i = 0; i < g.position.count; i++) {
  assert.equal(g.skinWeight.getX(i), 1)
  shells[g.skinIndex.getX(i)].push(new T.Vector3().fromBufferAttribute(g.position, i))
}
const extent = {
  ankle: 0,
  speed: 0,
  seat: Infinity,
  spine: Infinity,
  door: Infinity,
  roof: Infinity,
  sill: Infinity,
  tread: Infinity,
  minimum: Infinity,
  air: 0,
}
const where = {}
const record = (key, x, n, i, bone, p) => {
  if (x < extent[key]) {
    extent[key] = x
    where[key] = [n, i, bone, p.x, p.y, p.z]
  }
}
function frame(t) {
  return {
    at: [0.712, -0.182],
    yaw: 1.39,
    ref: 4,
    riders: rows[t % rows.length],
    surface: { site: 0 },
    crew: crew[t % crew.length],
    service: [
      {
        ...line[t % line.length],
        travel: line[t % line.length].travel + Math.floor(t / line.length) * 5 * 95.1 * Math.PI,
      },
    ],
  }
}
let poses = 0,
  rests = 0,
  vertices = 0,
  rides = 0,
  planted = 0
const last = new Map(),
  anchors = new Map()
const p = new T.Vector3()
// At both aspect ratios follow the platform camera through every
// change of support, the window closing, and the four clock wraps.
const cameras = [
  [1512, 944],
  [390, 864],
].map(([w, h]) => ({
  h,
  cam: new T.PerspectiveCamera(49, w / h, 0.05, 100),
  views: Array.from({ length: 4 }, () => ({ dir: new T.Vector3(), eye: new T.Vector3() })),
}))
const chart = { sites: [{ h: 0 }] }
const identity = new T.Matrix4(),
  target = new T.Vector3()
let turn = 0,
  pace = 0,
  edge = 0,
  samples = 0
const full = rows.length
assert.equal(full, line.length)
assert.equal(line[0].boards[0], -36)
for (let n = 0; n < full; n++) {
  const a = frame(n),
    b = frame(n + 1)
  const other = { ...b, riders: b.riders.map((v) => ({ ...v, id: v.id + 2 })) }
  assert.deepEqual(flightBlend(a, other, 0.4).riders, other.riders)
  for (let j = 0; j < 12; j++) {
    const state = flightBlend(a, b, j / 12),
      bus = state.service[0]
    seats.pose(0, state, 20, 0.9)
    group.updateMatrixWorld(true)
    for (const { h, cam, views } of cameras)
      for (const [bay, v] of views.entries()) {
        cam.zoom = dutyCamera(bay, state, chart, identity, cam, target, 0, 0, 1, h)
        cam.lookAt(target)
        cam.updateMatrixWorld()
        cam.updateProjectionMatrix()
        target.sub(cam.position).normalize()
        if (j || n) {
          turn = Math.max(turn, (target.angleTo(v.dir) * 180) / Math.PI)
          pace = Math.max(pace, cam.position.distanceTo(v.eye) * 60)
        }
        v.dir.copy(target)
        v.eye.copy(cam.position)
        samples++
        for (const [k, q] of state.riders.entries()) {
          if (q.bay !== bay) continue
          const subject = riders[k].children[0]
          for (const bone of [2, 8, 14]) {
            p.setFromMatrixPosition(subject.skeleton.bones[bone].matrixWorld).project(cam)
            edge = Math.max(edge, Math.abs(p.x), Math.abs(p.y))
            assert(p.z > 0 && p.z < 1)
          }
        }
      }
    shuttle.pose(bus)
    assert.equal(tread.visible, !!bus.open)
    if (bus.open === 1) assert.equal(Math.abs(tread.position.x), 0)
    for (const [index, q] of state.riders.entries()) {
      const passenger = riders[index].children[0]
      const scale = passenger.scale.x
      assert(riders[index].visible)
      poses++
      if (q.bay < 0) rides++
      for (const bone of [0, 2, 5, 8, 11, 14]) {
        const key = index * 15 + bone
        p.setFromMatrixPosition(passenger.skeleton.bones[bone].matrixWorld)
        if (last.has(key)) extent.speed = Math.max(extent.speed, 60 * p.distanceTo(last.get(key)))
        else last.set(key, p.clone())
        last.get(key).copy(p)
      }
      for (const [leg, bone] of [
        [1, 8],
        [-1, 14],
      ]) {
        const key = index * 15 + bone
        p.set(0, -soleHeight, 0).applyMatrix4(passenger.skeleton.bones[bone].matrixWorld)
        if (q.bay < 0 || q.step?.leg === leg || q.pivot?.[2] * leg > 0) {
          anchors.delete(key)
        } else {
          if (anchors.has(key)) {
            planted++
            extent.ankle = Math.max(extent.ankle, p.distanceTo(anchors.get(key)))
          } else anchors.set(key, p.clone())
          const floor = q.step?.plant[1] ?? q.y
          extent.air = Math.max(extent.air, Math.abs(floor - p.y))
        }
      }
      if (q.x > 2.263 || (q.bay < 0 && j !== 0)) continue
      if (q.sit === 1) rests++
      if (q.x > 0 && q.x < 1.891) assert.equal(bus.open, 1)
      rig.mesh.scale.setScalar(scale)
      riderPose(rig, q)
      rig.mesh.updateMatrixWorld(true)
      for (let k = 0; k < shells.length; k++) {
        const mat = rig.mesh.skeleton.bones[k].matrixWorld
        for (const v of shells[k]) {
          p.copy(v).applyMatrix4(mat)
          vertices++
          if (p.x < -0.6115 && Math.abs(p.z) < 0.71) record('seat', p.y - 0.99, n, j, k, p)
          if (p.y <= 1.5315 && p.y >= 0.97) record('spine', p.x + 0.9485, n, j, k, p)
          if (p.x > 0.987 && p.x < 1.326) {
            record('roof', 2.35 - p.y, n, j, k, p)
            record('door', 0.654 - Math.abs(p.z), n, j, k, p)
          }
          if (k === 8 || k === 14) {
            const tag = p.x < 1.087 ? 'sill' : p.x < 1.526 ? 'tread' : 'minimum'
            record(tag, p.y - (tag === 'sill' ? 0.587 : tag === 'tread' ? 0.417 : 0.246), n, j, k, p)
          }
        }
      }
    }
  }
}
console.log({ poses, rests, vertices, rides, planted, faces: geometry.index.count / 3, extent, where })
console.log({ turn, pace, edge, samples })
assert(samples === 223200 && turn < 1 && pace < 1.2 && edge < 0.97)
assert.equal(poses, 55800)
assert.equal(rides, 7704)
assert(vertices > 190000000 && rests > 500 && planted > 85000)
assert(extent.speed < 6.1 && extent.air < 1e-5 && extent.ankle < 0.00001)
assert(extent.spine > 0.092 && extent.door > 0.2 && extent.roof > 0.142)
assert(extent.seat > 0 && extent.seat < 0.003)
for (const k of ['sill', 'tread', 'minimum']) {
  // Allow for SWF1 local coordinate quantisation on the boot tread.
  assert(Math.abs(extent[k]) < 0.000025, k)
}
seats.pose(0, frame(0), 528, 0.5)
assert(!group.children.some((o) => o.visible))
seats.dispose()
fleet.dispose()
rig.dispose()
geometry.dispose()
