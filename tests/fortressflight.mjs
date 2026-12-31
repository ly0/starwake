// Exercise the real Chrome page through the normal training entrance.
// The exhibition has no game socket, orders or writable training room.
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { openLobby } from '../output/作战训练/lobby.mjs'
import { trial } from './fortresssalvo.mjs'
import { reels, moments, span } from '../web/siege/course.js'

const lobby = await openLobby(0)
const root = lobby.origin + '/?yard=siege'
const errors = []
let chrome
try {
  chrome = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
  const p = await chrome.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN' })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Shader Error')) errors.push(m.text().slice(0, 200))
  })
  p.on('websocket', () => errors.push('unexpected socket'))
  p.on('request', (r) => {
    const url = new URL(r.url())
    if (
      url.origin !== lobby.origin ||
      r.method() !== 'GET' ||
      ['/galaxy.json', '/client.js'].includes(url.pathname)
    )
      errors.push(r.method() + ' ' + url.pathname)
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname)
  })
  const go = async (url) => {
    await p.goto(url, { waitUntil: 'domcontentloaded' })
    await p.waitForSelector('#battle[data-ready]', { timeout: 30000 })
  }
  const tick = async () =>
    p.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    )
  const at = async (time) =>
    p.waitForFunction((t) => document.querySelector('#seek').valueAsNumber === t, time, { timeout: 5000 })
  const playing = () => p.getAttribute('#battle', 'data-playing')
  const view = () => p.locator('#battle').screenshot({ animations: 'disabled', type: 'jpeg', quality: 83 })
  const press = async (key) => {
    await p.keyboard.press(key)
    await tick()
  }
  const range = await fetch(lobby.origin + '/music/corona.ogg', { headers: { Range: 'bytes=24-49' } })
  assert.equal(range.status, 206)
  assert.equal((await range.arrayBuffer()).byteLength, 26)
  // A late entry can encounter a cooling wake before it sees a live motor.
  for (const time of [21.31, 115.44, 21.31]) {
    await go(root + '#t=' + time)
    await at(time)
    await tick()
    assert.equal(await playing(), 'false')
  }
  // Scrub through both large impacts and back with motion reduced.
  for (const reduced of [false, true]) {
    await p.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
    for (const t of [68.62, 112.02, 113.5, 68.62]) {
      await go(root + '#t=' + t)
      await at(t)
      await tick()
      assert.equal(
        await p.getAttribute('#battle', 'data-exposure'),
        reduced || t === 113.5 ? null : 'white',
        'time ' + t + ' reduce ' + reduced,
      )
    }
  }
  await p.emulateMedia({ reducedMotion: 'no-preference' })
  await go(root + '#salvo')
  await p.waitForFunction(() => document.querySelector('#seek').valueAsNumber > 11)
  assert.equal(await playing(), 'true')
  await press('Space')
  assert.equal(await playing(), 'false')
  assert.equal(await p.locator('#items button').count(), reels.length)
  await p.waitForTimeout(820)
  const pictures = new Set()
  for (const [i, [start, key, title]] of reels.entries()) {
    await press(String(i + 1))
    await at(start)
    assert.equal(await p.textContent('#chapter'), title)
    assert.equal(new URL(p.url()).hash, '#' + key)
    await press('j')
    await at(moments[i])
    assert.equal(await playing(), 'false')
    assert.equal(await p.getAttribute('#items button[aria-current]', 'aria-current'), 'step')
    await press('h')
    assert(!(await p.isVisible('#toggle')))
    const image = await view()
    assert(image.length > 18000, title)
    pictures.add(image.toString('base64'))
    await press('h')
  }
  assert.equal(pictures.size, 9)
  const original = await view()
  await p.mouse.move(640, 340)
  await p.mouse.down()
  await p.mouse.move(734, 402, { steps: 4 })
  await p.mouse.up()
  await p.mouse.wheel(0, -103)
  await tick()
  assert(await p.isVisible('#reset'))
  assert(!(await view()).equals(original))
  await press('r')
  assert(!(await p.isVisible('#reset')))
  await p.click('#browse')
  await p.locator('#items button').nth(5).click()
  await at(62)
  await p.click('#moment')
  await at(moments[5])
  await p.click('#sound')
  await p.click('#speed')
  await p.click('#toggle')
  await p.waitForFunction(() => {
    const a = document.querySelector('#score')
    return a.readyState >= 2 && !a.paused && a.currentTime > 69.45
  })
  assert.equal(await p.locator('#score').evaluate((a) => a.playbackRate), 0.5)
  await press('ArrowRight')
  await p.waitForFunction(() => document.querySelector('#score').currentTime > 74)
  await p.click('#speed')
  assert.equal(await p.locator('#score').evaluate((a) => a.playbackRate), 0.25)
  await p.click('#guide')
  assert.equal(await playing(), 'false')
  assert(await p.locator('#score').evaluate((a) => a.paused))
  await p.click('#quality')
  assert.equal(await p.getAttribute('#battle', 'data-quality'), 'light')
  await press('Escape')
  assert.equal(await playing(), 'true')
  await press('m')
  assert(await p.locator('#score').evaluate((a) => a.paused))
  const box = await p.locator('#seek').boundingBox()
  await p.mouse.move(box.x + 29, box.y + 18)
  await p.mouse.down()
  await p.mouse.move(box.x + box.width * 0.86, box.y + 18, { steps: 4 })
  assert.equal(await playing(), 'false')
  await p.mouse.up()
  await tick()
  assert.equal(await playing(), 'true')
  assert.equal(await p.textContent('#chapter'), reels[8][2])
  await press('Space')
  await p.click('#prev')
  await at(89)
  await p.click('#next')
  await at(101)
  await press('ArrowLeft')
  await at(96)
  await go(root + '#t=109.85')
  await at(109.85)
  assert.equal(await playing(), 'false')
  assert.equal(await p.textContent('#chapter'), '天堡陷落')
  assert((await view()).length > 18000)
  await go(root + '#t=131.92')
  await at(131.92)
  assert.equal(await playing(), 'false')
  await press('Space')
  await at(span)
  assert.equal(await playing(), 'false')
  assert.equal(await p.textContent('#clock'), '02:12')
  await press('Space')
  await p.waitForFunction(() => document.querySelector('#seek').valueAsNumber < 1)
  assert.equal(await playing(), 'true')
  console.log('PASS nine chapters, pause, seek, orbit, quarter speed, sound, replay and quality')

  await press('Space')
  await trial(p)
  await p.close()
  const phone = await chrome.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  })
  phone.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 160))
  })
  phone.on('pageerror', (e) => errors.push(e.message))
  phone.on('websocket', () => errors.push('unexpected mobile socket'))
  await phone.goto(root + '#citadel')
  await phone.waitForSelector('#battle[data-ready]')
  assert.equal(await phone.getAttribute('#battle', 'data-playing'), 'false')
  assert.equal(await phone.getAttribute('#battle', 'data-quality'), 'light')
  await phone.tap('#browse')
  await phone.locator('#items button').nth(4).tap()
  await phone.waitForFunction(() => document.querySelector('#seek').valueAsNumber === 49)
  await phone.tap('#moment')
  await phone.waitForFunction((t) => document.querySelector('#seek').valueAsNumber === t, moments[4])
  await phone.touchscreen.tap(218, 277)
  assert(!(await phone.isVisible('#toggle')))
  await phone.touchscreen.tap(218, 277)
  assert(await phone.isVisible('#toggle'))
  for (const [width, height] of [
    [390, 844],
    [360, 740],
    [320, 575],
    [428, 851],
    [844, 390],
  ]) {
    await phone.setViewportSize({ width, height })
    const crop = await phone.evaluate(() =>
      [...document.querySelectorAll('.hud button')]
        .filter((el) => {
          const b = el.getBoundingClientRect()
          return b.width && (b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight)
        })
        .map((b) => b.id),
    )
    assert.deepEqual(crop, [], String(width))
  }
  assert.equal(lobby.rooms.size, 0)
  assert.deepEqual(errors, [])
  console.log('PASS lightweight touch, reduced motion, five sizes and zero exhibition rooms')
} finally {
  await chrome?.close()
  await lobby.close()
}
