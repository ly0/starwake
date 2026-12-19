import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { suggestTravel } from '../web/traveldata.js'

await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot, action, tab, open, close } = await pilot(1760, 990, 0)
    p.on('pageerror', (e) => console.log('error', e.stack))
    await open('map')
    await tab('travel')
    await wait(() => document.querySelector('.tl-plate canvas')?.width > 260)
    const log = p.locator('.travel-book')
    const first = (k) => click(`[data-do=tFirst][data-k="${k}"]`)
    const back = () => click('#dialog [data-do=back]')
    const waitPlate = async (idx) => {
      const { from, to } = suggestTravel(0, 0, idx)
      await wait(
        ([a, b]) =>
          document.querySelector(
            `.tl-focus[data-origin="${a}"][data-arrival="${b}"] .tl-plate canvas`,
          )?.width > 250,
        [from, to],
      )
      const state = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        !!messages.brief.career.travel,
        document.querySelector('.tl-focus').dataset.mode,
      ])
      assert.deepEqual(state, [0, 0, false, 'preview'])
    }
    await waitPlate(0)
    await p.waitForTimeout(550)
    await snapshot('travel-start')
    for (const k of [1, 2, 3, 4, 5, 6]) {
      await first(k)
      await waitPlate(k)
      const metrics = await p.locator('.tl-metrics').innerText()
      console.log(k, metrics.trim().replaceAll('\n', ' / '))
      if (k === 4) {
        assert.match(metrics, /0\.893900/)
        assert.match(metrics, /0\.894041/)
      }
      if (k === 3) assert.match(metrics, /16,511/)
      await p.mouse.move(105, 200)
      await p.waitForTimeout(280)
      await snapshot('travel-first-' + k)
    }
    await action('tInspect')
    await wait(
      () => document.querySelector('#planner .route-controls select')?.value === 'footprints',
    )
    await snapshot('travel-lane')
    await back()
    await waitPlate(6)
    await first(3)
    await action('tInspect')
    await wait(() => document.querySelector('.orbit-separation')?.innerText.includes('16,511 km'))
    await snapshot('travel-remote')
    await back()
    await waitPlate(3)
    await action('tStart')
    await wait(() => document.querySelector('#planner')?.innerText.includes('孤灯之冠'))
    await back()
    await first(1)
    await action('tTarget')
    await wait(() => document.querySelector('.orbit-separation')?.innerText.includes('11.55 AU'))
    await back()
    await waitPlate(1)
    await action('tTrail')
    await wait(
      () => document.querySelector('#planner .route-controls select')?.value === 'footprints',
    )
    await close()
    await p.keyboard.press('Alt+m')
    await waitPlate(0)
    await first(1)
    const issues = []
    for (const width of [
      1920, 1440, 1280, 1100, 1024, 980, 920, 820, 720, 640, 430, 390, 360, 320,
    ]) {
      const height = width > 700 ? Math.min(1080, Math.max(640, Math.round(width * 0.5625))) : 844
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(180)
      const geometry = await log.evaluate((root) => {
        const container = document.querySelector('#content'),
          t = root.querySelector('.tl-focus')
        const parts = [
          root,
          t,
          container,
          ...root.querySelectorAll('button,.tl-ends,.tl-metrics,.tl-info,.tl-summary'),
        ]
        const bad = parts
          .filter((e) => e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0)
          .map((e) => [e.className || e.dataset.do, e.clientWidth, e.scrollWidth])
        const box = root.querySelector('canvas').getBoundingClientRect()
        return { bad, wide: box.width, tall: box.height, extra: t.scrollHeight - t.clientHeight }
      })
      console.log(width, geometry)
      if (geometry.bad.length || geometry.tall < 170 || geometry.wide < 225 || geometry.extra > 1)
        issues.push([width, geometry])
      if ([1280, 1024, 820, 390, 320].includes(width)) await snapshot('travel-size-' + width)
    }
    assert.deepEqual(issues, [])
    assert.deepEqual(errors, [])
    console.log(
      'PASS passive selections for all categories, route and orbital chart roundtrips, 14 viewport sizes',
    )
  },
  { states: [{ Sector: 0 }] },
)
