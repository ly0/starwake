// On-demand surface checks for a proposed manual burn. No helm messages,
// player identity or camera transforms enter the chart loader.
import { fairway, surfaceProbe } from './motioncast.js'
import { structureFrame } from './clearray.js'
import { installation } from './installation.js'
import { stationRadii } from './stationgauge.js'
import { stars } from './galaxy.js'

export function flightSite(id, to, catalog) {
  const star = stars[id]
  if (!star || !star.ways[to]) return null
  const hub = installation(star, to, catalog)
  if (hub.kind !== 'station' && hub.kind !== 'gate') return null
  const gate = hub.kind === 'gate'
  const { model, basis, origin } = structureFrame({ id, to, gate, hub })
  return { model, basis, gate, center: [hub.x - origin[0], hub.y - origin[1], -origin[2]] }
}
export async function readFairway(model, signal) {
  const url = new URL('./media/fairways/site-' + model + '.bin', import.meta.url)
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error('轮廓未载入')
  const decoded = response.body.pipeThrough(new DecompressionStream('deflate'))
  const raw = await new Response(decoded).arrayBuffer()
  return fairway(model, new Uint8Array(raw))
}
// Keep only the two most recently inspected models. Never publish a
// late response to a new flight with a different active chart.
export function helmWatch(refresh, read = readFairway) {
  const cache = new Map()
  let key, site, pending, failed
  function clear() {
    key = site = failed = null
    pending?.controller.abort()
    pending = null
  }
  function inspect(s, d, setting) {
    if (!s.features?.solidApproach || !setting || !s.me || !s.scene) return {}
    const { id, orbit = 0 } = s.scene.sector
    const here = id + '/' + orbit
    if (key !== here) {
      clear()
      key = here
      site = flightSite(id, orbit, s.catalog)
    }
    if (!site) return {}
    const { model, center, gate } = site
    const me = s.me,
      m = s.self
    const distance = Math.hypot(me.x - center[0], me.y - center[1], (me.z || 0) - center[2])
    // A hull cannot accelerate past both its current speed and the
    // commanded cap. Bound all six seconds from the physical centre.
    // At a port the beacon is on the rim of the sphere.
    const envelope = gate ? 6 : stationRadii[model] * .001 + .40
    const rim = me.rimM ?? Math.ceil((s.catalog?.hulls?.[m.class]?.radiusMM || 0) / 1000)
    const limit = ((m.boostTicks ? d.peak : d.cruise) * setting) / 100
    if (distance > envelope + (rim + 6 * Math.max(m.speed + 1, limit)) * 0.001) return {}
    if (cache.has(model)) {
      const chart = cache.get(model)
      cache.delete(model)
      cache.set(model, chart)
      const probe = surfaceProbe(chart, site, m.class || 0)
      return probe ? { probe, gate } : { status: '轮廓不可用' }
    }
    if (failed > performance.now()) return { status: '轮廓不可用' }
    if (!pending) {
      const job = { controller: new AbortController() }
      pending = job
      read(model, job.controller.signal)
        .then((chart) => {
          if (pending !== job) return
          cache.set(model, chart)
          if (cache.size > 2) cache.delete(cache.keys().next().value)
        })
        .catch(() => {
          if (pending === job) failed = performance.now() + 10000
        })
        .finally(() => {
          if (pending !== job) return
          pending = null
          refresh()
        })
    }
    return { status: '读取轮廓中' }
  }
  return { inspect, clear }
}
