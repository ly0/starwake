// A real two-leg trip from an isolated parked character. The optional
// recording includes every frame between the first and the final chapter.
import { game } from './harness.mjs'
import { gateArrival } from './coastframe.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { gateWay, gateKey, stationName } from '../web/galaxy.js'
import { leg, separation } from '../web/astrometry.js'
const folder = process.env.SW_PIER_RECORDING
const yard = 12,
  gate = gateWay(0, 224),
  door = gateKey(0, 224)
await game(
  async (pilot) => {
    const { p, wait, click, action, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const hold = async (ms) => {
      await p.mouse.move(24, 16)
      await p.waitForTimeout(folder ? ms : Math.min(285, ms))
    }
    const port = async (n) => {
      await wait(
        ([n, name]) =>
          messages.self.docked &&
          messages.scene.sector.id === 0 &&
          (messages.scene.sector.orbit || 0) === n &&
          document.querySelector('.sliphead strong')?.innerText === name,
        [n, stationName(0, n)],
        39000,
      )
      assert.equal(
        await p.evaluate(() => messages.scene.entities.filter((e) => e.kind === 'gate').length),
        0,
      )
    }
    const instruments = (x) => click('[data-act=bay-' + x + ']')
    const map = (i, j) =>
      wait(
        (value) => document.querySelector('.orbit-ruler')?.innerText.includes(value),
        separation(leg(0, i, j).au),
      )
    const level = (k) => click('[data-scale=' + k + ']')
    await port(0)
    await hold(2400)
    await key('h')
    await key('h')
    await hold(690)
    async function trip(mark) {
      mark('曙光 III · 岚港空间站')
      await hold(2830)
      await key('h')
      await hold(3580)
      await key('h')
      mark('货运栈桥 · 离港时刻表')
      await instruments('works')
      await hold(2930)
      await key('h')
      await hold(3520)
      await key('h')
      mark('从舷窗看曙光 III')
      await instruments('porthole')
      await hold(1450)
      await key('h')
      await hold(3020)
      await key('h')
      await key('r')
      await hold(2200)
      mark('最近星门为信风 · 11.55 AU')
      await instruments('nearest')
      await map(0, gateWay(0, 16))
      await hold(2640)
      await click('.sky-filter [data-changes*="ports"]')
      await click('.orbital-row[data-way="12"]')
      await map(0, yard)
      await hold(1370)
      await level('section')
      await hold(3080)
      mark('前往曙光 VIII · 37.56 AU')
      await action('mooring')
      await wait(() => messages.self.action === 'cross')
      await hold(2090)
      await key('h')
      await hold(6750)
      await key('h')
      await port(yard)
      mark('远洋船坞 · 气态巨行星')
      await hold(3320)
      await snapshot('tour-at-yard')
      await instruments('works')
      await hold(2320)
      await key('h')
      await hold(4600)
      await key('h')
      await instruments('porthole')
      await hold(1740)
      await key('h')
      await hold(3280)
      await key('h')
      mark('最近星门为长夜之冠 · 21.26 AU')
      await instruments('nearest')
      await map(yard, gate)
      await hold(2580)
      await level('section')
      await wait(() => document.querySelector('.local-sky')?.dataset.crosscut === '12-35')
      await hold(3280)
      await snapshot('tour-yard-section')
      mark('离站折航 · 只到门前')
      await action('setOrbit')
      await wait(() => messages.self.action === 'cross')
      const landed = await gateArrival(p)
      await hold(1820)
      await key('.')
      await wait(() => !!document.querySelector('.orbit-flight:not([hidden])'))
      assert.ok(await p.locator('[data-scale=near]').isDisabled())
      await wait(
        (n) => messages.scene.sector.orbit === n && messages.self.action === 'idle',
        gate,
        24500,
      )
      await level('near')
      await wait((id) => document.querySelector('.near-info')?.dataset.id === id, door)
      mark('长夜之冠门前 · 7.8 km 退出折航，继续滑行')
      await hold(2970)
      await key('Escape')
      await hold(1790)
      await key('h')
      await hold(4100)
      await snapshot('tour-gateway')
      const landing = await p.evaluate((id) => {
        const { scene, self } = messages
        const g = scene.entities.find((e) => e.id === id)
        const me = scene.entities.find((e) => e.id === self.id)
        return {
          id: scene.sector.id,
          orbit: scene.sector.orbit,
          hubs: scene.entities.filter((e) => e.kind === 'station').length,
          km: window.testGap(me, g),
        }
      }, door)
      assert.equal(landing.id, 0)
      assert.equal(landing.orbit, gate)
      assert.equal(landing.hubs, 0)
      const coast=await landed()
      assert.ok(Math.abs(landing.km-coast.gap)<.012)
      console.log('PASS station to station to local outbound gate', landing)
    }
    if (folder) await record(p, resolve(folder), trip)
    else await trip(() => {})
  },
  { prepare: folder ? prepare : undefined, states: [{ Docked: true }] },
)
if (folder) {
  const raw = resolve(folder, 'pass.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/piers.mp4', '星潮 · 换港后的最近星门')
}
