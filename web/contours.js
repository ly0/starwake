import * as T from 'three'
import { rangeBearing, smooth, interpolatePoint, entryFix } from './crust.js'
import {
  indices,
  levelCount,
  stride,
  pitch,
  heightCache,
  planePoint,
  gridBasis,
  transportGrid,
  chartSpan,
} from './heightfield.js'
import { flightLead, clipQueue, clipFocus, flareLead, approachRange, finalApproach } from './flightlead.js'
import { forestCache, standIndex, vergeCache, vergeIndex, coverQueue } from './stand.js'

// Projection and timing are separate. Workers can be behind or deliver
// immediately, but an incomplete or superseded set never reaches the GPU.
function channel(c, trees) {
  let worker,
    home,
    ref = 0,
    local,
    lag = 0,
    broken = false
  const jobs = []
  const cache = trees === 2 ? vergeCache : trees ? forestCache : heightCache
  function cancel() {
    worker?.terminate()
    worker = home = local = null
    jobs.length = 0
  }
  // Let several strips travel at once on a fast approach. Keep the
  // queue bounded and always unpack in order: each reply is a delta.
  function request(origin, x, z, force, capacity = 1) {
    if (home !== origin || force) {
      cancel()
      home = origin
    }
    if (jobs.length >= capacity) return
    if (force || broken || typeof Worker === 'undefined') {
      local ??= cache(c, home)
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
        if (elapsed > 0 && elapsed < 0.4) lag = Math.max(elapsed, lag * 0.989)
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
    worker.postMessage({ ref, chart: initial ? c.chart : undefined, trees, origin: home, x, z })
  }
  const ready = () => !!jobs[0]?.payload
  return {
    request,
    // Reserve three display frames for scheduling and GPU upload.
    lead: () => Math.min(0.41, lag * 1.035 + 0.052),
    ready,
    target: () => jobs.at(-1),
    has: (x, z) => jobs.some((q) => q.x === x && q.z === z),
    take: () => (ready() ? jobs.shift().payload : undefined),
    cancel,
  }
}
const slices = [
  ['position', 3, 0],
  ['ground', 4, 3],
  ['normal', 3, 7],
  ['parentPosition', 3, 10],
  ['parentBed', 4, 13],
  ['parentVector', 4, 17],
]
function sheet() {
  const geometry = new T.BufferGeometry()
  // Always drawn in clipmap order. No bounding-sphere scan for a sheet
  // whose buffers are about to change again.
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 1e7)
  let a
  function set(vertices) {
    if (!a) {
      a = new T.InterleavedBuffer(vertices, stride).setUsage(T.DynamicDrawUsage)
      for (const [name, n, offset] of slices)
        geometry.setAttribute(name, new T.InterleavedBufferAttribute(a, n, offset))
    } else {
      a.array = vertices
      a.needsUpdate = true
    }
  }
  return { geometry, set }
}
export function rangeSheets(c, root, surface, water, uniforms, notify) {
  const patterns = new Map()
  function topology(fine, coarse, i) {
    const d = pitch(i),
      x = fine && (fine.x - coarse.x) / d,
      z = fine && (fine.z - coarse.z) / d
    const key = fine ? x + ':' + z : 'core'
    if (!patterns.has(key)) patterns.set(key, new T.BufferAttribute(indices(x, z), 1))
    return patterns.get(key)
  }
  const tiles = Array.from({ length: levelCount }, (_, i) => {
    const m = sheet()
    m.stone = new T.Mesh(m.geometry, surface)
    m.stone.frustumCulled = false
    m.stone.receiveShadow = true
    m.stone.renderOrder = -2
    root.add(m.stone)
    if (water) {
      m.lake = new T.Mesh(m.geometry, water)
      m.lake.frustumCulled = false
      m.lake.renderOrder = 3
      root.add(m.lake)
    }
    return m
  })
  const ground = channel(c, false),
    plants = channel(c, true),
    grass = channel(c, 2)
  const limit = chartSpan(c.R)
  const forecast = clipQueue(),
    motion = flightLead(),
    stands = coverQueue(3),
    meadows = coverQueue(6)
  let origin, frame, cover, zone, patch, plane, green, turf, survey, approach
  let staged = 0,
    hidden = false
  // WebGL allocates vertex buffers when projecting the scene. Submit one
  // zero-length draw per frame during descent, so all eleven levels are
  // ready on the first visible frame. This cannot paint over the globe.
  function uploadAhead() {
    if (!origin || origin !== zone || staged >= tiles.length) return
    hidden = true
    root.visible = true
    for (const [i, tile] of tiles.entries()) {
      tile.stone.visible = i === staged
      if (tile.lake) tile.lake.visible = false
      if (i === staged) tile.geometry.setDrawRange(0, 0)
    }
    staged++
  }
  function activate() {
    if (!hidden) return
    for (const tile of tiles) {
      tile.stone.visible = true
      if (tile.lake) tile.lake.visible = true
      tile.geometry.setDrawRange(0, Infinity)
    }
    hidden = false
  }
  const center = uniforms.clipCenter.value
  function move(at) {
    // Hold this frame over tens of kilometres. A complete replacement
    // remains off screen until it can be presented in one frame.
    zone = transportGrid(zone, at, c.R)
    staged = 0
    plane = gridBasis(zone)
    resetWindow()
    ground.cancel()
    plants.cancel()
    grass.cancel()
  }
  function resetWindow() {
    forecast.reset()
    stands.reset()
    meadows.reset()
  }
  function accept(p) {
    const changed = origin !== zone
    origin = zone
    frame = plane
    for (const { i, x, z, vertices } of p.layers) {
      const tile = tiles[i]
      if (!changed && tile.x === x && tile.z === z) continue
      tile.x = x
      tile.z = z
      tile.set(vertices)
    }
    for (const [i, v] of tiles.entries()) {
      const pattern = topology(tiles[i - 1], v, i)
      if (v.geometry.index !== pattern) v.geometry.setIndex(pattern)
    }
    patch = p.bounds
    if (changed) notify.terrain(origin)
  }
  function acceptCover(p) {
    if (!p || origin !== zone) return
    if (p.soundings) survey = p.soundings
    else if (cover !== origin) survey = null
    green = p
    cover = origin
    notify.plants(origin, p)
  }
  function upload(detail, close, x, z, eyeX, eyeZ) {
    // Publish the first set in a new coordinate frame atomically. A slow
    // plant worker cannot strand the old trees on a new mountain.
    if (origin !== zone && (!ground.ready() || (detail && !plants.ready()) || (close && !grass.ready())))
      return
    while (ground.ready()) forecast.push(ground.take())
    const terrain = forecast.take(x, z, eyeX, eyeZ)
    if (terrain) accept(terrain)
    if (origin === zone) {
      while (plants.ready()) stands.push(plants.take())
      while (grass.ready()) meadows.push(grass.take())
      acceptCover(stands.take(eyeX, eyeZ))
      const grassFrame = meadows.take(eyeX, eyeZ)
      if (grassFrame) {
        turf = grassFrame
        notify.grass(turf, origin)
      }
    }
  }
  function prepare(at, detail, force = false, track, close = false, finalRange) {
    if (!zone || rangeBearing(zone, at, c.R).range > limit) move(at)
    const [x, z] = planePoint(plane, c.R, at)
    const focus =
      !force && origin === zone && (track?.phase === 'air' || finalRange)
        ? clipFocus(x, z, center, track.speed, track.dt)
        : null
    const [cx, cz] = focus || [x, z]
    if (force) {
      forecast.reset()
      if (detail) stands.reset()
      if (close) meadows.reset()
    } else upload(detail, close, cx, cz, x, z)
    const entry = track?.phase === 'entry'
    motion.step(x, z, !force && origin === zone && track?.dt, entry ? 2300 : track?.speed)
    const stream = origin === zone && track?.dt > 0
    const end = stream &&
      !force &&
      finalRange && { to: planePoint(plane, c.R, approach.at), range: finalRange }
    const ahead = (seconds, limit) =>
      end ? flareLead(x, z, end, track.speed, seconds, limit) : motion.ahead(seconds, limit)
    const [gx, gz] = ahead(ground.lead(), entry ? 600 : 226)
    if (stream && (!entry || end) && !force) {
      // The last part of the glide can still cover more than a strip
      // per display frame. Keep a bounded pipeline and drain in order.
      for (let i = 0; i < (entry ? 2 : 1); i++) {
        const pending = ground.target()
        const path = forecast.next(x, z, gx, gz, pending, entry)
        if (!path) break
        ground.request(zone, ...path, false, entry ? 12 : 7)
        if (ground.target() === pending) break
      }
    } else if (force || forecast.needed(gx, gz, ground.target())) {
      ground.request(zone, gx, gz, force, stream ? 7 : 1)
    }
    if (detail) {
      const [u, v] = ahead(plants.lead(), end ? 280 : 127).map(standIndex)
      if (force || (!plants.has(u, v) && !stands.has(u, v))) plants.request(zone, u, v, force, stream ? 2 : 1)
    }
    if (close) {
      const [u, v] = ahead(grass.lead(), 112).map(vergeIndex)
      if (force || (!grass.has(u, v) && !meadows.has(u, v))) grass.request(zone, u, v, force, stream ? 3 : 1)
    }
    upload(detail, close, cx, cz, x, z)
    return focus
  }
  function update(at, h, force, track) {
    if (!c.solid) return
    // While still in orbit spend spare frames on the destination rather
    // than on the sub-satellite point passing kilometres per second.
    const incoming = track?.phase === 'entry'
    // The flight computer fixes its destination at the start of the leg.
    // A moving wildlife contact can change after that point.
    if (incoming && track.auto) approach ??= track.focus
    else approach = null
    const target = approach?.at || entryFix(track, at)
    if (h > 34500 && !force) {
      if (track?.phase === 'depart' && !target) prepare(at, true)
      else if (
        target &&
        (incoming || (track.auto && track.target !== null && (track.target < 3 || track.target >= 8)))
      )
        prepare(target, true)
      uploadAhead()
      return
    }
    // Center the landing approach on a gradually shortening look-ahead.
    // There is no wholesale jump to the sub-aircraft position at cloud base.
    const range = approach ? rangeBearing(at, target, c.R).range : 0
    const high = approach ? smooth((h - (approach.h || 0) - 13000) / 21300) : 0
    const aim = range > 0 ? 1 - (approachRange(range) * (1 - high)) / range : 0
    const desired = aim > 0 ? interpolatePoint(at, target, aim) : at
    const focus = prepare(
      desired,
      h < 6700,
      force,
      track,
      (c.terrain === 7 || c.terrain === 0) && h < 2500 && h - c.level(at) < 650,
      !high && range < finalApproach ? range : 0,
    )
    if (!origin || rangeBearing(origin, at, c.R).range > limit * 1.88) return
    activate()
    const [x, z] = focus || planePoint(frame, c.R, desired)
    center.set(Math.max(patch.left, Math.min(patch.right, x)), Math.max(patch.top, Math.min(patch.bottom, z)))
    // A spare-data strip allows a driver to reach a shared edge before
    // the GPU switches buffers. No land or canopy is hidden for lateness.
    return origin
  }
  return {
    update,
    prime(at) {
      if (c.solid) prepare(at, true)
      return !!origin && origin === zone && cover === zone
    },
    ready: () => !!origin && origin === cover,
    survey: () => (origin === cover ? survey : null),
    state: () => ({
      origin,
      anchor: tiles.map(({ x, z }) => [x, z]),
      trees: green && [green.x, green.z],
      grass: turf && [turf.x, turf.z],
      center: center.toArray(),
    }),
    dispose() {
      resetWindow()
      ground.cancel()
      plants.cancel()
      grass.cancel()
      for (const q of tiles) q.geometry.dispose()
      patterns.clear()
    },
  }
}
