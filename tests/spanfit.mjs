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
    const { p, open, click, snapshot, wait } = await pilot(1520, 970)
    await open('map')
    await p.locator('.route-controls input[type=checkbox]').uncheck()
    await p.fill('.route-find input', '#3999')
    await p.press('.route-find input', 'Enter')
    await click('[data-nav=rulerRoute]')
    await wait(() => document.querySelector('.route-sky')?.dataset.spanKind === 'stars')
    const faults = []
    let count = 0
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      for (const kind of ['stars', 'group', 'fold', 'narrow']) {
        if (kind === 'narrow') await click('[data-span-star="7"]')
        else await click('[data-span-mode=' + kind + ']')
        await wait((k) => {
          const d = document.querySelector('.route-sky')?.dataset
          return k === 'narrow' ? d?.spanIndex === '7' : d?.spanKind === k
        }, kind)
        await p.waitForTimeout(160)
        const [bad, actual] = await p.evaluate(() => {
          const all = (s) =>
            [...document.querySelectorAll(s)].filter((n) => n.getClientRects().length)
          const failures = []
          const caption = (n) => n.className || n.dataset.spanOp || n.tagName
          const [host] = all('.route-sky')
          const box = host.getBoundingClientRect()
          for (const n of all(
            '#content,.route-work,.route-legend,.span-panel,.span-nav,.span-head,.span-panel button,.span-nav footer,.span-modes,.span-value,.span-stat,.span-ports,.span-ports label',
          )) {
            if (n.scrollWidth > n.clientWidth + 2)
              failures.push(['clip', caption(n), n.scrollWidth - n.clientWidth])
          }
          const overlay = all(
            '.sky-tools,.span-nav .span-title,.span-modes,.span-nav footer,.span-value,.watch-scale',
          )
          const points = host.dataset.spanPoints.split(' ').map((t) => t.split(',').map(Number))
          for (const [i, node] of overlay.entries()) {
            const a = node.getBoundingClientRect()
            if (
              a.left < box.left - 1 ||
              a.top < box.top - 1 ||
              a.right > box.right + 1 ||
              a.bottom > box.bottom + 1
            )
              failures.push(['edge', caption(node)])
            for (const next of overlay.slice(i + 1)) {
              const b = next.getBoundingClientRect()
              if (
                Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
                Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
              )
                failures.push(['overlap', caption(node), caption(next)])
            }
            for (const [u, v] of points)
              if (
                u + box.left > a.left - 1 &&
                u + box.left < a.right + 1 &&
                v + box.top > a.top - 1 &&
                v + box.top < a.bottom + 1
              )
                failures.push(['blocked', caption(node), u, v])
          }
          const rail = document.querySelector('.span-panel').getBoundingClientRect()
          if (rail.height < 92) failures.push(['panel', rail.height])
          return [failures, [box.width, box.height, rail.height].map(Math.round)]
        })
        if (bad.length) {
          faults.push({ width, height, actual, kind, bad })
          await snapshot('room-' + width + '-' + kind)
        }
        count++
        if (kind === 'narrow') await click('[data-span-star="0"]')
      }
      console.log(width, height, count, faults.length)
    }
    console.log('faults', JSON.stringify(faults).slice(0, 5000))
    assert.deepEqual(errors, [])
    assert.deepEqual(faults, [])
    console.log('PASS star routes, constellation, planetary gate measurements and controls', count)
  },
  { gpu: false },
)
