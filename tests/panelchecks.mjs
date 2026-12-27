// Exercise interpolated camera poses and the atlas without a graphics device.
// tests/frontseat.mjs repeats the eye-position check during a real descent.
import assert from 'node:assert/strict'
import * as T from 'three'
import { pilotStation } from '../web/frontseat.js'
import { wingContact } from '../web/wingcontact.js'
import { offsetPoint } from '../web/geodesy.js'

const radius = 6234000
const craft = { node: new T.Group(), inCabin: { value: false } }
const deck = pilotStation(craft, radius)
const texts = new Map()
const rotations = []
const scratch = {
  save() {},
  restore() {},
  clip() {},
  rect() {},
  beginPath() {},
  moveTo() {},
  lineTo() {},
  translate() {},
  fillRect() {},
  stroke() {},
  scale() {},
  arc() {},
  rotate(a) {
    rotations.push(a)
  },
  fillText(value, x, y) {
    assert.doesNotMatch(value, /undefined|NaN|Infinity/)
    texts.set(x + ',' + y, value)
  },
}
let builds = 0
globalThis.document = {
  createElement(tag) {
    assert.equal(tag, 'canvas')
    builds++
    return { getContext: () => scratch }
  },
}
assert.equal(builds, 0)
assert.equal(deck.set(), false)
assert.equal(craft.node.children.length, 0)
deck.set(true)
assert.equal(craft.inCabin.value, true)
const [board] = craft.node.children
assert(board.visible)
assert.equal(board.children.length, 2)
const display = board.children.find((m) => m.material.map)
const atlas = display.material.map
const { width, height } = atlas.image
assert.deepEqual([width, height], [1024, 512])

const craftState = {
  phase: 'air',
  tick: 712,
  auto: false,
  bank: 0.29,
  pitch: -0.31,
  yaw: -Math.PI / 2,
  height: 6000,
  skids: 129.4,
  vs: -6.35,
  groundSpeed: 67,
  throttle: 0.56,
  heat: 11,
  gear: 1,
  distance: 8976,
  bearing: Math.PI / 4,
}
const cam = new T.PerspectiveCamera(48, 1.6, 0.33, 460000)
craft.node.scale.setScalar(3.2)
const draw = (s, t) => {
  cam.zoom = deck.draw(cam, s, t)
}
const read = (x, y) => texts.get(x + ',' + y)
draw(craftState, 0)
assert.deepEqual(rotations, [craftState.bank, craftState.bearing - craftState.yaw])
assert.equal(read(512, 22), '270°')
assert.equal(read(326, 146), '67')
assert.equal(read(698, 72), 'AGL')
assert.equal(read(698, 146), '129')
assert.equal(read(80, 86), '56')
assert.equal(read(80, 223), '11')
assert.equal(read(902, 266), '8976 m')
assert.equal(read(691, 278), '045°')
assert.equal(read(695, 22), 'GEAR')
const start = atlas.version
draw(craftState, 0.025)
assert.equal(atlas.version, start)
draw({ ...craftState, height: 6001 }, 0.05)
assert.equal(read(698, 72), 'ALT')
assert.equal(read(698, 146), '6001')
draw({ ...craftState, phase: 'entry', height: 1700, auto: true }, 0.1)
assert.equal(read(698, 72), 'ALT')
assert.equal(read(329, 22), 'AUTO')
const parked = { ...craftState, phase: 'ground', vs: 0 }
draw(parked, 0.15)
assert.equal(read(695, 22), 'PARK')
assert.equal(atlas.version, start + 3)
draw(parked, 0.225)
assert.equal(atlas.version, start + 3)
draw({ ...parked, tick: 713 }, 0.25)
assert.equal(atlas.version, start + 4)

