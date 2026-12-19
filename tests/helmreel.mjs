// Unmodified gameplay capture. The same dial and workshop used by pilots
// are driven with pointer and keyboard input in a private server.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { markerAngle } from '../web/flightdial.js'
import { prepare, record, encode, chapters } from './capture.mjs'
const film = process.env.SW_HELM_FILM
if (!film) throw Error('Choose an empty capture directory with SW_HELM_FILM')
await game(
  async (pilot, errors) => {
    const { p, open, close, wait } = await pilot(1920, 1080, 0)
    const pause = (t) => p.waitForTimeout(t)
    const key = (k) => p.keyboard.press(k)
    const out = () => p.mouse.move(1545, 902)
    const hit = async (sel) => {
      await p.locator(sel).click()
      await out()
    }
    await wait(() => messages.brief?.stats?.drive && !document.querySelector('#drive-tab').hidden)
    await pause(2350)
    const { x, y, width: w, height: h } = await p.locator('.speed').boundingBox()
    const cursor = async (n) => {
      const a = ((markerAngle(n) - 90) * Math.PI) / 180
      await p.mouse.move(x + w * (0.5 + 0.418 * Math.cos(a)), y + h * (0.5 + 0.418 * Math.sin(a)))
    }
    await cursor(25)
    const entry = async (title) => {
      const value = await p.evaluate(() => [
        messages.scene.frame,
        messages.self.action,
        messages.self.speed,
        messages.self.target,
        document.querySelector('.helm-advice').innerText,
      ])
      console.log(title, ...value)
      return value
    }
    await record(p, resolve(film), async (mark) => {
      mark('推力环 · 从 25% 拖到 75%')
      await pause(550)
      await p.mouse.down()
      for (let i = 25; i <= 75; i += 2) {
        await cursor(i)
        await pause(36)
      }
      await pause(450)
      await p.mouse.up()
      await out()
      await wait(() => messages.self?.action === 'cruise' && Math.abs(+messages.self.target - 75) <= 1)
      await entry('launch')
      await pause(3520)
      mark('三维定向 · 保持挡位转向')
      await p.mouse.dblclick(845, 205)
      await out()
      await pause(650)
      const turn = await entry('yaw')
      assert.equal(turn[1], 'cruise')
      await key('Alt+a')
      await pause(3450)
      mark('六秒增压')
      await key('3')
      await wait(() => messages.self.boostTicks > 0 && messages.self.speed > 1750)
      await entry('thrust')
      await pause(3250)
      mark('断推滑行')
      await key('Shift+Space')
      await wait(() => messages.self.action === 'idle')
      assert((await entry('glide'))[2] > 1200)
      await pause(3950)
      await key('Escape')
      await pause(520)
      mark('分段装甲 · 在装配面板试航')
      await open('ship')
      await p.locator('.paneTabs [data-tab=fitting]').click()
      await p.locator('.yard .shelf-item').nth(4).click()
      await out()
      await pause(1920)
      await hit('.db-open')
      await p.locator('#trial-desk').waitFor()
      const mode = (m) => hit('#trial-desk button[data-mode="' + m + '"]')
      await pause(1280)
      await key('Home')
      await key('Space')
      await pause(3820)
      await key('Space')
      await pause(850)
      mark('断推 · 比较两套装配的余程')
      await mode('coast')
      await key('Home')
      await hit('[data-lab=rate]')
      await hit('[data-lab=rate]')
      await key('Space')
      await pause(4850)
      mark('转向 · 两套装配的惯性偏移')
      await mode('corner')
      await hit('[data-lab=rate]')
      await key('Home')
      await key('Space')
      await pause(6320)
      await key('Space')
      await pause(900)
      await key('Escape')
      await pause(550)
      mark('惯性调节鳍 · 同样的巡航上限')
      await p.locator('.yard .shelf-item').nth(16).click()
      await out()
      await pause(1050)
      await hit('.db-open')
      await mode('start')
      await pause(2580)
      await key('Escape')
      await close()
      await pause(1400)
      assert.deepEqual(errors, [])
    })
  },
  { states: [{}], gpu: true, prepare },
)
const master = resolve(film, 'raw.mp4')
encode(film, master, true)
chapters(film, master, 'docs/helm-trial.mp4', '星潮 · 手动操舵和动力试航')
