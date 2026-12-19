// One pilot restored at the main station of Luming. The actual arrival lane
// varies with the pilot. No change to speed, position, snapshots or time.
import { game } from './harness.mjs'
import { coastFrame } from './coastframe.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateKey } from '../web/galaxy.js'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const folder = process.env.SW_UMBRA
const states = [{ Sector: 403, Orbit: 0 }]
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const move = () => p.mouse.move(9, 4)
    const hold = (t) => p.waitForTimeout(folder ? t : Math.min(t, 260))
    const still = async (n) => {
      await move()
      if (!folder) await snapshot('shadow-' + n)
    }
    const station = 'o19-port',
      gate = gateKey(403, 259)
    const hidden = async (yes) => {
      await wait(
        (v) => document.querySelector('.ob-status').textContent === (v ? '完全遮挡' : '视线通畅'),
        yes,
        45000,
      )
      console.log(
        'optics',
        await p.evaluate(() => [
          document.querySelector('#observatory').dataset.observer,
          ...Array.from(document.querySelectorAll('.ob-parallax dd')).map((x) => x.textContent),
          document.querySelector('.ob-status').textContent,
        ]),
      )
    }
    const focus = async () => {
      await key('/')
      await p.locator('#observatory[open]').waitFor()
      await click('.ob-specimens [data-object=w33]')
      await move()
      await hold(2160)
      await key('p')
      await hidden(true)
      await hold(1750)
      await key('l')
      await wait(
        () => document.querySelector('[data-opt=limb]').getAttribute('aria-pressed') === 'true',
      )
    }
    const approach = async (code, place, n, caption) => {
      await p.locator('#rows [data-hop="' + code + '"]').click({ button: 'right' })
      await move()
      await hold(1090)
      await click('#context [data-flyto=landing]')
      await hold(680)
      await click('#approach-plan [data-km="' + n + '"]')
      await move()
      await hold(2050)
      await still(caption + '-plan')
      await click('#approach-plan [data-begin]')
      await move()
      await wait((k) => messages.self.action === 'spool' && messages.self.orbitKm === k, n)
      await wait(() => messages.self.action === 'cross')
      await wait(() => messages.self.phase >= 0.39)
      const glide=coastFrame(...await p.evaluate(()=>[messages.scene,messages.brief.stats.drive]))
      await still(caption + '-flight')
      await wait(
        (t) => messages.scene.sector.orbit === t && messages.self.action === 'idle',
        place,
        25000,
      )
      const d = await p.evaluate((key) => {
        const e = messages.scene.entities
        const ship = e.find((x) => x.id === messages.self.id),
          hub = e.find((x) => x.id === key)
        return [
          messages.scene.sector.id,
          e.filter((x) => x.kind === 'station').length,
          e.filter((x) => x.kind === 'gate').length,
          window.testGap(ship, hub),
          messages.scene.frame, messages.self.speed,
        ]
      }, code)
      console.log('arrived', place, d)
      assert.deepEqual(d.slice(0, 3), [403, place === 19 ? 1 : 0, place === 19 ? 0 : 1])
      const at=glide(d[4])
      assert.equal(at.speed,d[5])
      assert(Math.abs(n-d[3]-at.km)<.02, JSON.stringify({n,d,at}))
      await p.waitForTimeout(1680)
      await still(caption)
    }
    await key('h')
    await key('h')
    await move()
    await p.waitForTimeout(1950)
    const flight = async (mark) => {
      mark('鹿鸣草甸 · 飞往凝霜冰库')
      await still('start')
      await hold(1790)
      await approach(station, 19, 40, 'port')
      mark('距停靠信标 40 km · 当地没有星门')
      await hold(1250)
      await key('h')
      await hold(1890)
      await still('station')
      await key('h')
      await hold(680)
      mark('看向流萤塔门 · 4.62 AU')
      await focus()
      await p.waitForTimeout(650)
      await still('night')
      await hold(1830)
      mark('同一目标 · 航标与本舰')
      await key('p')
      await hidden(false)
      await hold(2030)
      await still('fixed')
      await key('p')
      await hidden(true)
      await hold(1280)
      await key('Escape')
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      await click('#rows [data-select="' + station + '"]')
      await move()
      await hold(1370)
      mark('接近冰库 · 保持本舰观测')
      await key('q')
      await wait(() => messages.self.action === 'approach')
      await hold(1590)
      await focus()
      await move()
      await hold(1230)
      await still('moving')
      await hidden(false)
      mark('信标越过卫星边缘')
      await hold(1120)
      await still('open')
      await hold(1490)
      mark('按星表放大门体')
      await key('b')
      await wait(() => {
        const z = document.querySelector('.ob-acquire')
        return z.dataset.focus === 'close' && z.dataset.stage === 'model'
      })
      await move()
      await hold(1790)
      await still('close')
      await key('h')
      await hold(2060)
      await still('close-clear')
      await key('h')
      await hold(1280)
      await key('b')
      await wait(() => document.querySelector('.ob-acquire').dataset.focus === 'normal')
      await hold(1880)
      await still('clear')
      await key('Escape')
      await hold(1700)
      await still('local')
      mark('折航 4.62 AU · 抵达流萤塔门')
      await approach(gate, 33, 5, 'gate')
      await hold(1420)
      await key('h')
      await hold(2450)
      await still('gate-clear')
      await key('h')
      await hold(970)
      console.log(
        'PASS Luming, moon archive, actual changing occultation and remote gate, two live grids',
      )
    }
    if (folder) await record(p, resolve(folder), flight)
    else await flight(() => {})
  },
  { states, prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'take.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/umbra.mp4', '星潮 · 月缘之后的流萤塔星门')
}
