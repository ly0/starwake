// Reversible transforms for the public 3D catalogues. Gzip sees separate
// byte planes instead of interleaved positions, normals and paint. Geometry
// and the casting's original CRC must survive the trip without requantizing.
const SWF1 = 0x31465753,
  SWF2 = 0x32465753
const SWD1 = 0x31445753,
  SWD2 = 0x32445753
function input(data, min) {
  if (!(data instanceof ArrayBuffer) || data.byteLength < min || data.byteLength > 24 * 1024 * 1024)
    throw Error('Invalid model length')
  return new Uint8Array(data)
}
function requireField(ok) {
  if (!ok) throw Error('Invalid model header')
}
function padded(bytes) {
  return Math.ceil(bytes / 4) * 4
}
function fold(n) {
  return (n << 1) ^ (n >> 31)
}
function unfold(n) {
  return (n >>> 1) ^ -(n & 1)
}

// Signed coordinates and casting indices can traverse the full 16-bit
// range. Wrap differences to signed 16 bits, then accumulate modulo 65536.
function coordinates(src, dst, at, n, unpack) {
  for (let axis = 0; axis < 6; axis += 2) {
    const low = at + axis * n,
      high = low + n
    let previous = 0
    for (let i = 0; i < n; i++) {
      const k = at + i * 12 + axis
      if (unpack) {
        previous = (previous + unfold(src[low + i] | (src[high + i] << 8))) & 65535
        dst[k] = previous
        dst[k + 1] = previous >>> 8
      } else {
        const sample = src[k] | (src[k + 1] << 8)
        const delta = fold(((sample - previous) << 16) >> 16)
        previous = sample
        dst[low + i] = delta
        dst[high + i] = delta >>> 8
      }
    }
  }
}

function layer(src, dst, at, n, m, bytes, unpack, legacy = false) {
  const faces = at + n * 12
  const next = faces + padded(m * bytes)
  requireField(
    Number.isSafeInteger(n) &&
      Number.isSafeInteger(m) &&
      n >= 0 &&
      m >= 0 &&
      m % 3 === 0 &&
      n <= (bytes === 2 ? 65535 : src.length / 12) &&
      next <= src.length,
  )
  if (!legacy) coordinates(src, dst, at, n, unpack)
  for (let c = legacy ? 0 : 6; c < 12; c++) {
    const plane = at + n * c
    for (let i = 0; i < n; i++) {
      const k = at + 12 * i + c
      if (unpack) dst[k] = src[plane + i]
      else dst[plane + i] = src[k]
    }
  }
  let previous = 0
  for (let i = 0; i < m; i++) {
    const k = faces + bytes * i,
      q = faces + i
    let index
    if (unpack) {
      let delta = src[q] | (src[q + m] << 8)
      if (bytes === 4) delta |= (src[q + 2 * m] << 16) | (src[q + 3 * m] << 24)
      index = previous + unfold(delta)
      if (bytes === 2) index &= 65535
      dst[k] = index
      dst[k + 1] = index >>> 8
      if (bytes === 4) {
        dst[k + 2] = index >>> 16
        dst[k + 3] = index >>> 24
      }
    } else {
      index = src[k] | (src[k + 1] << 8)
      if (bytes === 4) index |= (src[k + 2] << 16) | (src[k + 3] << 24)
      const diff = index - previous,
        delta = fold(bytes === 2 ? (diff << 16) >> 16 : diff)
      dst[q] = delta
      dst[q + m] = delta >>> 8
      if (bytes === 4) {
        dst[q + 2 * m] = delta >>> 16
        dst[q + 3 * m] = delta >>> 24
      }
    }
    if (index < 0 || index >= n) throw Error('Invalid face index')
    previous = index
  }
  return next
}

// SWF1 in a compressed .swh file is the previous planar layout. It can
// coexist with a new reader while a browser has an older archive cached.
export function rearrange(data, unpack = false) {
  const src = input(data, 24)
  const h = new DataView(data)
  const [magic, base, body, faces, light, lit] = Array.from({ length: 6 }, (_, i) =>
    h.getUint32(i * 4, true),
  )
  const start = 24 + padded(base)
  requireField(
    (magic === SWF1 || (unpack && magic === SWF2)) &&
      base === body &&
      base &&
      faces &&
      start + (body + light) * 12 + (faces + lit) * 4 === src.length,
  )
  const legacy = unpack && magic === SWF1
  const dst = src.slice()
  new DataView(dst.buffer).setUint32(0, unpack ? SWF1 : SWF2, true)
  const tail = layer(src, dst, start, body, faces, 4, unpack, legacy)
  requireField(layer(src, dst, tail, light, lit, 4, unpack, legacy) === src.length)
  return dst.buffer
}

export function castingArchive(data, unpack = false) {
  const src = input(data, 8)
  const h = new DataView(data),
    magic = h.getUint32(0, true)
  if (unpack && magic === SWD1) return data
  requireField(magic === (unpack ? SWD2 : SWD1))
  const length = h.getUint32(4, true),
    start = 8 + length
  requireField(length > 0 && length < 32000 && length % 4 === 0 && start < src.length)
  const { parts } = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(src.subarray(8, start)))
  requireField(Array.isArray(parts) && parts.length > 0)
  const dst = src.slice()
  new DataView(dst.buffer).setUint32(0, unpack ? SWD1 : SWD2, true)
  let end = start
  for (const { offset, vertices: n, indices: m } of parts) {
    requireField(n > 0 && m > 0 && offset === end - start)
    end = layer(src, dst, end, n, m, 2, unpack)
  }
  requireField(end === src.length)
  return dst.buffer
}
