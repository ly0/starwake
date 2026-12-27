// Measure both instrument sheets through real WebGL uploads, including
// a return to low power and a series of glances close to the threshold.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p } = await pilot(921, 678)
    const logs = await p.evaluate(async () => {
      const { instrumentSheet } = await import('/instrumentsheet.js')
      const T = await import('three')
      const renderer = new T.WebGLRenderer({ alpha: false })
      renderer.setSize(128, 64)
      const gl = renderer.getContext()
      const scene = new T.Scene()
      const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
      const result = []
      for (const rows of [384, 512]) {
        const { ctx, atlas, refocus } = instrumentSheet(rows)
        const panel = new T.Mesh(
          new T.PlaneGeometry(2, 2),
          new T.MeshBasicMaterial({ map: atlas, toneMapped: false }),
        )
        scene.add(panel)
        let repaints = 0
        for (const [h, z, save, t, scale] of [
          [540, 1, false, 0, 1],
          [900, 1, false, 1, 2],
          [700, 1, false, 2, 2],
          [404, 1, false, 3, 2],
          [420, 1, false, 3.97, 2],
          [411, 1, false, 4.15, 1],
          [390, 3, false, 5, 2],
          [1189, 1, true, 6, 1],
          [1189, 1, false, 6.1, 2],
        ]) {
          const redrawn = refocus(h, 60, z, save, t)
          if (redrawn || !repaints) {
            ctx.fillStyle = '#9c1803'
            ctx.fillRect(0, 0, 1024, rows)
            ctx.fillStyle = '#18f85a'
            ctx.fillRect(720, rows * 0.25, 200, rows * 0.5)
            atlas.needsUpdate = true
            repaints++
          }
          const { width, height } = atlas.image
          if (
            width !== 1024 * scale ||
            height !== rows * scale ||
            ctx.getTransform().a !== scale ||
            ctx.getTransform().d !== scale
          )
            throw Error('Incorrect instrument scale ' + [h, z, save, t, scale, width, height])
          renderer.render(scene, cam)
          const bytes = new Uint8Array(4)
          gl.readPixels(102, 32, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
          if (bytes[1] < 218 || bytes[0] > 50) throw Error('Display lost during refocus')
          if (gl.getError() !== 0 || renderer.info.memory.textures !== 1)
            throw Error('WebGL or ownership issue')
        }
        const previous = atlas.version
        for (let i = 0; i < 77; i++)
          if (refocus(875 + 150 * Math.sin(i), 60, 1, false, i + 8)) throw Error('Unexpected allocation')
        if (atlas.version !== previous) throw Error('Idle sheet upload')
        scene.remove(panel)
        panel.geometry.dispose()
        panel.material.dispose()
        atlas.dispose()
        result.push({ rows, repaints, textures: renderer.info.memory.textures })
      }
      renderer.dispose()
      return result
    })
    for (const r of logs) {
      assert.equal(r.textures, 0)
      assert.equal(r.repaints, 6)
    }
    assert.deepEqual(errors, [])
    console.log('PASS full and reduced readouts, zoom, stable reticles and no abandoned textures', logs)
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
