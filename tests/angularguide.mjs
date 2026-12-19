import assert from 'node:assert/strict'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import { zoomDrive, centredFrame } from '../web/lensdrive.js'
import { fieldAt, offset, lens } from '../web/parallax.js'
import { stars, portList } from '../web/galaxy.js'
import { companionWay } from '../web/orbitaddress.js'
import { leg, KM_AU } from '../web/astrometry.js'
import { localFix } from '../web/shipview.js'
import { opticalSite, onSky, angularSize, targetPlate, facilitySearchBound } from '../web/angularsite.js'
import { focusPair, focalRule, projectedWindow } from '../web/focalrule.js'
import { deepField } from '../web/deepfield.js'
const full = process.argv.includes('--sweep')
const box = { left: 308, right: 1348, top: 258, bottom: 854 }
const focal = 990 / (2 * Math.tan((51 * Math.PI) / 360))
const narrow = { left: 27, right: 363, top: 314, bottom: 717 }
let stations = 0,
  legs = 0,
  high = 0,
  fit = 0,
  masked = 0,
  dark = 0,
  near = 0,
  real = 0,
  moving = 0,
  seen = 0
let largest = 0,
  maxView = 0,
  beam = 0,
  min = Infinity,
  max = 0,
  shadow
const styles = new Map()
for (const a of stars) {
  if (!full && ![0, 3, 12, 17, 30, 256, 272, 4002].includes(a.id)) continue
  for (const from of portList(a.id)) {
    stations++
    const field = fieldAt(a.id, from)
    const pair = companionWay(a, from)
    assert(!field.byKey.has('w' + from))
    for (const i of a.gates) {
      const q = field.byKey.get('w' + i)
      const site = opticalSite(field, q, catalog)
      assert.equal(site.q.type, 'gate')
      assert.equal(opticalSite(field, q, catalog), site)
      assert(Math.abs(leg(a.id, from, i, 0).au * KM_AU - q.distance) < 0.00002)
      assert(q.distance > KM_AU)
      const px = angularSize(site, focal * 96)
      if (px > largest) {
        largest = px
        shadow = [a.id, from, i]
      }
      assert(px < 0.003)
      assert(!onSky(field, catalog, focal * 96, site.n, 0.028).some((v) => v.site.q === q))
      legs++
      const cam = focusPair(field, site, box, focal)
      if (q.parent) high++
      else assert(!cam)
      if (site.dark) dark++
      if (!cam) continue
      fit++
      assert(q.parent)
      assert(cam.gap < 0.004)
      assert(cam.zoom > 0 && cam.zoom <= 32768)
      const parent = field.byKey.get(q.parent)
      const expected = Math.tan(offset(site.n, cam.n)) * cam.focal
      const disk = Math.tan(offset(parent.n, cam.n)) * cam.focal
      assert(Math.abs(cam.diskX + disk) < 0.0001)
      assert(Math.abs(cam.siteX - expected) < 0.0001)
      assert(cam.siteX < (box.right - box.left) * 0.4)
      assert(cam.radius < 0.37 * (box.bottom - box.top))
      assert(cam.transit === !!(cam.gap < parent.half))
      const foot = projectedWindow(site, cam.right, cam.up, cam.focal, cam.n)
      assert(foot.left <= cam.siteX + 0.0001 && foot.right >= cam.siteX - 0.0001)
      maxView = Math.max(maxView, foot.pixels)
      if (foot.pixels >= 1) seen++
      const range = focalRule(site.km, cam.focal, 116)
      assert(Math.abs((range.size / site.km) * cam.focal - range.width) < 1e-8)
      assert(range.width > 40 && range.width < 116.001)
      const small = focusPair(field, site, narrow, 498)
      if (small) {
        assert(small.radius < 0.37 * (narrow.bottom - narrow.top))
        assert(small.siteX < (narrow.right - narrow.left) * 0.4)
      }
    }
    if (pair == null) continue
    near++
    for (const d of [
      [0, 0, 0],
      [20, -14, 8],
      [-69, 21, 30],
    ]) {
      const eye = localFix(field, ...d).eye
      const who = eye.byKey.get('w' + pair)
      const site = opticalSite(eye, who, catalog)
      assert(site.m.way === pair && site.q.type === 'port')
      assert(site.radius + Math.hypot(...site.shift) < facilitySearchBound)
      assert(facilitySearchBound > 65 && facilitySearchBound < 96)
      const style = site.m.key
      if (!styles.has(style)) styles.set(style, [a.id, from, pair])
      if (site.dark) masked++
      const full = targetPlate(site, 512)
      const sw = projectedWindow(site, full.r, full.u, full.focal)
      assert(
        Math.max(Math.abs(sw.left), Math.abs(sw.right), Math.abs(sw.top), Math.abs(sw.bottom)) < 236,
      )
      for (const n of [1, 8, 32, 96]) {
        const f = focal * n
        const visible = onSky(eye, catalog, f, site.n, 0.45 / n).some((r) => r.site === site)
        if (site.dark) assert(!visible)
        else if (angularSize(site, f) >= 0.58) assert(visible)
        if (visible && n === 1) real++
      }
      const scale = angularSize(site, focal)
      max = Math.max(max, scale)
      min = Math.min(min, scale)
      beam = Math.max(beam, site.km)
      moving++
    }
  }
}
if (full) {
  assert.equal(stations, 15206)
  assert.equal(legs, 42990)
  assert.equal(near, 904)
  assert.equal(moving, 2712)
  assert.deepEqual(
    { high, fit, dark, seen, masked },
    { high: 30838, fit: 22700, dark: 12082, seen: 0, masked: 6 },
  )
  assert.equal(shadow[0], 301)
}
console.log(
  {
    stations,
    legs,
    high,
    fit,
    dark,
    largest,
    shadow,
    maxView,
    seen,
    near,
    moving,
    real,
    masked,
    beam,
    min,
    max,
  },
  Object.fromEntries(styles),
)
// A background field at high magnification must retain all the bright
// angular points across focal changes and display sizes.
for (const theta of [0, 0.78, 1.56, 2.2, 3.14, 5.24]) {
  const view = lens(theta, 0.313, 0.02, 1500, 900)
  const first = new Map()
  for (const power of [1, 2]) {
    const focal = 2e6 * power
    let registered = 0
    deepField({ ...view, focal, tx: 750 / focal, ty: 450 / focal, zx: 0, zy: 0 }, (x, y, l, tint) => {
      if (power === 1 && Math.abs(x) < 0.48 && Math.abs(y) < 0.48) first.set([x, y].join(','), tint)
      if (power === 2 && first.get([x / 2, y / 2].join(',')) === tint) registered++
    })
    if (power === 2) assert.equal(registered, first.size)
  }
  assert(first.size > 10)
}
console.log(
  'PASS heliocentric angular resolution, real host centring, moving observer, occlusion and exposure',
)
const arrival = fieldAt(0, 0)
const distant = opticalSite(arrival, arrival.byKey.get('w34'), catalog)
const ref = focusPair(arrival, distant, box, focal)
const zoom = zoomDrive()
let previous = 0
for (let i = 0; i < 2000; i += 10) {
  const step = zoom.sample(i, 'dawn/high', -1, ref.zoom)
  const view = centredFrame(distant, ref, step, focal)
  assert(step.zoom >= previous)
  assert(Math.abs(view.focal - focal * step.zoom) < 1e-7)
  assert(Math.abs(Math.tan(offset(view.n, distant.n)) * view.focal - view.pair.siteX) < 1e-5)
  previous = step.zoom
}
assert.equal(previous, ref.zoom)
const mid = zoom.sample(2000, 'dawn/high', 1, 1)
assert(Math.abs(mid.zoom - previous) < 1e-5)
const a = zoom.sample(2720, 'dawn/high', 1, 1)
const b = zoom.sample(2720, 'dawn/high', 8, 8)
assert(Math.abs(a.zoom - b.zoom) < 1e-9 && a.mix === b.mix)
assert.equal(zoom.sample(2800, 'dawn/high', 32, 32, true).zoom, 32)
zoom.clear()
assert.equal(zoom.sample(3000, 'dawn/high', 32, 32).zoom, 1)
assert.equal(zoom.sample(3100, 'another system', 96, 96).zoom, 1)
console.log('PASS log focal transitions, same timestamp interruption, new addresses and reduced motion')
