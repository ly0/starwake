import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import assert from 'node:assert/strict'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot, 1)
    const { p, open, close, snapshot, tab, wait } = a
    p.setDefaultTimeout(4000)
    const failures = []
    function check(label) {
      if (!errors.length) return
      const samples = errors.splice(0)
      const logged = [...new Set(samples.map((s) => s.split('\n').slice(0, 4).join('\n')))]
      console.log(label, samples.length, logged.slice(0, 3))
      failures.push([label, logged])
    }
    await wait(() => messages.self?.docked && document.querySelector('#services [data-act=seaDocks]'))
    for (const mode of ['works', 'porthole', 'ship']) {
      await a.click('#services [data-act=bay-' + mode + ']')
      await p.waitForTimeout(1050)
      await snapshot(mode)
      check(mode)
    }
    for (const key of ['market', 'cargo', 'ship', 'skills', 'industry', 'wallet', 'tasks', 'map']) {
      if (key === 'wallet') await a.click('#services [data-page=wallet]')
      else await open(key)
      await p.waitForTimeout(380)
      check(key)
      const choices = await p
        .locator('#dialog .paneTabs [data-tab]')
        .evaluateAll((els) => els.filter((e) => e.offsetWidth && !e.disabled).map((e) => e.dataset.tab))
      console.log(key, choices)
      for (const name of choices) {
        try {
          await tab(name)
          await p.waitForTimeout(
            ['desk', 'supply', 'merchant', 'estates', 'assets', 'parcel', 'jobs', 'clinic'].includes(name)
              ? 590
              : 210,
          )
          if (
            ['desk', 'supply', 'merchant', 'fleet', 'reserves', 'assets', 'clinic', 'hold', 'parts'].includes(
              name,
            )
          )
            await snapshot(key + '-' + name)
          check(key + '/' + name)
          if (name === 'merchant') {
            const reset = p.locator('#content [data-do=merchantReset]')
            if (await reset.isVisible()) await reset.click()
            await p.waitForTimeout(600)
            await snapshot('regional')
            console.log('trade', (await p.locator('#content').innerText()).slice(0, 260))
            check('trade')
            await a.click('#content [data-do=merchantSegments]')
            await wait(() => document.querySelector('.freq-card .freight-segment'))
            assert.match(await p.locator('.freq-card').first().innerText(), /沉舟海/)
            assert.doesNotMatch(await p.locator('.freq-card').first().innerHTML(), /NaN|undefined/)
            await snapshot('chart')
            await a.click('#content [data-do=merchantBuy]')
            await a.click('#checkAction [data-do=yes]')
            await wait(
              () => messages.exchange.lot?.state === 'open' && document.querySelector('#content .freq-card'),
            )
            await snapshot('lot')
            const destination = await p.evaluate(() => messages.exchange.lot.to)
            await a.click('#content .freq-card')
            await wait(() => document.querySelector('#content [data-shelter]'))
            const header = await p.locator('[data-shelter]').first().innerText()
            assert.match(header, /目的地/)
            console.log('chart', destination, header)
            await snapshot('pickup')
            await close()
            await open('market')
            check('lot')
          }
        } catch (e) {
          console.log(e.message.slice(0, 185))
          check(key + '/' + name)
          failures.push([key + '/' + name, 'not interactive'])
        }
      }
      await close()
    }
    assert.deepEqual(failures, [])
    console.log('Dock facilities PASS')
  },
  await chartworld('shelter'),
)
