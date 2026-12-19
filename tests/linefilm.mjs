// Record a real door-to-door consignment in a private game without
// changing the simulation's clock, economy, traffic or arrival flags.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { departure, shipCode } from '../web/timetable.js'
import { portAt } from '../web/galaxy.js'
const folder = process.env.SW_LINER_RECORDING
if (!folder) throw Error('Set SW_LINER_RECORDING to a fresh folder')

await game(
  async (pilot) => {
    const { p, click, wait, close, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const hold = async (ms) => {
      await p.mouse.move(18, 21)
      await p.waitForTimeout(ms)
    }
    await wait(() => messages.self.docked && messages.scene.lines?.length)
    const lines = await p.evaluate(() => messages.scene.lines)
    const line = lines.find((l) => l.a === 0 && l.b === portAt(0, 18))
    const id = shipCode(line)
    const clock = () => p.evaluate(() => Math.floor(messages.scene.sampled / 200))
    await hold(1300)
    await key('h')
    await key('h')
    await hold(1000)
    const start = Date.now()
    for (;;) {
      const t = await clock(),
        left = departure(line, 0, t) - t
      if (left >= 137 && left <= 140) break
      if (Date.now() - start > 55000) throw new Error('No matching departure')
      await hold(110)
    }
    await record(p, resolve(folder), async (mark) => {
      mark('岚港 · 班轮时刻表')
      await hold(2350)
      await key('Alt+l')
      await hold(1400)
      await click('.packet-manifest [data-line="' + line.code + '"]')
      await hold(2600)
      await p.locator('#packet-units').fill('4')
      await hold(1500)
      mark('托运星砂矿 · 4 份')
      await click('[data-do=post]')
      await hold(2200)
      await click('[data-do=yes]')
      await wait(() => messages.brief.career.packets?.[0]?.units === 4 && messages.self.cargo === 8)
      const receipt = await p.evaluate(() => messages.brief.career.packets[0])
      assert.equal(receipt.paid, 221)
      await hold(1850)
      await close()
      await hold(800)
      await key('d')
      await wait(() => !messages.self.docked)
      await hold(1300)
      await wait((t) => messages.scene.sampled / 200 >= t, receipt.depart - 38)
      await wait(
        (id) => messages.scene.entities.some((x) => x.id === id && x.action === 'hold'),
        id,
      )
      mark('跟随镜头 · 渡鸥 ' + line.code)
      await click('#rows [data-select="' + id + '"]')
      await key('v')
      await hold(2100)
      await snapshot('liner-close')
      await key('h')
      await wait((t) => messages.scene.sampled / 200 >= t, receipt.depart)
      mark('离港 · 飞向曙光 III-1')
      await wait((id) => !messages.scene.entities.some((x) => x.id === id), id)
      await hold(120)
      await snapshot('liner-wake')
      await hold(1200)
      await key('h')
      await hold(950)
      mark('玩家出发 · 179,311 公里')
      await key(';')
      await click('[data-directory="1"]')
      await hold(1100)
      await click('[data-address="18"]')
      await hold(2050)
      await click('#commands [data-flyto=depart]')
      await wait(() => messages.scene.sector.orbit === 18, null, 19000)
      await wait(() => messages.self.docked, null, 30000)
      mark('月面精炼所 · 抵港提货')
      await hold(2450)
      await key('Alt+l')
      await wait(() => !!document.querySelector('[data-do=takePacket]:enabled'), null, 24000)
      assert.ok((await clock()) >= receipt.due)
      await hold(3100)
      await click('[data-do=takePacket]')
      await wait(() => messages.self.cargo === 12 && !messages.brief.career.packets?.length)
      await hold(2150)
      await close()
      await hold(2800)
      console.log('PASS booked, watched, departed, docked, collected', receipt.code, receipt.paid)
    })
  },
  { prepare, states: [{ Docked: true, Cargo: 12 }] },
)
const raw = resolve(folder, 'shipment.mp4')
encode(folder, raw, true)
chapters(folder, raw, 'docs/packets.mp4', '星潮 · 从岚港寄往月面精炼所')
