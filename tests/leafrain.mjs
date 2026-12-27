import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart, routes } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1152, 760, 0)
    const samples = await p.evaluate(rainBench)
    console.log('Water film', samples)
    assert.equal(samples.gl, 0)
    assert.deepEqual(samples.wet, samples.again)
    assert.deepEqual(samples.wet, samples.raining)
    assert.deepEqual(samples.covered, samples.ice)
    assert.deepEqual(samples.dark, [0, 0, 0])
    assert.deepEqual(samples.back, [0, 0, 0])
    for (let i = 0; i < 3; i++) {
      // At the same viewing angle count the retained film, both without
      // falling drops and partway through drying. A blocked sky stays dim.
      assert(samples.canopy[0][i] + 6 < samples.canopy[1][i])
      assert(samples.canopy[1][i] + 2 < samples.canopy[2][i])
      const pineRise = samples.needles[1][i] - samples.needles[0][i]
      const leafRise = samples.leaves[1][i] - samples.leaves[0][i]
      assert(pineRise > 12 && pineRise + 12 < leafRise)
      assert(samples.anglePair[1][i] > samples.anglePair[0][i] + 12)
      assert(samples.wet[i] > samples.mist[i] + 3)
      assert(samples.mist[i] > samples.dry[i] + 3)
      assert(samples.wet[i] > samples.head[i] + 5)
      assert(samples.wet[i] > samples.twig[i] + 6)
      assert(samples.wet[i] > samples.retreat[i] + 3)
      assert(samples.retreat[i] > samples.distant[i] + 6)
      assert(samples.distant[i] < samples.dry[i])
      assert(samples.shaded[i] <= samples.shadedDry[i])
      assert(samples.sun[i] > samples.drySun[i] + 6)
    }
    const rows = await p.evaluate(woodlot, { chart, state: routes[0][0] })
    console.log('Rain on foliage', rows)
    assert.equal(rows.error, 0)
    if (process.argv.includes('--require-device')) assert.equal(rows.mode, 'high')
    for (const eye of [rows.near, rows.loft]) {
      assert.equal(eye.moisture, 0.68)
      assert(eye.materials >= 2 && eye.main.changed > 10000 && eye.main.darker > 250)
      assert(eye.near.changed > 1000 && eye.far.changed > 1000)
      assert.equal(eye.repeat.changed, 0)
      assert(eye.far.delta < 0 && eye.far.brighter < eye.far.changed * 0.002)
    }
    assert(rows.near.near.brighter > 500 && rows.near.near.darker > 80)
    assert(rows.loft.main.brighter < rows.loft.main.changed * 0.002)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)
