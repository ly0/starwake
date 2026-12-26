import { polar, unitPoint } from './geodesy.js'

// Compact chart rows use the same tangent frame as the cascade. Decode
// once per chart in the renderer and once per worker, never per tile.
export function spillStones(c) {
  const s = c.spring
  if (!s?.blocks?.length) return []
  if (s.shelves) return s.shelves
  return (s.shelves = s.blocks.map(([up, cross, size, high, word], index) => {
    const d = up / 100,
      x = cross / 100
    const at = polar(s.origin.map((o, k) => o + s.run[k] * (s.lip + d) + s.side[k] * x))
    const p = unitPoint(at, c.R)
    const hit = { water: 0 }
    const h = c.height(...p, 0, hit)
    return {
      kind: 0,
      at,
      p,
      h,
      stage: hit.water,
      ledge: size >= 245 || (size >= 172 && !(word & 1024)),
      width: size / 100,
      rise: high / 100,
      salt: ((word << 20) | (index + 1)) >>> 0,
      d,
      x,
    }
  }))
}
