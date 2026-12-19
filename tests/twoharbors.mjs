// A single continuous flight. Both stations serve the first moon of
// planet IV, but each has its own sky and distance to its local gate.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { stars, edgeLength, gateWay } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'

const dir = process.env.SW_WINDOW_FILM
const a = 4002,
  b = 4050,
  home = 16
const ga = gateWay(a, b),
  gb = gateWay(b, a)
const flight = leg(a, home, ga).au,
  inbound = leg(b, gb, home).au
const starsApart = edgeLength(stars[a], stars[b])
assert.deepEqual([ga, gb], [28, 25])
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, action, open, tab } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const bay = (name) => click('[data-act=bay-' + name + ']')
    async function rest(ms, name) {
      await p.mouse.move(8, 7)
      await p.waitForTimeout(dir ? ms : Math.min(name ? 1230 : 505, ms))
      if (name && !dir) await snapshot('parallel-' + name)
    }
    async function measure(point, gate, name) {
      await bay('probe')
      const meter = p.locator('#port-meter')
      await meter.waitFor()
      const body = meter.locator('[data-pm=body] strong')
      assert.equal(await meter.getAttribute('data-point'), 'b16')
      assert.equal(await body.innerText(), point + ' km')
      assert.equal(await meter.locator('[data-pm=gate] strong').innerText(), gate + ' AU')
      assert.equal(await meter.locator('[data-pm=star] strong').innerText(), '0.7484 光年')
      await rest(3950, name)
    }
    async function observe(target, id, name) {
      await click('#port-meter [data-pm=' + target + ']')
      const ob = p.locator('#observatory[open]')
      await ob.waitFor()
      assert.equal(await ob.getAttribute('data-object'), id)
      assert.equal(await ob.getAttribute('data-way'), '16')
      await rest(3950, name)
      await key('/')
      await ob.waitFor({ state: 'hidden' })
      await rest(740)
    }
    async function check(id, way, kind, km) {
      await wait(
        ([id, way]) => messages.scene.sector.id === id && messages.scene.sector.orbit === way,
        [id, way],
        34000,
      )
      const state = await p.evaluate(() => {
        const { scene, self, brief } = messages
        const me = scene.entities.find((q) => q.id === self.id)
        const sites = scene.entities.filter((q) => ['station', 'gate'].includes(q.kind))
        const q = sites[0]
        const km = q ? testGap(q, me) : null
        return {
          hubs: sites.map((q) => q.kind),
          km,
          au: brief.career.travel?.au || 0,
          ly: brief.career.travel?.ly || 0,
          docked: self.docked,
        }
      })
      console.log(id, way, JSON.stringify(state))
      assert.deepEqual(state.hubs, [kind])
      if (km != null) assert.ok(Math.abs(state.km - km) < 0.035)
      assert.deepEqual(errors, [])
      return state
    }
    async function run(mark) {
      mark('长松海 IV-1 · 月面精炼所')
      await rest(2840, 'moon')
      const start = await check(a, home, 'station')
      assert.ok(start.docked)
      await bay('porthole')
      await rest(1870)
      await key('h')
      mark('从舷窗望向环行星')
      await rest(4110, 'rings')
      await key('h')
      await rest(1140)
      mark('卫星表面 · 门址 · 主星')
      await measure('1,705', '5.67', 'origin')
      mark('门址在长松海 VI 高轨')
      await observe('gate', 'w28', 'gate')
      mark('对侧主星的真实方位')
      await observe('star', 'r4050', 'star')
      await bay('nearest')
      await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('5.67 AU'))
      mark('出发地到本地星门 · 5.67 AU')
      await rest(2910, 'route')
      await click('[data-scale=section]')
      await rest(2860, 'cut')
      await action('setOrbit')
      await wait(() => messages.self.action === 'cross', null, 26000)
      mark('离港折航')
      await rest(1100, 'out')
      await key('h')
      await wait(
        () => messages.scene.sector.orbit === 28 && messages.self.action === 'idle',
        null,
        23000,
      )
      const outward = await check(a, ga, 'gate', 7.8)
      assert.equal(outward.ly, start.ly)
      mark('金缕岬门前 · 7.8 km')
      await rest(3160, 'threshold')
      await key('h')
      await rest(1930, 'approach')
      mark('最北壁 · 主星间距 0.7484 光年')
      await key('d')
      await wait(() => messages.scene.sector.id === 4050, null, 32000)
      await check(b, gb, 'gate', 12)
      mark('金缕岬 V · 接收门外 12 km')
      await rest(2150, 'receive')
      await key('Shift+v')
      await wait(() => document.querySelector('#world').dataset.pair)
      await rest(1600)
      await key('h')
      await rest(3540, 'pair')
      await key('h')
      await key('Shift+v')
      await rest(690)
      await open('map')
      await tab('orbits')
      await click('.pg-open')
      await click('[data-pair="16-25"]')
      assert.match(await p.locator('.pg-info').innerText(), /9\.28 AU/)
      mark('接收门到月面精炼所 · 9.28 AU')
      await rest(3580, 'compare')
      await click('.pg-actions [data-do=mooring]')
      await wait(() => messages.self.action === 'cross', null, 27000)
      await rest(1530, 'in')
      await key('h')
      mark('折航至金缕岬 IV-1')
      await wait(() => messages.scene.sector.orbit === 16, null, 28000)
      await rest(1890, 'harbour')
      await key('h')
      await wait(() => messages.self.docked, null, 23000)
      mark('进入对侧精炼所')
      await rest(2910, 'dock')
      const here = await check(b, home, 'station')
      assert.ok(here.docked)
      assert.ok(Math.abs(here.au - start.au - flight - inbound) < 1e-8)
      assert.ok(Math.abs(here.ly - start.ly - starsApart) < 1e-8)
      await bay('porthole')
      await rest(1720)
      await key('h')
      mark('从另一颗卫星看回来')
      await rest(3650, 'return')
      await key('h')
      await rest(930)
      mark('反向测距 · 新的门距与天空')
      await measure('1,766', '9.28', 'dest')
      console.log(
        'PASS two moon stations, two separate gates, independent AU and ly increments',
        flight,
        inbound,
        starsApart,
      )
    }
    await key('h')
    await key('h')
    await p.waitForTimeout(3180)
    if (dir) await record(p, dir, run)
    else await run(() => {})
  },
  { states: [{ Sector: a, Orbit: home, Docked: true }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/twoharbors.mp4', '星潮 · 两座月港的舷窗')
}