async function rainBench() {
  const T = await import('three')
  const { fadeSunShadow } = await import('./shadowfade.js')
  const { canopyLight } = await import('./canopylight.js')
  const { wetCanopy } = await import('./leafrain.js')
  const renderer = new T.WebGLRenderer()
  renderer.setSize(40, 40)
  const g = new T.PlaneGeometry(2, 2)
  const sight = new T.BufferAttribute(new Float32Array(16), 4)
  g.setAttribute('windowLight', sight)
  const paper = new T.DataTexture(new Uint8Array([201, 219, 143, 255]), 1, 1)
  paper.needsUpdate = true
  const mat = new T.MeshLambertMaterial({ color: 0x645d44, map: paper })
  const storm = { value: new T.Vector4() }
  const snow = { value: 0 }
  mat.onBeforeCompile = (s) => {
    fadeSunShadow(s)
    canopyLight(s, false)
    s.uniforms.mantle = snow
    s.fragmentShader = 'uniform float mantle;\n' + s.fragmentShader
    wetCanopy(s, storm, false, true)
  }
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 900)
  const stem = new T.InstancedMesh(g, mat, 1)
  stem.setMatrixAt(0, new T.Matrix4())
  const sky = new T.HemisphereLight(0xe5efff, 0x56523e, 1.13)
  const sun = new T.DirectionalLight(0xfff3da, 1)
  scene.add(sky, sun, stem)
  const gl = renderer.getContext()
  const bytes = new Uint8Array(4 * 4 * 4)
  function sample({
    wet = 1,
    pour = 0,
    ice = 0,
    angle = 64,
    open = 0.9,
    distance = 34,
    leaf = 0.76,
    bud = 0.24,
    ambient = 1.13,
    direct = 0,
    align = 1,
  } = {}) {
    const t = (angle * Math.PI) / 180
    for (let k = 0; k < 4; k++) {
      g.attributes.normal.setXYZ(k, 0, Math.sin(t), Math.cos(t))
      g.attributes.uv.setXY(k, leaf, bud)
      sight.setXYZW(k, 0.5, 0.5, 0.5, open)
    }
    for (const a of [g.attributes.uv, g.attributes.normal, sight]) a.needsUpdate = true
    sky.intensity = ambient
    sun.intensity = direct
    sun.position.set(0, align * Math.sin(2 * t), Math.cos(2 * t))
    camera.position.z = distance
    storm.value.set(pour, 0.7, wet, 0)
    snow.value = ice
    renderer.render(scene, camera)
    gl.readPixels(18, 18, 4, 4, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    const result = [0, 0, 0]
    for (let k = 0; k < 16; k++) for (let i = 0; i < 3; i++) result[i] += bytes[k * 4 + i] / 16
    return result
  }
  try {
    const checks = {
      dry: sample({ wet: 0 }),
      wet: sample(),
      mist: sample({ wet: 0.4 }),
      raining: sample({ pour: 1 }),
      covered: sample({ ice: 0.8 }),
      ice: sample({ ice: 0.8, wet: 0 }),
      shadedDry: sample({ wet: 0, open: 0.08 }),
      shaded: sample({ open: 0.08 }),
      retreat: sample({ distance: 198 }),
      distant: sample({ distance: 370 }),
      head: sample({ angle: 10 }),
      twig: sample({ leaf: 0.2 }),
      dark: sample({ ambient: 0 }),
      sun: sample({ ambient: 0, direct: 1.25 }),
      back: sample({ ambient: 0, direct: 1.25, align: -1 }),
      drySun: sample({ wet: 0, ambient: 0, direct: 1.25 }),
      again: sample(),
      gl: gl.getError(),
    }
    // Equal elevations for the two reflected sky rays. With zero
    // diffuse albedo only the view-angle response can separate them.
    mat.color.set(0)
    const anglePair = [sample({ angle: 18 }), sample({ angle: 72 })]
    // Isolate the atlas quadrants at equal reflectance and incidence.
    const canopy = [sample({ leaf: 0.2 }), sample({ leaf: 0.2, bud: 0.74 }), sample({ leaf: 0.76 })]
    // Opposite slopes keep the reflected light at equal height.
    // Grazing highlights should grow more slowly on needle fans.
    const needles = [8, 82].map((angle) => sample({ angle, leaf: 0.2, bud: 0.74 }))
    const leaves = [8, 82].map((angle) => sample({ angle }))
    return { ...checks, anglePair, canopy, needles, leaves, gl: gl.getError() }
  } finally {
    stem.dispose()
    mat.dispose()
    paper.dispose()
    g.dispose()
    renderer.dispose()
  }
}
// Override only the moisture sampled by the tree materials. Each side of
// the comparison retains the same world rain, wind, clock and camera.
async function woodlot({ chart, state }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'auto')
  const renderer = view.gl,
    gl = renderer.getContext()
  const w = 992,
    h = 612
  view.resize(w, h, 1)
  function changes(a, b) {
    let brighter = 0,
      darker = 0,
      delta = 0,
      peak = 0,
      changed = 0,
      total = 0
    for (let i = 0; i < a.length; i += 4) {
      const r = a[i] - b[i],
        g = a[i + 1] - b[i + 1],
        blue = a[i + 2] - b[i + 2]
      const v = r + 2 * g + blue
      const error = Math.max(Math.abs(r), Math.abs(g), Math.abs(blue))
      if (v > 14) brighter++
      if (v < -14) darker++
      if (error > 2) changed++
      peak = Math.max(peak, error)
      delta += v
      total += Math.abs(v)
    }
    return { brighter, darker, delta, peak, changed, total }
  }
  function image() {
    const data = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
    return data
  }
  const frame = () => new Promise(requestAnimationFrame)
  async function scan(x, y, agl, heading, power, pitch) {
    view.reset()
    const at = offsetPoint(chart.sites[0].at, x, y, chart.radius)
    Object.assign(state, {
      at,
      height: view.c.level(at) + agl,
      skids: agl - 6.627,
      yaw: (heading * Math.PI) / 180,
      speed: 0,
      groundSpeed: 0,
      pitch: 0,
      bank: 0,
      throttle: 0,
      thrust: 0,
      gear: 0,
      vs: 0,
      tilt: 0,
      boost: false,
      auto: false,
    })
    await view.prepare(state, 'max')
    view.lens(true)
    view.drag(0, pitch)
    view.zoom(1 / power)
    const draw = (t = 2710) =>
      view.render(state, t, {
        cut: true,
        preload: 'max',
        quality: 'high',
        weather: { seconds: t, preset: 'drizzle' },
      })
    for (let i = 0; i < 240; i++) {
      const ok = draw(2708 + Math.min(1.91, i * 0.027))
      await frame()
      if (
        view.groundReady() &&
        ok !== false &&
        i > 18 &&
        ['high', 'unavailable'].includes(view.lightStatus())
      )
        break
    }
    for (let i = 0; i < 6; i++) {
      await frame()
      draw()
    }
    const materials = new Set()
    view.scene.traverse((o) => {
      if (o.material?.defines?.SKY_LATTICE && renderer.properties.has(o.material)) materials.add(o.material)
    })
    const slots = []
    for (const m of materials) {
      const values = renderer.properties.get(m).uniforms
      if (!values) continue
      const original = values.crownWeather
      if (!original || !(original.value.z > 0.4)) throw Error('Dry tree in a shower')
      const dry = { value: original.value.clone().setZ(0) }
      slots.push({ values, original, dry, far: !!m.defines.LEAF_BLEND })
    }
    const expose = (near, far) => {
      for (const s of slots) s.values.crownWeather = (s.far ? far : near) ? s.original : s.dry
      draw()
      return image()
    }
    try {
      const wet = expose(true, true)
      const dry = expose(false, false)
      const near = expose(true, false)
      const far = expose(false, true)
      const repeat = expose(true, true)
      const moisture = view.conditions().wet
      return {
        moisture,
        materials: slots.length,
        main: changes(wet, dry),
        near: changes(near, dry),
        far: changes(far, dry),
        repeat: changes(wet, repeat),
      }
    } finally {
      for (const s of slots) s.values.crownWeather = s.original
    }
  }
  try {
    const near = await scan(12, 18, 85, 75, 1.15, 0.07)
    const loft = await scan(0, 0, 440, 86, 2.1, 0.54)
    return { mode: view.lightStatus(), near, loft, error: gl.getError() }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
