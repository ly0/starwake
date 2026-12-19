// All time values on the wire are ticks of the server clock (200 ms).
// Work only from the last received sample so a paused client never
// infers a dock, gate transfer, or delivery before the world does.
import { stars, systemOf, gridOf, gateWay, edgeLength, portAt, portName } from './galaxy.js'
import { scheduledLeg as leg, profile, separation } from './astrometry.js'
const mod = (x, m) => ((x % m) + m) % m
export const serverTick = (s) => Math.floor(s.scene.sampled / 200)
export const secs = (t) => (t / 5).toFixed(1) + ' s'
export const peers = (a, b) => systemOf(a) !== systemOf(b)
export const shipCode = (l) => 'pc' + l.code
export const craft = (l) => (peers(l.a, l.b) ? '远帆' : '渡鸥') + ' · ' + l.code
export const otherEnd = (l, from) => (from === l.a ? l.b : l.a)
export function departure(l, from, tick) {
  const start = l.epoch + l.span[0] + (from === l.b ? l.duration : 0)
  return tick + 5 + mod(start - tick - 5, l.duration * 2)
}
export const tariff = (l, base, n) => l.fare + n * 12 + Math.ceil((base * n) / 10)
export const tickText = (t) => {
  const s = Math.ceil(Math.max(0, t) / 5)
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
export function phase(l, tick) {
  let t = mod(tick - l.epoch, l.duration * 2)
  const from = t >= l.duration ? l.b : l.a,
    to = otherEnd(l, from)
  t %= l.duration
  const span = l.span.slice()
  if (from === l.b && peers(from, to)) [span[2], span[5]] = [span[5], span[2]]
  let stage = 0
  const elapsed = t
  while (stage < span.length - 1 && t >= span[stage]) t -= span[stage++]
  return { from, to, stage, elapsed, at: t, left: span[stage] - t, ratio: t / span[stage], span }
}

export function path(from, to) {
  const a = systemOf(from),
    b = systemOf(to),
    cross = a !== b
  const port = (n) => ({ id: systemOf(n), way: gridOf(n), name: portName(n), icon: 'station' })
  const gate = (i, j) => ({ id: i, way: gateWay(i, j), name: '往' + stars[j].name, icon: 'gate' })
  const nodes = cross ? [port(from), gate(a, b), gate(b, a), port(to)] : [port(from), port(to)]
  const legs = nodes.slice(1).map((m, k) => {
    const n = nodes[k]
    if (m.id !== n.id) {
      const ly = edgeLength(stars[n.id], stars[m.id])
      return { ly, label: ly.toFixed(2) + ' 光年' }
    }
    const trip = leg(n.id, n.way, m.way, 2)
    return { ...trip, label: separation(trip.au) }
  })
  return { nodes, legs, cross }
}

export function tracing(l, tick) {
  const p = phase(l, tick),
    route = path(p.from, p.to)
  const { stage, span, ratio } = p
  let which = [0, 0, -1, 1, 2, -1, route.nodes.length - 1][stage],
    mark = which
  const text = ['装卸中', '出港', '折航', '进门', '出门', '折航', '进港']
  let status = text[stage],
    range = '',
    speed = 0,
    grid = null
  if (which < 0) {
    const i = stage === 2 ? 0 : 2,
      leg = route.legs[i]
    const { at, speed: rate } = profile(leg.au, span[stage] / 5, leg.rate, ratio)
    range = separation(Math.max(leg.au - at, 0))
    mark = i + at / leg.au
    speed = rate
  } else {
    const n = route.nodes[which]
    grid = portAt(n.id, n.way)
    range = n.name
    if ((stage === 1 || stage === 4) && p.left <= 13) status = '校准'
  }
  return { ...p, ...route, grid, status, range, speed, progress: mark / (route.nodes.length - 1) }
}
