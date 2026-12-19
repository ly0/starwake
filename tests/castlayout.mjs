import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'

const sizes = [
  [1720, 1000],
  [2560, 1080],
  [1660, 1000],
  [1600, 900],
  [1536, 864],
  [1440, 900],
  [1420, 902],
  [1366, 768],
  [1280, 720],
  [1180, 650],
  [1100, 588],
  [1024, 600],
  [920, 540],
  [900, 480],
  [899, 476],
  [844, 390],
  [760, 535],
  [749, 820],
  [740, 380],
  [720, 415],
  [700, 820],
  [680, 336],
  [665, 320],
  [661, 414],
  [660, 784],
  [650, 342],
  [640, 360],
  [568, 320],
  [540, 324],
  [390, 844],
  [360, 640],
  [354, 573],
  [320, 568],
  [320, 480],
  [320, 375],
  [320, 320],
  [820, 1180],
  [430, 932],
]
const poor = []
const flat = process.argv.includes('--flat')
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(1720, 1000, 0)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.locator('#services [data-act=castoff]').waitFor()
    const phases = ['docked', 'departing']
    for (const phase of phases) {
      if (phase === 'departing') {
        await p.keyboard.press('Shift+E')
        await wait(() => messages.self.action === 'castoff' && document.querySelector('.castoff-bar'))
      }
      for (const [w, h] of sizes) {
        await p.setViewportSize({ width: w, height: h })
        await p.waitForTimeout(136)
        const obs = await p.evaluate((docked) => {
          const q = (s) => document.querySelector(s)
          const rows = docked ? q('#services .portbuttons') : q('#banner .castoff-bar')
          if (!rows) return ['missing', document.body.className, messages.self.action]
          const issues = []
          const nodes = [...rows.querySelectorAll('button,span,b,kbd,small,:scope>div')]
          const sheet = rows.getBoundingClientRect()
          if (
            rows.scrollWidth > rows.clientWidth + 1 ||
            sheet.width < 1 ||
            sheet.left < -0.5 ||
            sheet.right > innerWidth + 0.5 ||
            sheet.bottom > innerHeight + 0.5 ||
            sheet.top < -0.5
          )
            issues.push([
              'panel',
              Math.round(sheet.left),
              Math.round(sheet.top),
              Math.round(sheet.width),
              Math.round(sheet.height),
              rows.scrollWidth,
            ])
          if (!docked) {
            for (const item of [
              '#near-route',
              '.location .title',
              '#sky-index',
              '#call-launch',
              '#overview.collapsed .heading',
              '#mission .heading',
            ]) {
              const s = q(item)?.getBoundingClientRect()
              if (
                s &&
                s.width &&
                s.height &&
                Math.min(s.right, sheet.right) - Math.max(s.left, sheet.left) > 1 &&
                Math.min(s.bottom, sheet.bottom) - Math.max(s.top, sheet.top) > 1
              )
                issues.push([
                  'overlap',
                  item,
                  Math.round(s.right),
                  Math.round(s.top),
                  Math.round(sheet.left),
                  Math.round(sheet.top),
                ])
            }
          }
          for (const node of nodes) {
            const el = node.getBoundingClientRect()
            if (node.tagName === 'BUTTON') {
              const over = document.elementFromPoint(el.left + el.width / 2, el.top + el.height / 2)
              if (!node.contains(over))
                issues.push(['covered', node.dataset.act, over?.id || over?.className])
            }
            if (
              (node.clientWidth && node.scrollWidth > node.clientWidth + 1) ||
              (node.clientHeight && node.scrollHeight > node.clientHeight + 1)
            )
              issues.push([
                'overflow',
                node.dataset.act || node.className,
                node.clientWidth,
                node.scrollWidth,
                node.clientHeight,
                node.scrollHeight,
              ])
          }
          return issues
        }, phase === 'docked')
        if (obs.length) poor.push([phase, w, h, obs])
        if (
          (obs.length && poor.length < 6) ||
          w === 1720 ||
          (w === 320 && h === 568) ||
          w === 390 ||
          w === 900 ||
          w === 680 ||
          w === 1366
        )
          await snapshot(phase + '-' + w + '-' + h)
      }
    }
    if (poor.length) console.log(JSON.stringify(poor))
    assert.deepEqual(poor, [])
    assert.deepEqual(errors, [])
    console.log(
      'PASS 3 station actions, time estimate, departure status and camera controls at',
      sizes.length,
      'viewport sizes',
    )
  },
  { states: [{ Docked: true, Career: { chapter: 3, active: 7, owned: 254 } }], gpu: !flat },
)
