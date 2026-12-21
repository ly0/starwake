// Run with --source on a clean checkout. The isolated exercise starts a
// disposable universe, 15 networked escorts and one normal Chrome client.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { openLobby } from '../output/作战训练/lobby.mjs'

const dir = process.env.SW_TEST_ARTIFACTS
if (dir) await mkdir(dir, { recursive: true })
const lobby = await openLobby(0)
let browser, page
async function shot(key) {
  if (dir) await page.screenshot({ path: join(dir, key + '.jpg'), quality: 95 })
}
try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-gpu', '--enable-unsafe-swiftshader', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
  })
  page = await browser.newPage({ locale:'zh-CN', viewport:{ width:1640, height:976 } })
  const errors = []
  let escort = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', async (r) => {
    if (r.status() >= 400) errors.push(r.status())
    if (new URL(r.url()).pathname === '/sync' && r.ok()) {
      const report = await r.json().catch(() => ({}))
      if (report.seats?.length) escort = report.seats
    }
  })
  function quiet() {
    assert.equal(escort.length, 15)
    assert(escort.every((v) => v.here && !v.active && !v.waiting && v.attacks === 0))
  }
  await page.goto(lobby.origin + '/?plan=22')
  await page.click('#embark:enabled')
  const f = await (await page.waitForSelector('#space iframe')).contentFrame()
  await f.waitForSelector('[data-cmd=opLeave]:visible')
  await page.waitForFunction(() => document.querySelector('#flock').textContent.includes('编组 15'))
  await f.waitForSelector('#mooring-seal .mooring-hold', { state:'detached' })
  await f.click('[data-cmd=opLeave]:visible')
  await f.waitForSelector('[data-cmd=opLeave]', { state:'hidden' })
  await page.click('#show')
  await f.click('.op-buttons [data-meta*="launch"]:enabled')
  await page.click('#modes [data-order=wait]')
  await page.waitForFunction(() => document.querySelector('#flock').textContent.includes('抵达 15'),
    null, { timeout:320000 })
  console.log('PASS 15 escorts on scene')
  quiet()
  const aim = (n) => f.locator('#incident .op-pins [data-op-target][data-shootable=true]')
    .filter({ hasText:'相位反射器 0' + n }).first()
  async function mark(n) {
    await aim(n).click()
    const target = await aim(n).getAttribute('data-op-target')
    await page.keyboard.press('Shift+z')
    await f.waitForFunction((n) => document.querySelector('#fleet-bar strong')?.textContent === 'B' + n &&
      document.querySelector('#fleet-bar [data-call=answer]')?.textContent === '撤回 11', n, { timeout:9000 })
    assert.equal(await aim(n).getAttribute('data-fleet-mark'), 'B' + n)
    assert.equal(await f.locator('#locks [data-contact]').count(), 0)
    quiet()
    return target
  }
  const first = await mark(1)
  await page.waitForTimeout(850)
  await shot('signal')
  const second = await mark(2)
  await f.click('#fleet-bar [data-call=desk]')
  const card = f.locator('#fleet-calls article').last()
  await card.locator('[data-call=pick]').hover()
  await f.waitForSelector('#incident .op-pins [data-fleet-mark=B1][data-linked]')
  assert.equal(await f.locator('#incident .op-pins .is-active').getAttribute('data-op-target'), second)
  await page.waitForTimeout(510)
  await shot('list')
  await card.locator('[data-call=lock]').click()
  await f.waitForSelector('#locks [data-acquiring="' + first + '"]')
  assert.equal(await f.locator('#incident .op-pins .is-active').getAttribute('data-op-target'), second)
  await shot('locking')
  await f.waitForSelector('#locks [data-locked="' + first + '"]', { timeout:27000 })
  await page.mouse.move(12, 12)
  await page.waitForTimeout(500)
  await shot('locked')
  quiet()
  for (const [width, height] of [[1366,768], [1120,653], [1920,1080]]) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(680)
    const overlaps = await f.evaluate(() => {
      const b = document.querySelector('#fleet-calls').getBoundingClientRect()
      return ['#radio','#mission','#incident','#overview','#locks','#banner'].filter((q) => {
        const r = document.querySelector(q)?.getBoundingClientRect()
        return r && Math.min(b.right,r.right) - Math.max(b.left,r.left) > 0 &&
          Math.min(b.bottom,r.bottom) - Math.max(b.top,r.top) > 0
      })
    })
    await shot('layout-' + width)
    assert.deepEqual(overlaps, [], 'report obscures a control at ' + width + ' px ' + overlaps)
  }
  await card.locator('[data-call=answer]').click()
  await f.waitForSelector('[data-fleet-mark=B1]', { state:'detached' })
  await f.click('#fleet-calls [data-call=past]')
  await f.waitForSelector('#fleet-calls article[data-over] em:text("已撤回")')
  await f.click('#fleet-calls [data-call=hide]')
  await f.click('#fleet-bar [data-call=pick]')
  await f.waitForSelector('#rows .active[data-fleet-mark=B2]')
  await page.waitForTimeout(580)
  await shot('respond')
  await f.waitForSelector('#fleet-bar', { state:'hidden', timeout:67000 })
  assert.equal(await f.locator('[data-fleet-mark]').count(), 0)
  assert.equal(await f.locator('#locks [data-locked="' + first + '"]').count(), 1)
  assert.equal(await f.locator('#incident .op-pins [data-armed=true]').count(), 0)
  quiet()
  console.log('PASS 11 receipts per mark, secondary squad excluded, no fire, cross-highlighting, lock, layout, withdrawal, expiry')
  await page.click('#back')
  await page.click('#leave')
  await page.waitForSelector('#embark:enabled')
  assert.deepEqual(errors, [])
} catch (e) {
  if (page) await shot('failure').catch(() => {})
  throw e
} finally {
  await browser?.close()
  await lobby.close()
}
