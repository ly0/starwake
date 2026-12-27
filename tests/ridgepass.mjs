import assert from 'node:assert/strict'
import * as T from 'three'
import { ridgePass } from '../web/hillshade.js'

const map = new T.WebGLRenderTarget(64, 64)
const eye = new T.Camera()
const terrain = new T.Scene()
const shared = { worldR: { value: 635000 }, clipCenter: { value: new T.Vector2(0, 3) } }
const transform = new T.Matrix4()
const names = ['position', 'parentPosition', 'parentVector']
function replace(geom) {
  const buffer = new T.InterleavedBuffer(new Float32Array(168), 21)
  for (const [k, name] of names.entries())
    geom.setAttribute(name, new T.InterleavedBufferAttribute(buffer, k === 2 ? 4 : 3, [0, 10, 17][k]))
  return buffer
}
for (let i = 0; i < 8; i++) {
  const geometry = new T.BufferGeometry()
  replace(geometry)
  geometry.setIndex([0, 1, 2, 2, 1, 3])
  geometry.setDrawRange(0, 6)
  terrain.add(new T.Mesh(geometry))
}
const prior = {}
function fake() {
  let current = prior
  const domElement = new T.EventDispatcher()
  return {
    domElement,
    getRenderTarget: () => current,
    getActiveCubeFace: () => 2,
    getActiveMipmapLevel: () => 3,
    setRenderTarget(t, face, mip) {
      if (t === prior) {
        assert.equal(face, 2)
        assert.equal(mip, 3)
      } else assert.ok(t === map)
      current = t
    },
    clear(...args) {
      assert.ok(current === map)
      assert.deepEqual(args, [false, true, false])
      clears++
    },
  }
}
let clears = 0,
  draws = 0,
  reject = false,
  checks = 0
const old = fake()
let gl = old
const depth = ridgePass(map, terrain, eye, shared, (renderer, scene, camera, ground) => {
  assert.ok(renderer === gl && scene === terrain && camera === eye && ground === transform)
  assert.ok(gl.getRenderTarget() === map)
  draws++
  if (reject) throw Error('draw interrupted')
})
function test(dirty) {
  const start = draws
  depth.draw(gl, transform)
  assert.equal(draws, start + Number(dirty))
  assert.equal(clears, draws)
  assert.ok(gl.getRenderTarget() === prior)
  depth.draw(gl, transform)
  assert.equal(draws, start + Number(dirty))
  assert.equal(clears, draws)
  checks++
}
test(true)
for (let i = 0; i < 16; i++) {
  transform.elements[i] = 1
  depth.draw(gl, transform)
  transform.elements[i] = 1 + 1e-9
  test(false)
  transform.elements[i] = 1 + 1e-6
  test(true)
}
for (const { geometry: g } of terrain.children) {
  for (const name of names) {
    g.attributes[name].needsUpdate = true
    test(true)
  }
  replace(g)
  test(true)
  replace(g)
  test(true)
  g.index.needsUpdate = true
  test(true)
  g.setIndex([0, 2, 3, 0, 1, 2])
  test(true)
  g.setIndex([0, 3, 2, 0, 2, 1])
  test(true)
  g.setDrawRange(0, 0)
  test(true)
  g.setDrawRange(0, 3)
  test(true)
  g.setDrawRange(3, 3)
  test(true)
  g.setIndex(null)
  test(true)
}
for (const mesh of terrain.children) {
  mesh.visible = false
  test(true)
  mesh.visible = true
  test(true)
}
shared.clipCenter.value.x++
test(true)
shared.clipCenter.value.y--
test(true)
shared.worldR.value++
test(true)
depth.forget()
test(true)
map.dispose()
test(true)
gl = fake()
test(true)
old.domElement.dispatchEvent({ type: 'webglcontextrestored' })
test(false)
for (const type of ['webglcontextlost', 'webglcontextrestored']) {
  gl.domElement.dispatchEvent({ type })
  test(true)
}
// The old image was cleared, even if the draw did not finish. Returning
// immediately to the last successful pose must redraw that pose as well.
reject = true
shared.clipCenter.value.x++
assert.throws(() => depth.draw(gl, transform), /draw interrupted/)
assert.ok(gl.getRenderTarget() === prior)
reject = false
shared.clipCenter.value.x--
test(true)
depth.dispose()
for (const renderer of [old, gl])
  for (const type of ['webglcontextlost', 'webglcontextrestored'])
    assert.equal(renderer.domElement._listeners[type].length, 0)
assert.equal(map._listeners.dispose.length, 0)
console.log({ checks, draws, clears })
