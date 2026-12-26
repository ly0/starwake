import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { Crust, rangeBearing } from '../web/crust.js'
import { springCourse } from '../web/flightatlas.js'
import { lineSpacing, reliefPlate } from '../web/hypsometry.js'
import { mapLocal, projection } from '../web/planisphere.js'

const rows = await chartworld('terrainProof')
const types = new Set()
let pixels = 0
for (const [chart] of rows) {
  const c = new Crust(chart)
  if (!c.solid || types.has(c.terrain)) continue
  types.add(c.terrain)
  for (const [width, height, step] of [
    [1, 1, 0.8],
    [116, 79, 12],
    [319, 187, 3.1],
    [94, 131, 87],
  ]) {
    const dim = { width, height, step, point: chart.sites[0].at }
    const first = mapLocal(c, dim)
    const next = mapLocal(c, dim)
    assert.deepEqual(next, first)
    for (let k = 0; k < first.length; k += 4) {
      assert.equal(first[k + 3], 255)
      assert(first[k] + first[k + 1] + first[k + 2] > 8)
      pixels++
    }
  }
}
assert.deepEqual([...types].sort(), [0, 2, 3, 4, 5, 7])

const level = (depth, stage, terrain = 7) => {
  const heights = new Float32Array(49).fill(stage - depth)
  const water = new Float32Array(49).fill(stage)
  const p = reliefPlate({ liquid: true, terrain }, 5, 5, 2, heights, water)
  assert(heights.every((h) => h === stage - depth))
  assert(water.every((h) => h === stage))
  return Array.from(p.slice(48, 51))
}
let brightness = Infinity
for (const d of [0.25, 1, 3, 9, 19, 45, 95, 180, 360, 800]) {
  const pixel = level(d, 0)
  assert.deepEqual(level(d, 247), pixel)
  assert.notDeepEqual(level(d, 0, 2), pixel)
  const y = pixel[0] + pixel[1] + pixel[2]
  assert(y < brightness)
  brightness = y
}
let last = 0
for (let i = -50; i < 128; i++) {
  const next = lineSpacing(2 ** (i / 12))
  assert(next >= last && next > 0)
  last = next
}

const [chart] = await chartworld('overfallProof')
const c = new Crust(chart)
const { path, impact } = springCourse(c)
assert.equal(springCourse({ liquid: true }), null)
assert(path.length > 65)
let above = Infinity
for (const p of path) {
  const s = c.surface(p)
  assert(s.wet && s.water > 0 && s.water < above)
  above = s.water
}
assert(Math.abs(above - chart.spring.rise) < 0.001)
const lastAt = path.at(-1)
const run = rangeBearing(lastAt, impact, c.R).range
assert(Math.abs(run - chart.spring.speed * Math.sqrt((2 * above) / chart.gravity)) < 0.02)
assert(c.surface(impact).wet && c.surface(impact).water === 0)
let worst = 0,
  checks = 0
for (const [w, h] of [
  [820, 560],
  [1120, 705],
  [384, 512],
])
  for (const zoom of [1, 2.4, 5.8, 11]) {
    const view = projection('local', w, h, path[30], c.R, zoom)
    for (const p of [...path, impact]) {
      const q = view.pick(...view.place(p))
      worst = Math.max(worst, rangeBearing(q, p, c.R).range)
      checks++
    }
  }
assert(worst < 0.0001)
console.log({ types: types.size, pixels, stream: path.length, run, checks, worst })
