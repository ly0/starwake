// Drive the same live controls as a pilot. The fixture fixes only the initial
// parking spot and direction, never the velocity or the outcome of a contact.
import { inbound } from './apronfix.mjs'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
const folder = process.env.SW_HARBOUR_FILM
if (!folder) throw Error('Choose a new directory with SW_HARBOUR_FILM')
const states = [inbound(12)]
await game(
  async (pilot, errors) => {
    const { p, wait, click } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const pause = (ms) => p.waitForTimeout(ms)
    const hide = () => p.mouse.move(1450, 929)
    const hit = async (q) => {
      await click(q)
      await hide()
    }
    const read = async (label) => {
      const state = await p.evaluate(() => {
        const { scene, self } = messages
        const e = scene.entities.find((q) => q.id === self.id)
        return {
          tick: scene.frame,
          speed: self.speed,
          action: self.action,
          x: e.x,
          y: e.y,
          z: e.z || 0,
          cue: self.helm?.strike,
          contact: self.helm?.contact,
          boom: document.querySelector('#world').dataset.boom,
          advice: document.querySelector('[data-helm="advice"]')?.textContent,
        }
      })
      console.log(label, JSON.stringify(state))
      return state
    }
    await wait(() => messages.brief.stats?.drive && document.querySelector('#rows [data-select="port"]'))
    await pause(2100)
    await hit('#rows [data-select="port"]')
    await key('Alt+a')
    await pause(1250)
    await record(p, resolve(folder), async (mark) => {
      mark('入港 · 沿当前航向加速')
      await pause(1450)
      await hit('[data-thrust="100"]')
      await wait(() => messages.self.speed > 1700 && messages.self.helm?.strike)
      mark('收油 · 预计会擦到外壁')
      await key('Space')
      await wait(
        () =>
          messages.self.action === 'idle' &&
          messages.self.helm?.strike &&
          document.querySelector('#drive-console').classList.contains('coast-strike'),
      )
      const cut = await read('cut')
      assert(cut.speed > 1300 && cut.cue.until > 4)
      await wait(() => messages.self.helm?.contact || !messages.self.helm?.strike)
      const turn = await read('turn')
      assert(turn.speed < cut.speed)
      assert((await p.locator('[data-helm="mode"]').textContent()).includes('擦碰'))
      mark('擦碰 · 余速沿外壁滑行')
      await pause(1270)
      await p.mouse.move(950, 521)
      await p.mouse.down()
      await p.mouse.move(1270, 624, { steps: 64 })
      await p.mouse.up()
      await hide()
      await pause(1270)
      await read('coast')
      await wait(() => messages.self.speed === 0, null, 25000)
      const stop = await read('stopped')
      const error = Math.hypot(...[stop.x, stop.y, stop.z].map((x, i) => x * 1e6 - cut.cue.end[i]))
      console.log('final error mm', error, 'ticks', stop.tick - cut.tick - cut.cue.steps)
      assert(error < 2 && Math.abs(stop.tick - cut.tick - cut.cue.steps) <= 1)
      mark('停稳 · 收回仪表')
      await pause(1440)
      await key('Alt+a')
      await pause(1250)
      mark('请求停靠 · 从结构外侧进港')
      await hit('#modules [data-act=dock]')
      await wait(() => messages.self.docked && document.querySelector('#services button'), null, 50000)
      await read('docked')
      await pause(2470)
      assert.deepEqual(errors, [])
    })
  },
  { states, prepare },
)
const raw = resolve(folder, 'raw.mp4')
encode(folder, raw, true)
chapters(folder, raw, 'docs/helm-contact.mp4', '星潮 · 岚港的最后三公里')
