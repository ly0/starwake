// Use the actual skinned suit and its linked shader. Suppress one
// material channel at a time without changing the lighting or animation.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { surfaceKit } from './surfacekit.mjs'

await game(
  async (pilot, errors) => {
    const { p: live } = await pilot(800, 648, 0)
    const p = await surfaceKit(live, errors)
    const r = await p.evaluate(measure)
    console.log('Crew materials', r)
    assert.equal(r.gl, 0)
    assert.deepEqual(r.size, [256, 256, 3])
    assert.ok(r.steel > 500 && r.leather > 120 && r.slopes > 600)
    assert.ok(r.roughness > 100 && r.scratches > 150)
    assert.equal(r.mineral, 0)
    assert.equal(r.drift, 0)
    assert.equal(r.releases, 1)
    assert.equal(r.maps, 0)
    assert.deepEqual(errors, [])
    console.log('PASS skinned metal, hide, wear masks, normals, roughness and release')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function measure() {
  const T = await import('three')
  const { suitMesh, marshal } = await import('./marshal.js')
  const rig = marshal(await suitMesh(), 1)
  const material = rig.mesh.material
  const compile = material.onBeforeCompile
  let bank
  material.onBeforeCompile = (s) => {
    compile(s)
    bank = s.uniforms.swFinishMap
  }
  const gl = new T.WebGLRenderer()
  const w = 520,
    h = 860
  const scene = new T.Scene()
  const target = new T.WebGLRenderTarget(w, h)
  gl.setRenderTarget(target)
  const light = new T.DirectionalLight(0xffecdb, 3.6)
  light.position.set(7, 13, -16)
  scene.add(light, rig.mesh, new T.HemisphereLight(0xe0efff, 0x665033, 1.55))
  const cam = new T.PerspectiveCamera(34, w / h, 0.02, 20)
  cam.position.set(1.37, 1.27, -2.98)
  cam.lookAt(0, 0.94, 0)
  function frame() {
    const pixels = new Uint8Array(w * h * 4)
    gl.render(scene, cam)
    gl.readRenderTargetPixels(target, 0, 0, w, h, pixels)
    return pixels
  }
  // Establish the same renderer state, including any built-in lookup
  // textures used by a standard material, before drawing the first suit.
  const warm = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())
  scene.add(warm)
  rig.mesh.visible = false
  frame()
  scene.remove(warm)
  warm.material.dispose()
  warm.geometry.dispose()
  const baseline = gl.info.memory.textures
  rig.mesh.visible = true
  const reference = frame()
  function changes() {
    const pixels = frame()
    let count = 0
    for (let i = 0; i < pixels.length; i += 4) {
      let sum = 0
      for (let k = 0; k < 3; k++) sum += Math.abs(pixels[i + k] - reference[i + k])
      if (sum > 3) count++
    }
    return count
  }
  const original = bank.value
  let releases = 0
  original.addEventListener('dispose', () => releases++)
  const { width, height, depth, data } = original.image
  function neutral(layer, channels) {
    const bytes = data.slice()
    const tile = 4 * width * height
    for (let j = 0; j < depth; j++) {
      if (layer >= 0 && layer !== j) continue
      for (let i = j * tile; i < (j + 1) * tile; i += 4) {
        for (const c of channels) bytes[i + c] = c === 3 ? 0 : 128
      }
    }
    // Cloning a texture alone shares its source. Keep every trial isolated.
    const test = original.clone()
    test.source = new T.Source({ width, height, depth, data: bytes })
    test.needsUpdate = true
    bank.value = test
    const count = changes()
    bank.value = original
    test.dispose()
    return count
  }
  const all = [0, 1, 2, 3]
  const result = {
    size: [width, height, depth],
    steel: neutral(0, all),
    mineral: neutral(1, all),
    leather: neutral(2, all),
    slopes: neutral(-1, [0, 1]),
    roughness: neutral(-1, [2]),
    scratches: neutral(-1, [3]),
  }
  rig.head.rotation.y = 0.92
  frame()
  rig.head.rotation.y = 0
  result.drift = changes()
  rig.dispose()
  rig.mesh.geometry.dispose()
  result.releases = releases
  result.maps = gl.info.memory.textures - baseline
  target.dispose()
  result.gl = gl.getContext().getError()
  gl.dispose()
  return result
}
