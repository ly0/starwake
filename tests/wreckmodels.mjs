import { game } from './harness.mjs'
import assert from 'node:assert/strict'

// Render the actual catalog through Chrome. Both levels of the wreck share
// their source meshes with the normal flight renderer; verify release and
// reuse, including a detail request cancelled before the fetch completes.
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1280, 800)
    const result = await p.evaluate(async () => {
      const T = await import('three')
      const { wreckage } = await import('/wreckage.js')
      const { hull, modelUsage } = await import('/hulls.js')
      const { shipModel } = await import('/shipkeys.js')
      const { hulls } = await (await fetch('/catalog.json')).json()
      const canvas = document.createElement('canvas')
      const renderer = new T.WebGLRenderer({ canvas, antialias: true })
      renderer.setSize(480, 256, false)
      const scene = new T.Scene(),
        cam = new T.PerspectiveCamera(32, 480 / 256, 0.01, 10)
      scene.add(new T.HemisphereLight(0xfff8df, 0xc7ddff, 1.4))
      const key = new T.DirectionalLight(0xffffff, 3)
      key.position.set(-3, 4, 3)
      scene.add(key)
      cam.position.set(-0.52, 0.39, 1.36)
      cam.lookAt(0, 0, 0)
      const gl = renderer.getContext()
      const pixels = new Uint8Array(canvas.width * canvas.height * 4)
      function frame() {
        renderer.render(scene, cam)
        gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
        let n = 0
        for (let i = 0; i < pixels.length; i += 4) if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 42) n++
        if (n < 40 || gl.getError() !== gl.NO_ERROR) throw Error('empty or invalid render ' + n)
        return renderer.info.render.triangles
      }
      const stats = { hulls: 0, detail: 0, far: 0, most: 0, visible: 0 }
      const entry = (i) => ({
        kind: 'wreck',
        ttl: 7198,
        class: i,
        id: 'frame-' + (i + 20).toString(36),
        livery: 69,
        distance: 600,
      })
      const cancelled = wreckage(entry(199), hulls[199].length)
      const ready = cancelled.userData.inspect()
      cancelled.userData.release()
      if (await ready) throw Error('revived a discarded lease')
      for (let i = 0; i < hulls.length; i++) {
        const e = entry(i)
        const h = wreckage(e, hulls[i].length)
        const u = h.userData
        if (!(await u.detail) || u.mesh !== shipModel(i)) throw Error('distant model ' + i)
        scene.add(h)
        u.read(e, true, false)
        u.animate(0)
        const proxy = frame()
        u.read(e, false, true)
        if (!(await u.inspect()) || !u.fine) throw Error('fine model ' + i)
        u.animate(16)
        const fine = frame(),
          vertices = u.vertices
        if (fine <= proxy || !u.vertices) throw Error('detail failed ' + i)
        // Deactivate the close view and ensure the index views are released.
        u.read(e, true, false)
        u.animate(17)
        if (u.fine || frame() !== proxy) throw Error('failed to return to far model ' + i)
        stats.detail += fine
        stats.far += proxy
        stats.most = Math.max(stats.most, fine)
        if (i === 192) stats.titan = { vertices, fine, proxy }
        scene.remove(h)
        u.release()
        u.release()
        if (i % 20 === 0) {
          const other = hull(shipModel(i), true)
          if (!(await other.userData.detail)) throw Error('shared mesh lost')
          other.scale.setScalar(0.1)
          scene.add(other)
          if (!frame()) throw Error('ship failed after wreck disposal')
          scene.remove(other)
          other.userData.release()
        }
        stats.hulls++
        stats.visible = Math.max(stats.visible, renderer.info.memory.geometries)
      }
      stats.cache = modelUsage()
      renderer.dispose()
      return stats
    })
    assert.equal(result.hulls, 214)
    assert(result.titan.fine < 400000 && result.titan.proxy < 50000)
    assert(result.visible < 90, JSON.stringify(result))
    assert.deepEqual(errors, [])
    console.log('PASS catalog wrecks', JSON.stringify(result))
  },
  { gpu: true },
)
