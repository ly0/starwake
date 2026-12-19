// One real flight. All camera changes and orders use visible controls.
// The local server owns the encounter, motion, energy and final settlement.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encodeMemory, chapters } from './capture.mjs'

const folder = process.env.SW_ABYSS_FILM
const frames = []
const states = [
  {
    X: 18 + Math.sin(3.55) * 3 + 10.72,
    Y: -30 + Math.cos(3.55) * 3 - 15.67,
    Z: 5.74,
    Level: 8,
    Face: [13230, 2350],
    Career: { active: 3, owned: 8 },
  },
]
await game(
  async (pilot, errors) => {
    const { p, wait, open, tab, click, action, snapshot } = await pilot(1760, 1000, 0)
    const key = (k) => p.keyboard.press(k),
      pause = (t) => p.waitForTimeout(t)
    const clear = () => p.mouse.move(1393, 837)
    const shot = async (name, ms = 0) => {
      if (ms) await pause(ms)
      await snapshot('abyss-' + name)
      console.log(
        name,
        ...(await p.evaluate(() => {
          const m = messages.self,
            r = messages.scene.rift
          return [
            messages.scene.frame,
            m.action,
            m.speed,
            m.credits,
            m.shield,
            m.hull,
            m.energy,
            r?.pulse || 0,
            document.querySelector('#world').dataset.rift,
          ]
        })),
      )
    }
    const drag = async (x, y, ms) => {
      const a = 745,
        b = 448
      await p.mouse.move(a, b)
      await p.mouse.down()
      const base = Date.now()
      for (;;) {
        const f = Math.min(1, (Date.now() - base) / ms),
          v = f * f * (3 - 2 * f)
        await p.mouse.move(a + x * v, b + y * v)
        if (f === 1) break
        await pause(9)
      }
      await p.mouse.up()
      await clear()
    }
    const wave = (n) =>
      wait((n) => messages.scene.rift?.wave === n && document.querySelector('.echo-vessel'), n, 22000)
    const unit = async (extra = '') => {
      const item = p.locator('.echo-vessel' + extra).first()
      await item.waitFor({ state: 'visible' })
      const id = await item.getAttribute('data-rift-contact')
      await item.click()
      await clear()
      await wait((id) => document.querySelector('.echo-vessel[aria-pressed=true]')?.dataset.riftContact === id, id)
      return id
    }
    const engage = async (id, name = '') => {
      await key('1')
      await wait((id) => messages.self.fire === id || messages.self.target === id, id)
      const start = Date.now()
      let repaired = 0
      if (name) await shot(name, 650)
      while (Date.now() - start < 36000) {
        const [stillHere, shield, , energy, docked] = await p.evaluate((id) => {
          const m = messages.self
          return [messages.scene.entities.some((e) => e.id === id), m.shield, m.hull, m.energy, m.docked]
        }, id)
        assert(!docked)
        if (!stillHere) return
        if (shield < 91 && energy >= 48 && Date.now() - repaired > 1900) {
          repaired = Date.now()
          await key('4')
        }
        await pause(130)
      }
      throw Error('lost contact ' + id)
    }
    const run = async (mark) => {
      mark('失联观测站 · 离轨残环')
      await shot('signal', 780)
      await key('v')
      await pause(520)
      await key('Control+F9')
      await shot('array', 1010)
      await drag(383, -38, 2600)
      await shot('array-west', 490)
      await key('Control+F9')
      await key('v')
      await pause(710)
      mark('试算 · 从静止到全速')
      await open('scan')
      await tab('rift')
      await clear()
      await shot('study', 1450)
      await pause(1580)
      await action('launch')
      await clear()
      await wait(() => messages.self.action === 'breach')
      mark('进场 · 穿过经线环')
      await shot('approach', 1650)
      await key('Control+F9')
      await pause(1150)
      await shot('transit', 1060)
      await shot('eye', 1340)
      await wait(() => messages.scene.rift)
      await shot('wings', 570)
      await key('Control+F9')
      await shot('forming', 500)
      await wave(1)
      await shot('first', 480)
      await engage(await unit(), 'arrival')
      await engage(await unit())
      await wave(2)
      mark('相移 · 第二批来访者')
      const repair = await unit('.mender')
      await shot('group', 510)
      await key('v')
      await key('Control+F9')
      await shot('mender', 1720)
      await pause(620)
      await key('Control+F9')
      await key('v')
      await engage(repair)
      await engage(await unit())
      await wave(3)
      mark('门阙 · 寂海守望者')
      const warden = await unit()
      await key('v')
      await key('Control+F9')
      await shot('warden', 1490)
      await drag(-171, 35, 1130)
      await shot('tower', 320)
      await key('Control+F9')
      await key('v')
      await clear()
      await wait(() => document.querySelector('.echo-pulse.hot button'))
      await shot('pulse', 340)
      await key('3')
      await pause(240)
      await click('.echo-pulse [data-act=turnOut]')
      await clear()
      await wait(() => messages.self.action === 'cruise' && messages.self.boostTicks > 0, null, 2200)
      await shot('thrust', 240)
      mark('向外全速 · 穿越脉冲边界')
      await click('#rows [data-select="' + beacon + '"]')
      await key('v')
      await key('Control+F9')
      await p.mouse.move(881, 456)
      await p.mouse.wheel(0, 290)
      await clear()
      await shot('sphere', 1160)
      await wait(() => !messages.scene.rift?.pulse)
      await key('Space')
      await shot('nova', 390)
      await shot('quiet', 830)
      await key('Control+F9')
      await key('v')
      const back = await unit()
      assert.equal(back, warden)
      await engage(warden, 'return')
      await wait(() => !messages.scene.rift)
      await wait(() => messages.self.credits > 28500)
      await shot('resolution', 510)
      await key('Control+F9')
      await shot('departure', 1300)
      await pause(1290)
      assert.deepEqual(errors, [])
      console.log('PASS uninterrupted flight, wardens, first pulse and server reward')
    }
    await key('F6')
    await wait(() => document.querySelector('#world').dataset.rift === 'signal-0')
    const beacon = await p.evaluate(() => messages.scene.entities.find((e) => e.kind === 'breach').id)
    await click('#rows [data-select="' + beacon + '"]')
    await clear()
    await pause(1210)
    try {
      if (folder) await record(p, resolve(folder), run, frames)
      else await run(console.log)
    } catch (e) {
      console.log(errors.slice(0, 4))
      await shot('failed')
      throw e
    }
  },
  { states, pilotNames: ['洛川'], prepare: folder ? prepare : undefined },
)
if (folder) {
  const raw = resolve(folder, 'flight.mp4')
  await encodeMemory(folder, raw, frames)
  chapters(folder, raw, process.env.SW_ABYSS_RESULT || 'docs/abyss.mp4', '星潮 · 失联观测站')
}
