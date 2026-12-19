import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'
import assert from 'node:assert/strict'
const flat = process.argv.includes('--flat'),
  small = process.argv.includes('--small')
const tag = small ? 'narrow' : flat ? 'flat' : 'helm'
const dot = (a, b) => a.reduce((q, v, k) => q + v * b[k], 0)
const vector = ([a, b]) => [Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), Math.sin(b)]
function error(raw, angle) {
  const ideal = raw.map((x) => (x * Math.PI) / 18000)
  return (Math.acos(Math.min(1, Math.max(-1, dot(vector(ideal), vector(angle))))) * 180) / Math.PI
}
await game(
  async (pilot, errors) => {
    const [a, b] = await Promise.all([
      pilot(small ? 390 : 1730, small ? 844 : 993, 0),
      pilot(small ? 365 : 1570, small ? 750 : 921, 1),
    ])
    const show = async (u) => {
      if (await u.p.locator('#overview.collapsed').count()) await u.click('[data-act=collapseList]')
    }
    const shot = async (u, k, ms = 200) => {
      await u.p.mouse.move(23, 52)
      await u.p.waitForTimeout(ms)
      if (errors.length) throw new Error(errors[0])
      await u.snapshot('helm-' + tag + '-' + k)
      const info = await u.p.evaluate(() => {
        const text = (q) => document.querySelector(q)?.innerText
        const overflow = Array.from(
          document.querySelectorAll('#commands button,.helm-turn,.helm-course b,.helm-course small'),
        )
          .map((x) => [x.innerText, x.scrollWidth - x.clientWidth])
          .filter((x) => x[1] > 1)
        return [text('#banner'), text('#subject'), overflow, text('#toasts')]
      })
      console.log(k, ...info)
      return info
    }
    const openGate = async (u, n) => {
      await show(u)
      await u.click('#tabs [data-filter=system]')
      await u.click('[data-directory="0"]')
      await u.click('#rows [data-address="' + n + '"]')
    }
    const ready = async (to = 34) => {
      await a.wait(
        (i) =>
          messages.self.action === 'standby' &&
          messages.self.target === 'way-' + i &&
          messages.self.phase === 1 &&
          document.querySelector('.helm-turn.is-ready'),
        to,
        7000,
      )
      const course = await a.p.evaluate(async () => {
        const { standbyData } = await import('/standby.js')
        const catalog = await (await fetch('/catalog.json')).json()
        const { self, scene } = messages
        const me = scene.entities.find((x) => x.id === self.id)
        return [me, standbyData({ catalog, self, me, scene, id: self.id }), self.energy]
      })
      console.log('course', ...course)
      assert.ok(course[1].turn < 0.008)
      return course
    }
    const key = (u, k) => u.p.keyboard.press(k)
    const eye = (u) =>
      u.p.evaluate(() => document.querySelector('#world').dataset.bearings?.split(' ').map(Number))
    const peer = await a.p.evaluate(() => messages.self.id)
    try {
      await b.wait((id) => messages.scene.entities.find((x) => x.id === id), peer)
      await show(b)
      await b.click('#tabs [data-filter=all]')
      await b.click('#rows [data-select="' + peer + '"]')
      if (!flat) await key(b, 'v')
      await openGate(a, 16)
      await a.click('#commands [data-flyto=standby]')
      await a.wait(() => messages.self.action === 'standby')
      const heldButton = await a.p.waitForSelector('.helm-turn [data-act=commitFold]')
      await shot(a, 'turn', 680)
      const [ship, nav, energy] = await ready()
      assert.ok(await heldButton.evaluate((e) => e.isConnected), 'lost pointer during turn')
      assert.equal(energy, 100)
      assert(Math.hypot(ship.x, ship.y, ship.z || 0) >= 2.19)
      assert(nav.vector.left === 0 && nav.vector.angle <= 5 && nav.speed >= 1350)
      assert.equal(nav.range, '11.55 AU')
      const answer = await shot(a, 'ready', 1280)
      assert.deepEqual(answer[2], [])
      // The complete acceleration and braking curve replaces the old
      // scheduled transit. Reserve one tick to commit an aligned flight.
      assert.equal(nav.seconds, 18.8)
      assert.ok(answer[1].includes(nav.seconds.toFixed(1) + ' s'))
      const witness = await b.p.evaluate((id) => messages.scene.entities.find((e) => e.id === id), peer)
      assert.deepEqual(witness.face, ship.face)
      const view = await shot(b, 'watch')
      assert.ok(view[1].includes('定向'))
      if (!flat) {
        const [q, r] = await Promise.all([eye(a), eye(b)])
        console.log('bow errors', q, r, error(ship.face, q), error(ship.face, r.slice(2)))
        assert.ok(error(ship.face, q) < 0.3 && error(ship.face, r.slice(2)) < 0.3)
      }
      await key(a, 'Space')
      await a.wait(() => messages.self.action === 'idle')
      await a.click('#rows [data-address="224"]')
      await key(a, 'Shift+w')
      const [second, far] = await ready(35)
      assert.notDeepEqual(second.face, ship.face)
      assert.equal(far.range, '39.71 AU')
      await shot(a, 'crown')
      await a.click('#rows [data-address="16"]')
      await key(a, 'Shift+w')
      await a.wait(
        () =>
          messages.self.target === 'way-34' &&
          messages.self.action === 'standby' &&
          document.querySelector('.helm-turn') &&
          messages.self.phase > 0,
      )
      const ctl = a.p.locator('#banner [data-act=commitFold]')
      await ctl.hover()
      await a.p.mouse.down()
      const before = await a.p.evaluate(() => messages.self.phase)
      await ready()
      if (before === 1) await a.p.waitForTimeout(340)
      await a.p.mouse.up()
      await a.wait(() => messages.self.action === 'cross', null, 4000)
      const ticks = await a.p.evaluate(() => messages.self.inbound.ticks)
      assert.equal(nav.seconds, (ticks + 1) / 5)
      await shot(a, 'launch', 480)
      assert.equal(await a.p.evaluate(() => messages.self.action), 'cross')
      await a.wait(
        () => messages.scene.sector.orbit === 34 && messages.self.action === 'idle',
        null,
        ticks * 200 + 4500,
      )
      assert.equal(await a.p.evaluate(() => messages.scene.sector.id), 0)
      await a.click('#tabs [data-filter=all]')
      await shot(a, 'drop', 900)
      if (flat || small) return
      await a.click('#rows [data-select="' + gateKey(0, 16) + '"]')
      await key(a, 'd')
      await a.wait(
        () => messages.scene.sector.id === 16 && messages.scene.reception?.[messages.self.id] > 0,
        null,
        40000,
      )
      assert.equal(await a.p.evaluate(() => messages.scene.sector.orbit), gateWay(16, 0))
      await a.click('#tabs [data-filter=system]')
      await a.click('[data-directory="1"]')
      await a.click('#rows [data-address="0"]')
      await a.click('#commands [data-flyto=standby]')
      const [, port] = await ready(0)
      assert.equal(port.range, '31.94 AU')
      assert.ok(!(await a.p.evaluate(() => messages.scene.reception?.[messages.self.id])))
      await shot(a, 'outbound', 1080)
      await a.click('#commands [data-flyto=depart]')
      await a.wait(() => messages.self.action === 'cross', null, 4000)
      const home = await a.p.evaluate(() => messages.self.inbound.ticks)
      assert.equal(port.seconds, (home + 1) / 5)
      await a.wait(() => messages.self.docked && !messages.scene.sector.orbit, null, home * 200 + 18000)
      await shot(a, 'land', 800)
    } catch (e) {
      console.error(errors.slice(0, 3))
      console.log(
        await a.p.evaluate(() => [
          messages.self.action,
          messages.self.target,
          messages.self.phase,
          document.querySelector('#banner').innerText,
          document.querySelector('#toasts').innerText,
        ]),
      )
      await Promise.all([a.snapshot('helm-' + tag + '-a'), b.snapshot('helm-' + tag + '-b')])
      throw e
    }
  },
  { gpu: !flat, states: [{}, { X: 1.6, Y: -0.3, Z: 0.4 }] },
)
console.log('PASS', tag, 'moving prealignment, observer, retarget, commit and arrival')
