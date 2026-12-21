// Offline texture compiler. See the illustrated geology page for CC0 credits.
// Input: the 2k JPG diffuse, ARM, displacement and OpenGL normal maps
// from Poly Haven. Keep the names from the asset downloads. Sharp is an
// authoring dependency of the handbook, never required by a game server.
import { encode, half } from './blocks.mjs'
import { createRequire } from 'node:module'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const sharp = createRequire(new URL('../site/package.json', import.meta.url))('sharp')
const source = process.argv[2]
const shore = process.argv.includes('--shore')
const name = shore ? 'shingle' : 'bedrock'
const output =
  (process.argv[3] !== '--shore' && process.argv[3]) ||
  new URL('../web/media/descent/' + name + '.bin', import.meta.url)
const ordered = shore
  ? ['ganges_river_pebbles', 'low_tide_rocks']
  : ['cliff_side', 'rock_face_03', 'rocky_terrain_02', 'forest_ground_04']
const hashes = {
  ganges_river_pebbles_diff: '4284c19b6a546c8536a2d5383e5dcdbbae83ab6c2c337c7a0fb25284b0bea419',
  ganges_river_pebbles_nor_gl: 'c73e2ea059f50f25d7f8dd719048d26bc0ca355d3009b0ef806898531231d03b',
  ganges_river_pebbles_arm: '0eff7b74b212195259a5b84daaa06bf57f8d4cb22ff9c568dd89bccc1b0a55dc',
  ganges_river_pebbles_disp: 'b94d0412ba92f1dba019a73f915b2aaffd2737111c605dd9a6ff166f3cb3b536',
  low_tide_rocks_diff: '69c2f628ac3802a55df5c39776bdb9ba0c7d1d8e98c91ef904133c5f203e73fc',
  low_tide_rocks_nor_gl: '608935ab834ee2d51d6489ed21ce6bf1ed87183f7a5c801b25b09246e026a663',
  low_tide_rocks_arm: 'cfcf5e2a2b3a03063a8b5d1bbaf6295a020008f023fde87f7df4969f7c1f0d85',
  low_tide_rocks_disp: '32cec0c89a9d4c8ac627bc356c42f24e60679404a8bbdcf7d7b1812d972d9492',
  cliff_side_arm: '4c7eda3983f14892717baea852690840e6b4f6e7f30fb95f4f2c7c25b1856230',
  cliff_side_diff: 'bc6f92d72eb6383ecc3a1094ed9f5b37efb36ccf83cf29699bb5990e6775afee',
  cliff_side_disp: '33ee73491688bccbdf6c23098c6357c1fa866007859e31a708aa50e1b70e1b7a',
  cliff_side_nor_gl: 'eec5c0bb3daa1ad72f0f9c1d19caf78e84dfedcf3283b35b5a5dcf163718025f',
  forest_ground_04_arm: 'a6086cb5611fabcc3dd4c9ac74bcf6cf8ed5d07e136ebe51255a5a3bea9e42c6',
  forest_ground_04_diff: '24b8aaf4c8547305d80b0e029ec365219ab1b90748d4ca5651bdc9e75bfde5e6',
  forest_ground_04_disp: '2ab943aedc87e4f258db43365c65d9cb834923c85817bc8fc8262397014a35a5',
  forest_ground_04_nor_gl: 'b37ac799ed410976541e0011c246fca254e74eaa3f096ae7a7d74178db5a6d9b',
  rock_face_03_arm: '1921303981d12bccf72dd29d8a8daf823f1d9bb60400b447c64757203c1e2dad',
  rock_face_03_diff: '644ee79df7ffbf5f6afc330b64dd3f33794bab8820915fe61ffe0c88ecfd7ece',
  rock_face_03_disp: '5d24ec5a7f4f7333bcf9c158f63d0059d9a3ba234eeff7570a5f6cf2f4522cd5',
  rock_face_03_nor_gl: 'a498cef4ba6191f6959b6d03fb835263c77271948264a289af24497ab7111dec',
  rocky_terrain_02_arm: '8d658c2836ca4b8e436b29cc4b909ac273289f689cd064c459d7e9ae0d554789',
  rocky_terrain_02_diff: '9b042fe0618ffbc3650592456d7d8d265ba9a1cb5ce802f5f1d86b7ee79508a1',
  rocky_terrain_02_disp: '84a544dad4d12da56962297dbc7c64813c918ca4942cc8b71b5a18799e454c24',
  rocky_terrain_02_nor_gl: '556ed903180a9431b253fc1c334c769dc4615c5c0f4ef1cedf20533ae8409ce8',
}
const width = 1024
async function read(name) {
  const raw = await readFile(join(source, name + '_2k.jpg'))
  assert.equal(createHash('sha256').update(raw).digest('hex'), hashes[name], name)
  const { data, info } = await sharp(raw)
    .toColourspace('srgb')
    .flip()
    .raw()
    .toBuffer({ resolveWithObject: true })
  assert.ok(info.width === 2 * width && info.height === 2 * width && info.channels === 3)
  return data
}
// Linear albedo, roughness and signed average normal XY. Preserve
// orientation by flipping the rows once at the image/texture boundary.
async function material(asset) {
  const [d, n, a, h] = await Promise.all(['diff', 'nor_gl', 'arm', 'disp'].map((k) => read(asset + '_' + k)))
  const texels = new Uint8Array(width * width * 6)
  for (let row = 0, write = 0; row < width; row++) {
    for (let x = 0; x < width; x++) {
      let r = 0,
        g = 0,
        b = 0,
        m = 0,
        u = 0,
        v = 0
      for (let k = 0; k < 4; k++) {
        const i = 3 * ((row * 2 + (k >> 1)) * width * 2 + x * 2 + (k & 1))
        const ambient = (0.18 + 0.82 * (a[i] / 255) ** 1.47) * (0.86 + (0.24 * h[i]) / 255)
        r += d[i] * d[i] * ambient
        g += d[i + 1] * d[i + 1] * ambient
        b += d[i + 2] * d[i + 2] * ambient
        m += a[i + 1]
        u += n[i]
        v += n[i + 1]
      }
      for (const l of [r, g, b]) texels[write++] = Math.min(255, Math.round(Math.sqrt(l * 0.25)))
      for (const l of [m, u, v]) texels[write++] = Math.round(l * 0.25)
    }
  }
  return texels
}
let inputs = []
for (const name of ordered) inputs.push(await material(name))
const albedo = [],
  normal = []
for (let size = width; size >= 1; size >>= 1) {
  const bytes = Math.ceil(size / 4) ** 2 * 16
  const colors = Buffer.alloc(bytes * ordered.length),
    normals = Buffer.alloc(bytes * ordered.length)
  for (let k = 0; k < inputs.length; k++) {
    encode(inputs[k], size, colors, normals, bytes * k)
    if (size > 1) inputs[k] = half(inputs[k], size)
  }
  albedo.push(colors)
  normal.push(normals)
}
const bytes = Buffer.concat([Buffer.from(shore ? 'SWBANK01' : 'SWBED001'), ...albedo, ...normal])
console.log(bytes.length, createHash('sha256').update(bytes).digest('hex'))
await writeFile(output, bytes)
