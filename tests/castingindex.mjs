import { readdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { unpackCasting, template, linkage, positionParts, castingBounds } from '../web/partsweep.js'

// Use the renderer's own decoder, GPU attribute creation and articulation.
// Some archives share a numeric ID with a market item. Decode both files.
const sources = [
  ['art/mill', 10000],
  ['art/soundings', 10000],
  ['media/modules', 200],
  ['media/resonance', 100],
  ['media/drive', 0],
  ['media/assembly', 400],
]
const dir = new URL('../web/', import.meta.url)
const { articles } = JSON.parse(
  await readFile(new URL('../internal/sim/territory.json', import.meta.url), 'utf8'),
)
let count = 0,
  components = 0
const bad = []
for (const [folder, start] of sources) {
  const path = new URL(folder + '/', dir)
  const files = new Set(await readdir(path))
  if (folder === 'art/mill') {
    for (const id of new Set(articles.map((a) => a.art).filter(Boolean))) {
      for (const suffix of ['bin', 'webp'])
        assert.ok(files.has(id + '.' + suffix), 'missing ' + folder + '/' + id + '.' + suffix)
    }
  }
  const binaries = [...files].filter((name) => name.endsWith('.bin')).sort()
  assert.ok(binaries.length, folder)
  for (const name of binaries) {
    try {
      assert.match(name, /^\d+\.bin$/)
      const id = start + Number.parseInt(name, 10)
      const buf = await readFile(new URL(name, path))
      const { parts } = unpackCasting(
        buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
        id,
      )
      const joints = linkage(parts)
      assert.ok(joints.size && joints.size === parts.length)
      for (const key of joints.keys()) assert.ok(typeof key === 'string' && key.trim() && key !== '整机')
      for (const fraction of [0, 0.5, 1]) {
        positionParts(joints, fraction + 1.25, fraction)
        for (const { q, offset } of joints.values())
          assert.ok([...q.toArray(), ...offset.toArray()].every(Number.isFinite))
      }
      const shapes = parts.map(template)
      const { radius, center } = castingBounds(shapes)
      assert.ok(radius > 0 && [radius, ...center.toArray()].every(Number.isFinite))
      for (const shape of shapes) shape.dispose()
      components += parts.length
      count++
    } catch (e) {
      bad.push(folder + '/' + name + ' ' + e.message)
    }
  }
  console.log(folder, binaries.length)
}
assert.deepEqual(bad, [])
console.log('PASS', count, 'casting packets,', components, 'individually addressable components')
