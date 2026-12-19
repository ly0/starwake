import assert from 'node:assert/strict'
import { game } from './harness.mjs'
// Isolate the in-flight render pass before HUD and bloom. Read the
// luminous extent against black at several distances and orientations.
await game(async (pilot, errors) => {
  const { p } = await pilot(1260, 820)
  const probes = await p.evaluate(async () => {
    const T = await import('three')
    const { fieldAt } = await import('/parallax.js')
    const { localFix } = await import('/shipview.js')
    const { opticalSite } = await import('/angularsite.js')
    const { flightDirector } = await import('/skyframe.js')
    const { portLights } = await import('/portlights.js')
    const catalog = await (await fetch('/catalog.json')).json()
    const scene = new T.Scene(),
      gpu = new T.WebGLRenderer({ alpha: false, preserveDrawingBuffer: true })
    const width = 800,
      height = 590
    gpu.setSize(width, height)
    const gl = gpu.getContext()
    const lens = portLights(scene)
    const camera = new T.PerspectiveCamera(51, width / height, 0.003, 1200)
    const rig = flightDirector()
    const trials = []
    const pixel = new Uint8Array(width * height * 4)
    function sample() {
      gpu.setClearColor(0, 1)
      gpu.render(scene, camera)
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      let x0 = width,
        y0 = height,
        x1 = -1,
        y1 = -1,
        lit = 0
      for (let p = 0; p < pixel.length; p += 4) {
        if (Math.max(pixel[p], pixel[p + 1], pixel[p + 2]) < 14) continue
        const index = p / 4,
          x = index % width,
          y = height - 1 - Math.floor(index / width)
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
        lit++
      }
      return { lit, bounds: [x0, y0, x1, y1] }
    }
    const row = (id, way, aim, boost, roll = 0, tilt = false) => {
      const reference = fieldAt(id, way)
      const chart = tilt ? localFix(reference, 20, -14, 9).eye : reference
      const q = chart.byKey.get('w' + aim)
      const site = opticalSite(chart, q, catalog)
      const mode = rig(id, way, false)
      mode.catalog = catalog
      const focal = (height * boost) / (2 * Math.tan((51 * Math.PI) / 360))
      camera.fov = (360 / Math.PI) * Math.atan((0.5 * height) / focal)
      camera.position.set(-2, 1, -3)
      const target = new T.Vector3(...site.n).applyMatrix3(mode.local).add(camera.position)
      camera.lookAt(target)
      camera.rotateZ(roll)
      camera.setViewOffset(width, height, 24, -19, width, height)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      lens.sync(camera, mode, chart, focal, Math.atan(600 / focal), {
        clock: { value: 76.2 },
        linearOutput: { value: 0 },
      })
      const view = sample()
      // Ground truth projects every support vertex without using a plate
      // or the production bounds routine. Do not translate by AU in float.
      let left = Infinity,
        right = -Infinity,
        top = Infinity,
        bottom = -Infinity
      for (const point of site.vertices) {
        const a = new T.Vector3(...site.body)
          .add(new T.Vector3(...point))
          .applyMatrix3(mode.local)
          .add(camera.position)
          .project(camera)
        const x = ((a.x + 1) * width) / 2,
          y = ((1 - a.y) * height) / 2
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
      const expected = [left, top, right, bottom].map((v) => +v.toFixed(2))
      // The depth pass can legitimately project beyond all four edges.
      // Compare pixels within the physical 800 x 590 framebuffer only.
      const visible=expected.map((v,i)=>Math.min((i%2?height:width)-1,Math.max(v,0)))
      const delta = visible.map((x, i) => Math.abs(x - view.bounds[i]))
      trials.push({
        id,
        way,
        aim,
        roll,
        boost,
        key: site.m.key,
        dark: !!site.dark,
        expected,
        visible,
        ...view,
        delta: +Math.max(...delta).toFixed(2),
      })
    }
    row(0, 0, 34, 96)
    row(17, 0, 6, 512)
    row(256, 20, 37, 1)
    row(256, 20, 37, 8, 0.28)
    row(256, 20, 37, 18)
    row(256, 20, 37, 18, 0.51, true)
    row(256, 20, 37, 96)
    row(256, 20, 37, 96, 0.51, true)
    row(256, 37, 20, 96, 0.77)
    row(9, 10, 21, 240, 1.12)
    row(69, 18, 31, 48, 0.02)
    row(198, 32, 0, 384, 1.86)
    lens.clear()
    if (sample().lit) throw Error('stale projection')
    gpu.dispose()
    return trials
  })
  for (const t of probes) {
    console.log('pixels', t.id, t.way, t.aim, t.boost, t.key, t.expected, t.bounds, t.lit, t.delta)
    const wide = Math.max(t.expected[2] - t.expected[0], t.expected[3] - t.expected[1])
    if (t.dark || wide < 0.58) assert.equal(t.lit, 0)
    else if (wide >= 1.5) {
      assert(t.lit > 0)
      assert(t.delta < Math.max(5, wide * 0.025), JSON.stringify(t))
    }
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS WebGL station lights, nonzero yaw, offset principal point, hidden gate and moon, no stale light',
  )
})
