import { game } from './harness.mjs'
import assert from 'node:assert/strict'

import { resolve } from 'node:path'
const old = process.argv.includes('--legacy')
const serverBinary = old ? resolve(process.argv[process.argv.indexOf('--legacy') + 1]) : undefined
const cap = old ? 39 : 100
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1320, 830, 0)
    const card = p.locator('#approach-plan')
    const side = (n) => click('[data-fp-side="' + n + '"]')
    await click('#tabs [data-filter=system]')
    await click('[data-directory="1"]')
    await click('#rows [data-address="5"]')
    await click('#subject [data-flyto=landing]')
    await card.waitFor()
    const max = card.locator('.fp-options [data-km="40"]')
    await max.click()
    await side(1)
    assert.equal(await max.isDisabled(), old)
    if (!old) {
      assert.equal(await card.locator('output').innerText(), '40 km')
      await card.locator('.fp-options [data-km="100"]').click()
    }
    assert.equal(await card.locator('input').getAttribute('max'), String(cap))
    assert.equal(await card.locator('output').innerText(), cap + ' km')
    assert.equal(await card.locator('[data-bound]').innerText(), old ? '上限 39 km' : '')
    assert.equal(await card.locator('.fp-lane').getAttribute('data-renderer'), 'bounds')
    assert.equal(
      await card.locator('.fp-side-data [data-height]').innerText(),
      old ? '-0.77 km' : '-1.97 km',
    )
    assert.equal(await card.locator('[data-stop="40"]').count(), old ? 0 : 1)
    for (const [w, h] of [
      [1320, 830],
      [1090, 552],
      [720, 464],
      [428, 685],
      [320, 570],
    ]) {
      await p.setViewportSize({ width: w, height: h })
      await p.waitForTimeout(230)
      for (const i of [2, 3, 4, 0, 1]) {
        await side(i)
        assert.equal(
          await card.locator('[data-fp-side="' + i + '"]').getAttribute('aria-pressed'),
          'true',
        )
        const m = await card.evaluate((el) => {
          const a = el.querySelector('.fp-sides')
          const b = el.querySelector('.fp-side-data')
          return [
            el.scrollWidth - el.clientWidth,
            a.scrollWidth - a.clientWidth,
            b.scrollWidth - b.clientWidth,
          ]
        })
        assert(Math.max(...m) < 2, [w, h, i, ...m].join(' '))
      }
      await snapshot('radial-limits-' + w)
    }
    await card.locator('input').press('End')
    assert.equal(await card.locator('output').innerText(), cap + ' km')
    await click('#approach-plan [data-begin]')
    await wait((c) => messages.self.lane === 1 && messages.self.orbitKm === c, cap)
    await p.keyboard.press('Space')
    await wait(
      () => messages.self.action === 'idle' && !messages.self.lane && !messages.self.orbitKm,
    )
    assert.equal(await p.evaluate(() => messages.scene.sector.orbit), 38)
    await p.setViewportSize({ width: 1320, height: 830 })
    await click('[data-channel=log]')
    assert.equal(await p.locator('#messages [data-arrival-log]').count(), 0)
    assert.deepEqual(errors, [])
    console.log(
      'PASS ' +
        cap +
        ' km boundary, full screen and portrait, software renderer, cancel before commitment',
    )
  },
  { serverBinary, gpu: false, states: [{ Sector: 0, Orbit: 38 }] },
)
