import { offsetPoint } from './crust.js'
import { flightTickMs } from './flightbuffer.js'
import { renderWindow } from './landreserve.js'
import { heightCache, gridBasis, planePoint } from './heightfield.js'
import { flightLead, clipQueue, clipFocus, flareLead, flightQueueLimit } from './flightlead.js'
import {
  forestCache,
  standIndex,
  vergeCache,
  vergeIndex,
  coverQueue,
  apron,
  standSize,
  vergeEdge,
  vergeReach,
  vergeSize,
} from './stand.js'

// Ignore delays caused by a suspended tab, both while waiting and on arrival.
const maxSampleAge = 1.38
const reserveTime = 1.15
const tick = flightTickMs / 1000

// Projection and timing are separate. Workers can be behind or deliver
// immediately, but an incomplete or superseded set never reaches the GPU.
function channel(c, zone, trees, lag = 0) {
  let worker,
    ref = 0,
    local,
    broken = false
  const jobs = []
  const cache = trees === 2 ? vergeCache : trees ? forestCache : heightCache
  function cancel() {
    worker?.terminate()
    worker = local = null
    jobs.length = 0
  }
  // Let several strips travel at once on a fast approach. Keep the
  // queue bounded and always unpack in order: each reply is a delta.
  function request(x, z, force, capacity = 1) {
    if (force) cancel()
    if (jobs.length >= capacity) return
    if (force || broken || typeof Worker === 'undefined') {
      local ??= cache(c, zone)
      jobs.push({ x, z, payload: local.update(x, z, force) })
      return
    }
    local = null
    const initial = !worker
    if (initial) {
      worker = new Worker(new URL('./landworker.js', import.meta.url), { type: 'module' })
      const current = worker
      worker.onmessage = ({ data }) => {
        if (worker !== current) return
        const job = jobs.find((j) => j.ref === data.ref)
        if (!job) return
        const elapsed = (performance.now() - job.posted) * 0.001
        if (elapsed > 0 && elapsed < maxSampleAge) lag = Math.max(elapsed, lag * 0.989)
        job.payload = data.payload
      }
      worker.onerror = () => {
        if (worker !== current) return
        broken = true
        cancel()
      }
    }
    // Exclude startup, shader compilation and long background-tab pauses.
    jobs.push({ ref: ++ref, x, z, posted: initial ? NaN : performance.now() })
    // A tab opened before the update can still start workers from
    // the current server. Opt into the packed tree format explicitly.
    worker.postMessage({
      ref,
      chart: initial ? c.chart : undefined,
      trees,
      origin: zone,
      x,
      z,
      // Existing tabs still reconstruct nine-cell strips; only an
      // expanded receiver may request thirteen-cell strips.
      meadowFormat: initial && trees === 2 ? 1 : undefined,
      // Keep the strip width independent of the coordinate format.
      localRoots: initial && trees === 2 ? 1 : undefined,
      terrainFormat: initial ? 1 : undefined,
      // Both tree roots and ground request the same shoreline survey.
      shoreFormat: initial && trees !== 2 ? 1 : undefined,
      // Format 2 keeps the parent normals but derives the remaining
      // parent attributes in the visible window. An older worker that
      // cannot serve this format falls back to full terrain sheets.
      blockFormat: initial && !trees ? 2 : undefined,
      standFormat: initial && trees === true ? 1 : undefined,
      contactFormat: initial && trees === true ? 1 : undefined,
    })
  }
  const ready = () => !!jobs[0]?.payload
  return {
    request,
    // A newer reply can be fast while an older one still blocks the
    // queue. Its age is already a lower bound on the time we must cover.
    latency() {
      const posted = jobs[0]?.posted
      if (!Number.isFinite(posted)) return lag
      const age = (performance.now() - posted) * 0.001
      return age > lag && age < maxSampleAge ? age : lag
    },
    entryLead: () => Math.min(0.41, lag * 1.035 + 0.052),
    started: () => !!(worker || local),
    ready,
    target: () => jobs.at(-1),
    pending: () => jobs.length,
    has: (x, z) => jobs.some((q) => q.x === x && q.z === z),
    take: () => (ready() ? jobs.shift().payload : undefined),
    cancel,
  }
}