const eye = new T.Vector3(-0.435, 1.125, -2.57)
const look = new T.Quaternion()
const forward = new T.Vector3()
let poses = 0
for (const aspect of [320 / 568, 390 / 844, 1, 4 / 3, 16 / 9, 3.6]) {
  cam.aspect = aspect
  for (const pitch of [-1.52, -0.07, 0, 0.56, 1.34]) {
    for (const bank of [-1.1, -0.15, 0, 0.81, 2.2]) {
      for (const yaw of [-3.14, -0.007, 0, 1.57, 6.278]) {
        const s = { ...craftState, pitch, yaw, bank }
        craft.node.rotation.set(pitch, -yaw, bank, 'YXZ')
        craft.node.updateMatrixWorld()
        const pose = () => {
          draw(s, 1 + poses / 60)
          const at = craft.node.worldToLocal(cam.position.clone())
          assert(eye.distanceTo(at) < 1e-10)
          look.copy(craft.node.quaternion).invert().multiply(cam.quaternion)
          return forward.set(0, 0, -1).applyQuaternion(look)
        }
        deck.head.centre()
        const initial = pose().clone()
        assert(initial.z < -0.93 && Math.abs(initial.x) < 1e-12 && initial.y < -0.22)
        const fov = cam.getEffectiveFOV()
        assert(fov > 72 && fov < 98)
        deck.head.turn(10, -10)
        deck.head.zoom(0.02)
        const side = pose()
        assert(side.x > 0.5 && side.y > 0.7 && side.z > 0)
        assert(cam.getEffectiveFOV() < fov * 0.58)
        deck.head.turn(-40, 60)
        deck.head.zoom(300)
        const down = pose()
        assert(down.x < 0 && down.y < -0.95 && down.z >= 0)
        assert(cam.getEffectiveFOV() > fov)
        deck.head.centre()
        assert(initial.distanceTo(pose()) < 1e-12)
        assert(Math.abs(fov - cam.getEffectiveFOV()) < 1e-10)
        poses += 4
      }
    }
  }
}
// In the real projection, only the compass and its repeater select traffic.
// A second pilot can approach during a turn without changing who we watch.
deck.centre()
const at = [0.6, 3.14155]
const plane = { ...craftState, at, yaw: 0, bank: 0, pitch: 0, height: 650 }
const near = { key: 12, at: offsetPoint(at, 280, 450, radius), height: 698 }
const next = { key: 7, at: offsetPoint(at, -75, 70, radius), height: 550 }
const tandem = { ...plane, traffic: [near] }
function seat(s, t) {
  craft.node.rotation.set(s.pitch, -s.yaw, s.bank, 'YXZ')
  craft.node.updateMatrixWorld(true)
  draw(s, t)
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld(true)
}
seat(tandem, 300)
const instrument = new T.Vector3()
for (const i of [-1, 0, 1]) {
  instrument.set(-0.435 + i * 0.243, 0.818, -3.002)
  instrument.applyMatrix4(craft.node.matrixWorld).project(cam)
  assert.equal(!!deck.panelAt(cam, instrument.x, instrument.y)?.traffic, i === 1)
}
for (const aspect of [1.85, 1.33, 390 / 844, 360 / 800, 320 / 736]) {
  cam.aspect = aspect
  seat(tandem, 300)
  for (const [i, offset] of [-0.212, -0.125, 0.125, 0.212].entries()) {
    instrument.set(-0.435 + offset, 0.627, -2.981)
    instrument.applyMatrix4(craft.node.matrixWorld).project(cam)
    assert.equal(!!deck.panelAt(cam, instrument.x, instrument.y)?.traffic, i === 3)
    if (i === 3 && aspect < 1) assert(Math.max(Math.abs(instrument.x), Math.abs(instrument.y)) < 0.88)
  }
}
cam.aspect = 1.6
seat(tandem, 300)
const home = cam.quaternion.clone()
const eyePosition = cam.position.clone()
const body = craft.node.quaternion.clone()
assert.equal(read(902, 21), '[6]')
assert.equal(read(896, 443), '+48m')
const selected = wingContact(tandem, radius)
assert.equal(read(902, 277), Math.round(selected.distance) + 'm  +48')
deck.look()
const both = { ...plane, traffic: [next, near] }
for (let i = 1; i <= 120; i++) seat(both, 300 + i / 30)
const dir = new T.Vector3(selected.x, selected.y, selected.z).sub(eyePosition)
assert(dir.angleTo(cam.getWorldDirection(new T.Vector3())) < 1e-6)
assert(cam.position.distanceTo(eyePosition) < 1e-9)
assert(craft.node.quaternion.angleTo(body) < 1e-9)
assert.equal(read(902, 21), 'LOOK')
assert.equal(read(902, 277), Math.round(selected.distance) + 'm  +48')

