// A direct compatibility check for the Go Self encoder. Run via go test.
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { sceneDecoder } from '../web/stream.js'
const decode = sceneDecoder()
const scope = {
  type: 'scope',
  v: 168,
  sector: { id: 63 },
  neighbors: [],
  base: [{ id: 'u-fixture', kind: 'player', name: '天帆' }],
}
decode(JSON.stringify(scope))
const match = JSON.parse(readFileSync(0, 'utf8'))
for (const { json, payload } of match) {
  const bytes = Buffer.from(payload, 'base64')
  const frame = new ArrayBuffer(28 + bytes.length + 6)
  const view = new DataView(frame)
  view.setUint16(0, 0x5303)
  view.setUint32(2, 168, true)
  view.setUint16(6, 63, true)
  view.setUint16(26, bytes.length, true)
  new Uint8Array(frame, 28).set(bytes)
  const got = decode(frame)
  assert.deepEqual(got.owner, json)
  if (json.fix) {
    for (const bad of [Number.NaN, Infinity, -Infinity, 304.01, -304.01]) {
      for (let axis = 1; axis <= 3; axis++) {
        const duplicate = frame.slice(0)
        new DataView(duplicate).setFloat64(28 + bytes.length - axis * 8, bad, true)
        assert.throws(() => decode(duplicate), /航标无效|读数无效/)
      }
    }
  }
  if (json.lane) {
    for (const invalid of [0, 5, 128, 255]) {
      const copy = frame.slice(0)
      new Uint8Array(copy)[28 + bytes.length - 1] = invalid
      assert.throws(() => decode(copy), /落点方向无效/)
    }
  }
  assert.equal(got.entities[0].id, scope.base[0].id)
  assert.throws(() => decode(frame.slice(0, -1)))
  for (const offset of [0, 2, 6, 26, 28, 30]) {
    const copy = frame.slice(0)
    new Uint8Array(copy)[offset] ^= 128
    assert.throws(() => decode(copy))
  }
}
console.log(
  'Verified',
  match.length,
  'private records against JSON and rejected truncated or corrupted frames',
)
