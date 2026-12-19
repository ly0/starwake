// Audit the portable guide as a local file in Chrome, without a server
// or accounts. Record projection calls independently of the UI text.
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
import { stationRadii, serviceBay } from '../web/stationgauge.js'
import { stationFit } from '../web/stationfit.js'
import { vehicleSpec } from '../web/capspec.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const doc = pathToFileURL(resolve('docs/terminal-170.html')).href
const browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width: 1520, height: 980 } })
  const errors = [],
    external = []
  await page.route(/^https?:/, (req) => {
    external.push(req.request().url())
    return req.abort()
  })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 134))
  })
  await page.addInitScript(() => {
    const layer = CanvasRenderingContext2D.prototype
    const record = (window.chartTrace = { images: [], words: [] })
    for (const name of ['clearRect', 'drawImage', 'fillText']) {
      const original = layer[name]
      layer[name] = function (...args) {
        if (this.canvas.id === 'image') {
          if (name === 'clearRect') {
            record.images = []
            record.words = []
          }
          if (name === 'drawImage') record.images.push([args[0].src.split('/').at(-1), ...args.slice(1)])
          if (name === 'fillText') {
            const [text, x, y] = args,
              w = this.measureText(text).width
            const a = x - (this.textAlign === 'center' ? w / 2 : this.textAlign === 'right' ? w : 0)
            record.words.push([text, a, y, w])
          }
        }
        return original.apply(this, args)
      }
    }
  })
  const visible = async () =>
    page.waitForFunction(
      () => {
        const hint = document.querySelector('#hint')?.textContent
        return hint && !hint.includes('读取') && window.chartTrace.images.length >= 2
      },
      null,
      { timeout: 6500 },
    )
  const show = async (selector) => {
    await page.locator(selector).click()
    await visible()
  }
  const label = (selector) => page.locator(selector).textContent()
  const move = async (n) =>
    page.locator('#time').evaluate((e, t) => {
      e.value = t
      e.dispatchEvent(new Event('input'))
    }, String(n))
  const pick = async (where, q) => {
    await page.locator(where).click()
    await page.locator('#needle').fill(q)
    assert.equal(await page.locator('#choices button').count(), 1, q)
    await page.locator('#needle').press('Enter')
    assert.equal(await page.locator('#picker').isVisible(), false, 'picker remained open for ' + q)
    await visible()
  }
  const snap = async (file) => {
    if (!process.env.SW_TEST_ARTIFACTS) return
    const dir = resolve(process.env.SW_TEST_ARTIFACTS)
    await mkdir(dir, { recursive: true })
    await page.screenshot({ path: resolve(dir, file + '.jpg'), type: 'jpeg', quality: 95 })
  }
  await page.goto(doc)
  await visible()
  assert.equal(await label('#name'), '白鹿径 · 白鹿庭医研院')
  assert.match(await label('#series'), /XD-53.*远征无畏舰/)
  assert.match(await label('#caption'), /16\.39 倍/)
  assert.match(
    await label('#lines'),
    /65,072 m.*3,970 m.*2,038 m × 1,881 m.*4,084 m.*6,400 m.*8,200 m.*1,158 m.*2,058 m/,
  )
  const { ports, ships, facilities, readings } = await page.evaluate(() => {
    const { ports, ships, models, berths } = window.terminalDirectory
    return {
      ports: ports.length,
      ships: ships.length,
      facilities: berths.length,
      readings: models.map((o) => o.radius),
    }
  })
  assert.deepEqual([ports, ships, facilities], [15206, 215, 8])
  assert.deepEqual(readings, stationRadii)
  const measured = await page.evaluate(() => window.terminalDirectory.ships)
  for (const h of measured) {
    const actual = stationFit(vehicleSpec(catalog, h.i), h.i)
    for (const key of ['length', 'beam', 'height', 'span', 'fits', 'side', 'end'])
      assert.equal(h[key], actual[key], h.code + ' ' + key)
    assert(h.beam > 0 && h.height > 0)
  }
  await snap('01-home')
  const dimensions = await page.evaluate(() => {
    const { groups, yards } = window.terminalDirectory
    return [
      groups.length,
      groups.reduce((sum, g) => sum + g.count, 0),
      yards.length,
      yards.filter((v) => v.signature !== v.radius).length,
    ]
  })
  assert.deepEqual(dimensions, [41, 414, 14, 11])
  assert.equal(await page.locator('#families tr').count(), 10)
  assert.match(await page.locator('#families [aria-current]').innerText(), /无畏舰.*远征型/)
  assert.match(
    await page.locator('#families [aria-current]').textContent(),
    /3,115 – 4,168 m.*1,613 – 1,700 m/,
  )
  await page.locator('#registry').evaluate((e) => e.scrollIntoView())
  await snap('07-vessels')
  await page.locator('#bases summary').click()
  await page.locator('#bases').evaluate((e) => e.scrollIntoView())
  assert.equal(await page.locator('#works tr').count(), 14)
  assert.match(await page.locator('#works tr').last().textContent(), /45,000 m.*100,000 m.*不可停/)
  await snap('08-bases')
  await page.selectOption('#which', 'all')
  assert.equal(await page.locator('#families tr').count(), 41)
  await page.selectOption('#where', '10')
  await page.selectOption('#which', 'permitted')
  assert.match(await label('#summary'), /171 个/)
  assert.equal(await page.locator('#families tr').filter({ hasText: '工业旗舰' }).count(), 1)
  await page.selectOption('#where', '7')
  await page.selectOption('#which', 'out')
  assert.match(await label('#summary'), /34 个/)
  await page.selectOption('#where', '8')
  assert.match(await label('#summary'), /14 个/)
  await page.selectOption('#where', '0')
  assert(await page.locator('#none').isVisible())
  await page.selectOption('#which', 'blocked')
  assert.match(await label('#summary'), /14 个/)
  await page.locator('#families button').last().click()
  await visible()
  assert.match(await label('#series'), /泰坦/)
  await page.selectOption('#which', 'all')
  await show('#reset')
  await show('#show')
  assert.equal(await label('#play'), '演示')
  await move(520)
  await snap('02-inbound')
  await move(1000)
  assert.equal(await label('#location'), '停稳')
  const probes = async (selector, rate, index = 166) => {
    const [p, v] = await page.evaluate(() => window.chartTrace.images)
    assert(p[0].startsWith('p5') && p[0].endsWith('.webp'), p[0])
    assert(v[0].startsWith('v' + index))
    const a = measured[index]
    const k = p[3] / (selector === 'scale' ? stationRadii[5] * 2 * 1.04 : 10000)
    assert(Math.abs(v[3] / k - a.span * 1.068) < 1e-5)
    const lip = p[1] + p[3] * (selector === 'cut' ? 0.09 : 0.5)
    const offset = (v[1] + v[3] / 2 - lip) / k
    if (selector === 'face') assert(Math.abs(offset) < 1e-5)
    if (selector === 'cut') {
      const start = -a.span / 2 - 580 - serviceBay.lead
      const dock = a.low ? -a.span / 2 - serviceBay.margin : serviceBay.depth / 2
      const x = start + (dock - start) * rate * rate * (3 - 2 * rate)
      assert(Math.abs(offset - x) < 1e-5, JSON.stringify({ index, rate, offset, x }))
    }
  }
  await probes('cut', 1)
  await show('#face')
  await probes('face', 1)
  await snap('03-facing')
  await show('#quick button:nth-child(4)')
  assert.match(await label('#reason'), /XL 城塞.*3,678 m/)
  await show('#cut')
  await move(1000)
  await probes('cut', 1, measured.find((h) => h.code === 'TT-11').i)
  assert.equal(await label('#location'), '门外止步')
  await snap('04-no-entry')
  const rules = async (a) => {
    const row = await page.locator('#matrix em').allTextContents()
    assert.equal(row.map((t) => ({ 不可停: 0, 可停靠: 1, 仅出港: 2 })[t]).join(''), a)
  }
  await rules('0000100200')
  await show('#reset')
  await rules('0101102100')
  await pick('#ports', '#17 白鹿庭医研院')
  assert.match(await label('#name'), /药师/)
  assert.match(await label('#reason'), /高安/)
  assert.match(await label('#lines'), /49,229 m/)
  assert.match(await label('#rule'), /^通过净空检查/)
  assert.equal(
    await page.locator('#portal').getAttribute('href'),
    'http://127.0.0.1:8791/showroom.html?scale=1#XD-53/NPC-17-0/ship/0/0/home',
  )
  await snap('05-highsec')
  await pick('#vessels', 'FT-11')
  assert.match(await label('#allowed'), /^符合/)
  await rules('1111111111')
  await pick('#ports', '白鹿庭医研院 #1')
  await pick('#vessels', 'CI-11')
  await rules('0101102101')
  await pick('#vessels', 'SP-01')
  await rules('1111111111')
  await pick('#vessels', 'SC-11')
  await rules('0000100200')
  await page.click('#ports')
  await page.fill('#needle', '白鹿庭医研院')
  assert.match(await label('#count'), /^256 个匹配/)
  await page.fill('#needle', '不应存在的港口')
  assert.equal(await page.locator('#choices button').count(), 0)
  await page.keyboard.press('Escape')
  if (await page.locator('#picker').isVisible()) {
    // Chrome may consume the first Escape to clear a type=search value.
    assert.equal(await page.inputValue('#needle'), '')
    await page.keyboard.press('Escape')
  }
  await page.locator('#picker').waitFor({ state: 'hidden', timeout: 2500 })
  await show('#reset')

  const windows = [
    [320, 640],
    [360, 760],
    [390, 844],
    [490, 790],
    [491, 820],
    [568, 320],
    [720, 390],
    [820, 490],
    [821, 496],
    [960, 696],
    [1060, 760],
    [1176, 920],
    [1280, 720],
    [1520, 980],
    [1920, 1080],
    [2520, 1080],
  ]
  let checks = 0
  const problems = []
  for (const [width, height] of windows) {
    console.log('View', width, height)
    await page.setViewportSize({ width, height })
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    )
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll('.sheet, .sheet td, .sheet th')]
        .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
        .map((e) => [e.tagName, e.scrollWidth, e.clientWidth, e.textContent.slice(0, 18)]),
    )
    if (clipped.length) problems.push([width, clipped.slice(0, 3)])
    for (const index of [166, measured.find((v) => v.code === 'TT-11').i, 214]) {
      const quick = index === 166 ? 1 : index === 214 ? 5 : 4
      await show('#quick button:nth-child(' + quick + ')')
      for (const view of ['scale', 'cut', 'face']) {
        await show('#' + view)
        const portal = await page.locator('#portal').getAttribute('href')
        assert.equal(
          portal,
          'http://127.0.0.1:8791/showroom.html?scale=' +
            (view === 'scale' ? '1' : view) +
            '#' +
            measured[index].code +
            '/NPC/ship/0/0/home',
        )
        const steps = view === 'cut' ? [0, 0.25, 0.5, 0.75, 1] : [0]
        for (const u of steps) {
          await move(u * 1000)
          await probes(view, u, index)
          const issue = await page.evaluate(() => {
            const im = document.querySelector('#image'),
              w = im.clientWidth,
              h = im.clientHeight
            const notes = []
            if (document.body.scrollWidth > innerWidth + 1)
              notes.push(['body', document.body.scrollWidth, innerWidth])
            const rows = window.chartTrace.words
            for (const [i, [text, x, y, wide]] of rows.entries()) {
              if (x < -1 || x + wide > w + 1 || y < 6 || y > h - 6)
                notes.push(['clip', text, x, y, wide, w, h])
              for (const [other, a, b, span] of rows.slice(i + 1))
                if (Math.abs(y - b) < 12 && a < x + wide && x < a + span)
                  notes.push(['overlap', text, other, x, a, y, b])
            }
            const hint = document.querySelector('#hint').getBoundingClientRect()
            const box = im.getBoundingClientRect()
            for (const [text, x, y, wide] of rows) {
              if (
                x + box.left < hint.right &&
                x + wide + box.left > hint.left &&
                y + box.top + 6 > hint.top &&
                y + box.top - 6 < hint.bottom
              )
                notes.push(['hint', text, x, y, hint.width])
            }
            return notes
          })
          checks++
          if (issue.length) problems.push([width, index, view, u, issue])
          if (width === 390 && index === 166 && u === (view === 'cut' ? 0.5 : 0)) {
            await page.locator('.glass').scrollIntoViewIfNeeded()
            await snap('06-compact-' + view)
          }
        }
      }
    }
  }
  console.log('Layouts checked', checks, 'conflicts', problems.length)
  assert(!problems.length, JSON.stringify(problems.slice(0, 12)))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await show('#reset')
  await show('#show')
  await page.waitForFunction(() => +document.querySelector('#time').value > 18)
  await page.click('#play')
  const hold = await page.inputValue('#time')
  await page.waitForTimeout(165)
  assert.equal(await page.inputValue('#time'), hold)
  await page.evaluate(() => {
    location.hash = '#TT-11/1/0/face'
  })
  await page.waitForFunction(() => document.querySelector('#series').textContent.includes('TT-11'))
  await visible()
  assert.equal(await page.locator('#face').getAttribute('aria-pressed'), 'true')
  assert.match(await label('#allowed'), /^停靠受限/)
  await page.reload()
  await visible()
  assert.match(await label('#series'), /^TT-11/)
  const video = await page.locator('#footage').evaluate(async (link) => {
    const movie = document.createElement('video')
    const loaded = (event) =>
      new Promise((resolve, reject) => {
        movie.addEventListener(event, resolve, { once: true })
        movie.addEventListener('error', () => reject(new Error(movie.error?.message)), { once: true })
      })
    const ready = loaded('loadeddata')
    movie.src = link.href
    movie.muted = true
    await ready
    const info = {
      width: movie.videoWidth,
      height: movie.videoHeight,
      duration: movie.duration,
      link: link.href,
    }
    for (const seconds of [1, 18, 31, movie.duration - 2]) {
      const seeking = loaded('seeked')
      movie.currentTime = seconds
      await seeking
      if (movie.readyState < 2 || Math.abs(movie.currentTime - seconds) > 0.1) throw Error('movie seek')
    }
    return info
  })
  assert.equal(video.link, new URL('terminal-170/harbor.mp4', doc).href)
  assert.equal(video.width, 1920)
  assert.equal(video.height, 1080)
  assert(video.duration > 46 && video.duration < 57, video.duration)
  assert.deepEqual(external, [])
  assert.deepEqual(errors, [])
  console.log('PASS terminal book', JSON.stringify({ ports, ships, facilities, checks, errors, external }))
} finally {
  await browser.close()
}
