// One continuous exterior camera on an isolated pilot. The test reads the
// orientation but turns, changes views and flies entirely via game controls.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { Vector3 } from 'three'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { flightDirector } from '../web/skyframe.js'
import { fieldAt } from '../web/parallax.js'
import { sunlight } from '../web/solarflux.js'
import { leg, KM_AU } from '../web/astrometry.js'

const folder = process.env.SW_SUNPASS_FILM
const course = leg(0, 18, 35)
await game(
  async (pilot, errors) => {
    const { p, wait, click, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const rest = async (ms, name) => {
      await p.mouse.move(8, 789)
      await p.waitForTimeout(folder ? ms : Math.min(450, ms))
      if (name) await snapshot('sunpass-' + name)
    }
    const point = async (way, dyaw, dpitch, frames) => {
      const mode = flightDirector()(0, way, false, null)
      const n = new Vector3(...fieldAt(0, way).light.n).applyMatrix3(mode.local)
      const [yaw, pitch] = await p.evaluate(() => window.bearing)
      const a = Math.atan2(n.x, -n.z) + dyaw - yaw
      const b = -Math.asin(n.y) + dpitch - pitch
      await p.mouse.move(950, 510)
      await p.mouse.down()
      await p.mouse.move(950 - 200 * Math.atan2(Math.sin(a), Math.cos(a)), 510 + 200 * b, {
        steps: folder ? frames : 6,
      })
      await p.mouse.up()
      await p.waitForTimeout(680)
    }
    await p.evaluate(async () => {
      const T = await import('three')
      const frame = T.Scene.prototype.onBeforeRender
      T.Scene.prototype.onBeforeRender = function (r, s, c, ...more) {
        if (this.getObjectByName('Reflected starlight') && c.near === 0.003 && c.far === 1200) {
          const n = c.getWorldDirection(new T.Vector3())
          window.bearing = [Math.atan2(n.x, -n.z), -Math.asin(n.y)]
        }
        return frame.call(this, r, s, c, ...more)
      }
    })
    await key('h')
    await wait(() => window.bearing)
    await p.waitForTimeout(1210)
    const journey = async (mark) => {
      mark('曙光 III-1 · 月面精炼所')
      await rest(1180, 'moon')
      await point(18, 0, 0, 82)
      await rest(570, 'shade')
      mark('迎向主星 · 距主星 1.13 AU')
      await point(18, -0.28, 0.105, 88)
      await rest(1550, 'glint')
      await key('r')
      await rest(1000)
      await key('h')
      await rest(980, 'quay')
      await key('.')
      await wait(
        () => document.querySelector('.orbit-target [data-sunview]')?.dataset.station === '18',
      )
      await rest(1250, 'local')
      await click('.orbit-target [data-sunview]')
      await wait(() => document.querySelector('[data-radiance]'))
      const read = async (way) => {
        const light = sunlight(fieldAt(0, way))
        await wait((w) => +document.querySelector('#observatory').dataset.way === w, way)
        assert(
          Math.abs(
            +(await p.locator('[data-radiance]').getAttribute('data-radiance')) - light.direct,
          ) < 1e-11,
        )
        return light
      }
      const near = await read(18)
      mark('全照 · 1 AU 基准的 0.7863 倍')
      await rest(2180, 'near')
      await click('[data-sun-order=range]')
      await p
        .locator('[data-switch-sun="35"]')
        .evaluate((b) => b.scrollIntoView({ block: 'center', behavior: 'smooth' }))
      await rest(1860, 'list')
      await key('c')
      await wait(() => document.querySelector('.sh-section'))
      const zoom = () => p.locator('.ob-zoom input').inputValue()
      const lock = await zoom()
      mark('固定倍率 · 月面港')
      await rest(1420, 'anchor')
      await click('[data-sh-pick="35"]')
      await wait(() => document.querySelector('#observatory').dataset.way === '35')
      assert.equal(lock, await zoom())
      mark('同倍率切到深空门 · 视直径约为原来的 1/34')
      await rest(2800, 'distant')
      await key('r')
      await rest(1620, 'magnified')
      assert.notEqual(lock, await zoom())
      await key('c')
      const far = await read(35)
      mark('从深空门观测 · 距主星 38.70 AU')
      await rest(1880, 'far')
      assert.equal(await p.evaluate(() => messages.scene.sector.orbit), 18)
      await key('Escape')
      await click('.pg-open')
      await click('[data-pair="18-35"]')
      await wait(() => document.querySelector('.pg-info').innerText.includes('5,940,924,317 km'))
      mark('两地相隔 39.71 AU')
      await rest(3260, 'table')
      await click('.pg-actions [data-do=setOrbit]')
      await wait(() => messages.self.action === 'spool')
      mark('从精炼所出发')
      await rest(1280, 'spool')
      await key('h')
      await wait(() => messages.self.action === 'cross')
      await wait(() => messages.self.phase > 0.32)
      mark('越过行星轨道')
      await rest(600, 'flight')
      await wait(() => messages.self.phase > 0.83)
      mark('接近长夜之冠门')
      await wait(() => messages.scene.sector.orbit === 35 && messages.self.action === 'idle')
      await rest(2380, 'gate')
      await key('r')
      await rest(1530)
      mark('同一颗主星 · 远方的光点')
      await point(35, -0.28, 0.105, 164)
      await rest(1860, 'faint')
      await point(35, 0, 0, 67)
      await rest(380, 'occult')
      await point(35, 0.23, -0.03, 80)
      await rest(1300, 'tail')
      await key('r')
      await rest(1900)
      await key('h')
      mark('到门前停船 · 仍在曙光')
      await rest(2250, 'stopped')
      assert.deepEqual(
        await p.evaluate(() => [
          messages.scene.sector.id,
          messages.scene.sector.orbit,
          messages.self.action,
        ]),
        [0, 35, 'idle'],
      )
      assert.equal(Math.round(course.au * KM_AU), 5940924317)
      assert.deepEqual(errors, [])
      console.log(
        'PASS same star, no jump',
        near.range,
        far.range,
        near.direct / far.direct,
        course.au,
      )
    }
    if (folder) await record(p, folder, journey)
    else await journey(() => {})
  },
  { states: [{ Orbit: 18, Sector: 0 }], prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'raw.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/sunpass.mp4', '星潮 · 同一颗主星，月面港与深空门')
}
