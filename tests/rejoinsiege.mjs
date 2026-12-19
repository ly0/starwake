// Close a piloted tab during a real burn, then select that pilot in a
// new tab. The second page has no fixture, scripted login or game state.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'
import { charter } from './chartpilot.mjs'
import { show, mount } from './systempilot.mjs'
import { sceneDecoder } from '../web/stream.js'
import { speedMetres } from '../web/vectorhelm.js'

const seed = await chartworld('ship-system/lance')
await game(
  async (pilot, errors) => {
    const a = await charter((w, h, i) => pilot(w, h, i, 1, true), 0, 1536, 930)
    await a.p.keyboard.press('Alt+a')
    await a.click('[data-thrust="100"]')
    await a.wait(() => messages.self.speed >= 9, null, 30000)
    await a.p.keyboard.press('Alt+a')
    await show(a)
    await mount(a, 1)
    await a.cmd('fire').filter({ hasText: '启动一轮' }).first().click()
    await a.click('#dialog [data-do=yes]')
    await a.wait(() => messages.self.helm?.ballast?.id === 7619)
    await a.close()
    await a.wait(() => document.querySelector('#world')?.dataset.radiators === 'pilot/100')
    await a.snapshot('closing')
    const context = a.p.context()
    const base = new URL('/', a.p.url())
    assert.equal(base.hostname, '127.0.0.1')
    assert.ok(+base.port > 10000)
    const health = async () => await (await fetch(new URL('health', base))).json()
    const before = await a.read(() => messages.self)
    const openedAt = Date.now()
    const docket = new URL('?pilots=' + before.id, base)
    const run = (sample) => sample.systems?.runs?.find((x) => x.id === 7619)
    const initial = speedMetres(before)
    assert.ok(initial > 8 && run(before)?.left > 0)
    await a.p.close()
    for (let i = 0; i < 80 && (await health()).online; i++) await new Promise((r) => setTimeout(r, 100))
    assert.equal((await health()).online, 0)
    const p = await context.newPage()
    let first,
      at,
      connections = 0
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('websocket', (socket) => {
      connections++
      const read = sceneDecoder({ privateFix: true })
      socket.on('framereceived', ({ payload }) => {
        if (first) return
        try {
          const msg = read(
            typeof payload === 'string'
              ? payload
              : payload.buffer.slice(payload.byteOffset, payload.byteOffset + payload.byteLength),
          )
          const owner = msg?.owner ?? (msg?.type === 'self' ? msg : undefined)
          if (owner?.helm?.position) {
            first = owner
            at = Date.now()
          }
        } catch (e) {
          errors.push(e.message)
        }
      })
    })
    await p.goto(docket.href)
    const button = p.locator('.pp-target')
    await button.waitFor()
    assert.equal(await button.getAttribute('data-pilot'), before.id)
    assert.match(await button.innerText(), /指定驾驶员/)
    await p.waitForTimeout(2400)
    assert.equal(connections, 0)
    assert.equal((await health()).online, 0)
    await button.click()
    await p.waitForFunction(() => document.querySelector('#world')?.dataset.radiators === 'pilot/100')
    assert.equal(connections, 1)
    assert.equal((await health()).online, 1)
    assert.ok(first, 'missing private velocity after rejoin')
    assert.equal(first.id, before.id)
    assert.equal(first.class, before.class)
    assert.equal(first.credits, before.credits)
    assert.equal(first.helm.ballast?.mass, before.helm.ballast.mass)
    assert.equal(first.action, 'idle')
    assert.equal(first.docked || false, false)
    assert.equal(first.helm.command, undefined)
    const elapsed = (at - openedAt) * 0.001
    const ticks = run(before).left - run(first).left
    const final = speedMetres(first)
    assert.ok(final > 0 && final < initial)
    assert.ok(ticks >= 11 && Math.abs(0.2 * ticks - elapsed) < 1.5)
    const delta = first.helm.position.map((x, i) => (x - before.helm.position[i]) * 0.001)
    const metres = Math.hypot(...delta)
    const seconds = ticks * 0.2
    const tau = (before.helm.ballast.inertia * before.helm.ballast.mass) / 1e6
    assert.ok(Math.abs(initial * Math.exp(-seconds / tau) - final) < 0.002)
    // A sample on each side of the disconnect can include one additional
    // live step. Actual travel must follow the original 3D direction.
    for (const [i, m] of delta.entries()) {
      const predicted = -before.helm.motion[i] * 0.001 * tau * Math.expm1(-seconds / tau)
      assert.ok(Math.abs(m - predicted) < 0.12, [i, m, predicted])
    }
    if (await p.locator('#drive-console').isHidden()) await p.keyboard.press('Alt+a')
    await p.waitForFunction(
      () =>
        !document.querySelector('#drive-console').hidden && document.querySelector('#drive-slider').disabled,
    )
    assert.deepEqual(errors, [])
    console.log(
      'PASS closed tab and rejoined in siege, no login on preview, start m/s, end m/s, metres, ticks',
      initial,
      final,
      metres,
      ticks,
    )
  },
  { ...seed, serverBinary: process.env.SW_SYSTEM_SERVER },
)
