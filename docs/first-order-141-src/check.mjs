// Exercise the offline workbook in Chrome. Use SW_TEST_ARTIFACTS for optional screenshots.
import { chromium } from 'playwright'
import { strict as assert } from 'node:assert'
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import catalog from '../../internal/sim/catalog.json' with { type: 'json' }
import { ingredients } from '../../web/pressdata.js'
import prices from './port.json' with { type: 'json' }
const dest = process.env.SW_TEST_ARTIFACTS
if (dest) mkdirSync(dest, { recursive: true })
const url = new URL('../first-order-141.html', import.meta.url).href
const b = await chromium.launch({ channel: 'chrome', headless: true })
const problems = []
try {
  const p = await b.newPage({ viewport: { width: 1480, height: 965 }, hasTouch: true })
  p.on('pageerror', (e) => problems.push(e.message))
  p.on('request', (q) => {
    if (!/^(file|blob|data):/.test(q.url())) problems.push(q.url())
  })
  p.on('requestfailed', (q) => {
    if (!q.url().endsWith('.mp4') && !q.failure()?.errorText?.includes('ABORTED'))
      problems.push([q.url(), q.failure()])
  })
  p.setDefaultTimeout(6400)
  await p.goto(url)
  const wait = () =>
    p.evaluate(async () => {
      await document.querySelector('#model').decode()
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    })
  const shot = async (name, where, fullPage = false) => {
    if (!dest) return
    await wait()
    await (where ? p.locator(where) : p).screenshot({
      path: join(dest, name + '.jpg'),
      quality: 93,
      fullPage,
    })
  }
  const choose = (k, x) => p.selectOption('#' + k, String(x))
  const click = (k) =>
    p
      .locator('#' + k)
      .first()
      .click()
  const text = (k) => p.locator('#' + k).innerText()
  const summary = () => p.locator('#bars b').allTextContents()
  const assertStatus = async (status) => assert.equal(await text('take'), status)
  await wait()
  await shot('intro')
  await p.waitForFunction(
    () =>
      document.querySelector('video').readyState >= 1 &&
      document.querySelector('track').track.cues?.length >= 38,
  )
  const meta = await p.evaluate(() => {
    const video = document.querySelector('video'),
      track = video.textTracks[0]
    return [video.videoWidth, video.videoHeight, video.duration, track.cues.length]
  })
  assert.equal(meta[0], 1920)
  assert.equal(meta[1], 1080)
  assert.equal(meta[3], 40)
  await p.locator('#cuts button').nth(5).click()
  await p.waitForFunction(
    () => document.querySelector('video').currentTime > 63 && document.querySelector('video').readyState >= 2,
  )
  await p.evaluate(() => document.querySelector('video').pause())
  assert.equal(await text('now'), '重量与技能门槛')
  const refs = await p.evaluate(() => Array.from(document.links).map((a) => a.href))
  for (const f of refs) if (f.startsWith('file:')) assert.ok(readFileSync(new URL(f)).length > 0)
  assert.deepEqual(await summary(), ['4,720', '4,720', '5,300'])
  assert.match(await text('extra'), /8,220/)
  await click('example')
  assert.deepEqual(await summary(), ['260', '4,720', '4,450'])
  await assertStatus('直购可省 270 CR')
  await p.fill('#peer', '-1')
  assert.equal(await text('take'), '等待有效输入')
  await p.fill('#peer', '5500')
  assert.deepEqual(await summary(), ['260', '4,720', '5,300'])
  await click('example')
  await shot('bill', '#budget')
  await click('shortcuts [data-id="87"]')
  assert.match(await text('condition'), /损管 II/)
  assert.match(await text('readouts'), /1,515/)
  assert.match(await text('readouts'), /2,015/)
  assert.match(await text('readouts'), /3\.2/)
  await shot('variant', '#desk')
  await choose('grade', 1)
  assert.match(await text('condition'), /符合/)
  assert.equal(await text('take'), '现货不足整批')
  await p.fill('#peer', '19000')
  await choose('lots', 2)
  assert.equal((await summary())[2], '38,000')
  await click('inspect')
  await wait()
  assert.ok((await p.locator('#model').getAttribute('src')).endsWith('-open.webp'))
  await p.fill('#search', '无效词条')
  assert.ok(await p.locator('#notFound').isVisible())
  await click('clear')
  assert.equal(await p.locator('#gear option').count(), 117)
  await p.fill('#search', '鹞风')
  assert.equal(await p.locator('#gear').inputValue(), '81')
  await click('shortcuts [data-id="80"]')
  assert.equal(await p.inputValue('#me'), '2')
  assert.equal(await p.inputValue('#te'), '4')
  assert.equal(await p.inputValue('#maker'), '2')
  assert.ok(await p.locator('#me').isDisabled())
  await click('inspect')
  const cases = []
  for (const [id, r] of catalog.pressPlans.entries()) {
    if (!r) continue
    for (const n of [1, r.runs || 25]) {
      const me = r.source === 'original' ? (n === 1 ? 0 : 10) : r.source === 'invention' ? 2 : 0
      const values = ingredients({ catalog }, id, n, me)
      const amount = values.reduce(
        (v, { item, need }) =>
          v + need * (item >= 1000 ? catalog.hardware[item - 1000].cost : prices[item].ask),
        n * r.fee,
      )
      cases.push([id, n, me, values.map((l) => l.need), amount])
    }
  }
  const result = await p.evaluate((cases) => {
    const get = (k) => document.getElementById(k)
    function set(k, v) {
      const el = get(k)
      el.value = v
      el.dispatchEvent(new Event('change'))
    }
    const issues = []
    let count = 0
    for (const [id, n, me, needs, cash] of cases) {
      set('gear', id)
      set('batch', n)
      set('me', me)
      const actual = Array.from(get('lines').querySelectorAll('span[id^=need]'), (node) => +node.textContent)
      if (
        get('batch').value != n ||
        get('me').value != me ||
        String(needs) !== String(actual) ||
        get('bars').querySelector('b').textContent.replaceAll(',', '') != cash
      )
        issues.push({ id, n, me, needs, actual, cash })
      if (n === 1)
        for (let h = 0; h < 8; h++) {
          set('ship', h)
          for (let grade = 0; grade <= 1; grade++) {
            set('grade', grade)
            const warning = get('condition').textContent
            const checks = get('readouts')
            if (
              !warning ||
              /NaN|undefined|Infinity/.test(get('desk').textContent) ||
              (checks.hidden && warning.includes('符合'))
            )
              issues.push([id, h, grade])
            count++
          }
        }
    }
    return [count, issues.length, issues.slice(0, 4)]
  }, cases)
  assert.deepEqual(result, [1872, 0, []])
  await choose('ship', 0)
  await choose('grade', 0)
  await click('example')
  await click('shortcuts [data-id="87"]')
  const sizes = [
    [320, 567],
    [360, 710],
    [375, 740],
    [390, 844],
    [411, 860],
    [480, 948],
    [600, 1000],
    [668, 375],
    [768, 1024],
    [844, 390],
    [965, 601],
    [980, 735],
    [1070, 920],
    [1194, 810],
    [1280, 800],
    [1366, 768],
    [1440, 900],
    [1512, 982],
    [1920, 1080],
    [2560, 1440],
  ]
  let scans = 0
  for (const [width, height] of sizes) {
    await p.setViewportSize({ width, height })
    await wait()
    if (width === 390) await shot('phone', null, true)
    const over = await p.evaluate(() => {
      const tags =
        'main,nav,header,h1,h2,h3,video,.minor,.account>div,#cuts button,.grid,.object,.grid b,.account span,.stat div,.work,.work>div,.ledger,.ledger>section,.ledger span,#readouts div,footer,dd,.lookup>label,.peer,.detail'
      return Array.from(document.querySelectorAll(tags))
        .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
        .map((el) => [el.tagName, el.className, el.clientWidth, el.scrollWidth, el.textContent.slice(0, 12)])
        .slice(0, 5)
    })
    if (over.length) problems.push({ width, over })
    scans++
  }
  await p.setViewportSize({ width: 390, height: 844 })
  await p.locator('#example').tap()
  await assertStatus('直购可省 270 CR')
  await p.locator('summary').first().tap()
  await p.evaluate(() =>
    Promise.all(
      [...document.images].map((el) => {
        el.loading = 'eager'
        return el.decode()
      }),
    ),
  )
  assert.deepEqual(problems.slice(0, 8), [])
  console.log('PASS Chrome', b.version(), { video: meta, reads: result[0], samples: cases.length, scans })
} finally {
  await b.close()
}
