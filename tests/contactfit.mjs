// Expand the real overview on handhelds. A visible element can still
// be clipped by a parent or blocked by the tray underneath it.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
const seed = await chartworld('operation-22')
const sizes = [
  [1920, 1080],
  [1550, 945],
  [1366, 768],
  [1280, 720],
  [1170, 721],
  [1100, 680],
  [1050, 660],
  [900, 626],
  [899, 626],
  [800, 450],
  [650, 425],
  [568, 320],
  [430, 932],
  [390, 844],
  [375, 667],
  [320, 614],
]
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1640, 972, 0)
    const card = p.locator('#mission-contact')
    const menu = p.locator('#course-settings')
    const orbit = p.locator('#commands [data-act=orbit]')
    const scan = p.locator('#commands [data-act=lock]')
    const faults = []
    p.setDefaultTimeout(5000)
    try {
      await card.locator('.cc-pick').waitFor()
      await card.locator('.cc-pick').click({ modifiers: ['Control'] })
      await wait(() => document.querySelector('#mission-contact .cc-existing'))
      assert.equal(await p.locator('#commands button:visible').count(), 0)
      await card.locator('.cc-pick').click()
      await scan.waitFor()
      await orbit.click()
      await wait(() => messages.self.action === 'orbit')
      await card.locator('.cc-bands').waitFor({ timeout: 21000 })
      const test = async (selector) =>
        p.evaluate((selector) => {
          const issues = []
          for (const el of document.querySelectorAll(selector)) {
            const r = el.getBoundingClientRect()
            const id = el.dataset.act || el.dataset.routeKey || el.id || el.className || el.tagName
            if (
              r.width < 3 ||
              r.height < 3 ||
              r.left < -0.5 ||
              r.right > innerWidth + 0.5 ||
              r.top < 0 ||
              r.bottom > innerHeight + 0.5
            )
              issues.push([id, 'box', ...[r.left, r.top, r.width, r.height].map(Math.round)])
            if (el.scrollWidth > el.clientWidth + 2)
              issues.push([id, 'width', el.scrollWidth - el.clientWidth])
            if (
              el.matches('button,input') &&
              !el.contains(document.elementFromPoint(r.x + r.width * 0.5, r.y + r.height * 0.5))
            )
              issues.push([id, 'covered'])
          }
          return issues
        }, selector)
      for (const [width, height] of sizes) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(166)
        if (await p.locator('#overview.collapsed').count())
          await click('#overview [data-act=collapseList]')
        await p.waitForTimeout(144)
        const errs = await test(
          '#commands,#commands button,#mission-contact .cc-state,#mission-contact .cc-bands',
        )
        const rows = await p.locator('#rows').boundingBox()
        if (!rows || rows.height < 24) errs.push(['rows', rows?.height])
        if (errs.length) await snapshot('subject-' + width)
        await orbit.click({ button: 'right', timeout: 3200 })
        await menu.waitFor()
        errs.push(...(await test('#course-settings,#course-settings input,#course-settings button')))
        if (errs.length) {
          faults.push([width, height, errs])
          await snapshot('ranges-' + width)
        }
        console.log(width, height, rows?.height, JSON.stringify(errs))
        await p.keyboard.press('Escape')
        await menu.waitFor({ state: 'hidden' })
      }
      assert.deepEqual(faults, [])
      assert.deepEqual(errors, [])
      assert(
        await p.evaluate(
          () =>
            messages.self.action === 'orbit' &&
            messages.self.orbitKm === 5 &&
            !messages.self.sensors?.runs?.some(Boolean),
        ),
      )
      console.log(
        'PASS same scan and orbit, accessible controls and opened menus at',
        sizes.length,
        'viewports',
      )
    } catch (error) {
      await snapshot('layout-error')
      throw error
    }
  },
  { ...seed, pilotNames: ['弦月'], gpu: true, serverBinary: process.env.SW_SYSTEM_SERVER },
)
