import { game } from './harness.mjs'
import assert from 'node:assert/strict'

// Render probe normals in 2x2 blocks, keeping the actual shader and the
// projected pixel filter while avoiding derivatives across samples.
await game(async (pilot) => {
  const { p } = await pilot(1270, 805)
  const stats = await p.evaluate(async () => {
    const T = await import('three')
    const { stars } = await import('/galaxy.js')
    const { surfaceProbes, systemShadows, sunlightOn } = await import('/penumbra.js')
    const { shadowShader } = await import('/shadowshader.js')
    const { parameters, writeSphere } = await import('/telescope.js')
    const size = 20,
      n = size * size
    const gpu = new T.WebGLRenderer({ antialias: false })
    gpu.setSize(2 * size, 2 * size)
    const gl = gpu.getContext()
    const points = new Float32Array(n * 4)
    const image = new T.DataTexture(points, size, size, T.RGBAFormat, T.FloatType)
    const u = Object.fromEntries(
      Object.entries({ ...parameters(), samples: image }).map(([k, value]) => [k, { value }]),
    )
    const geom = new T.PlaneGeometry(2, 2)
    const material = new T.ShaderMaterial({
      uniforms: u,
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `const float PI=3.14159265359;
      uniform sampler2D samples;
      ${shadowShader}
      void main(){
        vec3 n=texelFetch(samples,ivec2(gl_FragCoord.xy*.5),0).xyz;
        float v=shadowLight(n);
        vec2 hi=vec2(floor(v*255.)/255.,fract(v*255.));
        gl_FragColor=vec4(hi,0.,1.);
      }`,
      blending: T.NoBlending,
      depthWrite: false,
      depthTest: false,
    })
    const scene = new T.Scene(),
      mesh = new T.Mesh(geom, material)
    mesh.frustumCulled = false
    scene.add(mesh)
    const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 10)
    const data = new Uint8Array(n * 16)
    const stats = { targets: 0, clear: 0, dark: 0, partial: 0, maxErr: 0, mean: 0, count: 0 }
    for (const star of stars)
      for (const [way, list] of systemShadows(star.id)) {
        const shadow = list[0],
          samples = surfaceProbes(shadow, 350)
        const w = star.ways[way]
        const b = {
          type: w[3] ? 'moon' : 'planet',
          way,
          half: 1,
          radius: shadow.radius,
          tint: '#ffffcc',
          terrain: w[4],
        }
        writeSphere(u, star, b, [0, 0, 1], () => null, 100)
        if (!(u.shadowAxis.value.w > 0)) throw Error('missing caster')
        samples.forEach((p, i) => points.set(p, 4 * i))
        image.needsUpdate = true
        gpu.render(scene, cam)
        gl.readPixels(0, 0, 2 * size, 2 * size, gl.RGBA, gl.UNSIGNED_BYTE, data)
        stats.targets++
        for (let i = 0; i < samples.length; i++) {
          const { fraction: f, cosine } = sunlightOn(shadow, samples[i])
          if (cosine <= 0) continue
          const pos = 8 * (i % size) + 16 * size * Math.floor(i / size)
          const result = (data[pos] + data[pos + 1] / 255) / 255
          const err = Math.abs(f - result)
          stats[f === 0 ? 'dark' : f === 1 ? 'clear' : 'partial']++
          stats.mean += err
          stats.count++
          if (err > stats.maxErr) {
            stats.maxErr = err
            stats.worst = [star.id, way, i, f, result]
          }
        }
      }
    stats.mean /= stats.count
    writeSphere(
      u,
      stars[0],
      { type: 'planet', way: 7, terrain: 0, tint: '#ffffff', radius: 1, half: 0.2 },
      [0, 0, 1],
      () => null,
      150,
    )
    if (u.shadowAxis.value.w !== 0) throw Error('stale shadow')
    geom.dispose()
    material.dispose()
    image.dispose()
    gpu.dispose()
    return stats
  })
  console.log(stats)
  assert.equal(stats.targets, 251)
  assert.ok(stats.clear > 1000 && stats.dark > 1000 && stats.partial > 1000)
  assert.ok(stats.maxErr < 0.002 && stats.mean < 0.00004)
  console.log('PASS footprint shader vs independent projected stellar integral')
})
