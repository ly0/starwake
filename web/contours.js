import * as T from 'three'
import { springMesh } from './basinmesh.js'
import { rangeBearing, smooth, interpolatePoint, entryFix } from './crust.js'
import {
  half,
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
import { uploadGround, shoreMesh } from './landreserve.js'

import { crestFrame } from './treeline.js'
import { screenSheet, sightLines, sunSheets, waterSheets } from './viewshed.js'

const slices = [
  ['position', 3, 0],
  ['ground', 4, 3],
  ['normal', 3, 7],
  ['parentPosition', 3, 10],
  ['parentBed', 4, 13],
  ['parentVector', 4, 17],
]
function sheet(hillsize) {
  const geometry = new T.BufferGeometry()
  const limits = screenSheet(geometry, hillsize)
  // Register the real layout at zero length. Three chooses a different
  // shader when position or normal is missing during orbital preflight.
  function bind(buffer) {
    for (const [name, n, offset] of slices)
      geometry.setAttribute(name, new T.InterleavedBufferAttribute(buffer, n, offset))
  }
  bind(new T.InterleavedBuffer(new Float32Array(0), stride))
  // Always drawn in clipmap order. No bounding-sphere scan for a sheet
  // whose buffers are about to change again.
  geometry.boundingSphere = new T.Sphere(new T.Vector3(), 1e7)
  let a,
    custom,
    cut,
    length = Infinity
  let pooled, edges
  const pool = { slabs: [] }
  const inset = {}
  function set(layer, previous, parent, grid, step, radius) {
    let draw = layer
    if (layer.blocks) {
      pooled = uploadGround(layer, pooled, pooled && previous)
      draw = layer.shore ? shoreMesh(layer, pooled, parent, pool) : { vertices: pooled }
      pooled = draw.vertices
    } else pooled = undefined
    const { vertices, posts } = draw
    // The coarser projection and its child always use the same earth
    // coordinates. A cropped child needs the parent's extra posts.
    this.detail = posts && { posts, tips: draw.tips, vertices }
    draw = springMesh(grid, draw, layer.x - half * step, layer.z - half * step, step, radius, inset)
    const { faces, rows, waveEdges, vertices: buffer } = draw
    const used = draw.used ?? buffer.length / stride
    if (
      a &&
      (a.array.length !== buffer.length ||
        !!faces !== !!custom ||
        (faces && (custom.array.length < faces.length || custom.array.constructor !== faces.constructor)) ||
        !!waveEdges !== !!edges)
    ) {
      // WebGL buffers have a fixed size. Keep the geometry object used by
      // ground, water and the sun pass. A shared regular index may still
      // be in use by another sheet when this one first gains detail.
      if (!custom) geometry.setIndex(null)
      geometry.dispose()
      geometry.setIndex(null)
      geometry.deleteAttribute('waveEdge')
      a = custom = edges = undefined
    }
    if (waveEdges) {
      if (!edges) {
        edges = new T.BufferAttribute(waveEdges, 1).setUsage(T.DynamicDrawUsage)
        geometry.setAttribute('waveEdge', edges)
      } else {
        edges.array = waveEdges
        update(edges, used)
      }
    }
    cut = faces && { faces, rows }
    if (cut && !custom) {
      custom = new T.BufferAttribute(new faces.constructor(faces.length), 1).setUsage(T.DynamicDrawUsage)
      geometry.setIndex(custom)
    }
    length = Infinity
    if (!a) {
      a = new T.InterleavedBuffer(buffer, stride).setUsage(T.DynamicDrawUsage)
      bind(a)
    } else {
      a.array = buffer
      update(a, used * stride)
    }
    limits.load(draw, posts)
  }
  function update(attribute, length) {
    attribute.clearUpdateRanges()
    attribute.addUpdateRange(0, length)
    attribute.needsUpdate = true
  }
  function trim(x, z) {
    if (!custom) return
    length = trimFaces(cut, x, z, custom.array)
    update(custom, length)
    return custom
  }
  return { geometry, limits, set, trim, show: () => geometry.setDrawRange(0, length) }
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
    const m = sheet(c.terrain === 7 && i < 5 ? 4 : 0)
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
  let layout,
    overlapTime = 0,
    warmFor = 0,
    meadowTime = 0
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
  let currentSide = 0,
    building,
    remaining
  function accept(p, plants, deadline) {
    const changed = origin !== active.zone
    // Only the first, still invisible orbital page can pause. Its coarse
    // sheets precede their children and a different page starts afresh.
    const start = building === p ? remaining : p.layers.length - 1
    building = p
    // A synchronous mesh has finished triangles. A cropped mesh also
    // needs the parent's post addresses, so switch all cropped levels
    // and that parent together even when the coordinates match.
    const inner = p.layers[2]
    const format = p.layers[5].blocks
      ? 'distant'
      : p.layers[3].blocks
        ? 'moving'
        : !inner.blocks
          ? 'full'
          : inner.shore
            ? 'shore'
            : 'regular'
    // Resolve shared edges from outside in, then bind all cutouts.
    for (let i = start; i >= 0; i--) {
      const layer = p.layers[i]
      const { x, z } = layer
      const tile = tiles[i]
      const reset = changed || (layout !== format && i <= 6)
      if (!reset && tile.x === x && tile.z === z) continue
      tile.set(layer, reset ? null : tile, tiles[i + 1], active.inset(), pitch(i), c.R)
      tile.x = x
      tile.z = z
      tile.pattern = null
      if (deadline && performance.now() >= deadline) {
        remaining = i - 1
        return false
      }
    }
    remaining = -1
    if (deadline && plants?.display && notify.assemble && !notify.assemble(plants.display, deadline))
      return false
    building = undefined
    currentSide = p.layers[0].side || 0
    origin = active.zone
    frame = active.plane
    for (const [i, v] of tiles.entries()) {
      const pattern = topology(tiles[i - 1], v, i)
      if (v.geometry.index !== pattern) v.geometry.setIndex(pattern)
      v.pattern = pattern
      if (!hidden) v.show()
    }
    layout = format
    patch = p.bounds
    if (changed) notify.terrain(origin)
    return true
  }
  function acceptCover(p) {
    if (!p || p === green) return
    if (p.soundings) survey = p.soundings
    else if (cover !== origin) survey = null
    green = p
    cover = origin
    notify.plants(origin, p)
  }
  function publish({ terrain, green: plants, turf: grass, focus }, deadline) {
    if (patch !== terrain.bounds && !accept(terrain, plants, deadline)) return
    acceptCover(plants)
    if (grass && grass !== turf) {
      turf = grass
      notify.grass(turf, origin)
    }
    return focus
  }
  function prepare(at, detail, force = false, track, close = false, finalRange) {
    const background = track?.background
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
      (background || origin === active.zone) &&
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
        return background ? true : publish(ready)
      }
    }
    const visible = !background && origin === active.zone
    const page = active.sample(at, options, visible ? center : null, background)
    // Only a pending worker warrants a wait. A failed one needs its
    // foreground fallback, which a background probe cannot run.
    if (background) return page === null ? undefined : !!page
    // An approach, forced draw or rejoin below the reserve height
    // finishes the same page immediately. No partial sheet is visible.
    if (page) return publish(page, !origin && track?.staging ? performance.now() + 3.3 : 0)
  }
  function nearMeadow(at, h, track, force) {
    // Keep sampling across a ravine for up to one slow worker round trip.
    // Drawing still stops at the vegetation ceiling.
    const icyOrDry = c.terrain === 2 || c.terrain === 3 || c.terrain === 4 || c.terrain === 5
    const ceiling = icyOrDry ? 3500 : 2500
    if (force || track?.phase !== 'air' || h >= ceiling || (!track.dt && !track.background)) meadowTime = 0
    else if (track.dt) meadowTime = Math.max(0, meadowTime - track.dt)
    const cover = (c.terrain === 7 || c.terrain === 0 || icyOrDry) && h < ceiling
    const near = cover && (h < vergeCeiling + 650 || h - c.level(at) < 650)
    if (near && track?.phase === 'air') meadowTime = 1.5
    return near || meadowTime > 0
  }
  function update(at, h, force, track) {
    if (!c.solid) return
    // While still in orbit spend spare frames on the destination rather
    // than on the sub-satellite point passing kilometres per second.
    const close = nearMeadow(at, h, track, force)
    const incoming = track?.phase === 'entry'
    // The flight computer fixes its destination at the start of the leg.
    // A moving wildlife contact can change after that point.
    if (incoming && track.auto) approach ??= track.focus
    else approach = null
    const target = approach?.at || entryFix(track, at)
    if (h > reliefCeiling && !force) {
      // Keep the pilot's preferred width while preparing a fixed
      // landing site. Its terrain must not inherit the orbital velocity.
      const destination = { preload: track?.preload, staging: h > reliefCeiling + 6000 }
      if (track?.phase === 'depart' && !target) prepare(at, true, false, destination)
      else if (
        target &&
        (incoming || (track.auto && track.target !== null && (track.target < 3 || track.target >= 8)))
      )
        prepare(target, true, false, destination)
      uploadAhead()
      return
    }
    // Center the landing approach on a gradually shortening look-ahead.
    // There is no wholesale jump to the sub-aircraft position at cloud base.
    const range = approach ? rangeBearing(at, target, c.R).range : 0
    const high = approach ? smooth((h - (approach.h || 0) - 13000) / 21300) : 0
    const aim = range > 0 ? 1 - (approachRange(range) * (1 - high)) / range : 0
    const desired = aim > 0 ? interpolatePoint(at, target, aim) : at
    const focus = prepare(desired, h < 6700, force, track, close, !high && range < finalApproach ? range : 0)
    if (!origin || rangeBearing(origin, at, c.R).range > limit * 1.88) return
    activate()
    const [x, z] = focus || planePoint(frame, c.R, desired)
    center.set(Math.max(patch.left, Math.min(patch.right, x)), Math.max(patch.top, Math.min(patch.bottom, z)))
    // A spare-data strip allows a driver to reach a shared edge before
    // the GPU switches buffers. No land or canopy is hidden for lateness.
    return origin
  }
  return {
    draw: sightLines(root, tiles, c.R),
    shoreline: water && waterSheets(root, tiles),
    drawSun: sunSheets(tiles),
    ridge: c.terrain === 7 ? crestFrame(c.R, root, tiles, surface) : null,
    lastSheet: tiles.at(-1)?.lake,
    update,
    prefetch(at, h, track, rejoin = false) {
      if (!origin || typeof Worker === 'undefined') return
      // Advance only the bounded worker queues, including their overlap
      // at a chart boundary. Publish a complete page on the next draw.
      // A zero-duration recovery probe should not expire the grass
      // reserve over a deep valley before the first actual frame.
      const warm = { ...track, background: true, rejoin }
      return prepare(at, true, false, warm, nearMeadow(at, h, warm))
    },
    prime(at, preload = false) {
      if (c.solid) prepare(at, true, false, { preload })
      return !!origin && origin === active.zone && cover === origin
    },
    ready: () => !!origin && origin === cover,
    survey: () => (origin === cover ? survey : null),
    // The wind field samples the same regular eight-metre posts as
    // the third clipmap ring, including its hidden centre.
    volcanic: () => (origin && c.terrain === 2 ? tiles[2] : null),
    sand: (level = 2) => (origin && c.terrain === 5 ? tiles[level] : null),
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
      reserve: {
        ground: currentSide,
        trees: green?.buffer || 0,
        grass: turf?.buffer || 0,
      },
    }),
    dispose() {
      discardNext()
      active?.cancel()
      for (const q of tiles) q.geometry.dispose()
      patterns.clear()
    },
  }
}
