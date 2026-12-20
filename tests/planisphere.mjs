import assert from 'node:assert/strict'
import { projection, mapGlobe, mapLocal } from '../web/planisphere.js'
import { Crust, rangeBearing, offsetPoint, jitter, unitPoint, basis, dot3 } from '../web/crust.js'
import { landAtlas, makeSurveyMap } from '../web/terrainkit.js'
import { chartworld } from './chartworld.mjs'
import { anchored, coverage, relativeAxes, groundPlate } from '../web/mapframe.js'
const rows = await chartworld('terrainProof')
let worst = 0,
  checks = 0
const types = new Set()
for (const [i, [chart]] of rows.entries()) {
  const world = new Crust(chart)
  const R = world.R
  for (const mode of ['local', 'flat', 'globe']) {
    for (const center of [
      chart.home,
      [0, Math.PI],
      [0.075, -Math.PI + 0.001],
      [Math.PI / 2, 2.61],
      [-Math.PI / 2, -1.41],
    ]) {
      for (const zoom of [0.94, 1.7]) {
        const proj = projection(mode, 911, 563, center, R, zoom)
        for (let index = 0; index < 64; index++) {
          const seed = i * 734 + index
          const px = (0.5 + 0.5 * jitter(seed)) * 911,
            py = (0.5 + 0.5 * jitter(seed + 5326)) * 563
          const p = proj.pick(px, py)
          if (!p) continue
          const q = proj.place(p)
          assert(q && Number.isFinite(p[0]) && Number.isFinite(p[1]))
          const diff = Math.hypot(px - q[0], py - q[1])
          worst = Math.max(worst, diff)
          assert.ok(diff < 0.0001)
          const g = rangeBearing(center, p, R)
          const at = offsetPoint(center, g.range * Math.sin(g.az), g.range * Math.cos(g.az), R)
          assert.ok(rangeBearing(at, p, R).range < 0.0001)
          checks++
        }
      }
    }
  }
  if (types.has(world.terrain)) continue
  types.add(world.terrain)
  const atlas = landAtlas(world, 384)
  const source = { xs: atlas.width, ys: atlas.height, pixels: makeSurveyMap(world, atlas) }
  for (const mode of ['local', 'flat', 'globe']) {
    const dim = { width: 214, height: 130, mode, point: chart.home, zoom: 1 }
    const image = mode === 'local' ? mapLocal(world, dim) : mapGlobe(chart, source, dim)
    assert.equal(image.length, dim.width * dim.height * 4)
    assert.ok(new Set(image).size > 20)
    assert.equal(image[(107 + 65 * 214) * 4 + 3], 255)
  }
}
assert.ok(checks > 45000)
console.log({ types: types.size, checks, worst })

// Reusing a local chart never changes its physical coordinates. This
// emulates the column-major transform used by the map shader and checks
// both hemispheres, including a shift across +/-180 degrees.
let shifted = 0
for (const radius of [504000, 1720000, 7964000, 24500000]) {
  for (const center of [
    [0.63, 1.21],
    [-1.568, -3.14],
    [0.68, 3.14157],
    [1.569, 3.12],
    [Math.PI / 2, 0],
  ]) {
    for (const scale of [0.18, 0.53, 1, 1.7, 5.3, 11]) {
      const view = projection('local', 811, 503, center, radius, scale)
      const plate = groundPlate(view, 2)
      const initial = coverage(view, plate)
      assert.ok(initial < 0.63 && initial > 0.6)
      assert.ok(plate.width * plate.height < 890000)
      assert.ok(coverage(view, groundPlate(view, 2, true)) < 0.44)
      const distant = projection('local', 811, 503, offsetPoint(center, radius, 0, radius), radius, scale)
      assert.equal(coverage(distant, plate), Infinity)
      const next = offsetPoint(center, view.metres * 45, view.metres * 50, radius)
      const q = projection('local', 811, 503, next, radius, scale)
      const axes = relativeAxes(next, center)
      const frame = basis(center)
      for (const p of [
        [5, 4],
        [811, 503],
        [441, 260],
        [405.5, 251.5],
      ]) {
        const x = (p[0] - 405.5) * q.metres,
          y = (251.5 - p[1]) * q.metres
        const t = Math.hypot(x, y) / radius,
          f = t ? Math.sin(t) / (t * radius) : 1 / radius
        const ray = [x * f, y * f, Math.cos(t)]
        const point = unitPoint(q.pick(...p))
        for (const [i, k] of ['e', 'n', 'u'].entries()) {
          const val = dot3(ray, [axes[i], axes[i + 3], axes[i + 6]])
          assert.ok(Math.abs(val - dot3(point, frame[k])) < 1e-10)
        }
        shifted++
      }
    }
  }
  for (const mode of ['local', 'globe', 'flat']) {
    for (const center of [
      [0.51, Math.PI - 0.0001],
      [-0.41, -Math.PI + 0.0003],
      [0, 1.2],
    ]) {
      const w = 840,
        h = 605
      const start = projection(mode, w, h, center, radius, 1.33)
      const zoom = projection(mode, w, h, start.point, radius, 1.99)
      for (const [x, y] of [
        [392, 337],
        [555, 278],
        [290, 364],
        [482, 227],
      ]) {
        const point = start.pick(x, y)
        for (const [u, v] of [
          [x, y],
          [x + 14, y + 19],
        ]) {
          const aim = anchored(zoom, point, u, v)
          const end = projection(mode, w, h, aim, radius, 1.99)
          const [e, n] = end.place(point)
          assert.ok(Math.hypot(e - u, n - v) < 0.0001)
          shifted++
        }
      }
    }
  }
}
console.log({ shifted })
