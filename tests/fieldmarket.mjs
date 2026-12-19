import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'

await game(
  async (pilot, errors) => {
    const a = await charter(pilot)
    const p = a.p
    const landing = p.url()
    await a.shortcut('market', 'r')
    for (const id of [
      5007, 5024, 5030, 5020, 5054, 5069, 5129, 5347, 5348, 5349, 6833, 6834, 6827, 5332,
    ]) {
      await a.input('match', id)
      await a.click('.ct-lot[data-id="' + id + '"]')
      await a.wait((k) => messages.workshop?.item === k, id)
      await a.hit('inspectArt')
      await a.wait(
        () =>
          document.querySelector('.ct-casting canvas') &&
          document.querySelector('.ct-inspect')?.textContent.includes('拆分组件'),
      )
      const link = p.locator('.ct-fieldbook')
      if (id === 5332) assert.equal(await link.count(), 0)
      else {
        assert.equal(await link.getAttribute('href'), 'fieldbook.html#' + id)
        assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
        if ([5349, 6827, 6834].includes(id)) await a.stable('market-' + id)
        if (id === 5007) {
          await a.stable('depot-market')
          const opened = p.context().waitForEvent('page')
          await link.click()
          const view = await opened
          await view.waitForSelector('#canvas[data-rendered="5007"]')
          assert.equal(await view.evaluate(() => window.opener), null)
          assert.equal(new URL(view.url()).search, '')
          await view.locator('[data-mode=compare]').click()
          await view.waitForSelector('#canvas[data-rendered="5005,5006,5007"]')
          await view.close()
          assert.equal(p.url(), landing)
          assert.equal((await a.peek()).item, id)
          for (const width of [820, 390, 320, 1440]) {
            await p.setViewportSize({ width, height: 842 })
            await a.stable('depot-details-' + width)
            const box = await link.boundingBox()
            assert(box?.width > 0 && box.x >= 0 && box.x + box.width <= width)
          }
        }
      }
      await a.set('返回商品')
    }
    assert.deepEqual(errors, [])
    console.log('PASS market, previews, public-only link, sibling comparison and pilot retained')
  },
  { states: [{ Docked: true }] },
)
