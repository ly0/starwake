// Read the production transparent surface on empty black. The alpha
// channel directly measures attenuation, including mip selection at the
// stellar limb. Opposite, equidistant views use the same star and bands.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(async (pilot) => {
  const { p } = await pilot(1100, 750)
  const report = await p.evaluate(async () => {
    const T = await import('three')
    const { fieldAt, lens } = await import('/parallax.js')
    const { ringScreen, planeAt } = await import('/ringray.js')
    const { cross, dot, unit } = await import('/orbitalframe.js')
    const { surface, parameters, writeSphere } = await import('/telescope.js')
    const W = 768
    const gpu = new T.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true })
    gpu.setClearColor(0, 0)
    gpu.setSize(W, W)
    const u = Object.fromEntries(
      Object.entries({ ...parameters(), toWorld: new T.Matrix3(), slope: new T.Vector2() }).map(
        ([name, value]) => [name, { value }],
      ),
    )
    const mat = new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      vertexShader:
        'varying vec2 xy; void main(){xy=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: surface,
    })
    const g = new T.PlaneGeometry(2, 2)
    const plane = new T.Mesh(g, mat)
    const scene = new T.Scene()
    const camera = new T.Camera()
    plane.frustumCulled = false
    scene.add(plane)
    const paint = new T.DataTexture(new Uint8Array([163, 172, 180, 255]), 1, 1)
    paint.needsUpdate = true
    const pixels = new Uint8Array(4 * W * W)
    const gl = gpu.getContext()
    function read(field, b, pose) {
      const a = planeAt(field, b)
      writeSphere(u, field, b, pose.local(b.n), () => paint, Math.tan(b.half) * pose.focal)
      u.dust.value = a.dust
      u.slope.value.setScalar(W / (2 * pose.focal))
      u.toWorld.value.set(...pose.r, ...pose.u, ...pose.f).transpose()
      gpu.render(scene, camera)
      gl.readPixels(0, 0, W, W, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      if (gl.getError() !== gl.NO_ERROR) throw Error('readback')
    }
    const opacity = []
    for (const [id, i] of [
      [52, 19],
      [1644, 0],
      [720, 22],
      [199, 24],
      [186, 0],
      [6, 0],
      [3590, 17],
    ]) {
      const field = fieldAt(id, i),
        sun = field.light
      const r = ringScreen(field)
      const b = r.plane.body
      const pose = lens(sun.yaw, sun.pitch, 2.05 * sun.half, W, W)
      read(field, b, pose)
      // Remove the atmosphere. In shallow grazing cases it contributes
      // a small alpha of its own which is independent of the ring sheet.
      const film = pixels.slice()
      u.dust.value = 0
      gpu.render(scene, camera)
      gl.readPixels(0, 0, W, W, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      const edge = (Math.tan(sun.half) * pose.focal) ** 2
      let total = 0,
        count = 0
      for (let y = 0; y < W; y++)
        for (let x = 0; x < W; x++) {
          const area = (x + 0.5 - W / 2) ** 2 + (y + 0.5 - W / 2) ** 2
          if (area > edge) continue
          const weight = (1 + area / pose.focal ** 2) ** -2
          const j = (y * W + x) * 4 + 3
          total += (weight * (255 - film[j])) / (255 - pixels[j])
          count += weight
        }
      opacity.push([id, i, r.factor, total / count])
    }
    const faces = []
    const field = fieldAt(52, 19),
      planet = field.byKey.get('b8')
    const { pole } = planeAt(field, planet)
    const side = unit(cross(pole, planet.light)),
      height = 0.25
    for (const sign of [1, -1]) {
      const eye = planet.xyz.map(
        (v, k) =>
          v +
          17 * planet.radius * (sign * height * pole[k] + Math.sqrt(1 - height * height) * side[k]),
      )
      const ref = fieldAt(field.id, 19, eye),
        q = ref.byKey.get('b8')
      const pose = lens(q.yaw, q.pitch, 2 * Math.atan(2.34 / 17), W, W)
      read(ref, q, pose)
      const values = [
        [0, 0, 0],
        [0, 0, 0],
        [0, 0, 0],
      ]
      for (let y = 0; y < W; y++)
        for (let x = 0; x < W; x++) {
          const ray = pose.unproject(x + 0.5, W - 0.5 - y)
          const t = (-17 * height * sign) / dot(ray, pole)
          if (t < 0 || Math.hypot(...cross(ray, q.n)) * 17 < 1.28) continue
          const hit = ray.map((v, k) => t * v - 17 * q.n[k])
          const r = Math.hypot(...hit)
          const loc =
            r > 1.47 && r < 1.577 ? 0 : r > 1.795 && r < 1.84 ? 1 : r > 2.22 && r < 2.3 ? 2 : -1
          if (loc < 0) continue
          // Exclude the shadow cast by the solid planet on the ring.
          const align = dot(q.light, hit)
          if (align < 0) continue
          const n = 4 * (y * W + x)
          values[loc][0] += (pixels[n] + pixels[n + 1] + pixels[n + 2]) / 3
          values[loc][1] += pixels[n + 3] / 255
          values[loc][2]++
        }
      faces.push([planeAt(ref, q).side, ...values.map(([rgb, alpha, n]) => [rgb / n, alpha / n])])
    }
    mat.dispose()
    paint.dispose()
    g.dispose()
    gpu.dispose()
    return { opacity, faces }
  })
  console.log(JSON.stringify(report))
  for (const [id, way, expected, rendered] of report.opacity)
    assert.ok(Math.abs(expected - rendered) < 0.003, `ring transmission at ${id}/${way}`)
  const lit = report.faces.find((r) => r[0] === 'lit')
  const dim = report.faces.find((r) => r[0] === 'unlit')
  // The optically thick region reverses contrast on the opposite side
  // of the ring at the tested solar and viewing elevations.
  assert.ok(lit[1][0] > lit[2][0] + 25)
  assert.ok(dim[1][0] + 8 < dim[2][0])
  for (const [, dense, thin, empty] of report.faces) {
    assert.ok(dense[1] > 0.95 && thin[1] < 0.85 && thin[1] > 0.5)
    assert.deepEqual(empty, [0, 0])
  }
  console.log('PASS disk-integrated GPU transmission and contrast reversal across the equator')
})
