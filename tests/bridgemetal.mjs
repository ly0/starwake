// Verify the real packed cockpit with the same cameras used by orbit.js.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { flashBank } from '../web/battlelight.js'
import { bridgeGlass } from '../web/bridgeglass.js'
import { bridgePartsFrom, bridgeOcclusion } from '../web/bridgeinlay.js'
import { helmCamera } from '../web/spacehelm.js'
import { fromSeam } from './fieldseat.mjs'
import { game } from './harness.mjs'

const url = (kind) => new URL('../web/media/bridge' + kind + '.bin', import.meta.url)
const [data, light, surfaces] = await Promise.all(
  ['inlay', 'ambient', 'finish'].map(async (name) => new Uint8Array(await readFile(url(name))).buffer),
)
const [frame, lamps] = bridgePartsFrom(data)
const texture = await bridgeOcclusion(light)
const { first, count, base } = frame.userData.travel
assert(count > 500 && base.length === count * 3)
assert.deepEqual([texture.image.width, texture.image.height], [4096, 2048])
const tri = (frame.index.count + lamps.index.count) / 3
assert(tri > 80000 && tri < 125000)
for (const g of [frame, lamps]) {
  assert.equal(g.attributes.normal.count, g.attributes.position.count)
  assert.equal(g.attributes.circuit.count, g.attributes.position.count)
  assert(g.index.array.every((i) => i < g.attributes.position.count))
  assert(g.boundingSphere.radius < 3)
}
assert.throws(() => bridgePartsFrom(data.slice(0, -19)))
await assert.rejects(bridgeOcclusion(light.slice(0, -19)))
const eye = new T.PerspectiveCamera(),
  hull = new T.Group(),
  seat = helmCamera(0)
const sun = new T.DirectionalLight(0xffe5b9, 3.72)
sun.position.set(-1, 1.34, -2.3)
const state = {
  id: 1,
  self: {
    speed: 0,
    maxSpeed: 320,
    hull: 187,
    maxHull: 220,
    shield: 10,
    maxShield: 20,
    energy: 100,
    action: 'idle',
    cargo: 0,
  },
  entities: [],
}
const ctx = new Proxy({}, { get: () => () => {} })
const prevFetch = globalThis.fetch
globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
const cabin = bridgeGlass()
delete globalThis.document
let scene,
  deck,
  old,
  discarded = 0
