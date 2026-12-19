import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { finalApproach } from '../web/approachplan.js'
const sizes = [
  [1920, 1080],
  [2560, 1080],
  [1440, 900],
  [1280, 720],
  [1024, 600],
  [920, 540],
  [900, 480],
  [880, 462],
  [844, 390],
  [820, 520],
  [768, 1024],
  [736, 414],
  [680, 336],
  [660, 480],
  [650, 500],
  [620, 460],
  [612, 380],
  [568, 320],
  [540, 324],
  [512, 820],
  [450, 840],
  [410, 748],
  [390, 844],
  [360, 640],
  [320, 568],
  [320, 460],
  [320, 420],
  [520, 360],
  [1024, 536],
  [2560, 1440],
]
const a = finalApproach(0, 34, 'camera', {}).point(7.8)
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    await p.keyboard.press('Shift+h')
    await click('[data-act=reel]')
    await wait(() => document.querySelector('#world').dataset.reelEye)
    let issues = []
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
      )
      await p.waitForTimeout(180)
      const data = await p.evaluate(() => {
        const box = (el) => el.getBoundingClientRect()
        const doc = (q) => document.querySelector(q)
        const [u, v, x, y, , r] = doc('#world').dataset.reelEye.split(' ').map(Number)
        const top = box(doc('.strip-trace')).bottom
        const bottom = box(doc('.strip-panel')).top
        const gaps = [Math.min(v - r, y) - top, bottom - Math.max(v + r, y)]
        const issue = []
        if (gaps[0] < -1 || gaps[1] < -1) issue.push('frame')
        const check = (el) => {
          const b = box(el)
          const name = el.dataset.act || el.dataset.strip
          if (!b.width || !b.height) issue.push(name + ' hidden')
          else if (
            b.left < 0 ||
            b.top < 0 ||
            b.right > innerWidth + 1 ||
            b.bottom > innerHeight + 1
          )
            issue.push(name + ' clipped')
          else if (
            !el.contains(document.elementFromPoint(b.x + b.width * 0.5, b.y + b.height * 0.5))
          )
            issue.push(name + ' obscured')
          if (el.scrollWidth > el.clientWidth + 1) issue.push(name + ' text')
        }
        for (const btn of document.querySelectorAll(
          '#flightStrip button,.viewtools [data-act=reel],.viewtools [data-act=hide],.viewtools [data-act=flightStrip]',
        ))
          check(btn)
        return { gaps: gaps.map(Math.round), bounds: [Math.round(top), Math.round(bottom)], issue }
      })
      console.log(width, height, JSON.stringify(data))
      if (data.issue.length) issues.push([width, height, data.issue])
      if (data.issue.length || [568, 650, 1024, 320, 900].includes(width))
        await snapshot('reelsize-' + width + '-' + height)
    }
    await p.keyboard.press('Escape')
    assert.equal(await p.locator('body.cinema').count(), 0)
    await p.keyboard.press('Alt+h')
    await wait(() => document.querySelector('#world').dataset.reelEye)
    await p.keyboard.press('t')
    await wait(
      () =>
        document.body.classList.contains('tactical') &&
        !document.querySelector('#world').dataset.reel,
    )
    assert.equal(await p.locator('[data-act=reel]').getAttribute('aria-pressed'), 'false')
    await p.keyboard.press('Escape')
    await wait(
      () =>
        !document.body.classList.contains('cinema') &&
        !document.body.classList.contains('tactical'),
    )
    assert.deepEqual(errors, [])
    assert.deepEqual(issues, [])
    console.log(
      'PASS resize in flight sheet, header and action clearance, exit via Esc and tactical',
    )
  },
  { states: [{ Orbit: 34, X: a.x, Y: a.y }] },
)
