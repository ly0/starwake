// One continuous pilot. Compare the same gate at two deliberate ranges,
// with an explicit docking and then an explicit jump across the paired link.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { coastFrame } from './coastframe.mjs'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateKey } from '../web/galaxy.js'
const folder = process.env.SW_LANDING
await game(
  async (pilot) => {
    const { p, click, wait, snapshot, action } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const move = () => p.mouse.move(4, 4)
    const rest = (ms) => p.waitForTimeout(folder ? ms : Math.min(ms, 330))
    const still = async (name) => {
      await move()
      if (!folder) await snapshot('final-' + name)
    }
    const option = (n) => click('#approach-plan [data-km="' + n + '"]')
    const gate = gateKey(0, 16)
    const remote = (k) => p.locator('#rows [data-hop="' + k + '"]')
    let glide
    const begin = async (to, n, name) => {
      await click('#approach-plan [data-begin]')
      await move()
      await wait((n) => messages.self.action === 'spool' && messages.self.orbitKm === n, n)
      await wait((n) => messages.self.action === 'cross' && messages.self.orbitKm === n, n)
      glide = coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive]))
      await wait(() => messages.self.phase >= 0.27)
      await still(name + '-cross')
      await wait(
        (t) => (messages.scene.sector.orbit || 0) === t && messages.self.action === 'idle',
        to,
        22000,
      )
    }
    const check = async (id, n) => {
      const d = await p.evaluate(() => {
        const a = messages.scene.entities
        const me = a.find((q) => q.id === messages.self.id)
        const gates = a.filter((q) => q.kind === 'gate')
        const ports = a.filter((q) => q.kind === 'station')
        const hub = gates[0] || ports[0]
        return [
          messages.scene.sector.id,
          gates.length,
          ports.length,
          window.testGap(me, hub),
          messages.scene.frame,
          messages.self.speed,
        ]
      })
      console.log('landing', d)
      assert.deepEqual(d.slice(0, 3), [id, n === 3 ? 0 : 1, n === 3 ? 1 : 0])
      const drift = id === 0 ? glide(d[4]) : { km: 0, speed: 0 }
      assert.equal(d[5], drift.speed)
      assert(Math.abs(d[3] + drift.km - n) < 0.012)
    }
    await key('h')
    await key('h')
    await move()
    await p.waitForTimeout(1900)
    const trip = async (mark) => {
      mark('曙光 III · 岚港到信风门 11.55 AU')
      await rest(1770)
      await remote(gate).click({ button: 'right' })
      await rest(1450)
      await still('menu')
      await click('#context [data-flyto=landing]')
      await move()
      await rest(1510)
      await option(20)
      await move()
      await rest(2470)
      await still('far-plan')
      mark('航程 11.55 AU · 选择 20 公里')
      await begin(34, 20, 'far')
      await check(0, 20)
      mark('曙光 VI · 信风门外 20 公里')
      await p.waitForTimeout(1820)
      await click('[data-channel=log]')
      await still('far')
      await rest(2450)
      await key('h')
      await rest(1620)
      await still('far-clear')
      await key('h')
      await remote('port').click()
      await rest(980)
      await click('#subject [data-flyto=landing]')
      await option(5)
      await p.locator('#approach-plan input').press('ArrowLeft')
      await p.locator('#approach-plan input').press('ArrowLeft')
      await move()
      mark('返回岚港 · 选择 3 公里')
      await rest(2270)
      await still('port-plan')
      await begin(0, 3, 'port')
      await check(0, 3)
      await p.waitForTimeout(2190)
      await still('port')
      await rest(1300)
      mark('接近至 1 公里内 · 停靠岚港')
      await key('d')
      await wait(() => messages.self.docked)
      await p.waitForTimeout(1050)
      await rest(1950)
      await still('inside')
      await key('.')
      await click('.sky-filter [data-changes*="gates"]')
      await click('.orbital-row[data-way="34"]')
      mark('从轨道图选中同一座星门')
      await move()
      await rest(2070)
      await still('chart')
      await action('orbitRange')
      await option(2)
      await move()
      await rest(2280)
      await still('near-plan')
      mark('仍是 11.55 AU · 这一次停在 2 公里')
      await begin(34, 2, 'near')
      await check(0, 2)
      mark('信风门内侧投影 · 对侧行星')
      await p.waitForTimeout(1990)
      await still('near')
      await rest(2010)
      await key('h')
      await rest(1720)
      await still('near-clear')
      await key('h')
      await rest(600)
      mark('主动过门 · 接收端 12 公里')
      await key('d')
      await wait(() => messages.scene.sector.id === 16)
      await check(16, 12)
      await p.waitForTimeout(1840)
      await still('twelve')
      await rest(2980)
      console.log('PASS 20 km outbound, 3 km inbound, dock, 2 km outbound and 12 km reception')
    }
    if (folder) await record(p, resolve(folder), trip)
    else await trip(() => {})
  },
  { prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'pass.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/approaches.mp4', '星潮 · 同一座信风门，二十公里和两公里')
}
