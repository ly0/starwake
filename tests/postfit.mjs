import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const sizes = [
  [320, 640],
  [390, 844],
  [564, 360],
  [644, 590],
  [720, 610],
  [900, 610],
  [1024, 768],
  [1280, 800],
  [1536, 864],
  [1820, 1024],
]
const matrix = [
  ['全部', 12, 0, 3],
  ['站间', 5, 6, 1],
  ['跨星系', 3, 11, 3],
  ['作业', 4, 2, 0],
]
await game(
  async (pilot, errors) => {
    const { p, wait, close, snapshot } = await pilot(1200, 780, 0)
    const faults = []
    let checks = 0
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.evaluate(() => document.querySelector('nav [data-page=tasks]').click())
      await p.locator('.paneTabs [data-tab=offers]').evaluate((n) => n.click())
      await wait(() => document.querySelector('.post-switch'))
      for (const [filter, count, index, stages] of matrix) {
        await p
          .locator('.post-switch .btn')
          .filter({ hasText: filter })
          .first()
          .click({ timeout: 4000 })
        await wait(
          (expected) => document.querySelectorAll('[data-mail-row]').length === expected,
          count,
        )
        await p.locator('[data-mail-row="' + index + '"]').click({ timeout: 4000 })
        await wait(
          (idx) =>
            document.querySelector('[data-mail-row].chosen')?.dataset.mailRow === String(idx),
          index,
        )
        assert.equal(await p.locator('.post-leg').count(), stages)
        const action = p.locator('#content [data-do=contract]').first()
        await action.scrollIntoViewIfNeeded({ timeout: 3000 })
        await p.evaluate(
          () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
        )
        if (
          (width === 390 || width === 644 || width === 900 || width === 320 || width === 1280) &&
          stages
        )
          await snapshot('postfit-' + width + '-' + index)
        const bad = await p.evaluate(() => {
          let trouble = []
          const visible = (n) =>
            !!n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'
          for (const n of document.querySelectorAll(
            '#content,.post-order,.post-cover,.post-order>section,.post-order>footer,.post-controls,.post-path,.post-fees,.post-leg,.post-switch,.post-total,.post-brief,.post-line,.post-agent,.post-strip,.post-agent b,.post-fees b',
          )) {
            if (!visible(n) || n.scrollWidth <= n.clientWidth + 2 || !n.clientWidth) continue
            trouble.push([
              n.className || n.id || n.parentElement.className,
              n.scrollWidth,
              n.clientWidth,
              n.innerText.slice(0, 20),
            ])
          }
          const n = document.querySelector('#content [data-do=contract]'),
            r = n.getBoundingClientRect()
          const x = r.x + r.width / 2,
            y = r.y + r.height / 2
          if (
            r.x < -0.1 ||
            r.right > innerWidth + 0.1 ||
            !n.contains(document.elementFromPoint(x, y))
          )
            trouble.push([
              'action',
              Math.round(x),
              Math.round(y),
              document.elementFromPoint(x, y)?.className,
            ])
          return trouble
        })
        if (bad.length) faults.push([width, index, bad])
        checks++
      }
      await close()
    }
    console.log('checked', checks, JSON.stringify(faults).slice(0, 1600))
    assert.deepEqual(faults, [])
    assert.deepEqual(errors, [])
    console.log('PASS post board responsive controls', checks)
  },
  { states: [{ Docked: true }], gpu: false },
)
