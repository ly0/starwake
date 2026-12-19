// One local client, from the stellar neighbourhood to a physical gate.
// Script only the same visible map controls and helm used by players.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { leg } from '../web/astrometry.js'
const dir = process.env.SW_ATLAS_FILM
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    p.on('pageerror', (e) => console.log(e.stack))
    const key = (k) => p.keyboard.press(k)
    const peek = (op) => click('.atlas-navigation [data-solar="' + op + '"]')
    const enter = (scope) => click('[data-nav=scope][data-id="' + scope + '"]')
    const hide = () => p.mouse.move(31, 719)
    const hold = async (ms, tag) => {
      await hide()
      await p.waitForTimeout(dir ? ms : Math.min(ms, 490))
      if (tag) await snapshot('continuum-' + tag)
    }
    const view = (phase, way = 34) =>
      wait(
        ([phase, way]) => {
          const d = document.querySelector('.route-sky')?.dataset
          return (
            d?.atlasSpan &&
            d.atlasId === '0' &&
            d.atlasWay === String(way) &&
            d.atlasPhase === phase
          )
        },
        [phase, way],
        6000,
      )
    const dial = async (i, name, ms, tag, way = 34) => {
      await peek(i)
      await view(name, way)
      await hold(ms, tag)
    }
    const choose = async (n) => {
      await peek('list')
      await hold(680)
      await click('[data-solar-choose="' + n + '"]')
    }
    const turn = async (dx, dy) => {
      const r = await p.locator('.route-sky>canvas').boundingBox()
      const x = r.x + 0.51 * r.width,
        y = r.y + 0.56 * r.height
      await p.mouse.move(x, y)
      await p.mouse.down({ button: 'right' })
      for (let j = 1; j <= 43; j++) {
        const t = 0.5 - 0.5 * Math.cos((Math.PI * j) / 43)
        await p.mouse.move(x + dx * t, y + dy * t)
        if (dir) await p.waitForTimeout(17)
      }
      await p.mouse.up({ button: 'right' })
      await hide()
    }
    await key('h')
    await key('h')
    await hold(1000)
    const show = async (mark) => {
      mark('曙光 III · 港外')
      await hold(2050, 'start')
      await key('m')
      await wait(() => document.querySelector('.chart-address')?.innerText.includes('448 星座'))
      await click('#dialog [data-do=expand]')
      mark('16 星域 · 448 星座')
      await hold(2160, 'galaxy')
      await enter('region')
      await hold(1960, 'region')
      await enter('group')
      mark('风筝座 · 九个星系')
      await hold(2060, 'stars')
      await enter('detail')
      await view('disc')
      mark('曙光星系 · 七座星门')
      await hold(2120, 'system')
      mark('岚港至信风门 · 11.55 AU')
      await dial('pair', 'chord', 2220, 'chord')
      await click('[data-atlas-action=peer]')
      await wait(
        () => {
          const d = document.querySelector('.route-sky')?.dataset
          return d?.atlasId === '16' && d.atlasWay === '18' && d.atlasFrom === '28' && d.atlasSpan
        },
        null,
        6600,
      )
      mark('信风 · 接收门至凝霜冰库 30.29 AU')
      await hold(2700, 'opposite')
      assert.equal(await p.locator('#planner').evaluate((n) => n._routeState().destination), null)
      await click('[data-atlas-action=return]')
      await view('chord')
      mark('返回曙光 · 改变观察角度')
      await hold(780)
      await turn(124, -169)
      await hold(1260, 'tilt')
      await dial('1', 'family', 1720, 'planet')
      mark('曙光 VI · 星门高轨')
      await dial('2', 'local', 1750, 'shell')
      await turn(78, 114)
      await hold(1080)
      await dial('3', 'site', 1040, 'site')
      mark('星门 · 公里尺度')
      await dial('4', 'model', 1080, 'gate')
      await turn(145, 142)
      await hold(1360, 'shape')
      mark('回到星系 · 选择月面精炼所')
      await dial('0', 'disc', 1070)
      await choose(18)
      await view('disc', 18)
      mark('岚港至月面精炼所 · 179,311 km')
      await dial('pair', 'chord', 2250, 'moon-pair', 18)
      await dial('2', 'local', 1740, 'moon', 18)
      await dial('4', 'model', 1520, 'refinery', 18)
      await turn(126, -187)
      await hold(850)
      await dial('0', 'disc', 640, null, 18)
      await choose(34)
      await view('disc')
      await dial('pair', 'chord', 950)
      mark('只到门前 · 从星图标记航线')
      assert.ok(
        await p.evaluate(() => {
          const { sector, entities } = messages.scene
          return (
            sector.id === 0 &&
            (sector.orbit ?? 0) === 0 &&
            entities.some((e) => e.kind === 'station') &&
            !entities.some((e) => e.kind === 'gate')
          )
        }),
      )
      await peek('plan')
      assert.equal(await p.locator('.landing-select select').first().inputValue(), 'o34')
      await hold(1650, 'plan')
      await click('.guide-only')
      await wait(() => document.querySelector('#itinerary [data-act=nextGate]'))
      await hold(1920, 'mark')
      mark('实飞 · 离开港口去星门')
      await click('#itinerary [data-act=nextGate]')
      await hide()
      await wait(() => messages.self.action === 'cross')
      await hold(2350, 'fold')
      await wait(() => messages.scene.sector.orbit === 34, null, 22700)
      mark('抵达 VI 高轨 · 仍在曙光星系')
      await hold(3660, 'arrival')
      const result = await p.evaluate(() => ({
        station: messages.scene.entities.some((e) => e.kind === 'station'),
        gate: messages.scene.entities.some((e) => e.kind === 'gate'),
        id: messages.scene.sector.id,
        orbit: messages.scene.sector.orbit,
        au: messages.brief.career.travel?.au,
      }))
      console.log('arrival', result)
      const { au, ...checks } = result
      assert.deepEqual(checks, { id: 0, orbit: 34, gate: true, station: false })
      assert(Math.abs(au - leg(0, 0, 34).au) < 1e-8)
      assert.deepEqual(errors, [])
      console.log('PASS optical scale to gate film')
    }
    if (dir) await record(p, resolve(dir), show)
    else await show(() => {})
  },
  { states: [{ Sector: 0, Orbit: 0 }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'composite.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/continuum.mp4', '星潮 · 星座之下')
}
