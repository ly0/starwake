// Use the public course, its actual iframe and an independent decoder.
// The exercise coach can aim the camera and select, never lock or attack.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { openLobby } from '../output/作战训练/lobby.mjs'
import { sceneDecoder } from '../web/stream.js'

const opts = new Set(process.argv.slice(2))
const idle = opts.has('--watch'),
  full = idle || opts.has('--outcome'),
  touch = opts.has('--touch')
const calm = opts.has('--calm'),
  saver = opts.has('--saver')
const folder = process.env.SW_TEST_ARTIFACTS
if (folder) await mkdir(folder, { recursive: true })
const hall = await openLobby(0)
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-gpu', '--enable-unsafe-swiftshader'],
  })
  const context = await browser.newContext({
    locale: 'zh-CN',
    hasTouch: touch,
    viewport: touch ? { width: 390, height: 844 } : { width: 1600, height: 900 },
    reducedMotion: calm ? 'reduce' : 'no-preference',
  })
  if (saver)
    await context.addInitScript(() => {
      localStorage.swSaver = 'true'
    })
  const p = await context.newPage()
  const errors = [],
    commands = [],
    runs = []
  const order = () => commands.filter((op) => ['attack', 'cycle', 'lock'].includes(op))
  p.on('pageerror', (e) => errors.push(e.name))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('Shader Error')) errors.push('console error')
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push('response ' + r.status())
  })
  p.on('websocket', (ws) => {
    const decode = sceneDecoder()
    let run, pilot
    ws.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return
      const { op } = JSON.parse(payload)
      if (op) commands.push(op)
    })
    ws.on('framereceived', ({ payload }) => {
      const m = decode(
        typeof payload === 'string'
          ? payload
          : payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength),
      )
      if (!m) return
      if (m.type === 'self' || m.owner) pilot = m.owner || m
      if (m.type !== 'scene' || !m.armada) return
      const { flags, tick, result } = m.armada
      if (!run) {
        run = {
          initial: m.entities.filter((e) => e.livery === 73).length,
          escort: m.armada.escort,
          flags: [new Set(), new Set()],
          shield: pilot?.shield,
          shots: new Set(),
          salvage: new Set(),
        }
        runs.push(run)
      }
      run.shield ??= pilot?.shield
      for (const [side, id] of flags.entries()) {
        const flag = m.entities.find((e) => e.id === id)
        if (flag) {
          const hp = Math.ceil(100 * flag.hp / flag.maxHp)
          run.flags[side].add([flag.shield || 0, hp].join('/'))
        }
      }
      run.tick = tick
      run.result = result
      run.firing ||= pilot?.fire === flags[1]
      run.hit ||= pilot?.shield < run.shield
      for (const fx of m.effects || []) {
        if (fx.amount) run.shots.add(fx.effect)
        if (fx.effect === 'shatter' && fx.wreck) run.salvage.add(fx.victim)
      }
      if (result) run.sunk = run.salvage.has(flags[result === 'held' ? 1 : 0])
    })
  })
  const ready = () =>
    p.waitForSelector('#stage.armada.scenic[data-ready=true][data-progress="0"]:not(.ended)', {
      timeout: 20000,
    })
  const frame = p.frameLocator('#game')
  const world = (selector) =>
    frame.locator('#world' + selector).waitFor({ state: 'attached', timeout: 12000 })
  const take = (selector) => (touch ? p.locator(selector).tap() : p.locator(selector).click())
  const still = async (label) => {
    if (folder) await p.screenshot({ path: join(folder, label + '.jpg'), quality: 94 })
  }
  const press = (k) => p.keyboard.press(k)
  const checkView = () => world(saver || calm ? '[data-armada=wide]' : '[data-armada^="shot-"]')
  await p.goto(hall.origin + '/?yard=armada')
  await p.waitForSelector('#embark:enabled')
  assert.equal(await p.locator('#location').innerText(), '曙光星系 I · 白昼舰队')
  assert.equal(hall.rooms.size, 0)
  const opening = p.locator('#battle-opening')
  const enter = async (button) => {
    await take(button)
    await opening.waitFor({ state: 'visible' })
    assert.equal(await opening.getAttribute('aria-hidden'), 'false')
    assert(await opening.evaluate((e) => {
      const b = e.getBoundingClientRect()
      return b.left === 0 && b.top === 0 && b.width >= innerWidth && b.height >= innerHeight
    }))
    await ready()
    await checkView()
    await opening.waitFor({ state: 'hidden' })
    assert.equal(await opening.getAttribute('aria-hidden'), 'true')
  }
  await enter('#embark')
  assert.equal(runs.length, 1)
  const battle = runs[0]
  assert.equal(battle.initial, 112)
  assert.deepEqual(order(), [])
  await still('opening')
  const flagRows = frame.locator('#fleet-flags button')
  const checkFlag = async (side) => {
    const row = flagRows.nth(side)
    const [field, hull] = await row.locator('small').allTextContents()
    const shield = field === '护盾耗尽' ? '0' : /^护盾 (\d+)$/.exec(field)?.[1]
    const hp = /^舰体 (\d+)%$/.exec(hull)?.[1]
    assert(battle.flags[side].has(shield + '/' + hp), 'unknown flagship reading')
  }
  await flagRows.last().waitFor({ state: 'attached' })
  assert.deepEqual(await flagRows.locator('strong').allTextContents(), ['永昼王座', '初始奇点'])
  for (const side of [0, 1]) await checkFlag(side)
  const shot = (name) => '[data-shot="' + name + '"]'
  const reveal = async () => {
    if (touch) await p.touchscreen.tap(121, 147)
    else await p.mouse.move(121, 147)
    await p.waitForSelector('#stage.show-battle #camera-bank')
  }
  const choose = async (name) => {
    await reveal()
    await take(shot(name))
    await p.waitForSelector(shot(name) + '[aria-pressed=true]')
    assert.equal(await p.locator('#camera-bank [aria-pressed=true]').count(), 1)
    if (name === 'escort') await world('[data-armada=pursuit]')
    if (name === 'auto') await checkView()
    if (name === 'flag') await world('[data-flag-deck]:not([data-armada])')
    if (name === 'seat') {
      await world(':not([data-flag-deck])')
      await frame.locator('[data-act=helmSeat][aria-pressed=true]').first().waitFor({ state: 'attached' })
      await world(':not([data-armada])')
    }
  }
  if (!idle) {
    // The chase rig and the seat are local cameras, even on a touch screen.
    // The same pilot still has to take the helm to start a firing cycle.
    await reveal()
    assert.equal(await p.locator(shot('escort')).isVisible(), !calm && !saver)
    if (touch) {
      for (const [width, height] of [[320, 568], [844, 390], [390, 844]]) {
        await p.setViewportSize({ width, height })
        await p.waitForFunction(() => {
          const buttons = document.querySelectorAll('#battle-bar button:not([hidden])')
          return [...buttons].every((el) => {
            const b = el.getBoundingClientRect()
            return b.width >= 44 && b.height >= 44 && b.x >= 0 && b.right <= innerWidth && b.bottom <= innerHeight
          })
        })
      }
    }
    if (!calm && !saver) await choose('escort')
    await choose('flag')
    await choose('seat')
    await choose('auto')
    assert.deepEqual(order(), [])
    await take('#take-helm')
    await world('[data-armada=bridge]')
    const heading = frame.locator('[data-act=collapseMission]')
    if (touch) {
      await p.setViewportSize({ width: 568, height: 320 })
      await heading.waitFor()
      assert(await heading.evaluate(() => innerWidth === 568 && innerHeight <= 320))
      if (await frame.locator('#mission.collapsed').count()) await heading.tap()
    }
    assert.equal(await frame.locator('#missionTitle').textContent(), '旗舰战况')
    assert.equal(await frame.locator('#objective').isVisible(), false)
    for (const side of [0, 1]) {
      const row = flagRows.nth(side)
      if (touch) await row.tap()
      else await row.click()
      await frame.locator(`#fleet-flags button:nth-child(${side + 1})[aria-pressed=true]`).waitFor()
      assert.equal(await frame.locator('#fleet-flags [aria-pressed=true]').count(), 1)
    }
    const guide = frame.locator('#air-call')
    const tip = frame.locator('#air-live')
    if (touch) await guide.tap()
    else await press('Alt+x')
    await frame.locator('#air-live[data-stage=armada]').waitFor()
    assert.match(await tip.textContent(), /初始奇点.*锁定/)
    assert.equal(await flagRows.first().isVisible(), !touch)
    await still('help')
    if (touch) await guide.tap()
    else await press('Alt+x')
    await tip.waitFor({ state: 'hidden' })
    assert.deepEqual(order(), [])
    await still('flagships')
    if (touch) {
      await heading.tap()
      await flagRows.last().waitFor({ state: 'hidden' })
      await p.setViewportSize({ width: 390, height: 844 })
    }
    await take('#panel')
    await frame.locator('#commands [data-act=lock]').waitFor()
    assert.deepEqual(order(), [])
    if (touch) await frame.locator('#commands [data-act=lock]').tap()
    else await press('l')
    await p.waitForSelector('#stage[data-progress="1"]', { timeout: 16000 })
    if (touch) await frame.locator('#commands [data-act=attack]').tap()
    else await press('F1')
    await p.waitForSelector('#stage[data-progress="2"]', { timeout: 15000 })
    assert(battle.firing)
    if (!touch) {
      await press('Alt+x')
      await tip.getByText(/正在攻击初始奇点/).waitFor()
      await still('running')
      await press('Alt+x')
      await tip.waitFor({ state: 'hidden' })
    }
    assert.deepEqual(order(), ['lock', touch ? 'attack' : 'cycle'])
    if (!touch) {
      // Sample the real cockpit material while the exercise is firing.
      // No changes to the game clock, effects or orders.
      const pilot = await (await p.locator('#game').elementHandle()).contentFrame()
      await pilot.evaluate(async () => {
        const T = await import('three')
        const after = T.Scene.prototype.onAfterRender
        const log = (window.deckProbe = { peak: 0, frames: 0 })
        T.Scene.prototype.onAfterRender = function (renderer, scene, ...args) {
          if (scene.name === 'Flight bridge') {
            const mesh = scene.children.find((o) => o.name === 'Bridge castings')
            if (mesh) {
              const uniforms = renderer.properties.get(mesh.material).uniforms
              log.peak = Math.max(log.peak, uniforms.portCount.value)
              log.frames++
            }
          }
          return after.call(this, renderer, scene, ...args)
        }
      })
      await press('0')
      await frame.locator('[data-act=helmSeat][aria-pressed=true]').first().waitFor({ state: 'attached' })
      await world(':not([data-armada])')
      await pilot.waitForFunction(
        (quiet) => deckProbe.frames >= 15 && (quiet || deckProbe.peak > 0),
        calm || saver,
        { timeout: 7500 },
      )
      const peaks = await pilot.evaluate(() => deckProbe.peak)
      assert(calm || saver ? peaks === 0 : peaks > 0 && peaks <= 3)
      await still('seat')
      await press('0')
      await world('[data-armada=bridge]')
    }
    await take('#watch-battle')
    await p.waitForSelector('#stage.scenic')
    await checkView()
    if (!touch && !calm && !saver) {
      await p.mouse.move(731, 316)
      await p.mouse.down()
      await p.mouse.move(800, 289, { steps: 5 })
      await p.mouse.up()
      await world(':not([data-armada])')
      // A free orbit has no followed actor. Zoom both ways before
      // returning to the director, with the real viewport listening.
      const pilot = await (await p.locator('#game').elementHandle()).contentFrame()
      await pilot.evaluate(() => {
        window.zoomTurns = []
        document.querySelector('#viewport').addEventListener('wheel', (e) => {
          window.zoomTurns.push(Math.sign(e.deltaY))
        })
      })
      await p.mouse.wheel(0, 131)
      await pilot.waitForFunction(() => window.zoomTurns.length === 1)
      await p.mouse.wheel(0, -131)
      await pilot.waitForFunction(() => window.zoomTurns.length === 2)
      assert.deepEqual(await pilot.evaluate(() => window.zoomTurns), [1, -1])
      assert.deepEqual(errors, [])
      await press('r')
      await checkView()
      await press('Escape')
      await world('[data-armada=bridge]')
      await take('#watch-battle')
      await p.waitForSelector('#stage.scenic')
    }
    assert.deepEqual(order(), ['lock', touch ? 'attack' : 'cycle'])
  }
  if (full) {
    if (!saver && !calm) {
      await frame.locator('#world[data-armada=escort]').waitFor({ timeout: 28000 })
      await still('flyby')
      if (!idle) {
        await choose('escort')
        // A mouse parked over the last button should not obscure the shot.
        await p.waitForFunction(() => getComputedStyle(document.querySelector('#battle-bar')).opacity === '0')
        await frame.locator('#world[data-armada=pursuit-loss]').waitFor({ timeout: 92000 })
        assert(battle.salvage.has(battle.escort))
        await still('pursuit-loss')
        await checkView()
        await p.locator(shot('escort')).waitFor({ state: 'hidden' })
        assert.deepEqual(order(), ['lock', 'cycle'])
      }
      await frame.locator('#world[data-armada=loss]').waitFor({ timeout: 121000 })
      await still('loss')
      await frame.locator('#world[data-armada=aftermath]').waitFor({ timeout: 12000 })
    }
    await p.waitForSelector('#stage.scenic.ended #again:visible', { timeout: 135000 })
    assert.equal(battle.result, idle ? 'lost' : 'held')
    const loser = idle ? 0 : 1
    assert(await flagRows.nth(loser).isDisabled())
    assert.match(await flagRows.nth(loser).textContent(), /已沉没/)
    await checkFlag(1 - loser)
    assert(battle.flags.every((samples) => samples.size > 2))
    assert.equal(!!battle.hit, !idle)
    assert(battle.sunk && battle.salvage.size > 30, 'actual losses')
    for (const fx of ['pulse', 'prism', 'tide', 'shard']) assert(battle.shots.has(fx), fx)
    if (idle) assert.deepEqual(order(), [])
    await still('end')
    await enter('#again')
    assert.equal(runs.length, 2)
    assert(runs[1].initial === 112 && runs[1].tick < 80 && !runs[1].result && !runs[1].firing)
    if (idle) {
      // The restart creates a fresh copy of the sector. Inspect its
      // first real loss directly from the overview with no combat orders.
      await take('#take-helm')
      await world('[data-armada=bridge]')
      const view = await (await p.locator('#game').elementHandle()).contentFrame()
      await view.evaluate(async () => {
        const T = await import('three')
        const after = T.Mesh.prototype.onAfterRender
        const samples = (window.lotFrames = new Set())
        T.Mesh.prototype.onAfterRender = function (renderer, scene, camera, ...args) {
          if (
            this.parent?.userData.salvage &&
            this.getWorldPosition(new T.Vector3()).distanceTo(camera.position) < 1.5
          ) {
            const heat = renderer.properties.get(this.material).uniforms.swSalvageHeat.value
            if (heat > 0 && this.geometry.attributes.fracture) samples.add(this)
          }
          return after.call(this, renderer, scene, camera, ...args)
        }
      })
      const lot = frame.locator('#rows .row.wreck').first()
      await lot.click()
      await press('v')
      await view.waitForFunction(() =>
        Array.from(lotFrames).some((m) =>
          m.parent?.children.length === 2 && m.parent.children.every((piece) => lotFrames.has(piece)),
        ),
      )
      await still('salvage')
      assert.deepEqual(order(), [])
      await take('#watch-battle')
      await p.waitForSelector('#stage.scenic')
    }
  }
  await reveal()
  await take('#quit-battle')
  await take('#confirm')
  await p.waitForSelector('#embark:enabled')
  assert.deepEqual(errors, [])
  console.log('PASS Chrome', browser.version(), {
    touch,
    calm,
    saver,
    initial: battle.initial,
    tick: battle.tick,
    result: battle.result || 'underway',
    runs: runs.length,
    wrecks: battle.salvage.size,
    orders: order(),
  })
} finally {
  await browser?.close()
  await hall.close()
}
