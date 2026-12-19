// Two passes on one uninterrupted server. The second pair is watched
// through V from a third pilot's cockpit. No artificial camera or clock.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { game } from './harness.mjs'
import { prepare, record, encodeMemory, chapters } from './capture.mjs'
import { markerAngle } from '../web/flightdial.js'
const folder = process.env.SW_KEEL_FILM
const buffers = []
const ids = ['u0000000000009231', 'u0000000000009232', 'u0000000000009233', 'u0000000000009234']
const states = [
  { X: 10, Y: 35, Z: 13, Face: [9000, 0] },
  { X: 21.52, Y: 35.062, Z: 13.054, Face: [27000, 0], Career: { active: 0, devices: 1 << 5, installed: [[5]] } },
  { X: 10, Y: 39.1, Z: 13, Face: [9000, 0], Career: { active: 6, owned: 254 } },
  { X: 22, Y: 39.224, Z: 13.073, Face: [27000, 0], Career: { active: 1, owned: 254 } },
]
const watch = process.argv.includes('--watch')
const reduced = process.argv.includes('--reduced')
const setup = async (p) => {
  if (reduced) await p.emulateMedia({ reducedMotion: 'reduce' })
  if (folder) await prepare(p)
  await p.addInitScript(() => {
    window.contacts = []
    window.rims = 0
    window.testOnSnapshot = (q) => {
      if (!q?.skims?.length || q.frame === contacts.at(-1)?.frame) return
      const who = window.messages.self
      contacts.push({
        frame: q.frame,
        shared: q.skims,
        mine: who?.helm?.keel || null,
        at: performance.now(),
        speed: who?.speed,
      })
    }
    function observe() {
      const shells = +document.querySelector('#world')?.dataset.keelShells || 0
      window.rims = Math.max(window.rims, shells)
      requestAnimationFrame(observe)
    }
    requestAnimationFrame(observe)
  })
}
await game(
  async (pilot, errors, companion) => {
    const b = await companion(1),
      c = await companion(2),
      d = await companion(3)
    assert.equal(c.self.class, 6)
    assert.equal(d.self.class, 1)
    const { p, wait, click, snapshot } = await pilot(1760, 1000, 0)
    const pause = (ms) => p.waitForTimeout(ms)
    const key = (k) => p.keyboard.press(k)
    const clear = () => p.mouse.move(1421, 870)
    const shot = async (name, ms = 0) => {
      await clear()
      if (ms) await pause(ms)
      await snapshot('keel-' + name)
      console.log(
        name,
        ...(await p.evaluate(() => [
          messages.scene.frame,
          messages.self.action,
          messages.self.speed,
          document.querySelector('#world').dataset.keelShells,
          contacts.length,
          Math.round(performance.now() - (contacts.at(-1)?.at || 0)),
        ])),
      )
    }
    const row = (i) => `#rows [data-select="${ids[i]}"]`
    const power = (seat, pct, dir) =>
      seat.send('cruise', { mode: 'along', origin: 1, value: pct, x: dir, y: 0, z: 0 })
    const between = async (i, km) =>
      wait(
        ([a, b, max]) => {
          const ents = messages.scene.entities
          return ents.find((e) => e.id === b).x - ents.find((e) => e.id === a).x < max
        },
        [ids[i], ids[i + 1], km],
        17000,
      )
    const rim = async () => {
      if (reduced) await pause(280)
      else await wait(() => Number(document.querySelector('#world').dataset.keelShells) === 2, null, 3600)
    }
    async function first(mark) {
      mark('曙光高轨 · 两艘巡光者')
      await click(row(1))
      await shot('pair', 1380)
      await key('Alt+r')
      await click('[data-path=current]')
      await pause(1020)
      await click('[data-pass=pair]')
      await wait(() => document.querySelector('#world').dataset.wing === 'true')
      await shot('lineup', 1770)
      mark('交会预报 · 84% 与 49% 推力')
      const r = await p.locator('.speed').boundingBox()
      const a = ((markerAngle(84) - 90) * Math.PI) / 180
      await p.mouse.click(
        r.x + r.width * (0.5 + (Math.cos(a) * 66) / 160),
        r.y + r.height * (0.5 + (Math.sin(a) * 66) / 160),
      )
      await wait(() => messages.self.action === 'cruise')
      power(b, 49, -1)
      await clear()
      await wait(() => document.querySelector('[data-path=current].close-pass'))
      await shot('approach', 420)
      await between(0, 4.65)
      await shot('predicted')
      await between(0, 2.35)
      mark('提前断推 · 接触与偏转')
      b.send('stop')
      await key('Space')
      await wait(() => messages.self.action === 'idle' && messages.self.speed > 200)
      await shot('coast', 220)
      await wait(() => contacts.length === 1 && !document.querySelector('#keel-readout').hidden, null, 6600)
      await rim()
      await shot('moment', 35)
      await shot('separate', 615)
      await shot('part', 1670)
      await wait(() => document.querySelector('#keel-readout').hidden)
      mark('航行日志 · 瞬间读数与余速')
      await click('[data-channel=log]')
      const body = await p.locator('#messages').innerText()
      assert.match(body, /松弦交会.*偏转.*1,200 t/)
      await shot('record', 1120)
      await pause(1620)
      await click('#pass-back')
      await key('Shift+v')
      await pause(1570)
      await shot('departure')
      await pause(950)
    }
    async function film(mark) {
      if (!watch) await first(mark)
      mark('切换观察 · 琉璃塔与雨燕')
      await click(row(2))
      await pause(760)
      await key('v')
      await shot('tower', 2010)
      await key('h')
      await shot('heavy', 910)
      power(c, 42, 1)
      power(d, 41, -1)
      await pause(1470)
      await shot('astern')
      // Swing broadside by dragging empty space just as in a normal flight.
      await p.mouse.move(899, 460)
      await p.mouse.down()
      await p.mouse.move(658, 413, { steps: 83 })
      await p.mouse.up()
      await clear()
      await between(2, 7.2)
      await shot('gather')
      await between(2, 4.2)
      mark('旁观视角 · 惯性滑行与分离')
      await between(2, 2.14)
      c.send('stop')
      d.send('stop')
      await shot('glide', 370)
      await wait((count) => contacts.length === count, watch ? 1 : 2, 5900)
      await rim()
      await shot('outside', 56)
      await shot('release', 490)
      await pause(1580)
      await key('h')
      await shot('readings', 1650)
      const q = await p.evaluate(() => ({
        events: contacts,
        rims,
        hidden: document.querySelector('#keel-readout').hidden,
        shield: messages.self.shield,
        hull: messages.self.hull,
      }))
      console.log('contacts', JSON.stringify(q))
      assert(q.hidden)
      assert.equal(q.shield, 100)
      assert.equal(q.hull, 100)
      assert.equal(q.rims, reduced ? 0 : 2)
      const last = q.events.at(-1)
      assert.deepEqual(
        last.shared.map((e) => [e.a, e.b]),
        [[ids[2], ids[3]]],
      )
      assert.deepEqual(Object.keys(last.shared[0]).sort(), ['a', 'axis', 'b', 'point', 'power'])
      assert.equal(last.mine, null)
      assert.equal(q.events.length, watch ? 1 : 2)
      if (!watch) assert.equal(q.events[0].mine?.mass, 1200000)
      assert.deepEqual(errors, [])
      await pause(1230)
      console.log('PASS observer no private figures', reduced ? 'reduced' : 'full')
    }
    try {
      await clear()
      await pause(1300)
      if (folder) await record(p, resolve(folder), film, buffers)
      else await film(console.log)
    } catch (e) {
      await shot('failure')
      console.log(
        await p.evaluate(() => [
          contacts,
          rims,
          messages.self.action,
          document.querySelector('#messages').innerText.slice(-360),
        ]),
        errors.slice(0, 4),
      )
      throw e
    } finally {
      b.close()
      c.close()
      d.close()
    }
  },
  { states, prepare: setup, pilotIds: ids, pilotNames: ['青岚', '松弦', '苍羽', '望汐'] },
)
if (folder) {
  const raw = resolve(folder, 'flight.mp4')
  await encodeMemory(folder, raw, buffers)
  chapters(folder, raw, 'docs/keel.mp4', '星潮 · 交会后')
}
