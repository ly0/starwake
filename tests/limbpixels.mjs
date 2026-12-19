// Read alpha in the flight telescope shader. A one-texel swatch eliminates
// variations caused by asynchronous art loading. For the silhouette checks
// remove atmospheric haze only, leaving the terrain and anti-aliasing on.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'

await game(async (pilot) => {
  const { p } = await pilot(1320, 821)
  const { records, survey } = await p.evaluate(async () => {
    const T = await import('three')
    const { surface, parameters, writeSphere } = await import('/telescope.js')
    const { localFix } = await import('/shipview.js')
    const { fieldAt, lens, angles, offset } = await import('/parallax.js')
    const { sharedForeground, limbView, comparison } = await import('/limbscope.js')
    const { finalApproach } = await import('/approachplan.js')
    const w = 364,
      h = 244
    const gpu = new T.WebGLRenderer({ alpha: true, antialias: false })
    gpu.setSize(w, h)
    gpu.setClearColor(0, 0)
    const gl = gpu.getContext()
    const t = new T.DataTexture(new Uint8Array([134, 159, 181, 255]), 1, 1)
    t.needsUpdate = true
    const u = Object.fromEntries(
      Object.entries({ ...parameters(), slope: new T.Vector2(), toWorld: new T.Matrix3() }).map(
        ([key, value]) => [key, { value }],
      ),
    )
    const quad = new T.PlaneGeometry(2, 2)
    const paint = new T.ShaderMaterial({
      uniforms: u,
      vertexShader: 'varying vec2 xy; void main(){xy=position.xy;gl_Position=vec4(xy,0.,1.);}',
      fragmentShader: surface,
      blending: T.NoBlending,
      depthTest: false,
      depthWrite: false,
    })
    const obj = new T.Mesh(quad, paint),
      stage = new T.Scene()
    obj.frustumCulled = false
    stage.add(obj)
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 10)
    function read(field, b, v, air = false) {
      u.slope.value.set(w / (2 * v.focal), h / (2 * v.focal))
      u.toWorld.value.set(...v.r, ...v.u, ...v.f).transpose()
      const q = v.local(b.n)
      writeSphere(u, field, b, q, () => t, (Math.tan(b.half) * v.focal) / (q[2] * q[2]))
      if (!air) u.air.value = 0
      gpu.render(stage, cam)
      const view = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, view)
      return view
    }
    const out = []
    for (const [id, way, to, km] of [
      [19, 17, 29, 26],
      [403, 19, 33, 23],
      [3435, 20, 31, 11],
      [2977, 11, 16, 29],
      [1533, 12, 25, 28],
      [209, 12, 29, 30],
    ]) {
      const p = finalApproach(id, way, 'p1', { sectors: [{ portClass: 0 }] })
      const at = p.point(km)
      const fix = localFix(fieldAt(id, way), at.x - p.hub.x, p.hub.y - at.y)
      const field = fix.eye
      const q = field.byKey.get('w' + to)
      const edge = sharedForeground(field, q, fix)
      if (!edge || edge.disc.key !== 'b' + way)
        throw Error('Expected the local body on the sightline at ' + [id, way, to])
      const b = edge.disc
      const next = comparison(fix, q.key, edge, true)
      const normal = limbView(q, edge, next.alternate)
      const dir = new T.Vector3(...b.n)
      const tangent = new T.Vector3(...q.n).projectOnPlane(dir).normalize()
      const toward = dir
        .clone()
        .multiplyScalar(Math.cos(b.half))
        .addScaledVector(tangent, Math.sin(b.half))
      const center = angles(toward.toArray())
      for (const cone of [normal.cone, 7e-4, 2e-6, 2e-9, 8e-11]) {
        const pose = cone === normal.cone ? normal : center
        const v = lens(pose.yaw, pose.pitch, cone, w, h)
        const image = read(field, b, v)
        let inside = 0,
          outside = 0,
          errors = 0,
          s0 = 0,
          s1 = 0,
          max = 0
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            const n = 4 * (x + w * y)
            const delta = (b.half - offset(v.unproject(x + 0.5, h - y - 0.5), b.n)) * v.focal
            if (Math.abs(delta) < 2) continue
            if (delta > 0) {
              inside++
              s0 += image[n]
              s1 += image[n] ** 2
            } else outside++
            if (delta > 0 ? image[n + 3] < 252 : image[n + 3] > 3) {
              errors++
              max = Math.max(max, Math.abs(delta))
            }
          }
        const variance = Math.sqrt(Math.max(0, s1 / inside - (s0 / inside) ** 2))
        const same = read(field, b, v)
        let changed = 0
        for (let i = 0; i < image.length; i++) if (image[i] !== same[i]) changed++
        out.push({ id, terrain: b.terrain, cone, inside, outside, errors, max, variance, changed })
      }
    }
    // Keep the same geometry and uniforms. Observe the unmodified emission
    // first, then output the physical disk mask before glare or jet effects.
    const { primary, neighbourField } = await import('/neighbours.js')
    const { fieldStars } = await import('/starfield.js')
    const catalog = fieldStars(),
      a = fieldAt(0, 0)
    const survey = []
    for (const to of [16, 128, 240, 192, 2368, 144, 64, 2400, 3011, 2899, 3123]) {
      const q = primary(a, to)
      const v = lens(q.yaw, q.pitch, q.fit.cone, w, h)
      const field = neighbourField(a, to)
      const image = read(field, q, v)
      const c = v.project(q.n)
      const radius = Math.tan(q.half) * v.focal
      let lit = 0,
        inside = 0,
        uncovered = 0
      for (let k = 0; k < image.length; k += 4) {
        const i = k / 4
        if (Math.max(image[k], image[k + 1], image[k + 2]) > 10) lit++
        if (Math.hypot((i % w) + 0.5 - c.x, h - Math.floor(i / w) - 0.5 - c.y) < radius - 1.5) {
          inside++
          if (image[k + 3] < 250) uncovered++
        }
      }
      const count = (cam) => {
        let points = 0
        catalog.draw(
          {
            render: (obj) => {
              points += obj.geometry.drawRange.count
            },
          },
          null,
          field,
          cam,
          1,
        )
        return points
      }
      survey.push({
        to,
        radius,
        lit,
        inside,
        uncovered,
        dup: count(v),
        normal: count(lens(q.yaw, q.pitch, 0.0005, w, h)),
      })
    }
    catalog.close()
    paint.fragmentShader = surface.replace(
      'gl_FragColor=vec4(color,outColor.a*density);',
      'gl_FragColor=vec4(1.,1.,1.,float(r<1.));',
    )
    paint.needsUpdate = true
    for (const item of survey) {
      const q = primary(a, item.to)
      const v = lens(q.yaw, q.pitch, q.fit.cone, w, h)
      const image = read(a, q, v)
      const center = v.project(q.n)
      let wrong = 0,
        covered = 0,
        checks = 0
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const r = Math.hypot(x + 0.5 - center.x, h - y - 0.5 - center.y)
          const gpu = image[4 * (x + y * w) + 3] > 127
          if (gpu) covered++
          if (Math.abs(r - item.radius) < 0.09) continue
          checks++
          if (r < item.radius !== gpu) wrong++
        }
      Object.assign(item, { wrong, checks, relativeArea: covered / Math.PI / item.radius ** 2 })
    }
    quad.dispose()
    paint.dispose()
    t.dispose()
    gpu.dispose()
    return { records: out, survey }
  })
  console.log('catalogue', survey)
  assert(survey.every((q) => q.radius > 10 && q.lit > 40 && q.inside > 260 && q.uncovered === 0))
  assert(
    survey.every(
      (q) => !q.dup && q.normal > 0 && q.wrong === 0 && Math.abs(q.relativeArea - 1) < 0.025,
    ),
  )
  console.log(
    'PASS actual opaque stellar interiors and instrumented disk mask',
    survey.reduce((sum, q) => sum + q.checks, 0),
  )
  const total = (key) => records.reduce((s, q) => s + q[key], 0)
  console.log(records.filter((r) => r.errors || r.changed).slice(0, 4))
  console.log({
    views: records.length,
    pixels: total('inside') + total('outside'),
    wrong: total('errors'),
    changed: total('changed'),
    maxPixel: Math.max(...records.map((r) => r.max)),
    std: records.filter((_, i) => i % 5 === 0).map((q) => q.variance),
  })
  assert(records.every((r) => r.inside > 400 && r.outside > 400))
  assert.equal(total('errors'), 0)
  assert.equal(total('changed'), 0)
  // The ocean control has no rock shader and uses the one-texel swatch.
  assert(
    records
      .filter((q, i) => i % 5 === 0 && [2, 3, 4, 5].includes(q.terrain))
      .every((q) => q.variance > 1),
  )
  console.log('PASS resolved rocky limbs, down to the smallest view cone, stable frame repeats')
})