seat({ ...plane, traffic: [next] }, 305)
assert(home.angleTo(cam.quaternion) < 1e-6)
seat(both, 306)
deck.look()
seat(both, 307)
deck.turn(0.23, 0.1)
seat(both, 308)
const free = cam.quaternion.clone()
seat(both, 309)
assert(free.angleTo(cam.quaternion) < 1e-6)
deck.centre()
seat(plane, 310)
assert(!deck.panelAt(cam, instrument.x, instrument.y)?.traffic)
assert(home.angleTo(cam.quaternion) < 1e-6)
assert.equal(read(902, 266), '8976 m')


// Even when no frame has yet drawn, the active station can acquire a
// contact from the latest flight report. A blind contact does not aim
// the camera through the deck or imply that a pilot can see through it.
for (const [label, east, north, up] of [
  ['LOW', 0, 0, -86],
  ['AFT', 30, -700, 14],
  ['NEAR', 2, 7, 1],
  ['LOOK', 0, 0, 86],
]) {
  deck.set(false)
  deck.set(true)
  const link = { key: 1, at: offsetPoint(at, east, north, radius), height: plane.height + up }
  const s = { ...plane, traffic: [link] }
  deck.look(s)
  for (let j = 0; j < 50; j++) seat(s, 311 + j / 15)
  assert.equal(read(902, 21), label)
  assert(read(896, 373).startsWith(label + ' '))
  const dir = cam.getWorldDirection(new T.Vector3())
  if (label === 'LOOK') assert(dir.y > 0.965)
  else {
    assert(dir.x > 0.28 && dir.z < -0.65)
    assert(deck.panelAt(cam, 0, 0)?.traffic)
  }
  deck.look(s)
  seat(s, 315)
  assert.equal(read(902, 21), '[6]')
  assert(home.angleTo(cam.quaternion) < 1e-6)
}

