import * as T from 'three'
import { jitter, saturate, smooth, mix } from './crust.js'
// Seamless fault, scree and mineral masks. Generate this once, independently
// of planet or camera, then sample three rotatable scales per material.
let stone
export function gravel() {
  if (stone) return stone
  const side = 512,
    n = side * side
  const sum = new Float32Array(n),
    pack = new Uint8Array(n * 4)
  const frac = new Float64Array(side),
    idx = new Uint16Array(side)
  for (let span = 4; span <= side; span *= 2) {
    const line = side / span,
      amp = 0.26 * (span / 4) ** -0.42
    const h = new Float32Array((span + 1) ** 2)
    for (let i = 0; i <= span; i++)
      for (let j = 0; j <= span; j++)
        h[i * (span + 1) + j] = jitter(3721 + span * 111 + 13 * (j % span) + 293 * (i % span))
    for (let i = 0; i < side; i++) {
      idx[i] = Math.floor(i / line)
      frac[i] = smooth(i / line - idx[i])
    }
    for (let y = 0; y < side; y++) {
      const j = idx[y] * (span + 1)
      for (let x = 0; x < side; x++) {
        const k = j + idx[x],
          a = mix(h[k], h[k + 1], frac[x]),
          b = mix(h[k + span + 1], h[k + span + 2], frac[x])
        sum[y * side + x] += amp * mix(a, b, frac[y])
      }
    }
  }
  const cells = 32
  const holes = Array.from({ length: cells ** 2 }, (_, i) => [
    jitter(i + 411) * 0.44 + 0.5,
    jitter(i + 931) * 0.44 + 0.5,
    jitter(i * 5) * 0.52,
  ])
  for (let i = 0; i < n; i++) {
    const x = ((i % side) * cells) / side + sum[i] * 0.84,
      y = ((i >> 9) * cells) / side + sum[n - 1 - i] * 0.61
    let a = 1e5,
      b = a,
      t = 0
    for (let j = Math.floor(y) - 1; j <= Math.floor(y) + 1; j++)
      for (let k = Math.floor(x) - 1; k <= Math.floor(x) + 1; k++) {
        const u = holes[(j & 31) * cells + (k & 31)]
        const d = (x - k - u[0]) ** 2 + (y - j - u[1]) ** 2
        if (d < a) {
          b = a
          a = d
          t = u[2]
        } else if (d < b) b = d
      }
    const cracks = 1 - smooth((b - a) * 17)
    const silt = jitter(i * 11 + 151) * 0.073
    pack[i * 4] = Math.round(saturate(0.5 + sum[i] * 1.16 + silt + t * 0.17 - 0.19 * cracks) * 255)
    pack[i * 4 + 1] = Math.round(255 * cracks)
    pack[i * 4 + 2] = Math.round(255 * saturate(0.55 + sum[n - i - 1] * 1.8 + silt))
    pack[i * 4 + 3] = 255
  }
  stone = new T.DataTexture(pack, side, side)
  stone.wrapS = stone.wrapT = T.RepeatWrapping
  stone.magFilter = T.LinearFilter
  stone.minFilter = T.LinearMipmapLinearFilter
  stone.generateMipmaps = true
  stone.anisotropy = 4
  stone.needsUpdate = true
  return stone
}

// Differentiate the repeating stone field once, before projecting it onto
// the landscape. RG is the gradient of its red channel. BA stores that of
// the deposit and crack terms, scaled by four for the smaller range.
// Preserve the sign of a half unit so a flat mip has no preferred slope.
let slopes
export function gravelSlopes() {
  if (slopes) return slopes
  const { data, width: side } = gravel().image
  const out = new Uint8Array(data.length)
  const byte = (x) => 128 + Math.sign(x) * Math.min(127, Math.round(Math.abs(x)))
  function axis(k, a, b) {
    out[k] = byte((data[b] - data[a]) * 0.5)
    out[k + 2] = byte(((data[b + 2] - data[a + 2]) * 0.08 - (data[b + 1] - data[a + 1]) * 0.1406) * 2)
  }
  const pos = (u, v) => (((v + side) % side) * side + ((u + side) % side)) * 4
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      const k = (y * side + x) * 4
      axis(k, pos(x - 1, y), pos(x + 1, y))
      axis(k + 1, pos(x, y - 1), pos(x, y + 1))
    }
  slopes = new T.DataTexture(out, side, side)
  slopes.wrapS = slopes.wrapT = T.RepeatWrapping
  slopes.magFilter = T.LinearFilter
  slopes.minFilter = T.LinearMipmapLinearFilter
  slopes.generateMipmaps = true
  slopes.anisotropy = 4
  slopes.needsUpdate = true
  return slopes
}
