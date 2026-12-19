import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'
import { flightGroup, flightUrl } from '../web/flightgroups.js'

const { ships } = JSON.parse(await readFile('web/flightline.json'))
const lines = Array.from(new Set(ships.map((s) => s.line)))
const models = Array.from(new Set(ships.map((s) => s.model)))
assert.equal(models.length, ships.length)
const publicURL = process.env.SW_FLIGHTLINE
const folder = process.env.SW_TEST_ARTIFACTS
const origin = 'http://models.invalid'
const root = resolve('web')
const entry = publicURL || origin + '/flightline.html'
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-swiftshader'],
})
const responses = new Set()
const errors = []
const desktop = { width: 1480, height: 940 }
async function open(options = {}) {
  const page = await b.newPage({ viewport: desktop, ...options })
  if (!publicURL)
    await page.route(origin + '/**', async (route) => {
      const f = resolve(root, '.' + new URL(route.request().url()).pathname)
      assert(f.startsWith(root + sep))
      return route.fulfill({ path: f })
    })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400 && r.status() !== 503) errors.push(r.status() + ' ' + r.url())
    const model = /\/media\/hulls\/(\d+)\.(?:swh|bin)$/.exec(r.url())
    if (model && r.ok()) responses.add(+model[1])
  })
  return page
}
async function settled(p) {
  await p.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  )
}
async function ready(p, tag) {
  await p.waitForFunction(
    (tag) => {
      const states = document.body.dataset.ready
      const selected = document.querySelector('#prefix')?.textContent === tag
      return (
        selected &&
        (states === 'flat' ||
          (states === 'yes' &&
            Array.from(document.querySelectorAll('.spinfield')).every((e) => +e.dataset.metres > 0)))
      )
    },
    tag,
    { timeout: 55000 },
  )
  assert.equal(
    await p.locator('body').getAttribute('data-ready'),
    'yes',
    tag + ' ' + (await p.locator('#notice').textContent()),
  )
  await settled(p)
}
async function measure(p) {
  return p
    .locator('.tile')
    .evaluateAll((elements) =>
      elements.map((e) => [+e.dataset.model, +e.querySelector('.spinfield').dataset.metres]),
    )
}
async function layout(p) {
  const faults = await p.evaluate(() => {
    const faults = []
    if (document.documentElement.scrollWidth > innerWidth) faults.push('horizontal scroll')
    for (const q of ['.tile', '.readout', '.group', '.controls', '.instructions', 'header']) {
      for (const n of document.querySelectorAll(q))
        if (n.scrollWidth > n.clientWidth + 2) faults.push(q + ' ' + n.scrollWidth + '/' + n.clientWidth)
    }
    for (const e of document.querySelectorAll('.spinfield,button:not([hidden]),a')) {
      const b = e.getBoundingClientRect()
      if (!b.width || e.closest('aside')) continue
      if (e.classList.contains('spinfield') && (b.width < 67 || b.height < 56))
        faults.push('unusable tile')
      if (b.left < -0.1 || b.right > innerWidth + 0.1) faults.push(e.id + ' outside viewport')
      if (
        b.bottom < innerHeight &&
        !e.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
      )
        faults.push((e.id || e.className) + ' obstructed')
    }
    return faults
  })
  assert.deepEqual(faults, [], String(p.viewportSize().width) + ' ' + faults)
}
// Read back the actual Chrome composite. A hidden canvas, scissor offset
// or a misplaced camera cannot pass this check just by loading four files.
async function silhouette(p) {
  const png = await p.screenshot()
  const coverage = await p.evaluate(async (data) => {
    const im = new Image()
    im.src = 'data:image/png;base64,' + data
    await im.decode()
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    ctx.canvas.width = im.width
    ctx.canvas.height = im.height
    ctx.drawImage(im, 0, 0)
    return Array.from(document.querySelectorAll('.spinfield'), (el) => {
      const { x, y, width, height } = el.getBoundingClientRect(),
        px = ctx.getImageData(x, y, width, height)
      let n = 0
      for (let i = 0; i < px.data.length; i += 4) {
        if (px.data[i] > 180 && px.data[i + 1] > 205 && px.data[i + 2] > 215) n++
      }
      return n / (px.width * px.height)
    })
  }, png.toString('base64'))
  assert(
    coverage.every((x) => x > 0.006 && x < 0.91),
    p.url() + ' ' + JSON.stringify(coverage),
  )
}
async function shot(p, file) {
  if (!folder) return
  await mkdir(folder, { recursive: true })
  await p.screenshot({ path: resolve(folder, 'line-' + file + '.jpg'), quality: 95 })
}
try {
  const p = await open()
  await p.goto(entry + '#KF')
  await ready(p, 'KF')
  await shot(p, 'class')
  await layout(p)
  const count = p.locator('#tree button')
  assert.equal(await count.count(), lines.length)
  for (const line of lines) {
    if (line !== lines[0]) await p.click('#tree button[data-line="' + line + '"]')
    await ready(p, line)
    const group = ships.filter((s) => s.line === line)
    assert(group.every((s) => flightUrl(s) === 'flightline.html#' + line && flightGroup(s.line)))
    const scales = await measure(p)
    assert.deepEqual(
      scales.map(([id]) => id),
      group.map((s) => s.model),
    )
    assert.equal(new Set(scales.map(([, scale]) => scale)).size, 1)
    assert.equal(await p.locator('#tree [aria-current="true"]').count(), 1)
    if (
      [
        'CD',
        'PF',
        'CL',
        'HX',
        'BC',
        'BA',
        'CO',
        'RE',
        'LL',
        'IC',
        'BS',
        'BL',
        'BH',
        'NV',
        'MR',
        'BO',
        'PX',
        'HA',
        'DT',
        'FT',
        'JF',
        'MB',
        'EX',
      ].includes(line)
    )
      await shot(p, line)
    await layout(p)
  }
  if (!entry.startsWith('file:')) assert.deepEqual(responses, new Set(models))
  console.log('Three-dimensional comparisons', lines.length, 'groups', models.length, 'hulls')
  await p.goto(entry + '#FT-53+JF-53/side/1/0')
  await ready(p, '02')
  await layout(p)
  await shot(p, 'tanks')
  await p.goto(entry + '#MB-32+EX-32+MB-53+EX-53/orbit/0/0')
  await ready(p, '04')
  await layout(p)
  await shot(p, 'quarry')
  for (const width of [320, 390, 744, 936, 1480]) {
    await p.setViewportSize({ width, height: width === 1480 ? 940 : 730 })
    await p.goto(entry + '#EX/top/1/0')
    await ready(p, 'EX')
    assert.equal(await p.locator('.tile').count(), 3)
    await layout(p)
    if (width === 390) await shot(p, 'ore-phone')
  }
  await p.goto(entry + '#TS/top/0/1')
  await ready(p, 'TS')
  await silhouette(p)
  await shot(p, 'outlines')
  assert.equal(await p.locator('[data-angle=top]').getAttribute('aria-pressed'), 'true')
  assert(new Set((await measure(p)).map(([, s]) => s)).size > 1)
  await p.keyboard.press('m')
  await settled(p)
  assert.equal(new Set((await measure(p)).map(([, s]) => s)).size, 1)
  await p.keyboard.press('s')
  await p.goto(entry + '#KF-53')
  await ready(p, 'KF-53')
  assert.equal(await p.locator('#num').textContent(), '03 / 04')
  await shot(p, 'single')
  await p.keyboard.press('ArrowRight')
  await ready(p, 'KF-74')
  assert.equal(await p.locator('#num').textContent(), '04 / 04')
  await p.keyboard.press('Escape')
  await ready(p, 'KF')
  await p.locator('.spinfield').nth(2).dblclick()
  await ready(p, 'KF-53')
  await p.click('#back')
  await ready(p, 'KF')
  const rect = await p.locator('.spinfield').first().boundingBox()
  const x = rect.x + rect.width * 0.48,
    y = rect.y + rect.height * 0.53
  await p.mouse.move(x, y)
  await p.mouse.down()
  await p.mouse.move(x + 94, y - 73, { steps: 8 })
  await p.mouse.up()
  await p.waitForURL(/#KF\/-?\d+\.\d+,-?\d+\.\d+\//)
  await p.mouse.wheel(0, -120)
  await p.waitForFunction(() => parseInt(document.querySelector('#power').value) > 100)
  await settled(p)
  const angle = p.url()
  const sizes = await measure(p)
  await p.reload()
  await ready(p, 'KF')
  assert.equal(p.url(), angle)
  assert(Math.abs((await measure(p))[0][1] / sizes[0][1] - 1) < 0.002)
  await p.click('#home')
  await p.click('#spin')
  await settled(p)
  const spinning = await measure(p)
  await p.waitForTimeout(450)
  assert.deepEqual(await measure(p), spinning)
  await p.click('#spin')
  for (const [k, mode] of ['orbit', 'side', 'top', 'bow', 'wake', 'astern'].entries()) {
    await p.keyboard.press(String(k + 1))
    await settled(p)
    assert.equal(await p.locator('[data-angle=' + mode + ']').getAttribute('aria-pressed'), 'true')
    if (mode === 'wake') await shot(p, 'wake')
  }
  assert.match(p.url(), /\/astern\//)
  await p.goto(entry + '#ID-11+RE-53+BA-74+CO-11/astern/0/0')
  await ready(p, '04')
  assert.equal(await p.locator('[data-angle=astern]').getAttribute('aria-pressed'), 'true')
  await layout(p)
  await shot(p, 'astern')
  await p.click('[data-angle=wake]')
  await settled(p)
  await shot(p, 'flame')
  await p.click('[data-angle=astern]')
  await p.reload()
  await ready(p, '04')
  assert.equal(await p.locator('[data-angle=astern]').getAttribute('aria-pressed'), 'true')
  await p.click('#home')
  await p.fill('#search', 'xyz??')
  assert.equal(await count.count(), 0)
  await p.fill('#search', '蓝鸫')
  await p.press('#search', 'Enter')
  await ready(p, 'KF-53')
  await p.fill('#search', '')
  await p.click('#back')
  await ready(p, 'KF')
  await p.evaluate(() => {
    for (const id of ['DS', 'IN', 'WF', 'TS', 'ID', 'PF'])
      document.querySelector('[data-line="' + id + '"]').click()
  })
  await ready(p, 'PF')
  assert.deepEqual(
    (await measure(p)).map(([i]) => i),
    ships.filter((s) => s.line === 'PF').map((s) => s.model),
  )
  await p.click('#home')
  for (const [width, height] of [
    [1010, 702],
    [931, 670],
    [930, 810],
    [744, 854],
    [606, 720],
    [411, 787],
    [390, 844],
    [346, 747],
    [320, 660],
  ]) {
    await p.setViewportSize({ width, height })
    await settled(p)
    await layout(p)
    if (width === 390) await shot(p, 'phone')
  }
  await p.click('#listButton')
  await p.fill('#search', 'KF-32')
  await p.click('#tree button')
  await ready(p, 'KF-32')
  await layout(p)
  await p.click('#larger')
  await settled(p)
  assert.equal(await p.locator('#power').textContent(), '120%')
  assert.equal(await p.locator('#listButton').getAttribute('aria-expanded'), 'false')
  for (const viewport of [{ width: 320, height: 660 }, desktop]) {
    await p.setViewportSize(viewport)
    const phone = viewport.width < 500
    await p.goto(entry + '#CL-53/orbit/0/0')
    await ready(p, 'CL-53')
    await p.click('#mix')
    assert(await p.locator('#picker').isVisible())
    assert(await p.locator('#compare').isDisabled())
    assert.equal(await p.locator('#basket button').count(), 1)
    await p.selectOption('#builders', '3')
    await p.selectOption('#families', 'HX')
    assert.equal(await p.locator('#choices button').count(), 1)
    await p.click('[data-code=HX-53]')
    await p.selectOption('#families', '')
    await p.fill('#needle', 'bc53')
    await p.press('#needle', 'Enter')
    await p.fill('#needle', 'not found')
    await p.click('#choices p button')
    await p.click('[data-code=RE-53]')
    assert(await p.locator('[data-code=RE-32]').isDisabled())
    assert(
      await p.evaluate(() =>
        Array.from(
          document.querySelectorAll('#picker,#basket,#choices,.filters,.pick-foot,#choices button'),
        ).every((n) => n.scrollWidth <= n.clientWidth + 2),
      ),
    )
    await shot(p, phone ? 'select-mini' : 'select')
    await p.click('#compare')
    await ready(p, '04')
    const codes = ['CL-53', 'HX-53', 'BC-53', 'RE-53']
    const ids = codes.map((code) => ships.find((s) => s.code === code).model)
    assert.deepEqual(
      (await measure(p)).map(([model]) => model),
      ids,
    )
    await layout(p)
    assert(p.url().endsWith('#' + codes.join('+') + '/orbit/0/0/1'))
    await shot(p, phone ? 'mixed-mini' : 'mixed')
    await p.click('[data-angle=top]')
    await p.click('#outline')
    await settled(p)
    await silhouette(p)
    await shot(p, phone ? 'mix-ink-mini' : 'mix-ink')
    await p.click('#edit')
    await p.click('#resetSelection')
    await p.selectOption('#builders', '1')
    assert.equal(await p.locator('#choices button').count(), ships.filter((s) => s.yard === 1).length)
    await p.keyboard.press('Escape')
    await p.waitForSelector('#picker', { state: 'hidden' })
    await ready(p, '04')
    await p.click('#edit')
    await p.locator('#basket button').last().click()
    await p.click('#compare')
    await ready(p, '03')
    await layout(p)
    await p.locator('.tile button').first().click()
    await ready(p, codes[0])
    await p.click('#previous')
    await ready(p, codes[2])
    assert(p.url().endsWith('#' + codes.slice(0, 3).join('+') + '/top/0/1/1/' + codes[2]))
    await p.reload()
    await ready(p, codes[2])
    await p.click('#back')
    await ready(p, '03')
    assert.deepEqual(
      (await measure(p)).map(([model]) => model),
      ids.slice(0, 3),
    )
    await p.goto(entry + '#LL-11+IC-11/side/1/0')
    await ready(p, '02')
    await layout(p)
    await shot(p, phone ? 'duo-mini' : 'duo')
    const pair = await measure(p)
    assert.equal(pair[0][1], pair[1][1])
    await p.goto(entry + '#LL-11+LL-11')
    await ready(p, 'KF')
    assert.equal(await p.locator('.tile').count(), 4)
  }
  console.log(
    'PASS formation selection, filtering, edit and cancel, 2/3/4-ship layouts, share and restore',
  )
  await p.close()
  if (!publicURL) {
    const q = await open({ viewport: { width: 390, height: 844 }, hasTouch: true })
    await q.route('**/media/hulls/24.bin', (r) => r.fulfill({ status: 503 }), { times: 1 })
    await q.goto(entry + '#KF')
    await q.waitForSelector('body[data-ready="flat"] #again')
    assert.equal(await q.locator('.loaded').count(), 0)
    assert(await q.locator('#spin').isDisabled())
    await q.tap('#again')
    await ready(q, 'KF')
    await q.tap('.tile[data-model="24"] button')
    await ready(q, 'KF-53')
    await q.tap('#back')
    await ready(q, 'KF')
    await q.close()
    const flat = await open()
    await flat.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
        if (String(kind).includes('webgl')) return null
        return get.call(this, kind, ...args)
      }
    })
    await flat.goto(entry + '#KF')
    await flat.waitForSelector('body[data-ready="flat"] #again')
    await flat.click('#next')
    await flat.waitForFunction(() => document.querySelector('#prefix').innerText === 'KR')
    assert.equal(await flat.locator('.tile img:visible').count(), 4)
    assert(await flat.locator('#home').isDisabled())
    await flat.close()
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS class and solo controls, scale, projections, restored camera, rapid switches, touch and narrow screens',
  )
} finally {
  await b.close()
}
