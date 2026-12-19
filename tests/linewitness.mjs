import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { high, gateWay, stars, gateSite, gateType } from '../web/galaxy.js'
import { nextGateCall } from '../web/gateevents.js'
import { intersystemLines } from './gatecalls.mjs'
import { phase } from '../web/timetable.js'
const now = Math.floor(Date.now() / 200)
const chosen = intersystemLines()
  .map((l) => ({ ...l, next: nextGateCall(l, l.a, now) }))
  .filter(({ a, b, next }) => high(a) && high(b) && next.left >= 68 && next.left < 90)
const rating = (l) => {
  let score = gateType(stars[l.a], stars[l.b])
  for (const id of [l.a, l.b]) {
    if (stars[id].ways[gateWay(id, id === l.a ? l.b : l.a)][2]) score += 2
    if (!stars[id].region) score++
  }
  return score
}
chosen.sort((x, y) => rating(y) - rating(x))
const l = chosen[0]
assert(l)
const a = l.next.arriving ? l.b : l.a,
  b = l.next.arriving ? l.a : l.b
const target = now + l.next.left
const states = [
  { Sector: a, Orbit: gateWay(a, b), X: -4, Y: 2 },
  { Sector: b, Orbit: gateWay(b, a), X: -3, Y: 3 },
]
console.log(
  l.code,
  'forecast',
  l.next.left,
  'ticks',
  states.map(({ Sector, Orbit }) => [Sector, stars[Sector].name, gateSite(stars[Sector], Orbit)]),
)
await game(
  async (pilot, errors) => {
    const pages = await Promise.all([pilot(1556, 902, 0), pilot(1556, 902, 1)])
    const logs = '.gw-event[data-kind=packet]'
    const tick = (q) => q.p.evaluate(() => Math.floor(messages.scene.sampled / 200))
    const at = (q, offset) =>
      q.wait((t) => Math.floor(messages.scene.sampled / 200) >= t, target + offset, 30000)
    const sample = async (q, i) => {
      const { p, wait, snapshot } = q
      await p.keyboard.press('Alt+g')
      const service = await p.evaluate(
        (code) => messages.scene.lines.find((v) => v.code === code),
        l.code,
      )
      assert.equal(service.epoch, l.epoch)
      assert.deepEqual(service.span, l.span)
      assert.equal(service.duration, l.duration)
      const t = await tick(q)
      assert(t < target - 3, 'No time before server departure')
      assert.equal(t + nextGateCall(service, states[i].Sector, t).left, target)
      assert.equal(phase(service, target).to, b)
      assert.equal(phase(service, target).at, 0)
      assert.match(await p.locator('.gw-timing').innerText(), new RegExp(l.code))
      await q.click('[data-gw-angle=liner]')
      await p.mouse.move(20, 420)
      await at(q, -17)
      if (!i) {
        assert(!(await p.locator('.gw-follow').isDisabled()))
        await snapshot('linerwatch-open')
      }
      assert.equal(await p.locator(logs).count(), 0)
      await wait(
        (sel) =>
          document.querySelector(sel) && document.querySelector('#world').dataset.trafficPulse,
        logs,
        10000,
      )
      const observed = await p.evaluate((ship) => {
        const t = messages.scene.pulses.find((q) => q.ship === ship)
        return [
          Math.floor(messages.scene.sampled / 200) - (messages.scene.frame - t.frame),
          t.frame,
          !!t.arriving,
          t.at / 200,
          t.km,
        ]
      }, l.next.ship)
      console.log(i ? 'arrival' : 'exit', observed[0] - target, 'tick error', observed[1])
      assert(Math.abs(observed[0] - target) <= 2)
      assert.equal(observed[2], !!i)
      assert.equal(observed[3], target)
      assert.equal(observed[4], i ? 12 : 2.5)
      await p.waitForTimeout(i ? 295 : 150)
      await snapshot('linerwatch-' + (i ? 'in' : 'out'))
      const value = await p.locator(logs).innerText()
      assert.match(value, new RegExp(l.code))
      assert.match(value, i ? /抵达/ : /离开/)
      assert.match(value, i ? /12\.00 km/ : /2\.50 km/)
      if (i) {
        await q.click('.gw-follow')
        await p.waitForTimeout(1260)
        await snapshot('linerwatch-track')
        assert(await p.locator('#rows [data-select="' + l.next.ship + '"].active').count())
      }
      await at(q, 15)
      assert.equal(await p.locator(logs).count(), 1)
      assert.equal(await p.locator('#world').getAttribute('data-traffic-pulse'), null)
      return observed[1]
    }
    const results = await Promise.all(pages.map(sample))
    assert.equal(results[0], results[1])
    assert.deepEqual(errors, [])
    console.log(
      'PASS public timetable at two live gate grids, opposite signals, follow local liner',
    )
  },
  { states },
)
