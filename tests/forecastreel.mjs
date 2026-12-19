// An ordinary helm on a disposable server. The amber line comes from
// the game itself. The recording uses the same simulation clock as play.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'

const folder = process.env.SW_RESPONSE_FILM
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1600, 944, 0)
    const key = (k) => p.keyboard.press(k)
    const pause = (t) => p.waitForTimeout(t)
    const clear = () => p.mouse.move(1087, 834)
    await pause(1840)
    await key('Alt+a')
    await clear()
    await pause(640)
    const slider = await p.locator('#drive-slider').boundingBox()
    const read = async (name) => {
      const s = await p.evaluate(() => ({
        frame: messages.scene.frame,
        speed: messages.self.speed,
        order: messages.self.helm?.percent || 0,
        hint: document.querySelector('[data-helm=forecast]').textContent,
        hot: messages.self.boostTicks || 0,
      }))
      console.log(name, s)
      if (!folder) await snapshot('seconds-' + name)
      return s
    }
    const slide = async (from, to, steps) => {
      const move = (n, steps = 1) =>
        p.mouse.move(slider.x + 2 + ((slider.width - 4) * n) / 100, slider.y + slider.height / 2, { steps })
      await move(from)
      await p.mouse.down()
      await move(to, steps)
      let point = to
      for (let i = 0; i < 4; i++) {
        const reached = Number(await p.locator('#drive-slider').inputValue())
        if (reached === to) break
        point += to - reached
        await move(point)
      }
      assert.equal(await p.locator('#drive-slider').inputValue(), String(to))
    }
    async function fly(mark) {
      mark('试调推力 · 松开滑杆才下达指令')
      await pause(640)
      await slide(0, 100, 94)
      await pause(670)
      const start = await read('preview')
      assert.equal(start.speed, 0)
      assert.match(start.hint, /1736/)
      await clickAfterRelease()
      await wait(() => messages.self.action === 'cruise')
      mark('静止起步 · 蓝色实速跟随预报')
      await wait(() => messages.self.speed > 1050)
      await read('rise')
      await wait(() => messages.self.speed >= 1736)
      await read('cruise')
      mark('收至四分之一 · 预览降速')
      await slide(100, 25, 59)
      await pause(970)
      const held = await read('lower')
      assert.equal(held.order, 100)
      await p.mouse.up()
      await clear()
      await wait(() => messages.self.speed < 850)
      await read('settle')
      await pause(1190)
      mark('反推 · 实速先降再升')
      await click('[data-aim="reverse"]')
      await clear()
      await pause(470)
      await read('flip')
      await wait(() => messages.self.helm.motion[0] < -100000)
      await pause(1260)
      await click('[data-thrust="100"]')
      await clear()
      await pause(1110)
      mark('增压 · 峰值和余速')
      await key('3')
      await wait(() => messages.self.boostTicks > 0 && messages.self.boostTicks < 20)
      await read('hot')
      await wait(() => !messages.self.boost && messages.self.speed > 2400)
      await read('tail')
      await pause(1820)
      mark('切断推力 · 看滑行余程')
      await key('Space')
      await wait(() => messages.self.action === 'idle')
      await pause(760)
      const drift = await read('glide')
      assert.ok(drift.speed > 500 && drift.order === 0)
      await pause(3650)
      await read('coast')
      await pause(1880)
    }
    async function clickAfterRelease() {
      await p.mouse.up()
      await click('[data-forecast]')
      await clear()
    }
    if (folder) await record(p, resolve(folder), fly)
    else await fly(console.log)
    assert.deepEqual(errors, [])
    console.log('PASS uncommitted throttle, powered reversal, overspeed, and the unpowered tail')
  },
  { states: [{ X: 13, Y: -52, Z: 32, Face: [4000, 350] }], prepare },
)
if (folder) {
  const raw = resolve(folder, 'raw.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/helm-forecast.mp4', '星潮 · 预见六秒后的航速')
}
