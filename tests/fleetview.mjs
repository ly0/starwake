// Check the framing against the same hull envelope used by the flight view.
import assert from 'node:assert/strict'
import * as T from 'three'
import { fleetCamera } from '../web/fleetview.js'
import { hullAxes } from '../web/hullaxes.js'
import { fragmentMotion } from '../web/rupture.js'

let cinema = true
globalThis.document = { body: { classList: { contains: (key) => key === 'cinema' && cinema } } }
const hull = new T.Group()
hull.scale.setScalar(0.388)
const actors = new Map([['escort', { obj: hull }]])
const q = { centre: [5, 2, 3], flags: ['home', 'away'], escort: 'escort' }
const state = { scene: { armada: q }, self: {} }
const reduced = { matches: false }
const canvas = { dataset: {} }
const aim = new T.Vector3()
const view = fleetCamera(canvas, reduced)
const draw = (t, ratio = 16 / 9, available = true, adjusted = false) => {
  state.received = t
  q.tick = t * 5 + 1
  return view(state, actors, hull, aim, ratio * 900, 900, t, available, adjusted, 800, 450)
}
const test = (shot) => assert.equal(canvas.dataset.armada, shot)
const point = new T.Vector3()
const axes = hullAxes[56]
const transform = new T.Matrix4()

for (const ratio of [2.4, 16 / 9, 4 / 3, 1, 9 / 16, 0.36]) {
  const camera = new T.PerspectiveCamera(55, ratio, 0.003, 420)
  draw(0, ratio, false)
  state.followEscort = true
  for (let k = 1; k < 820; k++) {
    const t = k * 0.1
    hull.position.set(5 + Math.cos(t), 3, -2 + Math.sin(t))
    hull.rotation.set(0.16 - 0.12 * Math.cos(t), -0.52 * t, 0.44 * Math.sin(t * 0.52), 'YZX')
    hull.updateMatrixWorld()
    const { yaw, pitch, range, fov, roll } = draw(t, ratio)
    test('pursuit')
    const c = Math.cos(pitch)
    camera.position.set(Math.sin(yaw) * c, -Math.sin(pitch), -Math.cos(yaw) * c)
    camera.position.multiplyScalar(-range).add(aim)
    camera.lookAt(aim)
    camera.rotateZ(roll)
    camera.fov = fov
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    transform.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(hull.matrixWorld)
    for (let i = 0; i < axes.length; i += 3) {
      point.fromArray(axes, i).multiplyScalar(1e-8).applyMatrix4(transform)
      assert(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z)) < 1)
    }
  }
}

// Follow the actual receipt, including a delayed ignition and a speed
// above the shader's drift limit. At the end, rejoin the live battle.
const loss = { victim: q.escort, center: [5, 3, -2], motion: [2, 3, -1], size: 0.388, ignite: 82.3, duration: 2.4 }
state.ruptures = [loss]
hull.visible = false
draw(82)
test('pursuit-loss')
const start = aim.clone()
draw(82.2)
assert(aim.equals(start))
draw(84.5)
test('pursuit-loss')
const drift = fragmentMotion(point, loss)
assert(Math.abs(drift.length() - 3) < 1e-6)
assert(aim.clone().sub(new T.Vector3().fromArray(loss.center)).normalize().dot(drift.normalize()) > 0.99)
draw(85)
test('shot-14')
assert(!state.followEscort)
state.followEscort = true
state.ruptures = []
draw(85.1)
test('shot-14')
assert(!state.followEscort)

hull.visible = true
for (const stop of ['steady', 'saver', 'helm', 'manual', 'bridge', 'outcome', 'leave']) {
  state.followEscort = true
  draw(85.3)
  test('pursuit')
  reduced.matches = stop === 'steady'
  state.saver = stop === 'saver'
  cinema = stop !== 'bridge'
  q.result = stop === 'outcome' ? 'held' : ''
  if (stop === 'leave') delete state.scene.armada
  draw(85.4, 16 / 9, stop !== 'helm', stop === 'manual')
  assert(!state.followEscort)
  test(!cinema ? 'bridge' : reduced.matches || state.saver ? 'wide' : q.result ? 'aftermath' : undefined)
  reduced.matches = state.saver = false
  q.result = ''
  cinema = true
}
delete globalThis.document
console.log('PASS live cruiser, six apertures, delayed rupture, drift and camera release')
