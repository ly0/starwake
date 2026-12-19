import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const testPass = process.argv.includes('--fly')
await game(
  async (pilot, errors) => {
    const { p, click, open, wait, snapshot, close } = await pilot(1584, 918, 0)
    p.on('pageerror', (e) => console.error(e))
    const snap = async (name) => {
      await p.mouse.move(30, 78)
      await p.waitForTimeout(375)
      await snapshot('twin-' + name)
    }
    const fit = async (w, h) => p.setViewportSize({ width: w, height: h })
    const chart = async () => {
      await wait(
        () =>
          document.querySelector('.orbital-row.chosen')?.dataset.way === '20' &&
          document.querySelector('.local-sky[data-space]'),
      )
      assert.match(await p.locator('.orbit-separation').innerText(), /16,511 km/)
      assert.match(await p.locator('.orbit-separation').innerText(), /避风塘/)
    }
    const at = async (way) =>
      wait(
        (i) =>
          messages.scene.sector.id === 160 &&
          messages.scene.sector.orbit === i &&
          messages.self.action === 'idle',
        way,
      )
    await at(19)
    if (!testPass) {
      await open('map')
      const search = p.locator('.route-find input')
      await search.fill('双门')
      await snap('search')
      const matches = p.locator('.route-results .solar-option')
      assert.equal(await matches.count(), 18)
      assert.equal(await matches.first().getAttribute('data-route-id'), '160')
      await search.fill('孤灯之冠 双门')
      assert.equal(await matches.count(), 1)
      await search.press('Enter')
      await chart()
      await snap('plot')
      await click('.orbit-target [data-compare-gates]')
      await wait(() => document.querySelector('.orbital-row.chosen')?.dataset.way === '19')
      await snap('reverse')
      await click('.orbit-target [data-compare-gates]')
      await chart()
      await fit(393, 852)
      await snap('portrait')
      await close()
    }
    await p.keyboard.press('Alt+g')
    const pair = p.locator('.gw-pair')
    await pair.waitFor()
    assert.match(await pair.innerText(), /最低高度 6,226 km/)
    assert.match(await pair.innerText(), /松针洲门/)
    if (!testPass) {
      await snap('watch-portrait')
      await click('[data-gw-chart]')
      await chart()
      await snap('portrait-chart')
      await close()
    }
    await fit(1584, 918)
    await snap('watch')
    assert.equal(await pair.evaluate((e) => e.scrollWidth <= e.clientWidth + 1), true)
    await click('[data-gw-transfer]')
    await wait(() => messages.self.action === 'spool')
    await snap('spool')
    await wait(() => messages.self.action === 'cross')
    await wait(() => messages.self.phase >= 0.42)
    await wait(() => document.querySelector('#world').dataset.orbitalPass === '160/19/20')
    const sample = await p.evaluate(() => ({
      pin: document.querySelector('[data-gw-transfer]').textContent,
      field: document.querySelector('.approach-readout b').textContent,
      stale: document.querySelector('.gw-gauge').getBoundingClientRect().height,
    }))
    assert.equal(sample.pin, '余 ' + sample.field)
    assert.equal(sample.stale, 0)
    await snapshot('twin-mid')
    await at(20)
    await snap('land')
    assert.match(await pair.innerText(), /避风塘门/)
    assert.equal(await p.locator('.gw-pair').getAttribute('data-other'), '19')
    await click('[data-gw-primary]')
    await snap('planet')
    assert.deepEqual(errors, [])
    console.log('PASS in-system interchange at IV from 19 to 20 without taking a jump')
  },
  { states: [{ Sector: 160, Orbit: 19, X: 3.16, Y: -4.2 }] },
)
