// Follow the actual training flagship all the way to its last signal.
// A spectator must never order a lock, fire, or inherit another ship.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { openLobby } from '../output/作战训练/lobby.mjs'
import { sceneDecoder } from '../web/stream.js'
import { observerScope } from '../web/flagbridge.js'
import { Vector3, Object3D, PerspectiveCamera } from 'three'
import { helmCamera } from '../web/spacehelm.js'

// The same deck computed in pilot and contact coordinates.
for (const units of [1, 10]) {
  const root = new Object3D()
  root.scale.setScalar(13.68 / units)
  const camera = new PerspectiveCamera()
  helmCamera(206, 5, units).apply(camera, root, 0, 1280, 720, 0)
  assert(Math.abs(camera.position.x + 1.58688) < 1e-5)
  assert(camera.position.y > 1.8 && camera.position.y < 2)
}
const allied = { id: 'A', name: 'friendly', distance: 25, livery: 73, kind: 'guard', hp: 10 }
const target = { id: 'B', name: 'rival', distance: 37, livery: 73, kind: 'pirate', hp: 9 }
const state = {
  id: 'me',
  selected: 'A',
  scene: { armada: { flags: ['A', 'B'] } },
  entities: [allied, target],
}
const actor = { visible: true, position: new Vector3(40, 4, 0) }
const actors = new Map([['B', { obj: actor }]])
const projection = observerScope('A')
const watch = (home) => projection(state, allied, { position: new Vector3(37, 0, 0) }, actors, home)
const snapshot = watch()
assert.deepEqual(snapshot.tally, [1, 1])
assert.equal(snapshot.selected, 'B')
assert.equal(snapshot.entities.length, 1)
assert.equal(snapshot.entities[0].distance, 5)
const pilotHull = { visible: true, position: new Vector3(37, 15, -8) }
assert.equal(watch(pilotHull).distance, 17)
assert.deepEqual(
  snapshot.entities.map((e) => e.id),
  ['me', 'B'],
)
assert.deepEqual(snapshot.tally, [1, 1])
pilotHull.visible = false
assert.deepEqual(
  watch(pilotHull).entities.map((e) => e.id),
  ['B'],
)
actor.visible = false
assert.equal(watch().entities.length, 0)
assert.equal(target.distance, 37)
assert.equal(state.selected, 'A')
const hall = await openLobby(0)
const out = process.env.SW_TEST_ARTIFACTS
if (out) await mkdir(out, { recursive: true })
let browser
try {
  browser = await chromium.launch({ channel: 'chrome' })
  const p = await browser.newPage({ viewport: { width: 1600, height: 900 }, locale: 'zh-CN' })
  const orders = [],
    errors = [],
    shields = new Set(),
    hull = new Set()
  let outcome = '',
    tick = 0
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Shader Error')) errors.push(m.text().slice(0, 300))
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(new URL(r.url()).pathname)
  })
  p.on('websocket', (socket) => {
    const decode = sceneDecoder()
    socket.on('framesent', ({ payload }) => {
      if (typeof payload === 'string') {
        const { op } = JSON.parse(payload)
        if (['lock', 'attack', 'cycle', 'board'].includes(op)) orders.push(op)
      }
    })
    socket.on('framereceived', ({ payload }) => {
      const m = decode(
        typeof payload === 'string'
          ? payload
          : payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength),
      )
      if (m?.type !== 'scene' || !m.armada) return
      const { flags, result } = m.armada
      tick = m.armada.tick
      const host = m.entities.find((e) => e.id === flags[0])
      if (host) {
        shields.add(String(host.shield || 0))
        hull.add(String(host.hp))
      }
      if (result) outcome = result
    })
  })
  await p.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText
    const observed = { ranges: new Set(), shields: new Set(), structure: new Set(), views: 0 }
    window.observerReadings = observed
    CanvasRenderingContext2D.prototype.fillText = function (value, x, y, ...args) {
      if (value === '永 昼 王 座') observed.views++
      if (x === 512 && y === 206 && /^恒火级.+ km$/.test(value)) observed.ranges.add(value)
      if (x === 164 && y === 79) observed.shields.add(String(value))
      if (x === 164 && y === 125) observed.structure.add(String(value))
      return original.call(this, value, x, y, ...args)
    }
  })
  const save = async (name) => {
    if (out) await p.screenshot({ path: join(out, 'flag-' + name + '.jpg'), quality: 95 })
  }
  await p.goto(hall.origin + '/?yard=armada')
  await p.locator('#embark:enabled').click()
  await p.waitForSelector('#stage.scenic[data-ready=true]')
  await p.waitForSelector('#battle-opening', { state: 'hidden' })
  const pilot = await (await p.locator('#game').elementHandle()).contentFrame()
  const flag = p.locator('[data-shot=flag]')
  const mode = async (k) => pilot.locator('#world' + k).waitFor({ state: 'attached', timeout: 12000 })
  const choose = async (name) => {
    await p.mouse.move(191, 157)
    await p.locator('[data-shot=' + name + ']').click()
    await p.waitForSelector('[data-shot=' + name + '][aria-pressed=true]')
  }
  await choose('flag')
  await mode('[data-flag-deck]')
  await pilot.waitForFunction(() => observerReadings.views >= 7)
  await save('helm')
  await choose('seat')
  await mode(':not([data-flag-deck]):not([data-armada])')
  await choose('flag')
  await mode('[data-flag-deck]')
  await p.locator('#take-helm').click()
  await mode('[data-armada=bridge]:not([data-flag-deck])')
  await p.locator('#watch-battle').click()
  await choose('flag')
  await mode('[data-flag-deck]')
  await p.mouse.move(627, 338)
  await p.mouse.down()
  await p.mouse.move(756, 332, { steps: 8 })
  await p.mouse.up()
  await p.waitForTimeout(432)
  await save('wing')
  await p.keyboard.press('Home')
  await pilot.waitForFunction(() => observerReadings.shields.size >= 4, null, { timeout: 52000 })
  await save('combat')
  assert.equal(await flag.getAttribute('aria-pressed'), 'true')
  // Wait while the live room advances. Do not substitute a timer
  // or an absent contact for the confirmed outcome.
  await pilot.locator('#world[data-armada=loss]').waitFor({ state: 'attached', timeout: 128000 })
  assert.equal(outcome, 'lost')
  await mode(':not([data-flag-deck])')
  await flag.waitFor({ state: 'hidden' })
  await p.waitForTimeout(1110)
  await save('break')
  const readings = await pilot.evaluate(() => ({
    count: observerReadings.views,
    ranges: [...observerReadings.ranges],
    shields: [...observerReadings.shields],
    structure: [...observerReadings.structure],
  }))
  assert(readings.ranges.length > 2)
  console.log(
    'PASS ship to flagship ranges',
    readings.ranges.length,
    readings.ranges[0],
    readings.ranges.at(-1),
  )
  assert(readings.count > 100 && readings.structure.length >= 3)
  assert(readings.structure.every((n) => hull.has(n)))
  assert(readings.shields.every((n) => shields.has(n)))
  await p.waitForSelector('#stage.scenic.ended #again:visible', { timeout: 19000 })
  await p.locator('#again').click()
  await p.waitForSelector('#stage.scenic:not(.ended)[data-ready=true]')
  await mode('[data-armada^=shot-]:not([data-flag-deck])')
  await flag.waitFor({ state: 'visible' })
  assert.equal(await flag.getAttribute('aria-pressed'), 'false')
  assert.deepEqual(orders, [])
  assert.deepEqual(errors, [])
  console.log(
    'PASS allied flagship observation, reported shield and structure, automatic exit, replay',
    readings.count,
    readings.shields.length,
    readings.structure.length,
  )
} finally {
  await browser?.close()
  await hall.close()
}
