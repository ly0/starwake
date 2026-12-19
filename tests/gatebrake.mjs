import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
import { jumpRange } from '../web/fastest.js'
import assert from 'node:assert/strict'
const depart = gateKey(0, 16)
const states = [{ Sector: 0, Orbit: gateWay(0, 16), X: -3.12, Y: 4.16 }]

await game(
  async (pilot) => {
    const { p, wait, click, snapshot, close, action } = await pilot(1500, 925, 0)
    const key = (k) => p.keyboard.press(k)
    const card = p.locator('.arrival-card')
    const slip = p.locator('.arrival-card aside')
    const image = p.locator('#world[data-projection]')
    await click('#rows [data-select="' + depart + '"]')
    await image.waitFor()
    assert.equal(await slip.isVisible(), false)
    await key('d')
    await wait(() => document.querySelector('#world').dataset.coupling)
    await slip.waitFor()
    assert.match(await slip.innerText(), /通行线 2.5 km/)
    await wait(() => messages.self.speed >= 300)
    await snapshot('relay-brake')
    await key('Control+Space')
    await wait(() => messages.self.action === 'idle' && !document.querySelector('#world').dataset.coupling)
    assert.equal(await slip.isVisible(), false)
    const distance = () =>
      p.evaluate((g) => {
        const items = messages.scene.entities,
          me = items.find((e) => e.id === messages.self.id),
          gate = items.find((e) => e.id === g)
        return Math.hypot(gate.x - me.x, gate.y - me.y, (gate.z || 0) - (me.z || 0))-gate.rimM/1000
      }, depart)
    // Cancelling the jump cuts thrust. The hull continues towards the
    // gate by tau * v before coming to rest, even with the HUD hidden.
    const cut = await p.evaluate((g) => {
      const { self, scene, brief } = messages
      const me = scene.entities.find((e) => e.id === self.id),
        gate = scene.entities.find((e) => e.id === g)
      const km = Math.hypot(gate.x - me.x, gate.y - me.y, (gate.z || 0) - (me.z || 0))-gate.rimM/1000
      const { mass, inertia } = brief.stats.drive
      return { km, v: self.speed, tau: (mass * inertia) / 1e6 }
    }, depart)
    assert(cut.v > 0 && cut.km > jumpRange)
    await wait(() => messages.self.action === 'idle' && messages.self.speed === 0, null, 22500)
    const stopped = await distance()
    const coast = (cut.v * cut.tau) / 1000
    console.log('gate coast', cut, stopped, coast)
    // Two public 10 m cells plus velocity rounding and the 0.5 m/s cutoff.
    assert(Math.abs(cut.km - stopped - coast) < 0.024)
    assert.ok(stopped > jumpRange && stopped < cut.km)
    await click('[data-page=settings]')
    await action('saver')
    await close()
    await image.waitFor({ state: 'detached' })
    assert.equal(await card.isVisible(), false)
    await snapshot('relay-quiet')
    await click('[data-page=settings]')
    await action('saver')
    await close()
    await image.waitFor()
    await card.waitFor()
    await snapshot('relay-stopped')
    assert.equal(await distance(), stopped)
    await p.emulateMedia({ reducedMotion: 'reduce' })
    await key('d')
    await wait(() => messages.self.action === 'jump')
    await p.waitForTimeout(205)
    assert.equal(await p.locator('#world').getAttribute('data-coupling'), null)
    await wait(() => messages.scene.sector.id === 16)
    await p.locator('.arrival-card[data-subject=arrived]').waitFor()
    assert.equal(await p.locator('#world').getAttribute('data-passage'), null)
    await p.reload()
    await wait(() => messages.self && messages.scene?.sector.id === 16)
    await p.locator('.arrival-card[data-subject=arrived]').waitFor()
    assert.equal(await image.count(), 0)
    await p.waitForTimeout(450)
    await snapshot('relay-rejoin')
    await click('#rows [data-select="' + gateKey(16, 0) + '"]')
    await image.waitFor()
    assert.equal(await image.getAttribute('data-projection'), 'b10')
    assert.match(await card.innerText(), /11\.55 AU/)
    assert.ok(await p.evaluate(() => messages.scene.reception?.[messages.self.id] > 0))
    console.log(
      'PASS stop at',
      stopped,
      'km, no forced jump, battery saver, reduced motion, rejoin and choose return without loss of protection',
    )
  },
  { states },
)
