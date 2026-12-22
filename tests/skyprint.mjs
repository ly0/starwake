// Follow sunlight through moving local frames, including across the date
// line, at both poles and over a planet too large for float32 positions.
import assert from 'node:assert/strict'
import * as T from 'three'
import { basis, offsetPoint } from '../web/crust.js'
import { localPoint } from '../web/terrainkit.js'
import { ridgeMatrix } from '../web/hillshade.js'
import { cloudFrame } from '../web/skyprint.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

const phase = new T.Vector4(),
  normal = new T.Vector4(),
  x = new T.Vector3(),
  y = new T.Vector3()
let cases = 0,
  residual = 0,
  radial = 0
const half = 3584,
  range = 14500
for (const radius of [380000, 5220000, 82000000])
  for (const origin of [
    [1.57078, 3.14],
    [-1.57077, 0.7],
    [-0.14, Math.PI - 0.00001],
    [0.761, -1.3],
  ])
    for (const star of [[1.236, -0.679], [-1.42, 2.13], [0.113, 0.04], origin]) {
      const sun = basis(star)
      for (const floor of [-137, 0, 458, 3012, 6160, 8980]) {
        const point = offsetPoint(origin, 1849, 3202, radius)
        let reference
        for (let j = 0; j <= 64; j++) {
          const at = offsetPoint(origin, j * 127.2, j * 135.19, radius)
          const height = 523 + j * 18
          const here = localPoint(basis(at), radius, point, floor)
          here[1] -= height
          const matrix = ridgeMatrix(at, height, radius, sun)
          cloudFrame(matrix, half, range, radius, height, phase, normal, x, y)
          const r = new T.Vector3(...here).applyMatrix4(matrix).multiply(new T.Vector3(half, half, -range))
          r.x -= phase.x
          r.y -= phase.y
          const chord = r.dot(new T.Vector3(normal.x, normal.y, normal.z)) + r.lengthSq() * normal.w
          const recovered = (2 * chord) / (1 + Math.sqrt(1 + 4 * normal.w * chord))
          radial = Math.max(radial, Math.abs(recovered - floor))
          const center = [(r.x + phase.z) / 56, (r.y + phase.w) / 56]
          reference ??= center
          for (let k = 0; k < 2; k++) {
            const d = center[k] - reference[k]
            residual = Math.max(residual, Math.abs(d - Math.round(d)))
          }
          cases++
        }
      }
    }
console.log({ cases, residual, radial })
assert(residual < 1e-6 && radial < 1e-5)
if (!process.argv.includes('--data')) {
  const { chart, routes } = await chartworld('cameraProof')
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1216, 806, 0)
      const result = await p.evaluate(sunBeams, { chart, state: routes[0][0] })
      console.log('clouds', result)
      if (process.argv.includes('--require-device')) assert.equal(result.mode, 'high')
      assert.equal(result.gl, 0)
      assert.equal(result.columns, 512 * 512)
      assert(result.clear > 1000 && result.covered > 1000 && result.receivers >= 5)
      assert.equal(result.wrong, 0)
      assert.equal(result.stale, 0)
      assert(result.changed > 1000)
      assert(result.smallest >= 0 && result.largest < 18 && result.error < 1.1)
      assert(result.floors[0] < 110 && result.floors[5] === 255 && result.floors[6] === 255)
      assert(Math.abs(result.dx) + Math.abs(result.dy) > 3)
      assert(result.mean < 0.27 && result.maxDiff < 13)
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}

