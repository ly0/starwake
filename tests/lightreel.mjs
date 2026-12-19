// A single operator, current station and ship. No time or position
// injection, fixture courses or pre-filled scores. Give the orders at
// known 5 Hz sample numbers, like the integration test.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { record, prepare, encodeMemory, chapters } from './capture.mjs'
import { resolve } from 'node:path'
const folder = process.env.SW_LIGHT_FILM,
  buffers = []
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1760, 1000, 0)
    const hold = (ms) => p.waitForTimeout(folder ? ms : Math.min(155, ms))
    const clear = () => p.mouse.move(1727, 945)
    const key = (k) => p.keyboard.press(k)
    const op = async (name) => {
      await click('[data-lamp="' + name + '"]')
      await clear()
    }
    const ready = () =>
      wait(
        () =>
          !document.querySelector('[data-lamp=go]')?.disabled &&
          messages.self.action === 'idle' &&
          !messages.self.docked,
      )
    const at = (n) => wait((v) => messages.self.lightRun?.steps >= v, n)
    const read = () => p.evaluate(() => messages.self.lightRun)
    const shot = async (tag, ms = 0) => {
      await clear()
      if (ms) await hold(ms)
      await snapshot('runway-' + tag)
      console.log(
        tag,
        await p.evaluate(() => [
          messages.self.credits,
          messages.self.speed,
          messages.self.lightRun?.steps,
          messages.self.lightRun?.stage,
        ]),
      )
    }
    let balance = 28500
    const result = async (tag, index) => {
      await wait(() => messages.self.lightRun?.stage === 'finish', null, 23000)
      const r = await read()
      assert.equal(r.index, index)
      assert.ok(r.medal >= 1 && r.reward, JSON.stringify(r))
      console.log('finish', tag, JSON.stringify(r))
      balance += r.reward
      assert.equal(await p.evaluate(() => messages.self.credits), balance)
      await shot(tag, 1870)
      await hold(1730)
    }
    const next = async (i) => {
      await op('back')
      await wait(() => !messages.self.lightRun)
      await op('course' + i)
      await ready()
    }
    const trip = async (mark) => {
      mark('岚港 · 试航所')
      await shot('port', 1180)
      await click('#services [data-act=lightDesk]')
      await shot('invite', 1480)
      await op('go')
      await ready()
      await hold(2100)
      mark('初灯 · 断推后还有多远')
      await op('go')
      await at(14)
      await shot('light')
      await at(27)
      await shot('cue')
      await at(30)
      await key('Space')
      await at(35)
      await shot('off')
      await at(62)
      await shot('side')
      await at(78)
      await key('h')
      await at(88)
      await shot('drifting')
      await at(99)
      await key('h')
      await result('first', 0)
      mark('航速记录 · 早一秒停车')
      await op('trace')
      await shot('trace', 1270)
      await key('Shift+ArrowLeft')
      await shot('earlier', 1650)
      await hold(1340)
      await op('trace-rest')
      await hold(1510)
      await op('return')
      mark('慢行水道 · 两次测速')
      await next(1)
      await shot('limits', 2220)
      await hold(1320)
      await op('go')
      await at(11)
      await shot('twins')
      await at(22)
      await key('4')
      await at(31)
      await shot('trim')
      await at(49)
      await shot('second')
      await at(56)
      await key('Space')
      await at(80)
      await shot('trailing')
      await result('quiet', 1)
      await op('trace')
      await op('trace-before')
      await shot('falling', 1700)
      await hold(2190)
      await op('return')
      mark('越潮 · 六秒增压')
      await next(2)
      await shot('boost', 2080)
      await hold(1250)
      await op('go')
      await at(9)
      await shot('jet')
      await at(14)
      await op('lens-flank')
      await at(20)
      await shot('flank')
      await at(29)
      await op('lens-track')
      await at(34)
      await shot('return')
      await at(48)
      await key('Space')
      await at(55)
      await key('h')
      await at(78)
      await shot('horizon')
      await at(94)
      await key('h')
      await result('last', 2)
      mark('越潮 · 增压结束后的实速')
      await op('trace')
      await shot('log', 1510)
      await hold(1700)
      await op('return')
      await op('back')
      await wait(() => !messages.self.lightRun && messages.brief.career.lightsBook?.every((r) => r.steps))
      await shot('record', 1820)
      console.log(
        'PASS real pilot, three consecutive trials',
        balance,
        JSON.stringify(await p.evaluate(() => messages.brief.career.lightsBook)),
      )
      await hold(960)
      assert.deepEqual(errors, [])
    }
    await p.waitForTimeout(1580)
    await clear()
    if (folder) await record(p, resolve(folder), trip, buffers)
    else await trip(console.log)
  },
  { states: [{ Docked: true }], pilotIds: ['u00000000000006c1'], pilotNames: ['双环'], prepare },
)
if (folder) {
  const raw = resolve(folder, 'flight.mp4')
  await encodeMemory(folder, raw, buffers)
  chapters(folder, raw, 'docs/runway.mp4', '星潮 · 岚港试航')
}
