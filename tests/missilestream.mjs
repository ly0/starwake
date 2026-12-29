// Real launch records own the flight. Corrections can bend the live
// head but cannot rewrite the already photographed wake, add a warhead,
// or cue an explosion when the source simply disappears.
import assert from 'node:assert/strict'
import * as T from 'three'
import { fleetCamera } from '../web/fleetview.js'
import { broadside } from '../web/broadside.js'

const scene = new T.Scene()
const guns = broadside(scene)
const cam = new T.PerspectiveCamera(47, 1.8, 0.003, 410)
const start = new T.Vector3(-30, 0.4, -11)
const end = new T.Vector3(31, 2.5, -7)
const head = new T.Vector3()
const signal = (seq = 1) => ({ seq, ship: 'carrier', mark: 'frigate', start: 90 + seq, end: 111 + seq })
const draw = (time, paint = () => {}, sector = 'first', eye = cam) => {
  guns.start(eye, time, sector)
  paint()
  guns.finish(time)
}
const part = (name) => scene.getObjectByName(name)
const visible = () =>
  scene.children
    .filter((o) => o.visible)
    .map((o) => o.name)
    .sort()
const trail = () => part('Torpedo exhaust').geometry
const bodies = () => part('Rocket bodies')
const round = (k, fraction, to = end, rise = null) =>
  guns.torpedo(signal(k), start, to, fraction, true, head, rise)
const check = (a, b) => assert(a.distanceTo(b) < 0.00005, JSON.stringify({ a, b }))

draw(14.5, () => round(1, 0.16))
assert.equal(bodies().count, 1)
const transform = new T.Matrix4()
bodies().getMatrixAt(0, transform)
check(new T.Vector3().setFromMatrixPosition(transform), head)
const pos = trail().getAttribute('position')
const heat = trail().getAttribute('exhaust')
const at = (i) => new T.Vector3().fromBufferAttribute(pos, i)
const first = Array.from({ length: 17 }, (_, i) => at(i))
const before = head.clone()
const guide = guns.cameraPass([0, 10, 0], 14.5)
assert(guide)
const from = 14.5 - 0.16 * 4.2
check(guide(new T.Vector3(), 14.5), before)
check(guide(new T.Vector3(), from), start)
check(guide(new T.Vector3(), from + 4.3), end)
assert.equal(guns.cameraPass([52, 10, 0], 14.5), undefined)
const mark = end.clone().add(new T.Vector3(0, 1.2, -2))
draw(15.07, () => round(1, 0.31, mark))
for (let i = 0; i < first.length; i++) check(first[i], at(i))
assert(heat.getZ(0) > 0.85)
assert.equal(heat.getZ((trail().drawRange.count / 6) * 2), 0)
assert(head.distanceTo(before) > 4)
draw(15.2)
assert.deepEqual(visible(), ['Torpedo exhaust'])
assert.equal(bodies().count, 0)
assert.equal(guns.cameraPass([0, 10, 0], 15.2), undefined)
draw(16.15)
assert.deepEqual(visible(), [])

// A cut once per camera ride. Date the solution to the latest render,
// including the gap between 30 and 144 Hz. A paused tab cannot supply it.
globalThis.document = { body: { classList: { contains: (k) => k === 'cinema' } } }
const centre = [0, 10, 0]
const actors = new Map()
const ship = new T.Group()
const look = new T.Vector3()
const home = { scene: { armada: { centre, flags: [] } }, self: {} }
let requests = 0
const follow = (...args) => {
  requests++
  return guns.cameraPass(...args)
}
function direct(fps, width = 1600, quiet = false) {
  const label = { dataset: {} }
  const camera = fleetCamera(label, { matches: quiet }, null, follow)
  let result
  const dt = 1 / fps
  draw(14.55 - dt, () => round(1, (14.55 - dt - 14.03) / 4.2))
  for (let step = 0; step < 3; step++) {
    const now = 14.55 + dt * step
    home.received = now
    home.scene.armada.tick = now * 5 + 1
    const shot = camera(home, actors, ship, look, width, 900, now, true, false, width * 0.5, 450)
    assert.equal(label.dataset.armada, quiet ? 'wide' : 'shot-4')
    if (!step) result = look.clone()
    assert(Number.isFinite(shot.range) && shot.range > 0.1)
  }
  return result
}
const near = direct(30)
check(near, direct(144))
assert.equal(requests, 2)
assert(near.distanceTo(direct(60, 400)) > 1)
assert(near.distanceTo(direct(60, 1600, true)) > 1)
assert.equal(requests, 2)
assert(!guns.cameraPass(centre, 14.9, 15.7))

// One public missile per rack tick. No synthetic projectiles to fill
// a missing tick. The flight paths fan out and converge.
const salvo = [1, 2, 4, 5]
const atPhase = (age) =>
  salvo.map((k) => {
    round(k, age)
    return head.clone()
  })
draw(18, () => {
  for (const point of atPhase(0)) check(point, start)
})
draw(19.14, () => {
  const wave = atPhase(0.47)
  assert(wave[0].distanceTo(wave[3]) > 1)
  const middle = start.clone().lerp(end, 0.47)
  assert(wave.every((p) => p.distanceTo(middle) > 4))
})
assert.equal(bodies().count, salvo.length)
draw(22, () => {
  for (const point of atPhase(1)) check(point, end)
})
assert(!part('Impact jets'))
draw(22.01, () => {}, 'second')
assert.deepEqual(visible(), [])
draw(22.3, () => {
  round(1, 0.5, end, 1.15)
  const point = start.clone().lerp(end, 0.5)
  point.y += 1.15
  check(head, point)
})
assert(!guns.cameraPass([0, 10, 0], 22.3))
draw(22.31, undefined, 'first', null)
assert.deepEqual(visible(), [])
check(guide(new T.Vector3(), 14.5), before)
draw(23, () => round(1, 0.22))
draw(21)
assert.deepEqual(visible(), [])

const fire = (effect) => guns.fire({ effect, seq: 123 }, start, end, 1.33, 0x579dff, 0.1, 0.18)
draw(24, () => fire('pulse'))
assert.equal(part('Pulse train').geometry.instanceCount, 3)
assert(!part('Incandescent fragments')?.visible)
draw(24.1, () => fire('shard'))
assert.equal(part('Incandescent fragments').geometry.instanceCount, 7)
assert(!part('Pulse train').visible)
const n = new T.Vector3(-1, 0.23, 0.04).normalize()
const contact = (effect, age, shield) => {
  guns.hit({ effect, seq: 52, amount: 45 }, end, n, 1.25, 0x71b4ff, age, shield)
}
draw(24.2, () => contact('tide', 0.15, true))
assert(part('Flashover').visible && part('Impact jets').visible)
draw(24.3, () => contact('tide', 0.15, false))
assert(!part('Flashover').visible && part('Impact jets').visible)
draw(24.4, () => contact('pulse', 0.15, true))
assert(part('Flashover').visible && !part('Impact jets').visible)
draw(24.9, () => contact('tide', 0.7, true))
assert.deepEqual(visible(), [])
console.log(
  'PASS guided salvo, course correction, motor cut, independent trails, charge packets, inert fragments and confirmed impacts',
)
