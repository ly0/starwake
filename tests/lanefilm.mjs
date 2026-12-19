// Capture one real local pilot opening both orbital charts. No test helpers
// write a flight action, bypass travel or inject a rendered scene.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { stars, groups } from '../web/galaxy.js'
import { frameGroup } from '../web/neighborhood.js'
const folder = process.env.SW_LANES
await game(
  async (pilot) => {
    const { p, click, wait } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const hold = (ms) => p.waitForTimeout(folder ? ms : Math.min(690, ms))
    await key('h')
    await key('h')
    const out = () => p.mouse.move(52, 18)
    const nav = (k, n) =>
      click(`#planner [data-nav="${k}"]` + (n != null ? `[data-id="${n}"]` : ''))
    const action = (k, n) =>
      click(`.link-inspect [data-link="${k}"]` + (n != null ? `[data-side="${n}"]` : ''))
    const fit = (k) => click(`.twin-tools [data-fit="${k}"]`)
    const still = async (ms) => {
      await out()
      await hold(ms)
    }
    await still(1000)
    async function show(mark) {
      mark('曙光 III · 岚港空间站')
      await hold(1500)
      await key('m')
      await wait(() => document.querySelector('.chart-address')?.textContent.includes('448 星座'))
      mark('16 星域 · 448 星座 · 4,096 星系')
      await still(2520)
      await nav('filter', 2)
      mark('62 条跨星域航道')
      await still(2010)
      await nav('filter', 2)
      await nav('scope', 'region')
      mark('曙光环区 · 星座间航线')
      await still(2250)
      await nav('scope', 'group')
      mark('风筝座 · 选择星门连线')
      await still(2130)
      const canvas = p.locator('.route-sky>canvas')
      const { width: w, height: h } = await canvas.boundingBox()
      const G = frameGroup(groups[stars[0].group], (s) => [s.x, s.y], w, h),
        k = G.k
      const A = stars[0],
        B = stars[16]
      const midpoint = {
        x: w / 2 + ((A.x + B.x) * 0.5 - G.x) * k,
        y: h / 2 + ((A.y + B.y) * 0.5 - G.y) * k,
      }
      await canvas.hover({ position: midpoint })
      await hold(1650)
      await canvas.click({ position: midpoint })
      mark('主星间 0.893900 光年 · 门址间 0.894041 光年')
      await still(2730)
      await action('twins')
      mark('航段同尺 · 11.55 AU 与 31.94 AU')
      await still(3360)
      await fit('all')
      mark('两座星系的行星轨道与外门')
      await still(2460)
      await fit('local')
      await action('near')
      mark('最近港 · 9.50 AU 与 30.29 AU')
      await still(2430)
      await action('swap')
      mark('反向量取 · 信风至曙光')
      await still(2020)
      await click('.twin-card[data-detail="0"]')
      await wait(() => document.querySelector('.orbit-target')?.textContent.includes('30.29 AU'))
      mark('信风 IX 高轨 · 接入星系轨道图')
      await still(3050)
      await click('#dialog [data-do=back]')
      await action('swap')
      await action('main')
      await still(1050)
      await fit('hide')
      await action('close')
      await still(820)
      await nav('corridor', 1)
      mark('跨星域示例 · 曙光至白鹿径')
      await still(2950)
      await action('twins')
      await still(2600)
      await action('close')
      await still(870)
      await key('Escape')
      mark('查看结束 · 仍在岚港')
      await still(1530)
      assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit || 0), 0)
      assert.ok(
        (await p.locator('#planner').count()) === 0 || !(await p.locator('#planner').isVisible()),
      )
      console.log('PASS lane sequence')
    }
    if (folder) await record(p, resolve(folder), show)
    else await show(() => {})
  },
  { prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'lanes.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/lanes.mp4', '星潮 · 航道两端')
}
