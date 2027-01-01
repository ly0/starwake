// Compare an inclined chart with both the flight survey and a brute force
// screen-space intersection of the indexed mesh. The latter must choose
// the nearest triangle when a ravine folds back on itself.
import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { Crust } from '../web/crust.js'
import { offsetPoint, rangeBearing } from '../web/geodesy.js'
import { projection } from '../web/planisphere.js'
import { reliefFrame, surveyTile, surfaceAt, onSheet, facesFor } from '../web/reliefgrid.js'
import { landAtlas, makeSurveyMap } from '../web/terrainkit.js'

const surveyed = await chartworld('terrainProof')
const represented = new Set()
let checks = 0,
  worst = 0,
  afloat = 0
function verify(frame, x, y) {
  const point = frame.pick(x, y)
  assert(point, JSON.stringify({ x, y, yaw: frame.yaw, point: frame.point }))
  const [u, v] = frame.place(point)
  const miss = Math.hypot(x - u, y - v)
  assert(miss < 0.03, String(miss))
  worst = Math.max(miss, worst)
  checks++
}
for (const [chart, samples] of surveyed) {
  if (represented.has(chart.terrain)) continue
  represented.add(chart.terrain)
  const c = new Crust(chart)
  const atlas = landAtlas(c, 192)
  const stored = atlas.out.slice()
  const pixels = makeSurveyMap(c, atlas)
  assert.deepEqual(atlas.out, stored)
  assert.equal(pixels.length, stored.length)
  for (let i = 3; i < pixels.length; i += 4) assert.equal(pixels[i], 255)
  for (const [at, bed, level] of samples.slice(0, 5)) {
    const tile = surveyTile(c, at, 192, 64, 415)
    const { h, wet, water } = c.surface(at)
    // The collision surface includes the landing deck. A terrain post
    // samples its foundation, and the port geometry adds the deck.
    const y = wet ? water : h
    assert(Math.abs(h - bed) < 0.02)
    assert(Math.abs(y - level) < 0.02 || Math.abs(level - h - 4.4) < 0.02)
    if (wet) afloat++
    assert(Math.abs(surfaceAt(tile, 0, 0) - y) < 0.002)
    assert.equal(surfaceAt(tile, 0, 416), undefined)
    assert(tile.props.every((o) => Number.isFinite(o.plan.yaw)))
    const p = offsetPoint(at, 22, 17, c.R)
    const [u, v] = onSheet(at, p, c.R)
    assert(Math.hypot(u - 22, v + 17) < 0.002)
    const view = projection('local', 514, 338, p, c.R, 78)
    for (const yaw of [0, Math.PI / 2, 0.863, -2.47]) {
      for (const pitch of [0.46, 0.763, 1.475]) {
        const frame = reliefFrame(tile, view, yaw, pitch)
        for (let x = 9; x < 514; x += 69) for (let y = 7; y < 338; y += 43) verify(frame, x, y)
        assert(!frame.pick(-31000, -92000))
        assert(rangeBearing(p, frame.shift(0, 0), c.R).range < 0.002)
      }
    }
  }
}
assert.deepEqual([...represented].sort(), [0, 2, 3, 4, 5, 7])
assert(afloat > 0)
const c = new Crust(surveyed[0][0])
const at = c.chart.sites[0].at
const tile = surveyTile(c, at, 108, 16)
const faces = facesFor(tile.cells)
assert.equal(faces.length, 16 * 16 * 6)
assert(facesFor(304) instanceof Uint32Array)
tile.low = Infinity
tile.high = -Infinity
const p = tile.vertices
for (let i = 0; i < p.length; i += 3) {
  const y = (p[i + 1] = 13 * Math.sin(p[i] * 0.31) + 37 * Math.cos(p[i + 2] * 0.183))
  tile.low = Math.min(tile.low, y)
  tile.high = Math.max(tile.high, y)
}
const view = projection('local', 120, 120, at, c.R, 9400 / 120)
let folds = 0
for (const angle of [0, 0.711, -1.174, Math.PI / 2, Math.PI * 1.25]) {
  const frame = reliefFrame(tile, view, angle, 0.485, 0, false)
  const xy = tile.vertices.reduce((all, v, i, list) => {
    if (i % 3 === 0) all.push(frame.project(v, list[i + 1], list[i + 2]))
    return all
  }, [])
  for (let u = 12.8; u < 109; u += 8.3)
    for (let v = 36.1; v < 92; v += 7.3) {
      let first,
        count = 0
      for (let i = 0; i < faces.length; i += 3) {
        const a = faces[i],
          b = faces[i + 1],
          d = faces[i + 2]
        const [x, y] = xy[a]
        const ax = xy[b][0] - x,
          ay = xy[b][1] - y,
          bx = xy[d][0] - x,
          by = xy[d][1] - y
        const det = ax * by - ay * bx
        if (det >= 0) continue
        const t = ((u - x) * by - (v - y) * bx) / det
        const r = ((v - y) * ax - (u - x) * ay) / det
        if (t < 0 || r < 0 || t + r > 1) continue
        const pos = [0, 1, 2].map((i) => (1 - t - r) * p[3 * a + i] + t * p[3 * b + i] + r * p[3 * d + i])
        if (!first || first[1] < pos[1]) first = pos
        count++
      }
      const hit = frame.pick(u, v)
      if (!first) {
        assert(!hit)
        continue
      }
      if (count > 1) folds++
      const [x, z] = onSheet(tile.centre, hit, c.R)
      assert(Math.hypot(x - first[0], z - first[2]) < 0.0001)
      checks++
    }
}
assert(folds > 25)
console.log('PASS surveyed elevations, polar and seam picking, front faces and water', {
  checks,
  worst,
  afloat,
  folds,
})
