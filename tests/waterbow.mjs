import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { dispersion, deflection } from '../tools/ship/waterbow.mjs'
import { angles, bounds, bins, levels } from '../web/prismtable.js'
import { unitPoint } from '../web/geodesy.js'
import { overlooks } from '../web/overlook.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

execFileSync(process.execPath, ['tools/ship/waterbow.mjs'], {
  cwd: new URL('../', import.meta.url),
  stdio: 'inherit',
})
assert(Math.abs(dispersion(589.3) - 1.333) < 0.0005)
const spectrum = Buffer.from(angles, 'base64')
assert.equal(spectrum.length, 4 * bins * levels)
const deg = 180 / Math.PI
function peak(row, channel, lo, hi) {
  let high = -Infinity,
    angle
  for (let i = 0; i < bins; i++) {
    const a = deg * Math.acos(bounds[0] + ((bounds[1] - bounds[0]) * (i + 0.5)) / bins)
    const y = spectrum[(row * bins + i) * 4 + channel]
    if (a >= lo && a <= hi && y > high) {
      high = y
      angle = a
    }
  }
  return { high, angle }
}
let worst = 0
for (let wave = 380; wave <= 740; wave += 5) {
  const n = dispersion(wave)
  assert(n > dispersion(wave + 5))
  for (const order of [1, 2]) {
    // Independent stationary angle of the deflection curve.
    const j = order + 1
    const incident = Math.acos(Math.sqrt((n * n - 1) / (j * j - 1)))
    const tangent = deflection(incident, n, order)
    for (const d of [-0.01, 0.01]) {
      const p = deflection(incident + d, n, order)
      assert(order === 1 ? p < tangent : p > tangent)
    }
    const delta = deflection(incident + 1e-6, n, order) - deflection(incident - 1e-6, n, order)
    worst = Math.max(worst, Math.abs(delta))
  }
}
assert(worst < 1e-10)
const primary = [0, 1, 2].map((i) => peak(0, i, 39, 44))
const secondary = [0, 1, 2].map((i) => peak(0, i, 49, 55))
assert(primary[0].angle > 41.75 && primary[0].angle < 42.3)
assert(primary[2].angle > 40 && primary[2].angle < 41.3)
for (let i = 0; i < 2; i++) {
  assert(primary[i].angle > primary[i + 1].angle)
  assert(secondary[i].angle < secondary[i + 1].angle)
}
for (let i = 0; i < 3; i++) {
  assert(secondary[i].high < primary[i].high * 0.32)
  assert(peak(0, i, 44, 49).high === 0)
  assert(peak(levels - 1, i, 39, 44).high < primary[i].high * 0.5)
}
const [chart] = await chartworld('overfallProof')
const view = overlooks(chart).find((p) => p.key === 'bowview')
assert(view)
const sun = unitPoint(chart.sun)
const camera = unitPoint(view.at, chart.radius + 86)
const at = unitPoint(view.focus.at, chart.radius + view.focus.h)
const ray = camera.map((x, i) => x - at[i])
const separation = deg * Math.acos(ray.reduce((s, q, i) => s + q * sun[i], 0) / Math.hypot(...ray))
assert(separation > 38 && separation < 45, separation)
console.log({ primary, secondary, separation, worst })
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1190, 720, 0)
    const metrics = await p.evaluate(compare)
    console.log(metrics)
    assert(metrics.outside === 0)
    assert(metrics.unlit === 0)
    assert(metrics.night === 0)
    assert(metrics.core < metrics.fine && metrics.core > 0)
    assert(metrics.fog < metrics.fine && metrics.fog > 0)
    assert(metrics.fine > 70 && metrics.secondary > 3 && metrics.secondary < metrics.fine * 0.42)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function compare() {
  const T = await import('three')
  const { sprayLight, bowShader } = await import('./waterbow.js')
  const renderer = new T.WebGLRenderer()
  const w = 2048
  const image = new T.WebGLRenderTarget(w, 6)
  const plane = new T.PlaneGeometry(2, 2)
  const map = sprayLight()
  const mat = new T.ShaderMaterial({
    uniforms: { scattering: { value: map } },
    vertexShader: 'void main(){ gl_Position=vec4(position,1.); }',
    fragmentShader: `
    #define CLOUDLET
    vec3 sprayOrigin,sprayEye,spraySun,sprayRay,daylight;
    ${bowShader}
    void main(){
      float a=radians(31.+gl_FragCoord.x*32./2048.);
      float row=floor(gl_FragCoord.y);
      daylight=vec3(0.,row==3.?-1.:1.,0.);
      sprayRay=vec3(sin(a),-cos(a)*daylight.y,0.);
      sprayOrigin=row==1.?vec3(0.):vec3(3.,3.,0.);
      sprayEye=-sprayRay;
      spraySun=daylight;
      vec3 tone=radianceOfSpray(vec3(.32),vec3(1.),row==2.?0.:1.,row==4.?6.:.3);
      gl_FragColor=vec4(tone,1.);
    }
   `,
  })
  try {
    const scene = new T.Scene(),
      eye = new T.Camera(),
      m = new T.Mesh(plane, mat)
    m.frustumCulled = false
    scene.add(m)
    renderer.setRenderTarget(image)
    renderer.render(scene, eye)
    const out = new Uint8Array(w * 6 * 4)
    renderer.readRenderTargetPixels(image, 0, 0, w, 6, out)
    function contrast(row, lo = 31, hi = 63) {
      let high = 0
      for (let x = (lo - 31) * 64; x < (hi - 31) * 64; x++) {
        const k = 4 * (x + w * row)
        const r = out[k],
          g = out[k + 1],
          b = out[k + 2]
        if (out[k + 3] !== 255) throw Error('missing spectral pixel')
        high = Math.max(high, Math.max(r, g, b) - Math.min(r, g, b))
      }
      return high
    }
    return {
      fine: contrast(0, 39, 44),
      secondary: contrast(0, 49, 55),
      core: contrast(1, 39, 44),
      unlit: contrast(2),
      night: contrast(3),
      fog: contrast(4, 39, 44),
      outside: Math.max(contrast(0, 31, 32), contrast(0, 45, 49), contrast(0, 62, 63)),
    }
  } finally {
    plane.dispose()
    map.dispose()
    mat.dispose()
    image.dispose()
    renderer.dispose()
  }
}
