// Each rocky or frozen area has its own palette, and may occur above the forest
// ceiling. Test high plateaux, shared edges, runway exclusion and the
// two-metre post under each clast before reading the real Chrome pass.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { spalls } from '../web/spalls.js'
import { materialLevels } from '../web/bedrock.js'
import { vergeCache, floorSampler } from '../web/stand.js'
import { Crust } from '../web/crust.js'
import { gridBasis } from '../web/heightfield.js'
import { service } from '../web/yardroads.js'
import { chartworld } from './chartworld.mjs'
const ice = process.argv.includes('--ice')
const lava = process.argv.includes('--lava')
const biome = lava ? 'scoria' : ice ? 'brash' : 'playa'
const file = await readFile(new URL('../web/media/descent/' + biome + '.bin', import.meta.url))
assert.equal(
  createHash('sha256').update(file).digest('hex'),
  lava
    ? '7e8b67b66c5c7566c5c40f60ed1b8574f1c85770ae6867216b23d92149b2fe5c'
    : ice
      ? '640ce7251d3f810138a9795028d11bd4ec2d12a574ca1d17d9c1df8a51d0fd3c'
      : '4bd917acccd771fe9f7936fe9304e3aa2715a872465de035233101fa0f48eaa8',
)
const raw = file.buffer.slice(file.byteOffset, file.byteOffset + file.length)
assert.throws(() => materialLevels(raw))
assert.throws(() => materialLevels(raw.slice(0, -1), biome))
assert.throws(() => materialLevels(raw, ice ? 'playa' : 'brash'))
const levels = materialLevels(raw, biome)
let total = 8
for (const chain of levels) {
  assert.equal(chain.length, 11)
  for (const [level, { width, height, data }] of chain.entries()) {
    assert.equal(width, 1024 >> level)
    assert.equal(width, height)
    assert.equal(data.byteLength, 64 * Math.ceil(width / 4) ** 2)
    assert.equal(data.byteOffset, total)
    total += data.byteLength
  }
}
assert.equal(total, file.length)
let faces = 0
for (const seed of [401, 1234, 25214474, 19932187]) {
  const g = spalls(seed, ice, lava)
  const positions = g.attributes.position
  for (let j = 0; j < positions.count; j += 3) {
    const a = new T.Vector3().fromBufferAttribute(positions, j)
    const b = new T.Vector3().fromBufferAttribute(positions, j + 1).sub(a)
    const c = new T.Vector3().fromBufferAttribute(positions, j + 2).sub(a)
    const normal = new T.Vector3().fromBufferAttribute(g.attributes.normal, j)
    assert(b.cross(c).dot(normal) > 1e-8)
    assert(
      lava ? a.y < 0.196 && a.y > -0.143 : ice ? a.y < 0.234 && a.y > -0.142 : a.y < 0.174 && a.y > -0.119,
    )
    assert(a.length() < (ice || lava ? 0.44 : 0.41))
    faces++
  }
  g.dispose()
}
const { chart } = await chartworld(
  lava ? 'cameraProof/cinder' : ice ? 'cameraProof/ice' : 'cameraProof/redsalt',
)
const original = new Crust(chart)
let clasts = 0,
  highest = 0,
  delta = 0,
  minSize = 1,
  maxSize = 0
for (const [at, x, z, polar] of [
  [chart.sites[0].at, 0, 0, false],
  [[Math.PI / 2 - 0.0001, Math.PI - 0.000001], 64, -64, true],
  [[-1.570786, -3.14159], -448, 192, true],
]) {
  const c = polar ? Object.assign(new Crust(chart), { height: () => 2488 }) : original
  const source = vergeCache(c, at, 2)
  const sampler = floorSampler(c, gridBasis(at))
  const first = source.update(x, z, true)
  const strip = source.update(x + 64, z)
  const whole = source.update(x + 64, z, true)
  assert.equal(strip.cells.length, 5)
  assert.equal(whole.cells.length, 25)
  for (const tile of whole.cells) {
    const start = first.cells.concat(strip.cells).find((v) => v.x === tile.x && v.z === tile.z)
    assert.deepEqual(tile, start)
    assert.equal(tile.understory.length, 0)
    const p = tile.instances
    assert.equal(p.length, 3 * tile.inclines.length)
    for (let i = 0; i < p.length; i += 6) {
      const X = p[i] + tile.x,
        Z = p[i + 2] + tile.z,
        y = p[i + 1]
      if (!polar) assert(!service(X, Z))
      const k = c.R / (c.R + y)
      delta = Math.max(delta, Math.abs(sampler.at(X * k, Z * k, 2) - y))
      const scale = p[i + 4]
      const height = (lava ? 0.196 : ice ? 0.234 : 0.174) * scale * (0.812 + 0.164 * p[i + 5])
      highest = Math.max(highest, height)
      minSize = Math.min(minSize, scale)
      maxSize = Math.max(maxSize, scale)
      clasts++
    }
  }
}
assert(clasts > 8000 && delta < 0.0003 && highest < 0.24 && minSize < 0.2 && maxSize > (ice ? 0.93 : 1))
console.log({ faces, total, clasts, highest, delta, minSize, maxSize })
