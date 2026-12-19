// Exercise the offline chapter player and compare it to the shipped trace.
// No server, network requests, or pilot data are needed.
import { strict as assert } from 'node:assert'
import { readFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve, dirname } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const filename = resolve(process.argv[2] || 'docs/castoff.html')
const track = JSON.parse(await readFile('docs/castoff-track.json', 'utf8'))
const { samples, fps, frames } = track
assert.equal(fps, 60)
assert.equal(samples[0].f, 0)
assert.equal(samples.at(-1).action, 'docked')
assert.equal(samples.at(-1).cargo, 15)
assert(samples.every((a, i) => !i || (a.frame === samples[i - 1].frame + 1 && a.f > samples[i - 1].f)))
assert.deepEqual(
  samples.filter((a) => a.left).map((a) => [a.speed, a.left]),
  [
    [5, 5],
    [21, 4],
    [55, 3],
    [108, 2],
    [180, 1],
  ],
)
const launch = samples.filter((a) => a.action === 'castoff')
assert.deepEqual(
  launch.slice(0, 5).map((a) => a.speed),
  [1, 5, 14, 27, 45],
)
assert(launch.every((a, i) => !i || a.remaining <= launch[i - 1].remaining))
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
const errors = []
const dir = process.env.SW_TEST_ARTIFACTS
async function photo(page, tag) {
  if (!dir) return
  await mkdir(dir, { recursive: true })
  await page.screenshot({ path: resolve(dir, 'log-' + tag + '.jpg'), quality: 92, fullPage: true })
}
try {
  const page = await browser.newPage({ viewport: { width: 1420, height: 900 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (!r.url().startsWith('file:') && !r.url().startsWith('data:')) errors.push('non-local request')
  })
  page.setDefaultTimeout(5500)
  await page.goto(pathToFileURL(filename).href)
  await page.waitForFunction(() => document.querySelector('video').readyState >= 1)
  const d = await page.evaluate(() => JSON.parse(document.querySelector('#telemetry').textContent))
  assert.deepEqual({ ...d, video: track.video }, track)
  const hash = createHash('sha256')
    .update(await readFile(resolve(dirname(filename), d.video)))
    .digest('hex')
  assert.equal(hash, d.videoHash)
  assert(
    Math.abs((await page.evaluate(() => document.querySelector('video').duration)) - frames / fps) < 0.2,
  )
  await photo(page, 'poster')
  const goto = async (label) => page.locator('[data-label=' + label + ']').click()
  async function sample(a) {
    await page.waitForFunction(() => !document.querySelector('video').seeking)
    const at = await page.evaluate(() =>
      ['tick', 'speed', 'lock', 'cargo']
        .map((id) => document.getElementById(id).textContent)
        .concat(document.querySelector('video').currentTime),
    )
    assert.equal(Number(at[0].slice(1)), a.frame)
    assert.equal(+at[1], a.speed)
    assert.equal(at[2], a.left ? (a.left / track.hz).toFixed(1) + ' s' : a.locked ? '已锁定' : '—')
    assert.equal(at[3], a.cargo + ' 份')
    assert(Math.abs(at[4] - a.f / fps) < 0.027, [a.f, at[4]])
  }
  await goto('起步')
  await sample(launch[0])
  await page.click('#next')
  await sample(launch[1])
  await page.keyboard.press('ArrowLeft')
  await sample(launch[0])
  await goto('锁定')
  const q = samples.findIndex((a) => a.left)
  for (let j = 0; j <= 5; j++) {
    if (j) await page.keyboard.press('ArrowRight')
    await sample(samples[q + j])
    if (j === 1) await photo(page, 'lock')
  }
  await goto('停稳')
  await sample(samples.find((a) => a.action === 'docked' && a.cargo))
  await page.keyboard.press('Home')
  await sample(samples[0])
  await page.click('#audio')
  await page.click('#rate')
  await page.click('#go')
  await page.waitForFunction(() => {
    const el = document.querySelector('video')
    return !el.paused && el.muted && el.playbackRate === 0.5 && el.currentTime > 0.53
  })
  await page.click('#go')
  assert(await page.evaluate(() => document.querySelector('video').paused))
  const area = await page.locator('#trace canvas').boundingBox()
  await page.mouse.click(area.x + area.width * 0.62, area.y + area.height * 0.38)
  await page.waitForFunction(() => document.getElementById('phase').textContent === '接近矿石')
  await goto('制动')
  await sample(launch.find((a) => a.phase === 'brake'))
  for (const [width, height] of [
    [1680, 1050],
    [1280, 800],
    [1024, 768],
    [854, 800],
    [705, 1024],
    [414, 896],
    [375, 812],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
    const report = await page.evaluate(() => {
      const els = [
        ...document.querySelectorAll('button,aside .facts,aside .stat,.ruler,header,nav,.jump'),
      ]
      return {
        doc: document.documentElement.scrollWidth,
        bad: els
          .filter((el) => el.scrollWidth > el.clientWidth + 2)
          .map((el) => el.id || el.className || el.tagName),
      }
    })
    if ([320, 414, 1280, 1024, 854].includes(width)) await photo(page, 'w' + width)
    assert.deepEqual(report, { doc: width, bad: [] })
  }
  assert.deepEqual(errors, [])
  console.log(
    'PASS offline log, video hash, ' +
      samples.length +
      ' samples, 5 lock ticks, 8 layouts, seek, rate, single-step, no external requests',
  )
} finally {
  await browser.close()
}
