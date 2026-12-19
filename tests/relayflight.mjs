// Fly an entire route using the public cockpit. Photometry and the two
// route sheets are read-only, neither sheet initiates the next movement.
import { game } from './harness.mjs'
import { checkGateCoast, watchGateArrivals } from './shoreframes.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { gateKey, gateWay } from '../web/galaxy.js'
const folder = process.env.SW_RELAY_RECORDING

await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const hold = (ms) => p.waitForTimeout(folder ? ms : Math.min(ms, 850))
    const shot = async (id) => {
      await p.mouse.move(12, 26)
      if (!folder) await snapshot('relay-' + id)
    }
    const card = p.locator('.arrival-card')
    const here = () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
      ])
    const testGate = async (from, to, expected) => {
      const actual = await p.evaluate(
        (g) => {
          const items = messages.scene.entities,
            me = items.find((e) => e.id === messages.self.id),
            gate = items.find((e) => e.id === g)
          return [
            items.filter((e) => e.kind === 'gate').length,
            items.filter((e) => e.kind === 'station').length,
            Math.hypot(me.x - gate.x, me.y - gate.y,(me.z||0)-(gate.z||0))-gate.rimM/1000,
          ]
        },
        gateKey(from, to),
      )
      assert.deepEqual(actual.slice(0, 2), [1, 0])
      if (from === 0) {
        const first = await checkGateCoast(p,from,gateKey(from,to),expected)
        assert.equal(first.drop.exit,100)
      } else {
        assert.ok(Math.abs(actual[2]-expected)<.009)
      }
      assert.ok(actual[2] <= expected+.009 && actual[2] > expected-.32, JSON.stringify(actual))
      console.log('gate', from, 'to', to, 'distance', actual[2], 'km, 0 local stations')
    }
    const projection = async (name) => {
      await wait((x) => document.querySelector('#world')?.dataset.projection === x, name)
      await card.waitFor({ state: 'visible' })
      console.log('optical display', (await card.innerText()).replaceAll('\n', ' '))
    }
    const chart = async (tag) => {
      const state = await here()
      await card.click()
      await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('31.94 AU'))
      assert.match(await p.locator('.local-label h3').innerText(), /信风/)
      assert.match(await p.locator('.orbit-target').innerText(), /岚港空间站/)
      await hold(2540)
      await shot(tag)
      assert.deepEqual(await here(), state)
    }
    await key('h')
    await key('h')
    await p.waitForTimeout(910)
    async function flight(mark) {
      mark('曙光 III · 岚港启程')
      await click('#rows [data-hop="' + gateKey(0, 16) + '"]')
      await hold(1980)
      await shot('port')
      assert.equal(
        await p.evaluate(() => messages.scene.entities.filter((e) => e.kind === 'gate').length),
        0,
      )
      assert.match(
        await p.locator('#rows [data-hop="' + gateKey(0, 16) + '"]').innerText(),
        /11\.55 AU/,
      )
      mark('第一段 · 11.55 AU 到达信风门')
      await click('#commands [data-flyto=warp]')
      await p.mouse.move(12, 26)
      await wait(() => messages.self.action === 'spool')
      await wait(
        () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
        null,
        27500,
      )
      await testGate(0, 16, 7.8)
      mark('信风门外 · 距离 7.8 km')
      await hold(1540)
      await click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await projection('b13')
      await hold(1530)
      await shot('outbound')
      await key('v')
      await hold(2610)
      await shot('glass')
      mark('接收门投影 · 信风 IX 冰封行星')
      await key('h')
      await hold(2660)
      await shot('ice')
      await key('h')
      assert.match(await card.innerText(), /对侧投影/)
      assert.match(await card.innerText(), /0\.894 光年/)
      mark('尚未过门 · 预览接收门至岚港的距离')
      await chart('remote')
      await key('Escape')
      await key('r')
      await hold(2080)
      await shot('return')
      mark('第二段 · 接近至 2.5 km　两地恒星相隔 0.894 光年')
      await key('d')
      await wait(() => messages.self.action === 'jump')
      await wait(() => {
        const list = messages.scene.entities,
          g = list.find((e) => e.kind === 'gate'),
          me = list.find((e) => e.id === messages.self.id)
        return g && Math.hypot(me.x - g.x, me.y - g.y) < 4.4
      })
      await wait(() => document.querySelector('#world').dataset.coupling)
      await shot('approach')
      if (!folder) {
        await p.waitForTimeout(460)
        await shot('coupling')
      }
      await wait(() => messages.scene.sector.id === 16, null, 22500)
      assert.equal((await here())[1], gateWay(16, 0))
      await testGate(16, 0, 12)
      mark('信风 IX · 抵达本地接收门外 12 km')
      await hold(1680)
      await shot('arrival')
      await p
        .locator('.arrival-card[data-subject=arrived]')
        .waitFor({ state: 'visible', timeout: 5500 })
      assert.equal(await p.locator('#world').getAttribute('data-projection'), null)
      assert.equal(await p.locator('#world').getAttribute('data-coupling'), null)
      assert.match(await card.innerText(), /已抵达 · 信风/)
      assert.match(await card.innerText(), /31\.94 AU/)
      assert.ok(await p.evaluate(() => messages.scene.reception?.[messages.self.id] > 0))
      await hold(1450)
      mark('当地航图 · 信风中心港仍在 31.94 AU 外')
      await chart('local')
      assert.equal(await p.locator('#content [data-do=mooring]').count(), 1)
      await key('Escape')
      await hold(680)
      await shot('localback')
      mark('回望来路 · 曙光 VI 氨云行星')
      await key('v')
      await projection('b10')
      await hold(2320)
      await shot('reverse')
      assert.match(await card.innerText(), /11\.55 AU/)
      await key('r')
      await hold(1270)
      await click('#rows [data-hop=port]')
      await hold(1300)
      await shot('inbound')
      mark('第三段 · 从信风门区折航进港')
      await key('d')
      await wait(() => messages.self.action === 'spool')
      await hold(850)
      assert.ok(!(await p.evaluate(() => messages.scene.reception?.[messages.self.id])))
      const ticks = await p.evaluate(() => messages.self.inbound.ticks)
      await wait(() => !messages.scene.sector.orbit && messages.self.docked, null, ticks * 200 + 35000)
      mark('信风 III · 岚港空间站靠泊')
      await hold(3130)
      await shot('docked')
      assert.equal((await here())[0], 16)
      assert.equal(
        await p.evaluate(() => messages.scene.entities.filter((e) => e.kind === 'gate').length),
        0,
      )
      assert.equal(await card.isVisible(), false)
      console.log(
        'PASS manual port-gate-receiver-port with distinct arrival vs return, both charts, three flight legs, dock and HUD',
      )
    }
    if (folder) await record(p, resolve(folder), flight)
    else await flight(() => {})
  },
  { prepare: async p => {
    if (folder) await prepare(p)
    await watchGateArrivals(p)
  } },
)
if (folder) {
  const raw = resolve(folder, 'pass.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/relay.mp4', '星潮 · 信风门对侧的天光')
}
