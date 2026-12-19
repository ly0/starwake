// Project solid triangles then remove translation and measure intersection over union.
import assert from 'node:assert/strict'
import { dim } from './plating.mjs'

export function mask({ depth }) {
  let l = dim,
    r = -1,
    t = dim,
    b = -1,
    n = 0
  for (let i = 0; i < depth.length; i++)
    if (Number.isFinite(depth[i])) {
      const x = i % dim,
        y = (i / dim) | 0
      l = Math.min(l, x)
      r = Math.max(r, x)
      t = Math.min(t, y)
      b = Math.max(b, y)
      n++
    }
  assert(n > 300 && l > 0 && r < dim - 1 && t > 0 && b < dim - 1, 'incomplete projection')
  const dx = Math.floor((dim - 1 - r - l) / 2),
    dy = Math.floor((dim - 1 - b - t) / 2)
  const words = new Uint32Array(Math.ceil((dim * dim) / 32))
  for (let y = t; y <= b; y++)
    for (let x = l; x <= r; x++) {
      const p = y * dim + x
      if (!Number.isFinite(depth[p])) continue
      const k = p + dy * dim + dx
      words[k >>> 5] |= 1 << (k & 31)
    }
  return { words, n }
}
function overlap(a, b) {
  let count = 0
  for (let k = 0; k < a.words.length; k++) {
    let x = a.words[k] & b.words[k]
    x -= (x >>> 1) & 0x55555555
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
    count += (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24
  }
  return count / (a.n + b.n - count)
}
export function score(a, b) {
  return a.reduce((sum, m, i) => sum + overlap(m, b[i]), 0) / a.length
}
export function summary(rows, key = 'score') {
  rows.sort((a, b) => a[key] - b[key])
  const pct = (x) => (100 * x).toFixed(2) + '%'
  const top = rows.at(-1),
    bottom = rows[0]
  return [
    rows.length,
    'mean',
    pct(rows.reduce((n, p) => n + p[key], 0) / rows.length),
    'min',
    pct(bottom[key]),
    bottom.first,
    bottom.second,
    'max',
    pct(top[key]),
    top.first,
    top.second,
  ].join(' ')
}
