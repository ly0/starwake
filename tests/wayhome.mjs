import assert from 'node:assert/strict'
import { separation } from '../web/astrometry.js'
import { game } from './harness.mjs'
import { groups, regions, stars } from '../web/galaxy.js'
import { closeTo, neighborhood, nearestTrip } from '../web/neighborhood.js'
const phone = process.argv.includes('--tap')
const flat = process.argv.includes('--flat')
const testCases = phone
  ? [
      [0, 34, 390, 844],
      [240, 0, 812, 390],
      [0, 0, 320, 568],
    ]
  : [
      [0, 0, 1660, 944],
      [240, 0, 1280, 780],
      [0, 34, 900, 566],
      [16, 28, 1024, 677],
    ]
await game(
  async (pilot, errors) => {
    for (const [index, [id, way, w, h]] of testCases.entries()) {
      const { p, wait, click, close, snapshot } = await pilot(w, h, index)
      p.on('pageerror', (e) => console.error(e.stack))
      p.setDefaultTimeout(4700)
      const root = stars[id]
      const preview = p.locator('#territory-preview')
      const tap = async (q) => (phone ? p.locator(q).first().tap() : click(q))
      const capture = async (name) => {
        await p.waitForTimeout(365)
        await snapshot((flat ? 'ortho-' : 'outer-') + name + '-' + w)
      }
      const entry = async (scope) => {
        if (phone) {
          await tap('#sky-index')
          if (scope === 'group') await capture('touch')
          await tap(
            '#sky-menu [data-sky-op=' +
              { site: 'here', region: 'region', group: 'map' }[scope] +
              ']',
          )
        } else {
          await tap('[data-chart-at=' + scope + ']')
        }
      }
      for (const scope of ['group', 'region']) {
        const data = neighborhood(id, scope),
          near = closeTo(data, id)
        const trip = nearestTrip(data, id, way)
        if (!phone) {
          const b = p.locator('[data-chart-at=' + scope + ']')
          await b.hover()
          await preview.waitFor()
          const rect = await preview.boundingBox()
          assert.ok(
            rect.x > 0 && rect.x + rect.width <= w && rect.y > 0 && rect.y + rect.height <= h,
          )
          const label = await preview.innerText()
          assert.ok(label.includes(stars[near.id].name))
          assert.ok(label.includes(near.direct ? '星门直达' : '需中转'))
          assert.ok(label.includes('星际 ' + trip.distance.toFixed(2) + ' 光年'))
          assert.ok(label.includes('系内 ' + separation(trip.au)))
          assert.equal(await preview.getAttribute('data-scope'), scope)
          assert.equal(+(await preview.getAttribute('data-extent')), data.extent.ly)
          assert.equal(await b.getAttribute('aria-describedby'), 'territory-preview')
          const cut = await preview.evaluate((el) =>
            Array.from(el.querySelectorAll('header,footer,div'))
              .filter((n) => n.scrollWidth > n.clientWidth)
              .map((n) => n.innerText),
          )
          assert.deepEqual(cut, [])
          await capture(scope + '-preview')
        }
        await entry(scope)
        await preview.waitFor({ state: 'hidden' })
        await p.locator('.territory-facts').waitFor()
        const facts = await p.locator('.galactic-profile').innerText()
        console.log(w, scope, facts.replaceAll('\n', ' '))
        assert.ok(facts.includes(data.subject.name))
        assert.ok(facts.includes('星际 ' + trip.distance.toFixed(2) + ' 光年'))
        assert.ok(facts.includes('系内 ' + separation(trip.au)))
        if (scope === 'region')
          assert.ok(facts.includes('首府 ' + stars[regions[root.region].capital].name))
        assert.ok(facts.includes('跨度 ' + data.extent.ly.toFixed(2) + ' 光年'))
        assert.ok(facts.includes(near.ly.toFixed(2) + ' 光年'))
        assert.equal(+(await p.locator('.territory-nearest').getAttribute('data-id')), near.id)
        assert.equal(
          await p
            .locator('.route-node[data-nav=' + (scope === 'group' ? 'select' : 'group') + ']')
            .count(),
          scope === 'group'
            ? groups[root.group].members.length
            : regions[root.region].groups.length,
        )
        await p.mouse.move(1, 2)
        await capture(scope + '-map')
        if (!phone && index === 0) {
          await tap('[data-nav=orient]')
          await capture(scope + '-turn')
          await tap('.territory-nearest')
          await wait(
            (id) => document.querySelector('.galactic-title h3')?.textContent.includes(id),
            stars[near.id].name,
          )
          await capture(scope + '-near')
        }
        await close()
        await p.mouse.move(1, 2)
      }
      await entry('site')
      await p.locator('.orbital-row.chosen').waitFor()
      assert.equal(+(await p.locator('.orbital-row.chosen').getAttribute('data-way')), way)
      await capture('site-map')
      await close()
      if (!phone && index === 0) {
        await entry('region')
        await click('.territory-nearest')
        await click('.guide-only')
        await wait(() => document.querySelector('#itinerary [data-act=nextGate]'))
        const journey = () => p.locator('#itinerary').innerText()
        const original = await journey()
        console.log('guided', original)
        await p.locator('#near-route').focus()
        await p.keyboard.press('Tab')
        assert.equal(await p.evaluate(() => document.activeElement?.id), 'region')
        await preview.waitFor({ state: 'visible' })
        await p.keyboard.press('Enter')
        await p.locator('.territory-facts').waitFor()
        await close()
        assert.equal(await journey(), original)
        await entry('group')
        await close()
        assert.equal(await journey(), original)
        await p.mouse.click(1240, 317)
        await p.keyboard.press('Enter')
        assert.ok(await p.evaluate(() => document.activeElement?.matches('#say input')))
      }
      await p.close()
    }
    assert.deepEqual(errors, [])
    console.log('PASS physical address navigation', flat, phone)
  },
  { touch: phone, gpu: !flat, states: testCases.map(([Sector, Orbit]) => ({ Sector, Orbit })) },
)
