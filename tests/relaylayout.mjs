import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
const legacy = process.argv.includes('--legacy')
const serverBinary = legacy
  ? resolve(process.argv[process.argv.indexOf('--legacy') + 1])
  : undefined
await game(
  async (pilot, errors) => {
    for (const [width, height] of [
      [1550, 968],
      [390, 844],
      [320, 568],
      [844, 390],
      [991, 708],
    ]) {
      const { p, click, tab, wait, snapshot } = await pilot(width, height)
      p.on('pageerror', (e) => console.error(e.stack))
      await p.keyboard.press('j')
      await wait(() => document.querySelector('.paneTabs [data-tab=offers]'))
      if (legacy) {
        assert.equal(await p.locator('.paneTabs [data-tab=relaySurvey]').count(), 0)
        await p.close()
        break
      }
      await tab('relaySurvey')
      await wait(() => document.querySelector('.rs-desk'))
      const report = async (stage) => {
        await p.waitForTimeout(340)
        await snapshot('range-' + width + '-' + stage)
        const fit = await p.evaluate(() => {
          const content = document.getElementById('content')
          return [
            content.clientWidth,
            content.scrollWidth,
            content.clientHeight,
            content.scrollHeight,
            document.querySelector('.rs-desk').dataset.job,
          ]
        })
        console.log(width, stage, fit)
        assert(fit[0] >= fit[1] - 1)
      }
      await report('offer')
      await click('.rs-choices button:last-child')
      assert.equal(await p.locator('.rs-desk').getAttribute('data-job'), '32')
      await click('.rs-choices button:first-child')
      await click('.rs-controls [data-mode=manual]')
      await wait(() => messages.brief.career.relay?.gate === 35)
      await report('manual')
      await click('.rs-controls [data-mode=reserve]')
      await wait(() => messages.brief.career.relay?.auto)
      await click('.rs-meta [data-mode=cancel]')
      await click('#checkAction [data-do=yes]')
      await wait(() => !messages.brief.career.relay)
      await p.close()
    }
    assert.deepEqual(errors, [])
    console.log(
      legacy
        ? 'PASS old server hides new commission'
        : 'PASS layouts, offer switching, cancellation, manual reservation',
    )
  },
  { serverBinary },
)
