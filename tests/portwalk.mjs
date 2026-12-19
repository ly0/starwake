import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
const path = process.env.SW_PORTWALK || pathToFileURL(resolve('docs/portwalk-196.html')).href
const out = process.env.SW_TEST_ARTIFACTS
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1580, height: 980 } })
  const issues = []
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.status() + ' ' + r.url())
  })
  await p.goto(path + '#5/compare')
  await p.waitForSelector('#index button')
  const shot = async (name) => {
    if (!out) return
    await mkdir(out, { recursive: true })
    await p.screenshot({ path: resolve(out, name + '.jpg'), quality: 95 })
  }
  const decode = async () =>
    p.evaluate(async () => {
      const imgs = [...document.images].filter((im) => im.offsetWidth)
      await Promise.all(imgs.map((i) => i.decode()))
      return imgs.length
    })
  assert.equal(await p.locator('#index button').count(), 25)
  assert.equal(await p.locator('#name').textContent(), '白鹿庭医研院')
  assert.equal(await p.locator('#span').textContent(), '64,429 m')
  assert.equal(await decode(), 27)
  await shot('split')
  const ratio = p.locator('#ratio')
  const r = await ratio.boundingBox()
  await p.mouse.move(r.x + r.width * 0.44, r.y + r.height * 0.5)
  await p.mouse.down()
  await p.mouse.move(r.x + r.width * 0.83, r.y + r.height * 0.5, { steps: 6 })
  await p.mouse.up()
  assert(+(await ratio.inputValue()) > 75)
  await p.locator('[data-mode=near]').click()
  const all = new Set()
  for (let i = 0; i < 25; i++) {
    const pick = p.locator('#index button[aria-pressed=true]')
    const k = await pick.getAttribute('value')
    all.add(k)
    for (const mode of ['ship', 'angle', 'near', 'compare']) {
      await p.locator('[data-mode=' + mode + ']').click()
      assert.equal(await decode(), mode === 'compare' ? 27 : 26)
      const img = mode === 'compare' ? '#current' : '#scene'
      const key = (mode === 'compare' ? 'new' : mode) + k + '.webp'
      assert((await p.locator(img).getAttribute('src')).endsWith(key))
    }
    await p.keyboard.press('ArrowRight')
  }
  assert.equal(all.size, 25)
  await p.keyboard.press('1')
  await decode()
  await shot('vista')
  const q = p.locator('#q')
  await q.fill('白鹿庭医研院')
  assert.equal(await p.locator('#index button').count(), 2)
  await q.fill('月面精炼所')
  await q.press('Enter')
  assert.equal(await p.locator('#design').textContent(), '熔炉群')
  await q.fill('')
  let checks = 0
  for (const [width, height] of [
    [1920, 1080],
    [1280, 690],
    [968, 555],
    [768, 1024],
    [590, 620],
    [390, 844],
    [320, 560],
  ]) {
    await p.setViewportSize({ width, height })
    for (const tag of ['near', 'compare', 'angle', 'ship']) {
      await p.locator('[data-mode=' + tag + ']').click()
      await decode()
      const layout = await p.evaluate(() => {
        const area = document.querySelector('section').getBoundingClientRect()
        const controls = document.querySelector('nav').getBoundingClientRect()
        const frame = document.querySelector('#image').getBoundingClientRect()
        return [
          document.documentElement.scrollWidth,
          controls.right <= area.right + 1,
          frame.bottom <= controls.top + 1,
        ]
      })
      assert.deepEqual(layout, [width, true, true])
      if (width === 390 && tag === 'near') await shot('phone')
      checks++
    }
  }
  assert.deepEqual(issues, [])
  console.log(
    'PASS Chrome station atlas',
    all.size * 4,
    'views,',
    checks,
    'layouts, same-name search, selection and drag',
  )
} finally {
  await b.close()
}