const testGPU = {
  isWebGLRenderer: true,
  clearDepth() {},
  render(target, camera) {
    scene = target
    deck = camera
    scene.updateMatrixWorld()
    deck.updateMatrixWorld()
  },
}
let t = 0
function draw(width = 1512, height = 984) {
  seat.apply(eye, hull, 0.18, width, height, 0)
  eye.updateMatrixWorld()
  cabin.draw(testGPU, eye, seat, state, hull, new Map(), ++t, sun)
}
const fetches = []
globalThis.fetch = async (path) => {
  fetches.push(path.href)
  return new Response(
    path.href === url('inlay').href ? data : path.href === url('finish').href ? surfaces : light,
  )
}
try {
  draw()
  old = scene.children.slice(0, 3)
  for (const { geometry, material } of old.slice(0, 2))
    for (const item of [geometry, material]) item.addEventListener('dispose', () => discarded++)
  for (let tries = 0; tries < 50 && discarded < 4; tries++)
    await new Promise((resolve) => setTimeout(resolve, 10))
  draw()
} finally {
  globalThis.fetch = prevFetch
}
assert.equal(discarded, 4)
assert.deepEqual(fetches, [url('inlay').href, url('finish').href, url('ambient').href])
assert.deepEqual(
  scene.children.filter((i) => i.isMesh),
  old,
)
const [body, bulbs, panel] = old
assert.equal(body.name, 'Bridge castings')
assert(panel.material.map.isCanvasTexture)
const prepare = (mesh) => {
  const program = { vertexShader: '', fragmentShader: '', uniforms: {} }
  mesh.material.onBeforeCompile(program)
  return program.uniforms
}
const lights = prepare(body)
const status = prepare(bulbs)
// Keep the same cabin, material and exterior rig while looking away, then
// aim the hull. Even a lamp outside the current frustum can light the deck.
const outdoor = new T.Scene()
const battery = flashBank(outdoor)
const lit = (at, fire, enabled = true) => {
  cabin.collect(outdoor, eye, seat.head)
  battery.start(enabled ? eye : null)
  fire()
  battery.finish(at, 1)
  return lights.portCount.value
}
const blank = () => {}
const lamp = new T.Vector3(-4, 0.4, -1)
const pulse = () => battery.lamp(lamp, null, 0xff6600, 0.8, 2)
eye.position.set(0, 0, 0)
eye.quaternion.identity()
eye.updateMatrixWorld()
assert.equal(lit(1, pulse), 1)
const axis = new T.Vector3().fromArray(lights.portAxis.value)
assert(axis.distanceTo(lamp.clone().normalize()) < 1e-5)
const red = lights.portPower.value[0]
assert(red > lights.portPower.value[1] && !lights.portPower.value[2])
seat.drag(-220, 70)
eye.quaternion.copy(seat.head)
eye.updateMatrixWorld()
assert.equal(lit(2, pulse), 1)
assert(axis.distanceTo(new T.Vector3().fromArray(lights.portAxis.value)) < 1e-5)
assert.equal(lights.portPower.value[0], red)
assert.equal(lit(2.06, blank), 1)
assert(lights.portPower.value[0] < red)
assert.equal(lit(2.07, pulse, false), 0)
assert.equal(lit(2.08, blank), 0)
seat.home()
eye.quaternion.identity()
eye.updateMatrixWorld()
const from = new T.Vector3(-25, 0, -2)
const along = new T.Vector3(1, 0, 0)
const sweep = (d) => () => battery.beam(from, along, d, 0x1988ff, 1.8, 2)
assert.equal(lit(3, sweep(0)), 0)
assert.equal(lit(4, sweep(12)), 1)
const distant = lights.portPower.value[2]
assert(lights.portAxis.value[0] < -0.9)
assert.equal(lit(5, sweep(50)), 1)
assert(lights.portAxis.value[2] < -0.99 && lights.portPower.value[2] > 8 * distant)
assert.equal(
  lit(6, () => battery.lamp(new T.Vector3(0, 0, 1), null, 0xffffff, 5, 5)),
  0,
)
assert.equal(
  lit(7, () => {
    for (let i = -300; i <= 300; i++) battery.lamp(new T.Vector3(i / 60, 0, -2), null, 0xffddaa, 1, 9)
  }),
  3,
)
assert(lights.portPower.value.every((v) => v >= 0 && v <= 6.4))
assert.equal(lit(8, blank), 0)
assert(!('portCount' in status))
draw()
console.log('PASS bridge light, moving beam, occlusion, budget, head rotation and quiet mode')

const solar = lights.solar.value.clone()
const y = () => body.geometry.attributes.position.getY(first)
const z = () => body.geometry.attributes.position.getZ(first)
const start = [y(), z()]
seat.drag(-250, -111)
draw()
assert(solar.distanceTo(lights.solar.value) < 1e-6)
hull.rotation.y += 0.93
draw()
assert(solar.distanceTo(lights.solar.value) > 0.3)
assert(status.engine.value < 0.2 && !status.warning.value)
Object.assign(state.self, { action: 'cruise', speed: 317, target: 100, boost: 2, energy: 16 })
draw()
assert.equal(status.engine.value, 1)
assert.equal(status.warning.value, 1)
assert(Math.abs(Math.hypot(y() - start[0], z() - start[1]) - 0.165) < 1e-6)
// A stop command should return the lever even while the hull is coasting.
state.self.action = 'idle'
draw()
assert.deepEqual([y(), z()], start)
seat.home()
let hits = 0
for (const [w, h] of [
  [1512, 984],
  [844, 390],
  [390, 844],
]) {
  draw(w, h)
  const parent = []
  const position = panel.geometry.attributes.position
  for (let f = 0; f < 11; f++) {
    const v = (i) => new T.Vector3().fromBufferAttribute(position, 6 * f + i)
    for (const fx of [0.04, 0.5, 0.96])
      for (const fy of [0.06, 0.5, 0.94]) {
        const p = v(0)
          .addScaledVector(v(5).sub(v(0)), fx)
          .addScaledVector(v(1).sub(v(0)), fy)
          .project(deck)
        if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1) continue
        const panel = cabin.hit(seat, p.x, p.y, w < 900)?.panel
        assert(panel, 'Obstructed display ' + [w, f, fx, fy])
        const group = f === 0 ? 0 : f < 6 ? 1 : 2
        parent[group] ??= panel
        assert.equal(panel, parent[group])
        hits++
      }
  }
  assert.equal(cabin.hit(seat, 0, 0, false), undefined)
  if (w === 1512) assert.equal(new Set(parent).size, 3)
}
assert(hits >= 190)
console.log('Bridge geometry, eye rays, lamp circuits and throttle', tri, hits)

