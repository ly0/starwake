// Exercise an offline build in a private browser. Never connect to the online realm.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
const file = process.argv[2]
assert(file && file.endsWith('.html'))
const here = pathToFileURL(resolve(file)).href
const { prepareCase, verdict, sampleCase } = await import(resolve('web/dutytape.js'))
const stories = JSON.parse(await readFile('web/media/duty.json')).map(prepareCase)
const root = process.env.SW_TEST_ARTIFACTS
if (root) await mkdir(root, { recursive: true })
const errors = []
const shot = async (p, name) => root && p.screenshot({ path: join(root, name + '.jpg'), quality: 94 })
const widths = [
  320, 340, 360, 365, 366, 375, 390, 412, 448, 512, 640, 735, 736, 832, 960, 980, 981, 1024, 1120, 1199, 1200,
  1280, 1440, 1920,
]
async function run(flat) {
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: flat
      ? ['--disable-webgl']
      : [
          '--enable-gpu',
          '--enable-unsafe-swiftshader',
          ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
        ],
  })
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 }, hasTouch: flat })
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('websocket', () => errors.push('offline page tried to connect'))
  p.on('request', (r) => {
    const url = r.url()
    if (url !== here && !/^(blob|data):/.test(url)) errors.push(url.slice(0, 150))
  })
  p.setDefaultTimeout(18000)
  const settle = () =>
    p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))))
  const ready = () =>
    p.waitForFunction(
      (mode) =>
        document.querySelector('#world').dataset.loaded === mode && document.querySelector('.waiting').hidden,
      flat ? 'flat' : 'yes',
    )
  const click = async (q) => (flat ? p.locator(q).tap() : p.locator(q).click())
  const pose = async (w, h) => {
    await p.setViewportSize({ width: w, height: h })
    await settle()
  }
  const at = async (ms) => {
    await click('[data-ms="' + ms + '"]')
    await p.waitForFunction((t) => Number(document.querySelector('#timeline').value) === t, ms)
  }
  try {
    await p.goto(here)
    await ready()
    assert.equal(await p.locator('.launch').getAttribute('href'), 'http://127.0.0.1:8787/')
    assert.equal(await p.locator('#contacts button').count(), 4)
    assert.equal(await p.locator('[data-pick="0"] b').innerText(), '受保护')
    assert.equal(await p.locator('[data-pick="1"] b').innerText(), '可交战')
    if (!flat) {
      await p.waitForTimeout(360)
      await shot(p, 'desktop')
      await click('#wide')
      await p.waitForSelector('#viewer[data-wide=true]')
      await shot(p, 'tracking')
      await click('#follow')
      const rect = await p.locator('#viewer').boundingBox()
      const from = await p.locator('#viewer').screenshot()
      await p.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2)
      await p.mouse.down()
      await p.mouse.move(rect.x + rect.width / 2 + 110, rect.y + rect.height / 2 + 66, { steps: 10 })
      await p.mouse.up()
      await p.mouse.wheel(0, 30)
      await settle()
      assert(!from.equals(await p.locator('#viewer').screenshot()))
      await p.locator('#viewer').dblclick()
    }
    await click('#relate button')
    await p.waitForSelector('[data-pick="0"][aria-pressed=true]')
    await click('[data-pick="3"]')
    await p.waitForFunction(() => document.querySelector('#relate').textContent.includes('雪岫'))
    await click('#relate button')
    await p.waitForSelector('[data-pick="1"][aria-pressed=true]')
    await p.locator('#viewer').focus()
    await p.keyboard.press('ArrowRight')
    await p.waitForFunction(() => document.querySelector('#clock').textContent === '00:05.2')
    await p.keyboard.press('ArrowLeft')
    await p.waitForFunction(() => document.querySelector('#clock').textContent === '00:05.0')
    await click('#speed')
    await click('#start')
    await p.waitForFunction(() => Number(document.querySelector('#timeline').value) > 5200)
    await click('#start')
    await click('#reset')
    await p.waitForFunction(() => Number(document.querySelector('#timeline').value) === 0)
    let total = 0,
      checks = 0
    for (const tape of stories) {
      await click('[data-case="' + tape.key + '"]')
      await ready()
      await settle()
      assert.equal(await p.locator('#events button').count(), tape.events.length)
      {
        const actual = await p.evaluate(async (times) => {
          const frames = [],
            bar = document.querySelector('#timeline')
          for (const t of times) {
            bar.value = t
            bar.dispatchEvent(new Event('input', { bubbles: true }))
            await new Promise((done) => requestAnimationFrame(() => done()))
            frames.push([
              Number(document.querySelector('#viewer').dataset.index),
              document.querySelector('#headline').textContent,
              [...document.querySelectorAll('#contacts button')].map((b) => [
                Number(b.dataset.pick),
                b.dataset.role,
                b.querySelector('b').textContent,
              ]),
            ])
          }
          return frames
        }, tape.time)
        for (const [idx, v] of actual.entries()) {
          const { rows, event } = sampleCase(tape, tape.time[idx])
          assert.deepEqual(v, [idx, event.name, rows.map((c) => [c.key, c.flag, verdict(c)])])
          total++
        }
      }
      for (const event of tape.events) {
        await at(event.at)
        await ready()
        assert.equal(await p.locator('#headline').innerText(), event.name)
      }
      await at(tape.firstEvent.at)
      await ready()
      for (const width of widths) {
        await pose(width, width < 700 ? 844 : width % 2 ? 765 : 900)
        const data = await p.evaluate(() => {
          const root = document.documentElement
          const bad = [
            ...document.querySelectorAll(
              'button,.caption,td,th,#viewer,.tabs,nav,.top,.scrub,table,.drill,.chips,#contacts,#crew',
            ),
          ].filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
          return [root.scrollWidth > innerWidth, bad.map((el) => el.id || el.className || el.tagName)]
        })
        assert.deepEqual(data, [false, []], tape.key + ' ' + width + ' ' + JSON.stringify(data))
        checks++
        if ([320, 390, 1280].includes(width) && !flat) await shot(p, tape.key + '-' + width)
      }
      await pose(1440, 900)
    }
    const result = await p.evaluate(() => {
      const n = document.querySelector('#standing'),
        rows = document.querySelector('#table')
      const out = []
      for (let i = -500; i <= 0; i++) {
        n.value = i
        n.dispatchEvent(new Event('input', { bubbles: true }))
        out.push([
          rows.querySelectorAll('[data-chase=true]').length,
          !!document.querySelector('#decision b.open'),
        ])
      }
      return out
    })
    for (let i = -500; i <= 0; i++)
      assert.deepEqual(result[i + 500], [
        [-250, -300, -350, -400, -450].filter((th) => i <= th).length,
        i <= -495,
      ])
    await click('[data-points="-495"]')
    assert.equal(await p.locator('#score').textContent(), '−4.95')
    if (!flat) await shot(p, 'threshold')
    for (const i of [1, 0]) {
      await click('[data-pupil="' + i + '"]')
      for (const [value, label] of [
        [-2, '避让'],
        [-1, '留意'],
        [1, '友好'],
        [2, '信赖'],
        [0, '中立'],
      ]) {
        await click('[data-opinion="' + value + '"]')
        const compare = await p
          .locator('#viewpoints>div')
          .evaluateAll((rows) =>
            rows.map((row) => [row.querySelector('strong').dataset.seal, row.querySelector('b').textContent]),
          )
        const publicMark = i ? '通缉' : '中立',
          ownMark = i || !value ? publicMark : '私·' + label
        const permission = i ? '可交战' : '受保护'
        assert.deepEqual(compare, [
          [ownMark, permission],
          [publicMark, permission],
        ])
      }
    }
    await click('[data-opinion="-2"]')
    await p.locator('#marks').scrollIntoViewIfNeeded()
    if (!flat) await shot(p, 'colours')
    for (const key of ['assist', 'pairs', 'enforcement', 'private-protected']) {
      await click('[data-image="' + key + '"]')
      await p.waitForFunction(
        () => document.querySelector('#gallery').open && document.querySelector('#full').naturalWidth > 0,
      )
      await p.keyboard.press('Escape')
      await p.waitForSelector('#gallery', { state: 'hidden' })
    }
    assert.deepEqual(errors, [])
    console.log(
      'PASS',
      flat ? '2D+touch' : 'WebGL',
      'isolated file, no network,',
      checks,
      'layouts,',
      total,
      'frames checked individually, 501 standing comparisons, 10 mark pairs, gallery, playback & tracking',
    )
  } finally {
    await browser.close()
  }
}
await run(false)
await run(true)
