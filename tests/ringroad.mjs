// One continuous trip, with three different gate architectures and no
// teleporting fixtures. Read each range from the server's actual scene.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import {
  stars,
  gateWay,
  gateKey,
  passages,
  gateType,
  edgeLength,
  stationName,
} from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
import { checkGateCoast, watchGateArrivals } from './shoreframes.mjs'
const file = process.env.SW_ECHO
const route = [0, 16, 1421, 13]
const pilotIds = ['u00000000000005e4']
const states = [{ Sector: 0 }]
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const still = async (tag, ms = 1680) => {
      await p.mouse.move(4, 6)
      if (file) await p.waitForTimeout(ms)
      else {
        await p.waitForTimeout(Math.min(ms, 650))
        await snapshot('rings-' + tag)
      }
    }
    const cinema = async (show) => {
      if ((await p.locator('body.cinema').count()) !== Number(show)) await key('Control+F9')
      assert.equal(await p.locator('body.cinema').count(), Number(show))
    }
    const confirm = async (id, way, range) => {
      const got = await p.evaluate(() => {
        const u = messages.self,
          m = messages.scene
        const hubs = m.entities.filter((e) => e.kind === 'gate' || e.kind === 'station')
        const agent = m.entities.find((e) => e.id === u.id)
        const radius =
          hubs.length === 1 ? Math.hypot(hubs[0].x - agent.x, hubs[0].y - agent.y,(hubs[0].z||0)-(agent.z||0))-(hubs[0].rimM||0)/1000 : null
        return {
          id: m.sector.id,
          way: m.sector.orbit || 0,
          gate: hubs[0]?.id,
          kind: hubs[0]?.kind,
          radius,
          grace: m.reception?.[u.id] || 0,
          hubs: hubs.length,
        }
      })
      console.log('stop', JSON.stringify(got))
      assert.deepEqual(
        [got.id, got.way, got.hubs, got.kind],
        [id, way, 1, way ? 'gate' : 'station'],
      )
      if (range === 7.8) {
        const first = await checkGateCoast(p, id, got.gate, range)
        assert.equal(first.drop.exit, 100)
        assert.ok(got.radius < 7.8 && got.radius > 7.60)
      } else if (range) assert.ok(Math.abs(range - got.radius) <= Math.sqrt(3)*.005+1e-9)
      if (range === 12) assert.ok(got.grace > 0)
    }
    await p.waitForTimeout(2100)
    const flight = async (mark) => {
      let from = 0
      await confirm(0, 0)
      for (let i = 0; i < 3; i++) {
        const a = route[i],
          b = route[i + 1]
        const way = gateWay(a, b),
          entry = gateWay(b, a)
        const label = gateKey(a, b)
        const { au, time } = leg(a, from, way, 0)
        const text = au.toFixed(2) + ' AU'
        const kind = passages[gateType(stars[a], stars[b])]
        const title = stars[a].name + ' · ' + (i ? '换门' : '离港') + '　' + text
        mark(title)
        await click('#rows [data-hop="' + label + '"]')
        assert.ok((await p.locator('#rows [data-hop="' + label + '"]').innerText()).includes(text))
        await still(i + '-plan', 2380)
        await click('#commands [data-flyto=warp]')
        await wait(() => messages.self.action === 'spool')
        await p.mouse.move(4, 6)
        if (i > 0) {
          await wait(() => messages.self.action === 'cross')
          await cinema(true)
          await wait(() => messages.self.phase > 0.48, null, time*1000+2500)
          await still(i + '-leg', 95)
          await wait(() => messages.self.phase > 0.89, null, time*1000+2500)
          await cinema(false)
        }
        await wait(
          (w) => messages.scene.sector.orbit === w && messages.self.action === 'idle',
          way,
          (time + 7) * 1000,
        )
        await confirm(a, way, 7.8)
        mark(kind + '门 · 距门 7.8 km　' + stars[a].name + ' 至 ' + stars[b].name)
        await click('#rows [data-select="' + label + '"]')
        await wait(() => document.querySelector('#world').dataset.projection)
        await still(i + '-gate', 2480)
        await key('d')
        await wait(() => messages.self.action === 'jump')
        // Hide instruments only on the exterior pass; flight is still live.
        if (i > 0) await cinema(true)
        await wait(() => document.querySelector('#world').dataset.sheath)
        mark(kind + '过门 · 主星间 ' + edgeLength(stars[a], stars[b]).toFixed(3) + ' 光年')
        await still(i + '-charge', 465)
        await wait((d) => messages.scene.sector.id === d, b, 12500)
        await confirm(b, entry, 12)
        await wait(
          (d) => document.querySelector('#world').dataset.passage === d,
          b + '/' + entry,
          2100,
        )
        await still(i + '-light', 185)
        await still(i + '-trail', 365)
        await still(i + '-coast', 1050)
        await cinema(false)
        mark(stars[b].name + ' · 接收门外 12 km')
        await still(i + '-in', 2360)
        from = entry
      }
      const final = route.at(-1)
      const dock = leg(final, from, 0)
      mark(stationName(final) + ' · 进港航程 ' + dock.au.toFixed(2) + ' AU')
      await click('#rows [data-hop=port]')
      await still('final', 1880)
      await key('d')
      await wait(() => messages.self.action === 'spool')
      await wait(() => !messages.scene.sector.orbit && messages.self.docked, null, dock.time*1000+25000)
      mark('雁归 · 造船厂靠泊')
      await confirm(final, 0)
      await still('dock', 4410)
      console.log(
        'PASS three distinct pairs, three transfers, four local warps, three 12km arrivals and dock',
      )
    }
    if (file) await record(p, resolve(file), flight)
    else await flight(() => {})
  },
  { states, pilotIds, prepare: async p => {
    if (file) await prepare(p)
    await watchGateArrivals(p)
  } },
)
if (file) {
  const raw = resolve(file, 'rings.mp4')
  encode(file, raw, true)
  chapters(file, raw, 'docs/gatepass.mp4', '星潮 · 从曙光到雁归')
}
