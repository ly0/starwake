// Real controls and server traffic on two disposable grids. No scene
// injection, synthetic effects or writes to a normal pilot's account.
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'
import { chromium } from 'playwright'
import { sceneDecoder } from '../web/stream.js'
import { openLobby } from '../output/作战训练/lobby.mjs'

process.umask(0o077)
const lobby = await openLobby(0)
const { rooms, origin } = lobby
const issues = []
const flights = []
let chrome
const local = (url) => {
  const u = new URL(url)
  return (
    ['blob:', 'data:'].includes(u.protocol) ||
    u.origin === origin ||
    [...rooms.values()].some((r) => r.live?.origin === u.origin.replace('ws:', 'http:'))
  )
}
function observe(ws) {
  assert(local(ws.url()))
  const decode = sceneDecoder({ privateFix: true })
  const run = { orders: [], missiles: new Set(), effects: [], collected: [] }
  flights.push(run)
  let last = 0
  ws.on('framesent', ({ payload }) => {
    if (typeof payload !== 'string' || payload[0] !== '{') return
    const { op } = JSON.parse(payload)
    if (['lock', 'unlock', 'systemCycle'].includes(op)) run.orders.push(op)
  })
  ws.on('framereceived', ({ payload }) => {
    const m = decode(
      typeof payload === 'string'
        ? payload
        : payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength),
    )
    const pilot = m?.type === 'self' ? m : m?.owner
    if (pilot?.id) run.id = pilot.id
    if (m?.type === 'workshop' && m.done === 'yardRelease')
      run.collected.push([m.item, m.cargo?.[m.item], m.room])
    if (m?.type !== 'scene') return
    const wall = m.entities?.find((e) => e.kind === 'habitat' && e.variant === 5340)
    run.ruins = m.entities?.filter((e) => e.kind === 'wreck' && e.variant === 5340)
    if (wall) run.fort ??= wall.id
    run.tower = wall?.hp
    for (const h of m.hazards || []) {
      if (h.shape === 'daystar' && h.sender === run.id && h.mark === run.fort) run.charge ??= performance.now()
      if (h.shape === 'batteryMissile' && h.sender === run.fort && h.mark === run.id) run.missiles.add(h.weapon)
    }
    for (const e of m.effects || []) {
      if (e.seq <= last) continue
      last = e.seq
      if (e.burst?.shape === 'daystar' || e.victim === run.fort || e.source === run.fort) run.effects.push(e)
    }
  })
}

