import * as T from 'three'
import { rangeBearing, smooth, interpolatePoint, entryFix } from './crust.js'
import {
  trimFaces,
  indices,
  levelCount,
  stride,
  pitch,
  planePoint,
  transportGrid,
  chartSpan,
} from './heightfield.js'
import { approachRange, finalApproach } from './flightlead.js'
import { vergeCeiling } from './stand.js'
import { reliefCeiling, groundLimit } from './aircolumn.js'
import { landWindow } from './landwindow.js'
import { uploadGround } from './landreserve.js'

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
  let a,
    custom,
    cut,
    length = Infinity
  let pooled
  function set(layer, previous) {
    const { faces, rows } = layer
    if (layer.blocks) pooled = uploadGround(layer, pooled, pooled && a?.array === pooled ? previous : null)
    const vertices = layer.blocks ? pooled : layer.vertices
    if (a && (a.array.length !== vertices.length || !!faces !== !!custom)) {
      // WebGL buffers have a fixed size. Keep the geometry object used by
      // ground, water and the sun pass. A shared regular index may still
      // be in use by another sheet when this one first gains detail.
      if (!custom) geometry.setIndex(null)
      geometry.dispose()
      geometry.setIndex(null)
      a = custom = undefined
    }
    cut = faces && { faces, rows }
    if (cut && !custom) {
      custom = new T.BufferAttribute(new faces.constructor(faces.length), 1).setUsage(T.DynamicDrawUsage)
      geometry.setIndex(custom)
    }
    length = Infinity
    if (!a) {
      a = new T.InterleavedBuffer(vertices, stride).setUsage(T.DynamicDrawUsage)
      for (const [name, n, offset] of slices)
        geometry.setAttribute(name, new T.InterleavedBufferAttribute(a, n, offset))
    } else {
      a.array = vertices
      a.needsUpdate = true
    }
  }
  function trim(x, z) {
    if (!custom) return
    length = trimFaces(cut, x, z, custom.array)
    custom.needsUpdate = true
    return custom
  }
  return { geometry, set, trim, show: () => geometry.setDrawRange(0, length) }
}
export function rangeSheets(c, root, surface, water, uniforms, notify) {
  const patterns = new Map()
  function topology(fine, coarse, i) {
    const d = pitch(i),
      x = fine && (fine.x - coarse.x) / d,
      z = fine && (fine.z - coarse.z) / d
    if (coarse.pattern && coarse.left === x && coarse.top === z) return coarse.pattern
    coarse.left = x
    coarse.top = z
    const split = coarse.trim(x, z)
    if (split) return split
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
  const limit = chartSpan(c.R)
  let origin, frame, cover, patch, green, turf, survey, approach, active, next
  let overlapTime = 0,
    warmFor = 0
  let staged = 0,
    hidden = false
  // WebGL allocates vertex buffers when projecting the scene. Submit one
  // zero-length draw per frame during descent, so all eleven levels are
  // ready on the first visible frame. This cannot paint over the globe.
  function uploadAhead() {
    if (!origin || origin !== active.zone || staged >= tiles.length) return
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
      tile.show()
    }
    hidden = false
  }
  const center = uniforms.clipCenter.value

  function discardNext() {
    next?.cancel()
    next = null
  }
  function promote(candidate) {
    active?.cancel()
    active = candidate
    staged = 0
  }
  function accept(p) {
    const changed = origin !== active.zone
    origin = active.zone
    frame = active.plane
    for (const layer of p.layers) {
      const { i, x, z } = layer
      const tile = tiles[i]
      if (!changed && tile.x === x && tile.z === z) continue
      tile.set(layer, changed ? null : tile)
      tile.x = x
      tile.z = z
      tile.pattern = null
    }
    for (const [i, v] of tiles.entries()) {
      const pattern = topology(tiles[i - 1], v, i)
      if (v.geometry.index !== pattern) v.geometry.setIndex(pattern)
      v.pattern = pattern
      if (!hidden) v.show()
    }
    patch = p.bounds
    if (changed) notify.terrain(origin)
  }
  function acceptCover(p) {
    if (!p || p === green) return
    if (p.soundings) survey = p.soundings
    else if (cover !== origin) survey = null
    green = p
    cover = origin
    notify.plants(origin, p)
  }
  function publish({ terrain, green: plants, turf: grass, focus }) {
    if (patch !== terrain.bounds) accept(terrain)
    acceptCover(plants)
    if (grass && grass !== turf) {
      turf = grass
      notify.grass(turf, origin)
    }
    return focus
  }
  function prepare(at, detail, force = false, track, close = false, finalRange) {
    const dist = active ? rangeBearing(active.zone, at, c.R).range : Infinity
    const options = { detail, force, track, close, finalRange, target: approach?.at }
    // A long low pass can outrun the first full window while its workers
    // are still starting. Give both projections the same live ground
    // track for a short overlap. Only one of them ever reaches WebGL.
    const continuous =
      !force &&
      detail &&
      track?.phase === 'air' &&
      track.dt > 0 &&
      origin &&
      origin === active.zone &&
      dist < limit * 1.12
    // On a slow stream, the launch mesh and first incremental strip
    // can each cost a full round trip. Warm both before retiring the
    // previous chart. Freeze this estimate once the overlap opens.
    const leadTime = next
      ? warmFor
      : continuous
        ? Math.min(2.2, Math.max(0.9, 0.4 + 2 * Math.max(...active.latency())))
        : 0
    const overlap = Math.min(limit * 0.12, 600 * leadTime)
    const advance = continuous ? Math.min(overlap, Math.max(0, track.speed || 0) * leadTime) : 0
    if (next && (!continuous || dist < limit - overlap - 120)) discardNext()
    if (!continuous && dist > limit) {
      promote(landWindow(c, transportGrid(active?.zone, at, c.R), active))
    } else if (continuous && (next || dist >= limit - advance)) {
      if (!next) {
        next = landWindow(c, transportGrid(active.zone, at, c.R), active)
        overlapTime = 0
        warmFor = leadTime
      }
      overlapTime += track.dt
      const ready = next.sample(at, options, null, true)
      // The first complete snapshot can be followed by a gap while the
      // queue refills. Keep both forecasts until the boundary. If the
      // pilot levels off or slows down, retire the old one on time.
      if (ready && (dist >= limit || overlapTime >= leadTime)) {
        promote(next)
        next = null
        return publish(ready)
      }
    }
    const page = active.sample(at, options, origin === active.zone ? center : null)
    return page && publish(page)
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
    if (h > reliefCeiling && !force) {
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
      // Keep the same forecast over both sides of a ravine. Clearance
      // directly below the hull can close much faster than a worker
      // round trip. Leave a descent margin above the highest grass.
      (c.terrain === 7 || c.terrain === 0) && h < 2500 && (h < vergeCeiling + 650 || h - c.level(at) < 650),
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
      return !!origin && origin === active.zone && cover === origin
    },
    ready: () => !!origin && origin === cover,
    survey: () => (origin === cover ? survey : null),
    extent(at) {
      const [x, z] = planePoint(frame, c.R, at)
      const edge = tiles[levelCount - 1]
      return groundLimit(c.R, x, z, edge.x, edge.z)
    },
    state: () => ({
      origin,
      anchor: tiles.map(({ x, z }) => [x, z]),
      trees: green && [green.x, green.z],
      grass: turf && [turf.x, turf.z],
      center: center.toArray(),
    }),
    dispose() {
      discardNext()
      active?.cancel()
      for (const q of tiles) q.geometry.dispose()
      patterns.clear()
    },
  }
}
