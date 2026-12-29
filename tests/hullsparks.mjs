// Slivers at a hull breach have a short physical trail. A side-on capital
// passing the camera may be entirely outside the field of view.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1280, 800)
    const readings = await p.evaluate(async () => {
      const T = await import('three')
      const { cooling } = await import('./anneal.js')
      const { breaksPerHull } = await import('./bulkheads.js')
      const { orbitalDepth } = await import('./depthrange.js')
      const renderer = new T.WebGLRenderer()
      const gl = renderer.getContext()
      const scene = new T.Scene()
      const depth = orbitalDepth(renderer, scene)
      const sites = () => ({ value: Array.from({ length: breaksPerHull }, () => new T.Vector4()) })
      const u = {
        wounds: sites(),
        outlets: sites(),
        count: { value: 1 },
        service: { value: 0 },
        clock: { value: 0 },
      }
      const jets = cooling(u)
      // Check the slivers separately from the bright pool at the hole.
      const all = jets.geometry
      const series = all.getAttribute('series')
      const slivers = all.clone()
      const samples = []
      for (let i = 0; i < series.count; i++) {
        if (series.getY(i) === 2) samples.push(series.getX(i), 2, series.getZ(i))
      }
      slivers.setAttribute('series', new T.InstancedBufferAttribute(new Float32Array(samples), 3))
      slivers.instanceCount = samples.length / 3
      const mask = new T.Mesh(new T.PlaneGeometry(24, 12), new T.MeshBasicMaterial({ color: 0 }))
      mask.position.z = -1
      scene.add(jets, mask)
      const w = 384,
        h = 192
      const pixels = new Uint8Array(4 * w * h)
      const lens = new T.PerspectiveCamera(56, w / h, 0.003, 1200)
      const map = new T.OrthographicCamera(-6, 6, 3, -3, 0.003, 1200)
      const cases = [[lens, false], [map, false]]
      if (depth.supports(0)) cases.unshift([lens, true])
      const report = []
      for (const [camera, reverse] of cases) {
        const target = new T.WebGLRenderTarget(w, h, {
          depthTexture: new T.DepthTexture(w, h, reverse ? T.FloatType : T.UnsignedIntType),
        })
        renderer.setRenderTarget(target)
        function read(x, z, time, hidden = false) {
          u.clock.value = time
          u.wounds.value[0].set(x, 0, z, 1)
          u.outlets.value[0].set(0, 0, 1, 1)
          mask.visible = hidden
          camera.updateMatrixWorld()
          if (!!depth.draw(scene, camera, reverse) !== reverse) throw Error('wrong depth mode')
          renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels)
          if (gl.getError()) throw Error('GL error')
          let count = 0
          for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 8 || pixels[i + 1] > 8) count++
          return count
        }

        // The emitter passes the eye plane well to either side. Neither
        // the head nor any part of the trail can reach the viewing cone.
        let leak = 0
        for (let i = 0; i < 32; i++) {
          for (const side of [-1, 1])
            leak = Math.max(leak, read(15 * side, -0.06 - 0.064 * i, 0.3 + i / 60))
        }
        const visible = read(0, -6, 0.3)
        const blocked = read(0, -6, 0.3, true)
        const behind = read(0, 6, 0.3)
        u.service.value = 2
        const repair = read(0, -6, 0.3)
        u.service.value = 0
        jets.geometry = slivers
        const sparks = read(0, -4, 0.28)
        const distant = camera === map ? read(0, -640, 0.28) : null
        let close = 0
        for (let i = 0; i < 16; i++) close = Math.max(close, read(0, -0.15 - i * 0.07, i / 60))
        jets.geometry = all
        report.push({ reverse, leak, visible, blocked, behind, repair, sparks, distant, close })
        renderer.setRenderTarget(null)
        target.dispose()
      }
      slivers.dispose()
      renderer.dispose()
      return report
    })
    console.log(readings)
    assert.deepEqual(errors, [])
    for (const view of readings) {
      assert.equal(view.leak, 0, 'off-axis debris crossed the screen')
      assert(view.visible > 100 && view.repair > 32, 'vent and repair jets')
      assert(view.sparks > 0 && view.close < 384 * 192 * 0.05, 'flecks at the lens')
      if (view.distant !== null) assert.equal(view.distant, view.sparks, 'orthographic size')
      assert(!view.blocked && !view.behind, 'occluded debris')
    }
    console.log('PASS hull sparks in flight and off camera')
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
