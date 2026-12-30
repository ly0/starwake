import * as T from 'three'
import { groundScale } from './displaybudget.js'
import { nearbyBuilding } from './fieldnames.js'
import { liftPort } from './liftport.js'
import { buildPlots, plotCamera } from './fieldplant.js'
import { cargoDeck, onTower, patrolStart, plantAt, yardPose, millWindow, nextMillWindow } from './factorymark.js'
import { canopyRain } from './panewater.js'
import { nearHull } from './wingcontact.js'
import { pilotStation } from './frontseat.js'
import { districtWorks } from './monuments.js'
import { fieldPrograms } from './fieldprograms.js'
import { idleDeck } from './idledeck.js'
import { flowerLens } from './flowerlens.js'
import { coreTarget, fieldSubject, specimenPose } from './specimen.js'
import { livingReef } from './patchreef.js'
import { surveySeed } from './stand.js'
import { loadLodes } from './lode.js'
import { loadThicket, loadRubble, loadSkerries } from './thicket.js'
import {
  bindBedrock,
  loadBedrock,
  loadBanks,
  loadLittoral,
  loadRind,
  loadPlaya,
  loadBrash,
  loadScoria,
  loadRegolith,
} from './bedrock.js'
import { snowPack } from './snowpack.js'
import { driftGrains } from './saltation.js'
import { sandBelt } from './wadi.js'
import { localWeather, hasRain, atAltitude } from './rainfield.js'
import { outfall } from './outfall.js'
import { bowWaves } from './bowwave.js'
import { rainfall } from './rainfall.js'
import { anchorSun } from './shadowfade.js'
import { planetLight } from './planetlight.js'
import { observationTarget } from './flightcards.js'
import { corePulse } from './corepulse.js'
import { airglow } from './airglow.js'
import { herd, wildlife } from './tidekin.js'
import { wilderness, forestShadowLayer } from './arboretum.js'
import { eyeLens, wildlifeStandoff, maxEyeZoom } from './eyeline.js'
import { suitMesh, dutyCamera, passengerMesh } from './marshal.js'
import { waysideMesh } from './wayside.js'
import { hallMesh } from './atrium.js'
import { roadMesh, servicePose } from './airside.js'
import { portMesh, surveyPort } from './rangeport.js'
import {
  scatter,
  smooth,
  Crust,
  basis,
  rangeBearing,
  offsetPoint,
  unitPoint,
  saturate,
  headingDelta,
} from './crust.js'
import { groundCourse } from './downlook.js'
import { framedTarget } from './overlook.js'
import { canAim, eyeLevel, pitchStop, pointLens, sightline } from './gimbal.js'
import { flightTickMs } from './flightbuffer.js'
import { morphLo, pitch, shift } from './heightfield.js'
import { marineTracks } from './swimwake.js'
import { fanFootprints, washGroup } from './downwash.js'
import { chaseCamera } from './chase.js'
import { reliefCeiling } from './aircolumn.js'
import { expandedPreload, maxSampleAge } from './landwindow.js'
import { mountainSurvey } from './aretes.js'
import { streamPrint } from './flowforms.js'
import { chartMatrix, terrainRing } from './underfoot.js'
import { spatter } from './spatter.js'
import { localPoint } from './terrainkit.js'
import { wetApron } from './rainmirror.js'
import { waterMirror } from './planarwater.js'
import { cloudPass } from './billow.js'
import { primaryField } from './distant.js'
import { candidates, acquire, pointOrb } from './skyfinder.js'
import { hasCloudSea } from './cloudsea.js'
import { cloudEyes, deckRange, vantage } from './cloudfinder.js'
import { reservePlate } from './surveybackup.js'
import { surveyPixels } from './weatherplate.js'
import { hasWaterFilm } from './polarizer.js'
import { groundPictures, airLight } from './lowerair.js'
import { detailedShip, formation } from './airformation.js'
import { sandpiperMesh, sandpiper } from './sandpiper.js'

