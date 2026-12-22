// Offline compiler for CC0 scans. Sources and credits in docs/woodlot-330.md and docs/regolith-356.md.
// glTF positions are metres, Y up. Keep the local roots of each separate
// specimen, discarding only the display translations of the source set.
import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
import { MeshoptSimplifier as optimizer } from 'three/addons/libs/meshopt_simplifier.module.js'
import { encode, half } from './blocks.mjs'

const sharp = createRequire(new URL('../site/package.json', import.meta.url))('sharp')
const lunar = process.argv[2] === '--lunar'
const folder = process.argv[lunar ? 3 : 2],
  dest =
    process.argv[lunar ? 4 : 3] ||
    new URL('../web/media/descent/' + (lunar ? 'rubble' : 'thicket') + '.bin', import.meta.url)
const size = 2048
// Name, tile origin, resolution, alpha, triangle target per specimen.
const sources = lunar
  ? Array.from({ length: 7 }, (_, i) => [
      'moon_rock_0' + (1 + i),
      i < 2 ? i * 1024 : ((i - 2) % 4) * 512,
      i < 2 ? 0 : 1024 + Math.floor((i - 2) / 4) * 512,
      i < 2 ? 1024 : 512,
      false,
    ])
  : [
      ['fern_02', 0, 0, 1024, true, 620],
      ['shrub_02', 1024, 0, 1024, true, 1060],
      ['rock_moss_set_01', 0, 1024, 1024, false, 236],
      ['dead_tree_trunk', 1024, 1024, 512, false, 970],
      ['tree_stump_01', 1536, 1024, 512, false, 820],
    ]
const inputHash = createHash('sha256')
async function asset(dir, path) {
  const bytes = await readFile(join(folder, dir, path))
  inputHash.update(bytes)
  return bytes
}

