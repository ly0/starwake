import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { projectJourney, trip, moon, passage, jump } from './trips.mjs'

const missions = [
  trip,
  moon,
  [...trip, ...moon],
  [...Array.from({ length: 9 }, () => [jump(0, 16), jump(16, 0)]).flat()],
  [passage(0, 0, 18)],
  [jump(16, 0)],
]
const sizes = [
  [1790, 1000],
  [1280, 800],
  [1024, 768],
  [970, 611],
  [940, 754],
  [900, 570],
  [826, 734],
  [782, 768],
  [742, 760],
  [861, 377],
  [666, 400],
  [620, 340],
  [560, 315],
  [545, 689],
  [430, 772],
  [390, 844],
  [365, 665],
  [320, 552],
]
await game(
  async (pilot, errors) => {
    for (const n of missions.keys()) {
      const { p, snapshot, wait, click, action } = await pilot(1650, 942, n)
      p.on('pageerror', (e) => console.error(e.stack))
      p.setDefaultTimeout(5000)
      const shot = async (name) => {
        await p.mouse.move(0, 0)
        await p.waitForTimeout(270)
        await snapshot('chronicle-' + name)
      }
      const row = (i, act = 'Leg') => p.locator('[data-do=tReview' + act + ']').nth(i)
      await p.keyboard.press('Alt+m')
      await wait(() => document.querySelector('[data-do=tReview]'))
      await action('tReview')
      await wait(() => document.querySelector('.tr-map canvas')?.width > 225)
      console.log(n, 'active', (await p.locator('.tr-summary b').allInnerTexts()).join(' | '))
      await shot('page-' + n)
      if (n === 2) {
        assert.equal(await p.locator('.tr-cut').count(), 1)
        assert.equal(await p.locator('.tr-row.on').count(), 5)
        await row(4, 'Start').click()
        assert.equal(await p.locator('.tr-row.on').count(), 4)
        await row(11, 'End').click()
        assert.equal(await p.locator('.tr-row.on').count(), 4)
        await row(6).click()
        assert.equal(await p.locator('.tr-row.on').count(), 8)
        assert.ok(await p.locator('[data-do=tReviewReturn]').isDisabled())
        await action('tReviewRecent')
        assert.equal(await p.locator('.tr-row.on').count(), 5)
        await shot('adjoining')
      }
      if (n === 3) {
        assert.ok(await p.locator('[data-do=tReviewReturn]').isDisabled())
        assert.equal((await p.locator('.tr-summary b').allInnerTexts())[3], '0 km')
        await row(12).tap()
        await action('tReviewInspect')
        await p.locator('.link-inspect').waitFor({ state: 'visible' })
        await click('#dialog [data-do=back]')
        await p.locator('.tr-map canvas').waitFor()
        assert.equal(await row(12).getAttribute('aria-pressed'), 'true')
      }
      if (n === 1) {
        await row(2, 'End').tap()
        await shot('near')
        await row(0).tap()
        await action('tReviewDetail')
        await shot('moon-detail')
      }
      if (n === 0) {
        const bad = []
        for (const [width, height] of sizes) {
          await p.setViewportSize({ width, height })
          await p.waitForTimeout(180)
          const report = await p.evaluate(() => {
            const q = (s) => document.querySelector(s)
            const rect = (s) => q(s).getBoundingClientRect()
            const box = rect('.tr-map')
            const issue = [
              ...document.querySelectorAll(
                '.trip-study,.tr-map,.tr-focus,.tr-row,.tr-header,.tr-field,.tr-ends,.tr-summary>div,.tr-tools,.trip-study button,.tr-bottom,.tr-list,#content,.tl-summary,.tl-flips',
              ),
            ]
              .filter((e) => e.scrollWidth > e.clientWidth + 2)
              .map((e) => [e.className, e.dataset.do || '', e.scrollWidth, e.clientWidth])
            return { box: [box.width, box.height], issue }
          })
          console.log(width, height, JSON.stringify(report))
          if (report.issue.length || report.box[0] < 232 || report.box[1] < 154)
            bad.push([width, height, report])
          if ([1790, 1024, 970, 900, 861, 390, 320].includes(width) || report.issue.length)
            await shot('device-' + width)
          await action('tReviewExit')
          await p.locator('[data-do=tReview]').waitFor()
          const count = await p.evaluate(() =>
            [...document.querySelectorAll('.tl-flips,.tl-summary,#content')]
              .filter((e) => e.scrollWidth > e.clientWidth + 2)
              .map((e) => e.className),
          )
          if (count.length) bad.push([width, height, 'header', count])
          await action('tReview')
          await p.locator('.tr-map canvas').waitFor()
        }
        assert.deepEqual(bad, [])
      }
      await p.close()
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS trip intervals, discontinuity, single jump, one fold, repeated systems and 18 viewport sizes',
    )
  },
  { gpu: false, touch: true, states: missions.map(projectJourney) },
)
