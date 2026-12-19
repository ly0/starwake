// Split the server's ordered structure meshes into individual navigation
// charts. A pilot fetches just the one at the current station or gate.
// Index the quantised points losslessly. The node order and all triangles
// (including edges that collapsed during quantisation) must survive.
import { deflateSync, inflateRawSync, inflateSync } from 'node:zlib'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { stationRadii } from '../../web/stationgauge.js'
import { fairway } from '../../web/motioncast.js'
const modelCount = stationRadii.length + 3
const source = inflateRawSync(readFileSync(new URL('../../internal/sim/solids.bin', import.meta.url)))
const dir = new URL('../../web/media/fairways/', import.meta.url)
const check = process.argv.includes('--check')
if (!check) mkdirSync(dir, { recursive: true })
const catalog = JSON.parse(readFileSync(new URL('../../internal/sim/catalog.json', import.meta.url)))
// The original server mesh table follows 8 pilot and 14 traffic hulls.
// SWF2 adds all current player radii, measured in the same millimetres.
assert.ok(catalog.hulls.length >= 8)
let offset = 4 * (8 + catalog.npcHulls.length),
  total = 0,
  bytes = 0
for (let model = 0; model < modelCount; model++) {
  const count = source.readUInt32LE(offset)
  offset += 4
  // SWF3 keeps a full 32-bit corner delta and an explicit station
  // unit. Split the high words into their own plane for compression.
  const station = model < stationRadii.length
  const origin = offset
  const points = [],
    ids = new Map(),
    corners = Buffer.alloc(count * (station ? 12 : 6))
  let last = 0
  for (let i = 0; i < count * 3; i++, offset += 6) {
    const key = source.readUIntLE(offset, 6)
    if (!ids.has(key)) {
      assert(ids.size < (station ? 0x7fffffff : 65535))
      ids.set(key, ids.size)
      points.push(source.subarray(offset, offset + 6))
    }
    const id = ids.get(key)
    corners.writeUInt16LE((id - last) & 65535, i * 2)
    if (station) corners.writeInt16LE((id - last) >> 16, 6 * count + 2 * i)
    last = id
  }
  const table = station ? 20 : 16
  const header = Buffer.alloc(table + catalog.hulls.length * 4)
  header.write(station ? 'SWF3' : 'SWF2')
  header.writeUInt16LE(model, 4)
  header.writeUInt16LE(station ? 32760 : points.length, 6)
  if (station) header.writeUInt32LE(points.length, 16)
  header.writeUInt32LE(count, 8)
  header.writeUInt32LE(catalog.hulls.length, 12)
  source.copy(header, table, 0, 32)
  for (let i = 8; i < catalog.hulls.length; i++) {
    const r = catalog.hulls[i].radiusMM
    assert.ok(Number.isInteger(r) && r > 0)
    header.writeUInt32LE(r, table + i * 4)
  }
  // Delta code adjacent vertices along each axis. Splitting low and
  // high bytes lets DEFLATE compress long runs of small index deltas.
  const raw = Buffer.concat([...points, corners])
  const words = raw.length / 2
  const packed = Buffer.alloc(header.length + raw.length)
  header.copy(packed)
  for (let j = 0; j < words; j++) {
    const prev = j >= 3 && j < points.length * 3 ? raw.readInt16LE(2 * j - 6) : 0
    const delta = ((raw.readInt16LE(2 * j) - prev) << 16) >> 16
    const key = (delta << 1) ^ (delta >> 15)
    packed[header.length + j] = key
    packed[header.length + words + j] = key >> 8
  }
  const url = new URL('site-' + model + '.bin', dir)
  if (!check) writeFileSync(url, deflateSync(packed, { level: 9 }))
  const saved = readFileSync(url)
  assert(inflateSync(saved).equals(packed), 'Mismatched surface ' + model)
  const decoded = fairway(model, inflateSync(saved))
  assert(
    Buffer.from(decoded.faces.buffer).equals(source.subarray(origin, offset)),
    'navigation chart is not identical to server mesh ' + model,
  )
  console.log('model', model, 'vertices', points.length, 'faces', count, 'bytes', saved.length)
  total += count
  bytes += saved.length
}
assert.equal(offset + modelCount * 98 * 4, source.length)
console.log('PASS', total, 'triangles in', modelCount, 'local charts,', bytes, 'bytes')
