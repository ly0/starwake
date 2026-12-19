import assert from 'node:assert/strict'
import * as T from 'three'
import { angularFrame } from '../web/keelshade.js'
import { game } from './harness.mjs'

// The basis must remain continuous through a pole, where a fixed world up
// vector becomes parallel to the beam.
let last
for (let k = 0; k <= 720; k++) {
  const rad = (k * Math.PI) / 360
  const n = new T.Vector3(Math.cos(rad), Math.sin(rad), 0)
  const { right, basis } = angularFrame(n, last)
  assert(Math.abs(basis.determinant() - 1) < 1e-8 && Math.abs(n.dot(right)) < 1e-8)
  if (last) assert(last.dot(right) > 0.99)
  last = right
}

await game(async (pilot, errors) => {
  const { p } = await pilot(1080, 740)
  const values = await p.evaluate(async () => {
    const T = await import('three')
    const { reliefPass } = await import('/keelshade.js')
    const r = new T.WebGLRenderer({ antialias: false })
    r.setSize(384, 384)
    const lamp = new T.DirectionalLight(0xffffff, 3.4)
    const scene = new T.Scene()
    const root = new T.Group()
    const cam = new T.OrthographicCamera(-2, 2, 2, -2, 0.01, 20)
    cam.up.set(0, 0, -1)
    cam.position.set(0, 5, 0)
    cam.lookAt(0, 0, 0)
    lamp.position.set(1, 1, 0)
    const mat = new T.MeshStandardMaterial({ color: 0xddddee, roughness: 1 })
    const plane = new T.Mesh(new T.PlaneGeometry(4, 4), mat)
    plane.rotation.x = -Math.PI / 2
    const spar = new T.Mesh(new T.BoxGeometry(0.5, 0.16, 2), mat)
    spar.position.y = 1
    const small = new T.Mesh(new T.BoxGeometry(0.09, 0.13, 0.09), new T.MeshBasicMaterial({ color: 0x55eaff }))
    small.position.set(-1, 0.125, 0)
    // The first directional light is deliberately a dark fill, which
    // must not become the shadow source instead of the second light.
    scene.add(new T.DirectionalLight(0xffffff, 0.01), new T.AmbientLight(0xffffff, 0.16), lamp, root)
    root.add(plane, spar, small)
    const pass = reliefPass(r)
    const rows = []
    root.userData.modelState = 'pending'
    pass.coat(scene, cam, lamp, root)
    if (pass.stats().active || pass.stats().writes || plane.material !== mat) throw Error('loading mesh')
    pass.release()
    root.userData.modelState = 'ready'
    function frame() {
      pass.coat(scene, cam, lamp, root)
      let entry
      try {
        r.render(scene, cam)
        const gl = r.getContext()
        const pixel = (x, y = 226) => {
          const px = new Uint8Array(4)
          gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px)
          return [...px]
        }
        entry = { ...pass.stats(), left: pixel(96)[0], right: pixel(288)[0], window: pixel(96, 192) }
        rows.push(entry)
      } finally {
        pass.release()
      }
      if (plane.material !== mat || spar.material !== mat || pass.stats().active) throw Error('material leaked')
    }
    frame()
    frame()
    cam.position.z = 0.055
    cam.lookAt(0, 0, 0)
    frame()
    lamp.position.x = -1
    frame()
    spar.position.x = -1
    frame()
    spar.visible = false
    frame()
    // Mirror the starter ship fitting its detailed surfaces to the
    // existing material after a frame has already used the old one.
    const tex = new T.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1)
    tex.needsUpdate = true
    mat.normalMap = tex
    mat.needsUpdate = true
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        'outgoingLight *= texture2D(normalMap, vec2(0.5)).b;\n#include <opaque_fragment>',
      )
    }
    pass.coat(scene, cam, lamp, root)
    if (plane.material === mat || plane.material.normalMap !== tex || pass.stats().pigments !== 1)
      throw Error('stale material')
    r.render(scene, cam)
    pass.release()
    if (plane.material !== mat) throw Error('restore after texture change')
    // Reassign the same depth proxy between a rigid surface and two ships
    // with different numbers of doors. An in-place slide must invalidate
    // cached depth, while a still frame must leave it alone.
    const writes = pass.stats().writes
    const checkDepth = (change) => {
      pass.coat(scene, cam, lamp, root)
      r.render(scene, cam)
      pass.release()
      if (pass.stats().writes !== writes + change) throw Error('door depth ' + change)
    }
    for (const n of [4, 5]) {
      const g = spar.geometry.clone()
      g.morphTargetsRelative = true
      g.morphAttributes.position = Array.from({ length: n }, () => {
        const a = new T.Float32BufferAttribute(new Float32Array(3 * g.attributes.position.count), 3)
        for (let j = 0; j < a.count; j++) a.setXYZ(j, -1, 0, 0)
        return a
      })
      const door = new T.Mesh(g, mat)
      door.position.y = 1
      root.add(door)
      const w = n === 4 ? 1 : 4
      checkDepth(w)
      checkDepth(w)
      door.morphTargetInfluences[n - 1] = 0.8
      checkDepth(w + 1)
      checkDepth(w + 1)
      if (door.morphTargetInfluences[n - 1] !== 0.8) throw Error('door movement leaked')
      root.remove(door)
      spar.visible = true
      checkDepth(w + 2)
      spar.visible = false
      g.dispose()
    }
    tex.dispose()
    pass.dispose()
    for (const m of [plane, spar, small]) m.geometry.dispose()
    mat.dispose()
    small.material.dispose()
    r.dispose()
    return rows
  })
  for (const item of values) assert.equal(item.source, 1)
  assert.deepEqual(
    values.map((r) => r.writes),
    [1, 1, 1, 2, 3, 4],
  )
  assert.deepEqual(
    values.map((r) => r.active),
    [2, 2, 2, 2, 2, 1],
  )
  assert(values[0].right - values[0].left > 55)
  assert(values[3].left - values[3].right > 55)
  assert(values[0].window[2] > 230 && values[0].window[1] > 215)
  assert(Math.abs(values[0].left - values[2].left) < 4)
  assert(Math.abs(values.at(-1).left - values.at(-1).right) < 3)
  console.log(
    'PASS occlusion, selected source, camera invariance, articulation, beacon and restore',
    values.map((s) => [s.left, s.right]),
  )
  assert.deepEqual(errors, [])
})
