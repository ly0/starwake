import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateArrival } from './coastframe.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
const folder = process.env.SW_STRIP
await game(
  async (pilot) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    p.on('pageerror', (e) => console.error(e.message))
    const key = (k) => p.keyboard.press(k)
    const root = p.locator('#flightStrip')
    const label = (k) => root.locator('[data-label="' + k + '"]').textContent()
    const rest = (ms) => p.waitForTimeout(folder ? ms : Math.min(400, ms))
    const capture = async (tag) => {
      await snapshot('strip-' + tag)
      const report = await root.evaluate((el) => [
        el.dataset.phase,
        ...Array.from(el.querySelectorAll('[data-label]')).map((n) => n.innerText),
        Array.from(el.querySelectorAll('[data-label],.strip-actions button'))
          .filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 1)
          .map((a) => a.dataset.label || a.innerText),
      ])
      assert.deepEqual(report.at(-1), [])
      console.log(tag, report.slice(0, -1).join(' '))
    }
    const arrive = async (id, way) =>
      wait(
        ([id, w]) =>
          messages.scene.sector.id === id &&
          (messages.scene.sector.orbit || 0) === w &&
          messages.self.action === 'idle' &&
          !document.querySelector('#world').dataset.flyby,
        [id, way],
        27000,
      )
    const approach = async (tag, id, way, show) => {
      await click('button[data-strip=next]')
      await p.mouse.move(10, 950)
      await wait(() => messages.self.action === 'spool')
      await rest(1160)
      if (show) await capture(tag + '-align')
      await wait(() => messages.self.action === 'cross')
      const check=tag==='gate'?await gateArrival(p):null
      await wait(() => document.getElementById('world').dataset.flyby?.endsWith('out'), null, 1000)
      if (show) await capture(tag + '-leave')
      await wait(() => messages.self.phase > 0.24)
      if (show) await capture(tag + '-sky')
      await wait(() => messages.self.phase > 0.46)
      await capture(tag + '-cruise')
      await wait(() => messages.self.phase > 0.66, null, 20000)
      if (show) await capture(tag + '-light')
      await wait(
        () =>
          document.getElementById('world').dataset.flyby?.endsWith('in') &&
          +document.getElementById('world').dataset.flyKm < 35,
        null,
        26000,
      )
      await capture(tag + '-enter')
      await arrive(id, way)
      await rest(1620)
      await capture(tag + '-ground')
      return check?.()
    }
    await key('Shift+h')
    await p.mouse.move(12, 958)
    await wait(() => document.querySelector('#flightStrip [data-strip=next]'))
    await p.waitForTimeout(1200)
    async function tour(mark) {
      mark('曙光 III · 岚港外')
      await rest(1640)
      await capture('home')
      assert.match(await label('main'), /11.55 AU/)
      assert.match(await label('right'), /信风门/)
      assert.equal(await p.locator('#flightStrip [data-strip=link]').count(), 0)
      mark('曙光 III 至 VI · 11.55 AU')
      const dock=await approach('gate',0,34,true)
      const reading=await label('leftRange')
      const km=Number(reading.match(/([\d.]+) km/)?.[1])
      assert(Math.abs(km-dock.gap)<.025, JSON.stringify({km,reading,dock}))
      assert.match(await label('main'), /9.50 AU/)
      await rest(1730)
      mark('过门 · 0.894 光年')
      await click('button[data-strip=link]')
      await p.mouse.move(12, 958)
      await wait(() => messages.self.action === 'jump')
      await rest(1390)
      await capture('through')
      assert.match(await label('main'), /0.894 光年/)
      await arrive(16, 28)
      mark('信风 IX · 接收门外 12 公里')
      await rest(2070)
      await capture('receiver')
      assert.match(await label('leftRange'), /12.0 km/)
      assert.match(await label('main'), /30.29 AU/)
      await rest(1760)
      mark('信风 IX 至最近港 · 30.29 AU')
      const w = Number(await root.locator('[data-strip=next]').getAttribute('data-other'))
      await approach('arrival', 16, w, true)
      mark('抵达站外 · 不自动进站')
      await rest(2170)
      assert.equal(await p.evaluate(() => !!messages.self.docked), false)
      await key('h')
      await rest(1210)
      await snapshot('strip-return')
      assert.equal(await root.isVisible(), false)
      assert.ok(await p.locator('#overview').isVisible())
    }
    if (folder) {
      await record(p, resolve(folder), tour)
    } else await tour(() => {})
    console.log(
      'PASS live caption from port, outbound, gate command, opposite shore and nearest port flight',
    )
  },
  { states: [{}], prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'strip.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/bluehour.mp4', '星潮 · 双岸　从曙光 III 到信风')
}
