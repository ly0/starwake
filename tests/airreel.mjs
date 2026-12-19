// Real time and ordinary browser gestures on an isolated, unseeded pilot.
// The recording stream is the running client's own viewport and audio bus.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { record, prepare, encodeMemory, chapters } from './capture.mjs'
import { resolve } from 'node:path'
const folder = process.env.SW_AIR_FILM,
  buffers = []
await game(
  async (pilot, errors) => {
    const { p, click, wait, close, action, snapshot } = await pilot(1760, 1000)
    const pause = (ms) => p.waitForTimeout(ms)
    const clear = () => p.mouse.move(1670, 942)
    const shot = async (tag, ms = 0) => {
      await clear()
      if (ms) await pause(ms)
      await snapshot('airwaves-' + tag)
      console.log(
        'scene',
        tag,
        JSON.stringify(
          await p.evaluate(() => {
            const m = messages.self,
              c = messages.brief.career
            return {
              chapter: c.chapter,
              action: m.action,
              speed: m.speed,
              hull: m.class,
              cargo: m.cargo,
              credits: m.credits,
              achieved: c.achieved,
              readout: document.querySelector('#air-live .air-plot')?.innerText,
            }
          }),
        ),
      )
    }
    const key = (k) => p.keyboard.press(k)
    const use = async (label, q = '#air-live [data-air="0"]') => {
      await wait(
        ([selector, text]) => document.querySelector(selector)?.textContent.includes(text),
        [q, label],
        35000,
      )
      await click(q)
      await clear()
    }
    const claim = async (n) => {
      await wait(
        (k) =>
          messages.brief.career.chapter === k - 1 && document.querySelector('#air-live').dataset.stage === 'ready',
        n,
        42000,
      )
      await shot('signed' + n, 660)
      await pause(825)
      await use('领取')
      await wait((k) => messages.brief.career.chapter === k, n)
      await pause(910)
    }
    async function film(mark) {
      mark('林遥 · 接通随航')
      await shot('bridge', 1060)
      await click('#air-call')
      await shot('connection', 1730)
      await click('#air-live .air-id')
      await shot('letter', 1930)
      await pause(910)
      await close()
      await pause(970)
      mark('星砂 · 收油后再加速')
      await use('采集')
      await wait(() => messages.self.speed > 1150)
      await shot('sweep', 940)
      await key('Space')
      await wait(() => messages.self.action === 'idle' && messages.self.speed > 0)
      await shot('drift', 620)
      await pause(1370)
      await use('采集')
      await wait(() => messages.self.cargo >= 5, null, 25000)
      await shot('harvest', 700)
      await claim(1)
      mark('霍衍 · 归航灯')
      await shot('approach', 740)
      await use('停靠')
      await wait(() => messages.self.action === 'dock')
      await shot('berth', 1250)
      await wait(() => messages.self.docked, null, 45000)
      await claim(2)
      mark('船坞 · 第一炉折光玻璃')
      await shot('glass', 940)
      await use('玻璃蓝图')
      await shot('recipe', 2110)
      await action('produce')
      await wait(() => messages.brief.career.jobs?.length === 1)
      await pause(780)
      await close()
      await shot('glow', 1750)
      await pause(1490)
      await use('生产队列')
      await shot('queue', 1800)
      await wait(() => messages.brief.career.jobs?.[0]?.ready, null, 23000)
      await shot('ready', 890)
      await action('collect')
      await wait(() => messages.brief.career.items[6] === 5)
      await pause(752)
      await close()
      await claim(3)
      mark('萨伊 · 第七个波峰')
      await shot('leave', 1150)
      await use('离港')
      await wait(() => !messages.self.docked)
      await shot('probe', 1310)
      await use('发射探针')
      await wait(() => messages.self.sectorScan)
      await shot('scan', 2280)
      await wait(() => messages.scene.entities.filter((e) => e.kind === 'echo').length === 2)
      await claim(4)
      mark('回波 · 沉睡的邮筒')
      await shot('address', 825)
      await use('接近解码')
      await key('3')
      await shot('burn', 2550)
      await wait(() => messages.self.signal, null, 50000)
      await shot('cipher', 1960)
      for (let n = 0; n < 3; n++) {
        await wait(
          (i) =>
            (messages.self.sync || 0) === i &&
            document.querySelector('.tones button')?.dataset.index === String(i),
          n,
        )
        const j = await p.evaluate(() => {
          const ref = document.querySelector('.wave polyline').getAttribute('points')
          return [...document.querySelectorAll('.tones polyline')].findIndex(
            (e) => e.getAttribute('points') === ref,
          )
        })
        assert.ok(j >= 0)
        await pause(750)
        await p.locator('.tones button').nth(j).click()
        await clear()
      }
      await wait(() => messages.brief.career.items[5] >= 1 && messages.self.action === 'idle')
      await claim(5)
      assert.equal(await p.evaluate(() => messages.self.credits), 46670)
      await shot('response', 820)
      await pause(1240)
      console.log('PASS guided continuous unseeded 1-5, 28500 to 46670, three reference waveforms')
      assert.deepEqual(errors, [])
    }
    await pause(1600)
    await clear()
    if (folder) await record(p, resolve(folder), film, buffers)
    else await film(console.log)
  },
  { prepare },
)
if (folder) {
  const raw = resolve(folder, 'flight.mp4')
  await encodeMemory(folder, raw, buffers)
  chapters(folder, raw, 'docs/airwaves.mp4', '星潮 · 随航的第一天')
}
