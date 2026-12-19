// Open the local manual from the project root without a game or web server.
import assert from 'node:assert/strict'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit, firefox } from 'playwright'
import { mkdirSync } from 'node:fs'
const name = process.argv[2] || 'chrome'
const folder = process.env.SW_TEST_ARTIFACTS
if (folder) mkdirSync(folder, { recursive: true })
const browser = await { chrome: chromium, firefox, webkit }[name].launch({
  headless: true,
  ...(name === 'chrome' ? { channel: 'chrome' } : {}),
})
const address = pathToFileURL(resolve('docs/helm-140.html')).href
const cuts = ['dock', 'pair', 'ranks', 'sale', 'fit', 'helm', 'arrival', 'orbit']
const frames = ['dock', 'pair', 'ranks', 'sale', 'fit', 'helm', 'arrival', 'flight']
const errors = []
try {
  const p = await browser.newPage({ viewport: { width: 1496, height: 934 } })
  p.setDefaultTimeout(16000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('request', (q) => {
    if (!q.url().startsWith('file:') && !q.url().startsWith('blob:null/')) errors.push(q.url())
  })
  const snap = async (label) => {
    if (folder) await p.screenshot({ path: join(folder, label + '.jpg'), quality: 86, fullPage: true })
  }
  const click = (sel) => p.locator(sel).click()
  const selected = (i) =>
    p.waitForFunction((id) => document.querySelector('[aria-current=true]')?.dataset.chapter === id, cuts[i])
  const frame = (i) =>
    p.waitForFunction((key) => {
      const el = document.getElementById('photo')
      return (
        el.naturalWidth === 1920 &&
        el.complete &&
        el.src.endsWith('-' + key + '.jpg') &&
        !el.parentElement.hidden
      )
    }, frames[i])
  const checkSize = async () => {
    const size = await p.evaluate(() => {
      const b = document.documentElement
      const bad = []
      if (b.scrollWidth > b.clientWidth + 1) bad.push(['page', b.scrollWidth, b.clientWidth])
      for (const el of document.querySelectorAll(
        'button,p,header,aside,time,h1,h2,#tools,.tool,.bar,.caption,.stage,a,nav,small',
      )) {
        if (!el.offsetWidth || !el.offsetHeight) continue
        if (el.scrollWidth > el.clientWidth + 3 || el.scrollHeight > el.clientHeight + 3)
          bad.push([
            el.tagName,
            el.id || el.textContent.slice(0, 18),
            el.scrollWidth,
            el.clientWidth,
            el.scrollHeight,
            el.clientHeight,
          ])
      }
      return bad
    })
    assert.deepEqual(size, [], name + ' ' + p.viewportSize().width + ' px ' + JSON.stringify(size))
  }
  await p.goto(address)
  await p.waitForFunction(
    () => document.querySelector('video').readyState || document.querySelector('video').error,
  )
  await p.waitForFunction(() =>
    [...document.querySelectorAll('#cuts img')].every((i) => i.complete && i.naturalWidth === 1920),
  )
  const available = await p.locator('video').evaluate((m) => !m.error)
  await snap('home')
  await checkSize()
  if (name === 'chrome') assert.ok(available)
  if (available) {
    await click('#start')
    await p.waitForFunction(() => document.querySelector('video').currentTime > 0.3)
    await click('#speed')
    assert.equal(await p.locator('video').evaluate((v) => v.playbackRate), 0.75)
    await click('[data-chapter=sale]')
    await p.waitForFunction(() => {
      const v = document.querySelector('video')
      return !v.seeking && v.currentTime >= 19.9 && v.currentTime < 27
    })
    await selected(3)
    await click('#next')
    await selected(4)
    await click('#back')
    await selected(3)
    await click('#inspect')
  }
  for (const [width, height] of [
    [1496, 934],
    [1280, 720],
    [1024, 780],
    [930, 760],
    [805, 600],
    [740, 396],
    [521, 750],
    [414, 896],
    [375, 812],
    [320, 568],
  ]) {
    await p.setViewportSize({ width, height })
    for (const i of [1, 2, 3, 4, 5, 6, 7, 0]) {
      await click('[data-chapter="' + cuts[i] + '"]')
      await selected(i)
      await frame(i)
      await checkSize()
      if ((width === 1496 && [1, 2, 3, 4, 5, 7].includes(i)) || (width === 375 && i === 5))
        await snap(cuts[i] + '-' + width)
    }
  }
  await p.setViewportSize({ width: 1280, height: 800 })
  await click('[data-chapter=helm]')
  await frame(5)
  await click('#reset')
  assert.equal(
    await p
      .locator('#photo')
      .evaluate((n) => n.getBoundingClientRect().width / n.parentElement.clientWidth)
      .then((x) => Math.round(x)),
    1,
  )
  await click('#plus')
  const pos = () => p.locator('#photo').evaluate((n) => n.style.transform)
  const original = await pos()
  await p.locator('#still').scrollIntoViewIfNeeded()
  const r = await p.locator('#still').boundingBox()
  await p.mouse.move(r.x + 120, r.y + 90)
  await p.mouse.down()
  await p.mouse.move(r.x + 42, r.y + 60, { steps: 4 })
  await p.mouse.up()
  assert.notEqual(await pos(), original)
  if (available) {
    await click('#resume')
    await p.waitForFunction(() => {
      const v = document.querySelector('video')
      return !v.paused && !v.seeking && v.currentTime > 37.6 && v.currentTime < 46
    })
  }
  await p.goto(address + '#ranks')
  await frame(2)
  await p.evaluate(() => document.querySelector('video').dispatchEvent(new Event('error')))
  await click('[data-chapter=orbit]')
  await frame(7)
  assert.ok(await p.locator('#resume').isHidden())
  assert.deepEqual(errors, [])
  console.log(
    'PASS',
    name,
    browser.version(),
    available ? 'media seek and playback' : 'still-only codec fallback',
    '8 chapters × 10 sizes, images, drag, deep link, fallback, no network',
  )
} finally {
  await browser.close()
}
