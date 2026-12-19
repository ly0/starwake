import { strict as assert } from 'node:assert'
import { universe } from './host.mjs'
import { outboundReading } from '../web/castoff.js'

// Actual command, packet, and save paths. All four transports share a world.
// No test control messages or client positions can decide the assigned slot.
await universe(async ({ connect, wait, restart }) => {
  const pilots = []
  for (const [i, compact] of [false, 's1', 's2', true].entries()) {
    const p = await connect('岚灯' + i, { compact, privateFix: true })
    assert(p.welcome.features.castoff)
    p.send('dock')
    pilots.push(p)
  }
  await wait(() => pilots.every((p) => p.self.docked), 24000)
  const station = pilots[0].scene.entities.find((e) => e.kind === 'station')
  const q = {
    target: station.id,
    origin: pilots[0].scene.sector.id + 1,
    item: pilots[0].scene.sector.orbit || 0,
  }
  const records = pilots.map(() => new Map())
  const times = new Map()
  const positions = new Map()
  const lanes = new Set()
  for (const [i, p] of pilots.entries()) {
    p.onSelf = (self, scene) => {
      if (self.action !== 'castoff') return
      const h = self.helm
      const a = h.departure
      const r = outboundReading(h)
      assert(h.percent === 25)
      assert(a.start.every(Number.isInteger) && a.end.every(Number.isInteger))
      assert.equal(a.start.length, 3)
      assert.equal(a.end.length, 3)
      assert(Math.abs(Math.hypot(...a.end.map((n, k) => n - a.start[k])) - 3800000) < 3)
      assert(Math.abs(self.speed - a.along / 1000) < 0.51)
      assert(a.along >= 0)
      if (!positions.has(p)) {
        lanes.add(a.number)
        positions.set(p, a.end)
      }
      assert.deepEqual(a.end, positions.get(p))
      if (a.ticks) {
        const eta = scene.frame + a.ticks
        assert.equal(times.get(p) ?? eta, eta)
        times.set(p, eta)
        assert(r.eta.endsWith(' s'))
      }
      if (!records[i].has(scene.frame))
        records[i].set(scene.frame, { speed: self.speed, phase: r.phase, fraction: r.fraction })
    }
    p.send('castoff', { ...q, x: 100, y: -50, z: 90, lane: 19 })
  }
  await wait(() => pilots.every((p) => p.notices.some((t) => t.includes('指定距离和方向'))))
  assert(pilots.every((p) => p.self.docked))
  for (const p of pilots) p.send('castoff', { ...q, x: 100, y: -50, z: 90 })
  await wait(() => pilots.every((p) => p.self.action === 'castoff' && p.self.speed > 100))
  for (const p of pilots) p.send('castoff', q)
  await wait(
    () =>
      pilots.every(
        (p) =>
          p.self.action === 'idle' && !p.self.docked && !p.self.speed && p.scene.frame >= times.get(p),
      ),
    22000,
  )
  assert.equal(lanes.size, pilots.length)
  let observed = 0
  for (const [i, p] of pilots.entries()) {
    p.onSelf = null
    assert(!p.self.helm?.departure)
    assert.equal(p.history.get(times.get(p)).entities.find((e) => e.id === p.welcome.id).action, 'idle')
    const values = Array.from(records[i].values())
    assert(values.length > 45)
    assert(values[0].speed < 15 && values[0].fraction < 0.001)
    assert(values.at(-1).fraction > 0.999)
    assert(values.some((v) => v.phase === '制动'))
    assert(Math.max(...values.map((v) => v.speed)) > 400)
    let prev = 0
    for (const [frame, value] of records[i]) {
      assert(prev <= value.fraction)
      prev = value.fraction
      const own = p.history.get(frame).entities.find((e) => e.id === p.welcome.id)
      for (const other of pilots) {
        if (other === p) continue
        const publicCopy = other.history.get(frame)?.entities.find((e) => e.id === own.id)
        if (!publicCopy) continue
        for (const key of ['helm', 'command', 'departure', 'start', 'end', 'along', 'number'])
          assert(!(key in publicCopy))
        assert.equal(publicCopy.action, 'castoff')
        for (const k of ['x', 'y', 'z']) assert(Math.abs((own[k] || 0) - (publicCopy[k] || 0)) < 0.005002)
        observed++
      }
    }
  }
  assert(observed > 500)
  const token = pilots[0].welcome.token
  await restart()
  const restored = await connect('', { token })
  assert(!restored.self.helm?.departure && !restored.self.docked && !restored.self.speed)
  const where = restored.me()
  const km = [where.x, where.y, where.z || 0]
  for (const [i, n] of positions.get(pilots[0]).entries()) assert(Math.abs(n / 1e6 - km[i]) < 0.005002)
  console.log(
    'PASS four different channels, private helm, smooth acceleration and brake, exact ETA and restart, peer observations',
    observed,
  )
})
