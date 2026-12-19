// Record one continuous flight through the production controls in a private world.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { gateKey, gateWay } from '../web/galaxy.js'
const folder = process.env.SW_HELM_RECORDING
if (!folder) throw Error('Set SW_HELM_RECORDING to a fresh folder')

await game(
  async (pilot) => {
    const { p, click, wait } = await pilot(1920, 1080)
    const key = (k) => p.keyboard.press(k)
    const hold = async (ms) => {
      await p.mouse.move(26, 19)
      await p.waitForTimeout(ms)
    }
    const body = (k) => click('.ob-specimens [data-object="' + k + '"]')
    const watch = (k) => click('[data-watch="' + k + '"]')
    const point = async (k) => {
      await wait(
        (k) =>
          document.querySelector('#skywatch').dataset.key === k &&
          !document.querySelector('.watch-mark').hidden,
        k,
      )
      await hold(2550)
    }
    const door = gateKey(0, 16)
    const gate = '#rows [data-hop="' + door + '"]'
    await hold(1700)
    await key('h')
    await key('h')
    await hold(800)
    await record(p, resolve(folder), async (mark) => {
      mark('曙光 · 岚港空间站')
      await hold(2000)
      await click('[data-act=skyScale]')
      await point('b7')
      await key('h')
      await hold(3800)
      await key('h')
      mark('月面精炼所 · 179,311 公里')
      await watch('glass')
      await hold(2600)
      await body('w18')
      await hold(3200)
      await click('[data-opt=pilot]')
      await point('w18')
      mark('信风门 · 从岚港看曙光 VI')
      await click(gate)
      await hold(1050)
      await click('#subject [data-flyto=locateSky]')
      await point('w34')
      await watch('glass')
      await hold(3700)
      await key('Escape')
      await hold(950)
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      await p.locator(gate).click({ button: 'right' })
      await p.waitForTimeout(940)
      mark('11.55 AU · 只到门前')
      await click('#context [data-flyto=warp]')
      await wait(() => messages.self.action === 'spool')
      await hold(650)
      await wait(
        () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
        null,
        22000,
      )
      mark('信风门 · 曙光 VI 高轨')
      await hold(3100)
      await watch('center')
      await point('b10')
      await key('h')
      await hold(2500)
      await key('h')
      mark('从门前回望岚港')
      await click('#rows [data-hop=port]')
      await key('v')
      await point('w0')
      await key('/')
      await hold(3000)
      await key('Escape')
      await hold(700)
      mark('进入星门 · 飞往信风星系')
      await click('#rows [data-select="' + door + '"]')
      await key('d')
      await wait(() => messages.scene.sector.id === 16, null, 33000)
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), gateWay(16, 0))
      mark('信风 · 回程门外 12 公里')
      await hold(3700)
      await key('h')
      await hold(3500)
    })
  },
  { prepare },
)
const raw = resolve(folder, 'crossing.mp4')
encode(folder, raw, true)
chapters(folder, raw, 'docs/helm.mp4', '星潮 · 从岚港飞往信风')