try {
  chrome = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--enable-unsafe-swiftshader'] })
  const ctx = await chrome.newContext({
    locale: 'zh-CN',
    viewport: { width: 1600, height: 950 },
    hasTouch: true,
    reducedMotion: 'no-preference',
    serviceWorkers: 'block',
  })
  const p = await ctx.newPage()
  p.setDefaultTimeout(25000)
  p.on('pageerror', (e) => issues.push(e.message))
  p.on('request', (r) => {
    if (!local(r.url())) issues.push('unexpected external request')
  })
  p.on('response', (r) => {
    if (r.status() >= 400) issues.push(r.status() + ' ' + new URL(r.url()).pathname)
  })
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('GL_INVALID'))
      issues.push('rendering error ' + m.text().slice(0, 70))
  })
  p.on('websocket', observe)
  await p.goto(origin + '/?yard=siege#citadel')
  await p.click('#pilot-titan')
  await p.waitForURL(origin + '/?yard=titan')
  await p.click('#embark')
  const progress = (step) => p.waitForSelector('#stage[data-ready="true"][data-progress="' + step + '"]')
  const frame = p.frameLocator('#game')
  const review = frame.locator('#siege-order[open]')
  const accept = review.getByRole('button', { name: '确认开火' })
  const world = frame.locator('#world')
  const watchLight = () =>
    world.evaluate((el) => {
      const observer = new MutationObserver((changes) => {
        for (const c of changes)
          if (c.oldValue === null) el.dataset.pulses = String(1 + Number(el.dataset.pulses || 0))
      })
      observer.observe(el, { attributes: true, attributeOldValue: true, attributeFilter: ['data-exposure'] })
    })
  await progress(0)
  await watchLight()
  const one = flights.at(-1)
  assert.equal(one.tower, 68400)
  assert.deepEqual(one.orders, [])
  await p.keyboard.press('l')
  await progress(1)
  await p.keyboard.press('F1')
  await accept.waitFor()
  await review.getByText('结构 68,400').waitFor()
  const terms = await review.locator('dd').allTextContents()
  assert.match(terms[1], /75,000/)
  assert.match(terms[2], /50,000/)
  assert.match(terms[3], /32,500/)
  await p.keyboard.press('Escape')
  await review.waitFor({ state: 'detached' })
  assert.deepEqual(one.orders, ['lock'])
  await p.keyboard.press('F1')
  await accept.click()
  await progress(2)
  await frame.locator('#world[data-daystar="charge"]').waitFor()
  assert(one.charge)
  await p.keyboard.press('l')
  await p.waitForSelector('#stage.siege-finished')
  await wait(Math.max(0, one.charge + 13000 - performance.now()))
  assert.deepEqual(one.orders, ['lock', 'systemCycle', 'unlock'])
  assert.equal(one.tower, 68400)
  assert(!one.effects.some((e) => e.victim === one.fort || e.burst?.shape === 'daystar'))
  assert.equal(await frame.locator('#world[data-rupture="citadel"]').count(), 0)
  assert.equal(await world.getAttribute('data-pulses'), null)
  assert.deepEqual(one.ruins, [])
  assert(!(await p.isVisible('#loot-port')))
  assert.equal(await p.locator('#panel').textContent(), '再战')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.tap('#panel')
  await progress(0)
  await watchLight()
  const two = flights.at(-1)
  assert.notEqual(one, two)
  assert.deepEqual(two.orders, [])
  assert.equal(two.tower, 68400)
  await frame.locator('#overview.collapsed').waitFor({ state: 'attached' })
  await frame.locator('#modules [data-flight="0"]').tap()
  await review.getByRole('button', { name: '锁定目标' }).tap()
  await progress(1)
  assert.deepEqual(two.orders, ['lock'])
  await accept.tap()
  await progress(2)
  await frame.locator('#world[data-daystar="charge"]').waitFor()
  await progress(3)
  await frame.locator('#world[data-pulses]').waitFor()
  await frame.locator('#world[data-exposure]').waitFor({ state: 'detached' })
  assert.equal(await world.getAttribute('data-pulses'), '1')
  assert.deepEqual(two.orders, ['lock', 'systemCycle'])
  assert.equal(two.tower, undefined)
  assert.deepEqual([...two.missiles].sort(), [8324, 8325, 8327])
  const hits = two.effects.filter((e) => e.victim === two.id && e.source === two.fort && e.amount > 0)
  assert(hits.length > 0)
  const discharges = two.effects.filter((e) => e.burst?.shape === 'daystar')
  assert.equal(discharges.length, 1)
  assert.equal(discharges[0].burst.weapon, 7651)
  const impact = two.effects.filter((e) => e.source === two.id && e.victim === two.fort)
  assert.deepEqual(
    impact.map((e) => e.effect),
    ['nova', 'shatter'],
  )
  assert.deepEqual(impact[0].parts, [0, 0, 68400])
  assert.match(await p.locator('#metrics').textContent(), /68,400/)
  assert.equal(two.ruins.length, 1)
  const [wreck] = two.ruins
  assert.equal(wreck.id, impact[1].wreck)
  assert.equal(wreck.badge, '可拾取')
  assert(wreck.immortal && wreck.ttl > 7100 && wreck.ttl <= 7200)
  for (const width of [320, 360, 390]) {
    await p.setViewportSize({ width, height: 844 })
    const clipped = await p.locator('.strip').evaluate((bar) =>
      [...bar.querySelectorAll('button:not([hidden]), #metrics, #tip')]
        .filter((e) => !e.clientWidth || e.scrollWidth > e.clientWidth + 1 || e.offsetLeft + e.offsetWidth > innerWidth)
        .map((e) => e.id),
    )
    assert.deepEqual(clipped, [], 'siege strip at width ' + width)
  }
  await p.tap('#loot-port')
  const hold = frame.locator('[data-port-ruin]')
  await hold.getByText('12,340 m³', { exact: true }).waitFor()
  assert.match(await hold.innerText(), /舱容不足/)
  await hold.getByRole('button', { name: '拾取' }).and(hold.locator('button:enabled')).first().tap()
  const commit = frame.locator('[data-cmd="commit"]')
  await commit.waitFor()
  assert.deepEqual(two.collected, [])
  await commit.tap()
  await hold.getByText('8,340 m³', { exact: true }).waitFor()
  assert.deepEqual(two.collected, [[5372, 1, 8340]])
  assert(!/溯流 长距索引阵列 II/.test(await hold.innerText()))
  assert.equal(await world.getAttribute('data-pulses'), '1')
  await p.tap('#exit')
  await p.waitForSelector('#embark:enabled')
  for (let i = 0; i < 60 && rooms.size; i++) await wait(100)
  assert.equal(rooms.size, 0)
  assert.deepEqual(issues, [])
  console.log(
    'Chrome: XL siege, cancelled review, broken lock, retry, touch controls, defensive salvos, flash and shared salvage passed',
  )
} finally {
  await chrome?.close()
  await lobby.close()
}
