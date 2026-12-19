// Verify transient overlay placement with the real local UI rendered.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const flat = process.argv.includes('--flat')
const prefix = flat ? 'hud-map-' : 'hud-'
const defects = []
await game(
  async (pilot, errors) => {
    for (const [i, label] of ['track', 'bay', 'moon', 'door'].entries()) {
      const { p, wait, snapshot } = await pilot(1690, 951, i)
      const pos = p.locator('#near-route'),
        preview = p.locator('#near-passage')
      p.on('pageerror', (e) => console.error(e.stack))
      await pos.waitFor({ state: 'visible' })
      await p.waitForTimeout(400)
      const audit = async (w, h, chart) => {
        const key = label + '-' + w + (chart ? '-plot' : '')
        const result = await p.evaluate((chart) => {
          const rect = (q) => document.querySelector(q)?.getBoundingClientRect()
          const collide = (a, b) =>
            b &&
            b.width > 0 &&
            b.height > 0 &&
            a.width > 0 &&
            a.height > 0 &&
            a.right > b.left + 1 &&
            a.left < b.right - 1 &&
            a.bottom > b.top + 1 &&
            a.top < b.bottom - 1
          const docking = innerWidth <= 649 && document.body.classList.contains('moored')
          const target = chart ? '#near-passage' : docking ? '#services .bay-route' : '#near-route'
          const keys = [
            '#mission',
            '#overview',
            '#locks',
            '#services',
            '#bearing',
            '.where',
            '#sky-index',
            '#skywatch',
          ]
          const r = rect(target)
          const hits = keys.filter((k) => !(docking && k === '#services') && collide(r, rect(k)))
          if (docking) {
            const nr = document.querySelector('#near-route')
            const berth = document.querySelector(target)
            if (
              nr.getClientRects().length > 0 ||
              nr.dataset.way !== berth.dataset.way ||
              nr.querySelector('b').textContent !== berth.querySelector('small').textContent
            )
              hits.push('bay-distance')
            if (
              document.body.classList.contains('tactical') &&
              getComputedStyle(document.querySelector('#markers')).visibility !== 'hidden'
            )
              hits.push('targets')
          }
          const n = document.querySelector(target)
          if (r.width <= 0 || r.left < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight - 5)
            hits.push('off-screen')
          if (n.scrollWidth > n.clientWidth + 1) hits.push('overflow')
          if (
            !chart &&
            !n.contains(document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2))
          )
            hits.push('obscured')
          return {
            ranges: [target, ...keys].map((k) => [
              k,
              ...['left', 'top', 'right', 'bottom'].map((d) => Math.round(rect(k)?.[d] || 0)),
            ]),
            hits,
          }
        }, chart)
        if (result.hits.length) {
          defects.push(key + ' ' + result.hits.join(','))
          console.log(
            'overlap',
            key,
            JSON.stringify(result.ranges.filter(([id], i) => i === 0 || result.hits.includes(id))),
          )
        }
        if (result.hits.length || [1690, 390, 900, 320].includes(w)) await snapshot(prefix + key)
      }
      if (i === 0) {
        for (const id of ['g1', 'port', 'beacon', 't1']) {
          await p.locator('#rows [data-select="' + id + '"]').click({ modifiers: ['Control'] })
        }
        await wait(() => document.querySelectorAll('#locks [data-locked]').length === 4)
      }
      for (const [width, height] of [
        [1690, 951],
        [1430, 887],
        [1240, 740],
        [1120, 672],
        [990, 706],
        [900, 602],
        [856, 391],
        [722, 407],
        [650, 535],
        [490, 812],
        [390, 844],
        [320, 580],
      ]) {
        await p.setViewportSize({ width, height })
        await p.waitForTimeout(124)
        await audit(width, height, false)
        if (width >= 650 && height >= 398) {
          await pos.hover({ timeout: 2300 })
          await preview.waitFor({ state: 'visible', timeout: 1700 })
          await audit(width, height, true)
          await p.mouse.move(26, 80)
          await preview.waitFor({ state: 'hidden', timeout: 900 })
        }
      }
      await p.close()
    }
    assert.deepEqual(errors, [])
    assert.deepEqual(defects, [])
    console.log('PASS active locks, docked ports, moon port, reception and hover chart placement')
  },
  {
    states: [
      { Sector: 0 },
      { Sector: 0, Docked: true },
      { Sector: 0, Orbit: 18, Docked: true },
      { Sector: 16, Orbit: 28 },
    ],
    gpu: !flat,
  },
)
