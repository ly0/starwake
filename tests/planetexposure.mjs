// Use the flight shader and production WebP sampler. Measure encoded
// pixels before the bloom pass so post-processing cannot conceal clipping.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
await game(
  async (pilot, errors) => {
    const { p } = await pilot(960, 720)
    const report = await p.evaluate(async () => {
      const T = await import('three')
      const { skyTexture } = await import('/skytexture.js')
      const { grain } = await import('/longlens.js')
      const { limb } = await import('/limb.js')
      const { parameters } = await import('/telescope.js')
      const { setClouds } = await import('/clouddeck.js')
      const size = 768
      const gpu = new T.WebGLRenderer({ alpha: true, antialias: false })
      gpu.setSize(size, size)
      gpu.setClearColor(0, 0)
      const gl = gpu.getContext()
      const u = Object.fromEntries(
        Object.entries({
          ...parameters(),
          cinema: 1,
          stellarAngle: .005,
          stellarHue: new T.Color(0xffdaaf),
          airNoise: grain(),
          toWorld: new T.Matrix3(),
          slope: new T.Vector2(0.636, 0.636),
        }).map(([k, value]) => [k, { value }]),
      )
      const stage = new T.Scene()
      const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
      const disc = new T.Mesh(
        new T.PlaneGeometry(2, 2),
        new T.ShaderMaterial({
          uniforms: u,
          vertexShader: 'varying vec2 xy; void main(){xy=position.xy; gl_Position=vec4(xy,0.,1.);}',
          fragmentShader: limb,
          blending: T.NoBlending,
          depthTest: false,
          depthWrite: false,
        }),
      )
      disc.frustumCulled = false
      stage.add(disc)
      const draw = () => {
        gpu.render(stage, cam)
        const result = new Uint8Array(4 * size * size)
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, result)
        if (gl.getError() !== gl.NO_ERROR) throw Error('Invalid flight pass')
        return result
      }
      const samples = () => {
        const offsets = []
        for (let y = -295; y < 296; y++)
          for (let x = -295; x < 295; x++)
            if (x * x + y * y < 295 ** 2) offsets.push(4 * ((y + size / 2) * size + x + size / 2))
        return offsets
      }
      const points = samples()
      function stats(view) {
        let sum = 0,
          clip = 0,
          white = 0,
          night = 0,
          blue = 0,
          contrast = 0
        for (const i of points) {
          const r = view[i],
            g = view[i + 1],
            b = view[i + 2],
            l = 0.2126 * r + 0.7152 * g + 0.0722 * b
          sum += l
          if (Math.min(r, g, b) >= 248) clip++
          if (Math.min(r, g, b) >= 174 && Math.max(r, g, b) < 249) white++
          if (l < 46) night++
          if (b > 1.5 * r && b > 100 && b > 1.18 * g) blue++
          contrast += Math.abs(view[i + 1] - view[i + 5])
        }
        return Object.fromEntries(
          Object.entries({ mean: sum, clip, white, blue, night, contrast }).map(([k, v]) => [
            k,
            v / points.length,
          ]),
        )
      }
      function delta(a, b, offset = 0) {
        let sum = 0
        for (const i of points) for (let j = 0; j < 3; j++) sum += Math.abs(a[i + j] - b[i + j + offset])
        return sum / (3 * points.length)
      }
      u.center.value.set(0, 0, 1)
      u.ink.value.setRGB(0.21, 0.53, 0.91)
      u.air.value = 1
      u.radius.value = 0.516
      u.rockRadius.value = 5665
      u.aa.value = 0.00219
      u.spin.value = 0.6546116
      u.tilt.value = 0.16647
      const rows = []
      for (const [terrain, key, cinema] of [
        [0, 'pelagos', 1],
        [7, 'verdant', 1],
        [0, 'pelagos', 2],
        [7, 'verdant', 2],
      ]) {
        const t = await new Promise((resolve, reject) => {
          const tex = skyTexture(
            key,
            true,
            () => resolve(tex),
            () => reject(Error(key)),
          )
        })
        u.kind.value = terrain
        u.relief.value = t
        const clouds = (d) => setClouds(u, { type: 'planet', terrain, radius: u.rockRadius.value }, 356, d)
        clouds(1)
        u.toSun.value.set(-0.54, 0.16, -0.95).normalize()
        u.cinema.value = 0
        const survey = draw()
        u.cinema.value = cinema
        const normal = draw()
        u.stellarTime.value += 902.5
        const repeat = draw()
        u.sensorShift.value.set(6 / size, 10 / size)
        const moved = draw()
        u.sensorShift.value.set(0, 0)
        const motion = delta(normal, moved, -4 * (3 + 5 * size))
        const steady = delta(normal, repeat)
        u.cinema.value = 1
        clouds(0.45)
        const phone = draw()
        clouds(0)
        const saver = draw()
        u.cinema.value = cinema
        clouds(1)
        u.toSun.value.set(0, 0, 1)
        const night = draw()
        u.toSun.value.set(0, 0, -1)
        const sun = draw()
        u.shadowAxis.value.set(0, 0, -1, 20)
        u.shadowMiss.value.set(0, 0, 0, 2)
        u.shadowScale.value.set(1e-5, 0.002)
        const occulted = draw()
        u.shadowAxis.value.setScalar(0)
        u.shadowMiss.value.setScalar(0)
        u.shadowScale.value.setScalar(0)
        rows.push({
          terrain,
          cinema,
          motion,
          steady,
          survey: stats(survey),
          normal: stats(normal),
          phone: stats(phone),
          saver: stats(saver),
          night: stats(night),
          sun: stats(sun),
          occulted: stats(occulted),
          detail: delta(normal, phone),
        })
        t.dispose()
      }
      u.airNoise.value.dispose()
      disc.material.dispose()
      disc.geometry.dispose()
      gpu.dispose()
      return rows
    })
    console.log(JSON.stringify(report, (k, v) => (typeof v === 'number' ? +v.toFixed(5) : v), 1))
    assert.equal(errors.length, 0)
    for (const r of report) {
      for (const v of [r.normal, r.phone, r.saver, r.sun]) {
        assert(v.mean > 62 && v.mean < 213)
        assert(v.clip < 0.001)
        assert(v.contrast > 1.2)
      }
      assert(r.normal.white > 0.012)
      assert(r.normal.clip < r.survey.clip)
      assert(r.night.mean < 0.45 * r.normal.mean)
      assert(r.occulted.mean < 0.55 * r.sun.mean)
      assert(r.steady < 0.01 && r.motion < 0.48)
      assert(r.detail > 0.8)
      if (r.terrain === 0) assert(r.normal.blue > 0.05)
    }
    console.log('PASS ocean and oasis exposure, eclipse, camera pan, reduced clouds and night side')
  },
  { serverBinary: process.env.SW_SYSTEM_SERVER },
)
