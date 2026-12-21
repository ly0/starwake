import assert from 'node:assert/strict'
import * as T from 'three'
import { readFile } from 'node:fs/promises'
import { weatherCells } from '../tools/cloudcells.mjs'
import { cellTexture, cloudVolume, underHorizon } from '../web/billow.js'

const bytes = new Uint8Array(await readFile(new URL('../web/media/descent/cells.bin', import.meta.url)))
assert.deepEqual(bytes, weatherCells())
assert.throws(() => cellTexture(bytes.subarray(2)))
const tex = cellTexture(bytes)
assert.equal(tex.image.data, bytes)
assert.equal(tex.format, T.RGFormat)
assert.equal(tex.generateMipmaps, true)
assert.equal(tex.minFilter, T.LinearMipmapLinearFilter)
for (const dir of ['wrapS', 'wrapT', 'wrapR']) assert.equal(tex[dir], T.RepeatWrapping)
tex.dispose()
assert.equal(await cloudVolume({ terrain: 7, solid: true, chart: { air: 0 } }), null)
assert.equal(await cloudVolume({ terrain: 0, solid: false, chart: { air: 1 } }), null)
assert.equal(await cloudVolume({ terrain: 6, solid: true, chart: { air: 1 } }), null)

// Compare all three wrap planes with the interior. A one-voxel jump at
// the texture seam would be visible as a repeating straight wall.
const edge = 80
let axes = 0
for (let channel = 0; channel < 2; channel++) {
  for (const step of [1, edge, edge * edge]) {
    let crossing = 0,
      internal = 0,
      mean = 0
    for (let i = 0; i < edge ** 3; i++) {
      const q = bytes[2 * i + channel]
      mean += q
      if (Math.floor(i / step) % edge === edge - 1)
        crossing += Math.abs(q - bytes[(i - (edge - 1) * step) * 2 + channel])
      else internal += Math.abs(q - bytes[2 * (i + step) + channel])
    }
    const ratio = (crossing * (edge - 1)) / internal
    console.log({ channel, step, ratio, mean: mean / edge ** 3 })
    assert.ok(ratio > 0.81 && ratio < 1.17)
    assert.ok(mean / edge ** 3 > 100 && mean / edge ** 3 < 151)
    axes++
  }
}
assert.equal(axes, 6)

// Compare the corner test against a grid of pixel rays. A single ray
// clearing the horizon must retain the pass, at any aspect or bank.
let skipped = 0,
  visible = 0
const eye = new T.Vector3(-89, 0, 111)
const radius = 5631000,
  dir = new T.Vector3()
for (const height of [5, 750, 2769, 2770, 5100]) {
  for (const width of [0.37, 0.645, 1.08])
    for (const bank of [0, 1.22, 2.79]) {
      for (let i = -31; i <= 31; i++) {
        const spin = new T.Matrix4().makeRotationFromEuler(new T.Euler(i * 0.05, 1.3, bank, 'YXZ'))
        const ray = new T.Matrix3()
          .setFromMatrix4(spin)
          .multiply(new T.Matrix3().set(width, 0, -0.178, 0, 0.451, 0.035, 0, 0, 1))
        const skip = underHorizon(ray, eye, height, radius)
        let off = height >= 2770
        for (let k = 0; k <= 12; k++)
          for (let j = 0; j <= 12; j++) {
            dir
              .set((k - 6) / 6, (j - 6) / 6, -1)
              .applyMatrix3(ray)
              .normalize()
            const dot = dir.x * eye.x + dir.y * (radius + height) + dir.z * eye.z
            if (dot >= 0 || dot * dot <= height * (2 * radius + height) + eye.x ** 2 + eye.z ** 2) off = true
          }
        assert.equal(skip, !off)
        if (skip) skipped++
        else visible++
      }
    }
}
console.log({ skipped, visible })
assert.ok(skipped > 200 && visible > 1000)
