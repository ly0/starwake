import { KM_UNIT } from '../web/astrometry.js'
import { stars } from '../web/galaxy.js'
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const sizes = [
  [320, 640],
  [350, 688],
  [390, 844],
  [540, 330],
  [620, 400],
  [720, 632],
  [818, 730],
  [886, 640],
  [914, 628],
  [1024, 768],
  [1280, 738],
  [1366, 768],
  [1536, 864],
  [1800, 1110],
]
await game(
  async (pilot, errors) => {
    const { p, wait, snapshot } = await pilot(1520, 900, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    await p.keyboard.press('m')
    const faults = []
    let checks = 0
    const sky = p.locator('.route-sky')
    const jump = (op) =>
      p
        .locator('[data-solar="' + op + '"]')
        .first()
        .click({ timeout: 5000 })
    const settled = (stage) =>
      wait(
        (stage) => {
          const n = document.querySelector('.route-sky')?.dataset
          return n?.atlasSpan && n.atlasPhase === stage
        },
        stage,
        3600,
      )
    const measure = async (width, height, stage) => {
      await p.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
      )
      const res = await sky.evaluate((s) => {
        const loc = (n) => n.getBoundingClientRect()
        const b = loc(s)
        const active = (n) =>
          n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'
        const fail = []
        const checks = [
          '.route-controls',
          '.route-toolbar',
          '#content',
          '.focus-levels',
          '.route-sky',
          '.atlas-dock',
          '.atlas-buttons',
          '.atlas-steps',
          '.atlas-range',
          '.atlas-choices',
          '.atlas-object',
          '.solar-name',
          '.solar-inspector',
          '.atlas-reference',
          '.atlas-nearby',
          '.atlas-plate',
          '.atlas-inspector',
        ]
        for (const id of checks) {
          const n = document.querySelector(id)
          if (n && active(n) && n.clientWidth && n.scrollWidth > n.clientWidth + 2)
            fail.push(['overflow', id, n.scrollWidth, n.clientWidth])
        }
        const elements = [
          ...s.querySelectorAll(
            '.atlas-steps,.atlas-range,.atlas-dock,.sky-tools,.chart-address,.galactic-scale',
          ),
        ].filter(active)
        const label = (n) => n.className || n.dataset.solar || n.dataset.nav
        const available = (r, box) =>
          r.x >= box.x - 0.1 &&
          r.y >= box.y - 0.1 &&
          r.right <= box.right + 0.1 &&
          r.bottom <= box.bottom + 0.1
        for (const [i, a] of elements.entries()) {
          const r = loc(a)
          if (!available(r, b))
            fail.push(['outside', label(a), r.left - b.x, r.top - b.y, r.width, r.height])
          for (const c of elements.slice(i + 1)) {
            const q = loc(c)
            const dx = Math.min(r.right, q.right) - Math.max(r.left, q.left)
            const dy = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)
            if (dx > 0.3 && dy > 0.3)
              fail.push([label(a), label(c), Math.round(dx), Math.round(dy)])
          }
        }
        const buttons = [
          ...s.querySelectorAll('.atlas-navigation button,.sky-tools button'),
        ].filter(active)
        const open = s.querySelector('.atlas-choices:not([hidden])')
        for (const t of buttons) {
          const r = loc(t),
            x = r.x + 0.5 * r.width,
            y = r.y + 0.5 * r.height
          if (t.hasAttribute('data-solar-choose') || (open && !open.contains(t))) continue
          if (!available(r, b)) fail.push(['hidden', label(t)])
          if (y > 1 && y < innerHeight - 1 && !t.contains(document.elementFromPoint(x, y)))
            fail.push([
              'covered',
              label(t),
              document.elementFromPoint(x, y)?.className,
              x,
              y,
              document.querySelector('#content').getBoundingClientRect().bottom,
            ])
        }
        return {
          fail,
          size: [b.width, b.height],
          count: s.querySelectorAll('[data-solar-choose]').length,
        }
      })
      if (stage === 'chord') {
        // Recompute the centres from the actual camera and raw chart.
        // The default camera in this test is untilted and points north.
        const coverage = await sky.evaluate(
          (s, [unit, ends]) => {
            const view = s.closest('#planner')._routeState().atlas
            const c = s.querySelector('canvas'),
              r = c.getBoundingClientRect()
            const obscured = []
            for (const [i, end] of ends.entries()) {
              const x = r.x + c.clientWidth * 0.5 + (end[0] / unit - view.x) * view.k
              const y = r.y + c.clientHeight * 0.5 + (end[1] / unit - view.y) * view.k
              for (const [u, v] of [
                [0, 0],
                [0, -15],
                [0, 15],
                [15, 0],
                [-15, 0],
              ]) {
                const found = document.elementFromPoint(x + u, y + v)
                if (found !== c) obscured.push(['endpoint', i, x, y, found?.className])
              }
            }
            return obscured
          },
          [KM_UNIT, [stars[0].ways[0], stars[0].ways[34]]],
        )
        res.fail.push(...coverage)
      }
      if (res.fail.length) faults.push([width, height, stage, res.size, res.fail])
      if (stage === 'open') assert.equal(res.count, stars[0].ways.length)
      if ([320, 390, 540, 886, 1024, 1280, 1800].includes(width))
        await snapshot('atlas-' + stage + '-' + width)
      checks++
    }
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      const detail = p.locator('#planner [data-nav=scope][data-id=detail]')
      await detail.click()
      await settled('disc')
      await measure(width, height, 'disc')
      await jump('pair')
      await settled('chord')
      await measure(width, height, 'chord')
      await jump('list')
      await measure(width, height, 'open')
      await jump('close')
      await jump('2')
      await settled('local')
      await measure(width, height, 'local')
      await p.locator('[data-nav=scope][data-id=diagram]').click({ timeout: 4000 })
      await wait(() => !document.querySelector('.atlas-depth'))
      console.log(width, height, checks, faults.length)
    }
    assert.deepEqual(errors, [])
    console.log('summary', checks, JSON.stringify(faults).slice(0, 2200))
    assert.deepEqual(faults, [])
    console.log('PASS atlas overlays', checks)
  },
  {
    gpu: false,
    states: [{ Docked: true }],
    prepare: (p) => p.emulateMedia({ reducedMotion: 'reduce' }),
  },
)
