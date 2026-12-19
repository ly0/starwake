// A low-security operation, from a station to an ore body around another sun.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateWay } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
await game(async (pilot, errors) => {
  const { p, open, wait, click, snapshot } = await pilot(1650, 938)
  const trail = []
  const record = async (id, way) => {
    await wait(
      ([n, w]) => messages.scene.sector.id === n && (messages.scene.sector.orbit || 0) === w,
      [id, way],
      48000,
    )
    const counts = await p.evaluate(() =>
      ['station', 'gate', 'asteroid'].map(
        (k) => messages.scene.entities.filter((e) => e.kind === k).length,
      ),
    )
    trail.push([id, way])
    console.log('visit', id, way, counts)
    return counts
  }
  try {
    const g = gateWay(0, 1),
      arrival = gateWay(1, 0)
    assert.equal((await record(0, 0))[0], 1)
    await open('map')
    const search = p.locator('.route-find input')
    const safe = p.locator('.route-controls input[type=checkbox]')
    await safe.check()
    await search.fill('白鹿径 夜铱')
    await search.press('Enter')
    await wait(() => document.querySelector('.landing-select select')?.value === 'o24')
    const go = p.locator('.route-summary .btn')
    await wait(() => document.querySelector('.route-summary .btn').disabled)
    await safe.uncheck()
    await wait(() => !document.querySelector('.route-summary .btn').disabled)
    const summary = await p.locator('.route-summary').innerText()
    console.log(summary, leg(0, 0, g), leg(1, arrival, 24))
    assert.match(summary, /低安/)
    await go.click()
    assert.equal((await record(0, g))[1], 1)
    await snapshot('field-outbound')
    assert.equal((await record(1, arrival))[1], 1)
    await snapshot('field-inbound')
    assert.deepEqual(await record(1, 24), [0, 0, 12])
    await wait(() => messages.self.action === 'idle' && !document.querySelector('.plan-dest'))
    await click('#tabs [data-filter=asteroid]')
    await wait(() => document.querySelectorAll('#rows .asteroid[data-select]').length === 12)
    await p.waitForTimeout(1150)
    await snapshot('field-iridium')
    assert.deepEqual(errors, [])
    console.log('PASS interstellar mining', trail)
  } catch (e) {
    console.log(
      await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit,
        messages.self.action,
        ...['#banner', '#toasts', '#itinerary', '.route-summary'].map(
          (q) => document.querySelector(q)?.innerText,
        ),
      ]),
    )
    await snapshot('field-outer-fail')
    throw e
  }
})
