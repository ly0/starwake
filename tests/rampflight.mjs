import { fromSeam } from './fieldseat.mjs'
// Reproduce the three bridge actions. Read authoritative fixes alongside
// the rendered dial. The trace is in memory and uses disposable pilots.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'
const pilotIds = ['u0000000000012601', 'u0000000000012602', 'u0000000000012603']
const controls = ['approach', 'orbit', 'mine']
const states = pilotIds.map((_, i) => ({ Level: 1, ...fromSeam(0,0,27+i*10), Face: [9000, -9000] }))
const prepare = async (p) =>
  p.addInitScript(() => {
    window.thrustTrace = []
    window.testOnSnapshot = (q) => {
      if (!q.owner && q.type !== 'self') return
      const a = messages.self
      const frame = messages.scene?.frame
      if (frame == null || thrustTrace.at(-1)?.frame === frame) return
      const row = {
        frame,
        action: a.action,
        speed: a.speed,
        pos: a.helm?.position,
        v: a.helm?.motion,
        u: a.helm?.command,
        cargo: a.cargo,
        active: !!a.sensors?.extracting,
      }
      thrustTrace.push(row)
      requestAnimationFrame(() => {
        row.dial = Number(document.querySelector('#speed')?.textContent)
        row.power = document.querySelector('#drive-tab')?.lastElementChild?.textContent
        row.note = document.querySelector('#motion')?.textContent
      })
    }
  })
await game(
  async (pilot, errors) => {
    const pilots = []
    for (let i = 0; i < controls.length; i++) pilots.push(await pilot(1536, 900, i))
    await Promise.all(
      pilots.map(async ({ p, click, wait, snapshot }, i) => {
        const op = controls[i]
        await click('#rows [data-select="o14-a3"]')
        await click('#commands [data-act=' + op + ']')
        await wait((op) => thrustTrace.filter((q) => q.action === op).length >= 2, op)
        await snapshot(op + '-ramp')
        await wait((op) => thrustTrace.filter((q) => q.action === op).length >= 14, op)
        await snapshot(op + '-fast')
        const points = await p.evaluate((op) => thrustTrace.filter((q) => q.action === op), op)
        const start = points[0]
        assert(start.pos?.length === 3 && start.u?.length === 3)
        const moved = Math.hypot(...['X','Y','Z'].map((axis,k)=>start.pos[k]-Math.round(states[i][axis]*1e6)))
        assert(moved > 0 && moved <= 500, op + ' moved ' + moved + ' mm')
        assert(start.speed > 0 && start.speed < 10)
        assert(Math.hypot(...start.u) < 50000)
        assert(points.some((q) => q.power && q.power !== '100%' && q.dial === q.speed && q.speed > 0))
        for (let j = 1; j < 12; j++) {
          assert(points[j].speed > points[j - 1].speed && points[j].speed < 1000)
          assert.equal(points[j].frame, start.frame + j)
        }
        assert(!points.some((q) => q.active || q.cargo || q.note === '采集中'))
        if (op !== 'mine') assert.equal(await p.locator('#locks>div').count(), 0)
        else assert.equal(await p.locator('#locks [data-locked="o14-a3"]').count(), 1)
        await wait((op) => thrustTrace.filter((q) => q.action === op).length >= 26, op)
        await p.keyboard.press('Space')
        await wait(() => messages.self.action === 'idle' && messages.self.speed > 100)
        await snapshot(op + '-coast')
        await wait(() => messages.self.speed < 100, null, 19000)
        const all = await p.evaluate(() => thrustTrace)
        const stop = all.findIndex((q, j) => j > 0 && q.action === 'idle' && all[j - 1].action === op)
        assert(stop > 0)
        const previous = all[stop - 1]
        const coast = all.slice(stop)
        assert(coast.some((q) => q.note === '滑行减速'))
        for (const q of coast.filter((q) => q.speed > 100)) {
          const want = Math.hypot(...previous.v) * Math.exp((-(q.frame - previous.frame) * 0.2) / 1.8)
          assert(Math.abs(Math.hypot(...q.v) - want) < 2)
        }
        console.log(
          'PASS',
          op,
          'launch',
          points.slice(0, 5).map((q) => q.speed),
          'coast',
          coast.slice(0, 5).map((q) => q.speed),
        )
      }),
    )
    assert.deepEqual(errors, [])
  },
  { pilotIds, states, prepare },
)
