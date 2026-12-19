// Reorder the SWF1 stream for Pages' gzip archive and undo the transform
// in the browser. It is important that a silhouette and a shaded view
// both use the actual flight mesh, including seams and positioning lights.
// All arithmetic is integral modulo the size of the original field.
export function rearrange(data, unpack = false) {
  const src = new Uint8Array(data)
  if (src.length < 24 || src.length > 24 * 1024 * 1024) throw Error('Invalid model length')
  const header = new DataView(data)
  const [magic, base, body, faces, light, lit] = Array.from({ length: 6 }, (_, i) =>
    header.getUint32(i * 4, true),
  )
  const offset = 24 + ((base + 3) & ~3)
  if (
    magic !== 0x31465753 ||
    base !== body ||
    !base ||
    !faces ||
    faces % 3 ||
    lit % 3 ||
    base > src.length / 12 ||
    offset + (body + light) * 12 + (faces + lit) * 4 !== src.length
  )
    throw Error('Invalid fleet header')
  const dst = src.slice()
  let at = offset
  for (const [n, m] of [
    [body, faces],
    [light, lit],
  ]) {
    for (let c = 0; c < 12; c++) {
      const planar = at + n * c
      for (let i = 0; i < n; i++) {
        const q = at + 12 * i + c
        if (unpack) dst[q] = src[planar + i]
        else dst[planar + i] = src[q]
      }
    }
    at += n * 12
    let prev = 0
    for (let i = 0; i < m; i++) {
      const k = i + at
      const q = at + 4 * i
      if (unpack) {
        const value = src[k] | (src[k + m] << 8) | (src[k + 2 * m] << 16) | (src[k + 3 * m] << 24)
        prev += (value >>> 1) ^ -(value & 1)
        if (prev < 0 || prev >= n) throw Error('Invalid face index')
        dst[q] = prev
        dst[q + 1] = prev >>> 8
        dst[q + 2] = prev >>> 16
        dst[q + 3] = prev >>> 24
      } else {
        const index = header.getUint32(q, true)
        const diff = index - prev
        const value = (diff << 1) ^ (diff >> 31)
        prev = index
        dst[k] = value
        dst[k + m] = value >>> 8
        dst[k + 2 * m] = value >>> 16
        dst[k + 3 * m] = value >>> 24
      }
    }
    at += m * 4
  }
  return dst.buffer
}
