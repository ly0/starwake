import { isGateway } from './orbitaddress.js'
// See internal/sim/midcourse.go. Only the fixed endpoints are entries in
// the chart. A private location never modifies the shared way list.
import { berthLayout } from './gridlayout.js'
import { profile, KM_AU } from './foldspeed.js'
const base = 2 ** 25,
  next = 2 ** 26
// Distance cells are larger than a JS bitwise integer. Keep the entire
// address, including the two endpoints and edge cell, in safe integers.
const chordBase = 2 ** 39, chordSteps = 2 ** 27, chordCells = 9
const chordLimit = chordBase + (48*47/2) * chordCells * chordSteps
export const onChord = i => Number.isSafeInteger(i) && i >= chordBase && i < chordLimit
const fleetSpeeds = [1.5, 2.5, 3, 3.5, 4, 4.5, 5]
export const inDeep = (i) =>
  onChord(i) || Number.isSafeInteger(i) && ((i >= base && i < 2 * base) || (i >= base + next && i < 2 * next))
const nearest = (v) => (Math.sign(v) * Math.round(Math.abs(v) * 100)) / 100
function origin(s, way, anchorages, w = s.ways[way]) {
  const [x, y] = isGateway(s, way) ? [-7.8, 10.4] : berthLayout(s, way, anchorages)
  return [w[0] - nearest(x), w[1] + nearest(y), w[6]]
}
// Six-bit source 63 was outside the addressable set. Keep all old
// addresses rooted at zero on their original, immutable chords.
export function originalPortWay(s) {
  if (!s.formerHub) return s.ways[0]
  const [x, y, z] = s.formerHub
  return [x, y, ...s.ways[0].slice(2, 6), z]
}
function distanceCell(s,i,chart) {
  const key = i - chordBase, step = key % chordSteps
  if (!step) return
  const block = Math.floor(key / chordSteps), cell = block % chordCells
  let a = Math.floor(block/chordCells), b = 1
  while (a>=b) { a -= b; b++ }
  if (b>=s.ways.length) return
  const u = step / chordSteps
  const left = origin(s,a,chart.anchorages), right = origin(s,b,chart.anchorages)
  const [x,y,z] = left.map((v,k)=>{
    const bias = cell === 0 ? 0 : ((cell-1) & (1<<k)) ? 128 : -128
    return (u>.5 ? right[k]+(v-right[k])*(1-u) : v+(right[k]-v)*u) + bias
  })
  return {a,b,u,step,frames:chordSteps,cell,distanceCell:true,
    historic:false,feeder:false,oldA:false,oldB:false,point:[x,y,0,0,0,0,z]}
}
function read(s, i, chart) {
  if (onChord(i)) return distanceCell(s,i,chart)
  const modern = !!(i & next)
  const key = (i & ~next) - base,
    step = key % 1024,
    hull = (key >>> 10) % 8,
    source = key >>> 19,
    dest = (key >>> 13) % 64
  if (source === 63 && !s.formerHub) return
  // High index first is reserved for a new leg touching a surveyed
  // feeder. The stored tick still runs from the lesser index to the larger.
  const reverse = source !== 63 && source > dest
  const a = reverse ? dest : source === 63 ? 0 : source
  const b = reverse ? source : dest
  if (a >= b || b >= s.ways.length || (!step && (hull || modern))) return
  const shiftedA = !!s.feederSurvey?.includes(a),
    shiftedB = !!s.feederSurvey?.includes(b)
  if (reverse && !shiftedA && !shiftedB) return
  const historic = source === 0 && !!s.formerHub
  const feeder = !reverse && (shiftedA || shiftedB)
  const oldA = historic || (feeder && shiftedA),
    oldB = feeder && shiftedB
  const left = historic ? originalPortWay(s) : oldA ? s.originGates[a] : s.ways[a],
    right = oldB ? s.originGates[b] : s.ways[b]
  // The time profile is defined between transponders. The local pilot
  // offsets, in contrast, are relative to the origins of their grids.
  const au = Math.hypot(...[0, 1, 6].map((k) => right[k] / KM_AU - left[k] / KM_AU))
  const speed = modern ? fleetSpeeds[hull] : chart.warpSpeed[hull]
  if (!speed) return
  const frames = 15 + Math.ceil(5 * (Math.min(1.8, Math.sqrt(au)) + au / speed))
  if (step >= frames || step * 2 === frames) return
  const rate =
    isGateway(s, a) && isGateway(s, b) && left[2] && left[2] === right[2] ? Math.min(speed, au / 1.92) : speed
  const u = step ? profile(au, frames * 0.2, rate, step / frames).fraction : 0.5
  const first = origin(s, a, chart.anchorages, left),
    last = origin(s, b, chart.anchorages, right)
  const [x, y, z] = first.map((v, k) => (u > 0.5 ? last[k] + (v - last[k]) * (1 - u) : v + (last[k] - v) * u))
  return { a, b, u, step, hull, frames, historic, feeder, oldA, oldB, point: [x, y, 0, 0, 0, 0, z] }
}
// Bound data held for former pilots and locations from earlier sessions.
const cached = new WeakMap()
export function deepRoute(s, i, chart) {
  if (!s || !inDeep(i)) return
  let points = cached.get(s)
  if (!points) cached.set(s, (points = new Map()))
  if (points.has(i)) return points.get(i)
  const r = read(s, i, chart)
  if (r) {
    if (points.size >= 96) points.delete(points.keys().next().value)
    points.set(i, r)
  }
  return r
}
