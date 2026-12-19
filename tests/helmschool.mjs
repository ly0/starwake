import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot) => {
    const run = async (index, length, gate) => {
      const { p, click, tab, snapshot, wait, close } = await pilot(1584, 914, index)
      p.on('pageerror', (e) => console.log(e.message))
      const guide = async (n) => {
        await click('.tools [data-page="settings"]')
        await tab('guide')
        const list = p.locator('.shelf-track .shelf-item')
        assert.equal(await list.count(), 12)
        await list.nth(n).click()
        await p.waitForTimeout(270)
        if (!index) await snapshot('course-' + n)
        const text = await p.locator('#content .reader').innerText()
        console.log(text.replaceAll('\n', ' ').slice(0, 220))
        return text
      }
      const next = () => click('#content .reader [data-go="map"]')
      const lesson = await guide(8)
      assert.ok(lesson.includes(length))
      await next()
      await wait(
        (n) => document.querySelector('.orbital-row.chosen')?.dataset.way === String(n),
        gate,
      )
      await wait((x) => document.querySelector('.orbit-target')?.textContent.includes(x), length)
      await click('[data-yard]')
      await wait(() => document.querySelector('dialog.yardview[open]'))
      assert.ok((await p.locator('.yardview .yard-pair').innerText()).includes('光年'))
      await p.keyboard.press('Escape')
      await close()
      if (!index) {
        const arrival = await guide(9)
        assert.ok(arrival.includes('31.94 AU') && arrival.includes('0.894 光年'))
        await next()
        await wait(() => document.querySelector('.orbit-target')?.textContent.includes('31.94 AU'))
        await close()
        assert.match(await guide(10), /风筝座.*9 个星系.*2.59 光年/)
        await next()
        await wait(() => document.querySelector('#planner')?.textContent.includes('风筝座'))
        await snapshot('course-group')
        await close()
      }
      assert.match(await guide(11), /空舱.*Alt\+C/s)
      await click('#content .reader [data-go="cargo"]')
      await wait(() => document.querySelector('#cargoDesk .hold-board') && messages.stores)
      assert.equal(await p.locator('#dialog').getAttribute('data-tab'), 'hold')
      await close()
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), index ? 12 : 0)
      await p.close()
    }
    await run(0, '11.55 AU', 34)
    await run(1, '21.26 AU', 35)
    console.log('PASS local course, nearest outbound gate, return gate-to-port and constellation')
  },
  { states: [{ Sector: 0 }, { Sector: 0, Orbit: 12 }] },
)
