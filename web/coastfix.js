import { offsetPoint, rangeBearing, tau } from './geodesy.js'

// Search in the same spherical terrain used by the flight computer. A
// low-resolution map texel can cover a whole inlet. Require water on
// both sides of the approach and prefer a route without a high ridge.
export function coastFix(c, from) {
  if (!c.solid || !isWaterWorld(c.chart)) return null
  const dry = c.at(from) >= 0
  const start = Math.max(0, c.at(from))
  let choice = null
  let best = Infinity
  const directions = 64
  for (let i = 0; i < directions; i++) {
    const angle = (tau * i) / directions
    const east = Math.sin(angle),
      north = Math.cos(angle)
    const at = (d, side = 0) => offsetPoint(from, east * d + north * side, north * d - east * side, c.R)
    let prev = 0,
      peak = start
    for (let d = 64; d <= 12160; d = d * 1.155 + 22) {
      if (prev > best + 205) break
      const height = c.at(at(d))
      if (height >= 0 === dry) {
        peak = Math.max(peak, height)
        prev = d
        continue
      }
      let land = dry ? prev : d,
        sea = dry ? d : prev
      for (let j = 0; j < 10; j++) {
        const mid = (land + sea) * 0.5
        if (c.at(at(mid)) < 0) sea = mid
        else land = mid
      }
      for (const offset of [88, 146, 55]) {
        const along = sea + (dry ? offset : -offset)
        const fix = at(along)
        const depth = -c.at(fix)
        if (depth < 2.5 || Math.abs(along) < 28) continue
        if (
          c.at(at(along, 31)) > -0.9 ||
          c.at(at(along, -31)) > -0.9 ||
          c.at(at(along + (dry ? -29 : 29))) > -0.6
        )
          continue
        const score =
          Math.abs(along) + (peak - start) * 3.6 + Math.abs(depth - 14) * 5.1 + Math.abs(offset - 88) * 2
        if (score >= best) continue
        best = score
        choice = { at: fix, depth, shore: at(land), range: rangeBearing(from, fix, c.R).range }
      }
      break
    }
  }
  return choice
}

export function isWaterWorld(chart) {
  return !chart.broken && (chart.terrain === 0 || chart.terrain === 7)
}

const shores = new WeakMap()
export function rememberCoast(chart, fix) {
  shores.set(chart, fix)
}
export function coastMark(chart, mark) {
  const shore = shores.get(chart)
  return shore && mark && rangeBearing(shore.at, mark, chart.radius).range < 1 ? shore : null
}
