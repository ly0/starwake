import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
const sizes = [
  [320, 615],
  [350, 760],
  [375, 809],
  [390, 844],
  [414, 915],
  [550, 830],
  [610, 903],
  [700, 514],
  [760, 733],
  [810, 863],
  [850, 672],
  [903, 677],
  [958, 661],
  [1024, 700],
  [1120, 720],
  [1280, 800],
  [1366, 768],
  [1440, 810],
  [1580, 900],
  [1900, 961],
  [2024, 835],
]
await game(
  async (pilot) => {
    const { p, click, wait, close, snapshot } = await pilot(390, 844, 0)
    await wait(() => messages.self.docked && document.querySelector('.bay-line'))
    await click('[data-act=bay-works]')
    await wait(() => document.querySelector('.sliphead.stowed'))
    await p.waitForTimeout(1530)
    await snapshot('access-works-390')
    const issues = []
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(180)
      const q = await p.evaluate(() => {
        const errors = []
        const root = document.querySelector('#services')
        const r = root.getBoundingClientRect()
        if (root.clientWidth + 1 < root.scrollWidth) errors.push('scrollX')
        const btns = root.querySelectorAll('.sliphead button,.berth-address button')
        for (const b of btns) {
          const a = b.getBoundingClientRect()
          if (!a.width) continue
          const x = (a.left + a.right) / 2,
            y = (a.top + a.bottom) / 2
          const actual = document.elementFromPoint(x, y)?.closest('button')
          if (
            a.right > r.right + 1 ||
            a.left < r.left - 1 ||
            a.bottom > r.bottom + 1 ||
            actual !== b ||
            b.scrollWidth > b.clientWidth + 1
          )
            errors.push([
              b.dataset.act || b.dataset.page,
              Math.round(a.right - r.right),
              Math.round(a.bottom - r.bottom),
              actual?.dataset.act,
              b.scrollWidth - b.clientWidth,
            ])
        }
        return errors
      })
      if (q.length) issues.push([width, ...q])
      if ([320, 610, 700, 1024, 1366, 1900].includes(width)) await snapshot('access-works-' + width)
    }
    console.log('layout', JSON.stringify(issues))
    await p.setViewportSize({ width: 390, height: 844 })
    await click('[data-act=bay-collapse]')
    await wait(() => !document.querySelector('.sliphead.stowed'))
    await snapshot('access-port-390')
    await click('[data-act=bay-porthole]')
    await p.waitForTimeout(1660)
    await snapshot('access-view-390')
    await click('[data-act=bay-nearest]')
    await wait(() => document.querySelector('.orbit-ruler')?.innerText?.includes('21.26 AU'))
    await snapshot('access-ruler-390')
    await close()
    await p.setViewportSize({ width: 1400, height: 900 })
    await p.keyboard.press('t')
    await wait(() => document.body.classList.contains('tactical'))
    await p.keyboard.press('r')
    await wait(
      () =>
        !document.body.classList.contains('tactical') &&
        document.querySelector('[data-act=bay-ship]')?.getAttribute('aria-pressed') === 'true',
    )
    await click('[data-act=bay-collapse]')
    await click('[data-act=exterior]')
    await wait(() => document.body.classList.contains('exterior'))
    await click('#bearing [data-act=exterior]')
    await wait(() => !document.body.classList.contains('exterior'))
    assert.ok(await p.evaluate(() => messages.self.docked && messages.scene.sector.orbit === 12))
    assert.deepEqual(issues, [])
    console.log('PASS on', sizes.length, 'layouts, touch controls, map, reset and exterior return')
  },
  { states: [{ Docked: true, Orbit: 12 }] },
)
