// Follow one ship from the harbour to a moon, an outer gate and the next
// system. The only changes of grid are ordinary travel orders in the HUD.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
import { coastFrame } from './coastframe.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
import { resolve } from 'node:path'
const film = process.env.SW_WORLD_FILM
const deep = process.argv.includes('--deep')
const distant = deep ? 224 : 16
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const hold = (ms) => p.waitForTimeout(film ? ms : Math.min(400, ms))
    const move = () => p.mouse.move(20, 860)
    const recorded = []
    let coast
    const at = async (id, way) => {
      await wait(
        ([id, way]) =>
          messages.scene.sector.id === id &&
          (messages.scene.sector.orbit || 0) === way &&
          messages.self.action === 'idle',
        [id, way],
        38000,
      )
      const entry = await p.evaluate(() => {
        const { entities, sector } = messages.scene,
          ship = entities.find((e) => e.id === messages.self.id),
          gate = entities.find((e) => e.kind === 'gate'),
          port = entities.find((e) => e.kind === 'station')
        const q = port || gate
        return {
          id: sector.id,
          way: sector.orbit || 0,
          gates: +!!gate,
          stations: +!!port,
          distance: window.testGap(ship, q),
          frame: messages.scene.frame,
          speed: messages.self.speed,
          nearest: document.querySelector('#near-route').innerText.replaceAll('\n', ' '),
        }
      })
      console.log('arrived', entry)
      assert.equal(entry.gates + entry.stations, 1)
      assert.equal(entry.gates, +!!(id || way >= 32))
      if (entry.gates && id) assert(Math.abs(entry.distance - 12) < .012)
      if (entry.gates && !id) {
        const glide = coast(entry.frame)
        assert.equal(entry.speed,glide.speed)
        assert(Math.abs(entry.distance + glide.km - 7.8)<.012)
      }
      recorded.push([entry.id, entry.way])
      await hold(1410)
    }
    const find = async (tab, way) => {
      await click('#tabs [data-filter=system]')
      await click(`[data-directory="${tab}"]`)
      await click(`#rows [data-address="${way}"]`)
      await move()
      await hold(1680)
    }
    const depart = async () => {
      await click('#commands [data-flyto=warp]')
      await wait(() => messages.self.action === 'spool')
      await move()
      await click('#tabs [data-filter=all]')
      await move()
      await wait(() => messages.self.action === 'cross')
      coast=coastFrame(...await p.evaluate(()=>[messages.scene,messages.brief.stats.drive]))
      await wait(() => !document.querySelector('#world').dataset.pair)
      assert.equal(await p.locator('.local-pair:visible').count(), 0)
    }
    async function pair(id, way, tag, pointer = false) {
      if (pointer) await click('#subject [data-act=pair]')
      else await key('Shift+v')
      await move()
      await wait((key) => document.querySelector('#world').dataset.pair === key, id + '/' + way)
      await p.waitForTimeout(1680)
      const body = await p.locator('.local-pair').innerText()
      console.log('world', tag, body.replaceAll('\n', ' '))
      if (way === 34) assert.match(body, /164,375 km/)
      if (way === 18) assert.match(body, /2,053 km/)
      const clear = async () => {
        const read = await p.locator('.local-pair').evaluate((label) => {
          const region = label.getBoundingClientRect(),
            hud = document.querySelector('#banner')
          const hid = []
          for (const query of ['#banner', '#toasts', '#near-route', '#mission', '#overview']) {
            const box = document.querySelector(query).getBoundingClientRect()
            if (
              Math.min(box.right, region.right) > Math.max(box.left, region.left) + 0.5 &&
              Math.min(box.bottom, region.bottom) > Math.max(box.top, region.top) + 0.5
            )
              hid.push(query)
          }
          return {
            hid,
            visible: region.width > 84,
            notice: hud.textContent,
            projection: document.querySelector('#world').dataset.projection,
          }
        })
        console.log('banner', p.viewportSize().width, read.hid, read.notice || 'clear')
        assert(read.visible)
        assert.deepEqual(read.hid, [])
        assert(!read.projection)
        if (id) assert.match(read.notice, /离门保护/)
      }
      await clear()
      if (id && !film) {
        for (const [width, height] of [
          [320, 640],
          [390, 844],
          [620, 420],
          [745, 510],
          [900, 480],
          [1024, 768],
          [1280, 720],
          [1920, 1080],
        ]) {
          await p.setViewportSize({ width, height })
          await p.waitForTimeout(275)
          await clear()
        }
        await p.waitForTimeout(1320)
      }
      await snapshot('orbital-' + tag)
      await hold(820)
      await key('h')
      await p.waitForTimeout(film ? 2440 : 740)
      await snapshot('orbital-' + tag + '-clear')
      await hold(1760)
      await key('h')
      await hold(790)
    }
    await key('h')
    await key('h')
    await p.waitForTimeout(880)
    const voyage = async (mark) => {
      mark('曙光 III · 岚港空间站')
      await at(0, 0)
      await pair(0, 0, 'home')
      await key('Shift+v')
      await hold(1100)
      mark('月面精炼所 · 179,311 km')
      await find(1, 18)
      await depart()
      await at(0, 18)
      mark('曙光 III-1 · 近月轨道')
      await pair(0, 18, 'moon')
      await find(0, distant)
      mark(deep ? '折航至长夜之冠门' : '飞往第六颗行星 · 11.55 AU')
      await depart()
      const way = gateWay(0, distant)
      await at(0, way)
      await click(`#rows [data-select="${gateKey(0, distant)}"]`)
      await move()
      await hold(1550)
      mark(deep ? '深空 · 距曙光主星 38.7 AU' : '曙光 VI · 门心高度 164,375 km')
      await pair(0, way, deep ? 'deep' : 'ring', true)
      if (deep) {
        await key('Shift+v')
      } else {
        mark('向信风门靠近 · 2.5 km 通行圈')
        await key('d')
        await wait(() => messages.self.action === 'jump')
        await wait(() => !document.querySelector('#world').dataset.pair)
        await at(16, gateWay(16, 0))
        mark('信风 IX · 接收门与本地行星')
        await pair(16, gateWay(16, 0), 'back')
        await key('Shift+v')
        await hold(1840)
      }
      assert.deepEqual(recorded, [
        [0, 0],
        [0, 18],
        [0, way],
        ...(deep ? [] : [[16, gateWay(16, 0)]]),
      ])
      assert.deepEqual(errors, [])
      console.log('PASS local fields and passages', recorded)
    }
    if (film) await record(p, resolve(film), voyage)
    else await voyage(() => {})
  },
  { gpu: true, states: [{ Sector: 0 }], prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'composite.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/orbital-homes.mp4', '星潮 · 站门之间的行星')
}
