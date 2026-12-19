import { stationDesignCount as yardCount } from '../web/harbours.js'
// stdin from TestBurnForecast. Compare client and server at full sensor
// precision first, then exercise the same points from owner packets.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inflateSync, inflateRawSync } from 'node:zlib'
import { speedForecast } from '../web/speedforecast.js'
import { linkAxis } from '../web/gateaxis.js'
import { flightSite } from '../web/helmwatch.js'
import { fairway, surfaceProbe } from '../web/motioncast.js'
const file = (p) => readFileSync(new URL(p, import.meta.url))
const source = inflateRawSync(file('../internal/sim/solids.bin'))
const catalog = JSON.parse(file('../internal/sim/catalog.json'))
// Eight founding ships precede the NPCs. Extension radii come from the manifest.
let offset = 4 * (8 + catalog.npcHulls.length),
  faces = 0
const models = Array.from({ length: yardCount + 3 }, (_, k) => {
  const bytes = inflateSync(file('../web/media/fairways/site-' + k + '.bin'))
  const chart = fairway(k, bytes)
  const n = source.readUInt32LE(offset)
  assert.equal(chart.radii.length, catalog.hulls.length)
  for (let j = 0; j < chart.radii.length; j++)
    assert(
      Math.abs(
        chart.radii[j] - ((j < 8 ? source.readUInt32LE(4 * j) : catalog.hulls[j].radiusMM) + 2000) / 1e6,
      ) < 1e-12,
    )
  const view = Buffer.from(chart.faces.buffer)
  assert.equal(view.length, n * 18)
  assert(view.equals(source.subarray(offset + 4, offset + 4 + n * 18)))
  offset += 4 + n * 18
  faces += n
  return chart
})
// The independently baked opaque stream stores four corners per quad.
const yards = JSON.parse(file('../web/media/yards/index.json'))
assert.equal(yards.length, models.length)
assert.equal(faces, yards.reduce((total, asset) => total + asset.vertices / 2, 0))
assert.equal(source.length - offset, models.length * 98 * 4)
let sites = 0,
  burns = 0,
  hits = 0,
  gates = 0,
  worst = 0,
  worstHit = 0,
  worstMiss = 0,
  gaps = 0,
  already = 0,
  immediate = 0,
  window = 0,
  delayed = 0
const times = []
for (const line of readFileSync(0, 'utf8').trim().split('\n')) {
  const [op, ...args] = JSON.parse(line)
  if (op === 'axes') {
    const [id, way, k, ...vectors] = args
    const site = flightSite(id, way, catalog)
    assert.equal(site.model, k)
    for (const [i, x] of [site.center, ...site.basis].entries())
      for (let j = 0; j < 3; j++) worst = Math.max(worst, Math.abs(vectors[i][j] - x[j] * 1e6))
    sites++
  } else if (op === 'aperture') {
    const [k, h, id, way, blocked] = args
    let intersection = false
    const site = flightSite(id, way, catalog)
    const [x, y, z] = linkAxis(id, way).n
    const axis = [x, -z, y]
    const probe = surfaceProbe(models[k], site, h)
    for (let n = -50; n < 50; n++) {
      const q = site.center.map((v, i) => v * 1000 + axis[i] * n * 100)
      const v = axis.map((x) => x * 500)
      if (probe(q, v, v, 1, 0.2) !== null) {
        intersection = true
        break
      }
    }
    assert.equal(intersection, blocked, JSON.stringify({ k, h, blocked }))
    gates++
  } else {
    assert.equal(op, 'burn')
    const [id, way, k, h, j, d, helm, percent, speed, boostTicks, tick, location, cutUntil] = args
    const owner = { action: 'cruise', helm, speed, boostTicks }
    const site = flightSite(id, way, catalog)
    const probe = surfaceProbe(models[k], site, h)
    assert(probe)
    const t = performance.now()
    const plan = speedForecast(d, owner, {}, percent, 192, probe)
    times.push(performance.now() - t)
    const actual = plan.cut ? plan.at : 0
    const end = plan.course.at(-1)
    const error = Math.hypot(...[end.x, end.y, end.z].map((v, i) => v * 1e6 - location[i]))
    if (tick) worstHit = Math.max(worstHit, error)
    else worstMiss = Math.max(worstMiss, error)
    if (tick) {
      if (cutUntil < 0) already++
      else if (!cutUntil) immediate++
      else window++
      if (plan.cutUntil !== cutUntil && gaps++ < 4)
        console.log({ k, h, j, tick, cutUntil, client: plan.cutUntil })
    }
    if (tick !== actual) {
      if (delayed++ < 2) console.log({ k, h, j, tick, actual, error })
    }
    assert.equal(plan.speeds.length, tick || 31)
    assert.equal(plan.course.length, tick ? tick + 1 : 31)
    assert.equal(plan.cut, tick ? '擦碰' : '')
    hits += Number(tick > 0)
    burns++
  }
}
times.sort((a, b) => a - b)
assert(
  sites === 26294 &&
    worst < 0.501 &&
    burns === (yardCount + 3) * 64 * catalog.hulls.length &&
    hits > 4000 &&
    gates === 3 * catalog.hulls.length &&
    delayed === 0,
)
assert(worstHit < 1 && worstMiss < 1, JSON.stringify({ worstHit, worstMiss }))
assert.equal(gaps, 0)
assert(already && immediate && window && already + immediate + window === hits)
console.log('PASS axes mm, exact faces, apertures, powered fixes and throttle windows', {
  sites,
  worst,
  faces,
  gates,
  burns,
  hits,
  worstHit,
  worstMiss,
  delayed,
  gaps,
  already,
  immediate,
  window,
  medianMs: times[times.length >> 1],
  p99Ms: times[Math.floor(0.99 * times.length)],
  maxMs: times.at(-1),
})