const blocks = new Uint8Array(size * size * 6)
async function plate([name, x, y, w, foliage]) {
  const pixels = async (key, channels = 3) => {
    const file = await asset(name, 'textures/' + name + '_' + key + '_1k.jpg')
    const map = sharp(file).resize(w, w, { kernel: 'lanczos3' })
    const data = await (channels === 1 ? map.greyscale() : map.toColourspace('srgb')).raw().toBuffer()
    assert.equal(data.length, channels * w * w)
    return data
  }
  const rgb = await pixels('diff'),
    bump = await pixels('nor_gl')
  const arm = name === 'rock_moss_set_01' ? null : await pixels('arm')
  const mask = foliage ? await pixels('alpha', 1) : null
  for (let v = 0; v < w; v++)
    for (let u = 0; u < w; u++) {
      const i = v * w + u,
        o = ((v + y) * size + u + x) * 6
      const ambient = arm ? 0.38 + (0.62 * arm[i * 3]) / 255 : 1
      for (let c = 0; c < 3; c++) blocks[o + c] = Math.round(rgb[3 * i + c] * ambient)
      blocks[o + 3] = mask ? mask[i] : lunar ? arm[i * 3 + 1] : 255
      blocks[o + 4] = bump[3 * i]
      blocks[o + 5] = bump[3 * i + 1]
    }
}
const meshes = []
async function compile(entry) {
  const [name, x, y, w, leaf, budget] = entry
  const doc = JSON.parse(await asset(name, name + '_1k.gltf'))
  const bin = await asset(name, name + '.bin')
  assert.equal(doc.buffers[0].byteLength, bin.byteLength)
  const channel = (id) => {
    const a = doc.accessors[id]
    const view = doc.bufferViews[a.bufferView]
    const Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType]
    assert.ok(Type && !view.byteStride && !a.sparse)
    const count = a.count * { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type]
    return new Type(bin.buffer, bin.byteOffset + (view.byteOffset || 0) + (a.byteOffset || 0), count)
  }
  for (const {
    primitives: [p],
  } of lunar ? doc.meshes.slice(0, 1) : doc.meshes) {
    const position = channel(p.attributes.POSITION)
    const uv = channel(p.attributes.TEXCOORD_0),
      normal = channel(p.attributes.NORMAL)
    const index = channel(p.indices)
    assert.equal(position.length, normal.length)
    assert.equal(uv.length, (position.length / 3) * 2)
    // Respect UV islands on cutout foliage. Leaves with very little
    // area can be pruned at a distance. Keep the original normals so
    // the scan's baked lighting does not facet the reduced rocks.
    for (const limit of lunar ? [1184, 378, 92] : [budget]) {
      const [indices, err] = optimizer.simplifyWithAttributes(
        index,
        position,
        3,
        uv,
        2,
        leaf ? [0.075, 0.075] : [0.015, 0.015],
        null,
        Math.min(limit * 3, index.length),
        0.125,
        ['Prune'],
      )
      const remap = new Map()
      const order = Uint16Array.from(indices, (i) => {
        if (!remap.has(i)) remap.set(i, remap.size)
        return remap.get(i)
      })
      assert.ok(remap.size < 65536 && order.length < 65536)
      const data = Buffer.alloc(4 + remap.size * 16 + order.length * 2)
      data.writeUInt16LE(remap.size)
      data.writeUInt16LE(order.length, 2)
      for (const [id, n] of remap) {
        const at = 4 + 16 * n
        for (let d = 0; d < 3; d++) {
          data.writeInt16LE(Math.round(position[id * 3 + d] * 8192), at + d * 2)
          data.writeInt16LE(Math.round(normal[id * 3 + d] * 32767), at + 6 + d * 2)
        }
        for (let d = 0; d < 2; d++) {
          const t = Math.max(3, Math.min(w - 3, uv[id * 2 + d] * w)) + (d ? y : x)
          data.writeUInt16LE(Math.round((t * 65535) / size), at + 12 + d * 2)
        }
      }
      for (let i = 0; i < order.length; i++) data.writeUInt16LE(order[i], 4 + remap.size * 16 + i * 2)
      console.log(
        name,
        meshes.length,
        index.length / 3,
        order.length / 3,
        remap.size,
        Math.round(err * 1e5) / 1e5,
      )
      meshes.push(data)
    }
  }
  await plate(entry)
}
await optimizer.ready
for (const model of sources) await compile(model)
const input = inputHash.digest('hex')
assert.equal(
  input,
  lunar
    ? 'b8ee8452fa9072ca886b72ee130fdf68c97bc846bc9ee2ddb60681f3299c57b1'
    : 'ffce53fae6ab93abe174c607d1ab85946469d2ba794d82fb1164a5fb8e8d656d',
)
assert.equal(meshes.length, lunar ? 21 : 16)
if (!lunar) {
  // Use the unused quarter below the wood scans. Bake a wrapping border
  // into the 512 square so sampler filtering never reaches the neighbour.
  async function bark(channel, expected) {
    const bytes = await readFile(join(folder, 'pine_bark_' + channel + '_1k.jpg'))
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected)
    return sharp(bytes).resize(480, 480).toColourspace('srgb').raw().toBuffer()
  }
  const rind = await bark('diff', '89ddfbff0388d30caff902ba600cdf75eb1e651ca71ece6594b5a9b27abb47ab')
  const slope = await bark('nor_gl', '666e5f175a010f12577687dd8029125bff99110e6a97958afb295b34266437db')
  for (let y = 0; y < 512; y++)
    for (let x = 0; x < 512; x++) {
      const from = 3 * (((y + 464) % 480) * 480 + ((x + 464) % 480))
      const off = 6 * ((y + 1536) * size + 1024 + x)
      for (let j = 0; j < 3; j++) blocks[off + j] = rind[from + j]
      blocks[off + 3] = 255
      blocks[off + 4] = slope[from]
      blocks[off + 5] = slope[from + 1]
    }
}
const colors = [],
  normals = []
for (let n = size, pixels = blocks; n >= 1; n >>= 1) {
  const length = Math.ceil(n / 4) ** 2 * 16
  const rgb = Buffer.alloc(length),
    normal = Buffer.alloc(length)
  encode(pixels, n, rgb, normal, 0)
  colors.push(rgb)
  if (lunar || n <= 1024) normals.push(normal)
  if (n > 1) pixels = half(pixels, n)
}
const result = Buffer.concat([Buffer.from(lunar ? 'SWMOON01' : 'SWGLEN01'), ...meshes, ...colors, ...normals])
console.log(result.length, createHash('sha256').update(result).digest('hex'))
await writeFile(dest, result)
