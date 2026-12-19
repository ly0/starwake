import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const folder = process.env.SW_VOYAGE_RECORDING
const tags = [
  '岚港空间站 · 沿引航标出发',
  '第三颗行星 · 空间站高度 32,100 km',
  '岚港到信风门 · 11.55 AU',
  '第六颗行星 · 高轨 164,375 km',
  '出发门 · 折航落点 7.8 km',
  '曙光与信风 · 相隔 0.894 光年',
  '信风 · 距回程门 12 km',
  '第九颗行星 · 轨道高度 23,517 km',
  '到港参考 · 另需折航 31.94 AU',
  '信风第三行星 · 空间站',
  '信风 · 岚港空间站',
]
await game(
  async (pilot) => {
    const { p, wait, click } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const hold = (ms) => p.waitForTimeout(folder ? ms : Math.min(ms, 400))
    const ready = (n) =>
      wait(
        (i) => {
          const d = document.querySelector('dialog.voyage')
          return d?.open && !d.dataset.moving && d?.dataset.render && +d.dataset.step === i
        },
        n,
        20000,
      )
    await key('h')
    await key('h')
    await key('m')
    const search = p.locator('.route-find input')
    await search.fill('信风')
    await search.press('Enter')
    await click('[data-nav=voyage]')
    await ready(0)
    await p.mouse.move(34, 28)
    await hold(1270)
    async function film(mark) {
      mark(tags[0])
      await key('Space')
      for (let i = 1; i < tags.length; i++) {
        await wait((n) => +document.querySelector('.voyage')?.dataset.step === n, i)
        mark(tags[i])
        await ready(i)
        assert.ok(+(await p.locator('.voyage').getAttribute('data-visible')) > 0)
      }
      await wait(
        () =>
          document.querySelector('.voyage [data-tour=play]').getAttribute('aria-pressed') ===
          'false',
      )
      mark('风筝座 · 9 个星系的空间跨度')
      await key('c')
      await wait(
        () =>
          document.querySelector('.voyage').dataset.type === 'cluster' &&
          !document.querySelector('.voyage').dataset.moving,
      )
      await hold(2400)
      const rect = await p.locator('.voyage-screen canvas').boundingBox()
      const u = rect.width * 0.45,
        v = rect.y + rect.height * 0.67
      await p.mouse.move(u, v)
      await p.mouse.down()
      const steps = folder ? 115 : 12
      for (let i = 1; i <= steps; i++) {
        const t = 0.5 - 0.5 * Math.cos((Math.PI * i) / steps)
        await p.mouse.move(u + 305 * t, v - 135 * t)
        if (folder) await hold(8)
      }
      await p.mouse.up()
      await p.mouse.move(34, 20)
      await hold(1880)
      assert.deepEqual(
        await p.evaluate(() => [
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
          messages.self.docked,
        ]),
        [0, 0, true],
      )
      console.log(
        'PASS survey playback finishes 11 stages, star measurement and yaw with no travel',
      )
    }
    if (folder) await record(p, resolve(folder), film)
    else await film(() => {})
  },
  { prepare: folder ? prepare : undefined, states: [{ Docked: true }] },
)
if (folder) {
  const raw = resolve(folder, 'pass.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/voyage.mp4', '星潮 · 从岚港到信风的航线巡览')
}
