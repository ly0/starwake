// Follow the route as a brand new pilot. No pre-edited profiles or messages.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const small = process.argv.includes('--small')
await game(async (pilot, errors) => {
  const { p, click, wait, snapshot } = await pilot(...(small ? [375, 812] : [1600, 948]))
  const step = async (name, sector, way, kind, radius) => {
    await p.waitForTimeout(610)
    const arrival = await p.evaluate(() => {
      const t = messages.scene,
        m = messages.self,
        entities = t.entities,
        hubs = entities.filter((e) => ['station', 'gate'].includes(e.kind))
      const me = entities.find((e) => e.id === m.id),
        hub = hubs[0]
      return {
        at: [t.sector.id, t.sector.orbit || 0],
        hubs: hubs.map((h) => h.kind),
        range: hub && window.testGap(me, hub),
        coast: m.pilotage?.phase === 'lead'
          ? (100 - m.speed) * messages.brief.stats.drive.mass * messages.brief.stats.drive.inertia * 1e-9
          : 0,
        action: m.action,
        boat: m.pilotage?.boat,
        state: m.pilotage?.phase,
      }
    })
    console.log(name, JSON.stringify(arrival))
    await snapshot('firstlight-' + (small ? 'narrow-' : 'wide-') + name)
    assert.deepEqual(arrival.at, [sector, way])
    assert.deepEqual(arrival.hubs, [kind])
    if (radius === 7.8) {
      assert.ok(arrival.range < radius && arrival.coast > 0)
      assert.ok(Math.abs(arrival.range + arrival.coast - radius) < 0.015)
    } else if (radius != null) assert.ok(Math.abs(arrival.range - radius) < 0.015)
    assert.deepEqual(errors, [])
    return arrival
  }
  const command = (op) => click('#launch-window [data-lt=' + op + ']')
  const atEnd = async () => {
    await wait(() => messages.self.pilotage?.phase === 'lead', null, 30000)
    await wait(() => messages.self.pilotage?.phase === 'lead' && !messages.self.pilotage.ticks)
  }
  await step('start', 0, 0, 'station')
  if (small) await click('#call-launch')
  else await p.keyboard.press('Alt+p')
  await p.locator('#launch-window').waitFor({ state: 'visible' })
  assert.match(await p.innerText('.lt-course'), /11\.55 AU/)
  assert.match(await p.innerText('#launch-window'), /呼叫并跟飞/)
  await step('plan', 0, 0, 'station')
  await command('go')
  await wait(() => messages.self.pilotage?.phase === 'rally')
  const { boat } = await step('with', 0, 0, 'station')
  await wait(() => messages.self.action === 'cross')
  await atEnd()
  assert.equal((await step('door', 0, 34, 'gate', 7.8)).boat, boat)
  await command('jump')
  await wait(() => messages.self.pilotage?.phase === 'entry')
  assert.equal((await step('received', 16, 28, 'gate', 12)).boat, boat)
  await p.locator('#launch-window').waitFor({ state: 'visible' })
  assert.match(await p.innerText('.lt-course'), /30\.29 AU/)
  await command('go')
  await wait(() => messages.self.action === 'cross')
  await atEnd()
  assert.equal((await step('port', 16, 18, 'station', 7.8)).boat, boat)
  await command('dock')
  await wait(() => messages.self.docked)
  assert.equal((await step('berth', 16, 18, 'station')).boat, undefined)
  console.log(
    'PASS a new pilot finds the nearest gate and the receiving station without a prepared save',
  )
})
