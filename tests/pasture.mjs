import assert from 'node:assert/strict'
import { Crust } from '../web/crust.js'
import { vergeCache, vergeSize, floorSampler } from '../web/stand.js'
import { gridBasis } from '../web/heightfield.js'
import { pastureGrid } from '../web/pasture.js'
import { chartworld } from './chartworld.mjs'
import { litterStride } from '../web/litter.js'
import { game } from './harness.mjs'

for (const name of ['cameraProof', 'cameraProof/coral']) {
  const { chart } = await chartworld(name)
  const c = new Crust(chart)
  let bushes = 0,
    widest = 0
  let count = 0,
    outside = 0,
    changed = 0,
    worst = 0,
    largest = 0,
    adjusted = 0,
    edges = 0,
    peak = 0
  for (const site of chart.sites) {
    const foot = floorSampler(c, gridBasis(site.at), true, true)
    const wind = vergeCache(c, site.at, 2, true)
    for (const [x, z] of [
      [0, 0],
      [1536, -896],
      [640, -128],
      [-2112, 512],
    ]) {
      for (const tile of wind.update(x, z, true).cells) {
        const floor = tile.understory
        for (let k = 0; k < floor.length; k += litterStride) {
          const factor = c.R / (c.R + floor[k + 13])
          const u = floor[k + 12] * factor,
            v = floor[k + 14] * factor
          const delta = foot.at(u, v, 4) - foot.at(u, v, 2)
          widest = Math.max(widest, Math.abs(delta - floor[k + 19]))
          bushes++
        }
        const a = tile.instances
        if (!a.length) continue
        assert.equal(tile.splits.length, 18)
        const shift = pastureGrid(tile, c.R, vergeSize)
        const simple = pastureGrid({ ...tile, splits: null }, c.R, vergeSize)
        const m = new Float32Array((a.length / 6) * 16)
        for (let i = 0, j = 0; i < a.length; i += 6, j++) {
          const b = 16 * j + 12
          m[b] = a[i]
          m[b + 1] = a[i + 1]
          m[b + 2] = a[i + 2]
          const offset = shift(m, j)
          const gain = Math.abs(simple(m, j) - offset)
          largest = Math.max(largest, gain)
          if (gain > 0.01) adjusted++
          const factor = c.R / (c.R + a[i + 1])
          const u = (a[i] + tile.x) * factor,
            v = (a[i + 2] + tile.z) * factor
          if (Math.max(Math.abs(u - tile.x), Math.abs(v - tile.z)) > 28 && gain > 0.01) edges++
          const parent = foot.at(u, v, 4)
          if (Math.hypot(u, v) > 2000) outside++
          if (Math.abs(offset) > 0.01) changed++
          worst = Math.max(worst, Math.abs(a[i + 1] + offset - parent))
          peak = Math.max(peak, Math.abs(offset))
          count++
        }
      }
    }
  }
  console.log({ name, bushes, widest, count, changed, worst, peak, outside, adjusted, largest, edges })
  assert.ok(bushes > 800 && widest < 0.006)
  assert.ok(adjusted > 1000 && largest > 0.4 && edges > 100)
  assert.ok(count > 35000 && changed > 2500 && Number.isFinite(peak) && worst < 0.00035)
}
if (!process.argv.includes('--data')) {
  for (const id of ['cameraProof', 'cameraProof/coral']) {
    const { chart, routes } = await chartworld(id)
    await game(
      async (pilot, errors) => {
        const { p } = await pilot(1216, 806, 0)
        const pass = 'high'
        const stats = await p.evaluate(distantCover, { chart, state: routes[0][0], pass })
        console.log(id, stats)
        if (process.argv.includes('--require-device')) assert.equal(stats.mode, 'high')
        assert.ok(stats.cells > 0 && stats.instances > 200)
        assert.ok(stats.changed > 320 && stats.spread > 204 && stats.parts > 4)
        assert.ok(stats.repeated < stats.changed * 0.1)
        assert.deepEqual(errors, [])
      },
      { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
    )
  }
}
async function distantCover({ chart, state, pass }) {
  const { landscape } = await import('./landscape.js')
  const { offsetPoint } = await import('./crust.js')
  const canvas = document.body.appendChild(document.createElement('canvas'))
  const view = await landscape(canvas, chart, undefined, 'auto')
  try {
    const island = chart.terrain === 0
    const at = island
      ? offsetPoint(chart.sites[2].at, 1498, 891, chart.radius)
      : offsetPoint(chart.sites[0].at, -31, -80, chart.radius)
    Object.assign(state, {
      at,
      height: view.c.level(at) + 65,
      skids: 65 - 6.627,
      groundSpeed: 0,
      speed: 0,
      vs: 0,
      yaw: ((island ? 97 : 201) * Math.PI) / 180,
      pitch: 0,
      bank: 0,
      throttle: 0,
      thrust: 0,
    })
    view.resize(884, 504, 1)
    await view.prepare(state, 'max')
    view.lens(true)
    view.drag(0, 0.612)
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
          22
        )
          changed++
      }
      return changed
    }

    const active = new Set()
    let instances = 0,
      parts = 0,
      spread = 0
    view.scene.traverse((obj) => {
      if (!obj.isInstancedMesh || !obj.visible || !obj.count) return
      if (obj.geometry?.attributes.tussock) {
        if (!obj.geometry.attributes.pasture) throw Error('missing anchor')
        return
      }
      if (!obj.material.defines?.TUSSOCKS) return
      const g = obj.geometry
      if (g.index.count !== 6 || obj.material.map.image.width !== 1088) throw Error('invalid meadow portrait')
      parts++
      for (let k = 0; k < obj.count; k++) {
        const dy = g.attributes.pasture.getX(k)
        if (!Number.isFinite(dy)) throw Error('invalid pasture height')
        if (Math.abs(dy) > 0.001) spread++
      }
      instances += obj.count
      active.add(obj)
    })
    for (const obj of active) obj.material.visible = false
    draw()
    const changed = compare()
    for (const obj of active) obj.material.visible = true
    draw()
    const repeated = compare()
    if (view.gl.getContext().getError()) throw Error('pasture renderer')
    return { mode, cells: active.size, parts, spread, instances, changed, repeated }
  } finally {
    view.dispose()
    canvas.remove()
  }
}
