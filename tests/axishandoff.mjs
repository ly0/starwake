import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { gateKey, gateWay } from '../web/galaxy.js'

const start = 0,
  end = 224
const site = (Sector, dest, X, Y) => ({ Sector, Orbit: gateWay(Sector, dest), X, Y })
const states = [
  site(start, end, -4.68, 6.24),
  site(start, end, -3.17, 4.12),
  site(end, start, -3.17, 4.12),
]
const slug = 'axial-'
const waitAt = (page, id, way) =>
  page.wait(
    ([i, w]) =>
      messages.scene.sector.id === i &&
      messages.scene.sector.orbit === w &&
      messages.self.action === 'idle',
    [id, way],
  )
await game(
  async (pilot, errors) => {
    const [ship, west, east] = await Promise.all(
      states.map((_, i) => pilot(i ? 1650 : 1440, i ? 940 : 844, i)),
    )
    const press = (k) => ship.p.keyboard.press(k)
    for (const [i, q] of [west, east].entries()) {
      await q.wait(() => !!document.querySelector('#world').dataset.axisLight)
      await q.p.keyboard.press('h')
      // Both passive observers have their instruments stowed. Keep the real
      // server frames to distinguish this ship from a concurrent packet liner.
      await q.p.evaluate((arriving) => {
        let screen = document.querySelector('#world')
        window.lit = []
        window.verifiedPulses = {}
        window.packetTraffic = []
        const handoff = new Set()
        // Scheduled ferries can also light either side while the piloted
        // ship is still approaching the aperture. Use the decoded packets
        // independently of the display. The far side must stay anonymous.
        window.testOnSnapshot = (m) => {
          for (const q of m.pulses || []) {
            if (q.packet && !window.packetTraffic.includes(q.frame)) window.packetTraffic.push(q.frame)
            if (!arriving && !q.arriving && !q.packet) handoff.add(q.frame)
          }
          if (arriving) for (const f of m.flashes || []) {
            if (f.count && !f.ship && f.x == null && f.y == null) handoff.add(f.frame)
          }
        }
        new MutationObserver(() => {
          const d = screen.dataset
          if (!d.axisLight || !d.gatePulse || !d.trafficPulse) return
          const dir = arriving ? 'in' : 'out'
          for (const label of d.trafficPulse.split(' ')) {
            if (!label.startsWith(dir + '-') || ![dir, 'both'].includes(d.gatePulse)) continue
            const frame = +label.split('-')[1]
            if (!handoff.has(frame) || window.lit.includes(frame)) continue
            window.verifiedPulses[frame] = { wave: d.receiverWave, site: d.gatePulse, tag: label }
            window.lit.push(frame)
          }
        }).observe(screen, {
          attributes: true,
          attributeFilter: ['data-axis-light', 'data-traffic-pulse', 'data-gate-pulse'],
        })
      }, !!i)
    }
    await ship.click('#rows [data-select="' + gateKey(start, end) + '"]')
    await ship.p.waitForTimeout(600)
    await Promise.all([
      west.snapshot(slug + 'open'),
      east.snapshot(slug + 'far'),
      ship.snapshot(slug + 'before'),
    ])
    const capture = async (q, tag) => {
      await q.wait(() => window.lit.length)
      const pulse = await q.p.evaluate(() => window.verifiedPulses[window.lit[0]])
      assert.equal(pulse.wave, tag === 'east' ? 'true' : undefined)
      await q.p.waitForTimeout(276)
      await q.snapshot(slug + tag)
    }
    await press('d')
    await Promise.all([
      waitAt(ship, end, states[2].Orbit),
      capture(west, 'west'),
      capture(east, 'east'),
    ])
    await ship.p.waitForTimeout(790)
    const distance = await ship.p.evaluate(() => {
      const list = messages.scene.entities,
        gate = list.find((e) => e.kind === 'gate'),
        me = list.find((e) => e.id === messages.self.id)
      return window.testGap(gate, me)
    })
    assert(Math.abs(distance - 12) < 0.016, 'receiving distance ' + distance)
    await ship.snapshot(slug + 'receiver')
    const observed = async (q) => {
      await q.p.keyboard.press('h')
      await q.p.keyboard.press('Alt+g')
      const row = q.p.locator('.gw-event[data-kind="pilot"]')
      await row.first().waitFor()
      assert.equal(await row.count(), 1)
      const frame = +(await row.getAttribute('data-frame'))
      const light = await q.p.evaluate(() => window.lit)
      assert(light.includes(frame), 'lamp ' + light + ' vs transcript ' + frame)
      const entry = (await row.innerText()).replaceAll('\n', ' ')
      const sample = await q.p.evaluate((frame) => ({
        seen: window.verifiedPulses[frame],
        packets: window.packetTraffic,
      }), frame)
      const receiving = q === east
      assert.equal(sample.seen.tag, (receiving ? 'in-' : 'out-') + frame)
      assert.equal(sample.seen.wave, receiving ? 'true' : undefined)
      return { frame, light, entry, ...sample }
    }
    const [left, right] = await Promise.all([observed(west), observed(east)])
    console.log({ left, right, distance })
    assert.equal(left.frame, right.frame)
    assert.match(left.entry, /离开/)
    assert.match(left.entry, /2\.50 km/)
    assert.match(right.entry, /抵达/)
    assert.match(right.entry, /未定位/)
    assert.doesNotMatch(right.entry, /km/)
    assert.deepEqual(errors, [])
    console.log('PASS player handoff observed at both verge fields with HUD hidden')
  },
  { states },
)
