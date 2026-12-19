import assert from 'node:assert/strict'
import { stars, gateDest } from '../web/galaxy.js'
import { fieldAt, stellarRadius, offset, lens } from '../web/parallax.js'
import { dot, distance, delta, unit, scale, sum } from '../web/orbitalframe.js'
import { systemShadows, footprints } from '../web/penumbra.js'
import {
  kindOf,
  shadowSearch,
  bestSites,
  targetSpot,
  shadowAt,
  trackShadow,
} from '../web/shadowguide.js'
import { solarExposure } from '../web/daylight.js'

// Independent approach: seen from the stellar centre, an external
// tangent to the stellar and receiver surfaces must pass inside the
// casting disc (or touch it at a grazing event).
let pairs = 0,
  total = 0,
  targets = 0,
  systems = 0,
  checked = 0,
  central = 0,
  largest = 0
const kinds = {},
  coverage = {}
for (const star of stars) {
  const { id, bodies } = star
  const radius = stellarRadius[star.star]
  const hits = systemShadows(id)
  if (hits.size) systems++
  const units = bodies.map((b) => unit(b)),
    ranges = bodies.map((b) => distance(b))
  for (const [i, a] of bodies.entries()) {
    const entries = footprints(id, i + 5)
    assert.ok(entries.length <= 1, 'one finite caster per receiver in this epoch')
    for (const [j, b] of bodies.entries()) {
      if (i === j) continue
      pairs++
      if (star.star === 5 || ranges[i] <= ranges[j]) continue
      const reach = Math.asin((radius + b[3]) / ranges[j]) + Math.asin((a[3] - radius) / ranges[i])
      const sep = offset(units[i], units[j])
      if (sep >= reach) continue
      total++
      assert.equal(entries[0]?.by, j + 5)
    }
    if (!entries.length) continue
    const e = entries[0]
    targets++
    const kind = kindOf(e)
    kinds[kind] = (kinds[kind] || 0) + 1
    const sites = bestSites(e)
    assert.ok(sites.length)
    for (const site of sites) {
      const i = site.way,
        w = star.ways[i]
      assert.equal(site.type, w[5] ? '空间站' : gateDest(star, i) != null ? '星门' : '航标')
      coverage[site.type] = (coverage[site.type] || 0) + 1
      const f = fieldAt(id, i),
        q = f.byKey.get('b' + e.way)
      const spot = targetSpot(f, q)
      assert.ok(spot && spot.cosine > 0 && spot.fraction >= 0 && spot.fraction < 1)
      if (spot.central) central++
      const at = sum(q.xyz, scale(spot.n, q.radius))
      const ray = delta(at, f.origin)
      assert.ok(dot(spot.n, ray) < 0)
      assert.ok(Math.abs(distance(ray) - spot.range) < 0.00001)
      const { yaw, pitch, cone } = trackShadow(f, q)
      const camera = lens(yaw, pitch, cone, 1620, 955)
      const hit = shadowAt(f, q, camera.f)
      assert.ok(hit)
      largest = Math.max(largest, Math.abs(hit.fraction - spot.fraction))
      // Compare against the observer solver from just above the surface;
      // exclude the ground itself as the normal faces the light.
      const before = fieldAt(id, i, sum(at, scale(spot.n, 0.0001)))
      const visible = solarExposure(before)
      assert.ok(Math.abs(visible.fraction - spot.fraction) < 0.003)
      checked++
    }
  }
}
console.log({ pairs, targets, systems, checked, central, largest, kinds, coverage })
assert.equal(total, targets)
assert.equal(systems, 241)
assert.equal(checked, 726)
assert.deepEqual(coverage, { 星门: 242, 航标: 251, 空间站: 233 })
assert.ok(largest < 1e-6)
assert.deepEqual(kinds, { 月影: 84, 行星影: 146, 卫星互食: 21 })
assert.equal(shadowSearch('夕岚巢 月影')[0].id, 647)
assert.equal(shadowSearch('投影', 0, 1000).length, 251)
assert.equal(shadowSearch('行星影', 0, 1000).length, 146)
assert.equal(shadowSearch('互食', 0, 1000).length, 21)
assert.equal(shadowSearch('星门'), null)
console.log('PASS angular tangencies, visible surface shots, all forecast locations and three families')
