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
  const run = { orders: [], launched: new Set(), missiles: new Set(), effects: [], collected: [] }
  flights.push(run)
  let last = 0
  ws.on('framesent', ({ payload }) => {
    if (typeof payload !== 'string' || payload[0] !== '{') return
    const { op, value, slot, charge, target, pulse, mode } = JSON.parse(payload)
    if (op === 'systemCycle') (run.racks ??= []).push([slot, value, charge, pulse])
    if (op === 'siegeOrder') (run.tactics ??= []).push(mode)
    if (op === 'slip') run.warp = target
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
    run.battle = m.siege
    for (const x of m.signals || []) {
      if (x.unit === 7847 && x.ship === run.id && x.mark === run.fort) run.launched.add(x.seq)
    }
    for (const h of m.hazards || []) {
      if (h.shape === 'daystar' && h.sender === run.id) run.daystar = true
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
  const progress = (step) =>
    p.waitForSelector('#stage[data-ready="true"][data-progress="' + step + '"]', {
      timeout: step === 3 ? 400000 : 30000,
    })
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
  assert.equal(one.tower, 1020000)
  assert.deepEqual(one.orders, [])
  assert.deepEqual(one.battle.strength, [56, 40])
  assert.equal(one.battle.tick, 0)
  assert.equal(one.battle.lead, one.id)
  assert(one.battle.hostile)
  await p.keyboard.press('l')
  await progress(1)
  // A capital weapon can be fitted without making a structure a legal
  // projector target. Neither the shortcut nor Escape can launch a round.
  await p.keyboard.press('F4')
  await frame.getByText(/定向末日只能攻击旗舰/).first().waitFor()
  assert.equal(await review.count(), 0)
  await p.keyboard.press('F1')
  await accept.waitFor()
  await review.getByText('结构 1,020,000').waitFor()
  const terms = await review.locator('dd').allTextContents()
  assert.match(terms[1], /75,000/)
  assert.match(terms[2], /动能超大型巡航导弹 × 3/)
  assert.match(terms[3], /14.8 秒/)
  const group = review.getByRole('checkbox', { name: /同型齐射/ })
  const repeat = review.getByRole('checkbox', { name: '连续齐射' })
  assert(await repeat.isChecked())
  await repeat.uncheck()
  await group.uncheck()
  await review.getByText('动能超大型巡航导弹 × 1').waitFor()
  await p.keyboard.press('Escape')
  await review.waitFor({ state: 'detached' })
  await p.keyboard.press('l')
  await progress(0)
  assert.deepEqual(one.orders, ['lock', 'unlock'])
  assert.equal(one.tower, 1020000)
  assert.equal(one.battle.tick, 0)
  assert(!one.launched.size && !one.missiles.size && !one.daystar)
  assert.equal(await world.getAttribute('data-pulses'), null)
  assert.deepEqual(one.ruins, [])
  assert(!(await p.isVisible('#loot-port')))
  await p.click('#exit')
  await p.click('#verify #confirm')
  await p.waitForSelector('#embark:enabled')
  await p.setViewportSize({ width: 390, height: 844 })
  await p.tap('#embark')
  await progress(0)
  await watchLight()
  const two = flights.at(-1)
  assert.notEqual(one, two)
  assert.deepEqual(two.orders, [])
  assert.equal(two.tower, 1020000)
  await frame.locator('#overview.collapsed').waitFor({ state: 'attached' })
  await frame.locator('#modules [data-flight="0"]').tap()
  await review.getByRole('button', { name: '锁定目标' }).tap()
  await progress(1)
  assert.deepEqual(two.orders, ['lock'])
  await accept.tap()
  await progress(2)
  await p.getByText(/巡航导弹　3 枚在途/).waitFor()
  assert(two.tower > 950000)
  assert.equal(two.launched.size, 3)
  assert.deepEqual(two.racks, [[0, 7847, 8006, 2], [1, 7847, 8006, 2], [2, 7847, 8006, 2]])
  assert(!two.daystar)
  const tactic = async (mode) => {
    const order = p.locator('#siege-fleet [data-direct="' + mode + '"]')
    await order.tap()
    await p.locator('[data-direct="' + mode + '"][aria-pressed="true"]').waitFor()
    assert.equal(two.battle.order, mode)
  }
  await tactic('screen')
  const personal = () => two.effects.filter((e) => e.victim === two.fort && e.source === two.id && e.amount > 0)
  for (let i = 0; i < 240 && personal().length < 3; i++) await wait(100)
  assert.deepEqual(personal().map((e) => e.parts), [[0, 0, 22859], [0, 0, 22859], [0, 0, 22859]])
  assert(two.tower > 900000 && !two.battle.result)
  assert.equal(two.ruins.length, 0)
  assert.equal(await world.getAttribute('data-pulses'), null)
  await tactic('cover')
  await p.getByText(/下轮齐射/).first().waitFor()
  await tactic('siege')
  assert.deepEqual(two.tactics, ['screen', 'cover', 'siege'])
  await progress(3)
  await frame.locator('#world[data-pulses]').waitFor()
  await frame.locator('#world[data-exposure]').waitFor({ state: 'detached' })
  assert.equal(await world.getAttribute('data-pulses'), '1')
  assert.deepEqual(two.orders, ['lock', 'systemCycle', 'systemCycle', 'systemCycle'])
  assert.equal(two.tower, undefined)
  assert.deepEqual([...two.missiles].sort(), [8324, 8325, 8327])
  const hits = two.effects.filter((e) => e.victim === two.id && e.source === two.fort && e.amount > 0)
  assert(hits.length > 0)
  const discharges = two.effects.filter((e) => e.burst?.shape === 'daystar')
  assert.equal(discharges.length, 0)
  const volleys = two.effects.filter((e) => e.source === two.id && e.victim === two.fort && e.effect === 'tide')
  const losses = two.effects.filter((e) => e.victim === two.fort && e.effect === 'shatter')
  assert.equal(losses.length, 1)
  assert(volleys.length >= 18 && two.launched.size >= 18)
  assert(volleys.every((e) => e.parts[2] > 0 && e.parts[2] <= 22859))
  assert.equal(two.battle.wave, 2)
  assert.equal(two.battle.result, 'won')
  assert(two.battle.tick > 180 * 5)
  assert(two.battle.strength[0] < 56 && two.battle.strength[1] < 56)
  assert(two.effects.some((e) => e.victim === two.fort && e.source !== two.id && e.amount > 0))
  assert.equal(await p.locator('#siege-fleet').isVisible(), false)
  assert.equal(two.ruins.length, 1)
  const [wreck] = two.ruins
  assert.equal(wreck.id, losses[0].wreck)
  assert.equal(wreck.badge, '有物资')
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
  const loot = p.locator('#loot-port')
  const hold = frame.locator('[data-port-ruin]')
  assert.equal(await loot.textContent(), '抵近')
  await loot.tap()
  await p.waitForSelector('#loot-port:disabled')
  assert.equal(two.warp, wreck.id)
  assert.equal(await hold.count(), 0)
  assert.deepEqual(two.collected, [])
  // Let the normal alignment and warp finish. The ship still has to
  // open the actual wreck and sign the asset transfer after arrival.
  await p.getByRole('button', { name: '拾取', exact: true }).waitFor({ timeout: 150000 })
  assert.equal(await hold.count(), 0)
  assert.deepEqual(two.collected, [])
  await loot.tap()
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
    'Chrome: XL siege, capital-only doomsday, cancelled review, sustained XL salvos, command changes and reinforcements, warp to wreck, touch controls, defensive salvos, flash and shared salvage passed',
  )
} finally {
  await chrome?.close()
  await lobby.close()
}
