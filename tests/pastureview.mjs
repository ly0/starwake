import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import * as T from 'three'
import { pastureBounds } from '../web/woodline.js'

// A reused tile may cross the origin, lose all but one instance or
// switch from rising to falling towards the coarse grid. Project each
// moving corner along the blade's own axis, with the card facing the eye.
function sweptCards() {
  const geo = new T.PlaneGeometry(1, 1)
  const centre = new T.Vector3(-1.64, 0.73, 0.31)
  const width = 2.7
  geo.setAttribute('stemFrame', new T.Float32BufferAttribute(Array(4).fill([...centre, width]).flat(), 4))
  const offsets = new T.InstancedBufferAttribute(new Float32Array(9), 3)
  geo.setAttribute('pasture', offsets)
  const field = new T.InstancedMesh(geo, new T.MeshBasicMaterial(), 3)
  const bound = new T.Box3()
  let corners = 0
  for (let k = 0; k < 24; k++) {
    field.position.set(4200 - 420 * k, 135, -2130 + 310 * k)
    field.count = k % 3 + 1
    for (let j = 0; j < field.count; j++) {
      const angle = k * 1.8 + j
      const basis = new T.Matrix4().makeRotationFromEuler(new T.Euler(0.45, angle, -0.68, 'YXZ'))
      basis.scale(new T.Vector3(1.3, 0.62, 0.91)).setPosition(41 * j, 5 * j, -46 * j)
      field.setMatrixAt(j, basis)
      offsets.setXYZ(j, (k % 2 ? -1 : 1) * (11 + j), field.position.x, field.position.z)
    }
    assert.equal(pastureBounds(field, bound), bound)
    assert(bound.getSize(new T.Vector3()).length() < 90 * field.count)
    for (let j = 0; j < field.count; j++) {
      const basis = new T.Matrix4()
      field.getMatrixAt(j, basis)
      const axis = new T.Vector3().setFromMatrixColumn(basis, 1).normalize()
      for (let a = 0; a < 24; a++) {
        const rotation = new T.Euler(Math.sin(2 * a) * 1.56, a * 0.73, 0, 'YXZ')
        for (const weight of [0, 0.2, 0.8, 1]) {
          for (let i = 0; i < 4; i++) {
            const corner = new T.Vector3().fromBufferAttribute(geo.attributes.position, i)
            corner.applyEuler(rotation).multiplyScalar(width).add(centre).applyMatrix4(basis)
            corner.add(field.position).addScaledVector(axis, (weight * offsets.getX(j)) / axis.y)
            assert(bound.containsPoint(corner))
            corners++
          }
        }
      }
    }
  }
  field.dispose()
  field.material.dispose()
  geo.dispose()
  return corners
}
console.log('Inclined grass cards', sweptCards())

const worlds = (await chartworld('lifeProof')).filter((row) => row.life?.length)
assert.equal(worlds.length, 2)
await game(async (pilot, errors) => {
  const { p } = await pilot(1152, 720, 0)
  for (const row of worlds) {
    for (const fly of [false, true]) {
      const results = await p.evaluate(pastures, { ...row, fly })
      console.log('Grass on the far side', row.chart.name, results)
      assert.equal(results.errors, 0)
      assert.equal(results.changed, 0)
      assert.equal(results.repeated, 0)
      if (fly) {
        assert.equal(results.pairs, 56)
        assert(results.reused > 15 && results.saved > 20 && results.drawn > 20)
      } else assert(results.pairs >= 12)
      assert(results.fullDraws > results.draws && results.draws > 0)
      assert(results.fullCount > results.count && results.count > 0)
    }
  }
  assert.deepEqual(errors, [])
}, { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER })

