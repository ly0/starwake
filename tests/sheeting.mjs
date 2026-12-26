import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { compress, reliefPlate } from '../tools/sheeting.mjs'
import { jointedStone } from '../web/sheeting.js'
import { materialLevels, bindBedrock } from '../web/bedrock.js'

// Both previews and regular pilots consume this exact compressed plate.
const buffer = await readFile(new URL('../web/media/descent/sheeting.bin', import.meta.url))
const texels = reliefPlate()
const bytes = compress(texels)
assert(bytes.equals(buffer))
const substrate = await readFile(new URL('../web/media/descent/bedrock.bin', import.meta.url))
const cliffs = materialLevels(buffer, 'sheeting')
const soil = materialLevels(substrate)
assert.throws(() => materialLevels(buffer.subarray(1), 'sheeting'))
assert.throws(() => materialLevels(new Uint8Array(buffer.length), 'sheeting'))
assert.throws(() => materialLevels(buffer, 'rind'))
assert.equal(jointedStone([soil, null]), soil)
assert.equal(jointedStone([null, cliffs]), null)
const stack = jointedStone([soil, cliffs])
let joined = 0
for (let k = 0; k < 2; k++) {
  assert.equal(stack[k].length, 11)
  for (let j = 0; j <= 10; j++) {
    const { width, height, data } = stack[k][j]
    const size = 16 * Math.ceil(width / 4) ** 2
    assert.equal(width, 1024 >> j)
    assert.equal(height, width)
    assert.equal(data.length, size * 5)
    assert.equal(soil[k][j].data.length, size * 4)
    assert.deepEqual(data.subarray(0, size * 4), soil[k][j].data)
    assert.deepEqual(data.subarray(size * 4), cliffs[k][j].data)
    joined += data.length
  }
}
const renderer = { extensions: { has: () => true }, capabilities: { getMaxAnisotropy: () => 12 } }
for (const [layers, n] of [
  [soil, 4],
  [stack, 5],
  [soil, 4],
]) {
  const view = bindBedrock(renderer, layers)
  let retired = 0
  for (const key of ['alpineTiles', 'alpineSlope']) {
    const t = view.uniforms[key].value
    assert.equal(t.image.depth, n)
    assert.equal(t.mipmaps.length, 11)
    assert.equal(t.anisotropy, 8)
    t.addEventListener('dispose', () => retired++)
  }
  view.dispose()
  assert.equal(retired, 2)
}
// Validate slopes from the height channel, including all four wrap
// boundaries. Each quantized depth can err by half of one code.
const mask = 1023
function elevation(x, y) {
  return (texels[6 * ((y & mask) * 1024 + (x & mask)) + 3] * 7.45) / 255
}
let checks = 0,
  peak = 0,
  range = [255, 0],
  extreme = 0
for (let y = 0; y < 1024; y++)
  for (let x = 0; x < 1024; x++) {
    const i = (y * 1024 + x) * 6,
      depth = texels[i + 3]
    range[0] = Math.min(range[0], depth)
    range[1] = Math.max(range[1], depth)
    for (const [j, a, b] of [
      [4, 1, 0],
      [5, 0, 1],
    ]) {
      const slope = (elevation(x + a, y + b) - elevation(x - a, y - b)) / ((2 * 248) / 1024)
      const target = Math.min(255, Math.max(0, 255 * (0.502 + 0.34 * slope)))
      if (texels[i + j] === 255 || texels[i + j] === 0) extreme++
      const error = Math.abs(target - texels[i + j])
      peak = Math.max(peak, error)
      checks++
    }
  }
assert(range[0] > 0 && range[1] < 255)
assert(range[1] - range[0] > 195)
assert(extreme < 0.003 * checks)
assert(peak <= 0.5 + (0.34 * 7.45 * 1024) / (2 * 248) + 0.0001)
console.log({ range, checks, peak, extreme, joined })
