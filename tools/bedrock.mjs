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
const playa = process.argv.includes('--playa')
assert(!(playa && shore))
const name = playa ? 'playa' : shore ? 'shingle' : 'bedrock'
const output =
  (!process.argv[3]?.startsWith('--') && process.argv[3]) ||
  new URL('../web/media/descent/' + name + '.bin', import.meta.url)
const ordered = playa
  ? ['marble_cliff_05', 'rock_boulder_dry', 'dry_ground_rocks', 'cracked_red_ground']
  : shore
    ? ['ganges_river_pebbles', 'low_tide_rocks']
    : ['cliff_side', 'rock_face_03', 'rocky_terrain_02', 'forest_ground_04']
const hashes = {
  marble_cliff_05_arm: 'fce24f3c8de2096d58da03f2e1cd22cfe65af97de81247c23db03e7334cda7b0',
  marble_cliff_05_diff: '3b3cc8260290b381a0625047d8c6220f2a4ce7b1d1c7613c41cf2180288e7518',
  marble_cliff_05_disp: 'ddd73ee439e87be54731826216a1ab5603616ca352a197c0b2b7c52faed3b87a',
  marble_cliff_05_nor_gl: '98ba11141e4d6e7e12430ac1c88f388935736b68e35b7db63db9d377e9b035a3',
  rock_boulder_dry_arm: '9ef398eebef2a9477daa6a260ebe85003de0790bb7d8f7e5fd0d80b6943ea70e',
  rock_boulder_dry_diff: 'c66de7f7b48ef1ba542c17af780787ca6d43da2160a46ff3544dd9fcdf65ca30',
  rock_boulder_dry_disp: 'e8ef6d94411f6b8396425426c08d9848feb0c81ac29c4a6acae28342786f17a1',
  rock_boulder_dry_nor_gl: '72a3c96d563fc17ac36c568802e106222e6480512d98e07318e1f431cea33dd6',
  dry_ground_rocks_arm: 'b50476ee925418fe81560bc0b2cb709f7f2d0309eed4e4ada89c6f47330f018f',
  dry_ground_rocks_diff: 'ebfb8b98b48a4fcafac354d1e206944824c549e93ea6d977f69664f0dc3dbb6a',
  dry_ground_rocks_disp: 'a0fea34701a09a6d073768ac35d3b979e7ec7befb1fdc83976cd15f8eaeca63e',
  dry_ground_rocks_nor_gl: '6e4d9e19c8fb010aaebf7b95105d8b501c08590a0e03e0dbcc8cf98886edae4e',
  cracked_red_ground_arm: 'b7fed827ba46fb798baa2cf978c096ad31c76c81fa16b6e44589f00aa7c665b4',
  cracked_red_ground_diff: 'c8ad67508a7bd54c7490a8b7d619b09b3c48a1fb7794c99fde286407272f2db0',
  cracked_red_ground_disp: 'f6d020181b2ef55341bb6dfb6c5eef0bda647ed8cd0d58ba4680493258e21704',
  cracked_red_ground_nor_gl: '53b92d5436f6c5faadf0f43a2e49541a68d6416e1b47c68938f3093ec16defc5',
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
const bytes = Buffer.concat([
  Buffer.from(playa ? 'SWPLAY01' : shore ? 'SWBANK01' : 'SWBED001'),
  ...albedo,
  ...normal,
])
console.log(bytes.length, createHash('sha256').update(bytes).digest('hex'))
await writeFile(output, bytes)