// Project the actual triangles, then press the same plate twice. The
// right-hand instrument can be offscreen until the pilot looks across.
deck.set(false)
deck.set(true)
const atEye = new T.Vector3(-0.435, 1.125, -2.57)
const corners = display.geometry.getAttribute('position')
assert.equal(corners.count, 14 * 6)
let inspected = 0, widest = 0
let now = 403
const probe = new T.Raycaster()
const primaries = []
let blocked = 0
const attitude = { ...plane, yaw: 1.22, pitch: 0.48, bank: -0.35 }
for (let index = 0; index < corners.count; index += 6) {
  cam.aspect = 1.72
  deck.centre()
  seat(plane, now++)
  const tile = (offset) => [0, 1, 2, 5].map((i) => new T.Vector3().fromBufferAttribute(corners, i + offset))
  const plate = tile(index)
  const local = tile(index % 42)
  const centre = local[0].clone().lerp(local[2], 0.5)
  const project = (point) => point.clone().applyMatrix4(display.matrixWorld).project(cam)
  let target
  // Compare against the nearest visible triangle, including the column
  // that obscures the centre of the far left lower repeater.
  for (const a of [0.1, 0.5, 0.9]) {
    for (const b of [0.1, 0.5, 0.9]) {
      const top = plate[0].clone().lerp(plate[3], a)
      const bottom = plate[1].clone().lerp(plate[2], a)
      const p = project(top.lerp(bottom, b))
      probe.setFromCamera(p, cam)
      const first = probe.intersectObjects(board.children, false)[0]
      const hit = deck.panelAt(cam, p.x, p.y)
      if (first.object !== display) {
        assert.equal(hit, undefined)
        blocked++
        continue
      }
      assert(hit && !hit.traffic)
      target ??= hit
      assert.equal(hit, target)
    }
  }
  assert(target, 'unreachable display ' + index / 6)
  if (index < 42) primaries.push(target)
  else assert.equal(target, primaries[index / 6 - 7])
  const baseline = cam.quaternion.clone()
  const position = cam.position.clone()
  const body = craft.node.quaternion.clone()
  deck.inspect(target)
  for (const shape of [1.72, 390 / 844, 844 / 390, 320 / 736, 1]) {
    cam.aspect = shape
    for (const state of [plane, attitude]) {
      seat(state, now++)
      const pin = project(centre)
      assert(Math.hypot(pin.x, pin.y) < 1e-5)
      assert.equal(deck.panelAt(cam, 0, 0), target)
      const rim = local.map(project)
      const bound = Math.max(...rim.map((q) => Math.max(Math.abs(q.x), Math.abs(q.y))))
      widest = Math.max(widest, bound)
      assert(bound < 0.96, 'clipped instrument ' + index / 6 + ' at ' + shape + ' ' + bound)
      assert(craft.node.worldToLocal(cam.position.clone()).distanceTo(atEye) < 1e-9)
      inspected++
    }
  }
  cam.aspect = 1.72
  deck.inspect(target)
  seat(plane, now++)
  assert(position.distanceTo(cam.position) < 1e-9)
  assert(body.angleTo(craft.node.quaternion) < 1e-6)
  assert(baseline.angleTo(cam.quaternion) < 1e-6)
  deck.inspect(target)
  seat(plane, now++)
  deck.turn(-0.021, 0.035)
  seat(plane, now++)
  assert(Math.abs(project(centre).y) > 0.005)
  deck.centre()
  seat(plane, now++)
  assert(baseline.angleTo(cam.quaternion) < 1e-6)
}
assert(blocked > 0)
assert.equal(new Set(primaries).size, 7)
assert.equal(inspected, 140)
console.log('PASS deck close-ups and resize', { inspected, widest, blocked })

// Shift from a close-up to a real contact, then back to an instrument.
// Neither path should revive an old zoom when the other mode ends.
cam.aspect = 1.6
deck.centre()
seat(tandem, now++)
const originalZoom = cam.zoom
deck.inspect(primaries[0])
seat(tandem, now++)
assert(cam.zoom > originalZoom * 2)
assert.equal(read(902, 21), '[6]')
deck.look(tandem)
seat(tandem, now++)
assert.equal(cam.zoom, originalZoom)
assert.equal(read(902, 21), 'LOOK')
deck.inspect(primaries[1])
seat(tandem, now++)
assert.equal(deck.panelAt(cam, 0, 0), primaries[1])
assert.equal(read(902, 21), '[6]')
deck.head.zoom(1.5)
seat(tandem, now++)
assert(cam.zoom > originalZoom && cam.zoom < originalZoom * 2)
deck.centre()
seat(plane, now++)
assert.equal(cam.zoom, originalZoom)


const released = []
for (const object of [atlas, ...board.children.flatMap((o) => [o.material, o.geometry])]) {
  object.addEventListener('dispose', () => released.push(object))
}
deck.set(false)
assert.equal(craft.inCabin.value, false)
assert(!board.visible)
deck.set(true)
assert(board.visible)
assert.equal(builds, 1)
deck.set(false)
deck.dispose()
assert.equal(craft.node.children.length, 0)
assert.equal(new Set(released).size, 5)
assert.equal(released.length, 5)
delete globalThis.document
console.log('PASS flight deck, instruments, eye poses, zoom, standby and disposal', { poses })
