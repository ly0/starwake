import { strict as assert } from 'node:assert'
import { game } from './harness.mjs'
import { jumpRange } from '../web/fastest.js'
import { gateWay, gateKey } from '../web/galaxy.js'

const states = [
  { Sector: 0, Orbit: gateWay(0, 16), X: -3.12, Y: 4.16 },
  { Sector: 0, Orbit: gateWay(0, 16), X: 6.8, Y: 7.5 },
  { Sector: 16, Orbit: gateWay(16, 0), X: -9, Y: 6 },
]
const logs = '.gw-event[data-kind="pilot"]'
const select = (q, a, b) => q.click('#rows [data-select="' + gateKey(a, b) + '"]')
const waitLog = (q, n) =>
  q.wait(([sel, count]) => document.querySelectorAll(sel).length === count, [logs, n])
await game(
  async (pilot, errors) => {
    const [ship, west, east] = await Promise.all(
      states.map((_, i) => pilot(i === 0 ? 1184 : 1650, i === 0 ? 769 : 940, i)),
    )
    const key = (k) => ship.p.keyboard.press(k)
    const here = () => ship.wait(() => messages.scene.sector.id === 16)
    for (const { p } of [west, east, ship])
      await p.evaluate(() => {
        const screen = document.querySelector('#world')
        window.pulses = []
        new MutationObserver(() => {
          if (screen.dataset.gatePulse)
            window.pulses.push([
              screen.dataset.gatePulse,
              screen.dataset.trafficPulse || '',
              messages.scene.sector.id,
            ])
        }).observe(screen, {
          attributes: true,
          attributeFilter: ['data-gate-pulse', 'data-traffic-pulse'],
        })
      })
    // Use the ship's millimetre fix, independently of the observers' two-decimal log.
    await ship.p.evaluate((id) => {
      window.lastGateFix = null
      window.testOnSnapshot = (m) => {
        const { scene, self } = messages
        if ((!m.owner && m.type !== 'self') || scene?.sector?.id !== 0 || !self?.helm?.position) return
        const gate = scene.entities.find((e) => e.id === id)
        if (!gate) return
        const [x, y, z] = self.helm.position.map((v) => v / 1e6)
        const km = Math.hypot(x - gate.x, y - gate.y, z - (gate.z || 0))-gate.rimM/1000
        window.lastGateFix = { frame: scene.frame, km, order: self.action }
      }
    }, gateKey(0, 16))
    await select(ship, 0, 16)
    await select(west, 0, 16)
    await select(east, 16, 0)
    await west.click('#commands button[data-act="gateWatch"]')
    await east.p.keyboard.press('Alt+g')
    assert.deepEqual(errors, [])
    for (const v of [west, east]) {
      assert(await v.p.locator('#gateWatch').isVisible())
      assert.match(await v.p.locator('.gw-timing').innerText(), /T0003/)
      await v.click('.gw-axis')
      await v.wait(() => document.querySelector('#world').dataset.projection)
      await waitLog(v, 0)
    }
    await Promise.all([west.snapshot('witness-west'), east.snapshot('witness-east')])
    await key('d')
    await ship.wait(() => document.querySelector('#world').dataset.sheath)
    await key('Control+Space')
    await ship.wait(() => messages.self.action === 'idle')
    await ship.p.waitForTimeout(434)
    for (const v of [west, east]) assert.equal(await v.p.locator(logs).count(), 0)
    // T0003 can still pass during the stop. Every lamp activation must
    // match an independently recorded public transit at the correct end.
    for (const { p } of [west, east, ship]) {
      for (const [flash, records] of await p.evaluate(() => window.pulses)) {
        assert(records, 'cancelled approach cannot trigger a handoff lamp')
        for (const side of ['in', 'out'])
          if (flash === 'both' || flash === side) assert(records.includes(side + '-'))
      }
      await p.evaluate(() => {
        window.pulses = []
      })
    }
    await east.click('[data-gw-angle=arrival]')
    await east.wait(() => document.querySelector('#world').dataset.watchLane === 'arrival')
    // Idle coasting can carry the pilot across the activation radius.
    // Wait for that condition instead of racing a wall-clock delay against physics.
    await ship.wait((radius) => lastGateFix?.order === 'idle' && lastGateFix.km < radius - 0.1, jumpRange)
    assert.equal(await ship.p.evaluate(() => messages.scene.sector.id), 0)
    for (const v of [west, east]) assert.equal(await v.p.locator(logs).count(), 0)
    await key('d')
    await Promise.all([here(), waitLog(west, 1), waitLog(east, 1)])
    assert.deepEqual(errors, [])
    const show = async (v, tag) => {
      const record = v.p.locator(logs).first()
      await v.wait(
        (dir) => document.querySelector('#world').dataset.trafficPulse?.includes(dir + '-'),
        tag,
        3800,
      )
      const value = await record.innerText()
      console.log(tag, value.replaceAll('\n', ' '))
      await v.snapshot('witness-' + tag)
      return { value, frame: await record.getAttribute('data-frame') }
    }
    const [exit, arrive] = await Promise.all([show(west, 'out'), show(east, 'in')])
    assert.equal(exit.frame, arrive.frame)
    for (const [observer, dir] of [
      [west, 'out'],
      [east, 'in'],
      [ship, 'in'],
    ]) {
      await observer.wait(
        ([dir, issued, own]) =>
          window.pulses.some(
            ([word, mark, id]) =>
              (word === dir || word === 'both') &&
              (own ? id === 16 : mark.split(' ').includes(dir + '-' + issued)),
          ),
        [dir, exit.frame, observer === ship],
      )
    }
    console.log(
      'PASS interrupted approach had no transfer and both gantries fired on frame',
      exit.frame,
    )
    assert.match(exit.value, /离开/)
    const fix = await ship.p.evaluate(() => lastGateFix)
    assert.equal(fix.frame + 1, Number(exit.frame))
    assert.equal(fix.order, 'jump')
    assert(fix.km > 0 && fix.km < jumpRange - 0.1)
    const recorded = Number(exit.value.match(/(\d+\.\d{2}) km$/)[1])
    assert(Math.abs(recorded - fix.km) <= 0.005001, 'gate event must match the departure position')
    console.log('PASS drift inside gate, ship and observer km', fix.km, recorded)
    assert.match(arrive.value, /抵达/)
    assert.match(arrive.value, /未定位/)
    assert.doesNotMatch(arrive.value, /km|试航员/)
    const [pilotId, own] = await ship.p.evaluate(() => [messages.self.id, messages.scene])
    assert.ok(own.reception[pilotId] > 0)
    const remote = await east.p.evaluate(()=>messages.scene)
    assert.ok(remote.local.some(p=>p.id===pilotId))
    assert.ok(!remote.entities.some(e=>e.id===pilotId))
    assert(await ship.p.locator('#gateWatch').isHidden())
    await ship.p.keyboard.press('Alt+g')
    assert.equal(await ship.p.locator(logs).count(), 0)
    await ship.p.waitForTimeout(2080)
    for (const v of [west, east]) assert.equal(await v.p.locator(logs).count(), 1)
    for (const [i, q] of [west, east].entries()) {
      const near = q.p.locator('.gw-near')
      assert.match(await near.innerText(), i ? /30\.29 AU/ : /9\.50 AU/)
      await q.click('.gw-timing')
      await q.wait(() => document.querySelector('#dialog[open]'))
      assert.match(await q.p.locator('#content').innerText(), /T0003/)
      await q.close()
      await q.click('.gw-near')
      await q.wait(() => document.querySelector('#dialog[open]'))
      await q.snapshot('witness-berth-' + i)
      await q.close()
    }
    await west.p.setViewportSize({ width: 390, height: 844 })
    await west.snapshot('witness-mobile')
    await west.click('.gw-heading button[data-act=gateWatch]')
    await west.p.setViewportSize({ width: 1370, height: 766 })
    await west.p
      .locator('#rows [data-select="' + gateKey(0, 16) + '"]')
      .first()
      .click({ button: 'right' })
    await west.click('[data-context="gateWatch"]')
    assert.equal(await west.p.locator(logs).count(), 1)
    await west.p.keyboard.press('t')
    await east.p.emulateMedia({ reducedMotion: 'reduce' })
    await select(ship, 16, 0)
    await key('d')
    await Promise.all([
      ship.wait(() => messages.scene.sector.id === 0),
      waitLog(west, 2),
      waitLog(east, 2),
    ])
    await Promise.all([west.snapshot('witness-tactical'), east.snapshot('witness-reduced')])
    assert.equal(
      await west.p.locator(logs).first().getAttribute('data-frame'),
      await east.p.locator(logs).first().getAttribute('data-frame'),
    )
    assert.equal(await ship.p.locator(logs).count(), 0)
    assert.equal(await west.p.locator('#world').getAttribute('data-traffic-pulse'), null)
    assert.equal(await east.p.locator('#world').getAttribute('data-traffic-pulse'), null)
    // The uninterrupted return starts at 12 km and crosses exactly at 2.50 km.
    assert.match(await east.p.locator(logs).first().innerText(), /离开.*2\.50 km/s)
    assert.match(await west.p.locator(logs).first().innerText(), /抵达.*未定位/s)
    assert.ok(await ship.p.evaluate(()=>messages.scene.reception?.[messages.self.id] > 0))
    console.log('PASS uninterrupted return through 2.50 km, concealed receiver')
    await ship.p.close()
    await west.p.waitForTimeout(740)
    assert.equal(await west.p.locator(logs).count(), 2)
    console.log('PASS gate observers', exit.frame, 'brake, reverse, two live records only')
  },
  { states },
)
