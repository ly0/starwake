import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { starter, pack } from '../web/fitdata.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const gpu = !process.argv.includes('--flat')
const pair = process.argv.includes('--pair')
const sizes = [
  [320, 568],
  [360, 640],
  [390, 844],
  [412, 724],
  [568, 320],
  [740, 360],
  [844, 390],
  [850, 615],
  [900, 650],
  [932, 655],
  [1024, 611],
  [1024, 768],
  [1152, 648],
  [1152, 864],
  [1280, 720],
  [1366, 768],
  [1536, 864],
  [1920, 1080],
]
const state = { Docked: true, Career: { equipment: { ships: [pack(starter({ catalog }))], order: 1 } } }
const failures = []
let cases = 0
await game(
  async (pilot, errors) => {
    const { p, snapshot, wait, click } = await pilot(1450, 910, 0)
    await p.keyboard.press('b')
    await click('.paneTabs [data-tab=parts]')
    await wait(() => messages.parts?.item === 77 && document.querySelector('.pm-hero'))
    await click('.pm-tabs [data-key=compare]')
    await click('[data-do=pmCompare][data-key=open]')
    await p.locator('.mc-panel tr[data-part="81"] .mc-name').click()
    await wait(() => messages.parts?.asks && document.querySelector('.mc-panel tr.chosen[data-part="81"]'))
    if (pair) await click('.mc-toolbar [data-key=pair]')
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(150)
      let sampled = false
      for (const tab of ['flight', 'skills', 'supply', 'fit', 'hull']) {
        const control = p.locator(`.mc-tabs [data-option="${tab}"]`)
        await control.click()
        await wait((t) => document.querySelector('.mc-tabs [aria-pressed=true]')?.dataset.option === t, tab)
        const check = await p.evaluate(async () => {
          const next = () => new Promise((r) => requestAnimationFrame(() => r()))
          const panel = document.querySelector('.mc-panel')
          const box = panel.querySelector('.mc-scroll')
          const bad = []
          const rect = (n) => n.getBoundingClientRect()
          const near = (n) => Math.round(n)
          const { left, top, right, bottom } = rect(panel)
          if (left < -0.5 || top < -0.5 || right > innerWidth + 0.5 || bottom > innerHeight + 0.5)
            bad.push(['out of viewport', left, top, right, bottom])
          if (panel.scrollWidth > panel.clientWidth + 2)
            bad.push(['panel width', panel.clientWidth, panel.scrollWidth])
          if (panel.scrollHeight > panel.clientHeight + 3 && getComputedStyle(panel).overflowY !== 'auto')
            bad.push(['panel clipped', panel.clientHeight, panel.scrollHeight])
          if (panel.classList.contains('mc-linked') && panel.clientHeight >= 600 && panel.clientWidth >= 640) {
            const second = box.querySelector('tbody tr:nth-child(2)')
            panel.scrollTop = box.scrollTop = 0
            if (rect(second).bottom > Math.min(rect(panel).bottom, rect(box).bottom) + 1)
              bad.push(['comparison below fold', panel.clientHeight, box.clientHeight, rect(second).bottom])
          }
          if (box.clientHeight < 40 + 62) bad.push(['table height', box.clientHeight])
          for (const n of panel.querySelectorAll(
            'button:not(.mc-name),.mc-name b,.mc-caption h3,.mc-identity b,.mc-identity small,.mc-identity strong,.mc-link-tools',
          )) {
            if (!n.offsetWidth || !n.offsetHeight) continue
            if (n.scrollWidth > n.clientWidth + 2 || n.scrollHeight > n.clientHeight + 3)
              bad.push([
                'text clipped',
                n.textContent,
                n.clientWidth,
                n.scrollWidth,
                n.clientHeight,
                n.scrollHeight,
              ])
          }
          const active = (n) => {
            const r = rect(n)
            if (!n.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)))
              bad.push([
                'obstructed',
                n.textContent,
                near(r.left),
                near(r.top),
                near(r.right),
                near(r.bottom),
              ])
          }
          // Scroll to both extremes and actually hit-test the frozen row
          // and column headers, as well as the furthest data cell.
          panel.scrollTop = box.offsetTop
          box.scrollLeft = box.scrollWidth
          box.scrollTop = box.scrollHeight
          await next()
          const tail = box.querySelector('tbody tr:last-child')
          const header = box.querySelector('thead th:first-child')
          active(tail.querySelector('td:last-child'))
          active(tail.querySelector('.mc-name'))
          active(header.querySelector('button'))
          active(box.querySelector('thead th:last-child button'))
          if (
            Math.abs(rect(header).left - rect(box).left) > 2 ||
            Math.abs(rect(header).top - rect(box).top) > 2
          )
            bad.push(['header detached', rect(header).left, rect(box).left, rect(header).top, rect(box).top])
          const h = box.clientHeight
          panel.scrollTop = 0
          box.scrollTop = 0
          box.scrollLeft = 0
          return { bad, h }
        })
        if (check.bad.length) {
          failures.push([width, height, tab, check.bad])
          if (!sampled) {
            await snapshot('issue-' + width + '-' + height)
            sampled = true
          }
        }
        cases++
        if (tab === 'flight' && [320, 390, 568, 850, 1024, 1280, 1536].includes(width))
          await snapshot('flight-' + width + '-' + height)
      }
    }
    if (failures.length) console.log('layout issues', JSON.stringify(failures))
    assert.equal(failures.length, 0)
    assert.deepEqual(errors, [])
    console.log('PASS headers, full equipment names, accessible data and viewport fit', { cases, gpu, pair })
  },
  { states: [state], gpu },
)
