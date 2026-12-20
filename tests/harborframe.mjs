// Consume the real Go records. Exercise both ordinary and extended cells,
// strict decoding and the return to a compact packet without a scope reset.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { sceneDecoder } from '../web/stream.js'
import { localLimitKM, serverBounds } from '../web/flightbounds.js'

const [wire, first, second] = JSON.parse(readFileSync(0, 'utf8')).map((s) => Buffer.from(s, 'base64'))
const head = JSON.parse(wire)
const decode = sceneDecoder()
const send = (b) => decode(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength))
decode(wire.toString())
const current = send(first)
assert.deepEqual(
  current.entities.map((p) => [p.x, p.y, p.z]),
  [
    [-1280, 1280, 1280],
    [304.01, -3.14, -755.13],
  ],
)
assert.deepEqual(current.entities[1].touch, [71562, -126888, 41902])
assert(!('outskirts' in current))
const next = send(second)
assert.deepEqual(
  next.entities.map((p) => [p.x, p.y, p.z]),
  [
    [-304, 304, undefined],
    [1.27, 0, undefined],
  ],
)
assert(!next.entities[1].touch)
const begin = first.indexOf('{'.charCodeAt(0), 26)
assert(begin > 26)
const replace = (advice) =>
  Buffer.concat([
    first.subarray(0, begin),
    Buffer.from(JSON.stringify({ ...JSON.parse(first.subarray(begin)), ...advice })),
  ])
for (const outskirts of [
  [],
  null,
  [[0, -128001, 128000]],
  [
    [0, -128000, 128000],
    [0, -75500, 95000],
  ],
  [[0, -108000, 103.4]],
  [[1, 30401, 802]],
  [[2, -75500, 71000]],
  [[0, -99900, -128000]],
]) {
  assert.throws(() => send(replace({ outskirts })), /远港/)
}
assert.throws(() => send(replace({ heights: [[0, -128001]] })), /高度/)
assert.throws(() => send(replace({ contacts: [[1, 128001, 0, 0]] })), /擦碰/)
const data = { stride: 4096, maximum: 304, harbor: 1280 }
for (const [orbit, expected] of [
  [head.sector.orbit, 1280],
  [2 ** 27 + 20 * 8 + 256, 1280],
  [2 ** 27 + 11 * 8, 192],
  [1, 304],
  [head.sector.orbit + 1, 192],
]) {
  serverBounds({ outerRange: true }, data, { ...head.sector, orbit })
  assert.equal(localLimitKM, expected)
}
serverBounds({ outerRange: true }, { ...data, harbor: undefined }, head.sector)
assert.equal(localLimitKM, 192)
decode(JSON.stringify({ ...head, sector: { ...head.sector, orbit: 1 } }))
assert.throws(() => send(first), /远港/)
console.log('PASS signed range and contact points, sparse reset, grid scoping, malformed data')
