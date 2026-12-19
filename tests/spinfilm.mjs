// Distance from home, a gateway's height above a planet, and the
// light-year link are deliberately three different observations.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
const folder = process.env.SW_SPIN_RECORDING
await game(
  async (pilot) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const lens = (name) => click('.local-sky [data-lens=' + name + ']')
    const level = (name) => click('[data-scale=' + name + ']')
    const choose = (i) => click('.orbital-row[data-way="' + i + '"]')
    const tab = (name) => click('.sky-filter [data-changes*="' + name + '"]')
    const shell = (i) =>
      wait((i) => {
        const card = document.querySelector('.spin-info')
        return (
          card &&
          !card.hidden &&
          card.dataset.way === String(i) &&
          card.dataset.status === 'visible'
        )
      }, i)
    const hold = async (ms, name) => {
      await p.mouse.move(28, 36)
      await p.waitForTimeout(folder ? ms : Math.min(655, ms))
      if (name) await snapshot('orbitcam-' + name)
    }
    const turn = async (x, y, n = 78) => {
      const b = await p.locator('.local-sky canvas').boundingBox()
      const u = b.x + b.width * 0.52 - x * 0.5,
        v = b.y + b.height * 0.53 - y * 0.5
      await p.mouse.move(u, v)
      await p.mouse.down()
      const steps = folder ? n : 9
      for (let i = 1; i <= steps; i++) {
        const q = 0.5 - 0.5 * Math.cos((Math.PI * i) / steps)
        await p.mouse.move(u + x * q, v + y * q)
        if (folder) await p.waitForTimeout(10)
      }
      await p.mouse.up()
    }
    const active = () => p.locator('.orbit-ruler').innerText()
    await p.keyboard.press('h')
    await p.keyboard.press('h')
    await hold(1590)
    async function flight(mark) {
      mark('岚港 · 以空间站为测距起点')
      await hold(2240)
      await click('[data-act=bay-nearest]')
      await wait(() => document.querySelector('.orbit-ruler')?.innerText.includes('11.55 AU'))
      await click('[data-do=expand]')
      await hold(2700, 'radial')
      mark('离港 11.55 AU · 转动星系')
      await level('space')
      await hold(1820, 'begin')
      await turn(261, -115)
      await hold(1540)
      await lens('side')
      await hold(2820, 'full')
      assert.match(await active(), /当前投影 11\.55 AU/)
      mark('信风星门 · VI 高轨')
      await click('[data-parent-orbit]')
      await shell(34)
      await wait(() => document.querySelector('.local-sky').dataset.discs === '1')
      await hold(3140, 'gate')
      await turn(-155, 84)
      await hold(2010, 'gate-arc')
      await lens('peri')
      await hold(1110)
      await choose(35)
      await hold(780)
      await lens('side')
      mark('长夜之冠 · 离港 39.71 AU')
      await hold(3070, 'span')
      assert.match(await active(), /当前投影 39\.71 AU/)
      await turn(-328, -105, 100)
      await hold(2200, 'far')
      mark('深空门址 · 最近行星在 21.26 AU 外')
      await click('[data-parent-orbit]')
      await hold(2970, 'nearest')
      await level('section')
      await hold(3080, 'vertical')
      await tab('ports')
      await choose(18)
      mark('月面精炼所 · 同一行星相距 179,311 km')
      await hold(2250)
      await click('[data-parent-orbit]')
      await shell(18)
      await hold(3120, 'luna')
      await turn(-153, 91)
      await hold(1970, 'limb')
      mark('远洋船坞 · 行星的另一面')
      await choose(12)
      await shell(12)
      await p.waitForTimeout(1300)
      await hold(2240, 'giant')
      await turn(218, 86)
      await wait(() => document.querySelector('.spin-info').dataset.status === 'behind')
      await hold(2130, 'hidden')
      await turn(-314, -134, 120)
      await hold(2020, 'horizon')
      mark('返回岚港 · 从行星到泊位')
      await choose(0)
      await shell(0)
      await p.waitForTimeout(1350)
      await hold(2530, 'dock')
      await level('family')
      await hold(2270, 'neighbours')
      await level('near')
      await wait(() => document.querySelector('.local-sky')?.hasAttribute('data-near'))
      await hold(2350, 'apron')
      await p.keyboard.press('Escape')
      await hold(2320)
      const still = await p.evaluate(() => [
        messages.self.docked,
        messages.scene.sector.id,
        messages.scene.sector.orbit || 0,
      ])
      assert.deepEqual(still, [true, 0, 0])
      console.log(
        'PASS station to deep gate, lunar port, occulted low orbit and back to local space without travel',
      )
    }
    if (folder) await record(p, resolve(folder), flight)
    else await flight(() => {})
  },
  { prepare: folder ? prepare : undefined, states: [{ Docked: true }] },
)
if (folder) {
  const raw = resolve(folder, 'pass.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/armillary.mp4', '星潮 · 从泊位量到外圈星门')
}
