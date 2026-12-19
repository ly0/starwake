// One observer never leaves the local gate. A second, independent browser
// takes the long way round and a scheduled liner crosses on the server clock.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { record, prepare, encode, chapters } from './capture.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
import { nextGateCall } from '../web/gateevents.js'
const file = process.env.SW_WITNESS
const local = gateWay(0, 16)
const states = [
  { Sector: 0, Orbit: local, X: 5.17, Y: 8.3 },
  { Sector: 0, Orbit: local, X: -3.12, Y: 4.16, Career: { chapter: 3, owned: 254, active: 4 } },
]
const pilotIds = ['u00000000000005c6', 'u00000000000005e4']
await game(
  async (pilot) => {
    const other = await pilot(1040, 728, 1)
    const { p, wait, click, close, snapshot } = await pilot(1920, 1080, 0)
    const gate = gateKey(0, 16)
    const view = (x) => click('#rows [data-select="' + x + '"]')
    const pass = async (a, b) => {
      await other.click('#rows [data-select="' + gateKey(a, b) + '"]')
      await other.p.keyboard.press('d')
    }
    const quiet = () => p.mouse.move(8, 5)
    const still = async (name, time = 740) => {
      await quiet()
      await p.waitForTimeout(time)
      if (!file && name) await snapshot('spectator-' + name)
    }
    await view(gate)
    await click('#commands [data-act=gateWatch]')
    await click('.gw-axis')
    await quiet()
    await wait(() => document.querySelector('#world').dataset.projection)
    const line = await p.evaluate(() => messages.scene.lines.find((l) => l.code === 'T0003'))
    const tick = async () => p.evaluate(() => Math.floor(messages.scene.sampled / 200))
    const now = await tick()
    const forecast = nextGateCall(line, 0, now + 55)
    const t = now + 55 + forecast.left
    const until = (offset) =>
      wait((u) => Math.floor(messages.scene.sampled / 200) >= u, t + offset, 85000)
    const ship = await other.p.evaluate(() => messages.self.id)
    console.log('T0003', forecast.arriving ? 'arrives' : 'leaves', 'in', (t - now) * 0.2, 's')
    async function fly(mark) {
      mark('曙光 VI 高轨 · 星门动态')
      await still('overview', 2170)
      await click('.gw-timing')
      await still('schedule', 2410)
      await close()
      mark('班轮航道 · 远帆 T0003')
      await click('[data-gw-angle=liner]')
      await still('angle', 1180)
      await until(-16)
      await still('last', 210)
      await wait(() => document.querySelector('.gw-event[data-kind="packet"]'), null, 8800)
      const q = await p.evaluate(() => messages.scene.pulses.find((q) => q.ship === 'pcT0003'))
      assert.equal(q.at, t * 200)
      assert.equal(!!q.arriving, forecast.arriving)
      mark('远帆 T0003 · ' + (q.arriving ? '抵达' : '离开'))
      await still('liner', 345)
      if (q.arriving) {
        await p.waitForTimeout(1270)
        await click('.gw-follow')
        await still('carrier', 3030)
        await view(gate)
        await click('.gw-axis')
      } else {
        await p.waitForTimeout(1420)
        await click('.gw-axis')
      }
      await still(null, 1360)
      mark('送行 · 从曙光到信风')
      await pass(0, 16)
      await wait(() => document.querySelector('.gw-event.outbound[data-kind="pilot"]'), null, 16000)
      await still('departure', 260)
      await other.wait(() => messages.scene.sector.id === 16)
      await still(null, 1880)
      await pass(16, 0)
      mark('实测 · 从门区到最近港')
      await click('.gw-near')
      await still('nearest', 3350)
      await close()
      mark('守候 · 12 km 接收区')
      await click('[data-gw-angle=arrival]')
      await still('approach', 920)
      await wait(() => document.querySelector('.gw-event.inbound[data-kind="pilot"]'), null, 36000)
      mark('归航 · 从信风返回')
      await still('arrival', 435)
      await still(null, 1720)
      await view(ship)
      await p.keyboard.press('v')
      await still('escort', 1920)
      const records = await p.locator('.gw-event[data-kind=pilot]').allInnerTexts()
      console.log(records)
      assert.equal(records.length, 2)
      assert.match(records[0], /12\.00 km/)
      assert.match(records[1], /2\.50 km/)
      await p.keyboard.press('Control+F9')
      await p.mouse.move(805, 527)
      await p.mouse.down()
      await p.mouse.move(977, 472, { steps: 114 })
      await p.mouse.up()
      await still('hero', 960)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), local)
      console.log('PASS local observer, genuine liner and round trip')
    }
    await until(-53)
    if (file) await record(p, resolve(file), fly)
    else await fly(() => {})
  },
  { states, pilotIds, prepare: file ? prepare : undefined },
)
if (file) {
  const raw = resolve(file, 'watch.mp4')
  encode(file, raw, true)
  chapters(file, raw, 'docs/traffic.mp4', '星潮 · 门前守候')
}
