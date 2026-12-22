// Tileable density and erosion. Both channels are generated from the
// planet seed. The uncompressed path uses the same samples.
export function weatherMap(seed, size = 256) {
  let key = seed
  const value = () => {
    key = (Math.imul(key, 1664525) + 1013904223) >>> 0
    return key / 4294967296
  }
  const out = new Uint8Array(2 * size * size)
  const fade = (t) => t * t * (3 - 2 * t)
  function layer(period) {
    const cells = Float32Array.from({ length: period * period }, value)
    const mask = period - 1
    return (x, y) => {
      const a = (x * period) / size,
        b = (y * period) / size,
        u = Math.floor(a),
        v = Math.floor(b)
      const ix = u & mask,
        jx = (u + 1) & mask
      const t = fade(a - u),
        s = fade(b - v)
      const row = (v & mask) * period,
        next = ((v + 1) & mask) * period
      return (
        (cells[row + ix] * (1 - t) + cells[row + jx] * t) * (1 - s) +
        (cells[next + ix] * (1 - t) + cells[next + jx] * t) * s
      )
    }
  }
  for (let c = 0; c < 2; c++) {
    const a = layer(4 << c),
      b = layer(8 << c),
      d = layer(16 << c),
      e = layer(32 << c),
      g = layer(64 << c)
    for (let y = 0, j = c; y < size; y++)
      for (let x = 0; x < size; x++, j += 2) {
        const u = x + 14 * (d(x, y) - 0.5)
        const v = y + 10 * (b(x, y) - 0.5)
        const h = 0.46 * a(u, v) + 0.26 * b(u, v) + 0.154 * d(u, v) + 0.084 * e(u, v) + 0.042 * g(x, y)
        out[j] = Math.round(255 * Math.min(1, Math.max(0, (h - 0.5) * 1.47 + 0.5)))
      }
  }
  return out
}

// BC5 holds two independent eight-entry palettes per 4 x 4 block.
// Codes 0 and 1 are the endpoints, 2..7 interpolate from high to low.
export function packMist(pixels, size) {
  const out = new Uint8Array(size * size)
  const code = [1, 7, 6, 5, 4, 3, 2, 0]
  let offset = 0
  for (let y = 0; y < size; y += 4)
    for (let x = 0; x < size; x += 4)
      for (let c = 0; c < 2; c++) {
        const first = 2 * (y * size + x) + c
        let high = 0,
          low = 255
        for (let i = 0; i < 16; i++) {
          const v = pixels[first + 2 * ((i >> 2) * size + (i & 3))]
          high = Math.max(high, v)
          low = Math.min(low, v)
        }
        out[offset++] = high
        out[offset++] = low
        if (high > low) {
          const step = 7 / (high - low)
          for (let i = 0; i < 16; i++) {
            const v = pixels[first + 2 * ((i >> 2) * size + (i & 3))]
            const val = code[Math.round((v - low) * step)]
            const p = offset + ((3 * i) >> 3),
              s = (3 * i) & 7
            out[p] |= val << s
            if (s > 5) out[p + 1] |= val >> (8 - s)
          }
        }
        offset += 6
      }
  return out
}
// Average the uncompressed wind field, then encode each level from
// scratch. At grazing incidence one water pixel can cover many metres.
// Stop at a single 4x4 BC block. The last octave is faded in the shader.
export function windLevels(seed) {
  return densityLevels(weatherMap(seed), 256)
}
export function densityLevels(a, size) {
  const levels = [a]
  for (; size > 4; size >>= 1) {
    const b = new Uint8Array(a.length >> 2)
    for (let y = 0, i = 0; y < size; y += 2)
      for (let x = 0; x < size; x += 2)
        for (let c = 0; c < 2; c++) {
          const k = (y * size + x) * 2 + c
          const n = k + size * 2
          b[i++] = (a[k] + a[k + 2] + a[n] + a[n + 2] + 2) >> 2
        }
    levels.push(b)
    a = b
  }
  return levels
}
export function uploadMist(device, seed) {
  return uploadDensity(device, windLevels(seed), 256, 'Wind field')
}
export function uploadDensity(device, levels, size, label) {
  const bc = device.features.has('texture-compression-bc')
  const texture = device.createTexture({
    label,
    size: [size, size],
    mipLevelCount: levels.length,
    format: bc ? 'bc5-rg-unorm' : 'rg8unorm',
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  })
  for (const [mipLevel, map] of levels.entries()) {
    const w = size >> mipLevel
    device.queue.writeTexture(
      { texture, mipLevel },
      bc ? packMist(map, w) : map,
      { bytesPerRow: w * (bc ? 4 : 2) },
      [w, w],
    )
  }
  return texture
}
