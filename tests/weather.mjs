// Verify the height intersections and the inertial weather field on the
// same GL implementation as the pilot. Measure colour and alpha separately.
import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { stars, wayAt } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { reflectedGain } from '../web/solarflux.js'
import { game } from './harness.mjs'
const au = 149597870.7
let checked = 0,
  floor = Infinity,
  ocean = 0,
  oasis = 0
const radii = [Infinity, 0]
for (const a of stars) {
  const harbor = fieldAt(a.id, 0),
    gate = fieldAt(a.id, a.gates[0])
  for (const [i, b] of harbor.bodies.entries()) {
    const g = reflectedGain(harbor.light, b)
    const xyz = a.bodies[i],
      d = Math.hypot(xyz[0], xyz[1], xyz[2])
    const expected = a.star === 5 ? 1 : 0.55 + 0.9 / (1 + (d / au) ** 0.44)
    assert(Math.abs(g - expected) < 1e-14)
    assert.equal(g, reflectedGain(gate.light, gate.bodies[i]))
    checked++
    const terrain = wayAt(a, i + 5)[4]
    if (terrain !== 0 && terrain !== 7) continue
    assert.equal(b.type, 'planet')
    if (terrain === 0) ocean++
    else oasis++
    radii[0] = Math.min(radii[0], b.radius)
    radii[1] = Math.max(radii[1], b.radius)
    for (const w of a.ways) {
      const altitude = Math.hypot(w[0] - xyz[0], w[1] - xyz[1], w[6] - xyz[2]) - b.radius
      floor = Math.min(floor, altitude - (terrain === 0 ? 12 : 10.8))
    }
  }
}
assert.deepEqual([checked, ocean, oasis], [83696, 1024, 2509])
assert(floor > 100)
console.log('PASS station/gate exposure agreement and clearance above cloud tops', {
  checked,
  ocean,
  oasis,
  floor,
  radii,
})
await game(async (pilot) => {
  const { p } = await pilot(1200, 788)
  const report = await p.evaluate(
    async ({ radii, capture }) => {
      const T = await import('three')
      const { surfaceLibrary, writeSphere, parameters } = await import('/telescope.js')
      const { fieldAt } = await import('/parallax.js')
      const { setClouds } = await import('/clouddeck.js')
      const gpu = new T.WebGLRenderer({
        preserveDrawingBuffer: true,
        alpha: true,
        premultipliedAlpha: false,
      })
      const gl = gpu.getContext()
      const w = 512,
        h = 384
      gpu.setSize(w, h)
      const u = Object.fromEntries(
        Object.entries(parameters()).map(([key, value]) => [key, { value }]),
      )
      u.toWorld = { value: new T.Matrix3() }
      u.slope = { value: new T.Vector2(1, 1) }
      u.sampleMode = { value: 0 }
      const paint = new T.TextureLoader()
      const textures = await Promise.all(
        ['pelagos', 'verdant'].map((key) => paint.loadAsync('/media/' + key + '.webp')),
      )
      const vert = `varying vec2 xy;void main(){xy=position.xy;gl_Position=vec4(xy,0.,1.);}`
      const frag =
        surfaceLibrary +
        `
uniform float sampleMode;
void main(){
  if(sampleMode<1.5) {
    float h=sampleMode<.5?cloudDeck.x:cloudDeck.y;
    float c=xy.x*.5+.5;
    vec3 n=vec3(0.,0.,1.);
    vec3 d=vec3(sqrt(max(0.,1.-c*c)),0.,c);
    vec3 p=deckHit(n,d,h);
    float t=floor(length(p-n)*rockRadius*100.+.5);
    float error=abs((length(p)-1.)*rockRadius-h);
    gl_FragColor=vec4(floor(t/256.),mod(t,256.),floor(10000.*error+.5),255.)/255.;
    return;
  }
  if(sampleMode<4.5){
    // Every ray hits the SAME location in the upper bank even though
    // the camera and the surface point are different.
    vec3 n=normalize(vec3(xy*.48,1.));
    vec3 tangent=normalize(cross(n,vec3(0.,1.,0.)));
    vec3 view=normalize(n+(sampleMode-3.)*2.5*tangent);
    float r=1.+cloudDeck.y/rockRadius;
    float b=r*dot(view,n);
    float z=(r*r-1.)/(b+sqrt(b*b-(r*r-1.)));
    vec3 start=normalize(n*r-view*z);
    vec3 contact=normalize(deckHit(start,view,cloudDeck.y));
    gl_FragColor=vec4(vapourMap(contact,1.,true).xx,0.,1.);
    return;
  }
  vec2 pos=xy*vec2(4./3.,1.)*(sampleMode==5.?1.09:.142);
  float r=length(pos);
  vec3 n=normalize(vec3(pos,sqrt(max(0.,1.-r*r))));
  vec4 result=planet(r,n,vec3(0.,0.,-1.));
  gl_FragColor=result;
}`
      const geom = new T.PlaneGeometry(2, 2)
      const m = new T.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag })
      const quad = new T.Mesh(geom, m),
        camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 10)
      const render = (mode) => {
        u.sampleMode.value = mode
        gpu.render(quad, camera)
        const a = new Uint8Array(w * h * 4)
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a)
        return a
      }
      const field = fieldAt(0, 0)
      const pictures = {}
      let maxKm = 0,
        residualKm = 0,
        profiles = 0
      const changes = []
      for (const [index, way] of [7, 11].entries()) {
        const b = field.byKey.get('b' + way)
        writeSphere(u, field, b, [0, 0, 1], () => textures[index], 1000)
        const decks = u.cloudDeck.value
        for (const radius of [...radii, b.radius]) {
          u.rockRadius.value = radius
          for (const [mode, alt] of [decks.x, decks.y].entries()) {
            const a = render(mode)
            for (let x = 0; x < w; x++) {
              const c = (x + 0.5) / w
              const expected =
                Math.sqrt((radius + alt) ** 2 - radius ** 2 * (1 - c * c)) - radius * c
              maxKm = Math.max(maxKm, Math.abs((a[x * 4] * 256 + a[x * 4 + 1]) / 100 - expected))
              residualKm = Math.max(residualKm, a[x * 4 + 2] / 1e4)
              profiles++
            }
          }
        }
        const stable = render(3)
        let drift = 0,
          peak = 0,
          wrong = 0
        for (const mode of [2, 4]) {
          const oblique = render(mode)
          for (let i = 0; i < stable.length; i += 4) {
            const d = Math.abs(stable[i] - oblique[i])
            drift += d
            peak = Math.max(peak, d)
            if (d > 1) wrong++
          }
        }

        const mismatch = drift / (w * h * 2)
        u.toSun.value.set(0.82, -0.24, 0.51).normalize()
        for (const mode of [5, 6]) {
          const r = h / (2 * (mode === 5 ? 1.09 : 0.142))
          u.aa.value = 0.78 / r
          const surface = (quality) => {
            setClouds(u, b, r, quality)
            return render(mode)
          }
          const base = surface(0)
          const small = surface(0.45)
          const full = surface(1)
          let alpha = 0,
            total = 0,
            sum = 0,
            pale = 0,
            thin = 0
          for (let i = 0; i < full.length; i += 4) {
            if (base[i + 3] !== full[i + 3] || base[i + 3] !== small[i + 3]) alpha++
            if (full[i + 3] !== 255) continue
            const d = Math.abs(base[i + 1] - full[i + 1])
            if (d >= 4) total++
            if (full[i + 1] >= 250) pale++
            if (Math.abs(small[i + 1] - full[i + 1]) >= 4) thin++
            sum += d
          }
          if (capture)
            pictures['layer-' + way + '-' + mode] = gpu.domElement
              .toDataURL('image/jpeg', 0.96)
              .split(',')[1]
          changes.push({ way, mode, alpha, total, sum, pale, thin, peak, wrong, mismatch })
        }
      }
      const disabled = []
      for (const [b, size, detail] of [
        [field.byKey.get('b7'), 20, 1],
        [field.byKey.get('b7'), 660, 0],
        [field.light, 200, 1],
        [field.byKey.get('b5'), 900, 1],
      ]) {
        setClouds(u, b, size, detail)
        disabled.push(u.cloudDeck.value.z === 0 && !u.weather.value)
      }
      const error = gl.getError()
      geom.dispose()
      m.dispose()
      textures.forEach((t) => t.dispose())
      gpu.dispose()
      return { pictures, checks: { profiles, maxKm, residualKm, changes, disabled, error } }
    },
    { radii, capture: !!process.env.SW_TEST_ARTIFACTS },
  )
  for (const [key, data] of Object.entries(report.pictures)) {
    await writeFile(join(process.env.SW_TEST_ARTIFACTS, key + '.jpg'), Buffer.from(data, 'base64'))
  }
  const { profiles, maxKm, residualKm, changes, disabled, error } = report.checks
  console.log(JSON.stringify(report.checks, null, 1))
  assert.equal(error, 0)
  assert(maxKm < 0.015 && residualKm < 0.004 && profiles === 6144)
  assert(disabled.every(Boolean))
  for (const row of changes) {
    assert.equal(row.alpha, 0)
    assert(row.total > 1000 && row.thin > 300 && row.sum > 15000)
    assert(row.mismatch < 0.08 && row.wrong < 8)
  }
  console.log(
    'PASS two cloud levels, real ray lengths, inertial pattern, reduced sampling, unchanged opaque limb',
  )
})
