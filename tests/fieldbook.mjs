import assert from 'node:assert/strict'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'
const root = resolve('web')
const records = JSON.parse(await readFile('web/fieldbook.json'))
const groupOf = (a) => a.family || a.role
const families = [...new Set(records.map(groupOf))].map((role) =>
  records.filter((a) => groupOf(a) === role),
)
const local = 'http://models.invalid'
const entry = process.env.SW_FIELDBOOK || local + '/fieldbook.html'
const folder = process.env.SW_TEST_ARTIFACTS
if (folder) await mkdir(folder, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-swiftshader'],
})
const errors = [],
  seen = new Set()
let broken = false
async function start(opts = {}) {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...opts })
  if (!process.env.SW_FIELDBOOK)
    await p.route(local + '/**', async (r) => {
      const f = resolve(root, '.' + new URL(r.request().url()).pathname)
      assert(f.startsWith(root + sep))
      if (f.endsWith('5002.bin') && broken) return r.fulfill({ body: Buffer.alloc(8) })
      return r.fulfill({ path: f })
    })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
    const m = /\/art\/mill\/(\d+)\.(?:swd|bin)$/.exec(r.url())
    if (r.ok() && m) seen.add(+m[1])
  })
  p.on('websocket', () => errors.push('catalogue opened a game session'))
  return p
}
async function ready(p, ids) {
  await p.waitForFunction(
    (expected) =>
      document.querySelector('#canvas')?.dataset.rendered === expected ||
      !document.querySelector('#fallback').hidden,
    String(ids),
    { timeout: 42000 },
  )
  assert.equal(
    await p.locator('#canvas').getAttribute('data-rendered'),
    String(ids),
    await p.locator('#issue').textContent(),
  )
  await p.evaluate(
    () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok()))),
  )
}
async function check(p, shot) {
  await p.waitForFunction(
    () => [...document.images].every((i) => !i.getAttribute('src') || (i.complete && i.naturalWidth)),
    null,
    { timeout: 25000 },
  )
  const bad = await p.evaluate(() =>
    Array.from(document.querySelectorAll('body,.layout,main,nav,footer,#card,#rack,#library,#list'))
      .filter((e) => e.clientWidth && e.scrollWidth > e.clientWidth + 2)
      .map((e) => e.id || e.tagName),
  )
  assert.deepEqual(bad, [], shot)
  const readout = p.locator('.district-set output')
  if (await readout.isVisible()) {
    const out = await readout.boundingBox()
    const container = await p.locator('.district-set').boundingBox()
    assert(
      out &&
        container &&
        out.x >= container.x &&
        out.y >= container.y &&
        out.x + out.width <= container.x + container.width + 1 &&
        out.y + out.height <= container.y + container.height + 1,
      'detached control score',
    )
  }
  if (shot && folder) await p.screenshot({ path: resolve(folder, shot + '.jpg'), quality: 95 })
}
try {
  const p = await start()
  await p.goto(entry + '#5005')
  await ready(p, 5005)
  assert.equal(await p.locator('#list button').count(), families.length)
  await check(p, 'depot')
  const view = p.locator('#canvas')
  await view.focus()
  await p.keyboard.press('ArrowUp')
  await p.keyboard.press('+')
  assert.match(await p.innerText('#pose'), /1\.12/)
  await p.locator('#reset').click()
  await p.locator('button[data-mode=parts]').click()
  await p.waitForSelector('#pins button')
  await p.waitForTimeout(685)
  await check(p, 'split')
  assert.equal(await p.locator('#pins button').count(), 6)
  await p.locator('#pins button').nth(4).click()
  assert.equal(await p.locator('#part').inputValue(), '5')
  await p.locator('#solo').click()
  assert(await p.locator('#pins').isHidden())
  await p.locator('button[data-axis=side]').click()
  assert(p.url().endsWith('#5005/parts/side/0/5/1/82'))
  await p.reload()
  await ready(p, 5005)
  assert.equal(await p.locator('#solo').getAttribute('aria-pressed'), 'true')
  assert.equal(await p.locator('#part').inputValue(), '5')
  await p.locator('#solo').click()
  await p.locator('#separation').focus()
  await p.keyboard.press('Home')
  assert(p.url().endsWith('/5/0/0'))
  await p.locator('#separation').press('End')
  await p.locator('button[data-mode=model]').click()
  await p.locator('#ink').click()
  assert.equal(await p.locator('#stage').getAttribute('data-ink'), 'true')
  await p.locator('#play').click()
  assert.equal(await p.locator('#play').getAttribute('aria-label'), '恢复运动')
  await p.locator('#ink').click()
  await p.locator('#reset').click()
  await p.locator('#query').fill('抛物面')
  await p.locator('#query').press('Enter')
  await ready(p, 5008)
  await p.locator('button[data-mode=compare]').click()
  await ready(p, [5008, 5009, 5010, 5011])
  await check(p, 'ear')
  await p.locator('#captions button').nth(1).click()
  assert.match(await p.innerText('#title'), /02/)
  assert(p.url().endsWith('#5009/compare'))
  await p.locator('#variants [data-id="5011"]').click()
  assert.match(await p.innerText('#title'), /04/)
  await p.locator('#query').fill('zzzzzz')
  assert.equal(await p.locator('#list button').count(), 0)
  await p.locator('#query').fill('')
  // Every variant is instantiated using the common renderer. Selection
  // between peers must not require a second download of their geometry.
  for (const peers of families) {
    const [first] = peers
    await p.goto(entry + '#' + first.id + '/compare')
    await ready(
      p,
      peers.map((x) => x.id),
    )
    assert.equal(await p.locator('#captions button').count(), peers.length === 1 ? 0 : peers.length)
    assert.equal(await p.locator('button[data-mode=compare]').isDisabled(), peers.length === 1)
    const note = await p.innerText('#series')
    if (first.role === 'tower') {
      assert.deepEqual(
        peers.map((a) => a.stats.size),
        [1, 2, 3],
      )
      const labels = await p.locator('#captions button').allTextContents()
      assert.deepEqual(labels, ['小型 · Ø 1.574 km', '中型 · Ø 1.984 km', '大型 · Ø 2.5 km'])
    }
    if (first.role === 'observer') assert.match(note, /退役/)
    if (first.role === 'proxy') assert(!note.includes('退役'))
    if (peers.length > 1)
      for (const a of peers) {
        await p.locator('#variants [data-id="' + a.id + '"]').click()
        assert.match(await p.innerText('#series'), new RegExp(a.id + '$'))
        assert.equal(await p.locator('#part option').count(), a.parts.length + 1)
        assert.equal(await p.innerText('#usage'), a.placement.text)
        if (a.role === 'tower') {
          const facts = await p.innerText('#facts')
          assert.match(facts, new RegExp(a.stats.fuel + ' 块 / 小时'))
          assert.match(facts, new RegExp(a.stats.fuel * 24 + ' 块'))
          assert.match(facts, /包络直径/)
          assert.doesNotMatch(facts, /undefined|NaN/)
        }
      }
    if (first.role === 'snare' || first.role === 'tractor') await check(p, first.role)
  }
  if (!entry.startsWith('file:')) assert.equal(seen.size, records.length)
  await p.goto(entry + '#5304/compare/side')
  await ready(p, [5304, 5314, 5324])
  await check(p, 'moonfleet')
  await p.goto(entry + '#5298/parts')
  await ready(p, 5298)
  await p.waitForSelector('#pins button')
  await p.waitForTimeout(690)
  await check(p, 'moonparts')
  await p.goto(entry + '#5326')
  await ready(p, 5326)
  await check(p, 'moon')
  await p.goto(entry + '#6834/frame')
  await ready(p, 6834)
  assert.equal(await p.locator('#frame').getAttribute('aria-pressed'), 'true')
  assert.match(await p.innerText('#factory'), /5 个部件/)
  assert(await p.locator('#play').isDisabled())
  await check(p, 'gantry')
  await p.locator('#office').click()
  assert.equal(await p.locator('#office').getAttribute('aria-pressed'), 'true')
  assert.match(await p.innerText('#factory'), /8 个部件/)
  assert(p.url().endsWith('#6834'))
  await p.locator('#frame').click()
  await p.locator('[data-mode=parts]').click()
  assert(await p.locator('#conversion').isHidden())
  await p.waitForSelector('#pins button')
  assert.equal(await p.locator('#pins button').count(), 8)
  await p.goto(entry + '#6829/compare')
  await ready(p, [6825, 6826, 6827, 6828, 6829, 6830, 6831, 6832])
  await check(p, 'colony')
  assert.match(await p.innerText('#facts'), /气态行星/)
  await p.locator('#variants [data-id="6832"]').click()
  assert.match(await p.innerText('#facts'), /等离子行星/)
  await p.goto(entry + '#5129')
  await ready(p, 5129)
  assert.match(await p.innerText('#facts'), /45 km/)
  assert.match(await p.innerText('#facts'), /4 km/)
  const desk = p.locator('.district-study')
  assert.equal(await desk.locator('option').count(), 11)
  await check(p, 'council')
  for (const [id, text] of [
    ['safe', '蓝白间灯'],
    ['claim', '接管进度'],
    ['tuning', '正在校准'],
    ['erase', '清除'],
    ['halt', '冻结'],
    ['build', '锚定'],
    ['neutral', '托管'],
    ['fortified', '强化'],
    ['open', '攻方控制'],
    ['guard', '守方控制'],
    ['score', '左攻右守'],
  ]) {
    await p.selectOption('#watch-mode', id)
    assert((await desk.innerText()).includes(text), id)
    assert.equal(
      await p.locator('#watch-amount').isVisible(),
      ['open', 'guard', 'claim', 'erase', 'score'].includes(id),
    )
    await ready(p, 5129)
    if (['halt', 'open', 'guard'].includes(id)) await check(p, 'council-' + id)
  }
  await p.locator('#watch-amount').focus()
  await p.keyboard.press('ArrowLeft')
  await ready(p, 5129)
  assert.equal(await desk.locator('output').textContent(), '59%')
  assert.match(await desk.innerText(), /59%/)
  await p.locator('[data-mode=parts]').click()
  const band = records.find((r) => r.id === 5129).parts.indexOf('辖区信标') + 1
  assert(band)
  await p.selectOption('#part', String(band))
  await p.waitForTimeout(760)
  await check(p, 'council-parts')
  await p.locator('#solo').click()
  await p.waitForTimeout(440)
  await check(p, 'council-signal')
  await p.goto(entry + '#5346/compare')
  await ready(p, [5346, 5347, 5348, 5349])
  await check(p, 'channel')
  for (const [id, part, word] of [
    [5346, '扫频波导', '禁航帷幕'],
    [5347, '引导灯核', '航标广播'],
  ]) {
    await p.goto(entry + '#' + id + '/parts')
    await ready(p, id)
    await check(p, 'aperture-' + id)
    const text = await p.innerText('#facts')
    assert(text.includes(word) && text.includes('20%') && text.includes('暂停阈值'))
    assert((await p.innerText('body')).includes(part))
  }
  await p.goto(entry + '#5349/parts')
  await ready(p, 5349)
  await check(p, 'passage')
  assert.match(await p.innerText('#usage'), /自动配对/)
  assert.match(await p.innerText('#usage'), /回程单独核验/)
  assert.match(await p.innerText('#facts'), /满功率护盾/)
  assert.match(await p.innerText('#facts'), /75%/)
  await p.goto(entry + '#5348/parts')
  await ready(p, 5348)
  await check(p, 'pump')
  assert.match(await p.innerText('#facts'), /现场远修/)
  assert.match(await p.innerText('#facts'), /修满护盾或装甲/)
  assert.doesNotMatch(await p.innerText('#facts'), /undefined|NaN/)
  if (!process.env.SW_FIELDBOOK) {
    broken = true
    await p.goto(entry + '#5002')
    await p.waitForSelector('#fallback img')
    broken = false
    await p.locator('#retry').click()
    await ready(p, 5002)
  }
  await p.goto(entry + '#5027')
  await ready(p, 5027)
  assert.match(await p.innerText('#series'), /仅限站内/)
  await p.goto(entry + '#unmapped')
  await ready(p, 5005)
  await p.close()
  console.log(
    'PASS',
    families.length,
    'families',
    records.length,
    'models, parts, isolate, cameras, item data and deep links',
  )
  const m = await start({
    hasTouch: true,
    reducedMotion: 'reduce',
    viewport: { width: 390, height: 844 },
  })
  await m.goto(entry + '#5129')
  await ready(m, 5129)
  await m.selectOption('#watch-mode', 'open')
  await m.locator('.district-study').scrollIntoViewIfNeeded()
  await check(m, 'compact-council')
  await m.goto(entry + '#5020')
  await ready(m, 5020)
  assert.equal(await m.locator('#play').getAttribute('aria-label'), '恢复运动')
  await m.locator('#open').tap()
  await m.locator('#query').fill('5048')
  await m.locator('#list button').tap()
  await ready(m, 5048)
  await m.locator('button[data-mode=compare]').tap()
  await ready(m, [5044, 5045, 5046, 5047, 5048, 5049, 5050, 5051, 5052])
  await check(m, 'mobile')
  for (const [width, height] of [
    [320, 736],
    [390, 844],
    [670, 432],
    [729, 582],
    [1080, 645],
    [1170, 725],
  ]) {
    await m.setViewportSize({ width, height })
    await m.locator('button[data-mode=parts]').tap()
    await m.waitForSelector('#pins button')
    await check(m, 'parts-' + width)
    await m.locator('button[data-mode=compare]').tap()
    await ready(m, [5044, 5045, 5046, 5047, 5048, 5049, 5050, 5051, 5052])
    await check(m)
  }
  await m.close()
  assert.deepEqual(errors, [])
  console.log('PASS touch, reduced motion and six sizes')
} finally {
  if (errors.length) console.warn(errors.slice(0, 5))
  await browser.close()
}