// A truncated mesh must leave all three low-detail batches live. If the
// mesh loads, retry the light field separately without rebuilding the deck.
await game(
  async (pilot, errors) => {
    for (const damage of [false, true]) {
      const { p, wait, snapshot } = await pilot(1512, 984, damage ? 1 : 0)
      const pulls = { inlay: 0, ambient: 0, finish: 0 }
      await p.route('**/media/bridge*.bin', async (route) => {
        const name = /bridge(inlay|ambient|finish)\.bin$/.exec(route.request().url())[1]
        pulls[name]++
        if (damage || pulls[name] === 1)
          return route.fulfill({
            body: Buffer.from((name === 'inlay' ? data : name === 'finish' ? surfaces : light).slice(0, 57)),
            contentType: 'application/octet-stream',
          })
        await route.continue()
      })
      await p.evaluate(async () => {
        const T = await import('three')
        const before = T.Scene.prototype.onBeforeRender
        const probe = (window.watchBridge = { frames: 0, coarse: 0 })
        let first
        T.Scene.prototype.onBeforeRender = function (renderer, scene, cam, ...args) {
          if (this.name === 'Flight bridge') {
            if (first && first !== this) throw Error('Changed bridge')
            first = this
            const batches = scene.children.filter((o) => o.isMesh)
            if (batches.length !== 3 || !batches[2].material.map?.isCanvasTexture)
              throw Error('Lost live instruments')
            probe.frames++
            probe.fov = cam.fov
            const mesh = batches[0]
            if (mesh.name !== 'Bridge castings') probe.coarse++
            else {
              probe.detail = mesh.geometry.index.count / 3
              const installed = renderer.properties.get(mesh.material).uniforms
              if (installed) {
                probe.ao = installed.cabinAmbient.value.image.width
                probe.finish = installed.finishAtlas.value.image.width
                probe.light = installed.solar.value.toArray()
              }
            }
          }
          return before.call(this, renderer, scene, cam, ...args)
        }
      })
      const button = p.locator('.viewtools [data-act=helmSeat]')
      await wait(() => messages.self?.action === 'idle')
      await p.keyboard.press('0')
      await wait(() => watchBridge.coarse > 1)
      if (damage) {
        for (let attempt = 0; attempt < 70 && (pulls.inlay < 3 || pulls.finish < 3); attempt++)
          await p.waitForTimeout(100)
        assert.deepEqual(pulls, { inlay: 3, ambient: 0, finish: 3 })
        const before = await p.evaluate(() => watchBridge.frames)
        await wait((f) => watchBridge.frames > f + 4, before)
        assert.equal(await p.evaluate(() => watchBridge.detail), undefined)
      } else {
        await wait(() => watchBridge.ao === 4096 && watchBridge.finish === 256)
        assert.equal(await p.evaluate(() => watchBridge.detail), frame.index.count / 3)
        assert.deepEqual(pulls, { inlay: 2, ambient: 2, finish: 2 })
      }
      await snapshot(damage ? 'helm-fallback' : 'helm-fitted')
      await p.keyboard.press('h')
      await wait(() => document.body.classList.contains('cinema'))
      await p.mouse.click(756, 746)
      await wait(() => watchBridge.fov < 30)
      await snapshot(damage ? 'fallback-panel' : 'helm-panel')
      await p.keyboard.press('Home')
      await wait(() => watchBridge.fov > 50)
      await p.keyboard.press('0')
      await wait(() => document.querySelector('[data-act=helmSeat]').getAttribute('aria-pressed') === 'false')
      assert.equal(await button.getAttribute('aria-pressed'), 'false')
      await p.close()
    }
    assert.deepEqual(errors, [])
    console.log('PASS orbital cockpit, live glass, partial retries and full fallback')
  },
  { states: [fromSeam(2.65, -8.2), fromSeam(8.65, -7.2, 4)] },
)
