// Shared offline BC3 and BC5 encoder for six-channel terrain and foliage.
export function half(source, size) {
  const result = new Uint8Array((size * size * 6) / 4)
  let offset = 0
  for (let y = 0; y < size; y += 2) {
    for (let x = 0; x < size; x += 2) {
      for (let j = 0; j < 6; j++) {
        const q = (y * size + x) * 6 + j
        const r = q + size * 6
        let a = source[q],
          b = source[q + 6],
          c = source[r],
          d = source[r + 6]
        let v = j < 3 ? Math.sqrt((a * a + b * b + c * c + d * d) * 0.25) : (a + b + c + d) * 0.25
        result[offset++] = Math.round(v)
      }
    }
  }
  return result
}
// One unsigned BC4 endpoint pair and sixteen three-bit indices. Small
// blocks repeat the texel on their remaining rows and columns.
function bc4(b, channel, dst, start) {
  let lo = 255,
    hi = 0
  for (let i = channel; i < 96; i += 6) {
    lo = Math.min(lo, b[i])
    hi = Math.max(hi, b[i])
  }
  dst[start] = hi
  dst[start + 1] = lo
  if (hi === lo) return
  const step = 7 / (hi - lo)
  for (let k = 0; k < 16; k++) {
    const code = Math.round((hi - b[k * 6 + channel]) * step)
    const key = code === 0 ? 0 : code === 7 ? 1 : code + 1
    const p = start + 2 + ((k * 3) >> 3),
      s = (k * 3) & 7
    dst[p] |= key << s
    if (s > 5) dst[p + 1] |= key >> (8 - s)
  }
}
const rgb565 = (p, i) =>
  Math.round((p[i] * 31) / 255) * 2048 +
  Math.round((p[i + 1] * 63) / 255) * 32 +
  Math.round((p[i + 2] * 31) / 255)
const r5 = (v) => ((v >> 11) * 255) / 31
const g6 = (v) => (((v >> 5) & 63) * 255) / 63
const b5 = (v) => ((v & 31) * 255) / 31
function bc3(b, dst, start) {
  bc4(b, 3, dst, start)
  // Nearby stone samples differ mainly in brightness. Pick endpoints
  // on the luma axis, then use the closest quantised colour in RGB.
  let lo = 1e6,
    hi = -1,
    j = 0,
    k = 0
  for (let i = 0; i < 96; i += 6) {
    const lum = b[i] * 3 + b[i + 1] * 6 + b[i + 2]
    if (lum > hi) {
      k = i
      hi = lum
    }
    if (lum < lo) {
      j = i
      lo = lum
    }
  }
  let a = rgb565(b, k),
    z = rgb565(b, j)
  if (z > a) [a, z] = [z, a]
  dst.writeUInt16LE(a, start + 8)
  dst.writeUInt16LE(z, start + 10)
  const r = r5(a),
    g = g6(a),
    f = b5(a)
  const dr = r - r5(z),
    dg = g - g6(z),
    db = f - b5(z)
  const t = 3 / Math.max(1, 3 * dr * dr + 6 * dg * dg + db * db)
  for (let i = 0; i < 16; i++) {
    const p = i * 6
    const u = ((r - b[p]) * dr * 3 + (g - b[p + 1]) * dg * 6 + (f - b[p + 2]) * db) * t
    const code = u < 0.5 ? 0 : u < 1.5 ? 2 : u < 2.5 ? 3 : 1
    dst[start + 12 + (i >> 2)] |= code << ((i & 3) * 2)
  }
}
export function encode(d, size, colors, normals, offset) {
  const buf = new Uint8Array(96)
  for (let y = 0; y < size; y += 4) {
    for (let x = 0; x < size; x += 4) {
      for (let k = 0; k < 16; k++) {
        const i = (((y + (k >> 2)) % size) * size + ((x + (k & 3)) % size)) * 6
        for (let j = 0; j < 6; j++) buf[k * 6 + j] = d[i + j]
      }
      bc3(buf, colors, offset)
      bc4(buf, 4, normals, offset)
      bc4(buf, 5, normals, offset + 8)
      offset += 16
    }
  }
}
