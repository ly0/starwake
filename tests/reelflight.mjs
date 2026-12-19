// One uninterrupted route from a station to its nearest gate and
// from the receiving gate to its nearest station, using the live labels.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const film = process.env.SW_REEL
const phone = process.argv.includes('--phone')
const stem = 'route-reel-' + (phone ? 'phone-' : '')
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(phone ? 390 : 1920, phone ? 844 : 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const rest = (ms) => p.waitForTimeout(film ? ms : Math.min(ms, 680))
    const plate = p.locator('#flightStrip')
    const main = () => plate.locator('[data-label=main]').textContent()
    const scene = async (label) => {
      const b = await p.evaluate(() => {
        const world = document.querySelector('#world').dataset
        const o = messages.scene.entities
        return [
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
          messages.self.action,
          world.reel,
          world.reelMark,
          world.reelEye,
          o.filter((e) => e.kind === 'gate').length,
          o.filter((e) => e.kind === 'station').length,
        ]
      })
      console.log(label, await main(), b.join(' '))
      await snapshot(stem + label)
      return b
    }
    const locate = async (id, way, kind) => {
      await wait(
        ([id, way, kind]) =>
          messages.scene.sector.id === id &&
          (messages.scene.sector.orbit || 0) === way &&
          messages.self.action === 'idle' &&
          document.querySelector('#world').dataset.reel === [id, way, kind].join('/') &&
          document.querySelector('#world').dataset.reelMark === 'wide',
        [id, way, kind],
        32000,
      )
    }
    const order = async (op) => {
      await click('[data-strip=' + op + ']')
      await p.mouse.move(12, phone ? 670 : 959)
    }
    const transfer = async (first) => {
      await order('next')
      await wait(() => messages.self.action === 'spool')
      await rest(1380)
      const b = await scene(first ? 'bow' : 'turn')
      if (first) assert.equal(b[4], 'shoulder')
      await wait(
        () =>
          messages.self.action === 'cross' &&
          !document.querySelector('#world').dataset.reel &&
          messages.self.phase > 0.32,
        null,
        18000,
      )
      await scene(first ? 'outbound' : 'inbound')
      await wait(() => messages.self.action === 'cross' && messages.self.phase > 0.74, null, 18500)
      await scene(first ? 'giant' : 'home')
    }
    async function show(mark) {
      mark('岚港外 · 曙光 III')
      await rest(2040)
      await scene('helm')
      await key('Shift+h')
      await click('[data-act=reel]')
      await p.mouse.move(20, 430)
      await locate(0, 0, 'port')
      await rest(1080)
      const start = await scene('dock')
      assert.deepEqual(start.slice(6), [0, 1])
      assert.match(await main(), /11.55 AU/)
      assert.equal(await plate.locator('[data-strip=link]').count(), 0)
      await rest(1910)
      mark('离站 · 前往 11.55 AU 外的信风门')
      await transfer(true)
      await locate(0, 34, 'gate')
      mark('曙光 VI 高轨 · 门外 7.8 公里')
      await rest(1300)
      const exit = await scene('gate')
      assert.deepEqual(exit.slice(6), [1, 0])
      assert.match(await main(), /9.50 AU/)
      await key('Shift+h')
      await rest(1440)
      await scene('silent')
      await key('Shift+h')
      await rest(1080)
      mark('抵近门环 · 通往信风')
      await order('link')
      await wait(() => messages.self.action === 'jump')
      await p.waitForTimeout(460)
      await scene('begin')
      await wait(() => document.querySelector('#world').dataset.reelMark === 'shoulder', null, 5500)
      await p.waitForTimeout(642)
      const hit = await scene('enter')
      assert.equal(hit[4], 'shoulder')
      assert.match(await main(), /0.894 光年/)
      await locate(16, 28, 'gate')
      mark('信风 IX · 接收门外 12 公里')
      await rest(1520)
      await scene('receiving')
      assert.match(await main(), /30.29 AU/)
      assert.match(await plate.locator('[data-label=leftRange]').textContent(), /12.0 km/)
      await rest(1670)
      assert.equal(await plate.locator('[data-strip=next]').getAttribute('data-other'), '18')
      mark('跨越 30.29 AU · 前往信风 IV-1')
      await transfer(false)
      await locate(16, 18, 'port')
      mark('凝霜冰库 · 停在站外')
      await rest(2240)
      const end = await scene('berth')
      assert.deepEqual(end.slice(6), [0, 1])
      assert.equal(!!(await p.evaluate(() => messages.self.docked)), false)
      await rest(1620)
      await key('h')
      await rest(1440)
      await scene('finish')
      assert.equal(await p.locator('body.cinema').count(), 0)
      assert.equal(await p.locator('[data-act=reel]').getAttribute('aria-pressed'), 'false')
      assert.deepEqual(errors, [])
    }
    if (film) {
      // Unlock this page's game audio before starting its recorder.
      await key('h')
      await key('h')
      await record(p, resolve(film), show)
    } else await show(() => {})
    console.log(
      'PASS real gate transit with optional camera, two stellar systems, two stations, two gates and handoff',
    )
  },
  { states: [{}], prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'original.mp4')
  encode(film, raw, true)
  chapters(film, raw, resolve(film, 'route.mp4'), '星潮 · 穿环')
}
