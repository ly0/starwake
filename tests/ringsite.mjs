import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { sunSearch } from '../web/sunmap.js'
import { fieldAt } from '../web/parallax.js'
import { planeAt, ringScreen } from '../web/ringray.js'
import { sunlight } from '../web/solarflux.js'
assert.equal(sunSearch('星门环影', 0, 1000).length, 70)
assert.equal(sunSearch('空间站 环影', 0, 1000).length, 136)
assert.equal(sunSearch('狮心渡口 环影')[0].way, 19)
const small = process.argv.includes('--phone')
await game(async (pilot) => {
  const { p, click, open, wait, snapshot } = await pilot(...(small ? [393, 852] : [1920, 1080]))
  const where = () => p.evaluate(() => [messages.scene.sector.id, messages.scene.sector.orbit || 0])
  const start = await where()
  const key = (s) => p.keyboard.press(s)
  const read = async () => {
    if (!(await p.locator('.ob-right').isVisible())) await click('.ob-target [data-opt=readout]')
  }
  const snap = async (id) => {
    await p.mouse.move(12, 145)
    await p.waitForTimeout(600)
    await snapshot((small ? 'strata-mobile-' : 'strata-') + id)
  }
  const shot = (id, way, key) =>
    wait(
      ([id, way, key]) => {
        const d = document.querySelector('#observatory')
        return (
          d?.open && +d.dataset.system === id && +d.dataset.way === way && d.dataset.object === key
        )
      },
      [id, way, key],
    )
  const fits = async () =>
    assert.deepEqual(
      await p
        .locator('.ob-data')
        .evaluate((e) => [
          e.scrollWidth - e.clientWidth,
          ...[...e.querySelectorAll('.ob-strata button,.sun-strata,.ob-strata>div')]
            .filter((n) => n.scrollWidth > n.clientWidth + 1)
            .map((n) => n.innerText),
        ]),
      [0],
    )
  const locate = async (term) => {
    const input = p.locator('.route-find input')
    await input.fill(term)
    await input.press('Enter')
    await p.locator('.orbit-target [data-sunview]').waitFor({ state: 'visible' })
  }
  await open('map')
  await locate('狮心渡口 环影')
  const badge = p.locator('.orbit-target [data-sunview]')
  assert.equal(await badge.textContent(), '环影')
  await snap('search')
  await badge.click()
  await shot(52, 19, 'sun')
  await snap('primary')
  await read()
  const value = async (attr) =>
    Number(await p.locator('[data-' + attr + ']').getAttribute('data-' + attr))
  const f = fieldAt(52, 19),
    r = ringScreen(f)
  assert.equal(await value('sunlit'), 1)
  assert.ok(Math.abs((await value('through')) - r.factor) < 1e-8)
  assert.ok(Math.abs((await value('radiance')) - sunlight(f).direct * r.factor) < 1e-9)
  await fits()
  await click('[data-filter-body="b8"]')
  await shot(52, 19, 'b8')
  await p.waitForTimeout(1820)
  await snap('whitebridge')
  await read()
  await fits()
  assert.equal(await value('plane-distance'), r.plane.distance)
  if (small) await snap('scale')
  await click('[data-filter-body="sun"]')
  await shot(52, 19, 'sun')
  await key('c')
  await wait(() => document.querySelector('.sh-section'))
  await read()
  await click('[data-sh-pick="0"]')
  await shot(52, 0, 'sun')
  await read()
  assert.equal(await p.locator('image[data-ring-mask]').count(), 1)
  assert.match(await p.locator('[data-solar-filter]').innerText(), /43\.02%/)
  await snap('comparison')
  if (small) await click('.ob-target [data-opt=readout]')
  await click((small ? '.sh-bar' : '.ob-right') + ' [data-sh-way="19"]')
  await shot(52, 19, 'sun')
  await key('c')
  await wait(() => !document.querySelector('.sh-section'))
  await read()
  await click('[data-filter-body="b8"]')
  await read()
  await click('[data-ring-site="0"]')
  await shot(52, 0, 'b8')
  await read()
  await fits()
  const base = fieldAt(52, 0)
  assert.equal(await value('plane-distance'), planeAt(base, base.byKey.get('b8')).distance)
  await snap('direction')
  await click('[data-ring-site="19"]')
  await shot(52, 19, 'b8')
  await read()
  assert.equal(await value('plane-distance'), r.plane.distance)
  await click('[data-opt="rings"]')
  assert.equal(await p.locator('.ob-strata').count(), 0)
  assert.deepEqual(await where(), start)
  console.log(
    'PASS station and gate meridian, ring-filtered light, two-way lookup',
    r.factor,
    r.plane.distance,
    small,
  )
})
