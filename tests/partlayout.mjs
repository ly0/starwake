import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, emptyFit, pack, unpack, rackSlots, incompatibility } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const touch = process.env.SW_TOUCH === '1'
const narrow = [
  [320, 640],
  [360, 720],
  [390, 844],
  [428, 884],
  [844, 390],
  [740, 360],
]
const wide = [
  [890, 690],
  [936, 665],
  [985, 720],
  [1080, 765],
  [1280, 721],
  [1610, 950],
]
const plan = emptyFit(7)
for (let r = 0; r <= 3; r++) {
  const choices = catalog.hardware
    .map((g, i) => i)
    .filter((i) => {
      const g = catalog.hardware[i]
      return (
        i > 0 &&
        g.position === r &&
        g.cost &&
        !g.corp &&
        !incompatibility({ catalog }, 7, i) &&
        !(i >= 21 && i <= 26)
      )
    })
  for (const i of rackSlots(catalog.frames[7], r)) plan.slots[i] = choices.shift() || 0
}
const code = pack(plan)
assert(unpack({ catalog }, code))
const states = [
  { Docked: true, Credits: 900000, Career: { equipment: { ships: [pack(starter({ catalog }))], order: 1 } } },
]
const sizes = touch ? narrow : wide
const failures = []
let count = 0
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(touch ? 390 : 1520, touch ? 844 : 930, 0)
    const hit = (q) => (touch ? p.locator(q).first().tap() : click(q))
    const switchTo = async (option) => {
      const handle = p.locator('.pm-mobile:visible [data-key=' + option + ']')
      if (await handle.count()) await hit('.pm-mobile:visible [data-key=' + option + ']')
    }
    const check = async (name) => {
      const problems = await p.evaluate(() => {
        const issues = []
        for (const n of document.querySelectorAll(
          '.parts-market,.pm-hero,.pm-body,.pm-mobile,.pm-terminal,.pm-catalog,.pm-bottom,.pm-alt,.pm-line,.pm-ledger,.pm-bookrow,.pm-seat,.pm-scope,.pm-stockrow,.pm-offer,.pm-change,.pm-fact,.pm-cartrow,.pm-cartfoot,.pm-destination,.pm-actions,.pm-heading,.pm-qty,.pm-filter,.pm-skill,.pm-total,.pm-summary,.pm-slip,.pm-purchase,.pm-slip-total,#checkAction [role=alertdialog]',
        )) {
          if (!n.clientWidth || !n.clientHeight) continue
          if (n.scrollWidth > n.clientWidth + 2)
            issues.push([n.className || 'alertdialog', n.scrollWidth, n.clientWidth])
        }
        const root = document.querySelector('#checkAction:not([hidden])')
        if (root) {
          for (const el of root.querySelectorAll('.actionline button,.pm-slip-total,h3')) {
            const a = el.getBoundingClientRect()
            if (a.x < 0 || a.y < 0 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1 || a.height < 15)
              issues.push([el.className, a.x, a.y, a.width, a.height])
          }
          if (document.querySelector('.pm-slip-lines')?.clientHeight < 45)
            issues.push('no room to inspect receipt')
        }
        return issues
      })
      count++
      if (problems.length) {
        failures.push([p.viewportSize(), name, problems.slice(0, 6)])
        if (failures.length <= 5) await snapshot('error-' + name + '-' + p.viewportSize().width)
      }
    }
    await p.keyboard.press('Alt+f')
    await hit('.ft-footer [data-do=ftShare]')
    await p.locator('#ftPaste').fill(code)
    await hit('[data-do=ftImport]:visible')
    await hit('.ft-total[data-do=ftCart]')
    await wait(
      () =>
        messages.parts?.basket?.quotes[0].count > 9 &&
        document.querySelector('.pm-cartfoot [data-mode=bulk]'),
    )
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(125)
      await switchTo('details')
      await check('cart')
      await hit('.pm-cartfoot [data-mode=bulk]')
      await check('invoice')
      if (width === 320 || width === 844 || width === 1280) await snapshot('invoice-' + width)
      await hit('#checkAction [data-do=no]')
      await switchTo('trade')
      await check('quotes')
    }
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(125)
      await switchTo('catalog')
      await check('catalog')
      await hit('.pm-part[data-id="81"]')
      await wait(() => messages.parts?.item === 81)
      await switchTo('details')
      for (const x of ['data', 'compare', 'lp', 'trial', 'assets', 'history']) {
        await hit(`.pm-tabs [data-key=${x}]`)
        await check(x)
        if (x === 'compare' && (width === 320 || width === 844 || width === 936))
          await snapshot('variants-' + width)
      }
      await switchTo('trade')
      await check('terminal')
    }
    assert.deepEqual(errors, [])
    console.log('visible checks', count, 'issues', JSON.stringify(failures))
    assert.equal(failures.length, 0)
    console.log(
      'PASS no horizontal clipping, long invoices, six window sizes, all equipment sections, touch=' + touch,
    )
  },
  { states, touch, gpu: false },
)