async function sunBeams({ chart, state }) {
  const T = await import('three')
  const { landscape } = await import('./landscape.js')
  const { offsetPoint, basis } = await import('./crust.js')
  const { solarMask } = await import('./skyprint.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'auto'),
    gl = view.gl
  const size = 512
  try {
    view.resize(992, 612, 1)
    const home = chart.sites[0].at
    Object.assign(state, {
      at: home,
      height: view.c.level(home) + 91,
      skids: 84.373,
      yaw: 0,
      speed: 0,
      groundSpeed: 0,
      pitch: 0,
      bank: 0,
      boost: false,
      vs: 0,
      auto: false,
    })
    await view.prepare(state, 'max')
    view.lens(true)
    function draw(t = 2710) {
      view.render(state, t, {
        cut: true,
        force: true,
        preload: 'max',
        quality: 'high',
        weather: { seconds: t, preset: 'clear' },
      })
    }
    for (let i = 0; i < 220; i++) {
      draw(2709)
      if (i > 2 && view.lightStatus() !== 'warming') break
      await new Promise(requestAnimationFrame)
    }
    draw()
    let u
    view.scene.traverse((node) => {
      if (node.material?.uniforms?.cloudLoss) u = node.material.uniforms
    })
    if (!u?.beamAmount.value) throw Error('daylight receiver')
    const target = u.cloudLoss.value.renderTarget
    if (target.width !== size || target.height !== size) throw Error('cloud extent')
    const read = () => {
      const data = new Uint8Array(size * size * 4)
      gl.readRenderTargetPixels(target, 0, 0, size, size, data)
      return data
    }
    const reference = read()
    const sun = basis(chart.sun)
    // Project the same world-space footprint on to each successive
    // light plane. A move by a few cells only changes array indices.
    const center = () => {
      const at = basis(state.at)
      return [sun.e, sun.n].map((q) =>
        Math.round((q.reduce((s, v, k) => s + v * at.u[k], 0) * chart.radius) / 56),
      )
    }
    const first = center()
    const receivers = new Set()
    view.scene.traverse((node) => {
      const m = node.material,
        s = m && gl.properties.get(m).uniforms
      if (s?.cloudLoss === u.cloudLoss) receivers.add(m)
    })
    view.drag(1.481, -0.027)
    draw()
    const turn = read()
    draw(2716)
    const advance = read()
    let changed = 0,
      wrong = 0,
      stale = 0,
      peak = 0,
      clear = 0,
      covered = 0
    for (let i = 0; i < reference.length; i += 4) {
      if (reference[i] > reference[peak]) peak = i
      if (reference[i] === 0) clear++
      if (reference[i] > 128) covered++
      for (let k = i; k < i + 3; k++) if (reference[k] < reference[k + 1]) wrong++
      for (let k = i; k < i + 4; k++) {
        if (turn[k] !== reference[k]) stale++
        if (Math.abs(advance[k] - reference[k]) > 4) changed++
      }
    }
    draw()
    state.at = offsetPoint(home, 684, -373, chart.radius)
    state.height += 361
    draw()
    const second = center()
    const [dx, dy] = first.map((v, k) => v - second[k])
    const shifted = read()
    let overlap = 0,
      diff = 0,
      maxDiff = 0
    for (let row = 24; row < size - 24; row++)
      for (let column = 24; column < size - 24; column++) {
        const p = 4 * (row * size + column),
          q = p + 4 * (dy * size + dx)
        for (let k = 0; k < 4; k++) {
          const e = Math.abs(reference[p + k] - shifted[q + k])
          diff += e
          maxDiff = Math.max(maxDiff, e)
          overlap++
        }
      }
    state.at = home
    state.height -= 361
    draw()
    const strength = u.beamAmount.value
    const base = Array.from(reference.slice(peak, peak + 4))
    const levels = new T.WebGLRenderTarget(161, 1, { depthBuffer: false })
    const material = new T.ShaderMaterial({
      uniforms: {
        ...u,
        cell: { value: new T.Vector2(((peak / 4) % size) + 0.5, Math.floor(peak / (size * 4)) + 0.5) },
      },
      vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: `vec3 hillUV;uniform vec2 cell;uniform float worldR;${solarMask}
    void main(){
      float h=(gl_FragCoord.x-.5)*50.;
      vec2 q=(cell-256.)*56.-beamPhase.zw;
      float b=worldR*beamNormal.z;
      float gap=h*(2.*worldR+h)-dot(q,q)-2.*worldR*dot(beamNormal.xy,q);
      float r=gap/(b+sqrt(b*b+gap));
      hillUV=vec3((q+beamPhase.xy)/beamSize.x,-r/beamSize.y);
      gl_FragColor=vec4(throughCloud(),1.,1.,1.);
    }`,
    })
    const plate = new T.Mesh(new T.PlaneGeometry(2, 2), material)
    plate.frustumCulled = false
    gl.setRenderTarget(levels)
    gl.render(plate, new T.Camera())
    const row = new Uint8Array(161 * 4)
    gl.readRenderTargetPixels(levels, 0, 0, 161, 1, row)
    gl.setRenderTarget(null)
    levels.dispose()
    material.dispose()
    plate.geometry.dispose()
    const track = row.filter((_, k) => k % 4 === 0)
    const floors = [0, 60, 75, 95, 115, 139, 160].map((k) => track[k])
    const error = Math.max(...base.map((value, j) => Math.abs(255 - strength * value - floors[j + 1])))
    const delta = Array.from(track.slice(1)).map((v, i) => v - track[i])
    return {
      mode: view.lightStatus(),
      columns: reference.length / 4,
      base,
      floors,
      error,
      clear,
      covered,
      receivers: receivers.size,
      changed,
      wrong,
      stale,
      overlap,
      mean: diff / overlap,
      maxDiff,
      dx,
      dy,
      smallest: Math.min(...delta),
      largest: Math.max(...delta),
      gl: gl.getContext().getError(),
    }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
