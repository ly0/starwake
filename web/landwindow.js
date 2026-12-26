import { offsetPoint } from './crust.js'
import { flightTickMs } from './flightbuffer.js'
import { firstSheet, renderWindow } from './landreserve.js'
import { heightCache, springGrid, gridBasis, planePoint, pitch, shift, snapped } from './heightfield.js'
import {
  flightLead,
  clipQueue,
  clipFocus,
  flareLead,
  flightQueueLimit,
  cruiseLead,
  reserveTime,
} from './flightlead.js'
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

// A 1.25 s result can first be seen 1.4 s after dispatch at five
// frames per second. Ignore longer delays from a suspended tab.
export const maxSampleAge = 1.5
export const expandedPreload = (mode) => mode === true || mode === 'wide' || mode === 'max'
const tick = flightTickMs / 1000
const delayedLead = 1.3
const strip = shift * pitch(0)
const wingSpeed = 4 * strip
const normal = { ground: flightQueueLimit, trees: 5, grass: 12 }
const delayed = { ground: 32, trees: 8, grass: 18 }
const boosted = { ground: 36, trees: 10, grass: 22 }

// The overlap already covers the first 80 m of ground and one stand of
// vegetation. Budget the additional distance gained under acceleration.
// Keep a strip through the bottom of a braking manoeuvre when the next
// sample may already be accelerating again. A hover needs no extension.
function extend(p, x, z, speed, acceleration, limit, surface, late) {
  const restart = surface && late && speed < 256 ? 96 * (1 - speed / 256) * Math.min(1, speed / 64) : 0
  if (!restart && !acceleration) return p
  const dx = p[0] - x,
    dz = p[1] - z
  const range = Math.hypot(dx, dz)
  if (!range) return p
  const mean = speed + (delayedLead / 2) * acceleration
  const reserve = acceleration ? reserveTime * mean - (surface ? 80 : standSize) : 0
  const wanted = Math.min(limit, Math.max(range + restart, reserve))
  return wanted > range ? [x + (dx * wanted) / range, z + (dz * wanted) / range] : p
}

// Near the first sheet without extra blocks to crop, a diagonal
// forecast may cross a corner too soon. A turn or brake
// can carry the ship through the adjacent square instead. Keep a
// second sample two posts inside that edge, in the same delta stream.
function insideCorner(x, z, [gx, gz], last, level) {
  const d = pitch(level)
  const crosses = (a, b) => snapped(a, d) !== snapped(b, d)
  const toward = (a, b) => a + Math.max(-2 * d, Math.min(2 * d, b - a))
  const u = toward(gx, x)
  const v = toward(gz, z)
  if (crosses(gx, last.x) && crosses(gz, v)) return [gx, v]
  if (crosses(gz, last.z) && crosses(gx, u)) return [u, gz]
}