// One coordinate frame owns the three streams and their delta histories.
// Nothing here touches a material, geometry, contact map or navigation
// reading. A new frame can therefore catch up without freezing the old one.
export function landWindow(c, zone, previous) {
  const plane = gridBasis(zone)
  const lag = previous?.latency()
  const ground = channel(c, zone, false, lag?.[0]),
    plants = channel(c, zone, true, lag?.[1]),
    grass = channel(c, zone, 2, lag?.[2])
  const forecast = clipQueue(),
    motion = flightLead(),
    stands = coverQueue(4),
    meadows = coverQueue(10)
  let terrain, green, turf, visiblePage
  let initialWait = 0,
    held = 0
  function drain() {
    while (ground.ready()) forecast.push(ground.take())
    while (plants.ready()) stands.push(plants.take())
    while (grass.ready()) meadows.push(grass.take())
  }
  // A reconnect can give us an airspeed and course but no recent
  // displacement. Cover either exit from a turn until a new chord
  // arrives. Send both sides only once per hold, then return to the
  // centre line so the delta stream can keep following the flight.
  function flanks(x, z, gx, gz, speed, capacity, close) {
    if (ground.pending() < 3 || ground.pending() + 3 > capacity) return
    const scale = speed / Math.max(1, Math.hypot(gx - x, gz - z))
    const u = (gx - x) * scale,
      v = (gz - z) * scale
    for (const cross of [-2 * tick, 2 * tick]) {
      const a = x + u * reserveTime + v * cross,
        b = z + v * reserveTime - u * cross
      if (!ground.has(a, b)) ground.request(a, b, false, capacity)
      if (close) {
        const i = vergeIndex(a),
          j = vergeIndex(b)
        if (!grass.has(i, j) && !meadows.has(i, j)) grass.request(i, j, false, 12)
      }
    }
    ground.request(gx, gz, false, capacity)
  }
  function sample(at, { detail, close, force, track, finalRange, target }, center, warming = false) {
    const [x, z] = planePoint(plane, c.R, at)
    const focus =
      !force && center && (track?.phase === 'air' || finalRange)
        ? clipFocus(x, z, center, track.speed, track.dt)
        : null
    const [cx, cz] = focus || [x, z]
    if (force) {
      forecast.reset()
      if (detail) stands.reset()
      if (close) meadows.reset()
    } else drain()
    const entry = track?.phase === 'entry'
    // A second window follows the same flight, even while it has no
    // displayed mesh. Estimate its velocity in its own tangent plane.
    const air = track?.phase === 'air'
    const stream = !force && track?.dt > 0 && !!(center || air)
    motion.step(x, z, stream && track.dt, entry ? 2300 : track?.speed)
    const end = stream && finalRange && { to: planePoint(plane, c.R, target), range: finalRange }
    // The last reply on one stream may be fast while the other two
    // already see a stall. Use the longest active delay for the same
    // turn. Keep part of the peak inside the overlap to avoid overshoot.
    const lag = Math.max(ground.latency(), detail ? plants.latency() : 0, close ? grass.latency() : 0)
    // Keep a little over a second in reach even if a fast worker stalls
    // without warning. The first uncropped sheet has at least 80 m to
    // spare after snapping (21 minus 16 posts at 16 m). Vegetation has
    // at least one 160 m cell. Slow flight can use the measured lag.
    const manual = air && !end
    const late = manual && lag > 1.02
    const reserve = (spare) => (manual && track.speed > 0 ? reserveTime - spare / track.speed : 0)
    const lead = Math.min(late ? reserveTime : 0.9, Math.max(reserve(standSize), (lag || 0.61) * 0.96 + 0.06))
    // The displayed course is measured across a tick, centred half
    // a tick behind the aircraft. Keep that margin on top of latency.
    const groundLead = Math.min(late ? 1.3 : 1, Math.max(reserve(80), (lag || 0.71) + tick / 2))
    let coasting = false
    function ahead(source, visible, limit) {
      // Request the current position first. Once the initial reply has
      // drained, a forecast may already be ahead of the displayed patch.
      if (!visible && !source.started()) return [x, z]
      const seconds = !air ? source.entryLead() : source === ground ? groundLead : lead
      if (end) return flareLead(x, z, end, track.speed, seconds, limit)
      const p = motion.ahead(seconds, limit)
      // On a held network sample there is no displacement to measure.
      // Use the instrument track (wind, reverse and side jets included)
      // until two distinct displayed positions are available again.
      if (stream && air && track.speed > 0 && p[0] === x && p[1] === z && Number.isFinite(track.course)) {
        coasting = true
        const d = Math.min(track.speed * seconds, limit)
        return planePoint(
          plane,
          c.R,
          offsetPoint(at, d * Math.sin(track.course), d * Math.cos(track.course), c.R),
        )
      }
      return p
    }
    const [gx, gz] = ahead(ground, terrain, entry ? 600 : late ? 672 : 512)
    const before = held
    held = manual && coasting && track.speed > 2 * standSize ? held + track.dt : 0
    if (stream && (!entry || end)) {
      // Even at 24 Hz we can request one strip on each axis through
      // a corner. The worker still only receives changed footprints.
      const capacity = late ? 32 : air ? flightQueueLimit : 12
      for (let i = 0; i < (entry || air ? 2 : 1); i++) {
        const pending = ground.target()
        const path = forecast.next(x, z, gx, gz, pending, entry, ground.pending())
        if (!path) break
        ground.request(...path, false, capacity)
        if (ground.target() === pending) break
      }
      if (before < 2 * tick && held >= 2 * tick) flanks(x, z, gx, gz, track.speed, capacity, close)
    } else if (force || forecast.needed(gx, gz, ground.target())) {
      ground.request(gx, gz, force, stream ? 7 : 1)
    }
    if (detail) {
      // Tree centres snap to a 160 m lattice. Carry the next cell into
      // a long turn, but continue to show the nearest ready stand.
      const limit = end ? 280 : air ? apron + standSize : standSize * 2
      const [u, v] = ahead(plants, green, limit).map(standIndex)
      if (force || (!plants.has(u, v) && !stands.has(u, v)))
        plants.request(u, v, force, !stream ? 1 : late ? 8 : air ? 5 : 2)
    }
    if (close) {
      const limit = manual ? vergeEdge + 2 * vergeSize : vergeEdge - vergeSize / 2
      const [u, v] = ahead(grass, turf, limit).map(vergeIndex)
      // At 510 m/s a diagonal flight crosses just over eleven 64 m
      // cell boundaries per second. Keep extra slots for a long delay
      // and its recovery without starting another worker.
      if (force || (!grass.has(u, v) && !meadows.has(u, v)))
        grass.request(u, v, force, !stream ? 1 : late ? 18 : air ? 12 : 3)
    }

    drain()
    terrain = forecast.take(cx, cz, x, z) || terrain
    green = stands.take(x, z) || green
    turf = meadows.take(x, z) || turf
    if (!terrain || (!center && ((detail && !green) || (close && !turf)))) return
    // The first reply references the launch position. Wait for the
    // trailing strips too. Leave room for turns after the handover.
    // During a reconnect there is no previous image to hold. Bound the
    // extra wait after the first complete snapshot on a slow machine.
    if (!center && stream && air) initialWait += track.dt
    if (warming || (!center && stream && air && detail && initialWait < 0.4)) {
      const b = terrain.bounds
      const margin = warming ? 0 : 40
      if (x < b.left - margin || x > b.right + margin || z < b.top - margin || z > b.bottom + margin) return
      // Keep a full strip beyond the visible trees and grass (79 m).
      if (detail && Math.hypot(x - green.x, z - green.z) > apron - standSize) return
      if (close && Math.hypot(x - turf.x, z - turf.z) > vergeEdge - vergeReach - vergeSize) return
    }
    visiblePage = renderWindow(terrain, cx, cz, visiblePage)
    return { terrain: visiblePage, green, turf, focus: [cx, cz] }
  }
  function cancel() {
    ground.cancel()
    plants.cancel()
    grass.cancel()
    forecast.reset()
    stands.reset()
    meadows.reset()
    terrain = green = turf = visiblePage = null
  }
  return {
    plane,
    zone,
    sample,
    cancel,
    latency: () => [ground.latency(), plants.latency(), grass.latency()],
  }
}
