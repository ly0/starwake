// Render with exactly the flight shader, varying only harbour lighting
// or cloud-top detail, then compare the actual sensor pixels.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(async (pilot) => {
  const { p } = await pilot(1024, 720)
  const result = await p.evaluate(async () => {
    const T = await import('three')
    const { surface, parameters, writeSphere } = await import('/telescope.js')
    const { fieldAt, framing, lens } = await import('/parallax.js')
    const { groundTracks, groundPoint, spotLens } = await import('/groundtrack.js')
    const { worlds } = await import('/regions.js')
    const w = 453,
      h = 365
    const gpu = new T.WebGLRenderer({
      alpha: true,
      preserveDrawingBuffer: true,
      premultipliedAlpha: false,
    })
    const gl = gpu.getContext()
    gpu.setSize(w, h)
    const u = Object.fromEntries(Object.entries(parameters()).map(([k, value]) => [k, { value }]))
    u.toWorld = { value: new T.Matrix3() }
    u.slope = { value: new T.Vector2() }
    const loader = new T.TextureLoader()
    const textures = {}
    const keys = ['ammonia', 'zephyr', 'pelagos', 'verdant']
    await Promise.all(
      keys.map(async (k) => {
        textures[k] = await loader.loadAsync('/media/' + k + '.webp')
      }),
    )
    const vertexShader = `varying vec2 xy;void main(){xy=position.xy;gl_Position=vec4(xy,0.,1.);}`
    const mat = new T.ShaderMaterial({ vertexShader, fragmentShader: surface, uniforms: u })
    const plane = new T.PlaneGeometry(2, 2)
    const quad = new T.Mesh(plane, mat)
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
    function capture() {
      gpu.render(quad, camera)
      const a = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a)
      return a
    }
    const report = []
    for (const [way, host] of [
      [0, 7],
      [1, 7],
      [33, 11],
      [34, 10],
      [12, 12],
    ]) {
      const f = fieldAt(0, way)
      const q = f.byKey.get('b' + host)
      const site = groundTracks(0, host).find((o) => o.way === way)
      const point = groundPoint(f, q, site)
      const texture = worlds[q.terrain].map
      for (const near of [false, true]) {
        const aim = near ? spotLens(point) : framing(f, q)
        const view = lens(aim.yaw, aim.pitch, aim.cone, w, h)
        const local = view.local(q.n)
        const scale = (Math.tan(q.half) * view.focal) / (local[2] * local[2])
        u.slope.value.set(w / (2 * view.focal), h / (2 * view.focal))
        u.toWorld.value.set(...view.r, ...view.u, ...view.f).transpose()
        writeSphere(u, f, q, local, (k) => textures[k], scale)
        const lights = u.colonies.value
        const code = u.cloudDeck.value.z
        const full = capture()
        // A second exposure at the same epoch must not move.
        const confirm = capture()
        if (site.giant) u.cloudDeck.value.z = 0
        else u.colonies.value = 0
        const blank = capture()
        let alpha = 0,
          changed = 0,
          amount = 0,
          core = 0,
          mismatch = 0,
          dark = 0,
          bright = 0,
          wide = 0
        const pin = view.project(point.ray)
        for (let i = 0; i < w * h; i++) {
          const x = (i % w) + 0.5,
            y = h - 0.5 - Math.floor(i / w)
          const k = i * 4
          const delta =
            Math.abs(full[k] - blank[k]) +
            Math.abs(full[k + 1] - blank[k + 1]) +
            Math.abs(full[k + 2] - blank[k + 2])
          if (full[k + 3] !== blank[k + 3]) alpha++
          if (full[k + 3] < 64 && delta > 2) wide++
          if (delta > 2) changed++
          if (full[k + 3] === 255) {
            dark += Number(full[k] + full[k + 1] + full[k + 2] < 50)
            bright += Number(full[k] + full[k + 1] + full[k + 2] > 400)
          }
          amount += delta
          if (Math.hypot(x - pin.x, y - pin.y) < (near ? 12 : 3)) core += delta
          for (let c = 0; c < 4; c++) mismatch += Number(full[k + c] !== confirm[k + c])
        }
        report.push({
          way,
          near,
          texture,
          lights,
          code,
          alpha,
          changed,
          amount,
          core,
          mismatch,
          dark,
          bright,
          wide,
        })
      }
    }
    const error = gl.getError()
    plane.dispose()
    mat.dispose()
    Object.values(textures).forEach((t) => t.dispose())
    gpu.dispose()
    return { report, error }
  })
  console.log(JSON.stringify(result))
  assert.equal(result.error, 0)
  for (const row of result.report) {
    assert.equal(row.alpha, 0)
    assert.equal(row.mismatch, 0)
    assert.equal(row.wide, 0)
    if (row.way === 33) {
      assert.equal(row.lights, 0)
      assert.equal(row.amount, 0)
      continue
    }
    if (row.way < 2) {
      assert.equal(row.lights, 2)
      assert(row.code > 0)
      assert(row.core > 40)
      if (row.near) assert(row.bright > 100)
    } else {
      assert.equal(row.lights, 0)
      assert.equal(row.code, -1)
      if (row.near) assert(row.core > 50)
    }
    assert(row.changed > (row.near ? 5000 : 20))
    assert(row.amount > (row.near ? 50000 : 500))
  }
  console.log(
    'PASS measured harbour lights, uninhabited gate and reference cloud tops, night exposures, stable silhouettes',
  )
})
