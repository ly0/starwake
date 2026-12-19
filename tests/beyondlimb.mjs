// A local planet conceals the exit but never the distant primary. Verify
// the measured rays, inspect the real receiving grid and dock at the far
// port using the same itinerary, approach and transport as a player.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { leg } from '../web/astrometry.js'
import { gateWay } from '../web/galaxy.js'
const dir = process.env.SW_BEYONDLIMB_FILM
const go = leg(0, 5, 37),
  inbound = leg(80, 29, 0)
assert.equal(gateWay(0, 80), 37)
assert.equal(gateWay(80, 0), 29)
await game(
  async (pilot, errors) => {
    const { p, wait, click, open, tab, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const rest = async (ms, tag) => {
      await p.mouse.move(3, 4)
      await p.waitForTimeout(dir ? ms : Math.min(ms, tag ? 1250 : 390))
      if (tag && !dir) await snapshot('beam-' + tag)
    }
    const grid = async (id, way) => {
      const v = await p.evaluate(() => {
        const { sector, entities } = messages.scene
        const a = entities.find((q) => q.id === messages.self.id)
        const b = entities.find((q) => q.kind === 'gate')
        return {
          id: sector.id,
          way: sector.orbit || 0,
          station: entities.filter((q) => q.kind === 'station').length,
          gate: entities.filter((q) => q.kind === 'gate').length,
          km: b ? window.testGap(b, a) : null,
          action: messages.self.action,
          docked: messages.self.docked,
          au: messages.brief.career.travel?.au || 0,
        }
      })
      console.log('grid', v)
      assert.deepEqual([v.id, v.way], [id, way])
      const gate = way === 29 || way === 37
      assert.deepEqual([v.gate, v.station], gate ? [1, 0] : [0, 1])
      return v
    }
    const star = (n) => click('.finder-group [data-star="' + n + '"]')
    const horizon = async (place) => {
      await click('[data-find=horizon]')
      await wait((id) => document.querySelector('#starArc')?.dataset.system === String(id), place)
    }
    const angle = () => p.locator('#starArc [data-gap]').innerText()
    const run = async (mark) => {
      mark('曙光 I · 近日能源站')
      await rest(3330, 'harbour')
      await grid(0, 5)
      await key('h')
      await rest(960)
      await key(',')
      await star(80)
      mark('从站外看晨星湾主星')
      await rest(3260, 'target')
      assert.equal(await p.locator('[data-sky-status]').innerText(), '')
      await horizon(80)
      mark('主星和门址 · 相隔 60.27°')
      await rest(4360, 'covered')
      assert.equal(await angle(), '60.27°')
      assert.equal(await p.locator('#starArc').getAttribute('data-block'), 'b5')
      await click('[data-rb=wide]')
      await rest(2390, 'both')
      await click('[data-rb=door]')
      mark('转向本地门址 · 被行星遮挡')
      await rest(3010, 'blocked')
      assert.equal(await p.locator('[data-sky-status]').innerText(), '天体遮挡')
      assert.equal(await p.locator('[data-find-range]').innerText(), '44.57 AU')
      await key('/')
      await wait(() => document.querySelector('#observatory')?.dataset.object === 'w37')
      await rest(3370, 'optic')
      await key('Escape')
      await wait(() => document.querySelector('#finder')?.dataset.ray === 'gate')
      await rest(1630)
      await click('[data-find=pin]')
      await wait(() => document.querySelector('#itinerary [data-act=nextGate]'))
      assert.match(await p.locator('#itinerary').innerText(), /44\.57 AU/)
      assert.equal((await grid(0, 5)).action, 'idle')
      mark('标记航线 · 44.57 AU')
      await rest(3210, 'plot')
      await click('#itinerary [data-act=nextGate]')
      await wait(() => messages.self.action === 'cross', null, 26000)
      mark('折航 · 从行星近旁到深空')
      await rest(1090, 'going')
      await key('h')
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.57, null, 23000)
      await rest(340, 'flight')
      await wait(() => messages.scene.sector.orbit === 37, null, 26000)
      mark('接近晨星湾门')
      const departure = await grid(0, 37)
      assert(departure.km < 10 && departure.km > 0)
      await rest(900, 'gate')
      await wait(
        () => messages.scene.sector.id === 80 && messages.scene.sector.orbit === 29,
        null,
        28000,
      )
      mark('晨星湾 VII 高轨 · 接收门')
      const receipt = await grid(80, 29)
      assert(Math.abs(receipt.km - 12) < 0.03)
      await rest(3600, 'incoming')
      await key('h')
      await rest(1600, 'away')
      await key('Shift+v')
      await wait(() => document.querySelector('#world').dataset.pair)
      mark('接收门与晨星湾 VII')
      await rest(2480, 'address')
      await key('h')
      await rest(3000, 'orbit')
      await key('h')
      await key('Shift+v')
      await rest(724)
      await open('map')
      await tab('orbits')
      await click('.pg-open')
      await click('[data-pair="0-29"]')
      assert.match(await p.locator('.pg-info').innerText(), /24\.44 AU/)
      mark('接收门到本地岚港 · 24.44 AU')
      await rest(4150, 'compare')
      await click('.pg-actions [data-do=mooring]')
      await wait(() => messages.self.action === 'cross', null, 24000)
      mark('折航进港')
      await rest(1690, 'inbound')
      await key('h')
      await wait(() => messages.scene.sector.id === 80 && !messages.scene.sector.orbit, null, 31000)
      mark('晨星湾 II · 岚港站外')
      await rest(1620, 'harbour2')
      await key('h')
      await wait(() => messages.self.docked, null, 26000)
      await rest(2690, 'docked')
      const berth = await grid(80, 0)
      assert(Math.abs(berth.au - go.au - inbound.au) < 1e-8)
      mark('回望曙光 · 进港后的另一条视线')
      await key(',')
      await star(0)
      await horizon(0)
      await rest(4140, 'back')
      console.log('reverse angle', await angle())
      assert.equal(await p.locator('#starArc').getAttribute('data-block'), '')
      await key('Escape')
      await key('Escape')
      await rest(2260, 'last')
      assert.equal((await grid(80, 0)).docked, true)
      assert.deepEqual(errors, [])
      console.log(
        'PASS true field, blocked station exit sight line, marker, manual jump, second fold and docked reverse sight',
        go.au,
        inbound.au,
      )
    }
    await key('h')
    await p.waitForTimeout(2520)
    if (dir) await record(p, dir, run)
    else await run(() => {})
  },
  {
    states: [{ Sector: 0, Orbit: 5 }],
    pilotIds: ['u00000000000005e4'],
    prepare: dir ? prepare : undefined,
  },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/beyondlimb.mp4', '星潮 · 主星和门址，越过曙光 I 去晨星湾')
}
