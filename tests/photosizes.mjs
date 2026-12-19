import assert from 'node:assert/strict'
import { stars } from '../web/galaxy.js'
import { fieldAt, lens } from '../web/parallax.js'
import { clearRays } from '../web/sunrays.js'
import { solarExposure, transmission } from '../web/daylight.js'
import { silhouette } from '../web/solardisc.js'
import { lightComparison, comparisonPanel } from '../web/shineview.js'

let checks = 0,
  arcError = 0
let total = 0,
  maxDiff = 0,
  gateCount = 0
// The instrument aperture has a flat sensor. Compare each projected mask
// against tangent rays over a square aperture, rather than solar flux
// (which weights by incidence angle).
function check(light, body) {
  const points = silhouette(light, body)
  let area = 0
  for (const [i, [x, y]] of points.entries()) {
    assert(x * x + y * y <= 1 + 2e-12)
    const [a, b] = points[(i + 1) % points.length]
    area += x * b - y * a
  }
  const k = Math.tan(light.half),
    [a, b, c] = lens(light.yaw, light.pitch, 1, 1, 1).local(body.n)
  const n = 192,
    ratio = (body.radius / body.distance) ** 2
  let inside = 0
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const x = (2 * i + 1) / n - 1,
        y = (2 * j + 1) / n - 1
      if (x * x + y * y > 1) continue
      const X = k * x,
        Y = k * y
      if (a * X + b * Y + c <= 0) continue
      const cross = (b - Y * c) ** 2 + (a - X * c) ** 2 + (a * Y - b * X) ** 2
      if (cross < ratio * (1 + X * X + Y * Y)) inside++
    }
  const diff = Math.abs(0.5 * Math.abs(area) - (4 * inside) / (n * n)) / Math.PI
  maxDiff = Math.max(maxDiff, diff)
  assert(diff < 0.003, JSON.stringify({ diff, target: body.name }))
  total++
}
for (const a of stars) {
  const origin = fieldAt(a.id, 0)
  const pair = lightComparison(origin, origin.light)
  for (const g of a.gates) {
    const ref = pair.read(g),
      p = a.ways[g]
    const d = Math.sqrt(p[0] ** 2 + p[1] ** 2 + p[6] ** 2)
    const r = origin.light.radius
    assert(Math.abs((ref.scale * Math.sqrt(d * d - r * r)) / r - 1) < 2e-12)
    assert.equal(ref.body.key, 'sun')
    gateCount++
  }
  const view = comparisonPanel(pair, origin)
  assert(!/NaN|undefined|Infinity/.test(view.details), a.name)
  assert(view.details.includes('data-solar-read'))
  for (let way = 0; way < a.ways.length; way++) {
    const f = fieldAt(a.id, way)
    const light = solarExposure(f)
    if (light.kind !== 'partial' && light.kind !== 'transit') continue
    let sum = 0
    transmission(f.light.half, light.list, (_theta, _left, _right, w) => {
      sum += w
    })
    arcError = Math.max(arcError, Math.abs(light.fraction - sum))
    const points = clearRays(f.light, light.list)
    assert(points && points.length === 128)
    for (let n = 0; n < 128; n += 2) {
      const x = points[n] * Math.tan(f.light.half),
        y = points[n + 1] * Math.tan(f.light.half)
      const theta = Math.atan(Math.hypot(x, y))
      assert(theta <= f.light.half * (1 + 1e-7))
      const angle = Math.atan2(y, x)
      for (const c of light.list) {
        const h =
          Math.sin((theta - c.delta) / 2) ** 2 +
          Math.sin(theta) * c.span * Math.sin((angle - c.bearing) / 2) ** 2
        assert(h >= c.edge * (1 - 2e-7) - 1e-17)
      }
      checks++
    }
    for (const m of light.list) check(f.light, m.body)
  }
}
assert.equal(gateCount, 11088)
assert(total >= 1238)
assert(arcError < 1e-6)
assert.equal(checks, 1238 * 64)
console.log({ checks, arcError })
console.log('PASS all primary views, lens scales at all gates and foreground mask area', {
  total,
  maxDiff,
  gateCount,
})
