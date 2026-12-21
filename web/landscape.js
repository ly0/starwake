import * as T from 'three'
import { observationTarget } from './flightcards.js'
import { airglow } from './airglow.js'
import { fieldAnimals, herd } from './tidekin.js'
import { wilderness } from './arboretum.js'
import { portMesh, surveyPort } from './rangeport.js'
import {
  scatter,
  Crust,
  basis,
  rangeBearing,
  offsetPoint,
  unitPoint,
  smooth,
  mix,
  saturate,
  headingDelta,
} from './crust.js'
import { groundCourse } from './downlook.js'
import { flightTickMs } from './flightbuffer.js'
import { morphLo, pitch, shift } from './heightfield.js'
import { chaseCamera } from './chase.js'
import { reliefCeiling } from './aircolumn.js'
import { maxSampleAge } from './landwindow.js'
import { terrainRing } from './underfoot.js'
import { localPoint } from './terrainkit.js'
import { groundPictures, airLight } from './lowerair.js'
import { sandpiperMesh, sandpiper, skidHeight } from './sandpiper.js'

export { flightBlend } from './flightbuffer.js'
export async function landscape(canvas, chart, kin) {
  const c = new Crust(chart)
  const chase = chaseCamera(c)
  const [assets, hull, port, specs] = await Promise.all([
    groundPictures(c, kin),
    sandpiperMesh(),
    c.solid ? portMesh() : null,
    c.solid && (c.terrain === 7 || c.terrain === 0) ? fieldAnimals() : null,
  ])
  const gl = new T.WebGLRenderer({
    canvas,
    alpha: false,
    powerPreference: 'high-performance',
    antialias: true,
    logarithmicDepthBuffer: true,
  })
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFShadowMap
  gl.autoClear = false
  const cam = new T.PerspectiveCamera(48, 1, 0.33, 460000)
  const scene = new T.Scene(),
    veil = new T.Scene(),
    sky = new T.Scene()
  const backdrop = airLight(c, assets)
  const U = backdrop.uniforms
  sky.add(backdrop.sky)
  veil.add(backdrop.cloud)
  const land = wilderness(c, gl)
  scene.add(land.root)
  const ring = terrainRing(c, backdrop, land.populate, land.grass)
  scene.add(ring.root)
  const station = port && surveyPort(c, port, (map) => gl.initTexture(map))
  if (station) scene.add(station.root)
  const ambient = new T.HemisphereLight(0xdce8ff, 0x89765d, 1.38)
  const light = new T.DirectionalLight(0xffedda, 3.07)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.normalBias = 0.068
  light.shadow.bias = -0.00004
  Object.assign(light.shadow.camera, { near: 1, far: 780, left: -175, right: 175, bottom: -175, top: 175 })
  light.shadow.camera.updateProjectionMatrix()
  const edge = new T.DirectionalLight(0xaed9ff, 1.19)
  scene.add(ambient, light, edge)
  scene.fog = new T.FogExp2(0x93a3bd, 0.00018)
  const craft = sandpiper(hull, chart, assets.grain, station?.wash)
  ring.shade?.track(light, craft.node)
  const effects = airglow(c, craft)
  scene.add(craft.node, light.target, effects.root)
  const habitats = specs ? herd(c, specs) : null
  if (habitats) scene.add(habitats.root)
  const peers = new Map()
  let ratio = 1,
    closed = false,
    prepared = false,
    previous = 0,
    lastAt,
    displayedObserver = 0,
    prefetched,
    pendingSubject,
    recoverUntil,
    lastProbe
  let tilt = 0,
    look = 0,
    scale = 1,
    extra = 0,
    offset = 0
  let target = new T.Vector3(),
    overhead = 0,
    standoff = 0
  let raster,
    observing = 0,
    observerYaw = 0,
    avoid = 0,
    avoidAt = 0
  function startAtlas(onmap, quality = 2048) {
    raster?.terminate()
    const w = (raster = new Worker(new URL('./airworker.js', import.meta.url), { type: 'module' }))
    w.onmessage = ({ data }) => {
      if (closed || raster !== w) return
      backdrop.setMap(data.atlas)
      onmap?.(data.pixels, data.atlas.width, data.atlas.height)
      if (data.atlas.width >= quality) {
        w.terminate()
        raster = null
      }
    }
    w.postMessage({ chart, width: 512 })
    if (quality > 512) w.postMessage({ width: quality })
  }
  function compileGround() {
    if (ring.shade) scene.traverse(ring.shade.bind)
    prepared = true
    return Promise.all([gl.compileAsync(ring.root, cam, scene), gl.compileAsync(land.root, cam, scene)])
  }
  // The first canopy allocates its meshes and vertex buffers. Give it a
  // limited window while the launch view is opening. Later replies still
  // go through the normal clipmap if a machine needs more time.
  async function warmGround(at, preload) {
    const deadline = performance.now() + 640
    while (!closed) {
      if (ring.prime(at, preload)) return compileGround()
      if (performance.now() >= deadline) return
      await new Promise(requestAnimationFrame)
    }
  }
  // Overlap shader work, destination sampling and the coarse atlas so
  // texture decode and first upload do not interrupt the approach.
  async function prepare(state, preload = false) {
    const { at, height } = state
    const first = c.solid && height > reliefCeiling && state.phase === 'depart'
    if (!first) ring.update(at, height, false, null, { ...state, preload }, performance.now() / 1000)
    const padReady = station?.prime(state)
    if (ring.shade) scene.traverse(ring.shade.bind)
    const shaders = Promise.all([
      ring.shade?.prepare(gl),
      first && warmGround(at, preload),
      padReady?.then(() => {
        if (closed) return
        if (ring.shade) station.root.traverse(ring.shade.bind)
        return gl.compileAsync(station.root, cam, scene)
      }),
      gl.compileAsync(sky, cam),
      gl.compileAsync(craft.node, cam, scene),
      height < reliefCeiling && c.solid && gl.compileAsync(ring.root, cam, scene),
      height < reliefCeiling && gl.compileAsync(veil, cam),
    ])
    // Upload the decoded images while the first programs are linking.
    for (const map of new Set([assets.sky, assets.ground, assets.moon, assets.grain, assets.rock]))
      gl.initTexture(map)
    await shaders
  }
  function resize(w, h, dpr = 1) {
    ratio = Math.min(dpr, Math.sqrt(2700000 / (w * h)))
    gl.setPixelRatio(ratio)
    gl.setSize(w, h, false)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
  }
  function drag(x, y) {
    look += x
    tilt += y
  }
  function zoom(k) {
    scale = Math.max(0.54, Math.min(4.55, k * scale))
  }
  function reset() {
    chase.reset()
    tilt = look = 0
    scale = 1
  }
  function observe(id) {
    if (id !== observing) {
      observing = id
      observerYaw = NaN
      avoid = avoidAt = 0
      reset()
    }
  }
  function actor(vehicle, state, frame, height, t) {
    vehicle.node.position.fromArray(localPoint(frame, c.R, state.at, state.height))
    vehicle.node.position.y -= height
    vehicle.node.rotation.set(state.pitch, -state.yaw, state.bank, 'YXZ')
    vehicle.update(t, state.gear, state.tilt, state.thrust, state.lift, state.bank, state)
  }
  function project(at, h) {
    if (!lastAt) return
    const p = localPoint(basis(lastAt.at), c.R, at, h)
    const v = new T.Vector3(p[0], p[1] - lastAt.height, p[2])
    v.applyMatrix4(cam.matrixWorldInverse)
    if (v.z >= -0.01) return
    return v.applyMatrix4(cam.projectionMatrix)
  }
  function groundTrack(state, preload, dt, follow) {
    const speed = state.phase === 'air' || state.phase === 'entry' ? state.groundSpeed : 0
    const resting = state.phase === 'ground' || (state.phase === 'air' && speed < 0.5)
    return {
      sight: !follow && resting && state.life?.length && observationTarget(chart, state, !!preload)?.at,
      focus: state.focus,
      preload,
      phase: state.phase,
      target: state.target,
      auto: state.auto,
      speed,
      side: follow ? 0 : state.side,
      course: !follow && speed > 0 && state.phase === 'air' ? groundCourse(state, c) : undefined,
      dt,
    }
  }
  function prefetch(state, preload) {
    if (closed || observing || !lastAt || !c.solid || state.phase !== 'air' || state.height >= 6700) return
    const from = prefetched || lastAt
    const ticks = state.tick - from.tick
    // Wait for half a fine strip. A hover, a repeated packet and a slow
    // drift inside the current strip should not wake the terrain workers.
    if (!(ticks > 0) || rangeBearing(from.at, state.at, c.R).range < (shift * pitch(0)) / 2) return
    const dt = (Math.min(2, ticks) * flightTickMs) / 1000
    ring.prefetch(state.at, state.height, groundTrack(state, preload, dt))
    prefetched = { at: state.at, tick: state.tick }
  }
  function render(state, t, options = {}) {
    if (closed || !state) return
    const follow = observing && state.life?.find((v) => v.id === observing)
    const focus = follow || state,
      a = focus.at,
      h = focus.height
    const elapsed = Math.max(0, t - previous)
    const dt = Math.min(0.15, elapsed)
    const subject = follow?.id || 0
    // A wildlife cut can jump further than a complete ground window in
    // one frame, in either direction and without a gap on the flight clock.
    const switching = !!lastAt && subject !== displayedObserver
    const first = previous === 0 || options.cut || switching
    // A suspended main thread can draw once at its old fix before the
    // queued packets arrive. Detect the gap on the flight clock even
    // if the frame itself is short. A normal turn never enters this path.
    const jumped =
      !first &&
      !options.force &&
      !follow &&
      c.solid &&
      h < 6700 &&
      state.phase === 'air' &&
      lastAt?.phase === 'air' &&
      state.ref === lastAt.ref &&
      state.tick - lastAt.tick > 2 &&
      rangeBearing(lastAt.at, a, c.R).range > morphLo * pitch(0)
    if (jumped || (switching && !options.force && c.solid && h < 6700)) {
      // A tab can keep receiving fixes even while its workers are stalled.
      // Check coverage at the actual subject and follow it while waiting.
      // A new target has its own deadline even if it replaces a pending cut.
      if (pendingSubject !== subject) {
        pendingSubject = subject
        recoverUntil = t + maxSampleAge
        lastProbe = undefined
      }
      const step = lastProbe == null ? 0 : Math.min(0.4, Math.max(0, t - lastProbe))
      lastProbe = t
      if (t < recoverUntil) {
        const request = groundTrack(state, options.preload, follow ? 0 : step, follow)
        if (ring.prefetch(a, h, request, true) === false) return false
      }
    }
    pendingSubject = recoverUntil = lastProbe = undefined
    previous = t
    lastAt = focus
    displayedObserver = subject
    prefetched = null
    const approach = h >= 13000 ? smooth((h - 13000) / 100000) : 0
    const through = smooth((h - 166) / 3500)
    const sitting = state.phase === 'ground'
    const park = sitting || state.phase === 'settle' ? 1 : 0
    const topAngle = Math.acos(Math.min(1, c.R / (c.R + Math.max(0, h))))
    const angle = mix(0.335 + 0.264 * through, Math.min(1.483, topAngle + 0.257), approach)
    const adjust = first ? 1 : 1 - Math.exp(-dt * 2.76)
    extra += (park * 0.726 - extra) * adjust
    offset += (park * -0.098 - offset) * adjust
    // A slow hover can be close to a plateau at any altitude. Switching
    // to sea level mid-climb moves the camera even on a stationary fix.
    const surfaceHeight = c.solid ? Math.max(0, h - c.level(a) - skidHeight) : h
    const nearGround = state.phase === 'settle' || state.phase === 'air' || state.phase === 'entry'
    // Crossfade the belly view into trail view over the take-off run.
    // A single threshold lets a gust at cruise toggle the entire camera.
    const overheadSpeed = 1 - smooth(((state.groundSpeed || 0) - 11) / 56)
    const over = nearGround
      ? overheadSpeed * (1 - smooth((surfaceHeight - 131) / 194)) * smooth((surfaceHeight - 9) / 67)
      : 0
    overhead += (over - overhead) * adjust
    standoff += (park * (1 - overhead) - standoff) * adjust
    const beta = state.yaw + look + extra * (1 - overhead)
    const slope = Math.max(-1.31, Math.min(1.547, mix(angle + offset, 1.229, overhead) + tilt))
    const framing = Math.min(2.26, Math.max(1, 0.95 / cam.aspect))
    const dist = (75 + through * 11 - standoff * 6 + overhead * 46) * scale * framing
    // The camera damper clips a long frame. Terrain forecasts use
    // the elapsed time between actual fixes, up to a missed tick.
    const interval = first || follow ? 0 : jumped ? 0.4 : Math.min(elapsed, 0.4)
    ring.update(a, h, options.force, follow, groundTrack(state, options.preload, interval, follow), t)
    if (follow || options.camera) chase.reset()
    const elevation =
      follow || options.camera ? slope : chase.solve(a, h, beta, dist, slope, ring.survey(), dt, first)
    const run = dist * Math.cos(elevation)
    cam.position.set(-Math.sin(beta) * run, dist * Math.sin(elevation), Math.cos(beta) * run)
    target.set(0, dist * (mix(0.087, -0.103, overhead) - 0.069 * park - 0.058 * Math.min(1, framing - 1)), 0)
    if (follow) {
      const f = follow.kind,
        sea = f === 1 || f === 2
      const length =
        [33, 17, 55, 16.6, 13.5, 21.4][f] *
        scale *
        (follow.small ? 0.74 : 1) *
        Math.max(1, 0.886 / cam.aspect)
      const above = sea ? 0.512 : f === 3 || f === 4 ? 0.23 : 0.18
      const ang = Math.max(-0.96, Math.min(1.36, above + tilt))
      if (!Number.isFinite(observerYaw)) observerYaw = follow.yaw
      observerYaw += headingDelta(follow.yaw, observerYaw) * Math.min(1, dt * 1.82)
      let side = observerYaw + look - 1.95
      if (f === 3 || f === 4) {
        if (t > avoidAt + 0.27) {
          avoidAt = t
          const obs = []
          scatter(c, a, length + 25, (v) => {
            const p = localPoint(basis(a), c.R, v.at, v.h)
            if (v.h + v.rise > h + 1.8)
              obs.push([p[0], p[2], v.kind === 1 ? Math.min(4.5, v.width * 0.44) : v.width])
          })
          const score = (theta) => {
            const u = -Math.sin(theta),
              v = Math.cos(theta)
            let cost = 0
            for (const [x, z, r] of obs) {
              const proj = x * u + z * v
              if (proj < 2 || proj > length + r) continue
              const sep = Math.abs(x * v - z * u)
              if (sep < r + 1.21) cost += r + 1.21 - sep
            }
            for (let i = 1; i <= 3; i++) {
              const d = (length * i) / 3
              const y = c.level(offsetPoint(a, u * d, -v * d, c.R)) - h
              cost += Math.max(0, y - (2 + 0.18 * d))
            }
            return cost
          }
          let best = score(side + avoid) + 0.07 * Math.abs(avoid)
          if (best > 0.45)
            for (let k = 0; k < 15; k++) {
              const r = ((k + 1) >> 1) * (k % 2 ? -1 : 1) * 0.264
              const v = score(side + r) + Math.abs(r) * 0.16
              if (v < best - 0.014) {
                best = v
                avoid = r
              }
            }
        }
        side += avoid
      }
      const x = -Math.sin(side) * length * Math.cos(ang),
        z = Math.cos(side) * length * Math.cos(ang)
      const goal = (f === 3 ? 3.96 : f === 4 ? 2.1 : 0) * (follow.small ? 0.59 : 1)
      const alt = Math.max(goal + length * Math.sin(ang), c.level(offsetPoint(a, x, -z, c.R)) - h + 2.08)
      cam.position.set(x, alt, z)
      target.set(0, goal, 0)
    }
    if (options.camera) cam.position.fromArray(options.camera)
    if (options.target) target.fromArray(options.target)
    cam.lookAt(target)
    if (!follow) cam.rotateZ(state.bank * 0.16)
    cam.updateMatrixWorld()
    const { day, skyLevel, glow } = backdrop.update(cam, a, h, t)
    scene.fog.color.setRGB(U.mist.value.x, U.mist.value.y, U.mist.value.z, T.SRGBColorSpace)
    scene.fog.density = U.dust.value * 0.95
    light.position.copy(day).multiplyScalar(355)
    light.color.set(0xffefda).lerp(new T.Color(0xffa66b), glow)
    light.intensity = skyLevel * (3.14 + 0.57 * approach)
    edge.position.set(54, 40, -78)
    edge.intensity = 0.59 + approach * 1.15
    ambient.intensity = (0.41 + skyLevel * 1.18) * (1 - 0.43 * approach)
    const frame = basis(a)
    actor(craft, state, frame, h, t)
    const visible = new Set()
    for (const link of state.traffic || []) {
      const d = rangeBearing(link.at, a, c.R).range,
        g = Math.hypot(d, h - link.height)
      if (g > 9700 || g < 24) continue
      let pilot = peers.get(link.key)
      if (!pilot) {
        pilot = sandpiper(hull, chart, assets.grain, station?.wash)
        scene.add(pilot.node)
        peers.set(link.key, pilot)
      }
      actor(pilot, link, frame, h, t)
      visible.add(link.key)
    }
    for (const [key, other] of peers)
      if (!visible.has(key)) {
        scene.remove(other.node)
        other.dispose()
        peers.delete(key)
      }
    habitats?.update({ ...state, at: a, height: h }, t, !!follow)
    station?.update(a, h, t, state, options.force, skyLevel)
    land.update(a, h, t, !!follow)
    effects.update(state, cam, t, canvas.height, !!follow)
    if (!prepared && ring.ready() && h > reliefCeiling) compileGround()
    ring.shade?.update(gl, scene, cam, a, h, day)
    gl.clear()
    gl.render(sky, cam)
    gl.render(scene, cam)
    if (backdrop.cloud.visible) gl.render(veil, cam)
  }
  return {
    gl,
    scene,
    cam,
    craft,
    c,
    render,
    prefetch,
    resize,
    prepare,
    startAtlas,
    drag,
    zoom,
    reset,
    project,
    observe,
    getAnchor: () => lastAt,
    observed: () => displayedObserver,
    terrainStatus: ring.status,
    soundings: ring.survey,
    groundReady: () => !c.solid || ring.ready(),
    dispose() {
      if (closed) return
      closed = true
      raster?.terminate()
      habitats?.dispose()
      for (const other of peers.values()) other.dispose()
      effects.dispose()
      station?.dispose()
      land.dispose()
      ring.dispose()
      craft.dispose()
      backdrop.dispose()
      hull.shock.dispose()
      for (const part of hull.pieces) part.geometry.dispose()
      light.shadow.dispose()
      gl.dispose()
      gl.forceContextLoss()
    },
  }
}
