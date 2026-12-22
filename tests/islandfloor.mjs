import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Crust } from '../web/crust.js'
import { vergeCache } from '../web/stand.js'
import { firstCoastal, coastalShapes, litterStride, understory } from '../web/litter.js'
import { coastalSprig } from '../web/sprout.js'
import { chartworld } from './chartworld.mjs'
import { game } from './harness.mjs'

assert.equal(coastalShapes, 10)
let triangles = 0,
  vertices = 0
const geometry = []
for (let i = 0; i < coastalShapes; i++) {
  const geo = coastalSprig(i),
    twin = coastalSprig(i)
  const { position: p, color, lamina, normal } = geo.attributes
  assert.ok(geo.index.count >= 3 * 400 && p.count >= 300)
  vertices += p.count
  triangles += geo.index.count / 3
  for (const a of [p, color, lamina, normal]) {
    assert.equal(a.count, p.count)
    assert.ok(a.array.every(Number.isFinite))
  }
  assert.deepEqual(twin.index.array, geo.index.array)
  assert.deepEqual(twin.attributes.position.array, p.array)
  assert.deepEqual(twin.attributes.lamina.array, lamina.array)
  assert.ok(color.array.every((v) => v >= 0))
  let area = 0
  for (let j = 0; j < geo.index.count; j += 3) {
    const [a, b, c] = [0, 1, 2].map((d) => new Vector3().fromBufferAttribute(p, geo.index.getX(j + d)))
    const s = b.sub(a).cross(c.sub(a)).length() / 2
    assert.ok(s > 1e-12, [i, j, s].join('/'))
    area += s
  }
  assert.ok(area > 0.089)
  if (i !== 2 && i !== 3) assert.ok(lamina.array.some((v, j) => j % 4 === 2 && v >= 1))
  geo.computeBoundingBox()
  assert.ok(geo.boundingBox.min.y < 0 && geo.boundingBox.max.y < 1.41)
  geometry.push(geo)
  twin.dispose()
}
assert.throws(() => coastalSprig(10))
const { chart, routes } = await chartworld('cameraProof/coral')
const c = new Crust(chart)
const counts = new Uint32Array(coastalShapes)
let total = 0,
  highest = 0
for (const [x, y] of [
  [1152, 320],
  [1536, -896],
  [1088, -576],
]) {
  const stream = vergeCache(c, chart.sites[2].at, 3)
  const map = new Map()
  const inspect = (frame) => {
    for (const cell of frame.cells) {
      const key = cell.x + '/' + cell.z
      const a = cell.understory
      if (map.has(key)) {
        assert.deepEqual(a, map.get(key))
        continue
      }
      map.set(key, a)
      assert.equal(a.length % litterStride, 0)
      assert.ok(a.every(Number.isFinite))
      for (let j = 0; j < a.length; j += litterStride) {
        const k = a[j + 20] - firstCoastal
        if (k < 0) continue
        assert.ok(k < counts.length && Number.isInteger(k))
        const up = Math.hypot(...a.slice(j + 4, j + 7))
        const span = Math.hypot(...a.slice(j, j + 3))
        assert.ok(up > 0.124 && span / up > 1.1 && span / up < 2)
        const alt = Math.hypot(a[j + 12], c.R + a[j + 13], a[j + 14]) - c.R
        assert.ok(alt > 2.5 && alt < 242)
        highest = Math.max(highest, up * geometry[k].boundingBox.max.y)
        counts[k]++
        total++
      }
    }
  }
  inspect(stream.update(x, y, true))
  inspect(stream.update(x + 64, y))
  inspect(stream.update(x, y))
  inspect(stream.update(x, y, true))
}
assert.ok(counts.every((n) => n > 10))
assert.ok(highest < 2.61)
for (let i = 0; i < 8000; i++) {
  for (const [terrain, level, alt] of [
    [0, 2.68, 3],
    [0, 18, 243],
    [1, 19, 19],
    [0, 0.052, 21],
    [0, 7, 7],
  ]) {
    understory(
      null,
      { terrain, R: c.R, seed: c.seed },
      chart.sites[2].at,
      i,
      i,
      alt,
      0,
      level,
      terrain === 0 && level === 7 ? 1 : 0.1,
      0.079,
      (_, u, h, v, gx, gz, model) => assert.ok(model < firstCoastal),
      alt,
    )
  }
}
geometry.forEach((g) => g.dispose())
console.log({ triangles, vertices, total, counts, highest })

