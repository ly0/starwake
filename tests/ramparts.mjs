import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'
import { yardAxes } from '../web/yardaxes.js'

const publicURL = process.env.SW_RAMPARTS
const out = process.env.SW_TEST_ARTIFACTS
const origin = 'http://models.invalid'
const entry = publicURL || origin + '/docs/berth-197.html'
const root = resolve('.')
const b = await chromium.launch({ channel: 'chrome' })
try {
  const p = await b.newPage({ viewport: { width: 1536, height: 940 } })
  const errors = []
  if (!publicURL)
    await p.route(origin + '/**', async (route) => {
      const key = new URL(route.request().url()).pathname
      const file = resolve(root, '.' + key)
      assert(file.startsWith(root + sep) && /^\/(web|docs)\//.test(key))
      await route.fulfill({ path: file })
    })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  const shot = async (name) => {
    if (!out) return
    await mkdir(out, { recursive: true })
    await p.screenshot({ path: resolve(out, 'yard-' + name + '.jpg'), quality: 93 })
  }
  const ready = async (id) => {
    await p.waitForFunction(
      (id) => {
        const c = document.getElementById('view')
        const note = document.getElementById('notice')?.textContent
        return (
          (c && !c.hidden && +c.dataset.model === id && c.dataset.parts) || note?.includes('实机截图')
        )
      },
      id,
      { timeout: 45000 },
    )
    assert.equal(await p.locator('#notice').textContent(), '')
    assert.equal(
      await p.locator('#span').textContent(),
      Math.round(yardAxes[id].span).toLocaleString('en-US') + ' m',
    )
    assert((await p.locator('#link').getAttribute('href')).includes('/' + id + '/port/'))
    assert.equal(await p.locator('#list button[aria-pressed=true]').count(), 1)
  }
  const layout = async () => {
    const result = await p.evaluate(() => {
      const q = (key) => document.querySelector(key).getBoundingClientRect()
      const visible = [
        '#field',
        '#console',
        '#stage',
        '.bar',
        'footer',
        '#list',
        '#filters',
        '#hatches',
        '#run',
      ].filter((i) => q(i).width)
      const gl = document.getElementById('view').getContext('webgl2')
      return {
        width: document.documentElement.scrollWidth <= innerWidth + 1,
        overlap:
          visible.every((key) => q(key).left >= -1 && q(key).right <= innerWidth + 1) &&
          q('#console').top >= q('#field').bottom - 1 &&
          q('#field').top >= q('.bar').bottom - 1,
        gpu: !!gl && !gl.isContextLost() && !gl.getError(),
        height: q('#field').height > 102,
      }
    })
    assert.deepEqual(
      result,
      { width: true, overlap: true, gpu: true, height: true },
      JSON.stringify([p.viewportSize(), result]),
    )
  }
  await p.goto(entry + '#5334/orbit')
  await ready(5334)
  await layout()
  await shot('circulation')
  const face = p.locator('#view')
  await face.dblclick()
  await p.waitForFunction(() => parseFloat(document.getElementById('distance').innerText) > 3)
  const canvas = await face.boundingBox()
  await p.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
  for (let i = 0; i < 4; i++) await p.mouse.dblclick(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2)
  await p.waitForFunction(() => parseFloat(document.getElementById('distance').innerText) >= 140)
  await shot('wall')
  await p.locator('#reset').click()
  assert(parseFloat(await p.locator('#distance').innerText()) < 2)
  assert.equal(await p.locator('#list button').count(), 14)
  const key = async (id) => p.locator('#' + id).click()
  const mode = async (name) => p.locator('[data-mode=' + name + ']').click()
  await key('in')
  const zoom = () => p.locator('#distance').innerText()
  const first = await zoom()
  await key('out')
  assert.notEqual(await zoom(), first)
  const angle = () => p.locator('#angle').innerText()
  const before = await angle()
  const r = await p.locator('#view').boundingBox()
  await p.mouse.move(r.x + r.width * 0.35, r.y + r.height * 0.38)
  await p.mouse.down()
  await p.mouse.move(r.x + r.width * 0.67, r.y + r.height * 0.53, { steps: 6 })
  await p.mouse.up()
  await p.waitForFunction((before) => document.querySelector('#angle').innerText !== before, before)
  await key('reset')
  assert.equal(await angle(), before)
  await key('turn')
  await p.waitForFunction((before) => document.querySelector('#angle').innerText !== before, before)
  await key('hold')
  assert.equal(await p.locator('#turn').getAttribute('aria-pressed'), 'false')
  await key('sun')
  assert.equal(await p.locator('#sun').innerText(), '侧光')
  await mode('split')
  await p.locator('#legacy').evaluate((im) => im.decode())
  const area = await p.locator('#ratio').boundingBox()
  await p.mouse.click(area.x + area.width * 0.78, area.y + area.height / 2)
  assert(+(await p.locator('#ratio').inputValue()) > 68)
  await shot('compare')
  for (const [j, count] of [14, 9, 3, 2, 14].entries()) {
    await p
      .locator('#filters button')
      .nth(j % 4)
      .click()
    assert.equal(await p.locator('#list button:visible').count(), count)
  }
  let ports = 0
  const pick = (id) => p.locator('#list button[value="' + id + '"]').click()
  for (let id = 5332; id <= 5345; id++) {
    await pick(id)
    await mode('orbit')
    await ready(id)
    await mode('ports')
    const buttons = p.locator('#hatches button')
    const count = await buttons.count()
    assert.equal(+(await p.locator('#gates').innerText()), count)
    for (let i = 0; i < count; i++) {
      await buttons.nth(i).click()
      assert.equal(await p.locator('#stage').getAttribute('data-port'), String(i + 1))
      assert(p.url().endsWith('#' + id + '/ports/' + (i + 1)))
      assert(parseFloat(await zoom()) > 3)
      if (!i && [5334, 5342].includes(id)) await shot('port' + id)
      ports++
    }
    await mode('split')
    await p.evaluate(async () =>
      Promise.all(
        ['legacy', 'model'].map(async (key) => {
          const img = document.getElementById(key)
          await img.decode()
          if (img.naturalWidth !== 1280) throw Error('Invalid plate')
        }),
      ),
    )
  }
  assert.equal(ports, 64)
  await pick(5340)
  await mode('ports')
  await ready(5340)
  const sizes = [
    [1920, 1080],
    [1366, 768],
    [1024, 768],
    [816, 660],
    [781, 620],
    [667, 375],
    [430, 932],
    [390, 844],
    [360, 640],
    [320, 568],
  ]
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    for (const name of ['orbit', 'ports', 'split']) {
      await mode(name)
      await layout()
      if (width === 390 && name === 'ports') await shot('small')
    }
  }
  await p.setViewportSize({ width: 1380, height: 812 })
  await p.keyboard.press('1')
  await ready(5340)
  await p.keyboard.press('ArrowRight')
  await ready(5341)
  await p.evaluate(() => {
    for (const id of [5334, 5343, 5335, 5336, 5332, 5344, 5338]) {
      document.querySelector('#list button[value="' + id + '"]').click()
    }
  })
  await ready(5338)
  assert.deepEqual(errors, [])
  console.log(
    'PASS orbital workshop in Chrome',
    14,
    'designs',
    ports,
    'entrances',
    sizes.length * 3,
    'layouts, camera, filters, rapid switching and comparisons',
  )
} finally {
  await b.close()
}
