// Measure the actual extra stellar light with and without the point pass,
// then repeat the same exposure through the ordinary body render queue.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(async (pilot) => {
  const { p } = await pilot(1000, 750)
  const counts = await p.evaluate(async () => {
    const T = await import('three')
    const { flightDirector } = await import('/skyframe.js')
    const { createSky } = await import('/cosmos.js')
    const { direction } = await import('/firmament.js')
    const { fieldAt, coversRay } = await import('/parallax.js')
    const gpu = new T.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true })
    const w = 608,
      h = 382
    gpu.setSize(w, h)
    const gl = gpu.getContext(),
      scene = new T.Scene()
    const camera = new T.PerspectiveCamera(10, w / h, 0.1, 200)
    const point = new T.Vector3()
    const sky = createSky(scene, null, null, gpu)
    // The procedural deep-sky pass is also a Points object. Isolate
    // only the actual stellar catalogue, including with both enabled.
    const sources = scene.children.filter(
      (o) => o.isPoints && o.geometry.getAttribute('light') && o.material.uniforms.telephoto,
    )
    if (sources.length !== 1) throw Error('expected exactly one reachable star catalogue')
    const star = sources[0]
    const bodies = () =>
      scene.children.filter((n) => n.renderOrder >= -990 && n.renderOrder < -820 && n.visible)
    const rig = flightDirector()
    const measure = (active) => {
      star.visible = active
      gpu.render(scene, camera)
      const out = new Uint8Array(16 * 16 * 4)
      gl.readPixels(w / 2 - 8, h / 2 - 8, 16, 16, gl.RGBA, gl.UNSIGNED_BYTE, out)
      return out
    }
    const contribution = () => {
      const withStar = measure(true)
      const without = measure(false)
      let light = 0,
        x = 0,
        y = 0,
        peak = 0
      for (let i = 0; i < withStar.length; i++) {
        if (i % 4 === 3) continue
        const flux = Math.abs(withStar[i] - without[i])
        x += flux * (((i >> 2) % 16) + 0.5 - 8)
        y += flux * ((i >> 6) + 0.5 - 8)
        light += flux
        peak = Math.max(peak, flux)
      }
      return [light, light ? Math.hypot(x, y) / light : 0, peak]
    }
    const out = []
    for (const instrument of [false, true])
      for (const way of [0, 18, 34])
        for (const target of [208, 288, 16]) {
          const view = rig(0, way, instrument, null, null, 0),
            ref = fieldAt(0, way)
          const ray = direction(0, target, ref.origin)
          const occulter = ref.discs.find((d) => coversRay(d, ray))
          camera.fov = 10
          camera.updateProjectionMatrix()
          camera.lookAt(point.set(ray.x, ray.y, ray.z).applyMatrix3(view.local))
          camera.updateMatrixWorld()
          sky(camera, 10, 0, way, 0, 0, 0, 0, view)
          const screen = contribution()
          const drawn = bodies()
          drawn.forEach((o) => (o.visible = false))
          const raw = contribution()
          drawn.forEach((o) => (o.visible = true))
          camera.fov = 51
          sky(camera, 10, 0, way, 0, 0, 0, 0, view)
          out.push({
            instrument,
            way,
            target,
            hidden: occulter?.key || '',
            screen,
            raw,
            off: !star.visible,
          })
        }
    gpu.dispose()
    return out
  })
  const blocked = counts.filter((q) => q.hidden)
  console.log(
    'resolved',
    counts.length,
    'occulted',
    blocked.length,
    'max offset px',
    Math.max(...counts.map((q) => q.raw[1])),
  )
  for (const q of counts) {
    const context = JSON.stringify(q)
    assert.ok(q.off && q.raw[0] > 30 && q.raw[1] < 0.9, context)
    if (q.way === 18 && q.target !== 16) {
      assert.equal(q.hidden, 'b18')
      assert.equal(q.screen[0], 0, context)
    } else {
      assert.equal(q.hidden, '')
      assert.ok(q.screen[0] > 30, context)
    }
  }
  console.log(
    'PASS active camera sky, chart & cinematic axes, stellar cores, real limb occlusion, normal zoom disabled',
  )
})
