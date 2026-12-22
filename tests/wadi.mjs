import assert from 'node:assert/strict'
import { chartworld } from './chartworld.mjs'
import { Crust } from '../web/crust.js'
import { tau, offsetPoint } from '../web/geodesy.js'
import { heightCache, pitch, stride, line, half } from '../web/heightfield.js'
import { packSand } from '../web/driftmap.js'
import { sandReport, dustFrame, hasSand, sandBelt } from '../web/wadi.js'

const { chart } = await chartworld('cameraProof/redsalt')
const c = new Crust(chart)
assert(hasSand(chart))
for (const override of [
  { air: 0 },
  { terrain: 7 },
  { terrain: 1 },
  { terrain: 0 },
  { terrain: 3 },
  { broken: true },
]) {
  const other = { ...chart, ...override }
  assert(!hasSand(other))
  assert.equal(sandBelt(other), null)
}
const at = chart.sites[0].at
const sample = sandBelt(chart)
assert.equal(sample(at, 140), null)
const dir = [3, -1]
const preset = (preset, seconds) => sample(at, 140, { seconds, preset }, dir)
assert.equal(preset('clear', 32).load, 0)
assert.equal(preset('gust', 33).load, 0)
const rows = []
for (let i = 0; i <= 204; i++) {
  const w = preset('gust', 33 + i / 60)
  assert(w.load >= (rows.at(-1) ?? 0) && w.load <= 1)
  assert.equal(w.rain, 0)
  assert.deepEqual(w.wind, dir)
  rows.push(w.load)
}
assert(Math.abs(rows.at(-1) - 1) < 1e-9)
assert.equal(preset('clear', 39).load, 1)
assert.equal(preset('clear', 43).load, 0)
assert.equal(preset('squall', 45).preset, 'auto')
assert.equal(sandReport(preset('drift', 46), true), '演习预设 · ' + sandReport(preset('drift', 46)))
assert.equal(sandReport(preset('drift', 50)), '贴地扬沙')
assert.equal(sandReport(preset('gust', 54)), '贴地扬沙')
assert.equal(sandReport(preset('gust', 58)), '浓沙幕')
// Unknowns and paused clients must all rejoin the same pressure field.
const coord = (v) => v.map((x) => x - 2048 * Math.round(x / 2048))
const residue = (a, b) => Math.max(...coord(a.map((x, i) => x - b[i])).map(Math.abs))
let checks = 0,
  peak = 0
const small = 2 ** -16
for (const pos of [at, [0.23, -Math.PI], [0.23, Math.PI], [Math.PI / 2, 0], [-Math.PI / 2, -1.34]]) {
  const next = sandBelt(chart)
  for (let t = 0; t < 2048; t += 1.125) {
    const clock = { seconds: 1700000000 + t, preset: 'auto' }
    const twin = sandBelt(chart)(pos, 95, clock, dir)
    assert.deepEqual(next(pos, 95, clock, dir), twin)
    assert(twin.load > 0 && twin.load <= 1)
    const w = dustFrame(chart, pos, clock.seconds)
    const across = dustFrame(chart, [pos[0], pos[1] + tau], clock.seconds)
    assert(residue(w.origin, across.origin) < 0.00001)
    assert(residue(w.origin, dustFrame(chart, pos, clock.seconds + small).origin) < 0.00032)
    // A change of reference must carry the same moving frame with it.
    const x = 191 * Math.sin(t),
      n = 157 * Math.cos(t)
    const point = offsetPoint(pos, x, n, c.R)
    const end = dustFrame(chart, point, clock.seconds)
    const raw = w.origin.map((v, i) => v + x * w.e[i] + n * w.n[i] - ((x * x + n * n) / (2 * c.R)) * w.u[i])
    peak = Math.max(peak, residue(raw, end.origin))
    checks++
  }
}
assert(peak < 0.001)
let posts = 0,
  wraps = 0,
  loss = 0
const data = new Uint8Array(line * line * 4)
const height = (i) => data[4 * i] * 32 + data[4 * i + 1] / 8 - 4096
for (const pos of [at, offsetPoint(at, -3920, 380, c.R), [Math.PI / 2, 0], [-0.31, Math.PI - 0.00000004]]) {
  const cache = heightCache(c, pos, false, 2)
  for (const go of [
    [0, 0],
    [256, 256],
    [-256, 256],
  ]) {
    const row = cache.update(...go).changes[0]
    assert.equal(row.i, 2)
    assert.equal(pitch(row.i), 8)
    const values = row.vertices
    packSand(data, values)
    for (let i = 0; i < line * line; i++) {
      const q = i * stride
      const scale = 1 + values[q + 1] / c.R
      assert(Math.abs(values[q] / scale - row.x - ((i % line) - half) * 8) < 0.0003)
      assert(Math.abs(values[q + 2] / scale - row.z - (Math.floor(i / line) - half) * 8) < 0.0003)
      assert(Math.abs(values[q + 8] - data[i * 4 + 2] / 255) < 0.0021)
      loss = Math.max(loss, Math.abs(values[q + 1] - height(i)))
      // Linear sampling straddles every high-byte boundary without a jump.
      if (i > 0 && data[4 * i] !== data[4 * i - 4]) {
        const v = 0.37 * height(i) + 0.63 * height(i - 1)
        const raw = 0.37 * values[q + 1] + 0.63 * values[q - stride + 1]
        assert(Math.abs(v - raw) <= 0.06251)
        wraps++
      }
      posts++
    }
  }
}
assert(wraps > 300 && loss <= 0.0625)
console.log({ checks, peak, posts, wraps, loss })
