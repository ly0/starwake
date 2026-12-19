import { game } from './harness.mjs'
import assert from 'node:assert/strict'
const sizes = [
  [320, 568],
  [390, 844],
  [412, 915],
  [640, 414],
  [844, 390],
  [899, 440],
  [568, 320],
  [900, 620],
  [1365, 768],
  [1920, 1080],
  [390, 844],
]
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1440, 890, 0)
    const key = (k) => p.keyboard.press(k)
    const stop = '#banner [data-act=stop]'
    const issues = []
    await click('#tabs [data-filter=asteroid]')
    await click('#rows [data-select=o14-a5]')
    await key('F2')
    await wait(() => messages.self.action === 'mine')
    let former = 1440
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      if (width < 900 && former >= 900) {
        await wait(() => !!document.querySelector('#overview.collapsed'))
        await click('[data-act=collapseList]')
      }
      if (width >= 900) await wait(() => !document.querySelector('#overview.collapsed'))
      former = width
      await p.waitForTimeout(170)
      await key('Shift+v')
      await wait(() => !!document.querySelector('#toasts div:last-child'))
      await p.waitForTimeout(110)
      const r = await p.evaluate((stop) => {
        const rect = (q) => document.querySelector(q).getBoundingClientRect()
        const check = (q) => {
          const el = document.querySelector(q)
          const { left, right, top, bottom, width, height } = rect(q)
          const x = (left + right) * 0.5,
            y = (top + bottom) * 0.5
          const node = document.elementFromPoint(x, y)
          return {
            where: [left, top, right, bottom].map(Math.round),
            inside:
              left >= -1 &&
              top >= -1 &&
              right <= innerWidth + 1 &&
              bottom <= innerHeight + 1 &&
              width > 0 &&
              height > 0,
            clickable: el.contains(node),
            target: node?.id || node?.className,
          }
        }
        const overlaps = (a, b) => {
          const s = rect(a),
            t = rect(b)
          return (
            s.bottom > t.top + 1 &&
            s.top < t.bottom - 1 &&
            s.right > t.left + 1 &&
            s.left < t.right - 1
          )
        }
        const bad = ['#tabs', '#rows'].filter(
          (q) => overlaps('#banner', q) || overlaps('#toasts div:last-child', q),
        )
        const notice = check('#toasts div:last-child')
        return {
          bad,
          stop: check(stop),
          notice,
          rows: check('#rows'),
          moved: document.querySelector('#banner').parentNode.id === 'overview',
        }
      }, stop)
      console.log(width, height, r.stop.where, r.notice.where)
      if (
        r.bad.length ||
        !r.stop.inside ||
        !r.stop.clickable ||
        !r.notice.inside ||
        !r.rows.inside ||
        r.moved !== width < 900
      )
        issues.push({ width, height, r })
      await snapshot('devices-ore-' + width)
    }
    await click(stop)
    await wait(() => messages.self.action === 'idle')
    assert.deepEqual(issues, [])
    assert.deepEqual(errors, [])
    console.log('PASS orientation, mining, notices and stop control', sizes.length)
  },
  { states: [{ Sector: 0, Orbit: 14 }] },
)
