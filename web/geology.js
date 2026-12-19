import * as T from 'three'

export function random(seed) {
  let x = seed | 0
  return () => {
    x = (x + 0x6d2b79f5) | 0
    let n = Math.imul(x ^ (x >>> 15), 1 | x)
    n ^= n + Math.imul(n ^ (n >>> 7), 61 | n)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

// A small, seamless volume supplies both the displacement samples on the
// CPU and mineral/grain detail on the GPU, without seams at texture poles.
const side = 32,
  mask = side - 1
const noise = new Uint8Array(side ** 3 * 4)
const rand = random(85971)
for (let i = 0; i < noise.length; i++) noise[i] = rand() * 256
export const stone = new T.Data3DTexture(noise, side, side, side)
stone.format = T.RGBAFormat
stone.wrapS = stone.wrapT = stone.wrapR = T.RepeatWrapping
stone.magFilter = T.LinearFilter
stone.minFilter = T.LinearMipmapLinearFilter
stone.generateMipmaps = true
stone.needsUpdate = true

function sample(x, y, z) {
  return noise[4 * ((x & mask) + side * ((y & mask) + side * (z & mask)))]
}
const ease = (n) => n * n * (3 - 2 * n)
const mix = (a, b, n) => a + (b - a) * n
export function field(x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z)
  const a = ease(x - i),
    b = ease(y - j),
    c = ease(z - k)
  return (
    mix(
      mix(
        mix(sample(i, j, k), sample(i + 1, j, k), a),
        mix(sample(i, j + 1, k), sample(i + 1, j + 1, k), a),
        b,
      ),
      mix(
        mix(sample(i, j, k + 1), sample(i + 1, j, k + 1), a),
        mix(sample(i, j + 1, k + 1), sample(i + 1, j + 1, k + 1), a),
        b,
      ),
      c,
    ) /
      127.5 -
    1
  )
}
