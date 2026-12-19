// Follow the actual server trajectory from the navigation display through
// a close, broadside view. No replacement clock, camera or lighting.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const folder = process.env.SW_SCATTER_FILM
await game(
  async (pilot, errors) => {
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const key = (k) => p.keyboard.press(k)
    const rest = (ms) => p.waitForTimeout(ms)
    const clear = () => p.mouse.move(1430, 939)
    const pan = async (x, y, steps) => {
      await p.mouse.move(910, 540)
      await p.mouse.down()
      await p.mouse.move(910 + x, 540 + y, { steps })
      await p.mouse.up()
      await clear()
    }
    const sample = async (name) => {
      const value = await p.evaluate(() => {
        const m = messages.self
        return [
          messages.scene.frame,
          m.action,
          m.speed,
          m.helm?.percent || 0,
          m.helm?.motion || [0, 0, 0],
          !!document.querySelector('#world').dataset.grains,
        ]
      })
      console.log(name, ...value)
      if (!folder) await snapshot('grain-' + name)
      return value
    }
    await rest(1270)
    await key('Alt+a')
    await clear()
    await rest(770)
    const show = async (mark) => {
      mark('静止出发 · 推力和实速')
      await rest(1050)
      await click('[data-thrust="100"]')
      await clear()
      await wait(() => messages.self.speed >= 1180)
      await sample('rise')
      await rest(680)
      await key('Alt+a')
      await key('h')
      await rest(1040)
      mark('横向观察 · 近场微尘')
      await pan(300, -50, 82)
      await rest(1630)
      const cruise = await sample('broadside')
      assert.ok(cruise[2] > 1540 && cruise[4][0] > 0 && cruise[5])
      await rest(1160)
      await key('h')
      await key('Alt+a')
      await rest(1080)
      mark('反推 · 前滑到换向')
      await click('[data-aim="reverse"]')
      await clear()
      await key('Alt+a')
      await key('h')
      await rest(440)
      await sample('brake')
      await wait(() => messages.self.helm?.motion?.[0] < 0)
      await sample('reversal')
      await rest(2320)
      const astern = await sample('astern')
      assert.ok(astern[2] > 900 && astern[5])
      await rest(1440)
      mark('增压 · 侧向掠过')
      await key('h')
      await key('3')
      await clear()
      await wait(() => messages.self.speed > 2300)
      await sample('boost')
      await key('h')
      await pan(-164, 71, 81)
      await rest(1480)
      await sample('dark')
      mark('断推 · 喷流熄灭后继续滑行')
      await key('h')
      await key('Space')
      await wait(() => messages.self.action === 'idle')
      await rest(610)
      const coast = await sample('coast')
      assert.ok(coast[2] > 1000 && !coast[3] && coast[5])
      await key('Alt+a')
      await clear()
      await rest(2350)
      await sample('runout')
      await wait(() => messages.self.speed < 160)
      await key('Alt+a')
      await rest(1040)
      await sample('crawl')
      await wait(() => messages.self.speed < 16)
      await wait(() => !document.querySelector('#world').hasAttribute('data-grains'))
      mark('低速 · 微尘淡出')
      await sample('gone')
      await rest(1690)
    }
    if (folder) await record(p, resolve(folder), show)
    else await show(console.log)
    assert.deepEqual(errors, [])
    console.log('PASS illuminated course, reversal, boost and coast against the live simulation')
  },
  { states: [{ X: 13, Y: -52, Z: 32, Face: [4000, 350] }], prepare },
)
if (folder) {
  const raw = resolve(folder, 'raw.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/helm-drift.mp4', '星潮 · 断推以后')
}
