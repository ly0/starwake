import { offsetPoint, rangeBearing, tau } from './geodesy.js'
import { riverPoint } from './river.js'
import { overlookAt } from './overlook.js'

// Search in the same spherical terrain used by the flight computer. A
// low-resolution map texel can cover a whole inlet. Require water on
// both sides of the approach and prefer a route without a high ridge.
export function coastFix(c, from) {
  if (!c.solid || !isWaterWorld(c.chart)) return null
  const seaBed = (at) => {
    if (!c.channels) return c.at(at)
    const { h, water } = c.surface(at)
    return water > 0 ? Math.max(h, water) : h
  }
  const dry = seaBed(from) >= 0
  const start = Math.max(0, seaBed(from))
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
      const height = seaBed(at(d))
      if (height >= 0 === dry) {
        peak = Math.max(peak, height)
        prev = d
        continue
      }
      let land = dry ? prev : d,
        sea = dry ? d : prev
      for (let j = 0; j < 10; j++) {
        const mid = (land + sea) * 0.5
        if (seaBed(at(mid)) < 0) sea = mid
        else land = mid
      }
      for (const offset of [88, 146, 55]) {
        const along = sea + (dry ? offset : -offset)
        const fix = at(along)
        const depth = -seaBed(fix)
        if (depth < 2.5 || Math.abs(along) < 28) continue
        if (
          seaBed(at(along, 31)) > -0.9 ||
          seaBed(at(along, -31)) > -0.9 ||
          seaBed(at(along + (dry ? -29 : 29))) > -0.6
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
  const sight = overlookAt(chart, mark)
  if (sight) return sight
  const shore = shores.get(chart)
  return shore && mark && rangeBearing(shore.at, mark, chart.radius).range < 1 ? shore : null
}

export const stages = [
  ['spring', '源潭', '上游源潭', 9, 35],
  ['bend', '河湾', '中游河湾', 86, 163],
  ['outlet', '下游', '下游河道', 193, 230],
]
// Pick a wet, open stretch of the nearest mapped river. Moving the
// marker never changes the actual route, landing rules or vessel.
export function channelFix(c, from, key) {
  const stage = stages.find((v) => v[0] === key)
  if (!stage || !c.channels) return null
  let nearest = null,
    best = Infinity
  for (const bed of c.channels) {
    if (!bed) continue
    for (let j = 0; j < 256; j += 8) {
      const { range } = rangeBearing(from, riverPoint(bed, c.R, j), c.R)
      if (range < best) {
        nearest = bed
        best = range
      }
    }
  }
  if (!nearest) return null
  let score = -Infinity,
    fix
  const { nodes } = nearest.route
  const [, , label, start, end] = stage
  for (let i = start; i <= end; i += 2) {
    const at = riverPoint(nearest, c.R, i)
    const { h, water } = c.surface(at)
    if (water - h < 1.75 || water < 0.05) continue
    const ahead = riverPoint(nearest, c.R, i + 9)
    const az = rangeBearing(at, ahead, c.R).az
    const drop = nodes[i - 4][1] - nodes[i + 4][1]
    const gradient = drop / (nodes[i + 4][3] - nodes[i - 4][3])
    const grade = key === 'outlet' ? gradeWeight(gradient) : 1 - Math.min(1, gradient * 8)
    const rank =
      grade * 13 +
      Math.min(28, nodes[i][2]) * 0.46 +
      Math.min(water - h, 10) -
      0.084 * Math.abs(i - (start + end) / 2)
    if (rank <= score) continue
    score = rank
    fix = { key, label, at, az, depth: water - h, level: water, range: rangeBearing(from, at, c.R).range }
  }
  return fix || null
}
function gradeWeight(grade) {
  return Math.min(1, grade * 6.5)
}
