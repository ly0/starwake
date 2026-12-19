// Display plates from isolated checkpoints at real station coordinates.
import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { nearestGate } from '../web/pier.js'
import { separation } from '../web/astrometry.js'
import { stationName, stars } from '../web/galaxy.js'
const labels = (process.env.SW_PIERS || '0.0,0.18,0.12,0.20,0.5,0.6,1.0').split(',')
const states = labels.map((n) => {
  const [Sector, Orbit] = n.split('.').map(Number)
  return { Sector, Orbit, Docked: true }
})
await game(
  async (pilot) => {
    for (const [i, f] of states.entries()) {
      const { p, wait, click, close, snapshot } = await pilot(1580, 900, i)
      const name = stationName(f.Sector, f.Orbit)
      await wait(() => messages.self.docked && document.body.classList.contains('moored'))
      await p.mouse.move(90, 27)
      await p.waitForTimeout(2530)
      const title = await p.locator('.sliphead strong').innerText()
      assert.equal(title, name)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), f.Orbit)
      const tag = 'pier-' + f.Sector + '-' + f.Orbit
      await snapshot(tag)
      await p.keyboard.press('h')
      await p.waitForTimeout(670)
      assert.equal(await p.locator('#services').isVisible(), false)
      await snapshot(tag + '-bay')
      console.log(tag, title)
      assert.equal(await p.locator('.bay-lens button[data-act^=bay-]').count(), 3)
      assert.equal(await p.locator('.bay-lens button[data-act=stationSection]').count(),1)
      assert.equal(await p.locator('.bay-lens button[data-vista-id]').count(), 1)
      await p.keyboard.press('h')
      for (const x of ['works', 'porthole']) {
        await p.locator('[data-act=bay-' + x + ']').click()
        await p.waitForTimeout(1430)
        await p.mouse.move(18, 23)
        assert.equal(
          await p.locator('[data-act=bay-' + x + ']').getAttribute('aria-pressed'),
          'true',
        )
        await snapshot(tag + '-' + x)
        await p.keyboard.press('h')
        await p.waitForTimeout(870)
        await snapshot(tag + '-' + x + '-clean')
        await p.keyboard.press('h')
        if (x === 'works') {
          const role = stars[f.Sector].ways[f.Orbit][5]
          const page = ['', 'cargo', 'industry', 'industry', 'market', 'market', 'skills'][role]
          const sellingBooks = await p.evaluate(() => !!window.testPanelFeatures.skillbooks)
          const tab = ['', 'packets', 'design', 'design', 'desk', 'desk', sellingBooks ? 'books' : 'queue'][role]
          await click('.bay-special')
          await wait(
            ([page, tab]) =>
              document.querySelector('#dialog[open]')?.dataset.page === page &&
              document.querySelector('#dialog').dataset.tab === tab,
            [page, tab],
          )
          await snapshot(tag + '-service')
          await close()
        }
      }
      assert.ok(await p.evaluate(() => messages.self.docked))
      await p.keyboard.press('r')
      await wait(
        () => document.querySelector('[data-act=bay-ship]')?.getAttribute('aria-pressed') === 'true',
      )
      const next = nearestGate(f.Sector, f.Orbit)
      const nameplate = await p.locator('[data-act=bay-nearest]').innerText()
      assert.ok(nameplate.includes(next.name) && nameplate.includes(separation(next.au)), nameplate)
      await click('[data-act=bay-nearest]')
      await wait(
        (way) => document.querySelector('.orbital-row.chosen')?.dataset.way === way,
        String(next.way),
      )
      await wait(
        (au) => document.querySelector('.orbit-ruler').innerText.includes(au),
        separation(next.au),
      )
      await p.waitForTimeout(730)
      await snapshot(tag + '-route')
      await click('[data-scale=section]')
      await wait(
        (value) => document.querySelector('.local-sky')?.dataset.crosscut === value,
        f.Orbit + '-' + next.way,
      )
      const reading = await p.locator('.orbit-ruler').innerText()
      console.log(reading.split('×')[0])
      await close()
      assert.ok(await p.evaluate(() => messages.self.docked))
      await p.close()
    }
  },
  { states },
)
