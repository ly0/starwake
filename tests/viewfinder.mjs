import { game } from './harness.mjs'
import assert from 'node:assert/strict'

const sizes = [
  [320, 568],
  [320, 640],
  [320, 687],
  [375, 667],
  [480, 610],
  [360, 540],
  [568, 320],
  [649, 460],
  [650, 541],
  [740, 360],
  [844, 390],
  [360, 780],
  [390, 844],
  [540, 940],
  [640, 480],
  [760, 900],
  [768, 1024],
  [820, 1100],
  [899, 684],
  [900, 760],
  [930, 610],
  [1024, 768],
  [1060, 810],
  [1120, 680],
  [1180, 800],
  [1200, 800],
  [1280, 720],
  [1439, 900],
  [1440, 900],
  [1441, 820],
  [1512, 982],
  [1536, 864],
  [1600, 720],
  [1610, 955],
  [1699, 860],
  [1700, 870],
  [1728, 1117],
  [1920, 1080],
  [2560, 1440],
]
function scan() {
  const select = (q) => document.querySelector(q)
  const rect = (q) => select(q)?.getBoundingClientRect()
  const hit = (b) => {
    const r = b.getBoundingClientRect()
    if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') return
    const el = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
    if (!b.contains(el))
      return [b.dataset.watch || b.dataset.act, el?.id || el?.className || el?.localName]
  }
  const header = rect('.watch-head')
  const bad = [...document.querySelectorAll('.watch-head button,.viewtools button')]
    .map(hit)
    .filter(Boolean)
  const clashes = []
  for (const q of [
    '#banner',
    '.location',
    '#overview',
    '#services',
    '#mission',
    '#toasts',
    '#locks',
    '.watch-mark i',
    '.watch-mark b',
    '#radio',
  ]) {
    const b = rect(q)
    if (
      b?.width &&
      b.height &&
      b.left < header.right &&
      b.top < header.bottom &&
      header.left < b.right &&
      header.top < b.bottom
    )
      clashes.push(q)
  }
  const small = select('.watch-subject small')
  if (
    small.scrollWidth > small.clientWidth + 1 ||
    small.getBoundingClientRect().right > rect('.watch-subject').right + 1
  )
    bad.push('text')
  return {
    bad,
    clashes,
    header: [header.left, header.top, header.width, header.height].map(Math.round),
  }
}
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1610, 955)
    await click('[data-act=skyScale]')
    await wait(() => document.querySelector('#skywatch').dataset.key === 'b7')
    await p.waitForTimeout(1600)
    const errors = []
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(145)
      const { bad, clashes, header } = await p.evaluate(scan)
      console.log(width, header, JSON.stringify({ bad, clashes }))
      if (bad.length || clashes.length || !header[2]) errors.push(width)
      if ([320, 390, 640, 768, 820, 900, 1024, 1060, 1200, 1280, 1440, 1920].includes(width))
        await snapshot('view-' + width)
    }
    await p.setViewportSize({ width: 390, height: 844 })
    await click('#overview [data-act=collapseList]')
    await click('#rows [data-hop="o34-gate-16"]')
    await click('#subject [data-flyto=locateSky]')
    await wait(() => document.querySelector('#skywatch').dataset.key === 'w34')
    assert.equal(await p.locator('#overview.collapsed').count(), 1)
    await p.waitForTimeout(1800)
    await snapshot('view-thumb')
    await p.setViewportSize({ width: 1610, height: 955 })
    await wait(() => !document.querySelector('#overview').classList.contains('collapsed'))
    await p.keyboard.press('t')
    await wait(() => document.body.classList.contains('tactical'))
    assert.equal(await p.locator('.watch-head').isVisible(), false)
    await p.keyboard.press('t')
    await p.locator('[data-watch=exit]').click()
    assert.equal(await p.evaluate(() => localStorage.swSkyScale), 'false')
    await p.close()
    const moored = await pilot(1450, 900, 0)
    await moored.wait(() => messages.self.docked)
    await moored.p.keyboard.press('Backslash')
    await moored.wait(
      () =>
        document.body.classList.contains('exterior') && !document.querySelector('#skywatch').hidden,
    )
    await moored.p.waitForTimeout(1700)
    await moored.snapshot('view-dock')
    await moored.click('[data-watch=exit]')
    await moored.wait(() => !document.body.classList.contains('exterior'))
    assert.deepEqual(errors, [])
    console.log('PASS sky controls, viewport and exterior restoration')
  },
  { states: [{ Docked: true }] },
)
