// Follow the ship under rotation, scale, view offsets and independent
// head movement. No asset loading, device or global window is required.
import assert from 'node:assert/strict'
import * as T from 'three'
import { atHelm, helmCamera } from '../web/spacehelm.js'
import { hullAxes } from '../web/hullaxes.js'
import { bridgeDials } from '../web/bridgedials.js'
import { bridgeGlass } from '../web/bridgeglass.js'
import { condition, reserve } from '../web/plating.js'

const ship = new T.Group()
const camera = new T.PerspectiveCamera()
const local = new T.Vector3()
const projected = new T.Vector3()
const bow = new T.Vector3()
const around = new T.Quaternion()
let worst = 0,
  poses = 0
ship.rotation.order = 'YZX'
for (let index = 0; index < hullAxes.length; index++) {
  const seat = helmCamera(index)
  const eye = new T.Vector3()
  for (const [width, height, shift] of [
    [1536, 900, 0],
    [390, 844, -77],
    [844, 390, 22],
  ]) {
    for (let i = -2; i <= 2; i++) {
      ship.position.set(i * 23, index * 0.71 - 5, -index * 0.1)
      ship.scale.setScalar(0.013 + index * 0.001)
      const bank = i * 0.31
      ship.rotation.set(bank + 0.174, i * 1.7, -0.174 * i)
      ship.updateMatrixWorld()
      function pose() {
        seat.apply(camera, ship, bank, width, height, shift)
        camera.updateMatrixWorld()
        ship.worldToLocal(local.copy(camera.position))
        if (eye.lengthSq() === 0) eye.copy(local)
        assert(eye.distanceTo(local) < 1e-9)
        assert(eye.y > 0 && Number.isFinite(eye.y))
        camera.getWorldDirection(bow)
        assert(bow.distanceTo(seat.axis) < 1e-10)
        projected.copy(camera.position).add(bow).project(camera)
        const error = Math.hypot(
          ((projected.x + 1) * width) / 2 - seat.x,
          ((1 - projected.y) * height) / 2 - seat.y,
        )
        worst = Math.max(error, worst)
        assert(error < 1e-6)
        assert.equal(seat.x, width / 2)
        assert.equal(seat.y, height / 2 + shift)
        assert(camera.fov > 10 && camera.fov < 112)
        poses++
      }
      seat.home()
      pose()
      assert(bow.distanceTo(new T.Vector3(1, 0, 0).applyQuaternion(ship.quaternion)) < 1e-10)
      const straight = camera.fov
      around.copy(camera.quaternion)
      seat.drag(800, -520)
      seat.zoom(9)
      pose()
      assert.equal(seat.power, 3)
      assert(camera.fov < straight)
      assert(around.clone().multiply(seat.head).angleTo(camera.quaternion) < 1e-6)
      seat.drag(-1800, 2700)
      seat.zoom(0.03)
      pose()
      assert.equal(seat.power, 0.8)
      assert(camera.fov > straight)
      seat.home()
      pose()
      assert.equal(straight, camera.fov)
      assert(around.angleTo(camera.quaternion) < 1e-6)
    }
  }
}

const self = {
  class: 0,
  shield: 9999,
  maxShield: 10000,
  hull: 5100,
  maxHull: 11200,
  breach: 2,
  energy: 25,
  cargo: 45,
  speed: 173,
  maxSpeed: 244,
  action: 'idle',
}
const s = { id: 3, me: { id: 3 }, self, entities: [] }
assert(atHelm(s))
for (const action of ['align', 'spool', 'cross', 'slip', 'standby', 'jump', 'receive', 'dock', 'castoff'])
  assert(!atHelm({ ...s, self: { ...self, action } }))
for (const key of ['gunPost', 'lightDesk', 'quay', 'rangeDial', 'wayGlass', 'finder'])
  assert(!atHelm({ ...s, [key]: { active: () => true } }))
assert(!atHelm({ ...s, self: { ...self, docked: 1 } }))
assert(!atHelm({ ...s, tactical: true }))

