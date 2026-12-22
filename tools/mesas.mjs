// Derive an independent shelf from the public-domain USGS 3DEP
// 1/3 arc second tile n39w110 (July 2026). Use the 3072x2560 window
// at (0,6144), north edge first, little-endian float metres.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { join } from 'node:path'

const path = process.argv[2],
  dest = process.argv[3] || process.cwd()
const heights = await readFile(path)
assert.equal(
  createHash('sha256').update(heights).digest('hex'),
  'b802f012c547b814080f813645f8b7f7654ed0bfb37a16e58b46ac39c3f31ad6',
)
const source = new Float32Array(heights.buffer, heights.byteOffset, 3072 * 2560)
const size = 1024,
  width = 768
const limit = (x, n) => Math.min(n - 1, Math.max(0, x))
const index = (x, y) => limit(x, size) + limit(y, size) * size
const smooth = (t) => t * t * (3 - 2 * t)
const mix = (a, b, t) => a + (b - a) * t
// Resample east and north separately. One degree of longitude is
// significantly shorter at this latitude. Average 3 by 3 sub-points.
const base = new Float64Array(size * size)
for (let y = 0; y < size; y++)
  for (let x = 0; x < size; x++) {
    let sum = 0
    for (let j = 0; j < 3; j++) {
      for (let i = 0; i < 3; i++) {
        const u = 1535.5 + (x - 511.5 + (i - 1) / 3) * (23.5 / 8.1)
        const v = 1279.5 + (y - 511.5 + (j - 1) / 3) * (23.5 / 10.3)
        const k = Math.floor(v) * 3072 + Math.floor(u)
        const a = u % 1
        sum += mix(mix(source[k], source[k + 1], a), mix(source[k + 3072], source[k + 3073], a), v % 1)
      }
    }
    base[x + y * size] = sum / 9
  }
// Keep the metre scale. Fold opposite edges through a 256-cell strip.
function delta(x, y) {
  return base[index(x, y)] - 1180
}
const field = new Float64Array(width * width)
for (let y = 0; y < width; y++)
  for (let x = 0; x < width; x++) {
    const u = smooth(Math.min(1, x / (size - width)))
    const v = smooth(Math.min(1, y / (size - width)))
    const height = mix(
      mix(delta(x + width, y + width), delta(x, y + width), u),
      mix(delta(x + width, y), delta(x, y), u),
      v,
    )
    field[y * width + x] = height
  }
// A shear face can fall a hundred metres in a single cell. Constrain
// talus before multiplying the vertical relief and carving the ledges.
// Share excess height between both neighbours, alternating sweep order.
// Traverse the toroidal seam just like an interior edge.
const grade = 18
function settle(p, q, run) {
  const drop = field[p] - field[q]
  const excess = Math.abs(drop) - grade * run
  if (excess <= 0) return 0
  const move = Math.sign(drop) * excess * 0.5
  field[p] -= move
  field[q] += move
  return excess
}
let largest = Infinity
for (let pass = 0; pass < 512 && largest > 0.02; pass++) {
  largest = 0
  for (let i = 0; i < field.length; i++) {
    const p = pass % 2 ? field.length - 1 - i : i,
      x = p % width,
      y = p - x
    const south = (y + width) % field.length
    const right = (x + 1) % width,
      left = x ? x - 1 : width - 1
    largest = Math.max(
      largest,
      settle(p, y + right, 1),
      settle(p, south + x, 1),
      settle(p, south + right, Math.SQRT2),
      settle(p, south + left, Math.SQRT2),
    )
  }
}
console.log('Residual grade error (metres)', largest)
assert(largest < 0.03)
const bytes = Buffer.alloc(field.length * 2)
for (let p = 0; p < field.length; p++) bytes.writeInt16LE(Math.round(field[p] * 16), p * 2)
const digest = createHash('sha256').update(bytes).digest('hex')
// Small lateral differences dominate the flat mesa caps. Zig-zag
// encode the row deltas as unsigned LEB128 to keep the module small.
// Only a chart that enters a dry district allocates the decoded field.
const deltas = []
for (let y = 0; y < width; y++) {
  let last = 0
  for (let x = 0; x < width; x++) {
    const value = bytes.readInt16LE(2 * (width * y + x))
    const delta = value - last
    let v = (delta << 1) ^ (delta >> 31)
    while (v > 127) {
      deltas.push((v & 127) | 128)
      v >>>= 7
    }
    deltas.push(v)
    last = value
  }
}
const module = `// Generated from USGS 3DEP with tools/mesas.mjs.
// Sixteenths of a metre. Decoded field SHA-256 ${digest}
let values
export function mesaField(){
 if(values)return values
 const raw=atob(
${Buffer.from(deltas)
  .toString('base64')
  .match(/.{1,4096}/g)
  .map((line) => "  '" + line + "'")
  .join(' +\n')}
 )
 const cells=new Int16Array(768*768)
 let idx=0,post=0
 for(let i=0;i<cells.length;i++){
    let d=0,shift=0,code
    do{
      if(idx===raw.length||shift>14)throw Error('Invalid canyon data')
      code=raw.charCodeAt(idx++)
      d|=(code&127)<<shift
      shift+=7
    }while(code&128)
    if(i%768===0)post=0
    post+=(d>>>1)^-(d&1)
    cells[i]=post
 }
 if(idx!==raw.length)throw Error('Unexpected canyon data')
 values=cells
 return values
}
`
await writeFile(join(dest, 'web/mesas.js'), module)
await writeFile(join(dest, 'internal/sim/mesas.bin'), bytes)
console.log(bytes.length, deltas.length, digest)
