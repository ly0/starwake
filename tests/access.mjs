// All commands use the visible cockpit. Distinguish a preview, a flight
// to a port, undocking to a gate, and a separate interstellar transit.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { gateWay } from '../web/galaxy.js'
const dir = process.env.SW_ACCESS_FILM
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot, close } = await pilot(1920, 1080, 0)
    p.on('pageerror', (e) => console.error(e.stack))
    const key = (k) => p.keyboard.press(k)
    const menu = p.locator('#sky-menu')
    const op = (k) => click('#sky-menu [data-sky-op=' + k + ']')
    const page = (t) => click('#sky-menu [data-sk-tab=' + t + ']')
    const row = (i) => click('#sky-menu [data-sk-row="' + i + '"]')
    const rest = async (ms) => {
      await p.mouse.move(83, 722)
      await p.waitForTimeout(dir ? ms : Math.min(ms, 380))
    }
    async function check(label, system, way, docked = false) {
      const result = await p.evaluate(() => ({
        system: messages.scene.sector.id,
        way: messages.scene.sector.orbit || 0,
        docked: !!messages.self.docked,
        gate: messages.scene.entities.some((e) => e.kind === 'gate'),
        station: messages.scene.entities.some((e) => e.kind === 'station'),
      }))
      console.log(label, result)
      assert.deepEqual([result.system, result.way, result.docked], [system, way, docked])
      assert.equal(result.gate, system === 16 || way === 34)
      assert.equal(result.station, !result.gate)
      if (!dir) await snapshot('access-' + label)
    }
    const sky = async () => {
      await click('#sky-index')
      await menu.waitFor({ state: 'visible', timeout: 2800 })
    }
    async function flight(mark) {
      mark('曙光 III · 从行星找港口')
      // Traffic markers move across the view even while the menu is closed.
      // Only try another patch of sky when the right click picked a real object.
      for (const [x, y] of [[927, 184], [715, 331], [468, 307], [917, 244], [840, 208]]) {
        const empty = await p.evaluate(
          ([x, y]) => document.elementFromPoint(x, y)?.id === 'world',
          [x, y],
        )
        if (!empty) continue
        await p.mouse.click(x, y, { button: 'right' })
        await p.locator('#sky-menu:visible, #context:visible, #body-menu:visible').first().waitFor({
          state: 'visible',
          timeout: 3100,
        })
        if (await menu.isVisible()) break
        await key('Escape')
      }
      assert.ok(await menu.isVisible(), 'right click in empty space should show the system menu')
      await rest(1240)
      await page('planets')
      await rest(1350)
      await row(7)
      await rest(820)
      await row(18)
      assert.match(await menu.innerText(), /卫星与行星球心距 180,212 km/)
      await rest(1400)
      await check('moon', 0, 0)
      mark('从月面精炼所量到信风门')
      await op('opposite')
      await rest(1580)
      assert.equal(await menu.locator('[data-sky-op=depart],[data-sky-op=warp]').count(), 0)
      await op('chart')
      await wait(() => document.querySelector('.orbit-separation')?.innerText.includes('11.55 AU'))
      await rest(2170)
      await check('measurement', 0, 0)
      await close()
      await sky()
      await page('ports')
      await row(18)
      await rest(1240)
      mark('179,311 公里 · 飞抵 III-1')
      await op('depart')
      await wait(() => messages.self.action === 'cross')
      await key('Shift+F10')
      assert(await menu.isHidden())
      await wait(() => messages.self.docked && messages.scene.sector.orbit === 18, null, 30000)
      mark('停靠 · 核对离港距离')
      await rest(1380)
      await sky()
      await rest(1910)
      await check('berth', 0, 18, true)
      assert.match(await menu.innerText(), /11\.55 AU/)
      await row(34)
      mark('11.55 AU · 只到门前')
      await op('warp')
      await wait(() => messages.self.action === 'cross')
      await wait(
        () =>
          !messages.self.docked &&
          messages.scene.sector.orbit === 34 &&
          messages.self.action === 'idle',
        null,
        23500,
      )
      await rest(1890)
      mark('门前 · 凝霜冰库距此 9.50 AU')
      await sky()
      assert.match(await menu.innerText(), /9\.50 AU/)
      await rest(2020)
      await check('high', 0, 34)
      mark('风筝座 · 主星间距与门心间距')
      await page('stars')
      await row(16)
      await rest(2510)
      assert.match(await menu.innerText(), /门心间距 0\.894041 光年/)
      await op('first')
      await rest(1530)
      await check('direct', 0, 34)
      assert.match(await menu.innerText(), /本舰距门/)
      mark('过门 · 飞往信风')
      await op('depart')
      await wait(
        () => messages.scene.sector.id === 16 && messages.self.action === 'idle',
        null,
        20500,
      )
      await rest(1670)
      mark('接收门 · 最近空间站 30.29 AU')
      await sky()
      await rest(2840)
      assert.match(await menu.innerText(), /30\.29 AU/)
      await check('received', 16, gateWay(16, 0))
      await key('Escape')
      await rest(1400)
      assert.deepEqual(errors, [])
    }
    await key('h')
    await key('h')
    await rest(1950)
    if (dir) await record(p, resolve(dir), flight)
    else await flight(() => {})
    console.log(
      'PASS station family, comparison, chart, docking, undocking, stop at the gate, constellation and receiving gate',
    )
  },
  { states: [{ Sector: 0 }], prepare: dir ? prepare : undefined },
)
if (dir) {
  const raw = resolve(dir, 'master.mp4')
  encode(dir, raw, true)
  chapters(dir, raw, 'docs/wayfinder.mp4', '星潮 · 从行星到接收门')
}
