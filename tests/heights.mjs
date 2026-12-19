// The recording uses only the stock HUD and helm. Each change of flight
// sector and each measured offset below comes from the network scene.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateArrival } from './coastframe.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import { gateWay, gateKey } from '../web/galaxy.js'

const folder = process.env.SW_HEIGHTS
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const clear = () => p.mouse.move(16, 942)
    const rest = async (ms) => {
      await clear()
      await p.waitForTimeout(folder ? ms : Math.min(ms, 318))
    }
    const tab = (k) => click('#inclination [data-lift="' + k + '"]')
    const distance = async () =>
      p.evaluate(() => {
        const scene = messages.scene,
          me = scene.entities.find((e) => e.id === messages.self.id),
          ref = scene.entities.find((e) => e.kind === 'gate' || e.kind === 'station')
        const readings = [...document.querySelectorAll('#inclination [data-leg]')].map((n) =>
          Number(n.textContent),
        )
        return {
          frame: scene.frame,
          site: [scene.sector.id, scene.sector.orbit || 0],
          name: ref.name,
          rim:(ref.rimM || 0)/1000,
          range: Math.hypot(me.x - ref.x, me.y - ref.y, (me.z || 0) - (ref.z || 0)),
          z: me.z || 0,
          readings,
        }
      })
    const check = async (label, height, value) => {
      const sight = await distance()
      console.log(label, sight)
      if(height===null){
        assert.equal(sight.rim,1.333)
        assert.equal(sight.readings[1], Number(sight.z.toFixed(2)))
      }else assert.equal(height, sight.z)
      assert.ok(Math.abs(sight.range - sight.rim - value) < 0.016)
      assert.equal(sight.readings[2], Number(sight.range.toFixed(2)))
      await snapshot('incline-' + label)
    }
    const level = async (z) => {
      await clear()
      await wait(
        (h) =>
          messages.self.action === 'idle' &&
          (messages.scene.entities.find((e) => e.id === messages.self.id).z || 0) === h,
        z,
        18000,
      )
    }
    await click('#rows [data-select="port"]')
    await clear()
    await p.waitForTimeout(929)
    const shot = async (mark) => {
      mark('曙光 III  ·  岚港外 8.60 km')
      await rest(1390)
      await key('Alt+z')
      await rest(1400)
      await check('pier', 0, Math.sqrt(74))
      mark('垂直升高 5 km  ·  保持平面坐标')
      await key('PageUp')
      await level(5)
      await rest(1890)
      await check('rise', 5, Math.sqrt(99))
      await tab('level')
      await level(0)
      await rest(1420)
      await key('Shift+h')
      await wait(() => document.querySelector('[data-strip=next]')?.dataset.other === '34')
      const main = await p.locator('#flightStrip [data-label=main]').innerText()
      assert.match(main, /11\.55 AU/)
      mark('岚港至信风门  ·  11.55 AU')
      await rest(2300)
      await click('#flightStrip [data-strip=next]')
      await clear()
      await wait(() => messages.self.action === 'cross')
      const glide=await gateArrival(p)
      await wait((i) => messages.scene.sector.orbit===i&&messages.self.action==='idle'&&!messages.self.speed,gateWay(0,16),48000)
      const datum=await glide()
      assert.equal(datum.speed,0)
      await rest(2380)
      mark('抵达曙光 VI 高轨  ·  门外 ' + datum.gap.toFixed(2) + ' km')
      await key('h')
      await click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await key('Alt+z')
      await rest(1820)
      await check('initial', 0, datum.gap)
      mark('门顶航标  ·  垂直距离 8 km')
      await tab('above')
      await clear()
      await wait(() => messages.self.action === 'move')
      await p.waitForTimeout(2100)
      await snapshot('incline-lifting')
      await level(8)
      await rest(2580)
      await check('overhead', 8, 8-1.333)
      await key('.')
      await click('[data-scale=near]')
      await wait(() => document.querySelector('.near-info')?.textContent.includes('正下方'))
      await rest(2850)
      await snapshot('incline-section')
      await key('Escape')
      await rest(790)
      mark('竖直环绕  ·  距门缘 5 km')
      await click('#commands [data-act=orbit]')
      await clear()
      await wait(() => messages.self.action === 'orbit')
      await wait(() => messages.scene.entities.find((e) => e.id === messages.self.id).z < -3.5)
      const arc = await distance()
      assert.ok(Math.abs(arc.range - arc.rim - 5) < 0.025)
      console.log('arc', arc)
      await snapshot('incline-arc')
      await wait(() => messages.scene.entities.find((e) => e.id === messages.self.id).z > 2)
      await tab('above')
      await level(8)
      await rest(1150)
      mark('俯冲到 2.50 km 通行面')
      await tab('commit')
      await clear()
      await wait(() => messages.self.action === 'jump')
      await p.waitForTimeout(1412)
      const dropping = await distance()
      console.log('dive', dropping)
      assert.ok(dropping.range-dropping.rim > 2.5 && dropping.range < 8)
      await snapshot('incline-dive')
      await wait(() => messages.scene.sector.id === 16)
      mark('信风 IX  ·  接收门外 12 km')
      await rest(1708)
      await check('exit', null, 12)
      await key('Shift+h')
      await rest(2780)
      assert.deepEqual(errors, [])
    }
    if (folder) await record(p, resolve(folder), shot)
    else await shot(() => {})
  },
  { prepare: folder ? prepare : undefined, states: [{}], pilotIds: ['u00000000000005e4'] },
)
if (folder) {
  const movie = resolve(folder, 'inclined.mp4')
  encode(folder, movie, true)
  chapters(folder, movie, 'docs/altitudes.mp4', '星潮 · 岚港至信风高轨的垂直进场')
}
