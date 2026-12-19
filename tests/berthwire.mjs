// Compare four generations of scene transport during one flight. All
// ships can see the manoeuvre. Only the helmsman sees the pilot readout.
import assert from 'node:assert/strict'
import { universe } from './host.mjs'
import { dockingTicks } from '../web/berthtime.js'
import { approachReading } from '../web/berthbar.js'

await universe(async ({ connect, wait, restart }) => {
  const pilots = []
  for (const [n, compact] of [false, 's1', 's2', true].entries()) {
    const p = await connect('接引' + n, { compact, privateFix: true })
    assert.equal(p.welcome.features.berthing, true)
    p.send('brief')
    pilots.push(p)
  }
  await wait(() => pilots.every((p) => p.brief?.stats?.drive))
  const port = pilots[0].scene.entities.find((e) => e.kind === 'station')
  assert(port)

  const turns = new Map()
  const expected = new Map(),
    samples = new Map()
  let active = 0
  for (const [index, p] of pilots.entries()) {
    p.onSelf = (owner, scene) => {
      if (owner.action !== 'dock') return
      const h = owner.helm,
        f = scene.frame
      const r = h.berth,
        label = approachReading(h)
      assert(r.point.every(Number.isInteger))
      const xyz = [p.me().x, p.me().y, p.me().z || 0]
      for (const [i, v] of h.position.entries()) {
        const error = Math.abs(xyz[i] - v * 1e-6)
        if (index < 2) {
          assert(error <= 0.005001)
          assert(Math.abs(Math.round(xyz[i] * 100) - xyz[i] * 100) < 1e-8)
        } else assert(error < 1e-8)
      }
      assert(!h.percent)
      if (r.lead) {
        assert.equal(label.label, '对正')
        assert.equal(r.phase, 'via')
        assert.equal(label.time, '')
        const via = r.via.map((v) => v * 1e-6)
        assert.deepEqual(turns.get(p) || via, via)
        turns.set(p, via)
      } else assert(['进港', '制动'].includes(label.label))
      assert(!label.away)
      const sample = samples.get(p) || new Map()
      samples.set(p, sample)
      if (!sample.has(f)) sample.set(f, owner.speed)
      if (r.ticks > 0) {
        assert.equal(expected.get(p) ?? f + r.ticks, f + r.ticks)
        expected.set(p, f + r.ticks)
        assert.equal(label.time, (r.ticks / 5).toFixed(1) + ' s')
        active++
      }
    }
    p.send('dock')
  }
  await wait(() => pilots.every((p) => p.self.docked), 22000)
  for (const p of pilots) p.onSelf = null
  const start = Math.max(...pilots.map((p) => Math.min(...samples.get(p).keys())))
  const stop = Math.min(...expected.values())
  assert.equal(expected.size, pilots.length)
  await wait(() => pilots.every((p) => p.scene.frame > stop))
  let observed = 0
  for (const p of pilots) {
    const seq = [...samples.get(p).values()]
    assert(seq.length > 29 && seq[0] < 100 && Math.max(...seq) > 1250 && seq.at(-1) < 100)
    assert.equal(p.self.speed, 0)
    assert(!p.self.helm?.berth)
    const first = [...samples.get(p).keys()][0]
    const origin = p.history.get(first - 1)?.entities.find((e) => e.id === p.welcome.id)
    assert(origin)
    // Fresh pilots are staggered by the launch spiral. Resolve their
    // individual fixes before computing ticks at full server precision.
    const n = pilots.indexOf(p),
      angle = n * 2.399963,
      radius = 0.3 * Math.sqrt(n)
    const x = radius * Math.cos(angle),
      y = radius * Math.sin(angle)
    assert(Math.abs(origin.x - x) < 0.005001 && Math.abs(origin.y - y) < 0.005001)
    const via = turns.get(p)
    const { drive } = p.brief.stats
    const target = via || [port.x, port.y, port.z || 0]
    const firstLeg = dockingTicks(drive, Math.hypot(target[0] - x, target[1] - y, target[2]) * 1000)
    const frames =
      firstLeg +
      (via
        ? dockingTicks(
            drive,
            Math.hypot(port.x - via[0], port.y - via[1], (port.z || 0) - via[2]) * 1000,
            1,
          )
        : 0)
    const eta = expected.get(p)
    assert.equal(eta - frames + 1, [...samples.get(p).keys()][0])
    assert.equal(p.history.get(eta).entities.find((e) => e.id === p.welcome.id).docked, true)
    assert.equal(p.history.get(eta - 1).entities.find((e) => e.id === p.welcome.id).action, 'dock')
    for (let f = start + 1; f < stop; f++) {
      const own = p.history.get(f).entities.find((e) => e.id === p.welcome.id)
      for (const peer of pilots) {
        if (peer === p) continue
        const e = peer.history.get(f).entities.find((e) => e.id === p.welcome.id)
        assert.equal(e.action, 'dock')
        // The station being serviced is public. The intermediate fix
        // and helm, including any assisted course, remain private.
        assert.equal(e.target, port.id)
        for (const key of ['helm', 'point', 'berth', 'closing', 'via', 'command', 'drive', 'position'])
          assert(!(key in e), key)
        assert.deepEqual(e.wake, own.wake)
        for (const k of ['x', 'y', 'z']) assert(Math.abs((e[k] || 0) - (own[k] || 0)) <= 0.005001)
        observed++
      }
    }
  }
  assert(turns.size > 0 && turns.size < pilots.length)
  const token = pilots[0].welcome.token
  assert(token)
  await restart()
  const again = await connect('', { token, privateFix: true })
  assert(again.self.docked && !again.self.helm?.berth && !again.self.speed)
  console.log(
    'PASS owner guidance and peer positions in JSON/s1/s2/s3, frame ETA, saved berth',
    observed,
    'witnesses',
    active,
    'clock samples',
  )
})
