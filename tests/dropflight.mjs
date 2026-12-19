// Fly the same approach twice. A one-kilometre choice determines whether
// the cross-system relay is behind this moon. Each comparison is between a
// preview before departure and the first real snapshot in the target grid.
import { game } from './harness.mjs'
import { coastFrame } from './coastframe.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { gateKey } from '../web/galaxy.js'
import { finalApproach } from '../web/approachplan.js'
import { approachOffset } from '../web/arrivalview.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
const folder = process.env.SW_HORIZON
const states = [{ Sector: 403, Orbit: 0 }],
  pilotIds = ['u00000000000005e4']
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const move = () => p.mouse.move(1, 2)
    const rest = (t) => p.waitForTimeout(folder ? t : Math.min(t, 270))
    const still = async (name, ms = 1200) => {
      await move()
      await rest(ms)
      if (!folder) await snapshot('lane-' + name)
    }
    const log = p.locator('#messages [data-arrival-log]')
    const receipt = p.locator('.ob-receipt')
    const optical = p.locator('#observatory')
    const state = p.locator('.fp-prediction')
    const ice = 'o19-port',
      gate = gateKey(403, 259)
    const plan = async (code) => {
      await p.locator('#rows [data-hop="' + code + '"]').click()
      await move()
      await rest(1250)
      await click('#subject [data-flyto=landing]')
      await state.waitFor({ state: 'visible' })
      await move()
      await rest(1460)
    }
    const reach = async (way, n, k) => {
      const measuring = await state.evaluate((e) => ({ ...e.dataset }))
      assert.equal(measuring.km, String(n))
      assert.equal(measuring.target, k)
      assert.equal(measuring.view, 'arrival')
      await click('#approach-plan [data-begin]')
      await move()
      await wait((v) => messages.self.action === 'spool' && messages.self.orbitKm === v, n)
      await wait(() => messages.self.action === 'cross')
      const glide=coastFrame(...await p.evaluate(()=>[messages.scene,messages.brief.stats.drive]))
      await wait(() => messages.self.phase > 0.31)
      await still('jump-' + n, 70)
      await wait(
        (w) => messages.self.action === 'idle' && messages.scene.sector.orbit === w,
        way,
        22000,
      )
      const line = await p.evaluate(() => {
        const actors = messages.scene.entities
        const ship = actors.find((x) => x.id === messages.self.id),
          hub = actors.find((x) => x.kind === 'gate' || x.kind === 'station')
        return {
          frame:messages.scene.frame, speed:messages.self.speed,fix:messages.scene.owner.emergence,hub:hub.id,
          dx: ship.x - hub.x,
          dy: hub.y - ship.y,
          counts: ['station', 'gate'].map((k) => actors.filter((x) => x.kind === k).length),
        }
      })
      assert.deepEqual(line.counts, way === 19 ? [1, 0] : [0, 1])
      const expected = approachOffset(finalApproach(403, way, pilotIds[0], catalog), n)
      const sample=glide(line.frame)
      assert.equal(line.speed,sample.speed)
      assert.equal(line.fix.frame,sample.frame)
      assert.equal(line.fix.hub,line.hub)
      assert.equal(line.fix.km,n)
      assert.equal(line.fix.to,way)
      const ratio=1-sample.km/Math.hypot(expected.dx,expected.dy)
      assert.ok(Math.hypot(line.dx-expected.dx*ratio,line.dy-expected.dy*ratio)<.012,
        JSON.stringify({expected,line,sample}))
      console.log('landed', way, n, k, line, measuring.code, measuring.clearance)
      await p.waitForTimeout(1530)
      await still('arrive-' + n, 1140)
    }
    const verify = async (i, expect, k, name) => {
      await log.nth(i).click()
      await receipt.waitFor()
      await move()
      await rest(890)
      assert.equal(await optical.getAttribute('data-observer'), 'arrival')
      assert.equal(await optical.getAttribute('data-object'), k)
      assert(await optical.locator('[data-opt=pilot]').isHidden())
      const read = (label) => receipt.locator('[data-arrival=' + label + ']').innerText()
      const seen = await read('actual')
      assert.equal(await read('forecast'), seen)
      assert.equal(await read('error'), '0 m')
      assert.match(await read('shift'),/^[1-9]\d* m$/)
      assert.equal(await receipt.getAttribute('data-match'), 'true')
      assert.match(seen, expect)
      console.log('measured', i, seen)
      await still(name, 2180)
    }
    await key('h')
    await key('h')
    await move()
    await p.waitForTimeout(1950)
    const flight = async (mark) => {
      mark('鹿鸣草甸 · 折航前先查看落点视野')
      await still('departure', 1600)
      await plan(ice)
      await click('.fp-bars [data-stop="11"]')
      await still('near', 2360)
      await click('[data-more]')
      assert.equal(await state.getAttribute('data-code'), 'hidden')
      mark('距冰库 12 km · 月缘遮挡流萤塔门')
      await still('far', 2620)
      await click('[data-fp-origin]')
      await still('original', 1820)
      await click('[data-fp-origin]')
      await still('plan', 1850)
      await reach(19, 12, 'w33')
      mark('抵达冰库 · 对照第一次实测')
      await click('[data-channel=log]')
      await still('report', 1760)
      await verify(0, /遮挡 · −100 m/, 'w33', 'night')
      await key('p')
      assert.equal(await optical.getAttribute('data-observer'), 'beacon')
      await still('first-beacon', 1780)
      await key('p')
      await still('first-ship', 1350)
      await key('Escape')
      await rest(1090)
      mark('从冰库折航至 4.62 AU 外的星门')
      await plan(gate)
      await click('[data-km="2"]')
      await still('reverse', 2060)
      await reach(33, 2, 'w19')
      mark('流萤塔门 · 从门前望向冰库')
      await key('h')
      await still('portal', 2560)
      await key('h')
      await rest(1630)
      await verify(1, /通畅/, 'w19', 'ice')
      await key('Escape')
      await rest(1330)
      mark('返回同一座冰库 · 选择最近的通畅落点')
      await plan(ice)
      await click('.fp-bars [data-stop="12"]')
      await still('choose', 2320)
      await click('[data-fp-clear]')
      assert.equal(await state.getAttribute('data-km'), '11')
      await still('chosen', 2730)
      await reach(19, 11, 'w33')
      mark('距冰库 11 km · 视线高出月缘约 240 米')
      await verify(2, /通畅 · \+240 m/, 'w33', 'clear')
      await key('b')
      await wait(
        () =>
          document.querySelector('.ob-acquire')?.dataset.focus === 'close' &&
          document.querySelector('.ob-acquire')?.dataset.stage === 'model',
      )
      await still('visible', 1850)
      await key('h')
      await still('gate', 2260)
      await key('h')
      await rest(780)
      await key('Escape')
      await rest(1100)
      mark('回到第一次记录 · 12 km 的视野仍被遮挡')
      await verify(0, /遮挡 · −100 m/, 'w33', 'saved')
      await key('Escape')
      await key('/')
      await click('.ob-specimens [data-object=w33]')
      await key('p')
      await key('l')
      assert.equal(await optical.getAttribute('data-observer'), 'ship')
      assert.equal(await p.locator('.ob-status').innerText(), '视线通畅')
      await still('now', 1960)
      await key('Escape')
      await key('h')
      await still('end', 2080)
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      console.log(
        'PASS departure forecast, arrival snapshot, gate and station grids, second approach, actual sight and historical separation',
      )
    }
    if (folder) await record(p, resolve(folder), flight)
    else await flight(() => {})
  },
  { states, pilotIds, prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'take.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/horizon.mp4', '星潮 · 冰库外的一公里')
}
