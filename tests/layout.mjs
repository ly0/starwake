import { game } from './harness.mjs'
import { strict as assert } from 'node:assert'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const sizes = [
  [320, 640],
  [390, 844],
  [768, 1024],
  [900, 680],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
]
const report = process.env.SW_TEST_ARTIFACTS
const capture = (process.env.SW_CAPTURE || '').split(',').filter(Boolean)
const overflow = []
const clipping = []
const counts = {}
let checks = 0

// Use computed scrollports to distinguish deliberate scrolling lists from
// controls lost outside a clipped window.
function inspect() {
  const visible = (n) => n.getClientRects().length && getComputedStyle(n).visibility === 'visible'
  const tag = (n) => n.id || n.className || n.tagName
  const dlg = document.querySelector('#dialog')
  const body = document.querySelector('#content')
  const bad = [],
    cut = []
  const d = dlg.getBoundingClientRect()
  if (d.left < -1 || d.top < -1 || d.right > innerWidth + 1 || d.bottom > innerHeight + 1)
    bad.push('dialog bounds')
  if (body.scrollWidth - body.clientWidth > 2)
    bad.push('content x+' + (body.scrollWidth - body.clientWidth))
  const seen = new Set()
  for (const n of dlg.querySelectorAll('button,input,textarea,select,[tabindex]')) {
    if (!visible(n)) continue
    let r = n.getBoundingClientRect()
    let x0 = r.left,
      x1 = r.right,
      y0 = r.top,
      y1 = r.bottom
    if (n.tagName === 'BUTTON' && n.scrollWidth > n.clientWidth + 2 && n.textContent.trim())
      cut.push('text ' + n.textContent.trim().slice(0, 12) + ' +' + (n.scrollWidth - n.clientWidth))
    for (let a = n.parentElement; a; a = a.parentElement) {
      const b = a.getBoundingClientRect()
      const st = getComputedStyle(a)
      for (const dim of ['x', 'y']) {
        const rule = dim === 'x' ? st.overflowX : st.overflowY
        if (rule === 'auto' || rule === 'scroll') {
          if (dim === 'x') {
            x0 = Math.max(x0, b.left)
            x1 = Math.min(x1, b.right)
          } else {
            y0 = Math.max(y0, b.top)
            y1 = Math.min(y1, b.bottom)
          }
        }
        if (
          (rule === 'hidden' || rule === 'clip') &&
          (dim === 'x'
            ? x1 > x0 && (x0 < b.left - 3 || x1 > b.right + 3)
            : y1 > y0 && (y0 < b.top - 3 || y1 > b.bottom + 3))
        ) {
          const key = tag(a) + '/' + tag(n) + '/' + dim
          if (!seen.has(key)) {
            cut.push(key + ' ' + n.textContent.trim().slice(0, 14))
            seen.add(key)
          }
        }
      }
      if (a === dlg) break
    }
  }
  return { bad, cut: [...new Set(cut)].slice(0, 8), body: body.innerText.length }
}

await game(
  async (pilot) => {
    const { p, wait, snapshot } = await pilot()
    const pages = await p.evaluate(() => [
      ...new Set(
        [...document.querySelectorAll('#pilot,nav [data-page],[data-page=settings],[data-page=wallet]')]
          .map((n) => n.dataset.page)
          .filter((x) => x && x !== 'cockpit'),
      ),
    ])
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      for (const page of pages) {
        await p.evaluate((page) => document.querySelector('[data-page=' + page + ']').click(), page)
        await wait(
          () => document.querySelector('#dialog').open && document.querySelector('.paneTabs button'),
        )
        const tabs = await p
          .locator('.paneTabs button')
          .evaluateAll((nodes) => nodes.map((x) => x.dataset.tab))
        for (const tab of tabs) {
          const id = page + '-' + tab
          await p.evaluate(
            (tab) => document.querySelector('.paneTabs button[data-tab=' + tab + ']').click(),
            tab,
          )
          await p.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
              ),
          )
          if (page === 'market' || page === 'guild' || tab === 'atlas' || tab === 'surface')
            await p.waitForTimeout(150)
          const r = await p.evaluate(inspect)
          if (!r.body || r.bad.length) overflow.push([width, id, r.body, r.bad])
          if (r.cut.length) clipping.push([width, id, r.cut])
          if (report && (capture.includes('' + width) || capture.includes(width + '-' + id)))
            await snapshot('layout-' + width + '-' + id)
          checks++
        }
        counts[page] = tabs.length
        await p.evaluate(() => document.querySelector('#dialog [data-do=close]').click())
      }
    }
    console.log(
      'pages',
      counts,
      'checked',
      checks,
      'overflows',
      overflow.length,
      'potential clipping',
      clipping.length,
    )
    if (report)
      await writeFile(
        join(report, 'layout.json'),
        JSON.stringify({ overflow, clipping, counts }, null, 2),
      )
    console.log(overflow.slice(0, 20))
    assert.ok(checks >= 300)
    assert.deepEqual(overflow, [])
  },
  { gpu: false },
)
