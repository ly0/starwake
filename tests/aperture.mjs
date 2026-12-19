import { stationDesignCount as yardCount } from '../web/harbours.js'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stars } from '../web/galaxy.js'
import { KM_AU } from '../web/astrometry.js'
import { KM_LY } from '../web/lightyear.js'
import { LIGHT_KM_S, lightTime } from '../web/lightclock.js'
assert.ok(Math.abs(KM_AU / LIGHT_KM_S - 499.004783836) < 1e-9)
assert.ok(Math.abs(KM_LY / LIGHT_KM_S - 365.25 * 86400) < 1e-8)
assert.equal(lightTime(KM_AU), '8 分 19 秒')
assert.equal(lightTime(179310.685), '598.1 毫秒')
assert.equal(lightTime(1727292779.31), '1 小时 36 分 2 秒')
import {
  sightline,
  limbPath,
  imagePlane,
  dimensionsAt,
  clearRay,
  horizon,
  perspective,
  rackFocus,
} from '../web/baseline.js'
import { fieldAt, offset, lens, framing, angle, standardCone } from '../web/parallax.js'
import { OrthographicCamera, Vector3 } from 'three'

const catalog = JSON.parse(readFileSync('internal/sim/catalog.json', 'utf8'))
const records = { sightlines: 0, clear: 0, hidden: 0, partial: 0, different: 0, matched: 0 }
let minRatio = Infinity,
  maxMiss = 0,
  near = Infinity,
  far = 0,
  minAngle = Infinity,
  maxAngle = 0,
  worst = 0
const env = process.argv.includes('--sweep')
const covered = new Set()
const shot = (a, p, w = 1061, h = 783) => lens(a.yaw, a.pitch, p || a.cone, w, h)
let rayCount = 0
function verifyMask(site, b, camera) {
  const poly = limbPath(site, b, camera, 2)
  const within = (x, y) => {
    let inside = false
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i],
        c = poly[j]
      if (a.y > y !== c.y > y && x < a.x + ((c.x - a.x) * (y - a.y)) / (c.y - a.y)) inside = !inside
    }
    return inside
  }
  for (let i = 0; i < 33; i++) {
    for (let j = 0; j < 33; j++) {
      const x = (camera.width * (i + 0.5)) / 33,
        y = (camera.height * (j + 0.5)) / 33
      const ray = camera.unproject(x, y)
      if (offset(site.n, ray) > 1.6 * site.limit) continue
      if (Math.abs(offset(b.n, ray) - b.half) * camera.focal < 0.1) continue
      const visible = clearRay(b, ray, site.km)
      assert.equal(within(x, y), visible, 'conic vs ray ' + [site.m.spot.id, b.key, x, y])
      rayCount++
    }
  }
}
function calibrate(site, view) {
  const map = imagePlane(site, view)
  assert.ok(map)
  const w = 507,
    h = 403,
    l = 249,
    t = 142
  const { x, y, k, frame } = map
  const vector = (q) => new Vector3(q[0], q[2], q[1])
  const camera = new OrthographicCamera(
    (l - x) / k,
    (l + w - x) / k,
    (y - t) / k,
    (y - t - h) / k,
    0.01,
    200,
  )
  camera.up.copy(vector(frame.down)).negate()
  camera.position.copy(vector(frame.toward)).multiplyScalar(80)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  perspective(camera.projectionMatrix.elements, map, l, t, w, h, 80)
  for (const p of site.m.points) {
    const actual = vector(p).project(camera)
    const point = map.project({ offset: p.map((v, i) => v + site.shift[[0, 2, 1][i]]) })
    const err = Math.hypot(
      point.x - (l + (w * (actual.x + 1)) / 2),
      point.y - (t + (h * (1 - actual.y)) / 2),
    )
    assert.ok(err < 0.0001, site.m.key + ' projection error ' + err)
    worst = Math.max(worst, err)
  }
}
const all = env
  ? stars
  : stars.filter((s) => s.id < 30 || s.id % 170 === 1 || s.id === 54 || s.id === 64)