async function pastures(row) {
  const T = await import('three')
  const { landscape } = await import('./landscape.js')
  const { chart, state } = row
  const { offsetPoint } = await import('./crust.js')
  const [w, h] = !row.fly ? [896, 560] : chart.terrain === 7 ? [880, 510] : [390, 844]
  const view = await landscape(document.createElement('canvas'), chart)
  view.resize(w, h, 1)
  const gl = view.gl.getContext()
  const intersect = T.Frustum.prototype.intersectsBox
  const render = view.gl.renderBufferDirect
  const grass = new Set()
  const cells = new Map()
  let force = false, calls = 0, cards = 0
  const stats = {
    pairs: 0, changed: 0, repeated: 0, errors: 0,
    fullCount: 0, count: 0, fullDraws: 0, draws: 0,
    drawn: 0, saved: 0, reused: 0,
  }
  try {
    await new Promise((r) => view.startAtlas(r, 512))
    const draw = () => view.render(state, 90, { preload: true }) !== false
    async function settle() {
      const until = performance.now() + 10000
      let quiet = 0
      while (quiet < 5) {
        await new Promise((r) => requestAnimationFrame(r))
        quiet = draw() && view.groundReady() ? quiet + 1 : 0
        if (performance.now() >= until) throw Error('Ground not ready')
      }
    }
    T.Frustum.prototype.intersectsBox = function (box) {
      if (force && grass.has(box)) return true
      return intersect.call(this, box)
    }
    view.gl.renderBufferDirect = function (...args) {
      const object = args[4]
      if (object.name === 'Pasture at distance') {
        calls++
        cards += object.count
      }
      return render.apply(this, args)
    }
    function capture(all) {
      force = all
      calls = cards = 0
      if (!draw()) throw Error('Ground changed during comparison')
      const pixels = new Uint8Array(w * h * 4)
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
      if (gl.getError() || gl.isContextLost()) stats.errors++
      return { calls, cards, pixels }
    }
    // Compare the same scene, time and camera with only the far
    // grass boxes bypassed. A third pass must restore the first frame.
    function compare() {
      force = false
      draw()
      grass.clear()
      view.scene.traverse((o) => {
        if (!o.fieldBounds || !o.inRange) return
        grass.add(o.fieldBounds)
        const prior = cells.get(o)
        if (prior && !prior.equals(o.field.position)) stats.reused++
        if (prior) prior.copy(o.field.position)
        else cells.set(o, o.field.position.clone())
      })
      const before = capture(false)
      const full = capture(true)
      const after = capture(false)
      for (let i = 0; i < before.pixels.length; i++) {
        if (before.pixels[i] !== full.pixels[i]) stats.changed++
        if (before.pixels[i] !== after.pixels[i]) stats.repeated++
      }
      if (before.cards > 0) stats.drawn++
      if (before.cards < full.cards) stats.saved++
      stats.pairs++
      stats.draws += before.calls
      stats.fullDraws += full.calls
      stats.count += before.cards
      stats.fullCount += full.cards
    }
    await settle()
    if (row.fly) {
      // Relocate the survey across the same hillside in both directions,
      // including abrupt turns at a narrow field of view.
      const origin = state.at
      Object.assign(state, { phase: 'air', gear: 0, groundSpeed: 82, legs: null })
      for (let k = 0; k < 14; k++) {
        const x = (k < 8 ? k : 14 - k) * 69 - 102
        state.at = offsetPoint(origin, x, Math.sin(x / 91) * 68, chart.radius)
        state.height = view.c.level(state.at) + [26, 68, 34, 42][k % 4]
        state.yaw = k * 0.57
        view.lens(true)
        await settle()
        for (const power of [1, 4, 16, 1]) {
          view.zoom(view.lens() / power)
          view.drag((power === 1 ? -1.7 : 2.9) * power, (k % 2 ? 0.22 : -0.22) * power)
          if (Math.abs(view.lens() - power) > 1e-5) throw Error('Lost zoom')
          compare()
        }
      }
    } else {
      for (const subject of [0, ...row.life.slice(0, 5).map((animal) => animal.id), 0]) {
        view.observe(subject)
        await settle()
        for (const turn of [0, 2.3, -3.9]) {
          view.drag(turn, turn === 0 ? 0 : 0.08)
          compare()
        }
      }
    }
    return stats
  } finally {
    view.gl.renderBufferDirect = render
    T.Frustum.prototype.intersectsBox = intersect
    view.dispose()
  }
}
