// The public library ships full geometry. Exercise both index widths,
// odd triangle counts, channel order and the first generation of archives.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { castingArchive, rearrange } from '../web/profilemesh.js'

const backing = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length)
function payload(n, indices) {
  const size = 12 * n
  const data = Buffer.alloc(size + Math.ceil(indices.length / 2) * 4, 0xcd)
  for (let k = 0; k < n; k++) {
    for (let c = 0; c < 3; c++) {
      const values = [32767, -32768, 1, 0, -32767, 0, 32650, -876]
      data.writeInt16LE(values[(2 * c + k) % values.length], 12 * k + c * 2)
    }
    for (let i = 6; i < 12; i++) data[12 * k + i] = i * 7 + 3 * k
  }
  indices.forEach((v, i) => data.writeUInt16LE(v, size + i * 2))
  return data
}
function casting(parts, body) {
  const text = JSON.stringify({ parts })
  const padding = ' '.repeat(-text.length & 3)
  const header = Buffer.from('SWD1    ' + text + padding)
  header.writeUInt32LE(header.length - 8, 4)
  return backing(Buffer.concat([header, body]))
}
const first = payload(65535, [0, 65534, 2, 40000, 1, 0, 2, 39998, 32768])
const body = Buffer.concat([first, payload(3, [1, 2, 0])])
const desc = [
  { vertices: 65535, indices: 9, offset: 0 },
  { vertices: 3, indices: 3, offset: first.length },
]
const original = casting(desc, body),
  stock = original.slice(0)
const zipped = castingArchive(original)
assert.deepEqual(Buffer.from(original), Buffer.from(stock))
assert.equal(Buffer.from(zipped).toString('ascii', 0, 4), 'SWD2')
assert.deepEqual(Buffer.from(castingArchive(zipped, true)), Buffer.from(stock))
assert.equal(castingArchive(original, true), original)
assert.throws(() => castingArchive(zipped))
assert.throws(() => castingArchive(original.slice(0, -1)))
assert.throws(() => castingArchive(original.slice(0, 6)))
for (const invalid of [
  { offset: 8 },
  { vertices: 2 },
  { indices: 4 },
  { indices: 0 },
  { vertices: 65536 },
  { offset: 0.25 },
]) {
  assert.throws(() => castingArchive(casting([{ ...desc[0], ...invalid }, desc[1]], body)))
}
const overrun = casting([{ vertices: 3, indices: 3, offset: 0 }], payload(3, [0, 1, 3]))
assert.throws(() => castingArchive(overrun), /index/)
const badPacked = Buffer.from(
  castingArchive(casting([{ vertices: 3, indices: 3, offset: 0 }], payload(3, [0, 1, 2]))),
)
badPacked[badPacked.length - 8] = 6
assert.throws(() => castingArchive(backing(badPacked), true), /index/)

// Previous files used byte planes for the interleaved coordinates and
// delta planes only for the 32-bit indices. The fourth wear byte is padding.
const prefix = Buffer.alloc(28)
prefix.write('SWF1')
;[3, 3, 3, 0, 0].forEach((v, i) => prefix.writeUInt32LE(v, 4 + 4 * i))
prefix.set([5, 6, 9, 233], 24)
const vertices = payload(3, [])
const planar = Buffer.from(
  Array.from({ length: 36 }, (_, i) => vertices[(i % 3) * 12 + Math.floor(i / 3)]),
)
const oldFile = backing(
  Buffer.concat([prefix, planar, Buffer.from([0, 2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0])]),
)
const ship = Buffer.concat([prefix, vertices, Buffer.from([0, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0])])
assert.deepEqual(Buffer.from(rearrange(oldFile, true)), ship)
const current = rearrange(backing(ship))
assert.equal(Buffer.from(current).toString('ascii', 0, 4), 'SWF2')
assert.deepEqual(Buffer.from(rearrange(current, true)), ship)
assert.throws(() => rearrange(current))
assert.throws(() => rearrange(oldFile.slice(0, -1), true))
const invalid = Buffer.from(ship)
invalid.writeUInt32LE(0xffffffff, invalid.length - 4)
assert.throws(() => rearrange(backing(invalid)), /index/)

const ships = JSON.parse(readFileSync('web/flightline.json')).ships
const stations = JSON.parse(readFileSync('web/fieldbook.json'))
let total = 0
for (const [name, files, transform] of [
  ['hulls', ships.map((s) => 'web/media/hulls/' + s.model + '.bin'), rearrange],
  [
    'buildings',
    Array.from({ length: 14 }, (_, i) => 'web/art/mill/' + (5332 + i) + '.bin'),
    castingArchive,
  ],
  ['facilities', stations.map((r) => 'web/art/mill/' + r.id + '.bin'), castingArchive],
]) {
  let bytes = 0
  for (const path of files) {
    const raw = readFileSync(path)
    const copy = backing(raw)
    const packed = transform(copy)
    assert(raw.equals(Buffer.from(copy)), path + ' source changed')
    const file = gzipSync(packed, { level: 9 })
    const decompressed = backing(gunzipSync(file))
    assert(raw.equals(Buffer.from(transform(decompressed, true))), path + ' archive mismatch')
    bytes += file.length
  }
  console.log(name, files.length, bytes)
  total += bytes
}
console.log('PASS lossless archives, old and new formats, index widths and padding', total)
