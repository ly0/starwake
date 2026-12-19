// Cross-check the index against the integer kilometre coordinates alone.
// Build no paths with leg(), gateType(), portList() or a cached atlas.
import assert from 'node:assert/strict'
import { stars } from '../web/galaxy.js'
import { rangeMap, rangeSelection, rangeRows, rangePair, rangeStep } from '../web/stationrange.js'

const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[6] - b[6]) / 149597870.7
const bin = (au) => [5, 10, 20, 40, Infinity].findIndex((v) => au < v)
const ports = (s) => s.ways.flatMap((w, i) => (w[5] ? [i] : []))
const choices = stars.map((s) =>
  s.gates
    .flatMap((gate, j) => {
      const dest = stars[s.links[j]]
      const tier = s.region !== dest.region ? 2 : s.group !== dest.group ? 1 : 0
      const otherGate = dest.gates[dest.links.indexOf(s.id)]
      const nearest = ports(dest).sort(
        (u, v) =>
          distance(dest.ways[otherGate], dest.ways[u]) - distance(dest.ways[otherGate], dest.ways[v]),
      )[0]
      return ports(s).map((port) => ({
        id: s.id,
        port,
        gate,
        tier,
        peer: dest.id,
        dock: nearest,
        au: distance(s.ways[gate], s.ways[port]),
      }))
    })
    .sort((u, v) => u.au - v.au || u.gate - v.gate || u.port - v.port),
)
const population = choices.flat()
assert.equal(population.length, 42990)
assert.ok(population.every((p) => p.au > 1))
const valid = (actual, real) => {
  if (!real) return assert.equal(actual, null)
  assert.ok(Math.abs(actual.au - real.au) < 1e-10)
  assert.equal(actual.gate, real.gate)
  assert.equal(actual.bin, bin(real.au))
  assert.equal(actual.tier, real.tier)
  assert.deepEqual(rangePair(actual), [real.id, real.peer, real.port, real.dock])
}
for (const tier of [null, 0, 1, 2])
  for (const far of [false, true]) {
    const survey = rangeSelection({ far }),
      full = rangeMap(tier, survey)
    const counts = [0, 0, 0, 0, 0]
    const direction = far ? -1 : 1
    for (const s of stars) {
      const q = choices[s.id].filter((p) => tier == null || p.tier === tier)
      if (far) q.reverse()
      valid(full.sites[s.id], q[0])
      if (q.length) counts[bin(q[0].au)]++
      const local = rangeRows(s, full, survey)
      if (local.length) valid(local[0], q[0])
      assert.equal(local.length, new Set(q.map((p) => p.gate)).size)
      for (const item of local)
        valid(
          item,
          q.find((p) => p.gate === item.gate),
        )
      for (const port of ports(s)) {
        const list = rangeRows(s, full, rangeSelection({ id: s.id, port, far }))
        const ref = q.filter((p) => p.port === port)
        assert.equal(list.length, ref.length)
        list.forEach((p, i) => valid(p, ref[i]))
      }
    }
    assert.deepEqual(full.counts, counts)
    for (let b = 0; b < 5; b++) {
      const view = rangeMap(tier, { far, bin: b })
      assert.equal(view.picks.length, counts[b])
      assert.equal(view.tone.filter(Boolean).length, counts[b])
      view.picks.forEach((v, i) => {
        assert.ok(view.tone[v.id])
        assert.equal(bin(v.au), b)
        if (i) assert.ok((v.au - view.picks[i - 1].au) * direction >= 0)
      })
      const head = view.picks[0] ?? null,
        tail = view.picks.at(-1) ?? null
      assert.equal(rangeStep(view, head?.id, -1), tail)
      assert.equal(rangeStep(view, tail?.id, 1), head)
    }
    console.log('tier', tier, 'far', far, 'stars', full.ordered.length, 'bins', counts.join(','))
  }
for (const choice of [
  null,
  { id: '0', port: 0 },
  { port: 34, id: 0 },
  { id: -1, port: 4 },
  { port: 1.5, id: 0 },
  { id: 0, port: -1 },
]) {
  assert.equal(rangeSelection(choice).id, null)
}
console.log(
  'PASS',
  population.length,
  'station/gate pairs, every star, gate class, station, rank and receiving port',
)