export { flightBlend } from './flightbuffer.js'
export async function landscape(canvas, chart, kin, quality, supplies) {
  const c = new Crust(chart)
  const eyes = cloudEyes(chart)
  const chase = chaseCamera(c)
  const airless = c.solid && c.terrain === 4
  const wooded = c.solid && (c.terrain === 7 || c.terrain === 0)
  const [
    assets,
    hull,
    port,
    rocks,
    detail,
    sediment,
    deposits,
    coast,
    rind,
    cars,
    suit,
    travellers,
    wild,
    mountain,
  ] = await Promise.all([
    groundPictures(c, kin),
    sandpiperMesh(),
    c.solid
      ? Promise.all([portMesh(), hallMesh(c.terrain), waysideMesh()]).then(([yard, gate, stops]) =>
          yard.concat(gate, stops),
        )
      : null,
    wooded
      ? loadBedrock(c.terrain)
      : c.solid && c.terrain === 5
        ? loadPlaya()
        : c.solid && c.terrain === 3
          ? loadBrash()
          : c.solid && c.terrain === 2
            ? loadScoria()
            : airless
              ? loadRegolith()
              : null,
    wooded ? loadThicket() : airless ? loadRubble() : null,
    wooded ? (c.terrain === 0 ? loadLittoral() : loadBanks()) : null,
    c.solid ? loadLodes(supplies) : null,
    wooded && c.terrain === 0 ? loadSkerries() : null,
    wooded && c.terrain === 0 ? loadRind() : null,
    c.solid ? roadMesh() : null,
    c.solid ? suitMesh() : null,
    c.solid ? passengerMesh() : null,
    wooded ? wildlife(c.terrain) : null,
    wooded && c.terrain === 7 ? mountainSurvey() : null,
  ])
  const currentMap = streamPrint(c, detail, coast)
  const gl = new T.WebGLRenderer({
    canvas,
    alpha: false,
    powerPreference: 'high-performance',
    antialias: true,
    stencil: quality != null && c.solid,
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
  const fleet = washGroup()
  const { local: field, spread } = fleet
  const tide = marineTracks()
  Object.assign(U, spread, tide.uniforms)
  const skyAt = localWeather(chart)
  const observerSky = localWeather(chart)
  const sandAt = sandBelt(chart),
    duneAt = sandBelt(chart)
  const dry = { value: null }
  if (sandAt) U.sandLayer = dry
  let currentSky
  const rain = hasRain(chart) ? rainfall(c, U) : null
  const mantle = rain && snowPack(U)
  const drops = rain && new T.Scene()
  if (rain) drops.add(rain.root)
  sky.add(backdrop.sky)
  const lights = primaryField(chart, backdrop.uniforms)
  if (lights) sky.add(lights.root)
  veil.add(backdrop.cloud)
  const stones = bindBedrock(gl, rocks, sediment)
  const boiling = spatter(c)
  if (boiling) {
    scene.add(boiling.root)
    U.fissures = { value: boiling.field }
  }
  const sedimentFlow = driftGrains(c, U)
  const land = wilderness(
    c,
    gl,
    detail,
    stones,
    U.storm,
    U.flurry,
    spread,
    deposits,
    sedimentFlow,
    coast,
    bindBedrock(gl, rind),
    rain?.shelter,
  )
  scene.add(land.root)
  const ring = terrainRing(
    c,
    backdrop,
    land.populate,
    land.grass,
    stones,
    land.turf,
    mountain,
    await currentMap,
    land.assemble,
  )
  const shelf = ring.surface?.material.uniforms.shelfView
  if (shelf) U.shelfView = shelf
  const reef = livingReef(c, ring.surface?.material.uniforms, gl)
  if (reef) scene.add(reef.root)
  const clouds = cloudPass(veil, backdrop.cloud, U, ring.ridge, chart.terminal)
  if ((c.channels || shelf) && ring.surface) land.waterTable(ring.surface.material.uniforms)
  const falls = outfall(c, U, ring.shade, chartMatrix, ring.surface)
  const spray = bowWaves(c, ring.surface?.currentMap, U, ring.shade, chartMatrix)
  scene.add(ring.root)
  if (ring.surface && c.terrain === 2) ring.surface.plates = rocks?.[0]
  const lighting = quality == null ? null : planetLight(gl, c, quality, ring.surface)
  const station =
    port && surveyPort(c, port, (map) => gl.initTexture(map), U, cars, ring.apron, suit, travellers)
  if (station) scene.add(station.root)
  const facilities=buildPlots(c,chartMatrix,U)
  scene.add(facilities.root)
  const terminal = liftPort(c, chartMatrix, gl, ring.shade?.uniforms,U.storm)
  if(terminal)scene.add(terminal.root,terminal.hearth,terminal.upper)
  const monuments=c.solid ? districtWorks(c, chartMatrix, gl, ring.shade?.uniforms, U, land.bark) : null
  if(monuments)scene.add(monuments.root)
  const underCloud = new T.Color(0xbad6f8)
  const ambient = new T.HemisphereLight(0xdce8ff, 0x89765d, 1.38)
  const light = new T.DirectionalLight(0xffedda, 3.07)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.normalBias = 0.068
  light.shadow.bias = -0.00004
  Object.assign(light.shadow.camera, { near: 1, far: 780, left: -175, right: 175, bottom: -175, top: 175 })
  light.shadow.camera.updateProjectionMatrix()
  const placeSun = ring.shade && anchorSun(light, basis(chart.sun))
  const shadowFocus = new T.Vector3()
  const edge = new T.DirectionalLight(0xaed9ff, 1.19)
  scene.add(ambient, light, edge)
  scene.fog = new T.FogExp2(0x93a3bd, 0.00018)
  const craft = sandpiper(hull, chart, assets.grain, station?.wash, U)
  ring.shade?.track(light, craft.node, land, terminal, monuments)
  const probe = c.solid ? corePulse(c, craft, land) : null
  if (probe) scene.add(probe.mesh)
  const effects = airglow(c, craft, fleet, U)
  scene.add(craft.node, light.target, effects.root)
  const habitats = wild ? herd(c, wild, U, tide) : null
  if (habitats) scene.add(habitats.root)
  const peers = new Map()
  const wing = formation(hull)
  scene.add(wing.root)
  const lake = waterMirror(gl, c, ring, backdrop, [reef?.root, effects.root, probe?.mesh])
  const reflection = wetApron(gl, station, U, ring.film, (node) => {
    if (node === craft.node || node === wing.root) return true
    for (const pilot of peers.values()) if (pilot.node === node) return true
    return false
  })
  const remote = new T.Vector3()
  const context = gl.getContext()
  const sizeLimit = Math.min(
    gl.capabilities.maxTextureSize,
    context.getParameter(context.MAX_RENDERBUFFER_SIZE),
    ...context.getParameter(context.MAX_VIEWPORT_DIMS),
  )
  let viewport,
    profile = quality,
    closed = false,
    prepared = false,
    preflightError,
    previous = 0,
    lastAt,
    displayedObserver = 0,
    prefetched,
    pendingSubject,
    recoverUntil,
    lastProbe
  const stationSeat = pilotStation(craft, c.R)
  const streaks = rain && canopyRain(craft.node, chart.gravity, U)
  const cockpit = idleDeck(stationSeat, streaks)
  function frontSeat(enabled) {
    if (enabled === undefined) return stationSeat.set()
    if (enabled) {
      cockpit.stop()
      if (observing) observe(0)
      roadside = 0
      inspection = 0
      lens(false)
    }
    chase.reset()
    if (!enabled) streaks?.stop()
    return stationSeat.set(enabled)
  }
  let optic = null
  let roadside = 0, inspection = 0, held, reversePatrol = false
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  function holdTower(value) {
    if (!onTower(roadside)) return false
    if (value != null) {
      held = !!value
      if (!held) look = tilt = 0
    }
    return held ?? !!reduced?.matches
  }
  const roadFrame = new T.Matrix4()
  function serviceCamera(n) {
    if (n === undefined) return roadside
    if (n === roadside && n >= patrolStart && onTower(n)) {
      reversePatrol = !reversePatrol
      tilt = look = 0
      scale = 1
      return roadside
    }
    reset()
    roadside = n
    return roadside
  }
  function millCamera(site) {
    if (roadside !== 7) return 0
    if (site !== undefined) {
      inspection = nextMillWindow(site, inspection)
      look = tilt = 0
      scale = 1
    }
    return inspection
  }
  const hullLayer = 2
  light.shadow.camera.layers.enable(hullLayer)
  light.shadow.camera.layers.enable(forestShadowLayer)
  let tilt = 0,
    look = 0,
    scale = 1
  const target = new T.Vector3()
  let backup
  let raster,
    observing = 0,
    observerYaw = 0,
    avoid = 0,
    clearance = NaN,
    avoidAt = 0
  function startAtlas(onmap, quality = 2048) {
    raster?.terminate()
    if (hasCloudSea(chart)) {
      // No surface DEM or landing tiles on the gas giants. Only the
      // survey map needs a copy of the distant planet portrait.
      if (onmap)
        onmap(surveyPixels(assets.ground, quality), quality, quality / 2, (ctx, proj, drag) => {
          if (closed) return false
          backup ??= reservePlate(gl, chart, assets)
          return backup.draw(ctx, proj, drag)
        })
      return
    }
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
  // compileAsync queues the actual links synchronously. Even after its
  // promise resolves, a first-use query for the hull can wait behind
  // those links. Submit them only after both interactive preview draws.
  let buffersStarted = false,
    deferredSurface,
    previewDraws = 0
  function prefetchShaders(task) {
    task.catch((error) => {
      if (!closed) preflightError ??= error || new Error('terrain compilation')
    })
  }
  function compileGround() {
    if (ring.shade) scene.traverse(ring.shade.bind)
    prepared = true
    return Promise.all([
      gl.compileAsync(ring.root, cam, scene),
      gl.compileAsync(land.root, cam, scene),
      reef && gl.compileAsync(reef.root, cam, scene),
    ])
  }
  // The first canopy allocates its meshes and vertex buffers. Give it a
  // limited window while the launch view is opening. Later replies still
  // go through the normal clipmap if a machine needs more time.
  async function warmGround(at, preload, resume) {
    // On a low-altitude rejoin the landing screen is already waiting for
    // the first complete sheet. Build its buffers and canopy before the
    // first camera frame so the turn can begin with a populated field.
    const deadline = performance.now() + (resume ? 1450 : 640)
    while (!closed) {
      if (resume) {
        ring.update(at, resume.height, false, null, resume, performance.now() / 1000)
        if (ring.ready()) return compileGround()
      } else if (ring.prime(at, preload)) return compileGround()
      if (performance.now() >= deadline) return
      await new Promise(requestAnimationFrame)
    }
  }
  // Overlap shader work, destination sampling and the coarse atlas so
  // texture decode and first upload do not interrupt the approach.
  async function prepare(state, preload = false, preview = false) {
    const { at, height } = state
    const first = c.solid && height > reliefCeiling && state.phase === 'depart'
    const resume = c.solid && height < 6650 && state.phase !== 'entry'
    if (!first && !resume)
      ring.update(at, height, false, null, { ...state, preload }, performance.now() / 1000)
    deferredSurface = undefined
    previewDraws = 0
    if (ring.shade) scene.traverse(ring.shade.bind)
    const orbital = preview && first
    // Request the visible programs first on drivers with a serial queue.
    const skyPrograms = [
      gl.compileAsync(sky, cam),
      backdrop.polar?.prepare(gl, cam),
      backdrop.system?.prepare(gl),
      fieldPrograms(gl, craft.node, cam, scene),
      fieldPrograms(gl, wing.root, cam, scene),
    ]
    if (orbital) ring.prime(at, preload)
    const surface = () =>
      Promise.all([
        ring.shade?.prepare(gl),
        terminal?.ready(),
        habitats?.prepare(gl, cam, scene, ring.shade),
        // A late ground survey can miss the warm-up window on rejoin.
        // The petal program needs no terrain data or colour capture.
        land.rainProgram && fieldPrograms(gl, land.rainProgram, cam, scene),
        // Both transparent passes have their own scenes and materials.
        // Resolve their uniforms even if no ground sheet arrives in time.
        spray && fieldPrograms(gl, spray.scene, cam),
        falls && fieldPrograms(gl, falls.scene, cam),
        streaks?.prepare(gl, cam),
        !orbital && (first || resume) && warmGround(at, preload, resume && { ...state, preload }),
        station?.prime(state)?.then(() => {
          if (closed) return
          if (ring.shade) station.root.traverse(ring.shade.bind)
          return fieldPrograms(gl, station.root, cam, scene)
        }),
        (height < reliefCeiling || orbital) && c.solid && fieldPrograms(gl, ring.root, cam, scene),
        height < reliefCeiling && gl.compileAsync(veil, cam),
        height < reliefCeiling && clouds.prepare(gl, cam),
        height < reliefCeiling && mantle?.prepare(gl, cam),
      ]).then(() => {
        if (!closed) return reflection?.prepare(scene, cam)
      })
    // When the desk owns an orbital preview, rangeSheets.update takes
    // over priming on frame one, including retargets during deployment.
    // A low rejoin always waits for the survey and the ground programs.
    if (orbital) deferredSurface = surface
    else skyPrograms.push(surface())
    const shaders = Promise.all(skyPrograms)
    // Upload the river footprints before the first sheet appears.
    // All four reaches share one immutable, uncompressed atlas.
    const flow = ring.surface?.material.uniforms.streamPrint.value
    if (flow) gl.initTexture(flow)
    // Upload the decoded images while the first programs are linking.
    for (const map of new Set([
      assets.sky,
      assets.meridian,
      assets.skychart,
      assets.intertide,
      assets.ground,
      assets.moon,
      assets.grain,
      assets.rock,
    ]))
      gl.initTexture(map)
    await shaders
    if (resume && !closed) await ring.headland?.()
  }
  function resize(w, h, dpr = 1, saver = false, crisp = false) {
    if (!(w > 0 && h > 0)) return
    viewport = [w, h, dpr, saver, crisp]
    const ratio = groundScale(w, h, dpr, profile, saver, crisp, sizeLimit)
    gl.setDrawingBufferSize(w, h, ratio)
    cam.aspect = w / h
    cam.updateProjectionMatrix()
  }
  // A stabilised belly camera has its own bearing and optical zoom.
  // Keep its parent hull in both shadow passes and the server scene.
  let hullHidden = false
  function shadeHull(hidden) {
    if (hidden === hullHidden) return
    hullHidden = hidden
    craft.node.traverse((o) => o.layers.set(hidden ? hullLayer : 0))
  }
  function magnify(power) {
    if (cam.zoom === power) return
    cam.zoom = power
    cam.updateProjectionMatrix()
  }
  function lens(enabled) {
    if (enabled == null) return optic?.power || 0
    if (enabled && (roadside || frontSeat())) reset()
    if (!!optic === enabled) return
    optic = enabled ? { yaw: 0, tilt: eyes ? 0.48 : 0.11, power: 1, portrait: { mode: 0 } } : null
    shadeHull(enabled || displayedObserver < 0)
    if (!enabled) {
      magnify(1)
      chase.reset()
    }
  }
  // Changing the analyzer only rotates the lens. Leave focus, region
  // selection, zoom and any active subject tracking alone.
  function polarize() {
    if (!optic || !hasWaterFilm(chart) || !ring.surface) return false
    optic.polarizer = optic.polarizer === 1 ? -1 : optic.polarizer === -1 ? 0 : 1
    return true
  }
  const closeup = eyeLens()
  function eyeFocus(toggle = false) {
    if (flowers || optic || !(observing > 0 || (roadside >= 3 && roadside <= 6))) return
    const state = lighting?.state()
    if (state !== 'balanced' && state !== 'high') return null
    if (toggle && closeup.active != null) closeup.toggle()
    return closeup.active
  }
  function apertureAvailable() {
    const state = lighting?.state()
    return !eyes && !!optic && !optic.portrait.failed && (state === 'balanced' || state === 'high')
  }
  function focusLens() {
    if (!apertureAvailable()) return false
    const p = optic.portrait
    if (p.warming) return false
    if (p.mode === 2) optic.portrait = { mode: 0 }
    else p.mode++
    return true
  }
  function trackLens() {
    if (eyes || !optic || !lastAt) return false
    if (optic.tracking) {
      optic.tracking = false
      return true
    }
    if (!pointLens(optic, framedTarget(chart, lastAt, c), lastAt.height + cam.position.y, c.R)) return false
    optic.aim = undefined
    optic.tracking = true
    return true
  }
  function opticReading() {
    return optic?.reading
  }
  function soundLens() {
    const fix = optic?.reading
    return !eyes && fix ? sightline(c, fix, fix.bearing, fix.tilt) : null
  }
  let flowers,
    onPatch = false
  function bloom() {
    if (!flowers) return
    const state = lighting?.state()
    const available = !flowers.portrait.failed && (state === 'balanced' || state === 'high')
    flowers.status.blur = available ? !!flowers.portrait.mode : null
    return flowers.status
  }
  function flowerFocus() {
    if (bloom()?.blur == null) return false
    flowers.portrait.mode = flowers.portrait.mode ? 0 : 1
    return true
  }
  function flowerView() {
    if (flowers) {
      flowers = undefined
      return true
    }
    if (
      c.terrain !== 7 ||
      observing <= 0 ||
      observing !== displayedObserver ||
      onPatch ||
      ![3, 4].includes(lastAt?.kind)
    )
      return false
    flowers = flowerLens(land.blooms(), lastAt)
    return !!flowers
  }
  function drag(x, y) {
    if (frontSeat()) return stationSeat.turn(x, y)
    if (flowers) return flowers.drag(x, y)
    if (optic) {
      if (x || y) {
        optic.tracking = false
        optic.aim = undefined
      }
      optic.yaw += x / optic.power
      optic.tilt = pitchStop(optic.tilt + y / optic.power)
      return
    }
    if (onTower(roadside) && (x || y)) holdTower(true)
    look += x
    tilt += y
  }
  function zoom(k) {
    if (frontSeat()) return stationSeat.head.zoom(k)
    if (flowers) return flowers.zoom(k)
    if (optic) {
      optic.power = Math.max(1, Math.min(16, optic.power / k))
      return
    }
    // Keep a minimum standoff of 22.8 m around the 32 m lander.
    // Below the wildlife standoff use the long lens, never move
    // the camera itself through the animal or its neighbours.
    scale =
      observing < 0
        ? Math.max(0.22, Math.min(2.36, k * scale))
        : Math.max(observing ? wildlifeStandoff / maxEyeZoom : 0.331, Math.min(4.55, k * scale))
  }
  function reset() {
    if (flowers) return flowers.reset()
    frontSeat(false)
    roadside = 0
    inspection = 0
    held = undefined
    reversePatrol = false
    lens(false)
    chase.reset()
    tilt = look = 0
    scale = 1
  }
  function observe(id) {
    if (id !== observing) {
      flowers = undefined
      observing = id
      observerYaw = NaN
      avoid = 0
      clearance = NaN
      avoidAt = -Infinity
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
      sight:
        !follow &&
        resting &&
        (coreTarget(state.target) || state.life?.length) &&
        observationTarget(chart, state, expandedPreload(preload))?.at,
      focus: state.focus,
      preload,
      phase: state.phase,
      target: state.target,
      auto: state.auto,
      speed,
      side: follow ? 0 : state.side,
      boost: !follow && state.boost,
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
    if (preflightError) throw preflightError
    const mode = options.quality ?? quality
    const fine = mode === 'high'
    if (profile !== mode) {
      if (profile === 'compat') closeup.retry()
      profile = mode
      if (viewport) resize(...viewport)
    }
    const follow = observing && fieldSubject(chart, state, observing)
    if (roadside > 8 && (follow || !cargoDeck(chart, options.controls || state))) reset()
    const detail=roadside===8 && nearbyBuilding(chart,options.controls || state)
    if(roadside===8 && (!detail || follow)) reset()
    if (
      roadside && roadside<8 &&
      (follow ||
        (options.controls || state).phase !== 'ground' ||
        (roadside === 7
          ? !plantAt(chart,state.surface?.site)
          : roadside >= 3
          ? !state.crew?.some((q) => q.id === 4 * state.surface?.site + roadside - 2)
          : !state.service?.some((v) => v.id === 2 * state.surface?.site + roadside)))
    )
      reset()
    if (inspection && !millWindow(plantAt(chart,state.surface?.site),inspection))
      serviceCamera(7)
    if (optic && (follow || !canAim(state, options.controls, !!eyes))) lens(false)
    if (flowers && follow?.id !== flowers.anchor.id) flowers = undefined
    const focus = flowers?.anchor || follow || state,
      a = focus.at,
      h = focus.height
    const elapsed = Math.max(0, t - previous)
    const dt = Math.min(0.15, elapsed)
    const subject = follow?.id || 0
    // An observation cut can jump further than a complete ground window in
    // one frame, in either direction and without a gap on the flight clock.
    const switching = !!lastAt && (subject !== displayedObserver || onPatch !== !!flowers)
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
    onPatch = !!flowers
    shadeHull(!!optic || subject < 0)
    const seated = frontSeat() && !options.camera && !follow
    const animalZoom = subject > 0 ? Math.max(1, wildlifeStandoff / scale) : 1
    if (!seated && !flowers && !optic && subject >= 0 && roadside < 3 && animalZoom === 1) magnify(1)
    prefetched = null
    const { beta, slope, dist, aim, approach } = chase.frame(
      state,
      focus,
      look,
      tilt,
      scale,
      cam.aspect,
      dt,
      first,
    )
    // The camera damper clips a long frame. Terrain forecasts use
    // the elapsed time between actual fixes, up to a missed tick.
    const limit = (2 * flightTickMs) / 1000
    const interval = first || follow ? 0 : jumped ? limit : Math.min(elapsed, limit)
    const track = groundTrack(state, options.preload, interval, follow)
    track.interrupted = jumped || elapsed > limit + 1e-6
    ring.update(a, h, options.force, follow, track, t)
    if (follow || options.camera || optic || roadside || seated) chase.reset()
    const elevation =
      follow || options.camera || optic || roadside || seated
        ? slope
        : chase.solve(a, h, beta, dist, slope, ring.survey(), dt, first, state.yaw, state)
    const run = dist * Math.cos(elevation)
    cam.position.set(-Math.sin(beta) * run, dist * Math.sin(elevation), Math.cos(beta) * run)
    terminal?.place(a,h)
    monuments?.place(a,h)
    if (roadside < 9) terminal?.freight(0)
    const boom = follow || options.camera || optic || roadside || seated ? null : cam.position
    terminal?.chase(boom, dt, first)
    monuments?.chase(boom, dt, first)
    target.set(0, aim, 0)
    // Land animals can walk through the orbit while the player turns.
    // Pose the neighbours once, before choosing the final eye height.
    const watchingHerd = follow?.kind === 3 || follow?.kind === 4
    const wildlife = !flowers && subject > 0
    let tracked = false
    if (wildlife) habitats?.update({ ...state, at: a, height: h }, t, true, cam.zoom)
    cam.userData.bloom = flowers?.selected
    if (flowers) {
      magnify(flowers.frame(cam, target, t, U.storm.value.x))
    } else if (follow?.sample) {
      const i = follow.sample - 8
      const spin = surveySeed(c.seed, (c.seed + i) >>> 0) * 10 * Math.PI
      const pose = specimenPose(c, follow, supplies?.[i]?.id, spin, cam.aspect, look, tilt, scale)
      cam.position.set(pose.x, pose.y, pose.z)
      target.set(0, 0, 0)
      magnify(pose.zoom)
    } else if (follow) {
      const f = follow.kind,
        sea = f === 1 || f === 2
      const length =
        [33, 17, 55, 16.6, 13.5, 21.4][f] *
        Math.max(wildlifeStandoff, scale) *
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
        // Keep the first sightline clear, then ease around obstacles.
        // Replacing the angle at every survey snapped across the herd.
        if (!Number.isFinite(clearance)) clearance = avoid
        const turn = headingDelta(avoid, clearance)
        const rate = Math.max(0, Math.min(0.075, dt))
        clearance += Math.sign(turn) * Math.min(rate * 1.445, Math.abs(turn) * (1 - Math.exp(-rate * 5.5)))
        side += clearance
      }
      const x = -Math.sin(side) * length * Math.cos(ang),
        z = Math.cos(side) * length * Math.cos(ang)
      const goal =
        (f === 3 ? 3.23 - 0.736 * (follow.graze || 0) : f === 4 ? 2.1 : 0) * (follow.small ? 0.59 : 1)
      const alt = Math.max(goal + length * Math.sin(ang), c.level(offsetPoint(a, x, -z, c.R)) - h + 2.08)
      cam.position.set(x, alt, z)
      if (watchingHerd) habitats?.clearEye?.(cam, follow.id)
      target.set(0, goal, 0)
      tracked = closeup.animal(habitats?.units.get(subject), f, target, animalZoom)
    }
    if (optic) {
      // Limit the vertical travel of the gimbal on uneven terrain.
      const y = eyes ? -5.18 : eyeLevel(h, c.level(a)) - h
      let distance
      if (optic.tracking) {
        const selected = pointLens(optic, framedTarget(chart, state, c), h + y, c.R)
        if (selected) {
          optic.yaw = selected.yaw
          optic.tilt = selected.tilt
          distance = selected.range
        } else optic.tracking = false
      }
      const tracked = pointOrb(optic, assets.family, a, h + y, c.R, state.yaw, t)
      const heading = state.yaw + optic.yaw,
        run = Math.cos(optic.tilt)
      optic.reading = {
        at: a,
        height: h + y,
        bearing: heading,
        tilt: optic.tilt,
        zoom: optic.power,
        picture: apertureAvailable() ? optic.portrait : null,
        polarizer: optic.polarizer || 0,
        tracking: !!optic.tracking,
        tracked,
        distance,
      }
      if (eyes) optic.reading.deck = deckRange(optic.reading, c.R)
      cam.position.set(0, y, 0)
      target.set(run * Math.sin(heading), y - Math.sin(optic.tilt), -run * Math.cos(heading))
      magnify(optic.power)
    }
    if (roadside) {
      const pad = detail || chart.sites[state.surface.site]
      chartMatrix(roadFrame, c, a, pad.at, h)
      if(detail)
        magnify(plotCamera(detail,roadFrame,cam,target,look,tilt,scale))
      else if (roadside > 8)
        magnify(terminal.freight(roadside, t, cam, target, look, tilt, scale, shadowFocus, holdTower(), options.planetTime, reversePatrol))
      else if (roadside === 7)
        magnify(yardPose(chart, state.surface.site, roadFrame, cam, target, look, tilt, scale, inspection))
      else if (roadside >= 3)
        magnify(
          dutyCamera(
            roadside - 3,
            state,
            chart,
            roadFrame,
            cam,
            target,
            look,
            tilt,
            scale,
            options.instruments ? viewport?.[1] : 0,
          ),
        )
      else servicePose(roadside, state, chart, roadFrame, cam, target, look, tilt, scale)
    }
    if (options.camera) cam.position.fromArray(options.camera)
    if (options.target) target.fromArray(options.target)
    if (seated) {
      const glance =
        state.circuit &&
        (state.vista
          ? !reduced?.matches && monuments?.inspection(state.vista, Math.abs(state.circuit))
          : terminal?.inspection(Math.abs(state.circuit)))
      magnify(stationSeat.draw(cam, state, t, glance, canvas.height, viewport?.[3]))
    } else {
      cam.lookAt(target)
      if (!follow && !optic) cam.rotateZ(state.bank * 0.16)
    }
    // Frame above the card in portrait, to its right on short screens.
    // Off-axis projection would break ray reconstruction in the GPU pass.
    if (follow?.sample && options.instruments && viewport) {
      const [w, h] = viewport
      const tang = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom
      const portrait = 1 - smooth((cam.aspect - 0.52) / 0.38)
      const low = 1 - smooth((h - 500) / 126)
      const narrow = 1 - smooth((w - 530) / 455)
      const shift = (1 - portrait) * narrow * (0.07 + 0.18 * low)
      cam.rotateY(Math.atan(shift * cam.aspect * tang))
      cam.rotateX(-Math.atan((0.064 + 0.11 * portrait) * tang * narrow))
    }
    cam.updateMatrixWorld()
    if (wildlife && animalZoom > 1)
      magnify(tracked && !options.camera ? closeup.framing(cam, animalZoom) : 1)
    currentSky = sandAt
      ? sandAt(state.at, state.height, options.weather, state.wind)
      : skyAt(state.at, state.height, options.weather)
    // The field may be observed from an animal far from the aircraft.
    const sand =
      follow && duneAt ? duneAt(a, h + cam.position.y, options.weather, state.wind) : sandAt && currentSky
    dry.value = sand && { sky: sand, sheet: ring.sand(), floor: ring.sand(0), matrix: ring.root.matrix }
    const nearby = sandAt
      ? null
      : follow
        ? observerSky(a, h + cam.position.y, options.weather)
        : atAltitude(currentSky, h + cam.position.y)
    const { day, skyLevel, glow } = backdrop.update(cam, a, h, t, nearby, options.planetTime)
    rain?.update(a, h, state, cam, t, nearby, canvas.height, fine, !!follow, roadside, roadFrame, seated)
    mantle?.update(gl, cam, nearby, h)
    const cover = U.storm.value.y
    if (stones) stones.uniforms.alpineFine.value = fine ? 1 : 0
    const blend = lighting?.weight(options.quality ?? quality, h, t) || 0
    // Replace part of the analytic haze with the integrated air column.
    // Both are faded together during warmup and the climb to orbit.
    const valley = blend * U.groundAir.value * (1 - smooth((h - 4100) / 6600))
    U.dust.value *= 1 - valley * 0.38
    scene.fog.color.setRGB(U.mist.value.x, U.mist.value.y, U.mist.value.z, T.SRGBColorSpace)
    scene.fog.density = U.dust.value * 0.95
    // The fine sun frustum must be in place before the forest culls
    // its casters. Remote cameras leave the ship at the original pad.
    const subjectPoint = options.camera && options.target ? target : roadside > 8 ? shadowFocus : null
    if (placeSun) placeSun(basis(a), c.R + h, day, subjectPoint)
    else light.position.copy(day).multiplyScalar(355)
    light.color.set(0xffefda).lerp(new T.Color(0xffa66b), glow)
    light.intensity = skyLevel * (3.14 + 0.57 * approach) * (1 + valley * 0.27)
    edge.position.set(54, 40, -78)
    edge.intensity = 0.59 + approach * 1.15
    ambient.intensity = (0.41 + skyLevel * 1.18) * (1 - 0.43 * approach) * (1 - valley * 0.19)
    if (airless) {
      // No bright atmosphere on a vacuum world. Keep a little broad
      // bounce from the surrounding sunlit soil and cockpit instruments.
      const noon = smooth(skyLevel * 0.98)
      edge.intensity *= 0.176 + 0.158 * (1 - noon)
      ambient.intensity *= 0.418 + 0.39 * (1 - noon)
      light.intensity *= 1.39
      light.color.set(0xfff8ed)
      ambient.color.set(0xb9c8e1)
    }
    light.intensity *= 1 - 0.825 * cover
    edge.intensity *= 1 - 0.67 * cover
    ambient.intensity *= 1 + 0.14 * cover
    if (!airless) ambient.color.set(0xdce8ff).lerp(underCloud, cover)
    const frame = basis(a)
    actor(craft, state, frame, h, t)
    fanFootprints(c, craft, state, field, !!follow)
    const visible = new Set()
    wing.begin()
    for (const link of state.traffic || []) {
      const d = rangeBearing(link.at, a, c.R).range,
        g = Math.hypot(d, h - link.height)
      if (g > 9700 || g < nearHull) continue
      let pilot = peers.get(link.key)
      remote.fromArray(localPoint(frame, c.R, link.at, link.height))
      remote.y -= h
      if (!detailedShip(cam, canvas.height, remote, !!pilot) && wing.add(remote, link)) continue
      if (!pilot) {
        pilot = sandpiper(hull, chart, assets.grain, station?.wash, U)
        scene.add(pilot.node)
        peers.set(link.key, pilot)
      }
      actor(pilot, link, frame, h, t)
      visible.add(link.key)
    }
    wing.finish()
    boiling?.update(a, h, options.volcanicTime ?? options.planetTime ?? t)
    fleet.update(c, state, t, state.traffic, peers, !!follow)
    sedimentFlow?.update(sand, cam, canvas.height, h)
    for (const [key, other] of peers)
      if (!visible.has(key)) {
        scene.remove(other.node)
        other.dispose()
        peers.delete(key)
      }
    if (!wildlife) habitats?.update({ ...state, at: a, height: h }, t, !!follow, cam.zoom)
    station?.update(a, h, t, state, options.force, skyLevel * (1 - 0.57 * cover), cam.zoom)
    facilities.update(a,h,t,cam.zoom)
    terminal?.update(h, t, cam.zoom, skyLevel * (1 - .72 * cover), cam, day, options.planetTime)
    monuments?.update(t,skyLevel*(1-.72*cover),day,cam,options.planetTime)
    rain?.headlights(station, ring.apron, cam.position)
    // A tree can hide a moving animal. A surveyed outcrop is itself
    // the subject and lives inside a clearing, so never cull it here.
    const mirror = lake?.prepare(cam, a, h, fine, blend)
    land.update(a, h, t, subject > 0, cam, day, light, state.life, options.cut || jumped, mirror)
    rain?.shelter?.place(land.root, cam)
    const filter = ring.surface?.material.uniforms.polarizer
    if (filter) filter.value = optic?.polarizer || 0
    if (shelf) {
      // Both renderers share the virtual image. While WebGPU warms up
      // (or if it is unavailable) let the WebGL film transmit that image.
      const eye = U.heightEye.value
      const weight = fine && !follow && eye < 940 ? smooth(eye / 1.7) : 0
      shelf.value.set(eye, 0.5 / c.R, weight)
      ring.surface.material.uniforms.coastGlass.value = weight * (1 - blend)
    }
    reef?.update(a, h, cam, fine, t, canvas.height, day)
    const tracing = probe?.update(state, a, h, canvas, dt, first, subject > 0)
    effects.update(state, cam, t, canvas.height, tracing || !!follow || !!optic || seated)
    if (deferredSurface && (previewDraws >= 2 || h <= reliefCeiling)) {
      const submit = deferredSurface
      deferredSurface = undefined
      prefetchShaders(submit())
    }
    if (!deferredSurface && !prepared && ring.ready() && h > reliefCeiling) {
      // Leave the first zero-length terrain upload alone. Queue the
      // additional stand links on the following frame.
      if (buffersStarted) prefetchShaders(compileGround())
      buffersStarted = true
    }
    // Weather attenuates the scene's shadow strength for this pass only.
    const strength = light.shadow.intensity
    const fallsVisible = falls?.update(a, h, cam, canvas.height, t)
    const sprayVisible = spray?.update(a, h, cam, canvas.height, t)
    const atWorks = monuments?.lighting()
    const writeWater = !!(
      ring.surface &&
      (atWorks ||
        terminal?.lighting() ||
        fallsVisible ||
        sprayVisible ||
        ((rain?.root.visible || spread.jetCount.value > 0) && !follow))
    )
    const depth = writeWater && ring.surface.material.depthWrite
    try {
      light.shadow.intensity = strength * (1 - 0.73 * cover * U.flurry.value.z)
      reflection?.reflect(scene, cam)
      ring.shade?.update(gl, scene, cam, a, h, day)
      if (blend > 0) lighting?.clouds(cam, ring.shade?.uniforms)
      gl.clear()
      // A rain streak behind the water must fail its depth test even
      // when the optional GPU compositor is off or still warming up.
      if (writeWater) ring.surface.material.depthWrite = true
      backdrop.system?.observe(gl, cam)
      backdrop.polar?.render(gl, cam)
      lights?.update(gl)
      lake?.reflect(scene, sky, clouds, fine)
      gl.render(sky, cam)
      terminal?.cover(gl, cam)
      try {
        ring.draw(gl, scene, cam)
      } finally {
        lake?.finish()
        // The reflection camera and auxiliary passes have their own view.
        terminal?.cover(gl)
      }
      const opaque = atWorks ? monuments.opaque(fine) : terminal?.opaque(h, fine)
      clouds.paint(gl, cam, fine, opaque)
      if (atWorks) monuments.scattering(cam, t, day, opaque, h)
      else terminal?.scattering(cam, t, day)
      // Keep near drops over the distant clouds while testing the ground and water depth.
      if (fallsVisible) gl.render(falls.scene, cam)
      if (sprayVisible) gl.render(spray.scene, cam)
      if (rain?.root.visible) gl.render(drops, cam)
      if (seated) streaks?.draw(gl, cam, state, t, nearby?.rain || 0)
      if (optic?.portrait.mode && !apertureAvailable()) optic.portrait = { mode: 0 }
      if (roadside >= 3 && roadside <= 6) {
        const { dutyRider, dutyProgress } = cam.userData
        tracked = closeup.helmet(
          station?.dutyHead?.(roadside - 3),
          dutyRider != null && station?.passengerHead?.(dutyRider),
          dutyProgress,
        )
      }
      cam.userData.portrait = flowers?.portrait || optic?.portrait ||
        (tracked && !options.camera && eyeFocus() ? closeup.expose(cam) : undefined)
      lighting?.present(cam, U, a, h, t, blend, light)
      if (options.parked) lighting?.sent(t)
      if (!seated && !options.camera) cockpit.afterFrame(nearby?.rain > 0)
      if (deferredSurface) previewDraws++
    } finally {
      light.shadow.intensity = strength
      if (writeWater) ring.surface.material.depthWrite = depth
    }
  }
  return {
    gl,
    scene,
    cam,
    craft,
    c,
    render,
    busyAtRest: (t, mode) => lighting?.busy(t, mode, onTower(roadside) && !holdTower()),
    prefetch,
    resize,
    prepare,
    startAtlas,
    drag,
    zoom,
    lens,
    serviceCamera,
    holdTower,
    get patrols() { return terminal?.patrols },
    get reversePatrol() { return reversePatrol },
    millCamera,
    frontSeat,
    lookAtTraffic: stationSeat.look,
    panelAt: (x, y) => stationSeat.panelAt(cam, x, y),
    panelGuard: (w, h) => stationSeat.panelGuard(cam, w, h),
    readingPanel: () => frontSeat() && stationSeat.head.reading(),
    inspectPanel: stationSeat.inspect,
    centreCamera() {
      if (frontSeat()) stationSeat.centre()
      else reset()
    },
    trackLens,
    focusLens,
    polarize,
    opticReading,
    cloudPost: () => vantage(chart, eyes, optic?.reading),
    orbitList: () => candidates(assets.family, optic?.reading, c.R, eyes),
    aimOrbit: (key) => acquire(optic, assets.family, c.R, key, eyes),
    soundLens,
    reset,
    project,
    observe,
    getAnchor: () => lastAt,
    observed: () => displayedObserver,
    flowerView,
    bloom,
    flowerFocus,
    eyeFocus,
    nextBloom: (delta) => flowers?.step(delta),
    terrainStatus: ring.status,
    minerals: () => (stones ? (stones.uniforms.alpineFine.value ? 'fine' : 'standard') : 'basic'),
    conditions: () => currentSky,
    lightStatus: () => lighting?.state() ?? 'compat',
    // The sheet already selected for display, not the requested size.
    groundSpan: () =>
      lastAt?.height <= reliefCeiling && ring.ready() ? ring.status().reserve.ground * shift * pitch(0) : 0,
    soundings: ring.survey,
    groundReady: () => !c.solid || ring.ready(),
    dispose() {
      if (closed) return
      closed = true
      deferredSurface = undefined
      lighting?.dispose()
      rain?.dispose()
      falls?.dispose()
      spray?.dispose()
      mantle?.dispose()
      raster?.terminate()
      backup?.dispose()
      habitats?.dispose()
      for (const other of peers.values()) other.dispose()
      wing.dispose()
      probe?.dispose()
      effects.dispose()
      facilities.dispose()
      monuments?.dispose()
      terminal?.dispose()
      station?.dispose()
      land.dispose()
      reef?.dispose()
      sedimentFlow?.dispose()
      boiling?.dispose()
      reflection?.dispose()
      lake?.dispose()
      ring.dispose()
      stones?.dispose()
      cockpit.stop()
      streaks?.dispose()
      stationSeat.dispose()
      craft.dispose()
      clouds.dispose()
      lights?.dispose()
      backdrop.dispose()
      hull.shock.dispose()
      for (const part of hull.pieces) part.geometry.dispose()
      light.shadow.dispose()
      gl.dispose()
      gl.forceContextLoss()
    },
  }
}