const meter = new Map()
const dots = []
const scratch = {
  beginPath() {},
  moveTo() {},
  lineTo() {},
  rect() {},
  clip() {},
  save() {},
  transform() {},
  restore() {},
  arc() {},
  stroke() {},
  fillRect(x, y, w, h) {
    if (w === 5 && h === 5) dots.push([x + 2, y + 2])
  },
  fillText(value, x, y) {
    assert.doesNotMatch(value, /NaN|Infinity|undefined/)
    meter.set(x + ',' + y, value)
  },
}
const actors = new Map()
const read = (x, y) => meter.get(x + ',' + y)
function draw() {
  meter.clear()
  dots.length = 0
  bridgeDials(scratch, s, ship, actors)
  const c = condition(s)
  for (let i = 0; i < 3; i++) {
    assert.equal(+read(210, 75 + 52 * i), reserve(c.left[i], c.max[i]))
    assert.equal(+read(64 + 128 * i, 349), c.left[i])
  }
  assert.equal(+read(512, 139), self.speed)
  assert.equal(+read(210, 231), self.energy)
  assert.equal(+read(704, 349), self.cargo)
}
ship.position.set(0, 0, 0)
ship.rotation.set(0, Math.PI / 2, 0)
s.entities = [
  { id: 3, distance: 0 },
  { id: 1, distance: 12.8 },
  { id: 2, distance: 32 },
  { id: 4, distance: 4 },
]
function contact(id, x, z, visible = true) {
  actors.set(id, { obj: { position: new T.Vector3(x, 0, z), visible } })
}
contact(1, 12.8, 0)
contact(2, 0, -32)
contact(4, -4, 0, false)
draw()
assert.equal(read(210, 75), '99')
assert.equal(read(512, 56), '000°')
assert.equal(read(900, 238), '80 km')
assert.equal(dots.length, 2)
assert(dots[0][0] > 900 && dots[0][1] === 119)
assert(dots[1][0] === 900 && dots[1][1] < 119)
ship.rotation.y = 0
s.selected = 2
self.shield = 1
self.speed = 0
draw()
assert.equal(read(210, 75), '1')
assert.equal(read(512, 56), '090°')
assert.equal(read(900, 238), '32.0 km')
assert.equal(dots.length, 1)
assert(dots[0][0] === 900 && dots[0][1] < 119)
// Exercise the actual display triangles and touch rays without a GPU.
// Vary the fitted rack height and check the open desktop overview as well.
let glass
globalThis.document = { createElement: () => ({ getContext: () => scratch }) }
try {
  glass = bridgeGlass()
} finally {
  delete globalThis.document
}
const renderer = {
  clearDepth() {},
  render(scene, cam) {
    scene.updateMatrixWorld()
    cam.updateMatrixWorld()
  },
}
const seat = helmCamera(0)
const ray = new T.Raycaster()
let inspections = 0
for (const [w, h, top, bottom, edge] of [
  [844, 390, 96, 251, 422],
  [844, 390, 96, 223, 422],
  [667, 375, 96, 236, 333],
  [568, 320, 96, 173, 284],
  [568, 320, 96, 146, 284],
  [1024, 576, 56, 428, 238],
  [1024, 576, 56, 398, 238],
  [900, 620, 56, 445, 175],
  [900, 390, 56, 210, 175],
  [1512, 944, 0, 944, 423],
  [1512, 944, 0, 944, 730],
]) {
  const compact = h <= 620
  function view() {
    seat.room = compact ? { top, bottom, edge } : seat.reading() ? { edge } : undefined
    seat.apply(camera, ship, 0, w, h, 0)
    camera.updateMatrixWorld()
    ray.setFromCamera({ x: 0, y: 1 - (2 * seat.y) / h }, camera)
    assert(ray.ray.direction.distanceTo(seat.axis) < 1e-9)
    glass.draw(renderer, camera, seat, s, ship, actors, 1)
  }
  function clear(r) {
    assert(r.left >= w / 2 - edge && r.right <= w / 2 + edge)
    assert(r.top >= top && r.bottom <= bottom)
  }
  view()
  const ahead = seat.y
  const fov = camera.fov
  if (compact) assert(ahead < h / 2 && fov < 86)
  else assert.equal(ahead, h / 2)
  // The centre, port and starboard displays precede their duplicate strips.
  for (const i of [0, 1, 6]) {
    const r = seat.screens[i]
    clear(r)
    const hit = glass.hit(seat, (r.left + r.right) / w - 1, 1 - (r.top + r.bottom) / h, true)
    assert(hit?.panel)
    seat.inspect(hit.panel)
    view()
    assert(camera.fov < fov)
    clear(
      seat.screens.find((e) =>
        e.left < seat.x && e.right > seat.x && e.top < seat.y && e.bottom > seat.y),
    )
    assert.equal(glass.hit(seat, 0, 1 - (2 * seat.y) / h, true)?.panel, hit.panel)
    if (!compact) {
      assert.equal(seat.y, ahead)
      if (i === 0 && edge === 423) assert(seat.power < 3)
      else assert.equal(seat.power, 3)
      const sight = seat.axis.clone()
      seat.room = undefined
      seat.apply(camera, ship, 0, w, h, 0)
      assert.equal(seat.power, 3)
      assert(sight.distanceTo(seat.axis) < 1e-9)
    }
    seat.home()
    view()
    assert.equal(seat.y, ahead)
    assert.equal(camera.fov, fov)
    inspections++
  }
}
console.log('PASS bridge camera, instrument readings and contact bearings', {
  inspections,
  models: hullAxes.length,
  poses,
  worst,
})
