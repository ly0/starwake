// One continuous take. The camera belongs to the first pilot. The
// pilot under observation flies a different hull on a second socket.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const folder = process.env.SW_WAKE_FILM
const states = [
  { X: 10, Y: -8, Z: 6, Face: [7100, 550] },
  { X: 10.86, Y: -7.44, Z: 6.25, Face: [8900, 550], Career: { owned: 254, active: 6 } },
]
await game(
  async (pilot, errors, companion) => {
    const b = await companion(1)
    const id = b.self.id
    assert.equal(b.self.class, 6)
    const { p, click, wait, snapshot } = await pilot(1920, 1080, 0)
    const row = '#rows [data-select="' + id + '"]'
    const key = (k) => p.keyboard.press(k)
    const pause = (ms) => p.waitForTimeout(ms)
    const clear = () => p.mouse.move(1400, 964)
    const mode = async (id) => {
      await click('#rate-select')
      await pause(920)
      await click('[data-rate="' + id + '"]')
      await clear()
    }
    const shoot = async (name) => {
      console.log(
        name,
        b.scene.frame,
        b.self.action,
        b.self.speed,
        await p.locator(row + ' .velocity').innerText(),
      )
      if (!folder) await snapshot('overwatch-' + name)
    }
    const send = (n, x, y, z) => b.send('cruise', { mode: 'along', value: n, origin: 1, x, y, z })
    const fly = async (mark) => {
      mark('岚港上空 · 巡光者与琉璃塔')
      await pause(1820)
      await key('h')
      await mode('driveSpeed')
      await shoot('near')
      mark('琉璃塔 · 低速离队')
      send(1, 1, 0, 0)
      await pause(3460)
      await shoot('slow')
      await mode('speedChange')
      mark('全推力 · 拉开距离')
      send(100, 1, 0, 0)
      await pause(2430)
      await shoot('open')
      await key('v')
      await pause(2950)
      await shoot('ahead')
      mark('收油 · 惯性滑行')
      b.send('stop')
      await pause(1860)
      assert(b.self.speed > 470)
      await shoot('coast')
      await pause(2490)
      await mode('driveSpeed')
      mark('反推 · 先减速再掉头')
      send(100, -1, 0, 0)
      await pause(480)
      await shoot('brake')
      await pause(1690)
      await key('h')
      await pause(3300)
      await shoot('astern')
      await key('h')
      await mode('speedChange')
      mark('脉冲增压 · 侧向爬升')
      send(86, -0.6, 0, 0.8)
      b.send('boost')
      await pause(1380)
      assert(b.self.boost > 0)
      await shoot('pulse')
      await p.mouse.move(838, 475)
      await p.mouse.down()
      await p.mouse.move(1204, 605, { steps: 72 })
      await p.mouse.up()
      await clear()
      await pause(2430)
      await shoot('port')
      await pause(1250)
      mark('脉冲结束 · 双舰同框')
      b.send('stop')
      await key('Shift+v')
      await pause(3200)
      await mode('driveSpeed')
      await pause(1670)
      await shoot('end')
      await key('v')
      await pause(2580)
      await key('h')
      await pause(3260)
      await shoot('last')
      assert.deepEqual(errors, [])
    }
    await click(row)
    await key('Shift+v')
    await wait(() => document.querySelector('#world').dataset.wingEye)
    await clear()
    await pause(1450)
    await key('h')
    await pause(1150)
    if (folder) await record(p, resolve(folder), fly)
    else await fly((label) => console.log(label))
  },
  { states, prepare },
)
if (folder) {
  const raw = resolve(folder, 'raw.mp4')
  encode(folder, raw, true)
  chapters(folder, raw, 'docs/helm-wake.mp4', '星潮 · 在另一艘船上观察惯性飞行')
}
