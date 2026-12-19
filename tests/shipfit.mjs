import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const sizes = [
  [320, 640],
  [344, 654],
  [371, 707],
  [390, 844],
  [414, 890],
  [504, 752],
  [540, 330],
  [620, 400],
  [720, 632],
  [818, 730],
  [836, 631],
  [862, 634],
  [886, 640],
  [914, 628],
  [1024, 768],
  [1056, 680],
  [1081, 696],
  [1180, 698],
  [1280, 738],
  [1366, 768],
  [1520, 850],
  [1800, 1110],
]
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1500, 920, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    const faults = []
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await p.keyboard.press('m')
    await click('[data-nav=ships]')
    await wait(() => document.querySelector('.route-sky')?.dataset.watchKey === 'me')
    const sky = p.locator('.route-sky')
    let count = 0
    const stage = async (w, h, tag) => {
      await p.waitForTimeout(92)
      const bad = await p.evaluate((tag) => {
        const get = (s) => document.querySelector(s)
        const vis = (n) =>
          n && n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'
        const rect = (n) => n.getBoundingClientRect()
        const fail = []
        for (const css of [
          '#content',
          '.route-legend',
          '.watch-nav .atlas-dock',
          '.watch-nav .atlas-steps',
          '.watch-nav .atlas-choices',
          '.ship-detail',
          '.ship-roster',
          '.ship-main',
          '.route-controls',
          '.run-stat',
          '.ship-run',
          '.ship-passage',
          '.ship-readout',
          '.route-toolbar',
        ]) {
          const n = get(css)
          if (vis(n) && n.scrollWidth > n.clientWidth + 2)
            fail.push(['spill', css, n.scrollWidth, n.clientWidth])
        }
        const b = rect(get('.route-sky'))
        const overlays = [
          '.watch-nav .atlas-steps',
          '.watch-nav .atlas-dock',
          '.chart-address',
          '.sky-tools',
          '.ship-readout',
          '.watch-scale',
        ].filter((s) => vis(get(s)))
        for (const [i, key] of overlays.entries()) {
          const n = rect(get(key))
          if (
            n.left < b.left - 1 ||
            n.top < b.top - 1 ||
            n.right > b.right + 1 ||
            n.bottom > b.bottom + 1
          )
            fail.push(['outside', key, n.left, n.right, b.width])
          for (const other of overlays.slice(i + 1)) {
            const v = rect(get(other)),
              x = Math.min(n.right, v.right) - Math.max(n.left, v.left),
              y = Math.min(n.bottom, v.bottom) - Math.max(n.top, v.top)
            if (x > 2 && y > 2) fail.push(['overlap', key, other, x, y])
          }
        }
        if (!['open', 'liner'].includes(tag)) {
          const s = get('.route-sky')
          const x = b.left + Number(s.dataset.watchX),
            y = b.top + Number(s.dataset.watchY)
          for (const key of overlays) {
            const r = rect(get(key))
            if (r.left - 9 < x && x < r.right + 9 && r.top - 9 < y && y < r.bottom + 9)
              fail.push(['ship', key, x, y])
          }
        }
        return fail
      }, tag)
      if (bad.length) faults.push([w, h, tag, bad])
      if ([320, 390, 540, 886, 1180, 1800].includes(w)) {
        await sky.scrollIntoViewIfNeeded()
        await snapshot('berth-' + tag + '-' + w)
      }
      count++
    }
    for (const [w, h] of sizes) {
      await p.setViewportSize({ width: w, height: h })
      await p.locator('.watch-nav [data-watch-mode=auto]').click()
      await stage(w, h, 'near')
      await click('[data-watch-mode=leg]')
      await stage(w, h, 'leg')
      await click('[data-ship-action=list]')
      await stage(w, h, 'open')
      await click('.watch-nav [data-ship-code=T0003]')
      await wait(() => document.querySelector('.route-sky')?.dataset.watchKey === 'T0003')
      await stage(w, h, 'liner')
      await click('[data-ship-action=self]')
      await wait(() => document.querySelector('.route-sky')?.dataset.watchKey === 'me')
      console.log(w, h, count, faults.length)
    }
    console.log('failures', faults.length, JSON.stringify(faults).slice(0, 4200))
    assert.deepEqual(errors, [])
    assert.deepEqual(faults, [])
    console.log('PASS watch controls and labels', count)
  },
  { states: [{ Sector: 0, Orbit: 0 }], gpu: false },
)