// Projection and timing are separate. Workers can be behind or deliver
// immediately, but an incomplete or superseded set never reaches the GPU.
function channel(c, zone, trees, coverage, lag = 0) {
  let worker,
    sentWide,
    sentRapid,
    slowStart = false,
    ref = 0,
    local,
    broken = false
  const jobs = []
  const cache = trees === 2 ? vergeCache : trees ? forestCache : heightCache
  function cancel() {
    worker?.terminate()
    worker = local = null
    slowStart = false
    jobs.length = 0
  }
  // Let several strips travel at once on a fast approach. Keep the
  // queue bounded and always unpack in order: each reply is a delta.
  function request(x, z, force, capacity = 1) {
    if (force) cancel()
    if (jobs.length >= capacity) return
    if (force || broken || typeof Worker === 'undefined') {
      local ??= cache(c, zone)
      jobs.push({ x, z, payload: local.update(x, z, force, coverage.wide, coverage.rapid) })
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
        // A slow first survey can leave no time to expand before
        // liftoff. Cover one extra ring until a routine delta arrives,
        // but keep startup and shader time out of the course forecast.
        slowStart = job.initial && elapsed >= 5 * tick && elapsed < maxSampleAge
        if (!job.initial && elapsed > 0 && elapsed < maxSampleAge) lag = Math.max(elapsed, lag * 0.989)
        if (data.inset !== undefined && coverage.inset === undefined) coverage.inset = data.inset
        job.payload = data.payload
      }
      worker.onerror = () => {
        if (worker !== current) return
        broken = true
        cancel()
      }
    }
    jobs.push({ ref: ++ref, x, z, initial, posted: performance.now() })
    // A tab opened before the update can still start workers from
    // the current server. Opt into the packed tree format explicitly.
    sentWide = coverage.wide
    sentRapid = coverage.rapid
    worker.postMessage({
      ref,
      wide: sentWide,
      rapid: sentRapid,
      chart: initial ? c.chart : undefined,
      insetFormat: initial && !trees && c.spring && coverage.inset === undefined ? 1 : undefined,
      trees,
      origin: zone,
      x,
      z,
      // Older tabs still ask for nine or thirteen cells. Extra grass
      // rings are opt-in on each request, including after a resize.
      meadowFormat: initial && trees === 2 ? 2 : undefined,
      // Keep the strip width independent of the coordinate format.
      localRoots: initial && trees === 2 ? 1 : undefined,
      terrainFormat: initial ? 1 : undefined,
      // Both tree roots and ground request the same shoreline survey.
      shoreFormat: initial && trees !== 2 ? 1 : undefined,
      // Opt in for both workers. Each 4 m fan changes the ground and
      // the resting height of objects rooted on it.
      slopeFormat: initial && trees !== 2 ? 1 : undefined,
      // Format 2 keeps the parent normals but derives the remaining
      // parent attributes in the visible window. An older worker that
      // cannot serve this format falls back to full terrain sheets.
      blockFormat: initial && !trees ? 2 : undefined,
      // Advertise the five-grid crop separately. A cached worker
      // can still deliver the three-grid compact format to this tab.
      ridgeFormat: initial && !trees ? 1 : undefined,
      // Opt in separately so an open five-grid tab keeps its old deltas.
      hillFormat: initial && !trees ? 1 : undefined,
      // Older tabs expect the 20-block footprint at maximum speed.
      fullMargin: initial && !trees ? 1 : undefined,
      standFormat: initial && trees === true ? 1 : undefined,
      contactFormat: initial && trees === true ? 1 : undefined,
    })
  }
  const ready = () => !!jobs[0]?.payload
  return {
    request,
    resizing: () => !!worker && (coverage.wide !== sentWide || coverage.rapid !== sentRapid),
    // A newer reply can be fast while an older one still blocks the
    // queue. Its age is already a lower bound on the time we must cover.
    latency() {
      const pending = jobs[0]
      if (!pending || pending.initial) return lag
      const age = (performance.now() - pending.posted) * 0.001
      return age > lag && age < maxSampleAge ? age : lag
    },
    entryLead: () => Math.min(0.41, lag * 1.035 + 0.052),
    slowStart: () => slowStart,
    failed: () => broken,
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
  const coverage = { wide: false, rapid: false }
  const ground = channel(c, zone, false, coverage, lag?.[0]),
    plants = channel(c, zone, true, coverage, lag?.[1]),
    grass = channel(c, zone, 2, coverage, lag?.[2])
  const forecast = clipQueue(),
    motion = flightLead(),
    stands = coverQueue(5),
    meadows = coverQueue(11)
  let terrain, green, turf, visiblePage
  let initialWait = 0,
    held = 0,
    previousSpeed = 0,
    reacquiring = false
  function drain() {
    while (ground.ready()) forecast.push(ground.take())
    while (plants.ready()) stands.push(plants.take())
    while (grass.ready()) meadows.push(grass.take())
  }
  // Cover both possible exits once during a fast launch or a held radio
  // sample. Even a quiet worker can stall on the next turn. Always leave
  // a slot for the centre line so later deltas can continue from there.
  function flanks(x, z, gx, gz, speed, capacity, detail, close) {
    if (ground.pending() + 3 > capacity) return
    const scale = speed / Math.max(1, Math.hypot(gx - x, gz - z))
    const u = (gx - x) * scale,
      v = (gz - z) * scale
    const fast = speed > cruiseLead
    const width = fast ? 2.5 * tick : 2 * tick
    const ahead = fast ? reserveTime - tick / 2 : reserveTime
    // The final pair can land across an outer sheet boundary while
    // the ship is still halfway into the bank. Keep the inside pair
    // too, leaving the three original slots for the far end and exit.
    if (!fast && ground.pending() + 5 <= capacity) {
      for (const cross of [-width, width]) {
        const a = x + 0.75 * (u * ahead + v * cross)
        const b = z + 0.75 * (v * ahead - u * cross)
        if (!ground.has(a, b)) ground.request(a, b, false, capacity)
      }
    }
    for (const cross of [-width, width]) {
      const a = x + u * ahead + v * cross,
        b = z + v * ahead - u * cross
      if (!ground.has(a, b)) ground.request(a, b, false, capacity)
      if (fast && detail) {
        const i = standIndex(a),
          j = standIndex(b)
        if (!plants.has(i, j) && !stands.has(i, j)) plants.request(i, j, false, normal.trees)
      }
      if (close) {
        const i = vergeIndex(a),
          j = vergeIndex(b)
        if (!grass.has(i, j) && !meadows.has(i, j)) grass.request(i, j, false, normal.grass)
      }
    }
    ground.request(gx, gz, false, capacity)
  }
  // When hovering over a selected habitat, send one off-centre page
  // on idle queues. Keep the current view bound. On receipt the normal
  // bounded histories serve both endpoints without extra workers.
  function scout(at) {
    if (typeof Worker === 'undefined' || ground.failed() || plants.failed() || grass.failed()) return
    if (ground.pending() || plants.pending() || grass.pending()) return
    const [x, z] = planePoint(plane, c.R, at)
    if (!forecast.covers(x, z)) ground.request(x, z, false)
    const u = standIndex(x),
      v = standIndex(z)
    if (!stands.has(u, v)) plants.request(u, v, false)
    const i = vergeIndex(x),
      j = vergeIndex(z)
    if (!meadows.has(i, j)) grass.request(i, j, false)
  }
  function sample(at, { detail, close, force, track, finalRange, target }, center, warming = false) {
    // Keep synchronous fallback sampling on the visible path only.
    if (track?.background && (ground.failed() || plants.failed() || grass.failed())) return null
    const [x, z] = planePoint(plane, c.R, at)
    // Once the display budget has expired, a late reply can still put
    // the correct ground under the ship in one frame. Do not ease the
    // clipmap across kilometres of terrain the crew never flew through.
    if (force || track?.phase !== 'air') reacquiring = false
    else if (track.rejoin && !track.dt) reacquiring = true
    const focus =
      !force && !reacquiring && center && (track?.phase === 'air' || finalRange)
        ? clipFocus(x, z, center, track.speed, track.dt)
        : null
    const aim = focus || [x, z]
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
    const moved = motion.step(
      x,
      z,
      stream && track.dt,
      entry ? 2300 : track?.speed,
      air && !finalRange ? track.side : 0,
      air && !track.background && !track.rejoin && !track.interrupted,
    )
    const end = stream && finalRange && { to: planePoint(plane, c.R, target), range: finalRange }
    // The last reply on one stream may be fast while the other two
    // already see a stall. Use the longest active delay for the same
    // turn. Keep part of the peak inside the overlap to avoid overshoot.
    const lag = Math.max(ground.latency(), detail ? plants.latency() : 0, close ? grass.latency() : 0)
    const manual = air && !end
    // A boost can cross several strips before the first reply. Start
    // widening on the first moving fix, including a launch from hover.
    const boosting = manual && track.boost && track.speed > 0
    const acceleration = manual ? motion.acceleration() : 0
    // Request the next width while the first reply is unmeasured
    // or already more than half a tick old. A missing draw during
    // a powered launch can consume the entire intermediate ring.
    const accelerating = acceleration > 64
    const travel = manual ? (track.speed + (acceleration * delayedLead) / 2) * delayedLead : Infinity
    const launchReserve = acceleration > 32 && (!lag || lag > tick / 2) && travel > strip / 2
    // At four fine strips per second even unboosted cruise can use the
    // extra apron. Allow a strip of hysteresis for wind and sideslip.
    if (expandedPreload(track?.preload) || boosting || launchReserve || (manual && ground.slowStart()))
      coverage.wide = true
    else if (!manual || track.speed < wingSpeed - strip) coverage.wide = false
    else if (track.speed >= wingSpeed) coverage.wide = true
    // A long reply or a coarse clock may leave no room to catch up.
    // Hold the largest reserve through a climb while thrust continues.
    // The usual exit threshold applies again as soon as boost ends.
    const early = boosting && (track.dt > tick / 2 || lag * track.speed >= cruiseLead || launchReserve)
    // Manual maximum includes a hover, wildlife observation and
    // warming the destination before the first visible frame.
    if (track?.preload === 'max') coverage.rapid = true
    else if (!manual || !coverage.wide) coverage.rapid = false
    else if (track.speed >= cruiseLead || early) coverage.rapid = true
    else if (!boosting && track.speed < cruiseLead - strip) coverage.rapid = false
    // If one second of travel already reaches the normal horizon, open
    // the extended queue as soon as the delay consumes that distance.
    const sparse = manual && track.dt > 0 && track.speed * track.dt > strip * 0.75
    const fast = manual && (track.speed > cruiseLead || sparse)
    const late = manual && ((sparse && lag > 0.45) || lag > 1.02 || (fast && lag * track.speed > cruiseLead))
    const long = fast && late
    const slots = long ? boosted : late ? delayed : normal
    // Slow frames round worker delivery up to the next draw. Budget the
    // next interval and half a sample of rounding, less the existing
    // half-tick allowance. A tab suspension never extends the forecast.
    const delay = Math.max(0, 1.5 * Math.min(tick, track?.dt || 0) - tick / 2)
    const reserve = (spare) => (manual && track.speed > 0 ? reserveTime + delay - spare / track.speed : 0)
    const lead = Math.min(
      long ? reserveTime + tick / 2 : late ? reserveTime : 0.9,
      Math.max(reserve(standSize), (lag || 0.61) * 0.96 + 0.06),
    )
    // The displayed course is measured across a tick, centred half
    // a tick behind the aircraft. On a fast, delayed turn leave a
    // second half tick for the next draw in both forecasts.
    const groundLead = Math.min(
      late ? delayedLead : 1,
      Math.max(reserve(80), (lag || 0.71) + (long ? tick : tick / 2)),
    )
    let coasting = false
    function ahead(source, visible, limit) {
      // Request the current position first. Once the initial reply has
      // drained, a forecast may already be ahead of the displayed patch.
      if (!visible && !source.started()) return [x, z]
      const seconds = !air ? source.entryLead() : source === ground ? groundLead : lead
      if (end) return flareLead(x, z, end, track.speed, seconds, limit)
      const p = motion.ahead(seconds, limit, source !== ground && manual)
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
      return manual && track.speed > 0
        ? extend(p, x, z, track.speed, acceleration, limit, source === ground, late)
        : p
    }
    // Leave at least one full strip beyond the predicted point, or
    // the distance covered in the next slow reply. If that exceeds
    // two strips, return to the full sequence of cruise requests.
    // Before any non-startup reply we have no latency measurement.
    // Ask for the first new strip as soon as it enters the forecast.
    const margin = travel <= 2 * strip && !(accelerating && !lag) ? Math.max(strip, travel) : 0
    const reach = entry ? 600 : long ? 896 : late ? 672 : fast ? 768 : cruiseLead
    const [gx, gz] = ahead(ground, terrain, reach)
    const before = held
    held = manual && coasting && track.speed > wingSpeed ? held + track.dt : 0
    // Under hard acceleration the next turn can start before the first
    // stalled reply. Preload the sides once as the projected travel
    // crosses the forest apron. Fast replies can follow the turn directly.
    const launch =
      manual &&
      previousSpeed > 0 &&
      previousSpeed * reserveTime < apron &&
      track.speed * reserveTime >= apron &&
      accelerating &&
      lag > 0.08
    previousSpeed = track?.speed || 0
    if (manual && moved && !force) {
      // The first fix after a camera cut can land a full strip away
      // from the primed position. Queue the hull before either forecast.
      if (forecast.needed(x, z, ground.target())) ground.request(x, z, false, slots.ground)
      if (detail) {
        const u = standIndex(x),
          v = standIndex(z)
        if (!plants.has(u, v) && !stands.has(u, v)) plants.request(u, v, false, slots.trees)
      }
      if (close) {
        const u = vergeIndex(x),
          v = vergeIndex(z)
        if (!grass.has(u, v) && !meadows.has(u, v)) grass.request(u, v, false, slots.grass)
      }
    }
    if (stream && (!entry || end)) {
      // A slow frame or a resumed flight can travel several strips.
      // Keep the first intermediate request, then send the endpoint
      // before the backlog of corner strips outruns a new chart.
      const capacity = air ? slots.ground : 12
      for (let i = 0; i < (entry || air ? 2 : 1); i++) {
        const pending = ground.target()
        const count = ground.pending()
        // Above one strip per half tick a turn can consume the
        // normal merge window before the following reply arrives.
        // Keep three slots free for a pair of flanks and the endpoint.
        const tight = long && count + 3 < capacity && track.speed * tick > 2 * strip
        const path =
          i === 1 && (sparse || track.rejoin)
            ? forecast.needed(gx, gz, pending) && [gx, gz]
            : forecast.next(x, z, gx, gz, pending, entry, count, margin, tight)
        if (!path) break
        // Under load the last slot may be the only chance to cover
        // the inside of a fast bend. The corner crosses one axis of
        // the next sheet, so the next pass can continue from it.
        if (late && track.speed > wingSpeed && pending && count < capacity) {
          const corner = insideCorner(x, z, path, pending, terrain ? firstSheet(terrain.layers[0]) : 5)
          if (corner) ground.request(...corner, false, capacity)
        }
        ground.request(...path, false, capacity)
        if (ground.target() === pending) break
      }
      // One long foreground draw can span a second helm command.
      // Keep the two possible exits as we resume the turn.
      const missed = long && track.dt > 1.25 * tick && !track.interrupted && !track.background
      if (launch || (before < 2 * tick && held >= 2 * tick) || missed) {
        const room = fast && !late ? delayed.ground : capacity
        flanks(x, z, gx, gz, track.speed, room, detail, close)
      }
    } else if (force || forecast.needed(gx, gz, ground.target())) {
      ground.request(gx, gz, force, stream ? 7 : 1)
    }
    // A preference change at rest does not cross a request boundary.
    // Queue a delta at the current width without tearing down the worker.
    if (ground.resizing()) ground.request(gx, gz, false, stream ? slots.ground : 1)
    if (detail) {
      // Tree centres snap to a 160 m lattice. Carry the next cell into
      // a long turn, but continue to show the nearest ready stand.
      // At 750 m/s a 1.25 s reply can cross almost six cells.
      const limit = end ? 280 : long ? 6 * standSize : air ? apron + standSize : standSize * 2
      const [u, v] = ahead(plants, green, limit).map(standIndex)
      if (force || plants.resizing() || (!plants.has(u, v) && !stands.has(u, v)))
        plants.request(u, v, force, !stream ? 1 : air ? slots.trees : 2)
    }
    if (close) {
      // Extend the visible range without moving the predicted centre
      // farther into a turn. Keep the old response budget per strip.
      const base = vergeEdge - 2 * vergeSize
      const limit = manual ? base + (long ? 3 : 2) * vergeSize : base - vergeSize / 2
      const [u, v] = ahead(grass, turf, limit).map(vergeIndex)
      // At 620 m/s a diagonal flight can cross 18 cell boundaries in
      // 1.25 s. Leave a few more slots for the two sides of a turn.
      if (force || grass.resizing() || (!grass.has(u, v) && !meadows.has(u, v)))
        grass.request(u, v, force, !stream ? 1 : air ? slots.grass : 3)
    }

    drain()
    terrain = forecast.take(aim[0], aim[1], x, z, air ? center : null, manual && focus) || terrain
    green = stands.take(x, z, coverage.wide, coverage.rapid) || green
    turf = meadows.take(x, z, coverage.wide, coverage.rapid) || turf
    if (!terrain || (!center && ((detail && !green) || (close && !turf)))) return
    if (reacquiring) {
      const { left, right, top, bottom } = terrain.bounds
      if (x >= left && x <= right && z >= top && z <= bottom) reacquiring = false
    }
    // The first reply references the launch position. Wait for the
    // trailing strips too. Leave room for turns after the handover.
    // During a reconnect there is no previous image to hold. Bound the
    // extra wait after the first complete snapshot on a slow machine.
    if (!center && stream && air) initialWait += track.dt
    if (warming || (!center && stream && air && detail && initialWait < 0.4)) {
      const b = terrain.bounds
      const margin = warming ? 0 : 40
      if (x < b.left - margin || x > b.right + margin || z < b.top - margin || z > b.bottom + margin) return
      // A chart handover keeps a spare strip beyond the visible trees
      // and grass. On re-entry we can use every loaded cell immediately.
      // Tree coverage is circular, while the meadow is a square.
      const live = track?.rejoin
      if (detail && Math.hypot(x - green.x, z - green.z) > apron + (live ? green.buffer || 0 : -standSize))
        return
      if (close) {
        const dx = Math.abs(x - turf.x),
          dz = Math.abs(z - turf.z)
        const d = live ? Math.max(dx, dz) : Math.hypot(dx, dz)
        if (d > vergeEdge - vergeReach + (live ? turf.buffer || 0 : -vergeSize)) return
      }
    }
    if (!force && !warming && !track?.background && track?.sight && detail && close) scout(track.sight)
    visiblePage = renderWindow(terrain, aim[0], aim[1], visiblePage)
    return { terrain: visiblePage, green, turf, focus: aim }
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
    inset() {
      // The local survey and pre-update workers can both lack the extra posts.
      if (coverage.inset === undefined) coverage.inset = springGrid(c, zone)
      return coverage.inset
    },
    latency: () => [ground.latency(), plants.latency(), grass.latency()],
  }
}
