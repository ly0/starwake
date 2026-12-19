// A two-player sale, a dry fit and a flight under the purchased drive.
// The seller starts with issuer points. The buyer has the required rank,
// but no LP and no drive in stock. No scripted camera or clock changes.
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { starter, pack } from '../web/fitdata.js'
import { gateKey, gateWay, portAt } from '../web/galaxy.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const film = process.env.SW_YARD_FILM
const ship = starter({ catalog }),
  original = pack(ship)
const gate = gateKey(256, 512),
  way = gateWay(256, 512)
const states = [0, 160].map((lp) => ({
  Docked: true,
  Sector: 256,
  Orbit: 37,
  Credits: 65000,
  Career: {
    ranks: catalog.skills.map((_, i) => (i === 13 && lp === 0 ? 2 : 0)),
    equipment: { ships: [original], order: 1, loyalty: [lp, 0, 0, 0, 0, 0] },
  },
}))
await game(
  async (pilot, errors, companion) => {
    const { p, click, wait, snapshot, close } = await pilot(1920, 1080, 0)
    const seller = await companion(1)
    const lot = { item: 81, value: 1, origin: portAt(256, 37) + 1 }
    seller.send('partTrade', { ...lot, mode: 'redeem', price: 15800, slot: 160, ref: 2 })
    seller.send('partTrade', { ...lot, mode: 'ask', price: 20600, ref: 3 })
    const hold = (ms) => p.waitForTimeout(film ? ms : Math.min(ms, 320))
    const shot = async (name, ms = 1400) => {
      await p.mouse.move(67, 924)
      await hold(ms)
      if (!film) await snapshot(name)
      assert.deepEqual(errors, [])
    }
    const key = (k) => p.keyboard.press(k)
    const pick = (k, opt) => click(`.mc-panel [data-key="${k}"]` + (opt ? `[data-option="${opt}"]` : ''))
    const yes = () => click('#checkAction [data-do=yes]')
    const angle = async () => {
      const r = await p.locator('.mc-ports').boundingBox()
      const x = r.x + r.width * 0.24,
        y = r.y + r.height * 0.47
      await p.mouse.move(x, y)
      await p.mouse.down()
      for (let k = 1; k <= 32; k++) {
        await p.mouse.move(x + 3.8 * k, y + Math.sin(k * 0.09) * 40)
        if (film) await p.waitForTimeout(24)
      }
      await p.mouse.up()
    }
    const run = async (mark) => {
      mark('朝雾洲 · 轨道学宫')
      await shot('dock', 1900)
      await key('b')
      await click('.paneTabs [data-tab=parts]')
      await wait(() => messages.parts?.item === 77 && document.querySelector('.pm-hero'))
      await click('.pm-tabs [data-key=compare]')
      await shot('variants', 1950)
      mark('同一中槽 · 对照两款加力燃烧器')
      await click('[data-do=pmCompare][data-key=open]')
      await pick('focus', 80)
      await pick('pin')
      await pick('focus', 81)
      await wait(() => messages.parts.asks?.[81] === 20600)
      await shot('flight', 2200)
      await pick('pair')
      await p.locator('.mc-ports[data-mounted] canvas').waitFor()
      await shot('linked', 1950)
      await pick('unfold')
      await shot('exploded', 1450)
      await angle()
      await shot('tilt', 810)
      await pick('unfold')
      await pick('tab', 'skills')
      await shot('ranks', 2310)
      mark('本港卖单 · 买下鹞风')
      await pick('tab', 'supply')
      await shot('supplier', 1590)
      await pick('market')
      await wait(() => messages.parts?.item === 81 && messages.parts.book?.[0]?.price === 20600)
      await shot('book')
      await click('.pm-body [data-mode=takeAsk]:enabled')
      await shot('price', 1870)
      await yes()
      await wait(() => messages.self.credits === 44400 && messages.parts.stock[81] === 1)
      assert.equal(await p.evaluate(() => messages.brief.career.equipment.ships[0]), original)
      await shot('stock')
      mark('启用装备 · 中槽一')
      await click('.pm-terminal [data-do=pmFit]:visible')
      {
        await p.locator('.outfit.simulation').waitFor()
        ship.slots[8] = 81
        assert.equal(await p.locator('.outfit').getAttribute('data-code'), pack(ship))
        await shot('plan', 2220)
        await click('.ft-submit:enabled')
        await shot('invoice', 1700)
        await yes()
        await wait(
          (k) => messages.brief.career.equipment.ships[0] === k && !messages.brief.parts?.[81],
          pack(ship),
        )
        assert.equal(await p.evaluate(() => messages.self.credits), 44400)
        await shot('installed', 1700)
      }
      await close()
      mark('离港 · 前往夕岚洲星门')
      await click('#services [data-act=undock]')
      await wait(() => !messages.self.docked)
      await shot('departure', 2410)
      await wait(() => messages.self.action !== 'castoff')
      await click('#tabs [data-filter=system]')
      await click('[data-directory="0"]')
      await click('#rows [data-address="512"]')
      await shot('gate', 1200)
      await key('Backquote')
      await hold(610)
      await key('s')
      await hold(620)
      await key('Shift+ArrowUp')
      await hold(380)
      await key('Shift+ArrowUp')
      assert.equal(await p.locator('#helm-rose').getAttribute('data-km'), '12')
      await shot('distance', 1620)
      await key('Enter')
      await wait(() => messages.self.action === 'cross', null, 15000)
      mark('折航 9.56 AU · 门缘外 12 km')
      await shot('cross', 3460)
      await wait((k) => messages.scene?.sector.orbit === k && messages.self.action === 'idle', way, 30000)
      const gap = await p.evaluate(() => {
        const { self, scene } = messages
        return window.testGap(
          scene.entities.find((e) => e.id === self.id),
          scene.entities.find((e) => e.kind === 'gate'),
        )
      })
      assert.ok(Math.abs(gap - 12) < 0.035, 'gate rim gap ' + gap)
      await click('#tabs [data-filter=all]')
      await click(`#rows [data-select="${gate}"]`)
      await shot('arrival', 1750)
      mark('实飞 · 加力环绕')
      await key('Backquote')
      await key('w')
      assert.equal(await p.locator('#helm-rose').getAttribute('data-km'), '5')
      await shot('ring', 1960)
      await key('Enter')
      await wait(() => messages.self.action === 'orbit' && messages.self.orbitKm === 5)
      await key('Alt+F1')
      await wait(() => messages.self.boost > 0)
      await shot('underway', 3140)
      await wait(() => messages.self.boost === 0 || !messages.self.boost, null, 11000)
      await shot('coast', 1800)
      assert.equal(await p.evaluate(() => messages.scene.sector.id), 256)
      console.log(
        'PASS 2 pilots, one faction sale and fit, 44,400 CR left, dock to gate rim',
        gap,
        'boost in 5 km orbit',
      )
    }
    await p.waitForTimeout(1250)
    if (film) {
      await record(p, film, run)
      const raw = join(film, 'voyage.mp4')
      encode(film, raw, true)
      chapters(film, raw, join(film, 'watch.mp4'), '星潮 · 鹞风首航')
    } else await run((label) => console.log(label))
    assert.deepEqual(errors, [])
  },
  { states, gpu: true, pilotNames: ['宛沙', '梭鱼工坊'], prepare: film ? prepare : undefined },
)
