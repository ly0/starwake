import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { finalApproach } from '../web/approachplan.js'
const position = finalApproach(0, 34, 'p1', {}).point(7.8)
const states = [
  { Sector: 0, Orbit: 34, X: position.x, Y: position.y },
  { Sector: 0, Orbit: 12 },
  { Sector: 0, Orbit: 18, Docked: true },
]
const sizes = [
  [320, 620],
  [360, 720],
  [390, 844],
  [430, 932],
  [540, 750],
  [590, 843],
  [615, 400],
  [640, 414],
  [720, 385],
  [748, 1024],
  [812, 375],
  [844, 390],
  [890, 530],
  [900, 450],
  [970, 710],
  [1024, 768],
  [1180, 635],
  [1280, 720],
  [1400, 796],
  [1440, 810],
  [1700, 885],
  [1920, 1080],
  [2560, 1080],
]
await game(
  async (pilot, errors) => {
    const failures = []
    for (const [index, preset] of states.entries()) {
      const { p, click, wait, snapshot } = await pilot(1680, 950, index)
      const key = (k) => p.keyboard.press(k)
      const here = () =>
        wait(
          () =>
            document.querySelector('#world').dataset.pairEye &&
            !document.querySelector('.local-pair').hidden,
        )
      const gone = () =>
        wait(
          () =>
            !document.querySelector('#world').dataset.pair &&
            document.querySelector('.local-pair').hidden,
        )
      await p.emulateMedia({ reducedMotion: 'reduce' })
      await p.waitForTimeout(390)
      const before = await p.evaluate(() => [messages.self.action, messages.self.docked || false])
      await key('Shift+v')
      await here()
      for (const [width, height] of index === 0
        ? sizes
        : [sizes[0], sizes[2], sizes[7], sizes[16], sizes[21]]) {
        await p.setViewportSize({ width, height })
        await p.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
              ),
            ),
        )
        const data = await p.evaluate(() => {
          const attrs = document.querySelector('#world').dataset
          const el = document.querySelector('.local-pair')
          const {
            left: x,
            top: y,
            right: r,
            bottom: b,
            width: w,
            height: h,
          } = el.getBoundingClientRect()
          const bad = []
          const hides = [...el.querySelectorAll('b,small,strong')]
            .filter((q) => q.clientWidth && q.scrollWidth > q.clientWidth + 1)
            .map((q) => q.textContent)
          if (x < 0 || y < 0 || r > innerWidth || b > innerHeight || w < 52 || h < 12)
            bad.push('bounds')
          for (const name of [
            '.location .title',
            '.location .where',
            '#sky-index',
            '#near-route',
            '#mission',
            '#overview',
            'nav',
            '#radio',
            '#itinerary',
            '#services .bay-route',
            '#skywatch',
          ]) {
            const q = document.querySelector(name)
            if (!q || !q.clientWidth) continue
            const a = q.getBoundingClientRect()
            if (
              Math.min(a.right, r) - Math.max(x, a.left) > 0.5 &&
              Math.min(a.bottom, b) - Math.max(y, a.top) > 0.5
            )
              bad.push(name)
          }
          const aim = attrs.pairAim?.split(' ').map(Number),
            seen = attrs.pairEye?.split(' ').map(Number)
          const delta = aim && seen ? Math.hypot(aim[2] - seen[0], aim[3] - seen[1]) : Infinity
          const drifts = !isFinite(delta) || delta > 0.1
          if (drifts) bad.push('projection ' + delta)
          return { bad, hides, region: [x, y, r, b].map(Math.round) }
        })
        const issue = data.bad.length > 0 || data.hides.length > 0
        console.log(index, width, data.region.join('/'), data.bad, data.hides)
        if (issue) failures.push([index, width, data])
        if (issue || [320, 390, 640, 900, 1180, 1920].includes(width))
          await snapshot('pair-fit-' + index + '-' + width)
      }
      await key('Shift+v')
      await gone()
      if (index === 2) {
        await wait(() => !document.body.classList.contains('exterior'))
        assert(await p.locator('#services .bay-route').count())
      }
      if (!index) {
        await key('Shift+v')
        await here()
        await key('t')
        await gone()
        assert(await p.locator('body.tactical').count())
        await key('Shift+v')
        await here()
        assert.equal(await p.locator('body.tactical').count(), 0)
        await key('r')
        await gone()
        await key('v')
        await key('Shift+v')
        await here()
        await key('v')
        await gone()
        await key('Shift+v')
        await here()
        await p.mouse.move(1180, 490)
        await p.mouse.wheel(0, 360)
        await gone()
        await key('Shift+v')
        await here()
        await p.mouse.move(1070, 430)
        await p.mouse.down()
        await p.mouse.move(995, 550, { steps: 6 })
        await p.mouse.up()
        await gone()
        await key('r')
        await p.waitForTimeout(280)
        await click('[data-act=skyScale]')
        await p.waitForTimeout(530)
        await key('Shift+v')
        await here()
        await p.waitForTimeout(280)
        await snapshot('pair-true-sky')
        await key('Escape')
        await gone()
      }
      assert.deepEqual(
        before,
        await p.evaluate(() => [messages.self.action, messages.self.docked || false]),
      )
      assert.deepEqual(errors, [])
      await p.close()
    }
    console.log('issues', failures.length)
    assert.deepEqual(failures, [])
    console.log(
      'PASS portrait, landscape, ultrawide, dock, reduced motion, tactical, scale, manual exit and resize',
    )
  },
  { gpu: true, states },
)
