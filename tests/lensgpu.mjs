// Read the renderer's actual float calculations back through RGBA8,
// without relying on a float colour-buffer or linear texture extension.
// A row per observable: order, impact phase, arm, sweep, radii, ratios.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot) => {
    const { p } = await pilot(1000, 700, 0)
    const report = await p.evaluate(async () => {
      const T = await import('three')
      const { torus, installLens } = await import('./eventhorizon.js')
      const { rayFrame, probe, holes, chooseProbe } = await import('./rayprobe.js')
      const { diskAxes, critical, pathAt } = await import('./bentlight.js')
      const dims = ['phase', 'arm', 'sweep', 'first', 'last', 'order', 'g0', 'g1']
      const N = 512
      const H = dims.length
      const texture = (data) => {
        const t = new T.DataTexture(data, N, 1, T.RGBAFormat, T.FloatType)
        t.needsUpdate = true
        return t
      }
      const input = new Float32Array(4 * N),
        impact = new Float32Array(4 * N)
      const u = {
        holeTrace: { value: null },
        holeAxes: { value: new T.Matrix3() },
        eyeRow: { value: texture(input) },
        planeRow: { value: texture(impact) },
      }
      const material = new T.ShaderMaterial({
        uniforms: u,
        depthTest: false,
        depthWrite: false,
        transparent: false,
        toneMapped: false,
        vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader: `
     uniform highp sampler2D eyeRow,planeRow;
     ${torus}
     void main(){
       ivec2 coord=ivec2(int(gl_FragCoord.x),0);
       vec4 ray=texelFetch(eyeRow,coord,0);
       vec3 v=normalize(holeAxes*ray.xyz);
       vec3 p=holeAxes*texelFetch(planeRow,coord,0).xyz;
       p=normalize(p-v*dot(p,v));
       float b=ray.w;
       vec4 hit=sheetCrossings(b,v,p);
       float arm=projectedArm(b,v,p);
       float a=hit.y>=.045&&hit.y<=1./3.?hit.y:0.;
       float c=hit.w>=.045&&hit.w<=1./3.?hit.w:0.;
       int row=int(gl_FragCoord.y);
       float value=row==0?hit.x:row==1?arm:row==2?pathEnd(rayX(b),b):
           row==3?a:row==4?c:row==5?(c>0.?floor((hit.z-hit.x)/pathPi+.5):0.):
           row==6?(a>0.?frequencyRatio(a,arm):0.):(c>0.?frequencyRatio(c,arm):0.);
       uint w=floatBitsToUint(value);
       uvec4 bytes=(uvec4(w)>>uvec4(0,8,16,24))&uvec4(255);
       gl_FragColor=vec4(bytes)/255.;
     }`,
      })
      const renderer = new T.WebGLRenderer({ alpha: false, depth: false, stencil: false, antialias: false })
      const gl = renderer.getContext()
      gl.disable(gl.DITHER)
      const target = new T.WebGLRenderTarget(N, H, { depthBuffer: false, stencilBuffer: false })
      const camera = new T.Camera(),
        scene = new T.Scene()
      const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), material)
      mesh.frustumCulled = false
      scene.add(mesh)
      const pixels = new Uint8Array(4 * H * N)
      const read = new DataView(pixels.buffer)
      const max = Array(H).fill(0),
        peak = Array(H)
      let emitting = 0,
        returns = 0,
        splits = 0,
        severe = 0
      let seed = 8796231
      function rnd() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
        return seed / 4294967296
      }
      for (const id of holes) {
        const { right, up, pole } = diskAxes(id)
        const world = (a) => right.map((r, k) => r * a[0] + up[k] * a[1] + pole[k] * a[2])
        const references = []
        for (let i = 0; i < N; i++) {
          const lat = i < 5 ? ([-90, -5, 0, 5, 90][i] * Math.PI) / 180 : Math.asin(2 * rnd() - 1)
          const phi = Math.PI * 2 * rnd()
          const frame = rayFrame(lat, phi)
          let angle = 2 * Math.PI * rnd()
          let b = i % 4 === 1 ? 1 + 10 ** (-5 * rnd()) : i % 4 === 2 ? 0.006 + 0.994 * rnd() : 0.05 + 8.94 * rnd()
          if (i < 32) {
            const preset = chooseProbe(['blue', 'return', 'red', 'return'][i % 4], lat)
            angle = Math.atan2(preset[1], preset[0])
            b = Math.hypot(...preset)
          }
          b = Math.fround(b)
          const x = Math.cos(angle),
            y = Math.sin(angle)
          const p = frame.right.map((r, k) => r * x + frame.up[k] * y)
          input.set([...world(frame.eye), b], 4 * i)
          // Include the exterior camera's radial direction in half the
          // samples. Projection onto the screen must remove this component.
          const radial = i % 2 ? 1.27 : 0
          impact.set([...world(p.map((r, k) => r + frame.eye[k] * radial)), 0], 4 * i)
          const q = probe(x * b, y * b, lat)
          const first = q.images.find((m) => !m.order),
            behind = q.images.find((m) => m.order)
          if (first) emitting++
          if (behind) returns++
          if (first && behind) splits++
          references.push({
            b,
            lat,
            angle,
            values: [
              q.phase,
              -critical * x * b * Math.cos(lat),
              pathAt(b).end,
              first?.u || 0,
              behind?.u || 0,
              behind?.order || 0,
              first?.g || 0,
              behind?.g || 0,
            ],
          })
        }
        u.eyeRow.value.needsUpdate = u.planeRow.value.needsUpdate = true
        installLens(u, id)
        renderer.setRenderTarget(target)
        renderer.render(scene, camera)
        renderer.readRenderTargetPixels(target, 0, 0, N, H, pixels)
        for (const [i, row] of references.entries())
          for (const [j, expected] of row.values.entries()) {
            const actual = read.getFloat32((j * N + i) * 4, true)
            const diff = Math.abs(actual - expected)
            if (!Number.isFinite(diff) || diff > 0.002) severe++
            if (diff > max[j]) {
              max[j] = diff
              peak[j] = [id, i, actual, expected, row.b, row.lat, row.angle]
            }
          }
      }
      target.dispose()
      mesh.geometry.dispose()
      material.dispose()
      u.eyeRow.value.dispose()
      u.planeRow.value.dispose()
      renderer.dispose()
      return {
        stars: holes.length,
        samples: N * holes.length,
        emitting,
        returns,
        splits,
        severe,
        max: Object.fromEntries(dims.map((k, i) => [k, max[i]])),
        peak,
      }
    })
    console.log(JSON.stringify(report))
    assert.equal(report.stars, 90)
    assert(report.samples === 46080 && report.emitting > 6000 && report.returns > 1000 && report.splits > 100)
    assert.equal(report.severe, 0)
    for (const [k, v] of Object.entries(report.max))
      assert(v < (k === 'phase' ? 0.0009 : 0.0003), k + ' error ' + v)
    console.log('PASS GPU sheet and CPU probe agree in inertial and screen apertures')
  },
  { states: [{ Sector: 64, Orbit: 4 }] },
)
