// WebGL occlusion test. Render production rock shaders in a second
// viewport, with a green card in the position occupied by a pilot.
// Check the centre, periphery, translated eye and observer override.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(async (pilot, errors) => {
  const { p } = await pilot(1280, 850)
  const counts = await p.evaluate(async () => {
    const T = await import('three')
    const { createBelt } = await import('/belt.js')
    const { protectSight, cameraCover } = await import('/hullscreen.js')
    const n = 256
    const gpu = new T.WebGLRenderer({ antialias: false })
    gpu.setSize(n, n)
    const gl = gpu.getContext()
    const cam = new T.PerspectiveCamera(56, 1, 0.001, 100)
    const stage = new T.Scene()
    const card = new T.Mesh(new T.PlaneGeometry(0.48, 0.48), new T.MeshBasicMaterial({ color: 0x00ff00 }))
    stage.add(card, new T.AmbientLight(0xffffff, 2.3))
    const render = (active) => {
      cameraCover(cam, card.position, 0.3, active)
      gpu.render(stage, cam)
      const pixels = new Uint8Array(n * n * 4)
      gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      return pixels
    }
    const rows = []
    for (const ore of [0, 1, 2]) {
      const belt = protectSight(createBelt(43, ore))
      // Translucent dust has its own independent optical model.
      belt.traverse((o) => {
        if (o.material && !o.material.isMeshStandardMaterial) o.visible = false
      })
      stage.add(belt)
      for (const move of [false, true]) {
        const origin = move ? new T.Vector3(-104, 56, 3) : new T.Vector3()
        const direction = move ? new T.Vector3(0.59, -0.31, 0.65).normalize() : new T.Vector3(0, 0, -1)
        cam.position.copy(origin)
        cam.lookAt(origin.clone().add(direction))
        cam.updateMatrixWorld(true)
        card.position.copy(origin).addScaledVector(direction, 4)
        card.quaternion.copy(cam.quaternion)
        belt.position.copy(origin).addScaledVector(direction, 2.5)
        const full = render(false),
          clear = render(true),
          reset = render(false)
        let front = 0,
          after = 0,
          farDiff = 0,
          oldDiff = 0,
          side = 0
        for (let i = 0; i < n * n; i++) {
          const offset = 4 * i
          const r = Math.hypot((i % n) - (n - 1) / 2, Math.floor(i / n) - (n - 1) / 2)
          const isCard = (a) => a[offset] < 5 && a[offset + 1] > 250 && a[offset + 2] < 5
          const diff = (a, b) =>
            a[offset] !== b[offset] || a[offset + 1] !== b[offset + 1] || a[offset + 2] !== b[offset + 2]
          if (r < 11) {
            if (isCard(full)) front++
            if (isCard(clear)) after++
          }
          if (r > 113) {
            if (diff(full, clear)) farDiff++
            if (full[offset] > 4) side++
          }
          if (diff(full, reset)) oldDiff++
        }
        rows.push({ ore, move, front, after, farDiff, oldDiff, side })
      }
      stage.remove(belt)
    }
    gpu.dispose()
    return rows
  })
  console.table(counts)
  for (const c of counts) {
    assert.equal(c.front, 0)
    assert(c.after > 360)
    assert.equal(c.oldDiff, 0)
    assert.equal(c.farDiff, 0)
    assert(c.side > 350)
  }
  assert.deepEqual(errors, [])
  console.log('PASS cockpit sight line, untouched outer field and full observer view')
})
