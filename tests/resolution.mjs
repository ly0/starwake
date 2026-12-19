import { fromSeam } from './fieldseat.mjs'
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

const ids = ['u0000000000012611', 'u0000000000012612']
const rock = { Level: 1, ...fromSeam(0,0,1), Face: [9000, -9000] }
const flat = process.argv.includes('--flat')
const earlier = process.env.SW_EARLIER_RECEIVER
const newPilot = ids[0]
const other = ids[1]
await game(
  async (pilot, errors, companion) => {
    const peer = await companion(1)
    const seen = []
    peer.onSnapshot = (q) => {
      if (q.type !== 'scene') return
      assert(!q.owner?.sensors)
      const vessel = q.entities.find((e) => e.id === newPilot)
      if (vessel) {
        assert(!vessel.sensors)
        seen.push([q.frame, vessel.action])
      }
    }
    const { p, wait, click, snapshot } = await pilot(1536, 900, 0)
    const row = (id) => '#rows [data-select="' + id + '"]'
    const track = (id) => p.evaluate((id) => messages.self.sensors?.tracks.find((t) => t.id === id), id)
    const scan = (id) => wait((id) => document.querySelector('#locks [data-acquiring="' + id + '"]'), id)
    const fix = (id) => wait((id) => document.querySelector('#locks [data-locked="' + id + '"]'), id)
    const gone = (id) => wait((id) => !document.querySelector('#locks [data-contact="' + id + '"]'), id)
    const ctrl = async (id) => p.locator(row(id)).click({ modifiers: ['Control'] })
    await wait((id) => document.querySelector('#rows [data-select="' + id + '"]'), other)
    await click(row(other))
    await p.keyboard.press('l')
    if (earlier) {
      await wait(() => document.querySelector('#toasts')?.textContent.includes('暂不支持目标锁定'))
      assert.equal(await p.locator('#locks > div').count(), 0)
      assert.deepEqual(errors, [])
      console.log('PASS no fictional locks from a predecessor without a sensor bank')
      return
    }
    await scan(other)
    assert.equal((await track(other)).total, 16)
    assert.equal(await p.locator('#rows .pinned').count(), 0)
    assert.equal(await p.locator('#locks [data-locked]').count(), 0)
    assert.match(await p.locator('#locks small').innerText(), /锁定中 [0-9]+\.[0-9] s/)
    await snapshot('sensors-pass')
    await click('#commands [data-act=lock]')
    await gone(other)
    assert.equal(await track(other), undefined)
    await ctrl(other)
    await scan(other)
    await p.locator(row('o14-a3')).click({ button: 'right' })
    await click('[data-context=lock]')
    await scan('o14-a3')
    assert.equal((await track('o14-a3')).total, 5)
    await snapshot('sensors-pair')
    await fix('o14-a3')
    assert((await track(other)).left > 0)
    await fix(other)
    await wait(() => document.querySelectorAll('#rows .pinned').length === 2)
    await snapshot('sensors-live')
    const frames = await p.evaluate(() => window.sensorSteps)
    for (const [id, ticks] of [
      [other, 16],
      ['o14-a3', 5],
    ]) {
      const i = frames.findLastIndex((q) => q.id === id && q.left === ticks)
      const done = frames.find((q, j) => j > i && q.id === id && q.left === 0)
      assert(i >= 0 && done && done.step - frames[i].step === ticks, JSON.stringify([id, frames]))
    }
    await click('#locks [data-unlock="o14-a3"]')
    await gone('o14-a3')
    await ctrl(other)
    await p.locator(row('o14-a3')).click({ modifiers: ['Control', 'Shift'] })
    await p.waitForFunction((frame) => messages.scene.frame > frame + 1, await p.evaluate(() => messages.scene.frame))
    assert.equal((await track(other)).left || 0, 0)
    assert.equal(await track('o14-a3'), undefined)
    await p.locator(row(other)).click({ modifiers: ['Control', 'Shift'] })
    await gone(other)
    await click(row('o14-a3'))
    await click('#commands [data-act=mine]')
    await scan('o14-a3')
    const early = await p.evaluate(() => [
      messages.self.cargo,
      !!messages.self.sensors.extracting,
      document.querySelector('#motion').textContent,
    ])
    assert.deepEqual(early, [0, false, '锁定矿脉'])
    await snapshot('sensors-mine')
    await wait(() => messages.self.cargo === 5 && messages.self.sensors?.extracting)
    const first = await p.evaluate(() => sensorSteps.find((q) => q.cargo > 0))
    assert.equal(first.left, 0)
    await wait(() => document.querySelector('#motion').textContent === '采集中')
    await snapshot('sensors-yield')
    await click('#locks [data-unlock="o14-a3"]')
    await gone('o14-a3')
    await wait(() => messages.self.action === 'idle')
    const amount = await p.evaluate(() => messages.self.cargo)
    const end = await p.evaluate(() => messages.scene.frame)
    await wait((n) => messages.scene.frame >= n + 7, end)
    assert.equal(await p.evaluate(() => messages.self.cargo), amount)
    assert(seen.some(([f, a]) => f >= first.step && a === 'mine'))
    assert(!seen.some(([f, a]) => f < first.step && a === 'mine'))
    assert.deepEqual(errors, [])
    console.log(
      'PASS L, Ctrl-click, context, two independent scans, unlock, mining range and owner-only countdown',
      flat,
    )
  },
  {
    pilotIds: ids,
    states: [rock, { ...rock, ...fromSeam(0,0,12) }],
    gpu: !flat,
    serverBinary: earlier,
    prepare: async (p) =>
      p.addInitScript(() => {
        window.sensorSteps = []
        window.testOnSnapshot = (q) => {
          if (!q.owner && q.type !== 'self') return
          const m = messages.self
          for (const c of m.sensors?.tracks || [])
            if (c.id) sensorSteps.push({ step: messages.scene.frame, id: c.id, left: c.left || 0, cargo: m.cargo })
        }
      }),
  },
)
