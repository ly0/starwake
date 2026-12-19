// Inspect permanent installations at a single epoch, without sending any
// ship command between departure and returning to the cockpit.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
const folder = process.env.SW_YARD_RECORDING
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const delay = (t) => p.waitForTimeout(folder ? t : Math.min(285, t))
    const read = (k) => click('.yardview [data-read="' + k + '"]')
    const cursor = () => p.mouse.move(5, 3)
    async function check(id, way, style) {
      await wait(
        ([id, way, style]) => {
          const e = document.querySelector('.yardview[open]')
          return (
            e?.dataset.system === String(id) &&
            e.dataset.way === String(way) &&
            e.dataset.site === style &&
            e.querySelector('canvas').dataset.mode === 'model' &&
            !!e.querySelector('.yard-size').textContent
          )
        },
        [id, way, style],
      )
      await cursor()
      const base = await p.evaluate(() => [
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
        messages.self.action,
        messages.scene.entities.filter((x) => x.kind === 'gate').length,
      ])
      assert.deepEqual(base, [0, 0, 'idle', 0])
      const detail = await p.locator('.yardview .yard-local').innerText()
      console.log(style, id, way, detail.replaceAll('\n', '  '))
      await delay(360)
      if (!folder) await snapshot('folio-' + style + '-' + id)
    }
    const arc = async (dx, dy) => {
      await p.mouse.move(690, 520)
      await p.mouse.down()
      await p.mouse.move(690 + dx, 520 + dy, { steps: folder ? 70 : 6 })
      await p.mouse.up()
      await cursor()
    }
    const hop = async (id, way, style) => {
      await click('.yard-neighbours [data-system="' + id + '"][data-way="' + way + '"]')
      await check(id, way, style)
    }
    const spin = async (n) => {
      await read('spin')
      await cursor()
      await delay(n)
      await read('spin')
      await cursor()
    }
    await key('h')
    await key('h')
    await p.waitForTimeout(1200)
    async function tour(mark) {
      mark('曙光 III · 岚港空间站')
      await click('#rows [data-select="port"]')
      await key('v')
      await key('h')
      await cursor()
      await delay(3370)
      await key('h')
      await delay(730)
      mark('星系轨道 · 六座港与七道门')
      await key('.')
      await click('.sky-filter [data-changes*="ports"]')
      await click('.orbital-row[data-way="0"]')
      await cursor()
      await delay(2760)
      mark('云街商港 · 最长跨度 51,250 米')
      await click('[data-yard]')
      await check(0, 0, 'port0')
      await delay(980)
      await spin(2500)
      await read('plan')
      await cursor()
      await delay(1610)
      mark('III-1 月面精炼所 · 到卫星表面 2,053 公里')
      await hop(0, 18, 'port15')
      await spin(3260)
      mark('I 近日能源站 · 向阳电场')
      await hop(0, 5, 'port7')
      await spin(3180)
      mark('II 轨道学宫 · 经纬学宫')
      await hop(0, 6, 'port13')
      await spin(3720)
      mark('IV-1 凝霜冰库 · 从这里到信风门 9.50 AU')
      await hop(0, 20, 'port17')
      await spin(3140)
      mark('VIII 远洋船坞 · 最近星门换为长夜之冠')
      await hop(0, 12, 'port16')
      await arc(-215, -76)
      await read('plus')
      await cursor()
      await delay(1850)
      await read('reset')
      await cursor()
      await delay(1250)
      mark('长夜之冠星门 · 距最近行星 21.26 AU')
      await hop(0, 35, 'gate0')
      await spin(2930)
      mark('信风星门 · 距岚港 11.55 AU')
      await hop(0, 34, 'gate0')
      await delay(2510)
      mark('信风 IX 回程门 · 当地中心港尚在 31.94 AU 外')
      await hop(16, 28, 'gate0')
      await arc(138, 84)
      await delay(1690)
      mark('信风 III · 飞翼转运港')
      await hop(16, 0, 'port5')
      await spin(3480)
      mark('退出检视 · 本舰始终停留在曙光')
      await key('Escape')
      await delay(1180)
      await key('Escape')
      await key('r')
      await delay(2160)
      assert.equal(await p.locator('.yardview').count(), 0)
      assert.equal(await p.evaluate(() => messages.scene.sector.id), 0)
      console.log('PASS detailed survey across two stellar systems with no helm changes')
    }
    if (folder) await record(p, resolve(folder), tour)
    else await tour(() => {})
  },
  { prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'pass.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/towers.mp4', '星潮 · 从云街商港到飞翼转运港')
}