for (const s of all) {
  const id = s.id
  for (let way = 0; way < s.ways.length; way++) {
    if (!env && id > 1 && way !== 0 && way !== s.gates[0]) continue
    const f = fieldAt(id, way)
    for (const q of f.markers) {
      const site = sightline(f, q, catalog),
        { n, km, fit, dark, masks } = site
      const view = shot(fit)
      records.sightlines++
      if (dark) records.hidden++
      else if (masks.length) records.partial++
      else records.clear++
      if (!!dark !== !!q.shadow?.full) records.different++
      if (masks.length || !!dark !== !!q.shadow?.full) {
        const mask = dark || masks[0] || q.shadow.disc
        let visible = 0
        for (const p of site.vertices) {
          const pos = p.map((x, i) => x + site.body[i]),
            d = Math.hypot(...pos)
          const ray = pos.map((x) => x / d)
          if (f.discs.every((b) => clearRay(b, ray, d))) visible++
        }
        if (dark) assert.equal(visible, 0)
        else if (masks.length) {
          assert.ok(visible > 0)
          for (const b of masks) {
            // Track the foreground/body ratio as a separate survey statistic.
            // The contour samples a strip four apparent radii in either direction.
            minRatio = Math.min(minRatio, b.half / site.limit)
            assert(Math.tan(b.half) > 8 * Math.tan(site.limit))
            assert.ok(b.distance < site.km - site.radius)
            for (const factor of [1, 3, 40, 2500]) {
              verifyMask(site, b, shot(fit, fit.cone / factor))
              verifyMask(
                site,
                b,
                shot({ ...fit, pitch: fit.pitch + 0.17 * fit.cone }, fit.cone / factor, 415, 991),
              )
            }
          }
        } else assert.equal(visible, site.vertices.length)
        console.log(
          'limb',
          id,
          way,
          q.way,
          !!dark,
          !!q.shadow?.full,
          visible,
          site.vertices.length,
          mask.key,
        )
      }
      const p = view.project(n)
      const miss = Math.hypot(p.x - view.width / 2, p.y - view.height / 2)
      maxMiss = Math.max(maxMiss, miss)
      assert.ok(miss < 0.004, 'drift ' + miss)
      const dimensions = dimensionsAt(site, view)
      const { left, right, top, bottom, width, height } = dimensions
      assert.ok(left > 6 && right < view.width - 6 && top > 6 && bottom < view.height - 6)
      assert.ok(Math.max(width, height) > 213, 'target too small')
      assert.ok(site.width > 0 && site.height > 0)
      if (dark) assert.ok(!clearRay(dark, n, km))
      if (!masks.length && !dark)
        assert.equal(
          f.discs.some((d) => !clearRay(d, n, km)),
          false,
        )
      if (id === 0 && way === 0) {
        console.log('home', q.name, angle(site.width), angle(site.height), dark?.name || 'clear')
        if (q.way === 34) {
          // The installation points to the receiving system in three dimensions.
          assert.equal(angle(site.fit.cone), '450.9 μas')
          assert.equal(angle(site.width), '269.9 μas')
          assert.equal(angle(site.height), '286.6 μas')
          const pixels =
            (2 * Math.tan(site.height * 0.5) * 1080) / (2 * Math.tan(standardCone * 0.5))
          assert.ok(Math.abs(pixels - 1.299686e-6) < 1e-12)
          console.log('true height at 60 degree 1080 px short axis', pixels)
        }
        if (q.way === 18) assert.equal(dark?.name, '曙光星系 III-1')
        if (q.way === 12) assert.equal(dark?.name, '曙光星系 VIII')
      }
      if (!covered.has(site.m.key) || km < near || km > far) {
        covered.add(site.m.key)
        const begin = framing(f, q)
        assert.deepEqual(rackFocus(begin, fit, 1), fit)
        assert.deepEqual(rackFocus(fit, begin, 1), begin)
        for (let tick = 0; tick <= 12; tick++) {
          const aim = rackFocus(begin, fit, tick / 12)
          const a = shot(aim)
          assert.ok(Number.isFinite(offset(a.f, n)))
          const projected = a.project(n)
          if (projected) assert.ok(Math.abs(projected.x) < 15000 && Math.abs(projected.y) < 15000)
        }
        const polygon = horizon(site, view)
        assert.ok(polygon.length > 2)
        calibrate(site, view)
        calibrate(
          site,
          shot({ ...fit, yaw: fit.yaw + 0.13 * fit.cone, pitch: fit.pitch + 0.22 * fit.cone }),
        )
        records.matched++
      }
      near = Math.min(near, km)
      far = Math.max(far, km)
      minAngle = Math.min(minAngle, site.width, site.height)
      maxAngle = Math.max(maxAngle, site.width, site.height)
    }
  }
  if (env && (id + 1) % 512 === 0) console.log('swept', id + 1, records.sightlines)
}
console.log({
  records,
  rayCount,
  near,
  far,
  covered: covered.size,
  maxMiss,
  worst,
  minAngle: angle(minAngle),
  maxAngle: angle(maxAngle),
})
assert.equal(covered.size, yardCount + 3)
if (env) {
  console.log('minimum foreground radius ratio', minRatio)
  assert(Math.abs(minRatio - 13.89617790796) < 1e-7)
}
if (env)
  assert.deepEqual(
    [records.sightlines, records.clear, records.hidden, records.partial, records.different],
    // Current high orbits after the feeder and satellite yard surveys. Each
    // obscured sample above is also checked against individual rays.
    [721077, 435466, 284337, 1274, 584],
  )
if (env)
  assert.equal(
    records.sightlines,
    stars.reduce(
      (n, a) =>
        n + (a.ways.length - 1) * a.ways.filter((w, j) => w[5] || a.gates.includes(j)).length,
      0,
    ),
  )
console.log(
  'PASS installed angles, accurate subrect projection, calibration and unobscured or blocked lines of sight',
)
