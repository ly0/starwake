import assert from 'node:assert/strict'
import { projection, mapGlobe, mapLocal } from '../web/planisphere.js'
import { Crust, rangeBearing, offsetPoint, jitter } from '../web/crust.js'
import { landAtlas, makeSurveyMap } from '../web/terrainkit.js'
import { chartworld } from './chartworld.mjs'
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
