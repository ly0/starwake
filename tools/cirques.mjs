// Build a continuous residual height field from the public-domain USGS
// 3DEP 1/3 arc second tile n49w122 (August 2025). Input is the 3072x2048
// window at (7680,4096), in little-endian float metres, north edge first.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { join } from 'node:path'

const path = process.argv[2],
  dest = process.argv[3] || process.cwd()
const heights = await readFile(path)
assert.equal(
  createHash('sha256').update(heights).digest('hex'),
  'f480a0e029c41aa1ace71612ed1ea1936057ffaa8a942eb496ac66fc11f04321',
)
const source = new Float32Array(heights.buffer, heights.byteOffset, 3072 * 2048)
const size = 1024,
  width = 768
const limit = (x, n) => Math.min(n - 1, Math.max(0, x))
const index = (x, y) => limit(x, size) + limit(y, size) * size
const smooth = (t) => t * t * (3 - 2 * t)
const mix = (a, b, t) => a + (b - a) * t
// Resample east and north separately. One degree of longitude is
// significantly shorter at this latitude. Average 3 by 2 sub-points.
const base = new Float64Array(size * size)
for (let y = 0; y < size; y++)
  for (let x = 0; x < size; x++) {
    let sum = 0
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 3; i++) {
        const u = 1535.5 + (x - 511.5 + (i - 1) / 3) * (20 / 6.84)
        const v = 1023.5 + (y - 511.5 + (j - 0.5) / 2) * (20 / 10.3)
        const k = Math.floor(v) * 3072 + Math.floor(u)
        const a = u % 1
        sum += mix(mix(source[k], source[k + 1], a), mix(source[k + 3072], source[k + 3073], a), v % 1)
      }
    }
    base[x + y * size] = sum / 6
  }
// Keep the metre scale. Fold opposite edges through a 256-cell strip.
function delta(x, y) {
  return base[index(x, y)] - 1520
}
const bytes = Buffer.alloc(width * width * 2)
for (let y = 0; y < width; y++)
  for (let x = 0; x < width; x++) {
    const u = smooth(Math.min(1, x / (size - width)))
    const v = smooth(Math.min(1, y / (size - width)))
    const height = mix(
      mix(delta(x + width, y + width), delta(x, y + width), u),
      mix(delta(x + width, y), delta(x, y), u),
      v,
    )
    bytes.writeInt16LE(Math.round(height * 16), (y * width + x) * 2)
  }
const digest = createHash('sha256').update(bytes).digest('hex')
const module = `// Generated with tools/cirques.mjs from public-domain USGS 3DEP height data.
// Sixteenths of a metre, little-endian. Matches the embedded physics field.
// SHA-256 ${digest}
const str=atob(
${bytes
  .toString('base64')
  .match(/.{1,4096}/g)
  .map((l) => "  '" + l + "'")
  .join(' +\n')}
)
export const reliefField=new Int16Array(768*768)
for(let i=0;i<reliefField.length;i++)reliefField[i]=str.charCodeAt(2*i)|(str.charCodeAt(2*i+1)<<8)
`
await writeFile(join(dest, 'web/cirques.js'), module)
await writeFile(join(dest, 'internal/sim/cirques.bin'), bytes)
console.log(bytes.length, digest)
