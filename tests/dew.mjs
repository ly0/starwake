import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { sprig } from '../web/sprigs.js'
import { dewSites, beadGeometry } from '../web/dew.js'
import { game } from './harness.mjs'

const seed = 4010286557
const sites = { bell: 0, ray: 0, leaf: 0 }
let tested = 0
for (const key of [seed, ...Array.from({ length: 16 }, (_, i) => i * 1872541)])
  for (const type of [4, 5]) {
    const dry = sprig(type, key)
    assert.deepEqual(dewSites(dry, key), [])
    const shape = sprig(type, key, true)
    const drops = dewSites(shape, key)
    const mesh = beadGeometry(shape, key)
    assert.equal(mesh.instanceCount, drops.length)
    assert(drops.length > 80 && drops.length < 320)
    assert.deepEqual(dewSites(shape, key), drops)
    const index = shape.index.array
    const position = shape.attributes.position
    const n = position.count
    const faces = new Set()
    const id = (a, b, c) => (a * n + b) * n + c
    for (let i = 0; i < index.length; i += 3) faces.add(id(index[i], index[i + 1], index[i + 2]))
    const heads = new Set()
    const a = new Vector3(),
      b = new Vector3(),
      c = new Vector3()
    for (const [i, q] of drops.entries()) {
      assert(faces.has(id(q.vertex, q.right, q.up)), 'No supporting face')
      sites[q.kind]++
      if (q.kind !== 'leaf') {
        assert.equal(q.kind, type === 4 ? 'ray' : 'bell')
        heads.add(Math.floor((3 * q.vertex) / n))
      }
      for (const [attr, k] of [
        ['pin', q.vertex],
        ['sidePoint', q.right],
        ['endPoint', q.up],
      ])
        assert(a.fromBufferAttribute(mesh.attributes[attr], i).equals(b.fromBufferAttribute(position, k)))
      a.fromBufferAttribute(position, q.vertex)
      b.fromBufferAttribute(position, q.right)
      c.fromBufferAttribute(position, q.up)
      assert(
        a
          .clone()
          .multiplyScalar(0.5)
          .addScaledVector(b, 0.25)
          .addScaledVector(c, 0.25)
          .distanceTo(q.centre) < 1e-9,
      )
      assert(b.sub(a).cross(c.sub(a)).normalize().dot(q.normal) > 0.99999)
      assert(q.radius > 0.0004 && q.radius < 0.0029)
      assert(Math.abs(mesh.attributes.bead.getX(i) - q.radius) < 1e-8)
      assert(q.threshold >= 0 && q.threshold <= 1 && q.phase >= 0 && q.phase <= 1)
      for (let j = 0; j < i; j++)
        assert(q.centre.distanceTo(drops[j].centre) >= 1.37 * (q.radius + drops[j].radius))
      tested++
    }
    assert.equal(heads.size, 3)
    dry.dispose()
    shape.dispose()
    mesh.dispose()
  }
assert(sites.leaf > 400 && sites.ray > 1500 && sites.bell > 1500)
console.log('Pins on flowers', { tested, ...sites })

