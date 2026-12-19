import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
import { strict as assert } from 'node:assert'
const gate = gateKey(0, 16)
const reverse = gateKey(16, 0)
const base = { Sector: 0, Orbit: gateWay(0, 16), X: -3.12, Y: 4.16 }
const states = [
  base,
  { ...base, X: -6.6, Y: 8.8, Career: { chapter: 3, owned: 254, active: 7 } },
  { ...base, X: -6.6, Y: 8.8 },
  base,
]
await game(
  async (pilot) => {
    for (const [i, mode] of ['brake', 'large', 'quiet', 'tactical'].entries()) {
      const { p, wait, click, close, action, snapshot } = await pilot(
        i === 1 ? 390 : 1600,
        i === 1 ? 844 : 940,
        i,
      )
      const key = (k) => p.keyboard.press(k)
      const screen = p.locator('#world')
      const at = async (id) => wait((a) => messages.scene.sector.id === a, id, 18000)
      const passage = async () => screen.getAttribute('data-passage')
      const fix = async () =>
        p.evaluate(() => {
          const arr = messages.scene.entities,
            u = arr.find((e) => e.id === messages.self.id),
            g = arr.find((e) => e.kind === 'gate')
          const km = Math.hypot(g.x - u.x, g.y - u.y, (g.z || 0) - (u.z || 0))-g.rimM/1000
          const v = messages.self.speed
          const d = messages.brief.stats.drive
          return {
            km,
            v,
            tau: (d.mass * d.inertia) / 1e6,
            sector: messages.scene.sector.id,
            frame: messages.scene.frame,
          }
        })
      const distance = async () => (await fix()).km
      const choose = async (id) => click('#rows [data-select="' + id + '"]')
      if (i === 2) {
        await click('[data-page=settings]')
        await action('saver')
        await close()
      }
      if (i === 1) assert.equal(await p.evaluate(() => messages.self.class), 7)
      if (i === 1) {
        await p.setViewportSize({ width: 1370, height: 810 })
        await wait(() => document.querySelector('#rows button'))
      }
      await choose(gate)
      if (i !== 2) await wait(() => document.querySelector('#world').dataset.projection)
      if (i === 1) await p.setViewportSize({ width: 390, height: 844 })
      if (i === 3) await key('t')
      await key('d')
      if (i === 0) {
        await wait(() => document.querySelector('#world').dataset.sheath)
        await key('Control+Space')
        await wait(() => messages.self.action === 'idle' && !document.querySelector('#world').dataset.sheath)
        const cut = await fix()
        assert(cut.km > 2.5 && cut.km < 5 && cut.v > 0)
        await snapshot('path-coast')
        await wait(() => messages.self.action === 'idle' && messages.self.speed === 0, null, 22500)
        const rest = await fix()
        const expected = (cut.v * cut.tau) / 1000
        console.log('cancel gate', cut, rest, expected)
        // Cancelling the session does not cancel momentum. Even if the
        // hull drifts inside the gate, a second command is required.
        assert.equal(rest.sector, 0)
        assert(rest.km < cut.km && rest.frame > cut.frame)
        assert.ok(Math.abs(cut.km - rest.km - expected) < 0.024)
        assert.equal(await passage(), null)
        await snapshot('path-stop')
        await p.waitForTimeout(355)
        assert.equal(await distance(), rest.km)
        assert.equal(await passage(), null)
        await key('d')
      }
      await at(16)
      await p.waitForTimeout(88)
      if (i === 2 || i === 3) {
        assert.equal(await passage(), null)
        await click('[data-channel=log]')
        assert.match(await p.locator('.jump-receipt').innerText(), /门址间 0\.894041 光年/)
        await snapshot('path-' + mode)
        await p.close()
        console.log('PASS suppressed', mode)
        continue
      }
      await wait(() => document.querySelector('#world').dataset.passage)
      const first = await distance()
      assert(Math.abs(first - 12) <= Math.sqrt(3)*.005+1e-9)
      await snapshot('path-' + mode)
      if (i === 0) {
        await p.mouse.move(500, 290)
        await p.mouse.down()
        await p.mouse.move(796, 308, { steps: 11 })
        await p.mouse.up()
        await snapshot('path-turned')
        assert.equal(first, await distance())
        assert.equal(await passage(), '16/' + gateWay(16, 0))
        await choose(reverse)
        await key('d')
        await wait(() => messages.self.action === 'jump')
        await at(0)
        await wait(() => document.querySelector('#world').dataset.passage)
        assert.equal(await passage(), '0/' + gateWay(0, 16))
        assert(Math.abs((await distance()) - 12) <= Math.sqrt(3)*.005+1e-9)
        await snapshot('path-reverse')
        await key('t')
        await wait(() => document.body.classList.contains('tactical'))
        assert.equal(await passage(), null)
        await key('t')
        await p.waitForTimeout(270)
        assert.equal(await passage(), null)
        assert(await p.evaluate(() => messages.scene.reception?.[messages.self.id] > 0))
      } else {
        await p.waitForTimeout(1260)
        await snapshot('path-large-clear')
      }
      await p.close()
      console.log('PASS', mode, first)
    }
  },
  { states },
)
