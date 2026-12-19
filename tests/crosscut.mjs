// A measured station-to-gate departure and two very different flybys.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateArrival } from './coastframe.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import { gateWay, gateKey } from '../web/galaxy.js'
const folder = process.env.SW_CROSSCUT
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const press = (k) => p.keyboard.press(k)
    const tap = (k) => click('#soundings [data-sound="' + k + '"]')
    const away = () => p.mouse.move(18, 944)
    const rest = async (ms) => {
      await away()
      await p.waitForTimeout(folder ? ms : Math.min(365, ms))
    }
    const read = (k) => p.locator('#soundings [data-read="' + k + '"]').textContent()
    const measure = async () => {
      const v = await p.evaluate(() => {
        const { scene, self } = messages,
          { entities, sector } = scene
        const me = entities.find((e) => e.id === self.id)
        const base = entities.find((e) => e.kind === 'gate' || e.kind === 'station')
        return {
          system: sector.id,
          orbit: sector.orbit || 0,
          name: base.name,
          d: Math.hypot(me.x - base.x, me.y - base.y, me.z || 0),
          z: me.z || 0,
        }
      })
      console.log(v)
      return v
    }
    const check = async (d, h) => {
      const m = await measure()
      assert(Math.abs(m.d - d) < 0.02 && (h === null || m.z === h))
      assert.equal(+(await read('range')), +m.d.toFixed(2))
    }
    const height = async (h) =>
      wait(
        (z) =>
          messages.self.action === 'idle' &&
          (messages.scene.entities.find((e) => e.id === messages.self.id).z || 0) === z,
        h,
      )
    const run = async () => {
      await tap('go')
      await away()
      await wait(() => messages.self.action === 'move')
    }
    const show = async () => {
      await press('Shift+t')
      await wait(
        () =>
          document.querySelector('#soundings:not([hidden]) [data-read=step]')?.textContent &&
          !document.body.classList.contains('cinema'),
      )
    }
    await click('#rows [data-select=port]')
    await rest(1200)
    const shot = async (mark) => {
      mark('曙光 III  ·  岚港的停靠信标')
      await rest(1880)
      await show()
      await rest(2300)
      await check(Math.sqrt(74), 0)
      await snapshot('measure-harbour')
      await tap('flyby')
      await rest(2190)
      assert.equal(await read('closest'), '距信标最近 0.00 km')
      assert.equal(await read('passing'), '穿过范围')
      await snapshot('measure-berth')
      await tap('clear')
      await press('Shift+h')
      await wait(() => document.querySelector('[data-strip=next]')?.dataset.other === '34')
      assert.match(await p.locator('#flightStrip [data-label=main]').innerText(), /11\.55 AU/)
      mark('到达门前  ·  星系内折航 11.55 AU')
      await rest(2300)
      await click('[data-strip=next]')
      await away()
      await wait(() => messages.self.action === 'cross')
      const glide=await gateArrival(p)
      await wait((i) => messages.scene.sector.orbit===i&&messages.self.action==='idle'&&!messages.self.speed,gateWay(0,16),48000)
      const datum=await glide()
      assert.equal(datum.speed,0)
      await rest(2820)
      mark('曙光 VI  ·  在原地升高 4 km')
      await show()
      await tap('home')
      await rest(2130)
      const base=datum.gap+1.333
      await check(base,0)
      await snapshot('measure-beacon')
      await tap('snap')
      for (let i = 0; i < 4; i++) {
        await rest(370)
        await tap('raise')
      }
      await rest(1370)
      await run()
      await height(4)
      await rest(1890)
      await check(Math.hypot(base, 4), 4)
      mark('第一次掠过  ·  高于通行范围 167 m')
      await tap('flyby')
      await rest(2500)
      assert.equal(await read('closest'), '距门缘最近 2.67 km')
      assert.equal(await read('passing'), '全程在外')
      await snapshot('measure-skim')
      await tap('side')
      await rest(1500)
      await snapshot('measure-profile')
      await run()
      // The closest approach is no longer a fixed number of wall-clock
      // seconds after pressing Go. Wait for the actual high pass.
      await wait(() => {
        if (messages.self.action !== 'move') return false
        const list = messages.scene.entities
        const me = list.find((e) => e.id === messages.self.id)
        const gate = list.find((e) => e.kind === 'gate')
        return Math.hypot(me.x - gate.x, me.y - gate.y, me.z || 0) < 4.12
      })
      const high = await measure()
      assert(high.d >= 4 && high.d < 4.5)
      await snapshot('measure-high')
      await height(4)
      await rest(1210)
      mark('调低落点  ·  距门缘最近 1.65 km')
      await tap('orient')
      await rest(1200)
      await tap('flyby')
      await rest(980)
      await tap('down')
      await rest(890)
      await tap('down')
      await rest(2800)
      assert.equal(await read('passing'), '穿过范围')
      assert.equal(await read('closest'), '距门缘最近 1.65 km')
      await snapshot('measure-inside')
      mark('第二次掠过  ·  穿过通行球')
      await run()
      await wait(() => document.querySelector('#soundings[data-inside=true]'))
      await p.waitForTimeout(490)
      const low = await measure()
      assert(low.d < 3.833 && low.d >= 2.95)
      await snapshot('measure-transit')
      await height(2)
      await rest(1280)
      await check(Math.hypot(base, 2), 2)
      assert.equal((await measure()).system, 0)
      mark('主动接近过门  ·  信风 IX 的另一端')
      await tap('exit')
      await click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await rest(1710)
      await press('d')
      await wait(() => messages.self.action === 'jump')
      await wait(() => messages.scene.sector.id === 16)
      await rest(2180)
      await show()
      await rest(2320)
      await check(13.333, null)
      await snapshot('measure-arrival')
      await press('Shift+h')
      await rest(2780)
      assert.deepEqual(errors, [])
    }
    if (folder) await record(p, resolve(folder), shot)
    else await shot(() => {})
  },
  { prepare: folder ? prepare : undefined, states: [{}], pilotIds: ['u00000000000005e4'] },
)
if (folder) {
  const movie = resolve(folder, 'marks.mp4')
  encode(folder, movie, true)
  chapters(folder, movie, 'docs/crosscut.mp4', '星潮 · 掠过信风门')
}
