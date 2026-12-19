// One continuous flight. A private pilot starts outside the port in
// Ember Sea. No world edits, rate control or synthetic intermediate frames.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { prepare, record, encodeMemory, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import { leg } from '../web/astrometry.js'
import { flightDirector } from '../web/skyframe.js'
import { fieldAt } from '../web/parallax.js'
import { Vector3 } from 'three'
const folder = process.env.SW_HORIZON_FILM
const buffers = []
const states = [{ Sector: 64, Orbit: 0 }]
await game(
  async (pilot) => {
    const { p, wait, snapshot, action, click } = await pilot(1760, 1000, 0)
    const press = (k) => p.keyboard.press(k)
    const rest = (n) => p.waitForTimeout(folder ? n : Math.min(n, 360))
    const clear = () => p.mouse.move(1596, 978)
    const shot = async (name, ms = 1450) => {
      await clear()
      await rest(ms)
      await snapshot('embersea-' + name)
      console.log(
        name,
        await p.evaluate(() => [
          messages.scene.sector.id,
          messages.scene.sector.orbit || 0,
          messages.self.action,
          document.querySelector('#lens-desk[open] .bh-inc output')?.innerText || '',
          document.querySelector('#lens-desk[open] .bh-line output')?.innerText || '',
        ]),
      )
    }
    const control = async (name) => {
      await click('#lens-desk button[data-bh="' + name + '"]')
      await clear()
    }
    const colour = async (n) => {
      await click('#lens-desk button[data-band="' + n + '"]')
      await clear()
    }
    async function scan(selector, to, duration, offset) {
      const box = await p.locator(selector).boundingBox()
      const y = box.y + box.height * 0.5
      const pos = (q) => box.x + 10 + (box.width - 20) * q
      const from =
        offset ??
        (await p
          .locator(selector)
          .evaluate((e) => (e.valueAsNumber - Number(e.min)) / (Number(e.max) - Number(e.min))))
      await p.mouse.move(pos(from), y)
      await p.mouse.down()
      const start = Date.now()
      const limit = folder ? duration : 285
      for (;;) {
        const t = Math.min(1, (Date.now() - start) / limit)
        const value = from + (to - from) * (0.5 - 0.5 * Math.cos(t * Math.PI))
        await p.mouse.move(pos(value), y)
        if (t >= 1) break
        await p.waitForTimeout(14)
      }
      await p.mouse.up()
      await clear()
    }
    // Observe the active camera's pose. All rotation is an ordinary drag.
    await p.evaluate(async () => {
      const T = await import('three')
      const before = T.Scene.prototype.onBeforeRender
      T.Scene.prototype.onBeforeRender = function (renderer, scene, cam, ...extra) {
        if (cam.near === 0.003 && cam.far === 1200 && this.getObjectByName('Reflected starlight')) {
          const v = cam.getWorldDirection(new T.Vector3())
          window.filmAim = [Math.atan2(v.x, -v.z), -Math.asin(v.y), ...cam.projectionMatrix.elements]
        }
        return before.call(this, renderer, scene, cam, ...extra)
      }
    })
    const lens = p.locator('#lens-desk')
    await clear()
    await p.waitForTimeout(2040)
    await press('h')
    await p.waitForTimeout(1350)
    async function trip(mark) {
      mark('烬海 · 岚港外')
      await shot('port', 1720)
      await rest(2260)
      await press('h')
      await rest(1360)
      await press('Alt+b')
      await lens.waitFor()
      assert.equal(await lens.locator('[data-bh=list] b').innerText(), '烬海')
      await shot('disc', 2180)
      await rest(1360)
      mark('从谱线上找光')
      await colour(1)
      await shot('frequency', 1640)
      await scan('.bh-wave', 0.15, 3310, 0.8)
      const g = await lens.locator('.bh-wave').getAttribute('aria-valuenow')
      assert(Number(g) < 1)
      await shot('shift', 1270)
      await rest(780)
      mark('绕过阴影的光线')
      await colour(2)
      await shot('return', 1800)
      await rest(1090)
      await scan('#bh-lat', 0.81, 3860)
      await rest(1340)
      await colour(0)
      await shot('above', 1580)
      await control('reset')
      await click('#lens-desk [data-spot=blue]')
      await clear()
      await rest(1690)
      await press('Escape')
      await lens.waitFor({ state: 'hidden' })
      assert.equal(await p.evaluate(() => messages.self.action), 'idle')
      mark('沿航线接近主星')
      await rest(1080)
      await press('.')
      await click('.sky-filter [data-changes*="survey"]')
      await click('.orbital-row[data-way="4"]')
      await shot('route', 1520)
      await rest(1420)
      await action('setOrbit')
      await clear()
      await wait(() => messages.self.action === 'spool')
      await wait(() => messages.self.action === 'cross')
      await shot('fold', 1520)
      await wait(
        () =>
          messages.scene.sector.id === 64 && messages.scene.sector.orbit === 4 && messages.self.action === 'idle',
        null,
        32000,
      )
      await wait(() => document.querySelector('.solar-state'))
      await shot('anchor', 1410)
      mark('站在内侧观测点')
      await press('h')
      await p.waitForTimeout(1300)
      const mode = flightDirector()(64, 4, false, null)
      const star = new Vector3(...fieldAt(64, 4).light.n).applyMatrix3(mode.local)
      const [yaw, pitch, ...m] = await p.evaluate(() => window.filmAim)
      // Put the shadow centre right of centre with space for the
      // foreground ship and the solar collector at the left.
      const x = (0.202 + m[8]) / m[0],
        y = (0.19 + m[9]) / m[5]
      const latitude = Math.asin(star.y)
      const high = Math.atan(y) - Math.asin((Math.sin(latitude) * Math.hypot(x, y, 1)) / Math.hypot(1, y))
      const az = Math.atan2(star.x, -star.z) - Math.atan2(x, Math.cos(high) + y * Math.sin(high))
      const turn = az - yaw
      const dx = -200 * Math.atan2(Math.sin(turn), Math.cos(turn)),
        dy = 200 * (high - pitch)
      console.log('camera', yaw, pitch, dx, dy)
      await p.mouse.move(934, 498)
      await p.mouse.down()
      const t0 = Date.now()
      for (;;) {
        const t = Math.min(1, (Date.now() - t0) / (folder ? 1980 : 350))
        const k = 0.5 - 0.5 * Math.cos(t * Math.PI)
        await p.mouse.move(934 + dx * k, 498 + dy * k)
        if (t === 1) break
        await p.waitForTimeout(15)
      }
      await p.mouse.up()
      await p.waitForTimeout(962)
      console.log('framed', await p.evaluate(() => window.filmAim.slice(0, 2)))
      await shot('ring', 1110)
      await rest(3400)
      await press('h')
      await rest(1140)
      await press('Alt+b')
      await lens.waitFor()
      assert.match(await lens.locator('.bh-target span').innerText(), /本舰星位/)
      await shot('inside', 1760)
      await rest(800)
      await press('h')
      await shot('silent', 2310)
      await rest(2480)
      assert(await lens.isVisible())
      console.log('PASS real port-to-anchor flight', leg(64, 0, 4))
    }
    if (folder) await record(p, resolve(folder), trip, buffers)
    else await trip(console.log)
  },
  { states, pilotIds: ['u00000000000005e4'], pilotNames: ['青崖'], prepare },
)
if (folder) {
  const raw = resolve(folder, 'flight.mp4')
  await encodeMemory(folder, raw, buffers)
  chapters(folder, raw, 'docs/embersea.mp4', '星潮 · 烬海的光')
}
