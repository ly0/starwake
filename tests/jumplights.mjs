import { game } from './harness.mjs'
import { charter } from './chartpilot.mjs'
import { chartworld } from './chartworld.mjs'
import assert from 'node:assert/strict'
await game(
  async (pilot, errors) => {
    const a = await charter(pilot),
      b = await charter(pilot, 1, 1034, 768)
    const open = async (u) => {
      await u.shortcut('stead', 'o')
      await u.hit('postTab', '引擎跳跃')
      await u.wait(() => document.querySelector('.ct-fuels'))
    }
    await open(a)
    const profile = async () => (await a.peek()).pages.stead.beacons
    assert.equal((await profile()).capacity, 400000)
    assert.equal((await profile()).group, false)
    assert.equal((await profile()).routes, undefined)
    await a.input('pumps', 9000)
    await a.trade('yardFill')
    assert.equal((await profile()).tank[0], 9000)
    await a.stable('pump')
    await a.close()
    const join = async (x, n) => {
      await x.p.keyboard.press('f')
      await x.p.fill('#fleetName', 'RAY')
      await x.p.locator('#fleetName').press('Enter')
      await x.wait((n) => messages.fleet?.members.length === n, n)
      await x.close()
    }
    await join(b, 1)
    await join(a, 2)
    await open(a)
    await a.wait(() => messages.workshop?.pages?.stead?.beacons?.routes?.[0].sector === 240)
    await a.wait(() => !messages.self.change)
    await a.stable('docked')
    await a.hit('castoff')
    await a.wait(() => !messages.self.docked && messages.workshop?.docked === false)
    await a.wait(() => messages.workshop?.pages?.stead?.beacons?.routes?.length === 1)
    await a.wait(() => !messages.self.portClock?.hold && !messages.workshop?.pages?.stead?.beacons?.routes?.[0].reason)
    const [dest] = (await profile()).routes
    console.log('fix', dest)
    assert.ok(!dest.reason && dest.cost[0] > 0)
    await a.stable('fix')
    const q = await a.quote('yardSignal')
    assert.ok(!q.blocked && q.key && q.warning)
    await a.stable('check')
    await a.sign('yardSignal')
    await a.wait(() => messages.scene?.sector?.id === 240)
    const next = await profile()
    console.log('clock', next.cool, next.fatigue)
    assert.equal(next.tank[0], 9000 - dest.cost[0])
    assert.ok(next.cool > 0 && next.fatigue > next.cool)
    await a.stable('clock')
    await a.close()
    await a.snapshot('land')
    assert.deepEqual(errors, [])
    console.log('PASS crew, fuel, liftoff and clocks')
  },
  await chartworld('signal'),
)
