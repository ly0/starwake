// Exercise the offline example directly from disk. The real transactions are tested in tests/loyalty*.mjs.
import { chromium, firefox, webkit } from 'playwright'
import { readFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const file = new URL('./loyalty-140.html', import.meta.url).href
const catalog = JSON.parse(readFileSync(new URL('../internal/sim/catalog.json', import.meta.url)))
const items = catalog.hardware.flatMap((g, i) => (g?.corp ? [i] : []))
const engine = process.argv[2] || 'chrome'
const browser = await { chrome: chromium, webkit, firefox }[engine].launch({
  headless: true,
  ...(engine === 'chrome' ? { channel: 'chrome' } : {}),
})
const sizes = [
  [1512, 945],
  [1920, 1080],
  [1280, 720],
  [1112, 834],
  [1024, 768],
  [912, 500],
  [834, 1194],
  [768, 1000],
  [650, 830],
  [390, 844],
  [360, 760],
  [320, 568],
]
const steps = [
  'start',
  'mission',
  'mine',
  'delivered',
  'reward',
  'trained',
  'fit',
  'depart',
  'orders',
  'resale',
  'market',
  'pending',
  'collected',
]
const errors = []
const out = process.env.SW_TEST_ARTIFACTS
try {
  if (out) mkdirSync(out, { recursive: true })
  const p = await browser.newPage({ viewport: { width: 1512, height: 945 } })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (r) => {
    if (!r.url().startsWith('file:')) errors.push(r.url())
  })
  p.on('requestfailed', (r) => errors.push(r.url()))
  p.setDefaultTimeout(12000)
  const shot = async (label) => {
    if (out)
      await p.screenshot({ path: join(out, label + '.jpg'), type: 'jpeg', quality: 87, fullPage: true })
  }
  const click = (sel) => p.locator(sel).click()
  const ready = async (key) => {
    await p.waitForFunction(
      (k) =>
        document.querySelector('#steps [aria-current=true]')?.dataset.key === k &&
        document.getElementById('shot')?.naturalWidth >= 1512,
      key,
    )
    await p.locator('#shot').evaluate((img) => img.decode())
  }
  const layout = async (k) => {
    await ready(k)
    const bad = await p.evaluate(() => {
      const b = []
      if (document.documentElement.scrollWidth > innerWidth + 1) b.push('page')
      document
        .querySelectorAll(
          '.band, button, #stats div, header, footer, .case, #text, #index, .view, #desk, #desk label, aside, .strip, output, #steps span',
        )
        .forEach((el) => {
          if (!el.getClientRects().length) return
          const r = el.getBoundingClientRect()
          if (
            r.left < -0.5 ||
            r.right > innerWidth + 0.5 ||
            el.scrollWidth > el.clientWidth + 1 ||
            el.scrollHeight > el.clientHeight + 1
          )
            b.push([
              el.id || el.className,
              Math.round(r.x),
              Math.round(r.width),
              el.textContent.trim().slice(0, 14),
            ])
        })
      return b
    })
    assert.deepEqual(bad, [], JSON.stringify([p.viewportSize(), k, bad]))
  }
  await p.goto(file + '#fit')
  await ready('fit')
  assert.ok((await p.locator('#stats').innerText()).includes('1,515 t'))
  await click('#open')
  await click('#zoom')
  assert.ok(await p.locator('#surface.zoom img').isVisible())
  await p.keyboard.press('Escape')
  await p.locator('#pop').waitFor({ state: 'hidden' })
  await p.keyboard.press('ArrowRight')
  await ready('depart')
  await click('#next')
  await ready('start')
  await p.goBack()
  await ready('depart')
  await click('#quote')
  await ready('orders')
  const rate = () => p.locator('#rate').innerText()
  assert.match(await rate(), /30\.00 CR/)
  const actual = await p
    .locator('#gear option')
    .evaluateAll((options) =>
      options.map((e) => [
        Number(e.value),
        e.textContent.trim(),
        Number(e.dataset.cost),
        Number(e.dataset.lp),
        e.dataset.name,
        e.dataset.skill,
      ]),
    )
  assert.deepEqual(
    actual,
    items.map((i) => {
      const g = catalog.hardware[i],
        [skill, level] = g.requires
      return [
        i,
        g.name,
        g.cost,
        g.lp,
        catalog.workshops[g.corp - 1].name,
        catalog.skills[skill].name + ' ' + ['', 'I', 'II', 'III', 'IV', 'V'][level],
      ]
    }),
  )
  for (const i of items.slice(1).concat(items[0])) {
    const g = catalog.hardware[i]
    await p.locator('#gear').selectOption('' + i)
    assert.match(await rate(), /—/)
    for (const x of [-1, 0, 1]) {
      await p.fill('#ask', '' + (g.cost + x * g.lp))
      assert.ok((await rate()).endsWith(x.toFixed(2) + ' CR / LP'), await rate())
    }
  }
  await p.fill('#ask', '0')
  assert.match(await rate(), /—/)
  await click('#example')
  await click('#next')
  await ready('resale')
  assert.match(await rate(), /23\.75/)
  await p.fill('#bid', '')
  assert.match(await rate(), /—/)
  await p.fill('#bid', '15480')
  assert.match(await rate(), /-2\.00/)
  await click('#example')
  assert.match(await rate(), /23\.75/)
  await click('#next')
  assert.ok(await p.locator('#desk').isHidden())
  await click('#next')
  await ready('pending')
  assert.match(await p.locator('#stats').innerText(), /49,200 CR/)
  await click('#next')
  await ready('collected')
  assert.match(await p.locator('#stats').innerText(), /68,800 CR/)
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    await click('#earn')
    for (const k of steps) {
      if (k === 'orders') await click('#quote')
      await p.locator(`#steps button[data-key="${k}"]`).evaluate((el) => el.click())
      await layout(k)
      if ([1512, 1024, 390, 320].includes(width) && ['mine', 'orders', 'pending'].includes(k))
        await shot(width + '-' + k)
    }
  }
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true })
  mobile.on('pageerror', (e) => errors.push(e.message))
  await mobile.goto(file + '#orders')
  await mobile.locator('#next').tap()
  await mobile.locator('[aria-current=true][data-key="resale"]').waitFor()
  await mobile.locator('#open').tap()
  await mobile.locator('#zoom').tap()
  await mobile.locator('#close').tap()
  await mobile.locator('#pop').waitFor({ state: 'hidden' })
  await mobile.reload()
  await mobile.locator('[aria-current=true][data-key="resale"]').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'PASS',
    engine,
    browser.version(),
    steps.length * sizes.length,
    'views, 16 live catalog entries, per-LP arithmetic, touch zoom, navigation and reload on file URL',
  )
} finally {
  await browser.close()
}
