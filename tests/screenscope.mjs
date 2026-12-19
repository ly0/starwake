// Exercise the actual meshes in WebGL. Compare against a separate, opaque
// silhouette render, including a wall behind the hull and a half cover.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { readFileSync } from 'node:fs'
const lengths = JSON.parse(readFileSync('internal/sim/catalog.json', 'utf8')).hulls.map(
  (h) => h.length / 1000,
)
assert(lengths.length >= 200 && lengths.every((x) => x > 0))

await game(async (pilot, errors) => {
  const { p } = await pilot(1260, 840)
  const results = await p.evaluate(async (kilometres) => {
    const { shipModel } = await import('/shipkeys.js')
    const T = await import('three')
    const { hull } = await import('/hulls.js')
    const { vesselScreen, installScreen } = await import('/vesselscreen.js')
    const gpu = new T.WebGLRenderer({ antialias: false })
    const gl = gpu.getContext()
    const screen = vesselScreen(gpu)
    const world = new T.Scene()
    world.add(new T.AmbientLight(0xffffff, 2.2))
    const cam = new T.PerspectiveCamera(50, 1, 0.003, 1200)
    const port = installScreen(
      new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshStandardMaterial({ color: 0x4c3532 })),
    )
    const gate = installScreen(
      new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ color: 0x6e524c })),
    )
    const actors = new Map([
      [0, { obj: port, kind: 'station' }],
      [1, { obj: gate, kind: 'gate' }],
    ])
    world.add(port, gate)
    const white = new T.MeshBasicMaterial({ color: 0xffffff })
    const out = []
    const cell = (bytes, i) => bytes[i * 4] + bytes[i * 4 + 1] * 256 + bytes[i * 4 + 2] * 65536
    for (let id = 0; id < kilometres.length; id++) {
      const pose = id % 8
      const ship = hull(shipModel(id))
      await ship.userData.detail
      world.add(ship)
      const ignored = []
      ship.traverseVisible((o) => {
        if (o.isMesh && (!o.material.isMeshStandardMaterial || o.material.transparent)) {
          o.visible = false
          ignored.push(o)
        }
      })
      const length = kilometres[id]
      ship.scale.setScalar(length / 10)
      const saver = id % 4 < 2
      const wall = id % 2 === 0 ? port : gate
      const portrait = id % 4 === 0 || id % 4 === 3
      const [w, h] = portrait ? [286, 424] : [516, 298]
      gpu.setSize(w, h)
      cam.setViewOffset(w, h, (pose - 4) * 9, 38 - pose * 8, w, h)
      cam.position.set(pose * 6 - 27, pose * 4, 2 + pose)
      const dir = new T.Vector3(0.35, -0.28, -1).normalize()
      cam.lookAt(cam.position.clone().add(dir))
      cam.updateMatrixWorld(true)
      const right = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion)
      ship.position.copy(cam.position).addScaledVector(dir, 2.43 * length)
      ship.quaternion.copy(cam.quaternion)
      ship.rotateY((pose - 4) * 0.23)
      ship.rotateZ(0.27)
      port.visible = gate.visible = false
      const near = () => wall.position.copy(cam.position).addScaledVector(dir, 1.5 * length)
      wall.quaternion.copy(cam.quaternion)
      wall.scale.setScalar(2.5 * length)
      const draw = (enabled) => {
        screen.draw(cam, ship, length, actors, enabled, saver)
        gpu.render(world, cam)
        screen.hide()
        const pix = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pix)
        return pix
      }
      world.overrideMaterial = white
      const silhouette = draw(false)
      // Fine antennae can miss every centre sample on the small viewport.
      // Use an independent 3x raster of the same geometry to bound spill.
      gpu.setSize(3 * w, 3 * h)
      gpu.render(world, cam)
      const dense = new Uint8Array(9 * w * h * 4)
      gl.readPixels(0, 0, 3 * w, 3 * h, gl.RGBA, gl.UNSIGNED_BYTE, dense)
      gpu.setSize(w, h)
      world.overrideMaterial = null
      for (const o of ignored) o.visible = true
      const visible = draw(true)
      const absent = draw(false)
      wall.visible = true
      near()
      const block = draw(false),
        covered = draw(true),
        restored = draw(false)
      wall.position.addScaledVector(right, wall.scale.x)
      const half = draw(false),
        protectedHalf = draw(true)
      near().addScaledVector(dir, 2.2 * length)
      const behind = draw(false),
        protectedBehind = draw(true)
      let changed = 0,
        outside = 0,
        reset = 0,
        body = 0,
        through = 0,
        ghost = 0,
        partial = 0,
        air = 0,
        leak = 0
      const lit = (i) => silhouette[i * 4] > 128
      const radius = saver ? 6 : 4
      for (let i = 0; i < w * h; i++) {
        if (lit(i)) body++
        if (cell(absent, i) !== cell(visible, i)) air++
        if (cell(block, i) !== cell(restored, i)) reset++
        if (cell(half, i) !== cell(protectedHalf, i)) {
          partial++
          if (i % w < w * 0.5 - cam.view.offsetX - 1) leak++
        }
        if (cell(behind, i) !== cell(protectedBehind, i)) ghost++
        if (cell(block, i) === cell(covered, i)) continue
        changed++
        if (lit(i)) {
          through++
          continue
        }
        let near = false
        const high = 3 * (i % w) + 1 + (3 * Math.floor(i / w) + 1) * (3 * w)
        for (let a = -radius; a <= radius; a++)
          for (let b = -radius; b <= radius; b++) if (dense[4 * (high + a + b * 3 * w)] > 128) near = true
        if (!near) outside++
      }
      out.push({
        id,
        saver,
        portrait,
        body,
        changed,
        through,
        partial,
        leak,
        outside,
        ghost,
        air,
        reset,
        gl: gl.getError(),
      })
      world.remove(ship)
      ship.userData.release?.()
    }
    gpu.dispose()
    return out
  }, lengths)
  assert.equal(results.length, lengths.length)
  for (const r of results) {
    assert(r.body > 200, JSON.stringify(r))
    assert(r.through > r.body * 0.94, JSON.stringify(r))
    assert(r.partial > 0 && r.partial < r.changed, JSON.stringify(r))
    for (const k of ['gl', 'outside', 'ghost', 'air', 'reset', 'leak'])
      assert.equal(r[k], 0, 'hull ' + r.id + ' ' + k)
  }
  assert.deepEqual(errors, [])
  console.log('PASS', results.length, 'real hulls, cabin behind the wall, clear and partial sight lines')
})
