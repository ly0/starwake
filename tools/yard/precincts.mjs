// A second scale between individual windows and the full silhouette.
// One texel is 8 m. R is panel reflectance, G and B encode windows on
// independent grids, A measures relief. Mips integrate actual light area.
import { savePNG } from './sheet.mjs'
import assert from 'node:assert/strict'
const N = 1024,
  S = N * 4 + 1
const height = new Int16Array(N * N),
  panel = new Uint8Array(N * N)
const cold = new Uint8Array(N * N),
  warm = new Uint8Array(N * N)
const loc = (x, y) => (y & 1023) * N + (x & 1023)
let state = 447187
const rnd = (n) =>
  Math.floor(n * ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296))
function draw(x, y, w, h, z, tone) {
  for (let v = y; v < y + h; v++)
    for (let u = x; u < x + w; u++) {
      const k = loc(u, v)
      height[k] = z
      panel[k] = tone
    }
}
function lamps(x, y, w, h, power, light) {
  for (let v = y; v < y + h; v++)
    for (let u = x; u < x + w; u++) {
      const k = loc(u, v)
      light[k] = Math.max(light[k], power)
    }
}
// A group of shop floors has common power and access. Leave some dark
// decks between streets instead of scattering independent points.
function floors(x, y, w, h) {
  const glow = rnd(5) > 1 ? cold : warm
  const pitch = 2 + rnd(3)
  for (let j = y + 2; j < y + h - 1; j += pitch) {
    if (rnd(6) === 0) continue
    for (let i = x + 2; i < x + w - 3; i += 4) {
      if (rnd(7) < 2) continue
      lamps(i, j, 1 + rnd(3), 1, 86 + rnd(169), glow)
    }
  }
}
function shed(x, y, w, h, base) {
  const height = base + 2 + rnd(15),
    s = 119 + rnd(120)
  draw(x, y, w, h, base - 4, 65 + rnd(63))
  draw(x + 1, y + 1, w - 2, h - 2, height, s)
  if (w > 22 && h > 13 && rnd(100) < 34) {
    // Recessed curtain wall with bright floors and dark cross braces.
    draw(x + 2, y + 2, w - 4, h - 5, height - 3, 34 + rnd(50))
    floors(x + 1, y + 1, w - 3, h - 4)
    for (let k = x + 4 + rnd(13); k < x + w - 4; k += 17) draw(k, y + 1, 1, h - 2, height + 4, s)
    return
  }
  if (h > 6 && w > 10) {
    const bank = w > 19 && rnd(5) === 0
    if (bank) {
      for (let j = 3; j < h - 2; j += 3) draw(x + 2, y + j, w - 4, 1, height - 5, 53)
      lamps(x + 1, y + 2, 1, Math.min(h - 5, 16), rnd(135) + 48, cold)
    } else {
      const d = 3 + rnd(w - 7)
      draw(x + d, y + 1, Math.min(w - d - 2, 2 + rnd(4)), h - 2, height + 2, s > 163 ? s - 57 : s + 48)
      draw(x + 2, y + 2, Math.min(w - 4, 4 + rnd(9)), 2, height + 4, s > 161 ? 249 : 192)
      if (rnd(5) === 0) lamps(x + d, y + 1, 1, 2, 192, warm)
    }
  }
}
// A curved station gets strips of different lengths along its perimeter.
// A few clear arterial runs tie together service bays and apartment banks.
let y = 0
while (y < N) {
  const h = Math.min(N - y, 32 + rnd(73))
  draw(0, y, N, h, 72 + rnd(38), 107)
  let x = 0
  while (x < N) {
    const w = Math.min(N - x, 42 + rnd(145)),
      z = 107 + rnd(71)
    draw(x + 1, y + 1, w - 2, h - 2, z, 122 + rnd(106))
    if (w > 9 && h > 8) {
      let v = 3
      while (v < h - 6) {
        const sh = Math.min(h - v - 3, 9 + rnd(36))
        for (let u = 3; u < w - 6; ) {
          const sw = Math.min(w - u - 3, 9 + rnd(70))
          shed(x + u, y + v, sw, sh, z)
          u += sw
        }
        v += sh
      }
      // Thick conduits with narrow collars and maintenance lamps.
      const trunk = w > 82 && rnd(3) === 0
      if (trunk) {
        const at = y + 2 + rnd(Math.max(1, h - 12))
        draw(x + 3, at, w - 6, 7, z + 24, 58)
        draw(x + 3, at + 1, w - 6, 2, z + 32, 205)
        draw(x + 3, at + 4, w - 6, 2, z + 29, 145)
        for (let k = 4; k < w - 6; k += 9) {
          draw(x + k, at, 2, 7, z + 35, 108)
          lamps(x + k, at + 4, 1, 1, 132, warm)
        }
      }
      if (rnd(4) === 0) {
        draw(x, y + 2, 3, h - 5, z + 9, 92)
        for (let j = 3; j < h - 3; j += 8) lamps(x + 1, y + j, 1, 2, 212, cold)
      }
    }
    x += w
  }
  const pulse = rnd(2) === 0 ? warm : cold
  for (let j = 1; j < N; j += 25) if (rnd(6) === 1) lamps(j, y, rnd(14) + 3, 1, 137, pulse)
  y += h
}
const pixels = Buffer.alloc(S * N)
let incandescent = 0,
  electric = 0
for (let v = 0; v < N; v++)
  for (let u = 0; u < N; u++) {
    const k = loc(u, v),
      p = v * S + 4 * u + 1
    let occlusion = 0
    for (const r of [1, 3, 7])
      for (const d of [r, -r]) {
        occlusion += Math.min(1, Math.max(0, (height[loc(u + d, v)] - height[k]) / (r * 9)))
        occlusion += Math.min(1, Math.max(0, (height[loc(u, v + d)] - height[k]) / (r * 9)))
      }
    pixels[p] = Math.round(panel[k] * (1 - occlusion * 0.049))
    pixels[p + 1] = warm[k]
    pixels[p + 2] = cold[k]
    pixels[p + 3] = height[k]
    if (warm[k]) incandescent++
    if (cold[k]) electric++
  }
assert(incandescent > 8000 && electric > 11000)
const bytes = await savePNG(
  new URL('../../web/media/yards/precincts.png', import.meta.url),
  N,
  N,
  pixels,
)
console.log('Station districts', incandescent, electric, bytes)
