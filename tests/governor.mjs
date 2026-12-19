import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { circlePace } from '../web/governor.js'
const mobile = process.argv.includes('--small'),
  flat = process.argv.includes('--flat')
const label = mobile ? 'touch' : flat ? 'tactical' : 'bridge'
const commands = []
const prepare = async (p) =>
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      if (typeof payload === 'string') {
        const c = JSON.parse(payload)
        if (['cruise', 'trim', 'orbit', 'hold', 'stop', 'approach'].includes(c.op)) commands.push(c)
      }
    }),
  )
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(...(mobile ? [390, 844] : [1600, 972]), 0)
    await wait(() => messages.self && messages.brief?.stats?.drive)
    const read = () =>
      p.evaluate(() => {
        const m = messages.self,
          a = messages.scene.entities.find((e) => e.id === m.id),
          b = messages.scene.entities.find((e) => e.id === 'port')
        const r = Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0))
        const { motion, command, percent } = m.helm || {}
        return {
          speed: m.speed,
          action: m.action,
          id: m.target,
          rad: m.orbitKm,
          power: percent,
          range: r,
          v: motion ? Math.hypot(...motion) / 1000 : 0,
          request: command ? Math.hypot(...command) / 1000 : 0,
        }
      })
    const key = (k) => p.keyboard.press(k)
    const target = 'port'
    if (mobile && !(await p.locator('#rows [data-select="port"]').isVisible()))
      await p.locator('[data-act="collapseList"]').first().tap()
    await click('#rows [data-select="port"]')
    if (mobile && (await p.locator('#rows [data-select="port"]').isVisible()))
      await p.locator('[data-act="collapseList"]').first().tap()
    await click('#drive-tab')
    const order = (n) => click('[data-thrust="' + n + '"]')
    const expect = async (action, percent) => {
      await wait(
        ([act, n]) => messages.self.action === act && messages.self.helm?.percent === n,
        [action, percent],
        5500,
      )
      const state = await read()
      assert(Math.abs(state.speed - state.v) < 0.501)
      if (action !== 'cruise') {
        assert.equal(state.id, target)
        assert(state.request <= 18 * percent + 0.002)
      }
      return state
    }
    await order(75)
    await expect('cruise', 75)
    await click('[data-forecast]')
    await p.locator('[data-helm=forecast]').waitFor()
    await key('w')
    let current = await expect('orbit', 75)
    await p.locator('[data-forecast]').waitFor({ state: 'hidden' })
    assert.equal(await p.locator('[data-helm=forecast]').isVisible(), false)
    assert.equal(current.rad, 5)
    await p.waitForTimeout(2200)
    await order(25)
    const reduced = await expect('orbit', 25)
    assert(reduced.speed > 450)
    assert.match(await p.locator('[data-helm="mode"]').innerText(), /环绕.*5 km/)
    await snapshot('trim-' + label + '-entry')
    assert.equal(commands.at(-1).op, 'trim')
    const targetSpeed = circlePace(await p.evaluate(() => messages.brief.stats.drive), 450, 5)
    await p.waitForTimeout(mobile ? 1000 : 13000)
    const orbit = await read()
    console.log('lowering cap', label, reduced, orbit, targetSpeed)
    if (!mobile) {
      assert(Math.abs(orbit.range - 5) < 0.07, JSON.stringify(orbit))
      assert(Math.abs(orbit.v - targetSpeed) < 13, JSON.stringify(orbit))
    }
    await order(50)
    await expect('orbit', 50)
    await p.waitForTimeout(630)
    await snapshot('trim-' + label + '-orbit')
    await key('e')
    const follow = await expect('hold', 50)
    await order(100)
    await expect('hold', 100)
    await key('Minus')
    assert.equal((await expect('hold', 90)).rad, follow.rad)
    await snapshot('trim-' + label + '-range')
    await key('q')
    await expect('approach', 90)
    await order(50)
    const near = await expect('approach', 50)
    assert.equal(commands.at(-1).mode, 'approach')
    console.log('follow / approach', follow.rad, near)
    await wait(() => messages.self.action === 'idle' && messages.self.speed === 0, null, 34000)
    const arrived = await read()
    assert(Math.abs(arrived.range - 1) < 0.016, JSON.stringify(arrived))
    assert(!arrived.power)
    await key('w')
    await expect('orbit', 100)
    await p.waitForTimeout(740)
    await order(0)
    await wait(() => messages.self.action === 'idle' && messages.self.speed > 0)
    const coast = await read()
    assert(coast.v > 0 && !coast.request)
    assert.deepEqual(errors, [])
    console.log(
      'PASS exact halt with governor, full power after stop and unpowered drift',
      label,
      arrived,
      coast,
    )
  },
  { gpu: !flat, states: [{}], touch: mobile, prepare },
)
