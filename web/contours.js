import * as T from 'three'
import { rangeBearing, smooth, interpolatePoint } from './crust.js'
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
import { flightLead, clipQueue } from './flightlead.js'
import { forestCache, standIndex, vergeCache, vergeIndex } from './stand.js'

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
  // A fine ring and a coarser one can cross their thresholds only a
  // few metres apart. Allow one more strip in flight, never a backlog.
  // Unpack in request order because each result is a delta.
  function request(origin, x, z, force, pipeline = false) {
    if (home !== origin || force) {
      cancel()
      home = origin
    }
    if (jobs.length >= (pipeline ? 2 : 1)) return
    if (force || broken || typeof Worker === 'undefined') {
      local ??= cache(c, home)
      jobs.push({ x, z, payload: local.update(x, z, true) })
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
        if (elapsed > 0 && elapsed < 0.4) lag = Math.max(elapsed, lag * 0.975)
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
    lead: () => Math.min(0.19, lag + 0.023),
    ready,
    target: () => jobs.at(-1),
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
    motion = flightLead()
  let origin, frame, cover, zone, patch, plane, green, turf, base, survey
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
    forecast.reset()
    ground.cancel()
    plants.cancel()
    grass.cancel()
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
  function upload(detail, close, x, z) {
    // Publish the first set in a new coordinate frame atomically. A slow
    // plant worker cannot strand the old trees on a new mountain.
    if (origin !== zone && (!ground.ready() || (detail && !plants.ready()) || (close && !grass.ready())))
      return
    while (ground.ready()) forecast.push(ground.take())
    const terrain = forecast.take(x, z)
    if (terrain) accept(terrain)
    if (origin === zone) {
      acceptCover(plants.take())
      const g = grass.take()
      if (g) {
        base = origin
        turf = g
        notify.grass(g, origin)
      }
    }
  }
  function prepare(at, detail, force = false, track, close = false) {
    if (!zone || rangeBearing(zone, at, c.R).range > limit) move(at)
    const [x, z] = planePoint(plane, c.R, at)
    if (force) forecast.reset()
    else upload(detail, close, x, z)
    const entry = track?.phase === 'entry'
    motion.step(x, z, !force && origin === zone && track?.dt, entry ? 2300 : track?.speed)
    const [gx, gz] = motion.ahead(ground.lead(), entry ? 230 : 70)
    if (force || forecast.needed(gx, gz, ground.target()))
      ground.request(zone, gx, gz, force, origin === zone && track?.dt > 0)
    if (detail) {
      const [u, v] = motion.ahead(plants.lead(), 90).map(standIndex)
      if (force || cover !== zone || u !== green.x || v !== green.z) plants.request(zone, u, v, force)
    }
    if (close) {
      const [u, v] = motion.ahead(grass.lead(), 64).map(vergeIndex)
      if (force || base !== zone || u !== turf.x || v !== turf.z) grass.request(zone, u, v, force)
    }
    upload(detail, close, x, z)
  }
  function update(at, h, force, track) {
    if (!c.solid) return
    // While still in orbit spend spare frames on the destination rather
    // than on the sub-satellite point passing kilometres per second.
    const target = track?.focus?.at
    const incoming = target && track.phase === 'entry'
    if (h > 34500 && !force) {
      if (track?.phase === 'depart' && !target) prepare(at, true)
      else if (
        incoming ||
        (target && track.auto && track.target !== null && (track.target < 3 || track.target >= 8))
      )
        prepare(target, true)
      uploadAhead()
      return
    }
    // Center the landing approach on a gradually shortening look-ahead.
    // There is no wholesale jump to the sub-aircraft position at cloud base.
    const aim = incoming ? smooth((h - 640) / 7950) : 0
    const desired = aim > 0 ? interpolatePoint(at, target, aim) : at
    prepare(
      desired,
      h < 6700,
      force,
      track,
      (c.terrain === 7 || c.terrain === 0) && h < 2500 && h - c.level(at) < 650,
    )
    if (!origin || rangeBearing(origin, at, c.R).range > limit * 1.88) return
    activate()
    const [x, z] = planePoint(frame, c.R, at)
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
      ground.cancel()
      plants.cancel()
      grass.cancel()
      for (const q of tiles) q.geometry.dispose()
      patterns.clear()
    },
  }
}
