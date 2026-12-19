import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

// A low-sec XL berth with an independent rack. Every control must remain
// reachable when the widest row has eight slots, including empty slots.
const profile = await chartworld('citadelapron')
const sizes = [
  [1920, 1080], [1680, 1050], [1600, 1000], [1440, 900],
  [1391, 1080], [1366, 768], [1280, 720], [1231, 800],
  [1230, 900], [1199, 810], [1161, 850], [1160, 720],
  [899, 720], [680, 540], [661, 600], [660, 600], [601, 600], [390, 844], [320, 568],
  [1060, 736], [1024, 768], [960, 720], [900, 610], [900, 900],
]

function inspect() {
  const rect = (selector) => document.querySelector(selector).getBoundingClientRect()
  const vitals = rect('.vitals')
  const failed = []
  if (innerWidth >= 900 && (vitals.left < rect('#radio').right || vitals.right > rect('#overview').left))
    failed.push('side panels')
  const indicator = rect('#shore-link button')
  if (!indicator.width || indicator.x < 0 || indicator.right > innerWidth || indicator.y < 0 ||
      indicator.bottom > rect('.vitals .speed').top)
    failed.push('link position')
  const tooltip = rect('#shore-link aside')
  if (tooltip.x < 0 || tooltip.right > innerWidth || tooltip.y < -1)
    failed.push('link tooltip')
  const camera = rect('.viewtools')
  const safety = rect('#safety-button')
  if (Math.min(camera.bottom, safety.bottom) > Math.max(camera.top, safety.top) &&
      Math.min(camera.right, safety.right) > Math.max(camera.left, safety.left))
    failed.push('camera and safety overlap')
  const list = document.querySelectorAll(
    '#shore-link button, .vitals .stats, #safety-button, #dc-open, #drive-tab, .viewtools button, #radio .tabs button, #modules button',
  )
  for (const el of list) {
    if (!el.checkVisibility() || getComputedStyle(el).pointerEvents === 'none') continue
    const b = el.getBoundingClientRect()
    if (!b.width || !b.height) continue
    const x = b.x + b.width / 2
    const y = b.y + b.height / 2
    const row = el.closest('.fc-strip')?.getBoundingClientRect()
    if (row && (x < row.left || x > row.right) && innerWidth < 1160) continue
    if (!el.contains(document.elementFromPoint(x, y)))
      failed.push(el.id || el.dataset.act || el.dataset.flight || el.className)
  }
  return {
    failed,
    widths: [...document.querySelectorAll('.fc-strip')].map((el) => [
      el.childElementCount, el.clientWidth, el.scrollWidth,
    ]),
  }
}

await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    await wait(() =>
      messages.self?.class === 199 && !messages.self.docked &&
      document.querySelector('#modules.independent .fc-strip') &&
      document.querySelector('#shore-link:not([hidden]) button') &&
      document.querySelector('#drive-tab:not([hidden])'),
    )
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height })
      await p.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
      const { failed, widths } = await p.evaluate(inspect)
      const label = width + 'x' + height
      assert.deepEqual(failed, [], label + ' ' + failed.join(', '))
      assert.ok(widths.some(([count]) => count === 8), JSON.stringify(widths))
      if (width >= 1160)
        assert.ok(widths.every(([, w, total]) => w + 1 >= total), label + ' ' + JSON.stringify(widths))
      if (width === 1600) {
        await snapshot('fitted-hud')
        await click('#drive-tab')
        await wait(() => document.querySelector('#drive-console:not([hidden])'))
        await p.keyboard.press('Escape')
        await wait(() => !!document.querySelector('#drive-console[hidden]'))
      }
    }
    const rack = p.locator('.fc-strip').filter({ has: p.locator(':scope > :nth-child(8)') }).first()
    const positions = () => p.evaluate(() =>
      [...document.querySelectorAll('.fc-strip')].map((el) => el.scrollLeft),
    )
    assert.deepEqual(await positions(), [0, 0, 0])
    await rack.hover({ timeout: 4000 })
    await p.mouse.wheel(0, 450)
    await wait(() => [...document.querySelectorAll('.fc-strip')].some((row) =>
      row.scrollLeft > 0 && row.scrollLeft + row.clientWidth >= row.scrollWidth - 1,
    ))
    const lastVisible = await rack.evaluate((row) => {
      const last = row.lastElementChild
      const box = last.getBoundingClientRect()
      return last.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
    })
    assert.ok(lastVisible)
    assert.equal((await positions()).filter((x) => x > 0).length, 1)
    await p.mouse.wheel(0, -450)
    await wait(() => [...document.querySelectorAll('.fc-strip')].every((row) => row.scrollLeft === 0))
    assert.deepEqual(errors, [])
    console.log('PASS fitted titan,', sizes.length, 'window sizes, throttle, camera tools and independent rack scrolling')
  },
  { ...profile, gpu: false },
)
