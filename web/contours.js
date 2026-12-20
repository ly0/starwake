import * as T from 'three'
import { rangeBearing, smooth, interpolatePoint } from './crust.js'
import {
  indices,
  levelCount,
  stride,
  clipBounds,
  snapped,
  pitch,
  heightCache,
  planePoint,
  gridBasis,
  transportGrid,
  chartSpan,
} from './heightfield.js'
import { forestCache, standIndex, vergeCache } from './stand.js'

// Projection and timing are separate. Workers can be behind or deliver
// immediately, but an incomplete or superseded set never reaches the GPU.
function channel(c, trees) {
  let worker,
    home,
    busy = false,
    reply,
    ref = 0,
    local,
    broken = false
  const cache = trees === 2 ? vergeCache : trees ? forestCache : heightCache
  function cancel() {
    worker?.terminate()
    worker = home = reply = local = null
    busy = false
    ref++
  }
  function request(origin, x, z, force) {
    if (home !== origin || force) {
      cancel()
      home = origin
    }
    if (busy || reply) return
    if (force || broken || typeof Worker === 'undefined') {
      local ??= cache(c, home)
      reply = local.update(x, z, true)
      return
    }
    local = null
    const initial = !worker
    if (initial) {
      worker = new Worker(new URL('./landworker.js', import.meta.url), { type: 'module' })
      const current = worker
      worker.onmessage = ({ data }) => {
        if (worker !== current || ref !== data.ref) return
        busy = false
        reply = data.payload
      }
      worker.onerror = () => {
        if (worker !== current) return
        broken = true
        cancel()
      }
    }
    busy = true
    worker.postMessage({ ref: ++ref, chart: initial ? c.chart : undefined, trees, origin: home, x, z })
  }
  return {
    request,
    ready: () => !!reply,
    take() {
      let r = reply
      reply = null
      return r
    },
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
  let origin, frame, cover, zone, patch, plane, green, turf, base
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
    ground.cancel()
    plants.cancel()
    grass.cancel()
  }
  function accept(p) {
    const changed = origin !== zone
    if (changed && p.changes.length !== levelCount) throw Error('Incomplete terrain')
    origin = zone
    frame = plane
    for (const { i, x, z, vertices } of p.changes) {
      const tile = tiles[i]
      tile.x = x
      tile.z = z
      tile.set(vertices)
    }
    for (const [i, v] of tiles.entries()) {
      const pattern = topology(tiles[i - 1], v, i)
      if (v.geometry.index !== pattern) v.geometry.setIndex(pattern)
    }
    patch = clipBounds(tiles)
    if (changed) notify.terrain(origin)
  }
  function acceptCover(p) {
    if (!p || origin !== zone) return
    green = p
    cover = origin
    notify.plants(origin, p)
  }
  function upload(detail, close) {
    // Publish the first set in a new coordinate frame atomically. A slow
    // plant worker cannot strand the old trees on a new mountain.
    if (origin !== zone && (!ground.ready() || (detail && !plants.ready()) || (close && !grass.ready())))
      return
    const terrain = ground.take()
    if (terrain) accept(terrain)
    if (origin === zone) {
      acceptCover(plants.take())
      const g = grass.take()
      if (g) {
        base = origin
        turf = g
        notify.grass(g.instances)
      }
    }
  }
  function prepare(at, detail, force = false, advance, close = false) {
    if (!zone || rangeBearing(zone, at, c.R).range > limit) move(at)
    upload(detail, close)
    const [x, z] = planePoint(plane, c.R, advance || at)
    if (
      force ||
      origin !== zone ||
      tiles.some((v, i) => snapped(x, pitch(i)) !== v.x || snapped(z, pitch(i)) !== v.z)
    )
      ground.request(zone, x, z, force)
    if (detail && (force || cover !== zone || standIndex(x) !== green.x || standIndex(z) !== green.z))
      plants.request(zone, standIndex(x), standIndex(z), force)
    if (close && (force || base !== zone || snapped(x, 2) !== turf.x || snapped(z, 2) !== turf.z))
      grass.request(zone, snapped(x, 2), snapped(z, 2), force)
    upload(detail, close)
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
    const lead = incoming ? undefined : track?.ahead
    prepare(
      desired,
      h < 6700,
      force,
      lead,
      (c.terrain === 7 || c.terrain === 0) && h < 1800 && h - c.level(at) < 279,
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
    ready: () => !!origin && origin === cover,
    state: () => ({
      origin,
      anchor: tiles.map(({ x, z }) => [x, z]),
      trees: green && [green.x, green.z],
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
