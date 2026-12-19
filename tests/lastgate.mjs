import { game } from './harness.mjs'
import { coastFrame } from './coastframe.mjs'
import assert from 'node:assert/strict'
import { compareFlights } from '../web/fastest.js'
import { gateWay } from '../web/galaxy.js'
import { stopAt } from '../web/destination.js'

const id = 80,
  way = gateWay(id, 48)
const trace = new WeakMap()
const prepare = (p) => {
  const commands = []
  trace.set(p, commands)
  p.on('websocket', (ws) =>
    ws.on('framesent', ({ payload }) => {
      try {
        const { op, origin, item, value, rangeKm } = JSON.parse(payload)
        if (['jump', 'transferOrbit', 'arrivalOrbit', 'dock'].includes(op))
          commands.push({ op, origin, item, value, rangeKm })
      } catch {}
    }),
  )
}
await game(
  async (pilot) => {
    const pilots = await Promise.all([pilot(1640, 956), pilot(1640, 956)])
    const runs = ['short', 'quick'],
      predictions = []
    await Promise.all(
      pilots.map(async ({ p, open, click, snapshot }, i) => {
        const policy = runs[i]
        await open('map')
        const input = p.locator('.route-find input')
        await input.fill('晨星湾')
        await input.press('Enter')
        await p.locator('.route-controls input[type=checkbox]').check()
        await p.locator('.landing-select select').selectOption('o' + way)
        await click(`[data-nav=policy][data-id=${policy}]`)
        if (i) assert.equal(await p.locator('.terminal-km').count(), 0)
        else await p.locator('.terminal-km').selectOption('23')
        await p.mouse.move(5, 940)
        await p.waitForTimeout(800)
        const state = await p.evaluate(() => ({
          hull: messages.self.class ?? 0,
          speed: messages.self.maxSpeed,
          drive: messages.brief.stats.drive,
        }))
        const flight = compareFlights(0, 0, [id], {
          ...state,
          safe: true,
          arrival: stopAt(way, 23),
        })[policy]
        predictions[i] = flight.time.seconds
        const where = await p.locator('.terminal-leg button').innerText()
        console.log(policy, state, flight.path, flight.time, where)
        assert.deepEqual(flight.path, i ? [48, 80] : [80])
        assert.equal(await p.locator('.route-hop').count(), flight.path.length)
        assert.match(where, i ? /12 km/ : /88\.26 AU/)
        const btn = p.locator('.route-summary .btn')
        assert.equal(await btn.innerText(), '导航至门前')
        await snapshot('lastgate-' + policy)
      }),
    )
    const start = await pilots[0].p.evaluate(() => messages.scene.frame)
    const times = await Promise.all(
      pilots.map(async ({ p, wait, click, snapshot }, i) => {
        const policy = runs[i]
        await click('.route-summary .btn')
        await p.mouse.move(11, 911)
        await wait(() => document.querySelector('.plan-dest'))
        const label = await p.locator('.plan-dest').innerText()
        assert.match(label, /落帆/)
        await snapshot('lastgate-' + policy + '-depart')
        await wait(
          i ? () => messages.scene.sector.id === 48 : () => messages.scene.sector.id === 80,
          null,
          42000,
        )
        await wait(() => messages.self.action === 'cross', null, 12000)
        const glide=i?null:coastFrame(...await p.evaluate(()=>[messages.scene,messages.brief.stats.drive]))
        await p.waitForTimeout(1800)
        await snapshot('lastgate-' + policy + '-fold')
        await wait(
          () => messages.scene.sector.id === 80 && messages.scene.sector.orbit === 32,
          null,
          43000,
        )
        const arrival = await p.evaluate(() => ({
          frame: messages.scene.frame,
          protected: !!messages.scene.reception?.[messages.self.id],
        }))
        await wait(() => messages.self.action === 'idle' && !document.querySelector('.plan-dest'))
        await p.waitForTimeout(1180)
        const end = await p.evaluate(() => {
          const { self, scene } = messages
          const door = scene.entities.find((e) => e.kind === 'gate'),
            ship = scene.entities.find((e) => e.id === self.id)
          return {
            id: scene.sector.id,
            orbit: scene.sector.orbit,
            km: window.testGap(ship, door), frame:scene.frame,speed:self.speed,
            active: self.action,
          }
        })
        await snapshot('lastgate-' + policy + '-arrival')
        const elapsed = (arrival.frame - start) / 5
        console.log(policy, elapsed, 's', end, arrival, trace.get(p))
        assert.deepEqual(
          trace.get(p).map((c) => c.op),
          i ? ['jump', 'jump'] : ['jump', 'arrivalOrbit'],
        )
        if (!i) assert.equal(trace.get(p).at(-1).rangeKm, 23)
        assert.equal(end.id, id)
        assert.equal(end.orbit, way)
        assert.equal(end.active, 'idle')
        const drift=glide?.(end.frame)
        if(drift) assert.equal(end.speed,drift.speed)
        assert.ok(Math.abs(end.km-(i?12:23-drift.km))<.025)
        assert.equal(arrival.protected, !!i)
        assert.ok(
          Math.abs(elapsed - predictions[i]) <= 1.2,
          JSON.stringify({ elapsed, forecast: predictions[i] }),
        )
        return elapsed
      }),
    )
    console.log('actual time saved', times[0] - times[1])
    assert.ok(times[0] - times[1] > 6)
    console.log('PASS two browser pilots, one 88 AU transfer vs one extra jump, stopped at same gate')
  },
  { prepare },
)
