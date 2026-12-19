// Live flight recording with the production HUD and in-game audio.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
const film = process.env.SW_DRIVE_FILM
if (!film) throw Error('Set SW_DRIVE_FILM to a temporary capture directory')
await game(
  async (pilot, errors) => {
    const { p, wait, click, open, close } = await pilot(1920, 1080, 0)
    await wait(() => messages.brief?.stats?.drive && !document.querySelector('#drive-tab').hidden)
    await p.waitForTimeout(2400)
    await p.mouse.move(960, 996)
    const key = (key) => p.keyboard.press(key)
    const out = () => p.mouse.move(1250, 902)
    const order = async (n) => {
      await click('[data-thrust="' + n + '"]')
      await out()
      await wait((n) => messages.self.action === 'cruise' && messages.self.target === String(n), n)
    }
    const speed = async (name) => {
      const r = await p.evaluate(() => [
        messages.scene.frame,
        messages.self.action,
        messages.self.speed,
        document.querySelector('#motion').innerText,
      ])
      console.log(name, ...r)
      return r[2]
    }
    await record(p, resolve(film), async (mark) => {
      mark('岚港 · 巡光者')
      await p.waitForTimeout(900)
      await key('Alt+a')
      await p.waitForTimeout(1020)
      mark('全推力起步 · 1,800 m/s')
      await order(100)
      await wait(() => messages.self.speed >= 1350)
      assert((await speed('75%')) < 1650)
      await p.waitForTimeout(3260)
      mark('减到半速')
      await order(50)
      await wait(() => messages.self.speed < 1060)
      await p.waitForTimeout(650)
      mark('反向推进 · 速度先降后升')
      await click('[data-aim="reverse"]')
      await out()
      await wait(() => messages.self.speed < 390)
      await speed('turn')
      await wait(() => messages.self.speed > 810)
      mark('增压六秒')
      await order(100)
      await key('3')
      await wait(() => messages.self.boostTicks && messages.self.speed >= 3100)
      await speed('pulse')
      await wait(() => !messages.self.boost && messages.self.speed >= 2850)
      await p.waitForTimeout(1220)
      mark('切断推力 · 惯性滑行')
      await key('Space')
      await wait(() => messages.self.action === 'idle' && messages.self.speed > 1500)
      await speed('stop')
      await wait(() => messages.self.speed < 125)
      await p.waitForTimeout(1250)
      await key('Escape')
      await p.waitForTimeout(400)
      mark('船坞模拟 · 惯性调节鳍')
      await open('ship')
      await p.locator('.paneTabs [data-tab=fitting]').click()
      await p.locator('.yard .shelf-item').nth(16).click()
      await out()
      await wait(() => document.querySelector('.drive-profile')?.dataset.threshold === '2.2')
      await p.waitForTimeout(2880)
      mark('分段装甲 · 相同极速，不同手感')
      await p.locator('.yard .shelf-item').nth(4).click()
      await out()
      await wait(() => document.querySelector('.drive-profile')?.dataset.threshold === '3.4')
      await p.waitForTimeout(2830)
      await close()
      await p.waitForTimeout(1220)
      assert.deepEqual(errors, [])
    })
  },
  { states: [{}], gpu: true, prepare },
)
const master = resolve(film, 'raw.mp4')
encode(film, master, true)
chapters(film, master, 'docs/drive.mp4', '星潮 · 巡光者的推力与惯性')
