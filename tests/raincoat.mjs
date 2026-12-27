import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart, line } = await chartworld('hoofProof')
const poses = [3, 3, 4].map((kind, i) => {
  const small = i === 1
  const rows = line.flat().filter((v) => v.kind === kind && !!v.small === small)
  return [rows[0], rows[Math.floor(rows.length * 0.77)]]
})
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1080, 760, 0)
    const [caps, slopes, errorsInSlope, distant] = await p.evaluate(verifyCaps)
    console.log('Rain drops', { caps, slopes, errorsInSlope, distant })
    assert(caps > 200 && caps < 2000 && slopes > 200 && slopes < 2000)
    assert.equal(errorsInSlope, 0)
    assert.equal(distant, 0)
    const test = await p.evaluate(compare, { chart, poses })
    console.log('Rain coats', test)
    assert.equal(test.gl, 0)
    assert.equal(test.plates.length, 6)
    for (const r of test.plates) {
      assert.equal(r.replayed, 0)
      assert.equal(r.afterRain, 0)
      assert(r.darker > 1200 && r.lighter > 400 && r.peak > 20)
      assert(r.wet > r.damp && r.damp > 0)
      assert(r.drops > 250 && r.film > 10000 && r.film > r.drops && r.glare > 10)
    }
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

// Hold the sky, camera and motion fixed while the coat accumulates
// water. Changing rainfall alone must not reset the surface history.
async function compare({ chart, poses }) {
  const T = await import('three')
  const { Crust } = await import('./crust.js')
  const { coatReflection } = await import('./raincoat.js')
  const { tine, tineMesh } = await import('./tine.js')
  const { bristle, bristleMesh } = await import('./bristle.js')
  const models = await Promise.all([tineMesh(), bristleMesh()])
  const field = new Crust(chart)
  const storm = { value: new T.Vector4() }
  const renderer = new T.WebGLRenderer({ antialias: true })
  const w = 960,
    h = 684
  renderer.setSize(w, h, false)
  const gl = renderer.getContext(),
    scene = new T.Scene()
  const cam = new T.PerspectiveCamera(31, w / h, 0.01, 300)
  const sun = new T.DirectionalLight(0xffead7, 2.33)
  const rim = new T.DirectionalLight(0xb2e4f9, 3.19)
  sun.position.set(-2, 4, 5)
  rim.position.set(1, 1, -1)
  scene.add(sun, rim, new T.HemisphereLight(0xd1e5ff, 0xa98a7e, 1.46))
  const plates = []
  const render = (rain, wet) => {
    storm.value.set(rain, 0.48, wet, 0.31)
    renderer.render(scene, cam)
    const a = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a)
    return a
  }
  try {
    for (const row of poses) {
      const deer = row[0].kind === 3
      const animal = (deer ? tine : bristle)(models[deer ? 0 : 1], { storm }, row[0].small)
      // Switch off first the bead highlights, then the entire film
      // reflection. Keep the wet colour, roughness and normals intact.
      const material = animal.rig.material
      const compile = material.onBeforeCompile
      const omit = { value: 0 }
      material.onBeforeCompile = (s, device) => {
        compile.call(material, s, device)
        s.uniforms.omit = omit
        s.fragmentShader =
          'uniform float omit;\n' +
          s.fragmentShader.replace(coatReflection, `if(omit>0.)coatBead=0.;if(omit<2.){${coatReflection}}`)
      }
      scene.add(animal.rig)
      const unit = row[0].small ? 0.59 : 1
      const height = (deer ? 2.72 : 2.12) * unit
      for (const [i, v] of row.entries()) {
        const dist = (deer ? 9.2 : 7.8) * unit
        const yaw = i ? 1.33 : -1.16
        animal.pose(34 + i, v, field)
        cam.position.set(Math.sin(yaw) * dist, height + 0.73 * unit, Math.cos(yaw) * dist)
        cam.lookAt(0, height, 0)
        const dry = render(0, 0),
          mist = render(0.28, 0.24),
          coat = render(0.92, 0.97)
        const clear = render(0, 0.97),
          again = render(0, 0)
        omit.value = 1
        const filmOnly = render(0.92, 0.97)
        omit.value = 2
        const matte = render(0.92, 0.97)
        omit.value = 0
        let darker = 0,
          film = 0,
          drops = 0,
          glare = 0,
          lighter = 0,
          wet = 0,
          damp = 0,
          replayed = 0,
          afterRain = 0,
          peak = 0
        for (let k = 1; k < dry.length; k += 4) {
          const d = coat[k] - dry[k]
          if (filmOnly[k] - matte[k] > 1) film++
          if (coat[k] - filmOnly[k] > 3) drops++
          glare = Math.max(glare, coat[k] - filmOnly[k])
          if (d < -3) darker++
          if (d > 3) lighter++
          wet += Math.abs(d)
          damp += Math.abs(mist[k] - dry[k])
          peak = Math.max(peak, Math.abs(d))
          if (again[k] !== dry[k]) replayed++
          if (clear[k] !== coat[k]) afterRain++
        }
        plates.push({ darker, lighter, wet, damp, peak, replayed, afterRain, drops, film, glare })
      }
      scene.remove(animal.rig)
      animal.dispose()
    }
    return { plates, gl: gl.getError() }
  } finally {
    renderer.dispose()
  }
}

// Check the water height field in the same shader language as the
// animals. A coarse pixel must not resolve individual drops. For a
// fine pixel, compare all three components against the cap height.
async function verifyCaps() {
  const T = await import('three')
  const { waterOnFur } = await import('./raincoat.js')
  const w = 256,
    h = 128
  const renderer = new T.WebGLRenderer()
  const target = new T.WebGLRenderTarget(w, h, { depthBuffer: false })
  const scene = new T.Scene()
  const mat = new T.ShaderMaterial({
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      const vec4 life=vec4(0.,0.,.37,0.);
      ${waterOnFur}
      const float h=.000016;
      const float pixel=.004;
      float slope(vec3 at,vec3 axis) {
        return (beadRelief(at+h*axis,pixel).w-beadRelief(at-h*axis,pixel).w)/(2.*h);
      }
      void main() {
        vec2 p=gl_FragCoord.xy;
        vec3 at=vec3(p*vec2(.0018,.0037),fract(dot(p,vec2(.0537,.1273)))*.6)-.25;
        vec4 bead=beadRelief(at,pixel);
        vec3 d=vec3(slope(at,vec3(1,0,0)),slope(at,vec3(0,1,0)),slope(at,vec3(0,0,1)));
        // A central difference can cross the cap rim, where only
        // the first derivative is continuous.
        float eps=bead.w<.0001 ? .028 : .015;
        bool close=length(bead.xyz-d)<eps && bead.w>=0. && bead.w<.236;
        gl_FragColor=vec4(step(.001,bead.w),step(.05,length(bead.xyz)),
                          close ? 0. : 1.,length(beadRelief(at,.08))==0. ? 0. : 1.);
      }
    `,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat)
  mesh.frustumCulled = false
  scene.add(mesh)
  const data = new Uint8Array(w * h * 4)
  try {
    renderer.setRenderTarget(target)
    renderer.render(scene, new T.Camera())
    renderer.readRenderTargetPixels(target, 0, 0, w, h, data)
    const hits = [0, 0, 0, 0]
    for (let i = 0; i < data.length; i++) if (data[i]) hits[i % 4]++
    return hits
  } finally {
    mesh.geometry.dispose()
    mat.dispose()
    target.dispose()
    renderer.dispose()
  }
}
