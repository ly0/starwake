// One real cross-constellation flight. The all-sky instrument hands the
// bearing back to the finder. The port marker hands off to orbital optics.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { fieldAt } from '../web/parallax.js'
import { skyTable } from '../web/skytable.js'
import { skyEllipse } from '../web/hammer.js'
import { leg } from '../web/astrometry.js'
import { stars, gateWay } from '../web/galaxy.js'
const dir = process.env.SW_ELLIPSE_FILM
const out = leg(0, 0, 33).au,
  back = leg(64, 27, 18).au
assert.notEqual(stars[0].group, stars[64].group)
assert.equal(gateWay(0, 64), 33)
assert.equal(gateWay(64, 0), 27)
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot, action } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const el = (q) => p.locator('#heavens ' + q)
    const star = (n) => click('.finder-group [data-star="' + n + '"]')
    const menu = (n) => el('select').selectOption(String(n))
    const sky = () => click('#finder [data-find=sphere]')
    const operate = (k) => click('#heavens [data-ht=' + k + ']')
    const text = (k) => el('[data-field=' + k + ']').innerText()
    const see = async (ms, label) => {
      await p.mouse.move(3, 5)
      await p.waitForTimeout(dir ? ms : Math.min(ms, label ? 1170 : 300))
      if (label && !dir) await snapshot('hemisphere-' + label)
    }
    async function grid(id, way, kind) {
      const state = await p.evaluate(() => {
        const { sector, entities } = messages.scene
        const me = entities.find((q) => q.id === messages.self.id)
        const objects = entities.filter((q) => ['station', 'gate'].includes(q.kind))
        const target = objects[0]
        return [
          sector.id,
          sector.orbit || 0,
          objects.map((t) => t.kind),
          messages.self.action,
          messages.brief.career.travel?.au || 0,
          target ? window.testGap(me, target) : 0,
        ]
      })
      console.log('region', ...state)
      assert.deepEqual(state.slice(0, 3), [id, way, [kind]])
      assert.deepEqual(errors, [])
      return state
    }
    async function run(mark) {
      mark('风筝座 · 曙光 III 岚港')
      await see(3600, 'station')
      const before = await grid(0, 0, 'station')
      await key('h')
      await see(720)
      await key(',')
      await star(16)
      await see(1750)
      await sky()
      await wait(() => document.querySelector('#heavens[data-zoom="1"]'))
      mark('九颗成员主星与十二条座内航道')
      await see(4360, 'group')
      assert.match(await text('lanes'), /12 对星门/)
      assert.match(await text('length'), /11\.55 AU/)
      await menu(112)
      mark('同座也需要中转')
      await see(2960, 'relay')
      assert.match(await text('gate'), /最少 2 跳/)
      await operate('links')
      await menu(64)
      mark('跨星座出口 · 烬海门')
      await see(3610, 'links')
      assert.equal(await text('length'), '18.22 AU')
      await operate('away')
      await see(2700, 'target')
      await operate('plus')
      mark('向落灰峡望去')
      await see(3110, 'focus')
      await operate('reset')
      await see(530)
      const rect = await el('.ht-images').boundingBox()
      const eye = fieldAt(0, 0),
        lens = skyEllipse(skyTable(eye)[64].yaw, rect.width)
      const point = lens.project(eye.byKey.get('w33').n)
      await p.mouse.move(rect.x + point.x, rect.y + point.y)
      await wait(() =>
        document.querySelector('#heavens [data-field=cursor]')?.innerText.includes('烬海门'),
      )
      await p.waitForTimeout(dir ? 1140 : 140)
      await p.mouse.click(rect.x + point.x, rect.y + point.y)
      await wait(() => document.querySelector('#finder')?.dataset.ray === 'gate')
      mark('本地门址 · 曙光 VII 高轨')
      await see(2980, 'gate')
      assert.equal(await p.locator('[data-find-range]').innerText(), '18.22 AU')
      await click('[data-find=pin]')
      await wait(() => document.querySelector('#itinerary [data-act=nextGate]'))
      assert.equal((await grid(0, 0, 'station'))[3], 'idle')
      await see(2200, 'wait')
      await click('#itinerary [data-act=nextGate]')
      await wait(() => messages.self.action === 'cross', null, 24000)
      mark('从岚港折航 18.22 AU')
      await see(1110, 'depart')
      await key('h')
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.55, null, 21000)
      await see(250, 'fold')
      await wait(() => messages.scene.sector.orbit === 33, null, 23000)
      mark('靠近烬海门')
      const threshold = await grid(0, 33, 'gate')
      assert.ok(threshold[5] < 10)
      await see(720, 'entrance')
      await wait(
        () => messages.scene.sector.id === 64 && messages.scene.sector.orbit === 27,
        null,
        29000,
      )
      mark('落灰峡 · 烬海 VII 高轨')
      const received = await grid(64, 27, 'gate')
      assert.ok(Math.abs(received[5] - 12) < 0.04)
      await see(4170, 'receipt')
      await key('h')
      await see(1060)
      await key('Shift+v')
      await wait(() => document.querySelector('#world').dataset.pair)
      await key('h')
      await see(3430, 'big')
      await key('h')
      await key('Shift+v')
      await see(730)
      await key(',')
      await star(0)
      await sky()
      await wait(() => document.querySelector('#heavens[data-port="18"]'))
      mark('回望曙光 · 最近港口在另一颗卫星')
      await see(4370, 'reverse')
      assert.equal(await text('length'), '本地门区')
      assert.match(await text('port'), /凝霜冰库.*7\.92 AU/)
      await operate('port')
      await wait(() => document.querySelector('#observatory')?.dataset.object === 'w18')
      mark('从门区观测凝霜冰库')
      await see(3700, 'cold')
      await click('#observatory [data-opt=chart]')
      await wait(() => document.querySelector('#content [data-do=mooring][data-way="18"]'))
      mark('烬海 VII 至烬海 IV-1')
      await see(2950, 'return')
      await action('mooring')
      await wait(() => messages.self.action === 'cross', null, 29000)
      mark('折航 7.92 AU 入港')
      await see(910, 'approach')
      await key('h')
      await wait(() => messages.scene.sector.orbit === 18, null, 26500)
      await see(1890, 'berth')
      await key('h')
      await wait(() => messages.self.docked, null, 25500)
      mark('烬海 IV-1 · 凝霜冰库')
      await see(3760, 'dock')
      const after = await grid(64, 18, 'station')
      assert.ok(Math.abs(after[4] - before[4] - out - back) < 1e-8)
      console.log(
        'PASS port, sky marker, gate, opposite constellation, nearest bay and berth',
        out,
        back,
      )
    }
    await key('h')
    await p.waitForTimeout(2460)
    if (dir) await record(p, dir, run)
    else await run(() => {})
  },
  {
    states: [{ Sector: 0, Orbit: 0 }],
    pilotIds: ['u00000000000005f6'],
    prepare: dir ? prepare : undefined,
  },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/skybridge.mp4', '星潮 · 从风筝座飞到落灰峡')
}
