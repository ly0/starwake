// One real outbound shipment. Wait before recording for the next
// scheduled T0003 sailing and capture the visible client at normal speed.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { departure } from '../web/timetable.js'
const dir = process.env.SW_SHIP_FILM
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const press = (k) => p.keyboard.press(k)
    const pace = async (ms, tag) => {
      await p.mouse.move(42, 680)
      await p.waitForTimeout(ms)
      if (tag) await snapshot('cargo-story-' + tag)
    }
    const mode = (id) => click('[data-watch-mode="' + id + '"]')
    const stage = (n, ms = 24000) =>
      wait((n) => document.querySelector('.route-sky')?.dataset.watchStage === n, String(n), ms)
    const line = await p.evaluate(() => messages.scene.lines.find((l) => l.code === 'T0003'))
    const start = await p.evaluate(() => Math.floor(messages.scene.sampled / 200))
    const time = departure(line, 0, start + 90)
    console.log('planned start', (time - start - 92) * 0.2, 's')
    await press('h')
    await press('h')
    await wait((t) => Math.floor(messages.scene.sampled / 200) >= t, time - 92, 145000)
    const show = async (mark) => {
      mark('岚港 · 远帆班轮')
      await pace(1960, 'bay')
      await press('Alt+l')
      await click('.packet-manifest [data-line=T0003]')
      await p.locator('#packet-units').fill('3')
      await pace(1840, 'schedule')
      mark('三份星砂矿 · 确认寄件')
      await click('[data-do=post]')
      await pace(1450)
      await click('[data-do=yes]')
      await wait(() => messages.brief.career.packets?.length === 1)
      await pace(2530, 'bill')
      await click('.packet-locate')
      await stage('waiting')
      mark('货物待发 · 曙光 III')
      await pace(2780, 'waiting')
      await mode('leg')
      await pace(3090, 'first')
      await mode('auto')
      await stage(1)
      mark('出港 · 本地回报')
      await pace(1580, 'departure')
      await mode('ship')
      await pace(2140, 'hull')
      await mode('auto')
      await stage(2)
      mark('第一段折航 · 11.55 AU')
      await pace(3520, 'cruise')
      await stage(3)
      mark('进门 · 曙光 VI 高轨')
      await pace(2190, 'gate')
      await stage(4)
      mark('出门 · 信风 IX 高轨')
      await pace(2270, 'far')
      await mode('orbit')
      await pace(2680, 'ninth')
      await mode('auto')
      await stage(5)
      mark('第二段折航 · 31.94 AU')
      await pace(2600)
      await mode('disc')
      await pace(2750, 'disc')
      await click('[data-nav=orient]')
      await pace(2240, 'slant')
      await mode('leg')
      await pace(2710, 'second')
      await click('[data-nav=orient]')
      await mode('auto')
      await stage(6, 32000)
      mark('进港 · 信风 III')
      await pace(2520, 'apron')
      await stage('delivered')
      mark('收件港入库')
      await pace(2540, 'received')
      await click('[data-ship-action=orders]')
      await wait(() => document.querySelector('.packet-locate')?.textContent.includes('可提货'))
      await pace(2450, 'storage')
      const end = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.self.docked,
        messages.brief.career.packets[0].port,
      ])
      assert.deepEqual(end, [0, true, 16])
      assert.deepEqual(errors, [])
      console.log('PASS consignment camera film')
    }
    if (dir) await record(p, resolve(dir), show)
    else await show(() => {})
  },
  { states: [{ Docked: true, Cargo: 12 }], gpu: true, prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'composite.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/bill-of-lading.mp4', '星潮 · 远帆 T0003')
}
