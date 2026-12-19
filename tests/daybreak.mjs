// Actual travel, default exterior camera, no route assistance.
import { game } from './harness.mjs'
import { coastFrame } from './coastframe.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import { stars, gateKey, gateDest } from '../web/galaxy.js'
import { leg } from '../web/astrometry.js'
import { fieldAt, angle } from '../web/parallax.js'
import assert from 'node:assert/strict'
const folder = process.env.SW_DAYBREAK
const probe = !!process.env.SW_MOTION
const plan = process.env.SW_SKYPLAN?.split(',').map(Number) || [0, 1, 18, 34, 35]
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const rest = (ms) => p.waitForTimeout(folder ? ms : Math.min(360, ms))
    const silent = () => p.mouse.move(2, 2)
    const still = async (tag) => {
      await silent()
      if (!folder) await snapshot('dawn-' + tag)
    }
    const here = async (way, glide) => {
      const sky = fieldAt(0, way),
        home = sky.byKey.get(sky.home)
      const d = await p.evaluate(() => {
        const e = messages.scene.entities
        const ship = e.find((o) => o.id === messages.self.id)
        const gate = e.find((o) => o.kind === 'gate')
        return {
          id: messages.scene.sector.id,
          frame: messages.scene.frame,
          speed: messages.self.speed,
          way: messages.scene.sector.orbit || 0,
          near: e.filter((o) => o.kind === 'station').length,
          gates: e.filter((o) => o.kind === 'gate').length,
          distance: gate ? window.testGap(gate, ship) : 0,
          action: messages.self.action,
          measured: localStorage.swSkyScale === 'true',
        }
      })
      const gate = gateDest(stars[0], way) != null
      assert.deepEqual(
        [d.id, d.way, d.near, d.gates, d.action, d.measured],
        [0, way, Number(!!stars[0].ways[way][5]), Number(gate), 'idle', false],
      )
      if (gate) {
        const coast = glide(d.frame)
        assert.equal(d.speed, coast.speed)
        assert(Math.abs(d.distance + coast.km - 7.8) < 0.01, JSON.stringify({d,coast}))
      }
      console.log(way, home.name, angle(2 * home.half), 'diameter', JSON.stringify(d))
    }
    await key('h')
    await key('h')
    await p.waitForTimeout(1790)
    const tour = async (mark) => {
      mark('曙光 III · 岚港距行星中心 37,765 公里')
      await here(0)
      await still('harbour')
      await rest(2030)
      await key('h')
      await rest(1070)
      await still('harbour-bare')
      await rest(1890)
      await key('h')
      const names = {
        1: '曙光 III · 远望号天梯',
        18: '曙光 III-1 · 月面精炼所',
        34: '曙光 VI · 信风门',
        35: '外缘深空 · 长夜之冠门',
      }
      for (let i = 1; i < plan.length; i++) {
        const from = plan[i - 1],
          to = plan[i]
        const gate = gateDest(stars[0], to),
          name = names[to] || String(to)
        const path = leg(0, from, to)
        const fromSurface = (from === 0 && to === 1) || (from === 1 && to === 18)
        if (fromSurface) {
          const [x, y] = from === 0 ? [1322, 239] : [1429, 976]
          await p.mouse.move(x, y)
          await rest(1440)
          if (from === 1) {
            const tip = p.locator('#body-tip')
            await tip.waitFor({ state: 'visible', timeout: 2400 })
            assert.match(await tip.innerText(), /曙光星系 III/)
          }
          await p.mouse.click(x, y, { button: 'right' })
          await click('#body-menu [data-choice="' + to + '"]')
          assert.match(await p.locator('#body-menu').innerText(), from === 0 ? /17.25°/ : /86.53°/)
        } else if (gate != null || stars[0].ways[to][5]) {
          const target = gate != null ? gateKey(0, gate) : to ? 'o' + to + '-port' : 'port'
          if (await p.locator('#rows [data-address]').count()) await key(';')
          await click('#rows [data-hop="' + target + '"]')
        } else {
          await key(';')
          await click('[data-directory="3"]')
          await click('#rows [data-address="' + to + '"]')
        }
        await silent()
        await rest(1420)
        await still(to + '-select')
        mark(name + ' · 离场')
        if (fromSurface) await click('#body-menu [data-limb=go]')
        else await click('#commands [data-flyto="' + (to === 1 ? 'depart' : 'warp') + '"]')
        await silent()
        await wait(() => messages.self.action === 'spool')
        if (folder || probe) await key('h')
        if (probe) {
          await p.waitForTimeout(1130)
          await still(to + '-turn')
        }
        await wait(() => messages.self.action === 'cross')
        const glide = gate != null ? coastFrame(...await p.evaluate(() => [messages.scene, messages.brief.stats.drive])) : undefined
        if (probe)
          for (const at of [0.012, 0.19, 0.47, 0.73, 0.86, 0.96]) {
            await wait((t) => messages.self.phase >= t || messages.self.action !== 'cross', at)
            await still(to + '-p' + Math.round(100 * at))
          }
        await wait(
          (way) => messages.self.action === 'idle' && (messages.scene.sector.orbit || 0) === way,
          to,
          Math.ceil(path.time * 1000 + 9000),
        )
        mark(name + ' · 抵达')
        if (probe) {
          await still(to + '-just')
          await p.waitForTimeout(327)
          await still(to + '-entry')
        }
        await p.waitForTimeout(1640)
        if (!folder && !probe) await key('h')
        await rest(260)
        await here(to, glide)
        await still(to + '-bare')
        await rest(2410)
        await key('h')
        if (await p.locator('#rows [data-address]').count()) await key(';')
        await silent()
        await rest(680)
        await still(to + '-metres')
        await rest(1210)
      }
      console.log(
        'PASS multi-leg exterior, surface/sky progression and separation of local ports and gates',
        plan.join(' -> '),
      )
    }
    if (folder) await record(p, resolve(folder), tour)
    else await tour(() => {})
  },
  { prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'pass.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/daybreak.mp4', '星潮 · 从岚港上空到外缘深空')
}
