// Compare parallel-camera distances against the perspective instrument,
// then test the actual orientation and the centre of each marker in 3D.
import assert from 'node:assert/strict'
import { stars, gateDest, portList } from '../web/galaxy.js'
import { fieldAt } from '../web/parallax.js'
import { planeAt, pierce } from '../web/ringray.js'
import { bandSearch } from '../web/bandindex.js'
import { bandOrbit, bandCamera, bandView, bandFraming } from '../web/bandorbit.js'
import { ephemeris, observer, orbitView, dot, distance, delta } from '../web/orbitalframe.js'
const stats = { stations: 0, gates: 0, off: 0, behind: 0, ahead: 0, hidden: 0, skipped: 0 }
let max = 0,
  count = 0,
  min = Infinity,
  closest
const near = (a, b, tol = 2e-6) => {
  max = Math.max(max, Math.abs(a - b))
  count++
  assert.ok(Math.abs(a - b) < tol, `${a} / ${b}`)
}
const sorted = bandSearch('环距', 1e5)
const entries = new Map(sorted.map((x) => [x.id + '-' + x.way, x]))
assert.equal(sorted.length, 5961)
assert.equal(entries.size, sorted.length)
assert.ok(sorted.every((x, i) => !i || x.km >= sorted[i - 1].km))
let projections = 0
for (const a of stars) {
  const paths = ephemeris(a).sites
  for (const i of [...portList(a.id), ...a.gates]) {
    const path = paths[i],
      b = bandOrbit(a, path)
    const w = a.ways[i]
    if (!w[2] || w[3] || ![1, 6].includes(w[4])) {
      assert.equal(b, null)
      stats.skipped++
      continue
    }
    assert.ok(b)
    if (gateDest(a, i) != null) stats.gates++
    else stats.stations++
    assert.equal(b.i, w[2] + 4)
    const field = fieldAt(a.id, i)
    const p = planeAt(field, field.byKey.get(field.home))
    near(b.height, p.height)
    near(b.span, p.radial)
    near(b.gap, p.distance)
    if (b.gap < min) {
      min = b.gap
      closest = [a.id, i]
    }
    near(dot(b.pole, b.nearest), 0)
    near(distance(delta(path.a, b.nearest)), b.gap)
    assert.ok(b.edge >= b.near && b.edge <= b.far)
    const side = bandCamera(b, 'cut'),
      top = bandCamera(b, 'pole')
    near(dot(side.toward, b.pole), 0)
    near(dot(side.toward, path.a), 0)
    near(dot(top.toward, b.pole), 1)
    near(Math.hypot(...side.project(delta(path.a, b.nearest)).slice(0, 2)), b.gap)
    near(Math.hypot(...top.project(path.a).slice(0, 2)), p.radial)
    assert.equal(bandView(side, b).mode, 'cut')
    assert.equal(bandView(top, b).mode, 'pole')
    const site = entries.get(a.id + '-' + i)
    near(site.km, b.gap)
    assert.equal(site.gate, gateDest(a, i) != null)
    for (const [w, h] of [
      [308, 310],
      [381, 366],
      [744, 275],
      [854, 649],
      [561, 329],
      [705, 400],
    ]) {
      for (const measure of [false, true]) {
        const v = bandFraming(side, b, w, h, measure)
        const [cx, cy] = side.project(b.path.center)
        for (const pt of [b.nearest, b.path.a]) {
          const [dx, dy] = side.project(pt)
          const x = (cx - v.x + dx) * v.px + w * 0.5
          const y = (cy - v.y + dy) * v.px + h * 0.5
          assert.ok(
            x > (w < 510 ? 20 : 150) &&
              x < w - 24 &&
              y > (w < 510 ? 139 : 35) &&
              y < h - (measure ? 78 : 47),
            `${x} / ${y} in ${w} ${h}`,
          )
          projections++
        }
      }
    }
    for (const v of [
      top,
      orbitView(path),
      observer(0.045 * a.id, 1.33),
      observer(-0.13 * i, -0.62),
    ]) {
      const state = bandView(v, b)
      if (state.hidden) stats.hidden++
      if (state.alignment === 'edge') continue
      stats[state.alignment]++
      const ray = [v.toward[0], v.toward[2], v.toward[1]]
      const positive = pierce(p, ray),
        negative = pierce(
          p,
          ray.map((u) => -u),
        )
      assert.ok(!!positive !== !!negative)
      const actual = positive || negative
      near(state.radiusOnPlane, actual.span, 0.0001)
      const kind = actual.tau > 0.0001 ? (positive ? 'behind' : 'ahead') : 'off'
      assert.equal(state.alignment, kind)
      near(state.through, actual.through)
    }
  }
}
console.log(stats, { closest, min, max, count, projections })
assert.equal(stats.stations + stats.gates + stats.skipped, 26294)
assert.deepEqual(closest, [3982, 0])
assert.ok(stats.hidden > 100 && stats.behind > 100 && stats.ahead > 100)
console.log('PASS instrument and map match at every installed ringed site')
