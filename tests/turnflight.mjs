// Two clients on the same apron. Nothing here moves a ship except
// normal flight controls. Capture only the first pilot's camera and audio.
import { game } from './harness.mjs'
import { prepare, record, encode, chapters } from './capture.mjs'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
const film = process.env.SW_TURN_FILM
const firm = Number(process.env.SW_TURN_HULL || 6)
const states = [
  { X: 0, Y: 0, Z: 0 },
  { X: -0.23, Y: 1.95, Z: 0.62, Career: { chapter: 3, owned: 254, active: firm } },
]
await game(
  async (pilot, errors) => {
    const b = await pilot(1160, 778, 1)
    const a = await pilot(1920, 1080, 0)
    const { p, click, wait, snapshot } = a
    const key = (k) => p.keyboard.press(k)
    const peer = await b.p.evaluate(() => messages.self.id)
    await wait((id) => messages.scene.entities.find((e) => e.id === id && e.face), peer)
    const step = async (ms, k, lower = 900) => {
      await p.mouse.move(17, 775)
      await p.waitForTimeout(film ? ms : Math.min(ms, lower))
      if (errors.length) throw Error(errors[0])
      if (k && !film) await snapshot('rudder-' + k)
    }
    const gate = async (u, to) => {
      await u.click('#tabs [data-filter=system]')
      await u.click('[data-directory="0"]')
      await u.click('#rows [data-address="' + to + '"]')
    }
    const held = (u) => u.wait(() => messages.self.action === 'standby' && messages.self.phase === 1)
    await gate(b, 16)
    await p.bringToFront()
    await key('h')
    await step(1800, undefined, 1690)
    const take = async (mark) => {
      mark('岚港 · 曙光 III')
      await step(2600, 'start')
      await key('h')
      await step(1600)
      await gate(a, 16)
      await step(2400, 'menu')
      mark('信风门 · 11.55 AU')
      await click('#commands [data-flyto=standby]')
      await step(1110, 'turn')
      await held(a)
      await step(2800, 'held', 1940)
      const seconds = await p.locator('#subject').innerText()
      const remaining = await p.evaluate(() => messages.self.alignment?.left)
      console.log('standby', remaining, seconds)
      assert.equal(remaining, 0)
      assert.ok(seconds.includes('18.8 s'))
      await click('#tabs [data-filter=all]')
      await click('#rows [data-select="' + peer + '"]')
      await key('Shift+v')
      await wait(() => document.querySelector('#world').dataset.wingEye)
      await step(2600, 'other', 2190)
      mark('在同一片空域待命')
      await key('h')
      await step(1700, 'parallel')
      await b.p.keyboard.press('Shift+w')
      await held(b)
      await step(3270, 'together', 1940)
      const dir = await p.evaluate(() =>
        messages.scene.entities
          .filter((e) => e.kind === 'player')
          .map((e) => [e.face, e.x, e.y, e.z || 0, e.action]),
      )
      console.log('turning', dir)
      assert.equal(dir.length, 2)
      assert.ok(dir.every(([f, x, y, z, v]) => v === 'standby' && f))
      await key('h')
      await step(2280, 'both')
      await key('Shift+v')
      await step(2160, 'back', 2040)
      await gate(a, 16)
      await step(1320)
      mark('离港 · 向第六行星折航')
      await click('#banner [data-act=commitFold]')
      await wait(() => messages.self.action === 'cross')
      assert.equal(await p.evaluate(() => (messages.self.inbound.ticks + 1) / 5), 18.8)
      await step(780, 'sweep')
      await wait(() => messages.self.phase > 0.53)
      await step(220, 'cruise')
      mark('曙光 VI · 信风门前')
      await wait(() => messages.self.action === 'idle' && messages.scene.sector.orbit === 34)
      await step(1820, 'approach', 1600)
      const gateGrid = await p.evaluate(() => messages.scene.entities.map((e) => e.kind))
      assert.ok(gateGrid.includes('gate') && !gateGrid.includes('station'))
      assert.equal(await b.p.evaluate(() => messages.self.action), 'standby')
      await key('Shift+v')
      await wait(() => document.querySelector('#world').dataset.pair)
      await step(3200, 'high', 2100)
      await key('h')
      await step(4300, 'end')
      console.log('PASS one leaves and one remains at the port')
    }
    if (film) await record(p, resolve(film), take)
    else await take(() => {})
  },
  { states, gpu: true, prepare: film ? prepare : undefined },
)
if (film) {
  const raw = resolve(film, 'composite.mp4')
  encode(film, raw, true)
  chapters(film, raw, 'docs/bow.mp4', '星潮 · 定向')
}
