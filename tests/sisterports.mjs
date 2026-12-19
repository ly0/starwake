// One continuous voyage from an inhabited moon to a remote receiving
// grid. WebSocket state is only observed. All movement uses the real UI.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { stars, gateDest, gateWay, edgeLength } from '../web/galaxy.js'
import { leg, KM_AU } from '../web/astrometry.js'
const dir = process.env.SW_HARBOUR_FILM
const id = 256,
  start = 20,
  mate = 37,
  gate = 36
const peer = gateDest(stars[id], gate),
  receiver = gateWay(peer, id)
const short = leg(id, start, mate).au,
  distant = leg(id, mate, gate).au
const ly = edgeLength(stars[id], stars[peer])
assert.deepEqual([peer, receiver], [512, 26])
assert.equal(Math.round(short * KM_AU), 1259)
assert.equal(distant.toFixed(2), '9.56')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, action } = await pilot(1920, 1080, 0)
    const bay = (k) => click('[data-act=bay-' + k + ']')
    const key = (k) => p.keyboard.press(k)
    const rest = async (ms, name) => {
      await p.mouse.move(11, 4)
      await p.waitForTimeout(dir ? ms : Math.min(ms, name ? 1160 : 550))
      if (name && !dir) await snapshot('sister-' + name)
    }
    const check = async (system, way, type, km, fold, jump = 0) => {
      await wait(
        ([s, i]) => messages.scene.sector.id === s && messages.scene.sector.orbit === i,
        [system, way],
        33000,
      )
      if (jump || fold)
        await wait(
          ([f, j]) =>
            Math.abs(messages.brief?.career.travel?.au - f) < 1e-9 &&
            Math.abs(messages.brief.career.travel.ly - j) < 1e-9,
          [fold, jump],
        )
      const state = await p.evaluate(() => {
        const { scene, self, brief } = messages
        const me = scene.entities.find((x) => x.id === self.id)
        const installations = scene.entities.filter((x) => ['station', 'gate'].includes(x.kind))
        const a = installations[0]
        return {
          sites: installations.map((x) => x.kind),
          d: testGap(a, me),
          docked: self.docked,
          au: brief.career.travel?.au || 0,
          ly: brief.career.travel?.ly || 0,
        }
      })
      console.log(system, way, state)
      assert.deepEqual(state.sites, [type])
      assert.equal(state.docked, type === 'station')
      if (km != null) assert(Math.abs(km - state.d) < 0.035)
      assert.deepEqual(errors, [])
    }
    async function run(mark) {
      await check(id, start, 'station')
      mark('朝雾洲 IV-1 · 月面精炼所')
      await rest(3020, 'moor')
      await bay('porthole')
      await rest(1600)
      await key('h')
      mark('同一颗卫星')
      await rest(2950, 'view')
      await key('h')
      await rest(790)
      await bay('probe')
      await wait(() => document.querySelector('#port-meter [data-pm=neighbour]'))
      const meter = p.locator('#port-meter')
      const reading = await meter.innerText()
      assert(reading.includes('1,259 km') && reading.includes('9.56 AU'), reading)
      mark('舷窗测距 · 邻港与最近星门')
      await rest(4460, 'meter')
      await click('#port-meter [data-pm=neighbour]')
      await wait(() => document.querySelector('#observatory[open]')?.dataset.object === 'w37')
      mark('观测邻港 · 相距 1,259 km')
      await rest(3140, 'scope')
      await key('b')
      await wait(
        () =>
          document.querySelector('#observatory:not([data-focusing]) .ob-acquire')?.dataset.stage ===
          'model',
      )
      mark('轨道学宫 · 天球讲堂')
      await rest(4100, 'station')
      await key('/')
      await meter.waitFor()
      await rest(750)
      await bay('adjacent')
      await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('1,259 km'))
      mark('等比轨道 · 航线最低高度 670 km')
      await rest(3870, 'orbit')
      await action('mooring')
      await wait(() => messages.self.action === 'spool' || messages.self.action === 'cross', null, 24000)
      mark('离港 · 飞往同月邻港')
      await key('h')
      await wait(() => document.querySelector('#world').dataset.orbitalPass === '256/20/37')
      await rest(800, 'flight')
      await wait(() => messages.scene.sector.orbit === 37)
      await rest(1080, 'arrival')
      await key('h')
      await wait(() => messages.self.docked, null, 31000)
      await check(id, mate, 'station', null, short)
      mark('学宫停靠 · 两座独立机库')
      await rest(2300, 'academy')
      await bay('nearest')
      await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('9.56 AU'))
      mark('朝雾洲 VI 高轨 · 离港 9.56 AU')
      await rest(3880, 'door')
      await click('[data-scale=section]')
      await rest(2650, 'depth')
      await action('setOrbit')
      await wait(() => messages.self.action === 'cross', null, 24000)
      mark('穿过行星轨道')
      await rest(1100, 'outward')
      await key('h')
      await wait(() => messages.scene.sector.orbit === 36 && messages.self.action === 'idle', null, 19000)
      await check(id, gate, 'gate', 7.8, short + distant)
      mark('夕岚洲门前 · 7.8 km')
      await rest(3780, 'threshold')
      await key('h')
      await rest(2670, 'apron')
      mark('过门 · 主星间距 0.7154 光年')
      await key('d')
      await wait(() => messages.scene.sector.id === 512, null, 30000)
      await check(peer, receiver, 'gate', 12, short + distant, ly)
      mark('夕岚洲 V 高轨 · 接收门外 12 km')
      await rest(3050, 'receive')
      await key('h')
      await rest(3560, 'end')
      console.log(
        'PASS shared moon, station transfer, gate, receiver, AU and ly ledger',
        short,
        distant,
        ly,
      )
    }
    await key('h')
    await key('h')
    await p.waitForTimeout(2790)
    try {
      if (dir) await record(p, dir, run)
      else await run(() => {})
    } catch (error) {
      await snapshot('sister-fail')
      console.log(errors.slice(0, 3))
      throw error
    }
  },
  { states: [{ Sector: id, Orbit: start, Docked: true }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/sisterports.mp4', '星潮 · 从两座月港到星门')
}