if (!process.argv.includes('--data')) {
  await game(
    async (pilot, errors) => {
      const { p } = await pilot(1216, 806, 0)
      for (const pass of ['basic', 'high']) {
        const stats = await p.evaluate(drawCoast, { chart, state: routes[0][0], pass })
        console.log(pass, stats)
        if (pass === 'high' && process.argv.includes('--require-device')) assert.equal(stats.mode, 'high')
        assert.equal(stats.views, 10)
        assert.ok(stats.models >= 8 && stats.inShadow >= 8)
        assert.ok(stats.changed > 465)
        assert.ok(stats.repeated < stats.changed * 0.1)
      }
      assert.deepEqual(errors, [])
    },
    { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
  )
}
async function drawCoast({ chart, state, pass }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'auto')
  try {
    const at = offsetPoint(chart.sites[2].at, 1534, 906, chart.radius)
    Object.assign(state, {
      at,
      height: view.c.level(at) + 9,
      skids: 9 - 6.627,
      groundSpeed: 0,
      speed: 0,
      vs: 0,
      yaw: (46 * Math.PI) / 180,
      pitch: 0,
      bank: 0,
      throttle: 0,
      thrust: 0,
    })
    view.resize(884, 504, 1)
    await view.prepare(state, 'max')
    view.lens(true)
    view.drag(0, 0.328)
    const draw = (t = 2710) =>
      view.render(state, t, {
        cut: true,
        force: true,
        quality: pass === 'high' ? 'high' : 'basic',
        preload: 'max',
        weather: { seconds: t, preset: 'clear' },
      })
    for (let i = 0; i < 480; i++) {
      const ok = draw(2708 + Math.min(i, 90) * 0.02)
      await new Promise(requestAnimationFrame)
      const mode = view.lightStatus()
      if (ok !== false && i >= 3 && (pass !== 'high' || mode === 'high' || mode === 'unavailable')) break
    }
    draw()
    const mode = view.lightStatus()
    const source = mode === 'high' ? document.querySelector('.da-uplight') : canvas
    const output = document.createElement('canvas')
    output.width = 384
    output.height = 216
    const ctx = output.getContext('2d', { willReadFrequently: true })
    const image = () => {
      ctx.drawImage(source, 0, 0, 384, 216)
      return ctx.getImageData(0, 0, 384, 216).data
    }
    const base = image()
    function compare() {
      const next = image()
      let changed = 0
      for (let i = 0; i < base.length; i += 4) {
        if (
          Math.abs(base[i] - next[i]) +
            Math.abs(base[i + 1] - next[i + 1]) +
            Math.abs(base[i + 2] - next[i + 2]) >
          48
        )
          changed++
      }
      return changed
    }
    const near = new Set(),
      far = new Set()
    let inShadow = 0
    view.scene.traverse((obj) => {
      const a = obj.geometry?.attributes
      if (!a || !obj.count) return
      if (a.stemId?.getX(0) >= 20) {
        const { width, height } = obj.material.map.image
        if (width !== 1088 || height !== 1920) throw Error('incomplete shrub portraits')
        far.add(obj)
      }
      if (a.lamina && obj.isInstancedMesh) {
        near.add(obj)
        if (obj.castShadow && obj.receiveShadow && obj.customDepthMaterial?.defines?.GROVE) inShadow++
      }
    })
    const toggle = () => {
      for (const obj of near) obj.material.visible = false
      for (const obj of far) obj.visible = false
    }
    toggle()
    draw()
    const changed = compare()
    for (const obj of near) obj.material.visible = true
    for (const obj of far) obj.visible = true
    draw()
    const repeated = compare()
    if (view.gl.getContext().getError()) throw Error('coastal plants rendering')
    return { mode, models: near.size, views: far.size, inShadow, changed, repeated }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
