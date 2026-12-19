// In one continuous session, predict angular size at a gate, fly there,
// and repeat the reading. The public chart and real controls drive the trip.
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { gateArrival } from './coastframe.mjs'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { leg } from '../web/astrometry.js'
import { gateKey } from '../web/galaxy.js'

const dir = process.env.SW_SHINE_FILM
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const finish = async (ms, tag) => {
      await p.mouse.move(2, 1)
      await p.waitForTimeout(dir ? ms : Math.min(ms, 450))
      if (tag) await snapshot('albedo-' + tag)
    }
    const at = async (way, object) => {
      await wait(
        ([way, key]) => {
          const e = document.querySelector('#observatory')
          return e.open && e.dataset.object === key && e.dataset.way === String(way)
        },
        [way, object],
      )
    }
    const loc = async () =>
      p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        ...['station', 'gate'].map(
          (kind) => messages.scene.entities.filter((e) => e.kind === kind).length,
        ),
      ])
    const read = () => p.locator('.ob-range').innerText()
    const zoom = async () => {
      if (dir) {
        const slide = p.locator('.ob-zoom input')
        const { x, y, width, height } = await slide.boundingBox()
        const now = Number(await slide.inputValue())
        const end = now + 825
        const move = (v) => p.mouse.move(x + 6 + ((width - 12) * v) / 2000, y + height * 0.5)
        await move(now)
        await p.mouse.down()
        for (let i = 1; i <= 62; i++) {
          await move(now + (end - now) * 0.5 * (1 - Math.cos((Math.PI * i) / 62)))
          await p.waitForTimeout(34)
        }
        await p.mouse.up()
      }
      await click('[data-opt=shine-fit]')
    }
    const compare = () => click('.ob-right .sh-open')
    const select = (way) => click('.ob-right [data-sh-way="' + way + '"]')
    await key('h')
    await finish(1530)
    const fly = async (mark) => {
      mark('曙光 III · 岚港外')
      await finish(2260, 'quay')
      await key('h')
      await finish(1610)
      await key('/')
      await at(0, 'b7')
      await finish(2510, 'globe')
      await compare()
      await at(0, 'b7')
      mark('A · 岚港航标看曙光 III　17.25°')
      await finish(3450, 'a')
      await click('.sh-precise summary')
      await finish(2320, 'precise')
      const fixed = await read()
      const predicted = await p.locator('.sh-values').innerText()
      assert.match(predicted, /37,765 km/)
      await select(34)
      await at(34, 'b7')
      mark('B · 信风门看曙光 III　1.35″')
      await finish(3940, 'b')
      assert.equal(await read(), fixed)
      assert.equal(await p.locator('.sh-values').innerText(), predicted)
      assert.deepEqual(await p.locator('.sh-precise b').allInnerTexts(), [
        '37,765 km',
        '1,727,255,959 km',
        '1,727,292,779 km',
      ])
      assert.deepEqual(await loc(), [0, 0, 1, 0])
      mark('从门前放大母港行星')
      await zoom()
      await finish(3130, 'blue')
      const reframed = await read()
      assert.notEqual(reframed, fixed)
      await click('[data-opt=shine-route]')
      await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('11.55 AU'))
      mark('轨道图 · 11.55 AU')
      await finish(3570, 'route')
      assert.deepEqual(await loc(), [0, 0, 1, 0])
      await click('.orbit-actions [data-do=setOrbit]')
      await wait(() => messages.self.action === 'cross')
      const atRim = await gateArrival(p)
      mark('从空间站折航至星门')
      await finish(2360, 'departure')
      await key('h')
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.62)
      await finish(400, 'ribbon')
      await wait(
        () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
        null,
        21000,
      )
      mark('曙光 VI 高轨 · 从距门缘 7.8 公里处滑行减速')
      await finish(3480, 'arrival')
      assert.deepEqual(await loc(), [0, 34, 0, 1])
      await key('h')
      await click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await finish(2210, 'range')
      await atRim(true)
      const travelled = await p.evaluate(() => messages.brief.career.travel?.au)
      assert(Math.abs(travelled - leg(0, 0, 34).au) < 1e-8)
      await key('/')
      await at(34, 'b10')
      mark('门前的曙光 VI · 21.06°')
      await finish(3160, 'giant')
      await click('.ob-specimens [data-object="b7"]')
      await at(34, 'b7')
      await finish(2240, 'actual')
      assert.equal(await read(), reframed)
      assert.match(await p.locator('.ob-right').innerText(), /1\.35″/)
      await compare()
      await click('.ob-right [data-sh-pick="0"]')
      await at(0, 'b7')
      await key('r')
      mark('从信风门回望岚港 · 交换 A、B')
      await finish(2710, 'reverse')
      await select(34)
      await at(34, 'b7')
      await finish(2740, 'same')
      assert.equal(await read(), fixed)
      assert.deepEqual(await loc(), [0, 34, 0, 1])
      assert.deepEqual(errors, [])
      console.log(
        'PASS actual journey',
        travelled,
        'AU',
        fixed,
        reframed,
        'predicted and re-observed',
      )
    }
    if (dir) await record(p, dir, fly)
    else await fly(() => {})
  },
  { states: [{ Sector: 0, Orbit: 0 }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'raw.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/planetshine.mp4', '星潮 · 从岚港与信风门看同一颗行星')
}