await game(
  async (pilot, errors) => {
    const { p } = await pilot(1030, 670, 0)
    const result = await p.evaluate(check, seed)
    console.log('Rain in the flower camera', result)
    assert.equal(result.views, 2)
    assert.equal(result.prepared, 1)
    assert.equal(result.late, 0)
    assert.equal(result.retired, 1)
    assert.equal(result.shifts.length, 2)
    for (const { through, bent } of result.shifts) {
      assert(through > 60)
      assert(bent > 4 && bent < through * 0.7)
    }
    assert.equal(result.copies, 8)
    assert.equal(result.released, 4)
    assert.equal(result.surfaces, 4)
    assert.equal(result.leaked, 0)
    assert.equal(result.disposed, 2)
    assert.equal(result.materials, 1)
    assert.equal(result.gl, 0)
    assert.deepEqual(errors, [])
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function check(seed) {
  const T = await import('three')
  const { meadowPlants } = await import('./sward.js')
  const { flowerLens } = await import('./flowerlens.js')
  const { gridBasis, fromPlane } = await import('./heightfield.js')
  const { floorSampler, vergeCache, vergeSize } = await import('./stand.js')
  const { chartMatrix } = await import('./underfoot.js')
  const chart = {
    R: 5663500,
    terrain: 7,
    seed,
    chart: { sites: [] },
    height: (x, y, z) => 137 + 0.63 * Math.sin(0.13 * x - 0.15 * z) + Math.cos(0.142 * y),
  }
  const wind = { value: 1.28 },
    storm = { value: new T.Vector4() }
  const yard = meadowPlants(chart, wind, storm)
  const day = new T.Vector3(0.41, 0.72, 0.51).normalize()
  const renderer = new T.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true })
  const camera = new T.PerspectiveCamera(48, 1.6, 0.33, 460000)
  const gl = renderer.getContext(),
    scene = new T.Scene()
  const sun = new T.DirectionalLight(0xfff0d5, 1.6)
  sun.position.copy(day)
  scene.add(sun, new T.HemisphereLight(0xfffeff, 0x9096a2, 1.37), yard.root)
  const target = new T.Vector3()
  const frame = yard.root.matrix
  yard.root.matrixAutoUpdate = false
  const seen = new Set(),
    live = new Set(),
    changed = [],
    shifts = []
  let copies = 0,
    released = 0,
    disposed = 0,
    materials = 0
  const copy = renderer.copyFramebufferToTexture
  renderer.copyFramebufferToTexture = function (sheet, ...args) {
    copies++
    if (sheet.image.width !== gl.drawingBufferWidth || sheet.image.height !== gl.drawingBufferHeight)
      throw Error('Wrong rain capture size')
    if (!seen.has(sheet)) {
      seen.add(sheet)
      live.add(sheet)
      sheet.addEventListener('dispose', () => {
        if (!live.delete(sheet)) throw Error('Repeated rain capture release')
        released++
      })
    }
    copy.call(this, sheet, ...args)
  }
  const visible = () => {
    const wet = []
    yard.root.traverseVisible((child) => {
      if (child.name === 'Caught rain') wet.push(child)
    })
    return wet
  }
  const trim = () => yard.trim(frame, camera, day)
  function draw() {
    renderer.render(scene, camera)
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const data = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data)
    return data
  }
  // Substitute complementary vertical stripes for two exposures. Rays
  // crossing a stripe boundary reverse the sign of the measured response.
  // At the original framebuffer coordinate no such reversal is possible.
  function refracted(rain) {
    const w = gl.drawingBufferWidth,
      h = gl.drawingBufferHeight
    const source = rain.material.uniforms.ground
    const scene = source.value,
      capture = rain.onBeforeRender
    const samples = new Uint8Array(w * h * 4)
    const film = new T.DataTexture(samples, w, h)
    film.minFilter = film.magFilter = T.LinearFilter
    const stripe = (x) => Math.floor(x / 3) % 2
    function expose(value) {
      for (let i = 0; i < w * h; i++) {
        const c = stripe(i % w) === value ? 236 : 8
        samples[i * 4] = samples[i * 4 + 1] = samples[i * 4 + 2] = c
        samples[i * 4 + 3] = 255
      }
      film.needsUpdate = true
      rain.material.uniformsNeedUpdate = true
      return draw()
    }
    try {
      rain.onBeforeRender = () => {}
      source.value = film
      const positive = expose(1),
        negative = expose(0)
      let through = 0,
        bent = 0
      for (let i = 0; i < w * h; i++) {
        const v = positive[i * 4] - negative[i * 4]
        if (Math.abs(v) < 38) continue
        through++
        if (v > 0 !== Boolean(stripe(i % w))) bent++
      }
      shifts.push({ through, bent })
    } finally {
      source.value = scene
      rain.onBeforeRender = capture
      film.dispose()
    }
  }
  const used = new Set()
  let prepared = 0,
    late = 0,
    retired = 0
  try {
    const empty = yard.rainProgram
    if (!empty || empty.visible || empty.geometry.instanceCount || empty.material.uniforms.ground.value)
      throw Error('Rain resource allocated before entering the meadow')
    scene.add(empty)
    empty.geometry.addEventListener('dispose', () => retired++)
    let linking = true
    empty.material.onBeforeCompile = () => {
      if (linking) prepared++
      else late++
    }
    await renderer.compileAsync(scene, camera)
    linking = false
    if (prepared !== 1 || copies || seen.size || visible().length) throw Error('Unexpected rain preflight')
    const origin = [0.43, 1.28],
      basis = gridBasis(origin)
    const floor = floorSampler(chart, basis, false)
    const cells = vergeCache(chart, origin, 1).update(0, 0).cells
    for (const x of [0, vergeSize * 0.5 - 0.1, vergeSize * 0.5 + 0.1]) {
      const z = x * 0.439,
        h = floor.at(x, z, 2),
        at = fromPlane(basis, chart.R, x, z)
      chartMatrix(frame, chart, at, origin, h)
      yard.root.matrixWorldNeedsUpdate = true
      yard.update(origin, x, z, h, cells)
      const field = yard.blooms(frame)
      if (!field) continue
      const lens = flowerLens(field, { id: 1, at, height: h })
      for (const q of field.options) {
        if (lens.selected !== q) throw Error('Skipped a flower')
        if (!used.has(q.type)) {
          used.add(q.type)
          renderer.setSize(928, 580, false)
          camera.userData.bloom = q
          lens.zoom(0.39)
          camera.zoom = lens.frame(camera, target, wind.value, 0)
          camera.lookAt(target)
          camera.updateProjectionMatrix()
          camera.updateMatrixWorld()
          trim()
          if (visible().length) throw Error('Rain visible on dry ground')
          draw()
          // A stationary pose exercises the trim cache as wetness changes.
          storm.value.set(0.28, 0, 0.68, 0)
          trim()
          if (visible().length !== 1) throw Error('Missing or repeated detail layer')
          const rain = visible()[0]
          if (rain.material !== empty.material || empty.visible) throw Error('Different rain pipeline')
          rain.geometry.addEventListener('dispose', () => disposed++)
          if (used.size === 1) rain.material.addEventListener('dispose', () => materials++)
          const first = draw()
          rain.visible = false
          const without = draw()
          rain.visible = true
          const second = draw()
          let pixels = 0
          for (let i = 0; i < first.length; i += 4) {
            if (first[i] !== second[i] || first[i + 1] !== second[i + 1] || first[i + 2] !== second[i + 2])
              throw Error('Rain changed while paused')
            if (
              Math.abs(first[i] - without[i]) +
                Math.abs(first[i + 1] - without[i + 1]) +
                Math.abs(first[i + 2] - without[i + 2]) >
              12
            )
              pixels++
          }
          changed.push(pixels)
          if (pixels < 50 || pixels > first.length / 35) throw Error('Unexpected rain coverage ' + pixels)
          refracted(rain)
          renderer.setSize(683, 427, false)
          draw()
          if (live.size !== 1) throw Error('Old rain capture after resize')
          storm.value.set(0, 0, 0.43, 0)
          trim()
          draw()
          storm.value.set(0, 0, 0, 0)
          trim()
          if (live.size || visible().length) throw Error('Water remained after drying')
          storm.value.set(0.23, 0, 0.38, 0)
          camera.userData.bloom = undefined
          trim()
          if (visible().length) throw Error('Rain visible after returning to the herd')
          draw()
          storm.value.set(0, 0, 0, 0)
        }
        lens.step(1)
      }
      if (used.size === 2) break
    }
  } finally {
    yard.dispose()
    renderer.dispose()
  }
  return {
    views: used.size,
    prepared,
    late,
    retired,
    copies,
    changed,
    shifts,
    surfaces: seen.size,
    leaked: live.size,
    released,
    disposed,
    materials,
    gl: gl.getError(),
  }
}
