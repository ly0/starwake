// RGBA labels and normal maps have linear channels and no colour profile.
import { deflateSync, inflateSync } from 'node:zlib'
import { readFile, writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
function pngChunk(name, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length)
  out.write(name, 4)
  data.copy(out, 8)
  let v = 0xffffffff
  for (let i = 4; i < out.length - 4; i++) {
    v ^= out[i]
    for (let bit = 0; bit < 8; bit++) v = (v >>> 1) ^ (v & 1 ? 0xedb88320 : 0)
  }
  out.writeUInt32BE(~v >>> 0, out.length - 4)
  return out
}

export async function savePNG(file, width, height, raw) {
  assert.equal(raw.length, height * (4 * width + 1))
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(raw, { level: 8 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
  if (process.argv.includes('--check')) {
    const saved = await readFile(file)
    assert(saved.subarray(0, 33).equals(png.subarray(0, 33)))
    assert(
      inflateSync(saved.subarray(41, 41 + saved.readUInt32BE(33))).equals(raw),
      'Regenerate ' + file.pathname,
    )
  } else await writeFile(file, png)
  return png.length
}
