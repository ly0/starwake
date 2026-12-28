// Enter from the normal flight lobby. The player can inspect the two
// working lines from the pad without taking a ship into a closed bay.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { openLobby } from '../output/作战训练/lobby.mjs'

import { cargoDeck, nextCargoView, towerKeys } from '../web/factorymark.js'

const port = { terminal: {}, ports: { built: 3 } }
const ground = { phase: 'ground', surface: { site: 0 }, service: [{}, {}], crew: [{}, {}, {}, {}] }
assert(cargoDeck(port, ground))
for (const patch of [
  { phase: 'air' },
  { surface: { site: -1 } },
  { surface: { site: 1 } },
  { crew: [] },
  { service: [] },
])
  assert(!cargoDeck(port, { ...ground, ...patch }))
assert(!cargoDeck({ ...port, ports: { built: 2 } }, ground))
assert(!cargoDeck({ ports: { built: 1 } }, ground))
assert.deepEqual([0, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(nextCargoView), [9, 10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])

const lobby = await openLobby(0)
const folder = process.env.SW_TEST_ARTIFACTS
const errors = []
let browser
try {
  if (folder) await mkdir(folder, { recursive: true })
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
  const p = await browser.newPage({ locale: 'zh-CN', viewport: { width: 1512, height: 984 }, hasTouch: true })
  p.setDefaultTimeout(17400)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-222))
  })
  const shot = async (name) => {
    await p.waitForTimeout(533)
    if (folder) await p.screenshot({ path: join(folder, name + '.jpg'), quality: 98 })
  }
  await p.goto(lobby.origin + '/?yard=tidal&sky=dawn')
  await p.click('#embark:enabled')
  await p.waitForSelector('#stage[data-ready=true]', { timeout: 35000 })
  const f = p.frames().find((frame) => frame !== p.mainFrame())
  const key = (k) => p.keyboard.press(k)
  const cargo = f.locator('.da-posts [data-air=lookCargo]')
  const mill = f.locator('.da-posts [data-air=inspectMill]')
  const gallery = f.locator('.da-posts [data-air=galleryView]')
  const pin = f.locator('.da-posts [data-air=pinView]')
  const deck = f.locator('.da-posts [data-air=walkView]')
  const fits = (button) =>
    button.evaluate((b) => {
      const r = b.getBoundingClientRect()
      return (
        r.x >= 0 &&
        r.right <= innerWidth &&
        r.bottom <= innerHeight &&
        b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      )
    })
  const tower = f.locator('.da-posts [data-air=towerView]')
  const pause = f.locator('.da-posts [data-air=holdTower]')
  const stops = towerKeys.map((n) => f.locator('.da-posts [data-air="tower' + n + '"]'))
  const holds = (paused) => f.waitForFunction(
    (label) => document.querySelector('.da-posts [data-air=holdTower] span')?.textContent === label,
    paused ? '继续' : '暂停',
  )
  const survey = async (n) => {
    await f.waitForSelector('.da-posts.da-survey [data-air="tower' + n + '"][aria-pressed=true]')
    assert(!(await tower.isVisible()) && !(await gallery.isVisible()) && !(await deck.isVisible()))
    assert(await f.locator('.da-touch').evaluate((node) => node.hidden))
    assert.equal(await cargo.locator('span').textContent(), '回舰')
    for (const b of [...stops, pause, cargo]) assert(await fits(b), await b.textContent())
    assert.equal(await f.locator('.da-posts.da-survey button:visible[aria-pressed=true]').count(), 1)
    assert.equal(await f.getAttribute('#sw-landing', 'data-phase'), 'ground')
  }
  const confirms = async (title, corridor = false, bearing = false, walking = false) => {
    await f.waitForFunction(
      (title) => document.querySelector('.da-posts [data-air=lookCargo] span')?.textContent === title,
      title,
    )
    assert((await cargo.isVisible()) && !(await mill.isVisible()))
    assert(await fits(cargo), title)
    assert(await fits(tower), '塔冠')
    assert(!(await pause.isVisible()))
    const observing = title !== '货桥'
    assert.equal(await gallery.isVisible(), observing)
    assert.equal(await pin.isVisible(), observing)
    assert.equal(await deck.isVisible(), observing)
    if (observing) {
      assert(await fits(pin), '轴座')
      assert(await fits(deck), '步道')
      assert.equal(await deck.getAttribute('aria-pressed'), String(walking))
      assert.equal(await pin.getAttribute('aria-pressed'), String(bearing))
      assert(await fits(gallery), '值班廊')
      assert.equal(await gallery.getAttribute('aria-pressed'), String(corridor))
    }
    assert.equal(await f.locator('.da-touch').evaluate((node) => node.hidden), observing)
    if (await p.evaluate(() => innerWidth <= 900 || innerHeight <= 600)) {
      for (const panel of ['.da-tele', '.da-ranging'])
        assert.equal(await f.locator(panel).isVisible(), !observing)
    }
  }
  try {
    await f.click('#sw-landing.da-ready [data-air=launch]:enabled')
    await f.waitForSelector('#sw-landing[data-phase=air]', { timeout: 80000 })
    assert(!(await cargo.isVisible()) && !(await tower.isVisible()))
    await key('f')
    await f.waitForSelector('#sw-landing[data-phase=ground]', { timeout: 32000 })
    await confirms('货桥')
    await shot('berth')
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await key('5')
    await survey(1)
    await holds(true)
    await p.waitForFunction(() => document.querySelector('#tip')?.textContent.includes('跟车'))
    assert.match(await p.innerText('#tip'), /低飞.*高飞.*换向/)
    const progress = await p.getAttribute('#stage', 'data-progress')
    await key('5')
    await holds(false)
    await p.emulateMedia({ reducedMotion: 'no-preference' })
    const screen = await f.locator('#sw-landing .da-sky').boundingBox()
    const x = screen.x + screen.width / 2, y = screen.y + screen.height / 2
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x - 58, y + 16, { steps: 4 })
    await p.mouse.up()
    await p.mouse.wheel(0, -130)
    await holds(true)
    await pause.click()
    await holds(false)
    for (const n of [2, 3, 4, 6, '-', '=', 1]) {
      await key(String(n))
      await survey(n)
      if (n === 6 || n === '-' || n === '=') {
        await key('5')
        await holds(true)
        await shot(n === 6 ? 'riser' : n === '-' ? 'low' : 'high')
        await key('5')
        await holds(false)
        if (n !== 6) {
          await key(n)
          await survey(n)
          await f.waitForFunction(() => document.querySelector('[data-read=stopclock]')?.textContent.includes('迎面'))
          await shot(n === '-' ? 'low-front' : 'high-front')
          await key(n)
          await f.waitForFunction(() => document.querySelector('[data-read=stopclock]')?.textContent.includes('跟飞'))
        }
      }
    }
    await key('u')
    await f.waitForSelector('#sw-landing.da-hidden')
    await key('3')
    await shot('tower')
    await key('u')
    await survey(3)
    assert.equal(await p.getAttribute('#stage', 'data-progress'), progress)
    await key('9')
    await confirms('货桥')
    await p.waitForFunction(() => !document.querySelector('#tip')?.textContent.includes('跟车'))
    await key('9')
    await confirms('索道')
    await shot('traffic')
    await key('u')
    await shot('ore')
    await key('9')
    await shot('sling')
    await p.waitForTimeout(1425)
    await shot('along')
    await key('u')
    await confirms('回舰')
    await shot('cable')
    await gallery.click()
    await confirms('回舰', true)
    await key('u')
    await shot('crew')
    await key('u')
    await confirms('回舰', true)
    await key('9')
    await confirms('货桥')
    for (const [width, height] of [
      [320, 690],
      [390, 844],
      [844, 390],
      [1512, 984],
    ]) {
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(571)
      await confirms('货桥')
      await cargo.tap()
      await confirms('索道')
      await shot('bridge-' + width)
      await gallery.tap()
      await confirms('回舰', true)
      await shot('corridor-' + width)
      await pin.tap()
      await confirms('回舰', false, true)
      await shot('bearing-' + width)
      await deck.tap()
      await confirms('回舰', false, false, true)
      await shot('walk-' + width)
      await deck.tap()
      await confirms('索道')
      await deck.tap()
      await confirms('回舰', false, false, true)
      await gallery.tap()
      await confirms('回舰', true)
      await gallery.tap()
      await confirms('索道')
      await cargo.tap()
      await confirms('回舰')
      await shot('sling-' + width)
      await tower.tap()
      await survey(1)
      for (const n of [2, 3, 4, 6, '-', '=']) {
        const choice = stops[towerKeys.indexOf(n)]
        await choice.tap()
        await survey(n)
        if (n === '=') {
          await choice.tap()
          await f.waitForFunction(() => document.querySelector('[data-read=stopclock]')?.textContent.includes('迎面'))
        }
      }
      await pause.tap()
      await holds(true)
      await shot('survey-' + width)
      const clear = f.locator('.da-audio [data-air=hud]')
      assert(await fits(clear))
      await clear.tap()
      await f.waitForSelector('#sw-landing.da-hidden')
      await f.locator('#sw-landing .da-sky').tap()
      await f.waitForSelector('#sw-landing:not(.da-hidden)')
      await survey('=')
      await holds(true)
      await cargo.tap()
      await confirms('货桥')
      await cargo.tap()
      await confirms('索道')
      await pin.tap()
      await confirms('回舰', false, true)
      await pin.tap()
      await confirms('索道')
      await pin.tap()
      await confirms('回舰', false, true)
      await key('Home')
      await confirms('货桥')
    }
    await key('7')
    await mill.waitFor({ state: 'visible' })
    assert(!(await cargo.isVisible()))
    await key('9')
    assert(!(await cargo.isVisible()))
    await key('7')
    await confirms('货桥')
    await key('9')
    await confirms('索道')
    await pin.click()
    await confirms('回舰', false, true)
    await key('9')
    await confirms('货桥')
    await key('9')
    await confirms('索道')
    await pin.click()
    await confirms('回舰', false, true)
    await tower.click()
    await survey(1)
    await key('w')
    await f.waitForSelector('#sw-landing:not([data-phase=ground])')
    assert(!(await tower.isVisible()) && !(await pause.isVisible()))
    assert(!(await cargo.isVisible()))
    assert(!(await gallery.isVisible()) && !(await pin.isVisible()) && !(await deck.isVisible()))
    await p.click('#exit')
    if (await p.isVisible('#confirm')) await p.click('#confirm')
    await p.waitForSelector('#embark:enabled')
    assert.deepEqual(errors, [])
    console.log(
      'PASS wharf camera, bearing, walk boards, ropeway, tower, reduced motion, touch, factory, takeoff and exit',
      browser.version(),
    )
  } catch (e) {
    await shot('failure')
    console.error(errors.slice(-4))
    throw e
  }
} finally {
  await browser?.close()
  await lobby.close()
}
