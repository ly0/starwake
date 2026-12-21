// Periodic 3-D fields, packed RG8. Voxel centres are offset by half a
// texel so the wrap filter reconstructs the same slope from both sides.
// Run with node tools/cloudcells.mjs to reproduce the volume.
import { writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
const size = 80
function jitter(x, y, z, k) {
  let b = Math.imul(329067267, x) ^ Math.imul(568759493, y) ^ Math.imul(22553321, z) ^ k
  b = Math.imul(b ^ (b >>> 16), 2246822507)
  b = Math.imul(b ^ (b >>> 13), 3266489909)
  return ((b ^ (b >>> 16)) >>> 0) / 4294967296
}
function volume(n, seed) {
  const s = n + 2
  const f = new Float64Array(s * s * s * 3)
  for (let h = -1; h <= n; h++)
    for (let j = -1; j <= n; j++)
      for (let i = -1; i <= n; i++) {
        const x = (i + n) % n,
          y = (j + n) % n,
          z = (h + n) % n
        const at = ((h + 1) * s * s + (j + 1) * s + i + 1) * 3
        f[at] = i + 0.035 + 0.93 * jitter(x, y, z, seed)
        f[at + 1] = j + 0.035 + 0.93 * jitter(x, y, z, seed + 671)
        f[at + 2] = h + 0.035 + 0.93 * jitter(x, y, z, seed + 1177)
      }
  return (a, b, c) => {
    const x = a * n,
      y = b * n,
      z = c * n
    const k = (Math.floor(z) * s * s + Math.floor(y) * s + Math.floor(x)) * 3
    let near = 1
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 3; col++) {
        const p = k + 3 * s * (row * s + col)
        for (let i = p; i < p + 9; i += 3) {
          const dx = x - f[i],
            dy = y - f[i + 1],
            dz = z - f[i + 2]
          near = Math.min(near, dx * dx + dy * dy + dz * dz)
        }
      }
    return 1 - Math.sqrt(near)
  }
}
export function weatherCells() {
  const fields = [volume(4, 67181), volume(7, 81917), volume(13, 91671), volume(23, 741)]
  const bytes = new Uint8Array(size ** 3 * 2)
  let p = 0
  for (let k = 0; k < size; k++)
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const x = (i + 0.5) / size,
          y = (j + 0.5) / size,
          z = (k + 0.5) / size
        const a = fields[0](x, y, z),
          b = fields[1](x, y, z),
          c = fields[2](x, y, z),
          d = fields[3](x, y, z)
        bytes[p++] = Math.round(255 * (0.63 * a + 0.27 * b + 0.1 * c))
        bytes[p++] = Math.round(255 * (0.64 * c + 0.36 * d))
      }
  return bytes
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = weatherCells()
  await writeFile(process.argv[2] || 'web/media/descent/cells.bin', out)
  console.log(out.length, 'bytes')
}
