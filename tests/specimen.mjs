import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { coreTarget, fieldNotes, fieldSubject, specimenPose } from '../web/specimen.js'
import { observationTarget } from '../web/flightcards.js'
import { offsetPoint, tau } from '../web/geodesy.js'
import { indexLodes } from '../web/lode.js'
import { surveySeed } from '../web/stand.js'

const bytes = await readFile(new URL('../web/media/descent/lodes.bin', import.meta.url))
const pack = indexLodes(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
assert.deepEqual(new Set(Object.keys(fieldNotes).map(Number)), new Set(pack.keys()))
const q = { id: 17, kind: 3, yaw: 0, height: 33, at: [0, 0] }
const sites = [
  [0, 0],
  [0.48, Math.PI - 4e-8],
  [-1.45, -Math.PI + 4e-8],
  [Math.PI / 2 - 1e-9, 0.4],
  [-Math.PI / 2 + 1e-8, 1.83],
]
let checks = 0,
  positions = 0
for (const [i, at] of sites.entries()) {
  const chart = { samples: sites.map((at) => ({ at, h: 12 })), radius: 6771139, seed: 4294967294 }
  const k = i + 8
  assert(coreTarget(k))
  const state = { phase: 'ground', height: 33, life: [{ ...q, at }], target: k, at, candidate: k }
  const original = JSON.stringify(state)
  const chosen = observationTarget(chart, state, false)
  assert.equal(chosen.id, -k)
  assert.deepEqual(chosen.at, at)
  assert.equal(chosen.height, 22.5)
  assert(chosen.distance < 1e-7)
  assert.equal(JSON.stringify(state), original)
  assert.equal(fieldSubject(chart, state, q.id), state.life[0])
  for (const s of [
    { phase: 'orbit' },
    { phase: 'entry' },
    { phase: 'settle' },
    { legs: [{}] },
    { recall: true },
    { err: '山脊遮挡 · 请升高或绕行' },
    { height: 1033.01 },
    { candidate: 8 + k, height: 1040 },
  ])
    assert.equal(observationTarget(chart, { ...state, ...s }), undefined)
  assert.equal(fieldSubject(chart, { ...state, target: 12 - k }, -k), undefined)
  assert.equal(fieldSubject(chart, state, -(8 + ((i + 1) % 5))), undefined)
  assert.equal(observationTarget(chart, { ...state, err: '已收录 · 查看考察日志' }).id, -k)
  assert.equal(observationTarget(chart, { ...state, target: 0 }).id, 17)
  assert.equal(observationTarget(chart, { ...state, target: 16 }, false).id, 17)
  assert.equal(observationTarget(chart, { ...state, target: 0 }, false), undefined)
  assert.equal(fieldSubject({ ...chart, samples: [] }, state, -k), undefined)
  for (const turn of [0, 1.36, -1, Math.PI]) {
    for (const d of [0, 348, 800, 999.85, 1000.18, 1210]) {
      const p = offsetPoint(at, d * Math.cos(turn), d * Math.sin(turn), chart.radius)
      const s = { ...state, phase: 'air', at: p, life: [{ ...q, at: p }] }
      assert.equal(!!observationTarget(chart, s), d <= 1000)
      assert.equal(!!observationTarget(chart, { ...s, height: 634 }), Math.hypot(d, 601) <= 1000)
      checks += 2
    }
  }
  const c = { R: chart.radius, level: ([a, b]) => 12 + 3 * Math.sin(23562 * a) * Math.sin(27853 * b) }
  const spin = surveySeed(chart.seed, (chart.seed + i) >>> 0) * 5 * tau
  for (const id of pack.keys())
    for (const aspect of [0.38, 0.74, 1, 1.6, 2.39])
      for (const scale of [0.22, 0.55, 1, 1.15, 2.36])
        for (const look of [-7.5, -3.1, 0, 2.6, 6.74])
          for (const tilt of [-1e5, -0.33, 0, 0.38, 1.01, 1e5]) {
            const { x, y, z, zoom } = specimenPose(c, chosen, id, spin, aspect, look, tilt, scale)
            assert(zoom > 0 && zoom < 3)
            assert(Math.hypot(x, y, z) > Math.hypot(13, 10.5))
            assert(Math.hypot(x, z) <= 37.5001)
            assert(c.level(offsetPoint(at, x, -z, c.R)) + 2.239 <= chosen.height + y)
            positions++
          }
}
for (const k of [NaN, null, 7, 8.03, 13, 19, -8]) assert(!coreTarget(k))
console.log({ products: pack.size, checks, positions })
