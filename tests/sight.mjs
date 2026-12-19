import assert from 'node:assert/strict'
import { fieldAt } from '../web/parallax.js'
import { game } from './harness.mjs'
import { stars, edgeLength, gateWay } from '../web/galaxy.js'
import { direction, skyExposure } from '../web/firmament.js'
import { cloudFields } from '../web/clouds.js'

let n = 0
for (const a of stars) {
  assert.equal(direction(a.id, a.id), null)
  const b = cloudFields(a.id)[a.region]
  assert.ok(b.angular > 0 && b.angular < Math.PI && b.distance > 0 && b.n.every(Number.isFinite))
  for (const i of a.links) {
    const q = direction(a.id, i),
      t = direction(i, a.id)
    assert(q.azimuth >= 0 && q.azimuth < 360 && Math.abs(q.latitude) <= Math.PI / 2)
    assert.ok(Math.abs(q.distance - edgeLength(a, stars[i])) < 1e-7)
    assert.ok(Math.abs(Math.hypot(q.x, q.y, q.z) - 1) < 1e-10)
    assert.ok(Math.abs(q.x + t.x) + Math.abs(q.y + t.y) + Math.abs(q.z + t.z) < 1e-10)
    n++
  }
}
const tw = 1024,
  plane = new Uint8Array(2 * tw * tw)
for (const i of [0, 1, 64, 512, 4000]) {
  skyExposure(i, plane, tw)
  const get = (x, y) => plane[4 * (tw * y + (x & (tw - 1))) + 1]
  for (const j of stars[i].links) {
    const q = direction(i, j)
    const x = Math.floor((q.yaw / (Math.PI * 2) + 0.5) * tw),
      y = Math.floor(((q.latitude / Math.PI + 0.5) * tw) / 2)
    assert.ok(get(x, y) > 12, 'exposure of ' + i + ' -> ' + j)
  }
}
console.log(
  'PASS',
  n,
  'reciprocal bearings with physical distances, regional cloud scale and projected stellar pixels',
)
// Independent angular check. After switching to physical radii, the old
// decorative planet no longer intercepts the line of sight to system 48.
// The actual silhouette of III does cover system 26 from this harbour.
function occluders(id) {
  const { x, y, z } = direction(0, id)
  return fieldAt(0, 0)
    .discs.filter((q) => Math.acos(x * q.n[0] + y * q.n[1] + z * q.n[2]) < q.half)
    .map((q) => q.key)
}
assert.deepEqual(occluders(48), [])
assert.deepEqual(occluders(26), ['b7'])
if (process.argv.includes('--unit')) process.exit(0)
await game(async (pilot) => {
  const { p, wait, open, click, close, snapshot } = await pilot(1480, 866)
  const center = async (id) => {
    await wait(
      (i) =>
        document.querySelector('#finder').dataset.target === String(i) &&
        !document.querySelector('#finder .sky-chosen').hidden,
      id,
    )
    await p.waitForTimeout(1200)
    const point = await p.locator('#finder .sky-chosen').boundingBox()
    const { width, height } = p.viewportSize()
    assert.ok(
      Math.abs(point.x + 14 - width * (width / height < 1.15 ? 0.505 : 0.463)) < 22,
      JSON.stringify(point),
    )
    assert.ok(point.y > height * 0.14 && point.y < height * 0.63, JSON.stringify(point))
  }
  const key = (k) => p.keyboard.press(k)
  await key(',')
  await center(1)
  await snapshot('skyguide-orchid')
  await key('ArrowRight')
  await center(64)
  await snapshot('skyguide-hole')
  await click('.finder-group [data-star="48"]')
  await center(48)
  assert.equal(await p.locator('[data-sky-status]').textContent(), '')
  await snapshot('skyguide-clear')
  await open('map')
  await p.locator('.route-find input').fill('#26')
  await p.locator('.route-find input').press('Enter')
  await click('[data-nav=sight]')
  await center(26)
  assert.match(await p.locator('[data-sky-status]').textContent(), /天体遮挡/)
  await snapshot('skyguide-occult')
  await click('.finder-group [data-star="224"]')
  await center(224)
  await snapshot('skyguide-gate')
  assert.equal(gateWay(0, 224), 35)
  assert.match(await p.locator('.finder-legend').textContent(), /深空星门 · 39\.71 AU/)
  await click('[data-find=pin]')
  assert.ok(await p.locator('#finder').isHidden())
  await wait(() => document.querySelector('#itinerary').innerText.includes('长夜之冠'))
  assert.equal(await p.evaluate(() => messages.self.action), 'idle')
  await open('map')
  const input = p.locator('.route-find input')
  await input.fill('#2045')
  await input.press('Enter')
  await click('[data-nav=sight]')
  await center(2045)
  assert.equal(await p.locator('[data-find=pin]').count(), 0)
  await snapshot('skyguide-far')
  await click('[data-find=plan]')
  await wait(() => document.querySelector('#dialog').open)
  await close()
  await key(',')
  await center(224)
  await p.setViewportSize({ width: 360, height: 740 })
  await click('.finder-group [data-star="16"]')
  await center(16)
  await snapshot('skyguide-phone')
  const dims = await p.locator('#finder aside').evaluate((e) => [e.clientWidth, e.scrollWidth])
  assert.equal(dims[0], dims[1])
  await click('[data-find=close]')
  assert.ok(await p.locator('#finder').isHidden())
  console.log(
    'PASS select, reorient, flag, system map roundtrip, 360px controls. No unintended movement.',
  )
})
