// Exercise interpolated camera poses and the atlas without a graphics device.
// tests/frontseat.mjs repeats the eye-position check during a real descent.
import assert from 'node:assert/strict'
import * as T from 'three'
import { pilotStation } from '../web/frontseat.js'

const craft = { node: new T.Group(), inCabin: { value: false } }
const deck = pilotStation(craft)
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
