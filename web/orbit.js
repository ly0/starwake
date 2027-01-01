import { flagContact, observerScope } from './flagbridge.js'
import { commandTier } from './galleryframe.js'
import { bridgeGlass } from './bridgeglass.js'
import { infrastructure } from './fieldtypes.js'
import { hasDock, ruinNumber } from './berthspec.js'
import { shipModel } from './shipkeys.js'
import { localDeck } from './runway.js'
import { capsuleModel } from './capspec.js'
import { wreckage, playerWreck } from './wreckage.js'
import { coverSkin, clearSkin } from './refract.js'
import { reachKind, night } from './reach.js'
import { fieldworks } from './fieldworks.js'
import { labModel, operationModel } from './sortietags.js'
import { installation } from './sortieyard.js'
import { skyTerminal, liftLookout } from './skyterminal.js'
import { operationEffects } from './operationeffects.js'
import { fleetCamera } from './fleetview.js'
import { engagementView } from './engageview.js'
import { cameraTurn } from './engagement.js'
import { shoals } from './shoals.js'
import { tunnelLens, gasBank } from './gulf.js'
import { postCasting } from './portcast.js'
import { clearDepth } from './depthrange.js'
import { damagePass } from './hulldamage.js'
import { fieldRays } from './fieldrays.js'
import { shoreLight } from './shorelight.js'
import { reading as personalClaim } from './claimband.js'
import { flightDust } from './motefield.js'
import { followBoom } from './clearboom.js'
import { installScreen, vesselScreen } from './vesselscreen.js'
import { armBerth } from './berthworks.js'
import { armLookout } from './armviews.js'
import { cameraCover } from './hullscreen.js'
import { driveLoad } from './propulsion.js'
import { portWorker } from './harborcraft.js'
import { portWake } from './portwake.js'
import { trimJets } from './trimjets.js'
import { exhaustVector } from './waketrack.js'
import { banking } from './banking.js'
import { atHelm, helmCamera } from './spacehelm.js'
import { rangeMesh } from './rangemesh.js'
import { planeHit } from './pointcourse.js'
import { pursuitHead, sightBearing } from './pursuit.js'
import { vistaLens } from './vistalens.js'
import { screenRay } from './gatebearing.js'
import { gateRange } from './gaterange.js'
import { trackPasses, passageLight } from './bodypass.js'
import { profileLens, watchDistance } from './profilelens.js'
import { shipFocus } from './shipfocus.js'
import { flightWing } from './flightwing.js'
import { rescueFlight, rescueCorridors } from './lifeboats.js'
import { wakefield } from './foldlight.js'
import { routeReel } from './reel.js'
import { contactPressure } from './mandate.js'
import { worldFrame } from './worldframe.js'
import { passFar } from './passframe.js'
import { orbitalPass } from './orbitpass.js'
import { wayAt } from './galaxy.js'
import { sharedOrbit } from './twinorbit.js'
import { sameFix } from './mooring.js'
import { volumeField } from './planefield.js'
import { liftOf, range3, attitudeOf, faceAngles } from './spatial.js'
import * as T from 'three'
import { registerYard } from './yardlight.js'
import { preparePlates } from './rolledplate.js'
import { prepareSun } from './sundial.js'
import { orbitalFragments } from './ejecta.js'
import { fleetShadows } from './fleetshadow.js'
import { reliefPass } from './keelshade.js'
import { renderReport, reportDisplay } from './displaybudget.js'
import { foldClock } from './foldspeed.js'
import { makeTrack, localFrame, frameOffset } from './flyby.js'
import { slipRig } from './sliprig.js'
import { lightArches } from './lightarches.js'
import { lineState, radialPoint, trackRange } from './racepath.js'
import { finishLine } from './racingline.js'
import { gateSight, linkAxis, mountGate } from './gateaxis.js'
import { structure } from './dimensions.js'
import { portDesign } from './dockplans.js'
import { objectScale, modelOffset, installedYaw, initialYaw, isFighterWing } from './proportions.js'
import { trafficFlare } from './trafficflare.js'
import { shippingWakes } from './flightwake.js'
import { finch } from './finch.js'
import { pulses } from './plasma.js'
import { lossInView, lossEnd, lossPosition } from './rupture.js'
import { breakLight } from './breaklight.js'
import { loseCitadel } from './fortressfall.js'
import { portExposure, revealAt } from './portflash.js'
import { netGlass } from './netglass.js'
import { bombFlight, trajectoryView } from './bombflight.js'
import { shotField } from './shotfield.js'
import { warning as shotWarning } from './shotwarning.js'
import { mineralClock, excavation } from './excavation.js'
import { mineVista } from './orevista.js'
import { approachLights } from './apronlights.js'
import { outboundLights, exitShot } from './outbound.js'
import { dockingShot } from './berthlens.js'
import { keelGlow } from './keelglow.js'
import { drydock } from './drydock.js'
import { optics } from './optics.js'
import { transmission } from './transmission.js'
import { gateGlass } from './gateglass.js'
import { activePassage } from './passagecue.js'
import { receiverLens } from './receiving.js'
import { relayPulse } from './gateevents.js'
import { coupling } from './capturefield.js'
import { axisLight } from './axislight.js'
import { pairedLight } from './relaylight.js'
import { stars, gateType, gateWay, gateKey, gateDest } from './galaxy.js'
import { activity, leg } from './astrometry.js'
import { createSky } from './cosmos.js'
import { flightDirector, openingSlew, portraitWeight } from './skyframe.js'
import { pilotTrack } from './endpoints.js'
import { aimAt, transferAt, locateTransfer } from './sightline.js'
import { silhouette } from './passoutline.js'
import { seamHull } from './undertow.js'
import { vesselID, isLaunch, wovenKey } from './vessels.js'
import { hull as makeHull, rememberModel, shipLength } from './hulls.js'
import { siegeAppearance } from './heatwings.js'
import { exposeArray } from './fracture.js'
import { anomaly, warning } from './anomalies.js'
import { stationSight,quayPose } from './portviews.js'
import { createStation, createGate } from './architecture.js'
import { createVessel } from './traffic.js'
import { landmark, beacon, preloadLandmark } from './landmarks.js'
import { moonType } from './moonore.js'
import { deformRefinery } from './lunarcable.js'
import { depositSeed, orbitalDeposit, waveMark } from './ionmist.js'
import { debrisField, mineralWake } from './belt.js'
import { gantry } from './dredge.js'
import { fieldAt } from './minerals.js'

const { clamp, damp } = T.MathUtils
const vec = (x, y, z) => new T.Vector3(x, y, z)
const home = -initialYaw
const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z)
const arc = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const turn = (from, to, dt) => from + arc(from, to) * (1 - Math.exp(-dt * 4.2))
function buildObject(e, catalog, tier) {
  const g = new T.Group()
  let art
  const id = vesselID(e)
  const wreck = playerWreck(e)
  const length = wreck ? shipLength(shipModel(e.class || 0), catalog) : 0
  if (operationModel(e)) {
    art = operationModel(e) === 9182 ? skyTerminal(e) : installation(operationModel(e), objectScale(e, tier) * 1000)
  } else if (ruinNumber(e)) {
    art = postCasting(e, objectScale(e, tier))
  } else if (wreck) {
    art = wreckage(e, length)
    g.userData.wreck = true
  } else if (id >= 0) {
    art = wovenKey(e) ? seamHull(wovenKey(e), false, true) : makeHull(id, true, { flight: true })
    art.scale.setScalar(0.1)
  } else
    switch (e.kind) {
      case 'rail':
      case 'quarry':
      case 'archive':
      case 'pylon':
      case 'coffer':
      case 'flotsam':
      case 'remnant':
        art = e.kind === 'quarry' && e.variant >= 12 ? waveMark() : fieldworks(e)
        break
      case 'billow':
      case 'cloud':
        art = gasBank(e)
        break
      case 'hole':
        art = tunnelLens(e)
        break
      case 'habitat':
      case 'depot':
      case 'fieldProbe':
      case 'bomb':
      case 'defender':
      case 'drone':
        art = e.variant >= 5000 ? postCasting(e, objectScale(e, tier)) : finch()
        break
      case 'echo':
      case 'wreck':
      case 'breach':
      case 'relay':
        art = wovenKey(e) ? seamHull(wovenKey(e), false, true) : anomaly(e.kind, e.id)
        break
      case 'station':
        art = installScreen(createStation(tier,e.name))
        break
      case 'landmark':
        art = installScreen(landmark(e.variant))
        break
      case 'siphon':
      case 'beacon':
      case 'ferry':
        art =
          e.kind === 'beacon' && (e.variant === 7316 || e.variant === 7317 || labModel(e))
            ? fieldworks(e)
            : beacon(e.kind === 'siphon')
        break
      case 'gate':
        art = installScreen(createGate(tier))
        break
      case 'asteroid':
        art = orbitalDeposit(e)
        break
      default:
        art = createVessel(e.kind)
    }
  if(e.kind==='bomb'||e.kind==='defender')art.rotation.z=-Math.PI/2
  g.add(art)
  if (e.kind === 'habitat' && (e.variant === 5344 || e.variant === 5345)) deformRefinery(art, e)
  if (id === 16 && e.variant === 2) g.userData.dredge = gantry(g)
  g.userData.solid = art
  g.scale.setScalar(wreck ? length / 1000 : id >= 0 ? shipLength(id, catalog) / 1000 : objectScale(e, tier))
  g.rotation.y = -home
  g.userData.animate = (t, k, hot = 0) => {
    art.userData.animate?.(t, k, hot)
  }
  return g
}

// Server (X,Y,Z) maps to (X,Z,-Y) in km. A gate's luminous ring
// shares the transfer centre. The port beacon lies outside its rim.
function position(out, e, field = false, design) {
  out.set(e.x, 0, -e.y)
  switch (e.kind) {
    case 'gate':
    case 'station':
    case 'landmark': {
      const [x, y, z] = modelOffset(e, design)
      out.set(e.x + x, y, -e.y + z)
      break
    }
    case 'siphon':
    case 'beacon':
    case 'ferry':
      if (!operationModel(e) && !labModel(e)) out.y = 0.34
      break
    case 'asteroid':
      if (!field && !e.id.includes('-reef') && !e.id.includes('-prism-') && !moonType(e)) out.y = -0.39
      break
    // Every ship, NPCs included, is centred at its reported elevation.
  }
  out.y += liftOf(e)
  return out
}

export function orbitalView(canvas, phaseOf = foldClock(), onSightChange = () => {}, onSeatChange = () => {}, portLight = portExposure(canvas)) {
  const pass = orbitalPass()
  const boom = followBoom()
  const sightPoint = new T.Vector3()
  function portSight(obj) {
    return sightPoint.copy(obj.position).sub(obj.userData.portOffset)
  }
  const paired = worldFrame(canvas)
  const reel = routeReel(canvas)
  let requestedWorld,
    returnView,
    shiftX = 0,
    shiftY = 0,
    railX = 0,
    railY = 0,
    opticalZoom = 0,
    previousPair = null
  function forgetWorld() {
    returnView = null
    previousPair = null
    paired.clear()
  }
  function leaveWorld() {
    requestedWorld = null
    if (!paired.active()) return false
    const saved = returnView
    reset()
    if (saved) {
      wantYaw = saved.yaw
      wantPitch = saved.pitch
      wantRange = saved.range
      manual = saved.manual
    }
    return true
  }
  function requestWorld(id, way, key) {
    reel.set(false)
    if (!leaveWorld()) requestedWorld = { id, way, key }
  }
  // A known depth format lets burning cable runs stop at the cockpit trim.
  const options = { antialias: true, powerPreference: 'high-performance', alpha: false, stencil: true }
  const context = canvas.getContext('webgl2', options)
  if (!context) return null
  const renderer = new T.WebGLRenderer({ canvas, context, ...options })
  const scene = new T.Scene()
  let gridMesh
  const scatter = flightDust(scene)
  const drawKeels = keelGlow(scene, canvas)
  const drawFinish = finishLine(scene, canvas)
  const fieldLines = coupling(canvas)
  const axisGlow = axisLight(canvas)
  const echoes = transmission(scene, canvas)
  const glass = gateGlass(canvas)
  const signals = trafficFlare(scene, canvas)
  const liners = shippingWakes(scene)
  const drawWake = wakefield(scene, canvas)
  const drawRescue = rescueFlight(scene, canvas)
  const shore = shoreLight(scene, canvas)
  const raysEW=fieldRays(scene,canvas)
  const hullDamage = damagePass(scene, canvas)
  const drawLightRun = lightArches(scene, canvas)
  let yard,
    inside = false
  const lens = optics(renderer,scene)
  const relief = reliefPass(renderer)
  const shadows = fleetShadows(renderer, scene)
  const streamers = orbitalFragments(scene)
  const beltCentre = [0, 0, 0]
  const planetSide = new T.Vector3()
  const hullGuide = vesselScreen(renderer)
  const cam = new T.PerspectiveCamera(51, 1, 0.003, 420)
  // Supply direct and reflected light from the same regional palette as the sky.
  const ship = new T.Group()
  const prepare = (object) => lens.prepare(object, scene, cam)
  const verniers = trimJets(ship, ship, 1, prepare)
  const steering = banking()
  const pan = pursuitHead()
  let aimed = false,
    onGlass = false,
    localLook = false,
    userZoom = false,
    glidingView = false
  function indicate(on) {
    if (on === aimed) return
    aimed = on
    if (!on) delete canvas.dataset.sightSubject
    onSightChange(on)
  }
  function followSight(on) {
    if (on) {
      const keep = !follow && !afterglow && !paired.active() && !watchLane && !inside
      const zoom = wantRange
      reel.set(false)
      reset()
      if (keep) {
        wantRange = zoom
        userZoom = true
      }
    } else if (aimed) {
      // Release at the actual angle rather than jumping to the aim point.
      wantYaw = yaw
      wantPitch = pitch
      manual = localLook = true
      pan.clear()
    }
    indicate(on)
  }
  let seat, cockpit, homeGlass, deckTier, flagGlass, visitingTier
  function readyDeck(tier, saver, guest) {
    if (guest) {
      if (visitingTier !== tier) {
        flagGlass?.dispose()
        visitingTier = tier
        flagGlass = bridgeGlass(tier, sky.grain)
        flagGlass.prepare(renderer, saver)
      }
      return flagGlass
    }
    if (deckTier !== tier) {
      homeGlass?.dispose()
      deckTier = tier
      homeGlass = bridgeGlass(tier, sky.grain)
      homeGlass.prepare(renderer, saver)
    }
    return homeGlass
  }
  function leaveSeat() {
    if (!seat) return
    seat = null
    delete canvas.dataset.flagDeck
    onSeatChange(null)
  }
  function helmSeat(s, guest) {
    if (seat) {
      leaveSeat()
      return true
    }
    if (vehicle < 0 || inside || !atHelm(s)) return false
    // A separate head leaves the pilot's orbit and zoom intact. Only
    // release a detached subject or instrument that owns that orbit.
    reel.set(false)
    requestedWorld = null
    s.rangeDial?.close(true)
    if (follow || afterglow || aimed || paired.active() || watchLane || quarry.current() || (manual && !localLook))
      reset()
    if (guest) {
      const flag = flagContact(s, guest)
      const actor = actors.get(guest)
      if (!flag || !actor?.obj.visible) return false
      seat = helmCamera(actor.model, commandTier(actor.obj.scale.x), 1)
      seat.guest = guest
      seat.scope = observerScope(guest)
      canvas.dataset.flagDeck = 'true'
    } else seat = helmCamera(vehicle, commandTier(length))
    onSeatChange(seat)
    return true
  }
  function rangeStart() {
    leaveSeat()
    reel.set(false)
    if (follow || afterglow || paired.active() || watchLane) reset()
    if (aimed) followSight(false)
  }
  const bodies = new Map()
  let active,
    vehicle = -1,
    length = 0.164
  const rule = volumeField(scene)
  const drawPulses = pulses(scene, prepare, canvas)
  const siteSignals = operationEffects(scene,canvas)
  const breakup = breakLight(scene, canvas, prepare, loseCitadel)
  const nets = netGlass(scene)
  const fuzes = bombFlight(scene,canvas)
  const dropCamera = trajectoryView(canvas)
  const salvos = shotField(scene,canvas,shotWarning(document.querySelector('#firing-zone')))
  const mineralTime = mineralClock()
  const drawMining = excavation(scene)
  const quarry = mineVista(canvas)
  const drawShoals = shoals(scene, canvas)
  const leading = approachLights(scene, canvas)
  const outward = outboundLights(scene, canvas)
  let exitLens = 0
  function releaseExit() {
    exitLens = 0
    if (canvas.dataset.exitLens) delete canvas.dataset.exitLens
  }
  let quayLens = ''
  function leaveBerth() {
    if (quayLens) delete canvas.dataset.berthCamera
    quayLens = ''
  }
  const warningDisk = warning(prepare)
  scene.add(warningDisk)
  function board(id, catalog) {
    if (vehicle !== id) {
      vehicle = id
      if (active) {
        clearSkin(active)
        ship.remove(active)
        delete canvas.dataset.lightBend
      }
      active = rememberModel(bodies, id, () => makeHull(id, false, { flight: true }), 3)
      ship.add(active)
      first = true
      reset()
      canvas.dataset.hull = id
    }
    length = shipLength(id, catalog) / 1000
    ship.scale.setScalar(length / 10)
  }
  ship.scale.setScalar(0.0164)
  // Pitch follows the velocity vector. Bank around the longitudinal axis last.
  ship.rotation.order = 'YZX'
  scene.add(ship, new T.HemisphereLight(0xcddfff, 0x484056, 0.69))
  function sun(color, power, x, y, z) {
    const light = new T.DirectionalLight(color, power)
    light.position.set(x, y, z)
    scene.add(light)
    return light
  }
  const keyLight = sun(0xffdbaf, 3.72, -1, 1.34, -2.3)
  const bounce = sun(0x9edcff, 1.2, 2, 0.42, -1)
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const fleetView = fleetCamera(canvas, reduced, (future, h) => {
    resolveDetails(actors, future, h, follow, canvas.dataset.lead, false, true)
  }, drawPulses.cameraPass)
  const engagement = engagementView(canvas, reduced, (mode) => {
    if (inside || lastAction === 'cross') return false
    reel.set(false)
    reset()
    if (mode === 'free') {
      manual = localLook = true
      wantYaw = yaw
      wantPitch = pitch
    }
    return true
  })
  let direct = flightDirector(),
    portrait = 0
  const primary = sun(0x9abfff, 0.31, -1, 0.24, 2)
  const reflected = sun(0xffffff, 0, 0, 1, 0)
  reflected.name = 'Reflected starlight'
  const dome = new T.Group()
  scene.add(dome)
  const sky = createSky(dome, keyLight, bounce, renderer, primary, reflected)
  const exterior = vistaLens(scene, dome, sky, lens, buildObject)
  const projection = pairedLight(canvas, sky)
  const actors = new Map(),
    staticModels = new Map()
  const resolveDetails = shipFocus()
  const drawPortWake = portWake(scene)
  const armada = flightWing(canvas, scene, actors, buildObject, release)
  const ports = new Map()
  // Cache only installed architecture. The ships around the bay are
  // ordinary server contacts and use the same lifetime as other NPCs.
  function terminal(e, catalog, plan, preview = false) {
    let model = ports.get(plan)
    if (model) ports.delete(plan)
    else {
      model = buildObject(e, catalog, plan)
      if (ports.size >= 3) {
        const [id, old] = ports.entries().next().value
        ports.delete(id)
        old.userData.solid.traverse((o) => {
          o.geometry?.dispose()
          o.material?.dispose()
        })
      }
    }
    model.userData.solid.userData.postName?.(e.name)
    model.userData.stationDesign = plan
    ports.set(plan, model)
    if (!preview) {
      armBerth(model.userData.solid, plan, reduced)
      canvas.dataset.terminal = plan
    }
    return model
  }
  // An approaching port is a visual preview only. Reuse the exact mesh
  // on transfer, including the asynchronous metal
  // surface load. Only real local entities participate in picks and locks.
  let inboundPreview
  function releasePreview() {
    if (!inboundPreview) return
    inboundPreview.obj.userData.solid.userData.release?.()
    inboundPreview = null
  }
  function previewCitadel(id, way, hub, catalog) {
    if (inboundPreview && (inboundPreview.id !== id || inboundPreview.way !== way ||
      inboundPreview.key !== hub.id || inboundPreview.variant !== hub.variant)) releasePreview()
    if (!inboundPreview)
      inboundPreview = {id, way, key:hub.id, variant:hub.variant, obj:buildObject(hub, catalog, 0)}
    return inboundPreview.obj
  }
  const flightRig = slipRig(scene, canvas, ({ id, way, hub, gate }, catalog) => {
    if (hub.kind === 'habitat') return previewCitadel(id, way, hub, catalog)
    const a = stars[id]
    if (!gate) return terminal(hub, catalog, portDesign(a, way, hub.variant || 0), true)
    const tier = gateType(a, stars[hub.variant - 1]),
      key = 'gate:' + tier
    if (!staticModels.has(key)) staticModels.set(key, buildObject(hub, catalog, tier))
    return staticModels.get(key)
  })
  let track
  const fields = new Map()
  let grid = -1,
    field,
    energy = 0
  const lastCenter = vec(),
    center = vec(),
    pivot = vec(),
    forward = vec(),
    projected = vec(),
    aim = vec(),
    lastPos = vec()
  let w,
    h,
    cx,
    cy,
    framing = 0,
    overShoulder = 0,
    elevationZoom = 0,
    small,
    scale,
    yaw = home,
    pitch = 0.187,
    range = 0.385,
    wantYaw = yaw,
    wantPitch = pitch,
    wantRange = range,
    first = true,
    manual = false,
    follow = '',
    watchLane = null,
    afterglow = null,
    escort = false,
    lastAction = '',
    sector = -1,
    heading = home + 0.88,
    bank = 0,
    throttle = 0,
    overdrive = 0,
    curve = 0,
    flash = 0,
    elevation = 0,
    coursePitch = 0,
    climbAngle = 0,
    priorCourse,
    waitingHarbor = 0,
    assaultFrame = false,
    berthFrame,
    gateCoast = false,
    sweep,
    lastMe
  let sampleMode='',nextReading=0
  function readQuality(s,t,model,focus) {
    if(t<nextReading&&t>nextReading-.3)return
    nextReading=t+.25
    reportDisplay(s,renderReport(canvas,sampleMode,model,focus))
  }
  function resize(width, height, pixelRatio, saver) {
    w = width
    h = height
    small = w / h < 1.15
    const tall = portraitWeight(w, h)
    if (tall !== portrait) {
      if (!manual && !follow && !track && sector >= 0 && wayAt(stars[sector], grid)[5])
        wantYaw -= 0.215 * (tall - portrait)
      portrait = tall
      direct = flightDirector(portrait)
    }
    cx = w * (small ? 0.505 : 0.463)
    cy = h * (small ? 0.523 : 0.626)
    scale = small ? Math.max(1, (0.88 * h) / w) : 1
    if (watchLane?.mode === 'race') wantRange = trackRange(watchLane, w, h, wantPitch) / scale
    cam.aspect = w / h
    renderer.setPixelRatio(saver ? Math.min(pixelRatio, 1) : pixelRatio)
    renderer.setSize(w, h, false)
    const quality = !saver && w >= 900
    lens.resize(quality)
    sampleMode = lens.sampling()
    nextReading=0
    sky.linear(quality)
    cam.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h)
  }

  function reset() {
    assaultFrame = false
    leaveSeat()
    dropCamera.release()
    releaseExit()
    leaveBerth()
    quarry.close()
    indicate(false)
    pan.clear()
    onGlass = localLook = userZoom = glidingView = false
    forgetWorld()
    berthFrame = null
    sweep = null
    afterglow = null
    watchLane = null
    delete canvas.dataset.watchLane
    if (inside) yard?.reset()
    manual = false
    escort = false
    follow = ''
    wantYaw = home - (sector >= 0 && wayAt(stars[sector], grid)[5] ? 0.215 * portrait : 0)
    wantPitch = 0.187
    wantRange = 0.385
  }
  function foregroundView(site, late = false) {
    const offset = actors.get(site.id).obj.position
    const inclination = Math.atan2(center.y - offset.y, Math.hypot(offset.x - center.x, offset.z - center.z))
    const wide = site.kind === 'habitat' && hasDock(site.variant)
    // Keep both the emitter and the city in the arrival shot, including
    // the first volley against fresh shields. This is not target tracking.
    if (
      wide && (site.variant === 5334 || site.variant === 5340) &&
      vehicle >= 206 && vehicle <= 213 &&
      site.distance > 24 && site.distance < 320 && site.hp > 0 && !site.immortal
    ) {
      assaultFrame = true
      wantYaw = bearing(center, offset) + 0.678 - 0.454 * portrait
      wantPitch = clamp(inclination + 0.195 + 0.129 * portrait, -1.17, 1.31)
      wantRange = 0.347 + 0.054 * portrait
      return
    }
    // An axial view foreshortens an outbound capital into a stern plate.
    // Frame its flank against the open water beyond the nearest pier.
    const bank = wide ? .834 - .326 * portrait : late ? .2 - .11 * portrait : .233 - .14 * portrait
    wantYaw = bearing(center, offset) + bank
    wantPitch = clamp(inclination + (wide ? .026 : .128), -1.17, 1.31)
    wantRange = wide ? .329 + .128 * portrait : .486 + .078 * portrait
  }
  function focus(id, axis) {
    leaveSeat()
    dropCamera.release()
    indicate(false)
    localLook = false
    reel.set(false)
    if (paired.active()) {
      forgetWorld()
      follow = ''
    }
    const model = actors.get(id)?.obj
    const lift = model?.userData.solid
    if (axis?.mode === 'bay') {
      if (!lift?.userData.passage) return
      axis = liftLookout(lift, 'bay')
    }
    const changing = follow === id && watchLane?.mode === 'arm'
    if (axis?.mode === 'arm' || (!axis && changing)) {
      if (model?.userData.stationDesign === undefined) return
      axis = armLookout(lift, model.userData.stationDesign, changing ? watchLane.index + 1 : 0)
      if (!axis) return reset()
    }
    if (!axis && lift?.userData.passage) {
      const next = follow === id && watchLane?.mode === 'hoist' ? watchLane.index + 1 : 0
      axis = liftLookout(lift, next)
      if (!axis) return reset()
    }
    if (follow === id && ((!axis && !watchLane) || (axis?.mode === 'race' && watchLane?.mode === 'race'))) {
      reset()
      return
    }
    if (!actors.has(id)) return
    const station = actors.get(id)
    watchLane = station.kind === 'gate' || axis?.mode === 'race' || axis?.mode === 'haul' || axis?.mode === 'hoist' || axis?.mode === 'arm' ? axis : null
    if (watchLane) canvas.dataset.watchLane = watchLane.mode
    else delete canvas.dataset.watchLane
    const design = station.kind === 'station' ? Number(canvas.dataset.terminal) : -1
    const frameCity = !manual && design>=0 && !axis
    afterglow = null
    follow = id
    manual = true
    escort = actors.get(id).model >= 0
    const near = station.model >= 0 && station.model !== 8 ? 2.15 : 3.2
    // The 300 m minimum for observing other ships reduced a 4 m
    // capsule to a few pixels. Give the pod the same framing as our
    // own, preserving its true dimensions and the 3 m near plane.
    wantRange = station.model === capsuleModel
      ? 2.35 * station.obj.scale.x
      : Math.max(station.kind === 'drone' ? 0.136 : 0.3, near * station.obj.scale.x)
    wantPitch = escort ? 0.283 : 0.16
    if(frameCity){
      const pose=stationSight(design,station.obj.rotation.y,station.obj.scale.x,portrait)
      wantYaw=pose.yaw
      wantPitch=pose.pitch
      wantRange=pose.range
    }
    if (!axis && labModel(station.prior)) {
      const relay = station.prior.variant === 9411
      const center = station.kind === 'beacon'
      wantPitch = relay ? .61 : center ? .34 : .455
      wantYaw = -station.obj.rotation.y - (relay ? .39 : .48)
      wantRange = ((relay ? 2.31 : center ? 2.55 : 2.22) + 1.65 * portrait) * station.obj.scale.x
    }
    if (!axis && isFighterWing(station.prior)) {
      escort = true
      wantPitch = .89
      wantRange = (2.85 + 1.92*portrait)*station.obj.scale.x
    }
    if (station.kind === 'depot' && !axis) {
      // Give a small machine its own three-quarter view on V. Keep the
      // real installation radius for the flight and approach cameras.
      const [x, y, z] = station.obj.userData.solid.userData.eye || [5.3, -6.7, 3.4]
      wantYaw = -station.obj.rotation.y - Math.atan2(x, -y)
      wantPitch = Math.atan2(z, Math.hypot(x, y))
      wantRange = Math.max(.135, (3.18 + .16 * portrait) * station.obj.scale.x)
    }
    if ((station.kind === 'habitat' || ruinNumber(station.prior)) && (hasDock(station.prior.variant) || infrastructure(station.prior.variant)) && !axis) {
      // Use the casting's three-quarter view, even when the approach
      // comes in on the narrow edge of a civil ring. Only V sets this.
      const [x, y, z] = station.obj.userData.solid.userData.eye || [3.2, -6.9, 2.7]
      wantYaw = -station.obj.rotation.y - Math.atan2(x, -y)
      wantPitch = Math.atan2(z, Math.hypot(x,y))
      wantRange = ((ruinNumber(station.prior) ? 2.8 : 3.49) + 0.69 * portrait) * station.obj.scale.x
    }
    if (!axis && portWorker(station.prior)) {
      // An axial escort shot points away from the harbour for half a run.
      // Use the real port as backdrop, leaving room for the ship's profile.
      // Set only on V, so the player can pan and zoom without resistance.
      const origin = actors.get(station.prior.target)?.obj.position
      if (origin) {
        const at = station.obj.position
        const elevation = Math.atan2(at.y - origin.y, Math.hypot(at.x - origin.x, at.z - origin.z))
        escort = false
        wantYaw = bearing(at, origin) + (.56 - .20 * portrait)
        wantPitch = clamp(elevation + .132, -1.31, 1.31)
        wantRange = Math.max(.29, (2.42 + 1.33 * portrait) * station.obj.scale.x)
      }
    }
    // View the space between the two moving halves broadside. Limit the
    // initial zoom to this contact. The pilot can still drag away freely.
    if (station.obj.userData.solid?.userData.salvage && !axis) {
      const metal = station.obj.userData.solid
      wantYaw = -station.obj.rotation.y - metal.rotation.y + Math.PI - 0.64
      wantPitch = 0.25
      wantRange = station.obj.scale.x * (2.18 + 1.14 * portrait)
    }
    if (station.obj.userData.wreck && !axis) {
      wantYaw = -station.obj.rotation.y + .41
      wantPitch = .295
      wantRange = Math.max(.135, station.obj.scale.x * (2.16 + 1.05 * portrait))
    }
    if (station.kind === 'gate' && !axis) {
      // V frames the installed structure, including the long masts of
      // the inter-region bridge. Manual zoom is unrestricted afterwards.
      const measure = structure(sector, grid, {})
      if (measure?.gate) {
        const aim = gateSight(measure.axis, 0.225)
        wantYaw = aim.yaw
        wantPitch = aim.pitch
        wantRange = Math.max(wantRange, measure.span * 1.37)
      }
    }
    if (watchLane?.mode === 'hoist' || watchLane?.mode === 'arm') {
      wantYaw = watchLane.yaw
      wantPitch = watchLane.pitch
      wantRange = watchLane.range
      return watchLane.mode === 'arm' ? watchLane.title : '天衡太空电梯 · ' + watchLane.title
    }
    if (watchLane?.mode === 'haul') {
      wantYaw = Math.atan2(watchLane.x, -watchLane.z) - 1.17
      wantPitch = clamp(-0.68 * Math.asin(watchLane.y), -0.91, 0.91)
      wantRange = w / h > 1.1 ? 26 : 36
    } else if (watchLane?.mode === 'race') {
      wantYaw = axis.yaw
      wantPitch = 0.876
      wantRange = trackRange(axis, w, h, wantPitch) / scale
    } else if (watchLane?.mode === 'mouth') {
      const aim = gateSight(linkAxis(sector, grid))
      wantYaw = aim.yaw
      wantPitch = aim.pitch
      const body = structure(sector, grid, {})
      watchLane = {
        ...watchLane,
        radius: Math.max(...body.points.map((v) => Math.hypot(...v))),
        near: 3.65 * station.obj.scale.x,
      }
      wantRange = watchLane.near
    } else if (watchLane?.mode === 'berths') {
      const gateShape = structure(sector, grid, {})
      watchLane.radius = Math.max(2.65, ...gateShape.points.map((v) => Math.hypot(...v)))
      wantYaw = watchLane.yaw
      wantPitch = watchLane.pitch || 0
      watchLane.zoom = 1
    } else if (watchLane) {
      wantYaw = watchLane.yaw
      wantPitch = 0.245
      wantRange = small ? 13.7 : Math.max(13.95, (22.65 * h) / w)
    }
  }
  function sight(q) {
    leaveSeat()
    indicate(false)
    localLook = false
    reel.set(false)
    forgetWorld()
    watchLane = null
    delete canvas.dataset.watchLane
    afterglow = null
    manual = true
    follow = ''
    escort = false
    wantYaw = q.yaw
    wantPitch = clamp(-q.latitude + (small ? 0.235 : 0.21), -1.53, 1.53)
  }
  function sightScreen(n) {
    return screenRay(n, cam.matrixWorldInverse.elements, cam.projectionMatrix.elements, w, h)
  }
  function distant(q) {
    projected.set(q.x, q.y, q.z).transformDirection(cam.matrixWorldInverse)
    const back = projected.z >= -0.005
    projected.applyMatrix4(cam.projectionMatrix)
    return {
      x: ((projected.x + 1) * w) / 2,
      y: ((1 - projected.y) * h) / 2,
      back,
      veiled: sky.blocked(q),
    }
  }
  // Reuse the actual sky rotation and the current camera. A distant
  // waypoint is a sight line, never a pickable local mesh. Direction
  // on the back hemisphere must not flip at the projection plane.
  const sightVector = new T.Vector3()
  const flightEye = new T.Vector3()
  function wayProjection(n, local) {
    const axis = sightVector.fromArray(n).applyMatrix3(local)
    const yaw = Math.atan2(axis.x, -axis.z)
    const latitude = Math.atan2(axis.y, Math.hypot(axis.x, axis.z))
    const sight = axis.transformDirection(cam.matrixWorldInverse)
    const dx = sight.x,
      dy = -sight.y,
      cosine = -sight.z
    const back = cosine < 0.0001
    if (!back) sight.applyMatrix4(cam.projectionMatrix)
    return {
      x: back ? w / 2 : ((1 + sight.x) * w) / 2,
      y: back ? h / 2 : ((1 - sight.y) * h) / 2,
      dx,
      dy,
      cosine,
      back,
      yaw,
      latitude,
    }
  }
  let guideLens = null
  function drag(dx, dy) {
    if (seat) return seat.drag(dx, dy)
    dropCamera.release()
    if (canvas.dataset.encounter) {
      engagement.handOver()
      wantYaw = yaw
      wantPitch = pitch
    }
    if (quarry.current() || quayLens || exitLens) {
      releaseExit()
      leaveBerth()
      quarry.close()
      wantYaw = yaw
      wantPitch = pitch
    }
    guideLens?.closeLens()
    reel.set(false)
    if (inside) return yard.drag(dx, dy)
    if (watchLane?.bay) {
      const screenHeight = 2000 * Math.min(watchLane.range, wantRange) * Math.tan(cam.fov * Math.PI / 360)
      return watchLane.bay.pan(dx, dy, screenHeight / Math.max(1, h))
    }
    forgetWorld()
    if (afterglow) reset()
    if (sweep || aimed || onGlass) {
      indicate(false)
      pan.clear()
      onGlass = false
      sweep = null
      wantYaw = yaw
      wantPitch = pitch
    }
    manual = true
    localLook = !follow && !watchLane
    escort = false
    wantYaw -= dx * 0.005
    wantPitch = clamp(wantPitch + dy * 0.005, -1.49, 1.49)
  }
  function zoomBay(factor) {
    if (!watchLane?.bay || !Number.isFinite(factor) || factor <= 0) return
    const next = clamp(wantRange * factor, watchLane.bay.limit, 360)
    watchLane.bay.pullBack(wantRange, next)
    wantRange = next
  }
  function wheel(amount) {
    if (seat) return seat.wheel(amount)
    dropCamera.release()
    if (guideLens?.lensWheel(amount)) return
    if (amount && canvas.dataset.encounter) {
      engagement.handOver()
      manual = localLook = true
      wantYaw = yaw
      wantPitch = pitch
    }
    releaseExit()
    leaveBerth()
    quarry.close()
    reel.set(false)
    if (inside) return yard.wheel(amount)
    forgetWorld()
    if (afterglow) reset()
    if (watchLane?.mode === 'berths') {
      watchLane.zoom = clamp(watchLane.zoom * Math.exp(amount * 0.00175), 0.15, 4)
      return
    }
    if (watchLane?.bay) return zoomBay(Math.exp(amount * 0.00175))
    if (amount && !follow && !watchLane) userZoom = true
    const watched = follow ? actors.get(follow) : null
    const far = watched?.kind === 'habitat' || ruinNumber(watched?.prior) ? Math.max(360, watched.obj.scale.x * 6.2) : 360
    // A followed subject uses kilometres. The pilot's own orbit
    // uses a 164 m reference length, rescaled in the camera pass.
    const close = watchLane?.mode === 'arm' ? Math.min(.135, watchLane.range * .35) :
      watched?.obj.userData.solid?.userData.salvage ? Math.min(.135, .86 * watched.obj.scale.x) :
      watched?.model === capsuleModel ? 1.5 * watched.obj.scale.x :
      !watched && vehicle === capsuleModel ? 1.5 * .164 : .135
    wantRange = clamp(wantRange * Math.exp(amount * 0.00175), close, far)
  }
  // Empty-space steering uses the camera's actual projection, including
  // any off-centre view offset. Map Three's +Y up, -Z north into flight XYZ.
  function bearingAt(x, y) {
    const ray = new T.Raycaster()
    ray.setFromCamera({ x: (2 * x) / w - 1, y: 1 - (2 * y) / h }, cam)
    const d = ray.ray.direction
    return { x: d.x, y: -d.z, z: d.y }
  }
  const eyeMatrix = new T.Matrix4(),
    hullMatrix = new T.Matrix4()
  function reserveShip() {
    if (!ship.visible || !active?.visible) return
    eyeMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    return silhouette(vehicle, hullMatrix.multiplyMatrices(eyeMatrix, active.matrixWorld).elements, w, h, 4, true)
  }
  function reserveTracks(id) {
    eyeMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    const lines = []
    function add(obj, index) {
      if (!obj?.visible) return
      const q = silhouette(index, hullMatrix.multiplyMatrices(eyeMatrix, obj.matrixWorld).elements, w, h)
      if (q) lines.push(q)
    }
    if (ship.visible) add(active, vehicle)
    const actor = actors.get(id)
    if (actor?.obj.visible && actor.model >= 0) add(actor.obj.userData.solid, actor.model)
    return lines
  }
  const endpoint = new T.Vector4()
  function projectLocal(p) {
    // Keep the homogeneous weight. It tells the HUD which side of the
    // screen to point to even when a stop is directly behind the eye.
    const v = endpoint
      .set(p.x, p.z || 0, -p.y, 1)
      .applyMatrix4(cam.matrixWorldInverse)
      .applyMatrix4(cam.projectionMatrix)
    return { x: (v.x + v.w) * w * 0.5, y: (v.w - v.y) * h * 0.5, depth: v.w,
      focal: h * 0.5 * cam.projectionMatrix.elements[5] }
  }
  function pointAlong(axis) {
    // A point at infinity is independent of the zoom distance.
    const v = vec(axis.x, axis.z, -axis.y).multiplyScalar(200).add(cam.position)
    return place({}, v)
  }
  const steeringRay = new T.Raycaster()
  function craftPosition(id) {
    const v = actors.get(id)?.obj.position
    return v && { x: v.x, y: -v.z, z: v.y }
  }
  function groundPick(x, y, plane) {
    steeringRay.setFromCamera({ x: 2*x/w-1, y: 1-2*y/h }, cam)
    const { origin: o, direction: d } = steeringRay.ray
    const base = plane || { x: center.x, y: -center.z, z: center.y }
    return planeHit({ x: o.x - base.x, y: -o.z - base.y, z: o.y - (base.z || 0) }, { x:d.x, y:-d.z, z:d.y })
  }
  function dest(x, y) {
    const ray = new T.Raycaster()
    ray.setFromCamera({ x: (2 * x) / w - 1, y: 1 - (2 * y) / h }, cam)
    const line = ray.ray
    const t = (lastPos.y - line.origin.y) / line.direction.y
    // Clicks above the horizon order a long leg along that bearing.
    // A bridge eye is inside the ship. Do not place a legacy planar
    // order at the intersection of the viewing ray and our own deck.
    const end = line.at(t > (seat ? length : 0) ? Math.min(110, t) : 70, vec())
    return [end.x, -end.z]
  }
  function bridgeHit(x, y, touch) {
    if (seat) return cockpit?.hit(seat, (2 * x) / w - 1, 1 - (2 * y) / h, touch)
  }
  function pick(x, y) {
    if (inside || lastAction === 'cross') return
    const ray = new T.Raycaster()
    ray.setFromCamera({ x: (2 * x) / w - 1, y: 1 - (2 * y) / h }, cam)
    let found
    const hits = []
    for (const [id, { obj }] of actors) {
      // Skip entire deposits when aimed at empty space. Avoid selecting
      // the distant decorative flights in the port's shipping lanes.
      const range = obj.scale.x
      if (ray.ray.distanceSqToPoint(obj.position) > range * range * 1.25) continue
      hits.length = 0
      ray.intersectObject(obj.userData.solid, true, hits)
      if (hits.length && hits[0].distance < ray.far) {
        ray.far = hits[0].distance
        found = id
      }
    }
    return found
  }
  function celestial(x, y) {
    if (inside || !active) return
    const ray = new T.Raycaster()
    ray.setFromCamera({ x: (2 * x) / w - 1, y: 1 - (2 * y) / h }, cam)
    const hit = sky.target(ray.ray.direction)
    if (!hit || hit.id !== sector || hit.way !== grid) return
    // A solid hull or a nearer installation wins over the sky.
    if (
      ship.visible &&
      ray.ray.distanceSqToPoint(ship.position) < length * length &&
      ray.intersectObject(active, true).length
    )
      return
    if (pick(x, y)) return
    return hit
  }
  // The card must clear the pylons as well as the optical disc. Project
  // the same measured support points used to fit the approach. The gate
  // is stationary, so only its projection changes with the view.
  function gateBounds(obj, id, grid, catalog) {
    const points = (obj.userData.gateSupports ??= structure(id, grid, catalog).points)
    const origin = obj.position
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity
    for (const [east, south, up] of points) {
      projected.set(origin.x + east, origin.y + up, origin.z + south).project(cam)
      if (Math.abs(projected.z) > 1) continue
      const x = (1 + projected.x) * w * 0.5,
        y = (1 - projected.y) * h * 0.5
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    return left > right ? null : { left, right, top, bottom }
  }
  function place(point, world) {
    projected.copy(world).project(cam)
    point.x = ((projected.x + 1) * w) / 2
    point.y = ((1 - projected.y) * h) / 2
    point.back = projected.z > 1 || projected.z < -1
    return point
  }
  function release(obj) {
    scene.remove(obj)
    obj.userData.dredge?.release()
    obj.userData.trim?.dispose()
    obj.userData.solid?.userData.release?.()
  }
  function exteriorModel(e, catalog, preview = false) {
    if (!preview && e.kind === 'habitat' && inboundPreview && inboundPreview.id === sector &&
      inboundPreview.way === grid && inboundPreview.key === e.id && inboundPreview.variant === e.variant) {
      const obj = inboundPreview.obj
      inboundPreview = null
      return { obj, fixed: true }
    }
    // Cache rigid geometry by its appearance and slot, not its global ID.
    // Each gate has its own volume. Only the architecture tier varies.
    const a = stars[sector]
    const tier = e.kind === 'gate' ? gateType(a, stars[e.variant - 1]) : 0
    const key =
      e.kind === 'gate'
        ? tier
        : e.kind === 'asteroid'
          ? (moonType(e) ? 'moon' + moonType(e) : depositSeed(e.id)) + ':' + (e.variant || 0)
          : e.kind === 'ferry'
            ? 0
            : e.variant || 0
    const variantKey = e.kind + ':' + key
    const obj =
      e.kind === 'station'
        ? terminal(e, catalog, portDesign(a, grid, e.variant || 0), preview)
        : staticModels.get(variantKey) || buildObject(e, catalog, tier)
    const fixed = ['station', 'gate', 'asteroid', 'landmark', 'ferry', 'beacon', 'siphon','signalNode','silo'].includes(e.kind)
    if (fixed && e.kind !== 'station' && !moonType(e) && !operationModel(e) && !labModel(e)) staticModels.set(variantKey, obj)
    return {
      obj,
      fixed:
        fixed || !!ruinNumber(e) ||
        [
          'habitat',
          'depot',
          'fieldProbe',
          'hole',
          'cloud',
          'rail',
          'archive',
          'quarry',
          'coffer',
          'remnant',
          'flotsam',
          'pylon',
          'billow',
        ].includes(e.kind),
    }
  }
  // The dock interior and the orbital view have different lights and
  // shaders. Build only fixed objects in the *current* grid, one per idle
  // period. Do not enter orbit or register a pickable object until the
  // server has actually released the ship.
  let loadingApron = null
  function leaveApron() {
    if (!loadingApron) return
    loadingApron.cancel?.()
    loadingApron = null
  }
  function primeApron(s) {
    if (loadingApron || document.hidden || s.saver || !s.self?.docked || !s.catalog) return
    const fixed = s.entities.filter((e) => ['station', 'asteroid', 'beacon', 'ferry'].includes(e.kind))
    if (!fixed.some((e) => e.kind === 'station')) return
    const job = (loadingApron = { cancel: null })
    const work = [
      () => {
        sky.preheat(sector, grid)
      },
      () => verniers.prime(vehicle),
      () => outward.prime(),
      () => active,
      () => hullGuide.prime(active, cam, lens.prepare),
    ]
    for (const e of fixed) {
      if (actors.has(e.id)) continue
      work.push(() => {
        const { obj } = exteriorModel(e, s.catalog, true)
        if (e.kind === 'station') {
          preparePlates(upload)
          work.push(() => prepareSun(renderer, obj, w < 900, lens.prepare))
        }
        return obj
      })
    }
    function enqueue(next) {
      if (loadingApron !== job) return
      work.push(next)
      dispatch()
    }
    function upload(texture) {
      enqueue(() => {
        renderer.initTexture(texture)
      })
    }
    const dispatch = () => {
      if (loadingApron !== job || job.cancel || !work.length) return
      if (window.requestIdleCallback) {
        const id = requestIdleCallback(pump, { timeout: 180 })
        job.cancel = () => cancelIdleCallback(id)
      } else {
        const id = setTimeout(pump, 40)
        job.cancel = () => clearTimeout(id)
      }
    }
    const pump = () => {
      if (loadingApron !== job) return
      job.cancel = null
      if (!s.self?.docked || !inside || s.exterior || s.saver || s.tactical || document.hidden)
        return leaveApron()
      const next = work.shift()
      const obj = next()
      if (obj) prepare(obj)
      dispatch()
    }
    dispatch()
  }
  function retireFrame(s, t, id, a) {
    const departing =
      follow === id &&
      !s.saver &&
      !reduced.matches &&
      s.gateWatch.events().some((q) => q.ship === id && !q.quiet && !q.arriving && t - q.at < 0.8)
    const fading =
      follow === id &&
      !first &&
      !s.saver &&
      !reduced.matches &&
      s.foldWatch?.events().find((q) => q.ship === id && !q.arriving && !q.quiet && q.until > t)
    const loss = follow === id && !first && !watchLane && !paired.active() && lossInView(s, id, t, reduced.matches)
    const linger = loss ? lossEnd(loss) - t : fading ? fading.until - t : departing ? 0.87 : liners.leave(s, t, a, first)
    // Retain only the last focus point. The craft already left the
    // grid, so release its mesh and targeting immediately.
    if (follow === id) {
      if (linger) {
        afterglow = {
          position: fading ? vec().fromArray(fading.anchor) : a.obj.position.clone(),
          until: t + linger,
          loss,
          wing: !!fading && paired.wing(),
          rotation: a.obj.rotation.clone(),
          scale: a.obj.scale.clone(),
        }
        escort = false
        follow = ''
      } else reset()
    }
  }
  function entities(s, t, dt, points, spin) {
    if (canvas.dataset.squadron && !actors.get(follow)?.obj.userData.solid.userData.squadronSize)
      delete canvas.dataset.squadron
    if (canvas.dataset.casting && !actors.get(follow)?.obj.userData.solid.userData.cast)
      delete canvas.dataset.casting
    const seen = new Set()
    const survey = !reduced.matches && s.assay?.sweep(t)
    const gates = new Map()
    for (const { e } of points) if (e.kind === 'gate') gates.set(e.id, e)
    const charges = new Map()
    for (const vessel of s.entities) {
      if (vessel.action !== 'jump') continue
      const gate = gates.get(vessel.target)
      if (!gate) continue
      const d = range3(vessel, gate)
      const signal =
        0.31 +
        0.76 * (1 - T.MathUtils.smoothstep(d, 1.7, 13)) +
        0.87 * (1 - T.MathUtils.smoothstep(d, 1, 4.6))
      charges.set(gate.id, Math.max(charges.get(gate.id) || 0, signal))
    }
    for (const p of points) {
      const { e } = p
      let actor = actors.get(e.id)
      if (
        actor &&
        (actor.kind !== e.kind ||
          operationModel(actor.prior)!==operationModel(e) || labModel(actor.prior)!==labModel(e) ||
          actor.model !== vesselID(e) ||
          (['drone', 'depot', 'habitat', 'fieldProbe','bomb','defender'].includes(e.kind) && actor.prior?.variant !== e.variant))
      ) {
        if (actor.kind === 'player' && follow === e.id) retireFrame(s, t, e.id, actor)
        release(actor.obj)
        actors.delete(e.id)
        actor = null
      }
      if (!actor) {
        const { obj, fixed } = exteriorModel(e, s.catalog)
        if (e.kind === 'wreck') obj.userData.solid.userData.salvage?.(obj, s.ruptures)
        // A remote probe also reveals the neighbouring salvage signals in
        // this frame. Their instanced hull and lamp shaders cost more on
        // first use than the observatory's cloud itself.
        if (e.kind === 'breach' || e.kind === 'echo') {
          const body = obj.userData.solid
          if (e.kind === 'breach') body.userData.onLinked = prepare
          const compilation = prepare(body)
          if (compilation) {
            body.visible = false
            const reveal = () => {
              body.visible = true
            }
            compilation.then(reveal, reveal)
          }
        }
        // A cached gate can be reused at the other end of the same link.
        // Always rebuild its rotation from the two signed endpoints.
        if (e.kind === 'gate') mountGate(obj, linkAxis(sector, grid))
        else if (fixed) obj.rotation.y = installedYaw(e, sector, grid)
        if (e.kind === 'station') obj.userData.portOffset = vec(...modelOffset(e, obj.userData.stationDesign))
        registerYard(obj, e, sector, grid)
        const goal = position(vec(), e, fieldAt(stars[sector], grid) != null, obj.userData.stationDesign)
        obj.position.copy(goal)
        actor = {
          obj,
          goal,
          fixed,
          kind: e.kind,
          model: vesselID(e),
          angle: obj.rotation.y,
          prior: e,
          pitch: 0,
        }
        if (actor.model >= 0 || e.kind === 'drone' || obj.userData.wreck) obj.rotation.order = 'YZX'
        const face = (actor.model >= 0 || e.kind === 'drone' || obj.userData.wreck) && faceAngles(e.face)
        if (face) {
          actor.angle = obj.rotation.y = Math.PI / 2 - face.bearing
          actor.pitch = obj.rotation.z = face.pitch
        }
        actors.set(e.id, actor)
        scene.add(obj)
      }
      const { obj, goal, fixed } = actor
      // Pursuit can reveal the far port within four seconds. Warm the
      // shaders after the opening fleet is in place and upload one plate
      // per simulation step before the cruiser banks towards the port.
      if (fixed && !s.saver && (e.kind === 'station' || e.kind === 'ferry') && s.scene?.armada?.tick >= 3) {
        const tick = s.scene.armada.tick
        if (!actor.sheets) {
          actor.sheets = []
          if (e.kind === 'station') preparePlates((map) => actor.sheets.push(map))
          prepare(obj)
        } else if (actor.sheets.length && actor.uploadTick !== tick) {
          renderer.initTexture(actor.sheets.shift())
          actor.uploadTick = tick
        }
      }
      if (fixed && (e.variant === 5349 || e.variant === 5346 || e.variant === 5347) && e.kind === 'habitat') {
        const axis = faceAngles(e.face)
        // Local north is scene -Z. The facility's forward face is model +Z.
        if (axis) obj.rotation.set(-axis.pitch, Math.PI - axis.bearing, 0, 'YXZ')
      }
      const service = liners.steer(s, actor, e, t, first)
      if (!fixed) {
        if (e !== actor.prior) {
          const q = faceAngles(e.face) || attitudeOf(e, actor.prior, Math.PI / 2 - actor.angle)
          actor.angle = Math.PI / 2 - q.bearing
          actor.pitch = q.pitch
          actor.prior = e
        }
        position(goal, e)
        if (actor.model === 16 && e.action === 'mine') {
          const rock = s.entities.find((row) => row.id === e.target)
          if (rock) {
            const q = attitudeOf(rock, e, Math.PI / 2 - actor.angle)
            actor.angle = Math.PI / 2 - q.bearing
            actor.pitch = q.pitch
          }
        }
        if (service) {
          actor.angle = Math.atan2(-service.heading.z, service.heading.x)
          obj.rotation.z = damp(obj.rotation.z, service.pitch, 4.5, dt)
        } else if (actor.model >= 0 || e.kind === 'drone' || obj.userData.wreck)
          obj.rotation.z = damp(obj.rotation.z, actor.pitch, 5, dt)
        goal.y += liftOf(p.plot) - liftOf(e)
        if (((actor.model >= 0 && e.face) || e.kind === 'drone') && !service) {
          actor.bank = damp(
            actor.bank || 0,
            clamp(arc(obj.rotation.y, actor.angle) * 0.44, -0.49, 0.49),
            3.5,
            dt,
          )
          obj.rotation.x = actor.bank + (e.kind === 'player' && s.catalog?.hulls?.[e.class]?.tubes
            ? 0 : 0.16 + 0.024 * Math.sin(t * 0.61))
        }
        obj.rotation.y = turn(obj.rotation.y, actor.angle, dt)
        // Apply the same rendered displacement to the viewing rig as to the
        // watched ship. Damping alone loses fast subjects at close range.
        if (follow === e.id) {
          const bias = paired.wing() ? 0.5 : 1
          pivot.x += (p.plot.x - obj.position.x) * bias
          pivot.y += (goal.y - obj.position.y) * bias
          pivot.z += (-p.plot.y - obj.position.z) * bias
        }
        obj.position.set(p.plot.x, goal.y, -p.plot.y)
        if(e.kind==='bomb'||e.kind==='defender') obj.rotation.set(0,actor.angle,actor.pitch,'YZX')
      }
      const unit = obj.userData.solid
      if (e.kind === 'drone' && unit.userData.squadronSize) {
        // The face carries yaw and pitch. Each fighter banks about its own
        // nose, leaving the whole formation centred on the flight vector.
        obj.rotation.order='YZX'
        obj.rotation.x=0
      }
      if (e.kind === 'player' || e.kind === 'vacant' || isLaunch(e)) unit.userData.setFit(0, e.livery || 0)
      if (e.kind === 'raider' && !e.face) {
        obj.rotation.x = e.variant === 2 ? 0.08 * Math.sin(t * 0.57) : t * (e.variant === 1 ? 0.55 : -0.31)
        obj.rotation.z = 0.061 * Math.cos(t * 0.67)
      }
      if (e.kind === 'warden' && !e.face) {
        obj.rotation.x = 0.08 * Math.sin(t * 0.46)
        obj.rotation.z = 0.079 * Math.sin(t * 0.33)
      }
      // Engine brightness follows thrust. A drifting ship may be travelling
      // quickly with the engines off, or burning hard while still reversing.
      const visual = !service && e.wake?.[3]
      const pulse = !!(visual & 32768)
      let power
      if (e.wake && !service) {
        if (actor.light !== visual) {
          actor.light = visual
          actor.exhaust = exhaustVector(visual)
        }
        power = Math.min(1, Math.hypot(...actor.exhaust))
      }
      if (actor.model >= 0 && s.features?.wakes) {
        const close = actor.inFocus || e.id === follow || (e.distance < 3 && !s.saver)
        const explicit = !!e.wake && !service
        // Hull detail changes replace all children of the art root. Mount on
        // the stable frame, keeping exactly the same calibration as the skin.
        if (close && explicit && !obj.userData.trim) obj.userData.trim = trimJets(obj, obj, unit.scale.x)
        if (obj.userData.trim) {
          const main = obj.userData.trim.step(
            actor.model,
            explicit ? actor.exhaust : null,
            power || 0,
            t,
            dt,
            pulse,
            !!close,
            reduced.matches,
          )
          if (close && explicit) power = main
        }
      }
      if (e.kind === 'player') siegeAppearance(unit, s.scene?.fields, e.id, reduced.matches || s.saver)
      if (unit.userData.ion) unit.userData.ion(s.self?.crystal, s.now(), reduced.matches || s.saver)
      unit.userData.read?.(e, reduced.matches || s.saver, e.id === follow)
      unit.userData.haul?.(s.self?.selene, s.now(), t, reduced.matches || s.saver)
      obj.userData.animate(
        e.kind === 'asteroid' ? spin : t,
        service?.power ??
          power ??
          (e.kind === 'gate'
            ? charges.get(e.id) || 0
            : fixed
              ? s.self?.target === e.id
                ? 1
                : 0
              : e.action === 'idle'
                ? 0
                : Math.min(1, (e.driveSpeed || 0) / 1800)),
        pulse ? 1 : 0,
      )
      if(e.id===follow && unit.userData.squadronSize) {
        const count=String(unit.userData.squadronSize())
        if(canvas.dataset.squadron!==count)canvas.dataset.squadron=count
      }
      if (e.id === follow && unit.userData.cast && String(unit.userData.cast) !== canvas.dataset.casting)
        canvas.dataset.casting = String(unit.userData.cast)
      if (survey && e.kind === 'asteroid') obj.userData.solid.userData.survey?.(survey, e.hp / e.maxHp)
      seen.add(e.id)
    }
    for (const e of s.entities) {
      if (e.kind !== 'trader' || e.variant !== 2) continue
      actors
        .get(e.id)
        ?.obj.userData.dredge?.update(
          t,
          e,
          actors.get(e.target)?.obj,
          follow === e.id || e.distance < 8,
          reduced.matches || s.saver,
        )
    }
    for (const [id, a] of actors)
      if (!seen.has(id)) {
        retireFrame(s, t, id, a)
        if (!breakup.coast(a, t, release)) release(a.obj)
        actors.delete(id)
      }
  }
  function draw(s, t, dt, points, rendered) {
    const flagReport = seat?.guest && flagContact(s, seat.guest)
    if (seat && (!atHelm(s) || (seat.guest && !flagReport))) leaveSeat()
    const me = s.me || { x: 0, y: 0 }
    const plate = s.soundings?.plan(rendered, w, h)
    rule.publish(plate)
    const m = s.self || {}
    const id = s.scene?.sector.id ?? 0
    const orbit = s.scene?.sector.orbit || 0
    const portId = orbit ? 'o' + orbit + '-port' : 'port'
    const passage = reduced.matches ? null : activePassage(s, t)
    const unfolding = sector === id && orbit !== grid && lastAction === 'cross'
    if (m.action !== 'cross' || sector !== id || orbit !== grid) {
      flightRig.release()
      if (inboundPreview && !(id === inboundPreview.id && orbit === inboundPreview.way)) releasePreview()
      armada.clear()
    }
    if (sector !== id || orbit !== grid) {
      leaveApron()
      scatter.reset()
      projection.unbind()
      echoes.clear()
      glass.clear()
      signals.clear()
      fieldLines.clear()
      axisGlow.clear()
      grid = orbit
      delete canvas.dataset.terminal
      canvas.dataset.orbit = grid
      if (field) {
        scene.remove(field)
        field = null
      }
      const material = fieldAt(stars[id], grid)
      if (material != null) {
        const key = 'mineral-' + material
        if (!fields.has(key)) fields.set(key, mineralWake(material))
        field = fields.get(key)
        field.userData.align(stars[id], grid, s.entities)
        scene.add(field)
      } else if (grid === 2 || grid === 3) {
        if (!fields.has(grid)) fields.set(grid, debrisField(grid === 2))
        field = fields.get(grid)
        scene.add(field)
      }
      if (sector !== -1)
        flash = reduced.matches ? 0 : unfolding ? (track?.b ? 0.038 : 0.18) : passage ? 0.28 : 0.85
      const limit = track?.b
      const fitOnResize = limit?.composed || (limit?.gate && limit.gap < 9.6)
      const arrived = unfolding && track?.to === orbit && fitOnResize ? track : null
      track = null
      sector = id
      reset()
      berthFrame = arrived
      gateCoast = false
      assaultFrame = false
      waitingHarbor = reachKind(grid) === 20 || reachKind(grid) === 12 ? t + 4 : 0
      first = true
      for (const { obj } of actors.values()) release(obj)
      actors.clear()
    }
    drawShoals(s, t, id, orbit, plate || m.docked || m.action === 'cross', reduced.matches, s.saver)
    if (m.docked) breakup.clear()
    else if (s.ruptures?.length) breakup.snapshot(s, actors, ship, vehicle, reduced.matches || s.saver)
    board(shipModel(m.class || 0), s.catalog)
    if (m.docked && !s.exterior) {
      clearSkin(active)
      if (canvas.dataset.lightBend) delete canvas.dataset.lightBend
      releaseExit()
      outward.clear()
      leaveBerth()
      leading.clear()
      siteSignals.clear()
      if (canvas.dataset.operationFocus) delete canvas.dataset.operationFocus
      if (canvas.dataset.rift) delete canvas.dataset.rift
      reel.release()
      echoes.clear()
      signals.clear()
      yard ??= drydock(lens, sky.texture, sky.stellarChart, relief, canvas)
      shore.clear()
      raysEW.clear()
      hullDamage.clear(ship)
      const probe = yard.draw(s, t, dt, w, h, active, m.class || 0)
      readQuality(s,t,active,'pilot')
      inside = true
      primeApron(s)
      return { inside: true, probe }
    }
    if (inside) {
      leaveApron()
      yard.exit()
      ship.add(active)
      active.position.set(0, 0, 0)
      active.rotation.set(0, 0, 0)
      active.scale.setScalar(1)
      inside = false
      reset()
      first = true
      flash = m.action === 'castoff' ? 0 : 0.67
    }
    if (field) {
      field.visible = m.action !== 'cross'
      if (field.visible) field.userData.animate(t, s.saver, h)
    }
    liners.update(t, first || s.saver || m.action === 'cross')
    drawWake(s, t, first || s.saver || m.docked || m.action === 'cross' || plate || reduced.matches)
    // The radial altimeter and the local gate/port use one inertial frame.
    // Return to the saved camera preference when the section closes.
    const instrument = s.trueSky || !!s.finder?.active() || !!s.vertical?.radial()
    const baseFov = small ? 65 + (instrument || watchLane ? 0 : portrait * 16) : 51
    const oreTime = mineralTime(s, t)
    if (m.action !== 'cross') entities(s, t, dt, points, oreTime)
    for (const a of actors.values()) a.obj.visible = m.action !== 'cross'
    warningDisk.userData.update(
      s.scene?.rift,
      s.me,
      t,
      reduced.matches || s.saver,
      !!m.sectorScan || !!s.nearArray || m.action === 'breach',
    )
    const action = m.action
    const crossing = action === 'cross',
      spool = action === 'spool'
    if (spool || crossing || action === 'standby') {
      const to = Number(m.target?.split('-')[1])
      preloadLandmark(to)
      sky.preheat(sector, to)
    } else if (action === 'jump') {
      const gate = s.entities.find((e) => e.id === m.target && e.kind === 'gate')?.variant
      if (gate) sky.preheat(gate - 1, gateWay(gate - 1, sector))
    }
    const jumping = action === 'slip' || crossing
    const aiming = action === 'align' || spool
    const busy = jumping || aiming
    const target = actors.get(m.target)?.obj
    const align = spool && action !== lastAction
    const parked = action === 'idle' && lastAction === 'move'
    const docking = action === 'dock' && !!m.helm?.berth
    const casting = action === 'castoff' && m.helm?.departure
    const localOrder =
      !!casting ||
      docking ||
      ['approach', 'orbit', 'hold', 'mine', 'attack', 'move', 'cruise'].includes(action)
    if (!docking) {
      if (quayLens && !manual && !userZoom) wantRange = 0.385
      leaveBerth()
      leading.clear()
    }
    const coasting = action === 'idle' && glidingView
    let frameShoulder = 0,
      frameSlide = 0
    if (action !== lastAction) {
      sweep = null
      if (busy || action === 'jump' || (action === 'dock' && !docking) || m.docked) reset()
      else if (localOrder && !localLook && !aimed &&
          !(action === 'attack' && follow && [m.target, m.fire, m.sensors?.fire].includes(follow))) {
        // An order in the same volume need not replace the pilot's chosen
        // lens. A detached inspection still returns to the piloted ship.
        if (follow || manual || afterglow || paired.active() || watchLane) reset()
        else {
          berthFrame = null
          if (!userZoom) wantRange = 0.385
        }
      }
      if (localOrder) glidingView = true
      else if (action !== 'idle') glidingView = false
      if (m.docked) wantRange = 0.68
      if (lastAction === 'docked' && !m.docked) wantRange = 0.385
      if (lastAction === 'slip') flash = 0.52
      if (casting) {
        exitLens = 1
        first = true
        flash = 0
      }
      lastAction = action
    }
    if (requestedWorld) {
      const req = requestedWorld
      requestedWorld = null
      if (
        req.id === sector &&
        req.way === grid &&
        actors.has(req.key) &&
        !busy &&
        !plate &&
        action !== 'jump'
      ) {
        const saved = follow ? null : { yaw: wantYaw, pitch: wantPitch, range: wantRange, manual }
        reset()
        follow = req.key
        manual = true
        const peer = s.entities.find((e) => e.id === req.key)
        const ok =
          vesselID(peer) >= 0
            ? !m.docked && !peer.docked && paired.enterWing(sector, grid, s.catalog, me, peer)
            : paired.enter(sector, grid, s.catalog)
        if (ok) returnView = saved
        else reset()
      }
    }
    const wing = paired.wing() && s.entities.find((e) => e.id === follow)
    const departingWing = paired.wing() && afterglow?.wing
    if (
      paired.active() &&
      (busy ||
        plate ||
        (m.docked && paired.wing()) ||
        (!departingWing && (!actors.has(follow) || (paired.wing() && (!wing || wing.docked)))))
    )
      reset()
    const destination = crossing || spool ? Number(m.target?.split('-')[1]) : grid
    const pace = m.wing?.pace ?? m.class
    const spec = crossing && wayAt(stars[sector], destination) ? leg(sector, grid, destination, pace, m.inbound) : null
    const duration = spec ? spec.time - 2.6 : 0
    const phase = phaseOf(crossing ? m.phase || 0 : null, duration, t)
    const closePath = (spool || crossing) && m.inbound?.metres > 0
      ? pilotTrack(s, grid, destination)
      : null
    let transfer =
      (spool || crossing) && wayAt(stars[id], destination)
        ? crossing
          ? transferAt(id, grid, destination, m.wing?.pace ?? m.class, phase, closePath, m.inbound)
          : aimAt(id, grid, destination, null, closePath)
        : null
    if (!transfer) track = null
    else if (
      !track ||
      track.id !== id ||
      track.from !== grid ||
      track.to !== destination ||
      // Alignment advances the hull on every tick. Freeze the departure
      // offset only when the server commits the actual fold.
      track.origin?.x !== me.x ||
      track.origin?.y !== me.y ||
      track.origin?.z !== me.z ||
      ((track.fix || m.fix) && !sameFix(track.fix, m.fix)) ||
      track.drop?.x !== m.drop?.x ||
      track.drop?.y !== m.drop?.y ||
      track.drop?.z !== m.drop?.z ||
      track.side !== (m.lane || 0) ||
      track.km !== (m.orbitKm || 0)
    ) {
      const axis = aimAt(id, grid, destination, null, closePath)
      track = makeTrack(
        s,
        id,
        grid,
        destination,
        direct(id, grid, false, axis).course,
        direct(id, destination, false, axis).course,
      )
      // Resolve the actual celestial host once for either pair of
      // facilities. A sibling moon station does not orbit the planet.
      if (track) {
        track.origin = { x: me.x, y: me.y, z: me.z }
        track.localPair = sharedOrbit(stars[id], grid, destination)
      }
    }
    if (crossing && track?.b?.citadel) previewCitadel(id, destination, track.b.hub, s.catalog)
    if (crossing && track && !closePath) transfer = locateTransfer(transfer, track.path)
    const shot = track?.frame(transfer, phase)
    const frame = direct(id, grid, instrument, transfer, destination, phase)
    frame.catalog = s.catalog
    frame.cloudDetail = s.saver ? 0 : w < 900 ? 0.45 : 1
    // The lane governs the exterior dolly, hull and shear field only.
    // The navigator and telescope keep the heliocentric direction.
    if (shot && !instrument && !reduced.matches)
      frame.flow = { ...frame.course, n: shot.n, yaw: shot.yaw, pitch: shot.pitch }
    if (!crossing && s.skySensor) frame.field = s.skySensor.visual(id, grid)
    const battle = s.scene?.armada
    const dustCentre = battle?.centre || (field?.visible ? beltCentre : null)
    frame.eclipseLighting =
      !!dustCentre && !!frame.field && frame.field.light.spectral !== 5 &&
      !instrument && !jumping && !plate && !inside && !m.docked &&
      w >= 900 && !s.saver && !reduced.matches &&
      renderer.extensions.has('EXT_color_buffer_float')
    if (crossing && spec && track?.path && !plate && !instrument && !s.saver && !reduced.matches) {
      if (!track.shadows || track.pace !== pace) {
        track.shadows = trackPasses(track.path, spec)
        track.pace = pace
      }
      frame.shade = passageLight(track.shadows, transfer.elapsed)
    }
    if (frame.shade) {
      const mark = id + '/' + frame.shade.way + '/' + (frame.shade.inside ? 'in' : 'edge')
      if (canvas.dataset.passBody !== mark) canvas.dataset.passBody = mark
    } else if (canvas.dataset.passBody) delete canvas.dataset.passBody
    const course = frame.flow || frame.course
    const drive =
      crossing && shot ? shot.power : jumping ? Math.sqrt(Math.max(0, Math.sin((m.phase || 0) * Math.PI))) : 0
    curve = crossing && shot ? drive : damp(curve, drive, 8, dt)
    flash = damp(flash, 0, 4.5, dt)
    throttle = damp(throttle, jumping ? 1 : driveLoad(s), action === 'idle' ? 9 : 5.5, dt)
    if (
      (first || (parked && !glidingView)) &&
      !berthFrame &&
      !manual &&
      !instrument &&
      !m.docked &&
      (Math.abs(liftOf(me)) > 0.05 || s.scene?.reception?.[s.id] ||
        (length >= .875 && s.entities.some(e=>e.kind==='station' && e.distance <= 1.7))) &&
      action === 'idle'
    ) {
      berthFrame = localFrame(s, sector, grid)
    }
    if (first) {
      center.set(me.x, liftOf(me), -me.y)
      coursePitch = 0
      lastPos.copy(center)
      lastMe = me
      const foreground =
        !manual &&
        !userZoom &&
        !instrument &&
        s.entities.find(
          (e) =>
            ['hole', 'rail', 'archive', 'quarry', 'cloud', 'habitat'].includes(e.kind) && actors.has(e.id),
        )
      const receiving =
        !manual && s.entities.find((e) => e.kind === 'gate' && Math.abs(range3(me, e) - 12) < 0.024)
      // A resumed client has no approach track. Keep an equivalent
      // lens so that rotating the device still respects the fitted view.
      const nearGate = !manual && s.entities.find((e) => e.kind === 'gate' && e.distance < 9.6)
      if (!berthFrame && nearGate) berthFrame = localFrame(s, sector, grid, false)
      if (berthFrame) {
        const pose = berthFrame.pose({
          hull: vehicle,
          ratio: (length / 0.164) * scale,
          w,
          h,
          cx,
          cy,
          fov: baseFov,
        })
        wantYaw = pose.yaw
        wantPitch = pose.pitch
        wantRange = pose.range
        frameShoulder = pose.shoulder || 0
        frameSlide = (pose.slide || 0) * h
      } else if (foreground) {
        foregroundView(foreground)
      } else if (receiving) {
        const offset = actors.get(receiving.id).obj.position
        const grade = Math.atan2(center.y - offset.y, Math.hypot(offset.x - center.x, offset.z - center.z))
        wantYaw = bearing(center, offset) + 0.309 - 0.13 * portrait
        wantPitch = clamp(grade + 0.167, -1.29, 1.32)
        wantRange = 0.366
      } else if (actors.has(portId) && !manual && !userZoom && !instrument) {
        const port=actors.get(portId)
        if (sector !== 0 || grid !== 0 || Math.hypot(me.x,me.y)>2)
          wantYaw = bearing(center, port.obj.position) + 0.29 - 0.215 * portrait
        if (port.kind==='station' && !m.docked && !unfolding && action==='idle') {
          const pose=quayPose(port.obj.userData.stationDesign,center,portSight(port.obj),port.obj.userData.portOffset,baseFov,portrait)
          if(pose) {
            wantYaw=pose.yaw
            wantPitch=pose.pitch
          }
        }
      }
      if (!unfolding) {
        yaw = wantYaw
        heading = passage && receiving ? bearing(actors.get(receiving.id).obj.position, center) : yaw + 0.88
      }
    }
    // The server can send facilities one second after a restored pilot.
    // Arm the framing once per volume and yield it to any deliberate look.
    if (waitingHarbor) {
      const foreground = s.entities.find((e) => e.kind === 'habitat' && actors.has(e.id))
      if (manual || userZoom || follow || instrument || glidingView || aimed || plate || t > waitingHarbor)
        waitingHarbor = 0
      else if (foreground) {
        waitingHarbor = 0
        if (!first && !berthFrame) {
          foregroundView(foreground, true)
          if (reduced.matches) {
            yaw = wantYaw
            pitch = wantPitch
          }
        }
      }
    }
    if (me !== lastMe) {
      aim.set(me.x, liftOf(me), -me.y)
      const attitude = faceAngles(me.face) || attitudeOf(me, lastMe, heading)
      heading = attitude.bearing
      coursePitch = attitude.pitch
      if (aim.distanceTo(lastPos) > 12 && !jumping) center.copy(aim)
      lastPos.copy(aim)
      lastMe = me
    }
    lastCenter.copy(center)
    const exiting = action === 'jump' && target
    const gateDistance = exiting
      ? Math.max(
          0,
          Math.hypot(
            rendered.x - target.position.x,
            rendered.y + target.position.z,
            liftOf(rendered) - target.position.y,
          ) -
            (s.entities.find((e) => e.id === m.target)?.rimM || 0) / 1000,
        )
      : 0
    const commanded = !crossing && faceAngles(me.face)
    let incline = commanded ? commanded.pitch : coursePitch
    if (
      !commanded &&
      (action === 'align' || (target && (action === 'mine' || (action === 'attack' && !m.speed))))
    ) {
      const q = s.entities.find((e) => e.id === m.target)
      if (q) incline = attitudeOf(q, me, heading).pitch
    }
    const tilt = clamp(incline, -Math.PI / 2, Math.PI / 2)
    elevation = first ? tilt : damp(elevation, tilt, 9, dt)
    center.set(rendered.x, liftOf(rendered), -rendered.y)
    // Keep the dolly relative to the moving hull even during rapid
    // acceleration. Only the switch of subject should lag the camera.
    if (afterglow && (t >= afterglow.until || s.saver)) reset()
    if (afterglow?.loss) {
      const loss = afterglow.loss
      if (lossInView(s, loss.victim, t, reduced.matches) !== loss) reset()
      else lossPosition(afterglow.position, loss)
    }
    if (!follow && !afterglow) pivot.add(aim.subVectors(center, lastCenter))
    else if (paired.wing()) pivot.addScaledVector(aim.subVectors(center, lastCenter), 0.5)
    // Changes of the cinematic frame must not bend the trajectory or
    // throw the ship off the vanishing point. Apply the common rotation
    // to the camera and hull before the ordinary movement damping.
    if (crossing && priorCourse && course && !manual) {
      const spin = arc(priorCourse.yaw, course.yaw)
      const rise = course.pitch - priorCourse.pitch
      yaw += spin
      pitch -= rise
      ship.rotation.y -= spin
      climbAngle += rise
    }
    // While spooling, compose the shot using the local exit tangent.
    // Steering still comes from the scene, even on an early launch.
    const outbound = spool && shot && !instrument && !reduced.matches ? shot : course
    priorCourse = outbound
    if (spool || crossing) {
      heading = outbound?.yaw ?? home
      if (!manual) {
        wantYaw = heading
        wantPitch = clamp(0.103 - (outbound?.pitch || 0), -1.53, 1.53)
        if (shot && !instrument && !reduced.matches) {
          if (shot.departing && shot.site) {
            const [x, y, z] = shot.site.delta
            const toward = Math.atan2(x, -z)
            const show = 1 - T.MathUtils.smootherstep(phase, 0, 0.22)
            const offset = arc(heading, toward)
            wantYaw += 0.58 * offset * show
            wantPitch += (0.175 - Math.atan2(y, Math.hypot(x, z)) - wantPitch) * 0.63 * show
          } else if (!shot.departing && shot.site) {
            const pose = track.pose({
              hull: vehicle,
              ratio: (length / 0.164) * scale,
              w,
              h,
              cx,
              cy,
              fov: baseFov,
            })
            const show = shot.site.citadel
              ? 1 - T.MathUtils.smootherstep(Math.log1p(shot.distance), Math.log(55), Math.log(1700))
              : T.MathUtils.smootherstep(phase, 0.63, 0.97)
            wantYaw +=
              arc(wantYaw, pose.yaw - (shot.site.gate || shot.site.composed ? 0 : 0.215 * portrait)) * show
            wantPitch += (pose.pitch - wantPitch) * show
            wantRange = 0.385 + (pose.range - 0.385) * show
            frameShoulder = (pose.shoulder || 0) * show
            frameSlide = (pose.slide || 0) * h * show
          }
        }
      }
    } else if (aiming) {
      const course = s.entities.find((e) => e.id === m.target)
      if (course) heading = attitudeOf(course, me, heading).bearing
    } else if (target && (action === 'mine' || (action === 'attack' && m.speed === 0)))
      heading = bearing(center, target.position)
    if (commanded) heading = commanded.bearing
    const hull = Math.PI / 2 - heading
    const rise = commanded ? tilt : (course?.pitch ?? elevation)
    const steeringHere = !first && !crossing && !jumping && !!m.helm && (m.helm.percent || action === 'idle')
    const turnPose = steeringHere
      ? steering.step(ship.rotation.y, climbAngle, hull, rise, s.brief?.stats?.drive, m.boost > 0, dt)
      : null
    if (!turnPose) steering.reset()
    bank = damp(
      bank,
      turnPose ? turnPose.bank : clamp(arc(ship.rotation.y, hull) * 0.44, -0.49, 0.49),
      3.5,
      dt,
    )
    ship.visible = true
    ship.position.copy(center)
    if (!reduced.matches && !s.quay?.active()) ship.position.y += 0.001 * Math.sin(t * 0.82)
    ship.rotation.y = turnPose
      ? turnPose.yaw
      : first && !unfolding
        ? hull
        : turn(ship.rotation.y, hull, dt * (commanded ? 1 : 0.82))
    // Keep the flight deck level at rest, in the same axes as its launch locks.
    const carrier = s.catalog?.hulls?.[m.class]?.tubes
    ship.rotation.x = bank + (carrier ? 0 : 0.16 + 0.024 * Math.sin(t * 0.61))
    climbAngle = turnPose
      ? turnPose.pitch
      : first && !unfolding
        ? rise
        : damp(climbAngle, rise, commanded ? 5 : course ? 3.77 : 4.51, dt)
    ship.rotation.z = climbAngle + (commanded || crossing ? 0 : 0.015 + 0.012 * Math.sin(t * 0.7))
    active.userData.setFit(vehicle === 214 ? 0 : m.fit || 0, s.me?.livery || 0)
    const order = !jumping && m.helm?.percent ? m.helm.command || [0, 0, 0] : null
    const main = verniers.step(vehicle, order, throttle, t, dt, m.boost > 0, !inside, reduced.matches)
    overdrive = damp(overdrive, m.boost > 0 && !jumping ? main : 0, 6, dt)
    siegeAppearance(active, s.scene?.fields, s.id, reduced.matches || s.saver)
    active.userData.animate(t, main, overdrive, carrier ? localDeck(s) : null, s.id)
    coverSkin(active, !!m.optics?.device, t, reduced.matches)
    const shell = active.userData.shimmer
    if (shell && shell.pieces.some((x) => x.obj.material === shell.paint)) {
      if (canvas.dataset.lightBend !== 'active') canvas.dataset.lightBend = 'active'
    } else if (canvas.dataset.lightBend) delete canvas.dataset.lightBend
    if (watchLane?.mode === 'race' && (!lineState(s) || m.action === 'spool')) reset()
    const watched = actors.get(follow)?.obj ?? afterglow
    const siteFocus = watched && !afterglow && s.scene?.rift?.objective && actors.has(follow) ? follow : ''
    if (siteFocus) {
      if (canvas.dataset.operationFocus!==siteFocus) canvas.dataset.operationFocus=siteFocus
    } else if (canvas.dataset.operationFocus) delete canvas.dataset.operationFocus
    if (action === 'standby' || (watched && actors.get(follow)?.prior.action === 'standby')) {
      const bow = (o) => [Math.PI / 2 - o.rotation.y, o.rotation.z].map((v) => v.toFixed(5))
      const on = [...bow(ship), ...(watched && !afterglow ? bow(watched) : [])].join(' ')
      if (canvas.dataset.bearings !== on) canvas.dataset.bearings = on
    } else if (canvas.dataset.bearings) delete canvas.dataset.bearings
    if (escort && watched) {
      if(watched.userData.solid?.userData.squadronSize) {
        // A formation seen edge-on hides almost every wingman. Frame
        // its local deck from above and release when the pilot drags.
        flightEye.set(-.39,.82,.48).applyQuaternion(watched.quaternion)
        wantYaw=Math.atan2(-flightEye.x,flightEye.z)
        wantPitch=clamp(Math.atan2(flightEye.y,Math.hypot(flightEye.x,flightEye.z)),-1.4,1.4)
      } else wantYaw = 0.68 - watched.rotation.y
    }
    if (!manual) {
      if (m.docked && actors.has(portId)) {
        wantYaw = bearing(center, actors.get(portId).obj.position) + 0.27
        wantPitch = 0.22
      } else if (target) {
        const flat = Math.hypot(target.position.x - center.x, target.position.z - center.z)
        const desired = busy || flat < 0.001 ? heading : bearing(center, target.position)
        const height = Math.atan2(target.position.y - center.y, flat)
        const extent = me.z || coursePitch || Math.abs(center.y) > 1.28 ? 1.468 : 0.48
        const capture = exiting ? 1 - T.MathUtils.smoothstep(gateDistance, 1, 10) : 0
        wantYaw = desired + (busy ? 0 : action === 'orbit' ? -0.35 : 0.23 * (1 - 0.89 * capture))
        wantPitch = busy
          ? clamp(0.092 - elevation, -extent, extent)
          : clamp(0.19 - height - 0.052 * capture, -extent, extent)
        if (action === 'mine' && !busy && !aimed && !watched && !reduced.matches && !userZoom) {
          const work = 1 - T.MathUtils.smootherstep(Math.hypot(flat, target.position.y - center.y), 1.9, 7.5)
          const room = T.MathUtils.smoothstep(w / h, 1.17, 1.76)
          const pan = work * (1 - T.MathUtils.smoothstep(Math.abs(height), 0.85, 1.42))
          wantYaw += (-0.57 - 0.2 * room) * pan
          frameSlide = -(0.07 + 0.151 * room) * pan * h
        }
      } else if (m.speed > 0 && !course && !coasting) {
        wantYaw = (turnPose ? Math.PI / 2 - turnPose.yaw : heading) - 0.27
        if (coursePitch) wantPitch = clamp(0.19 - elevation * 0.51, -0.87, 0.96)
        else if (Math.abs(wantPitch) > 0.48) wantPitch = 0.187
      }
    }
    // Follow the subject from the pilot's own dolly. Elevation can
    // pass through either pole. Flatten the yaw response close to
    // alignment instead of rolling the horizon by half a turn.
    const levelTarget = !manual && !watched && !spool && !crossing && actors.get(s.vertical?.aim())?.obj
    const tracking =
      !manual && !watched && !spool && !crossing && s.vertical?.planet()
        ? frame.field?.byKey.get(frame.field.home)
        : null
    if (tracking) {
      // A vessel changes its direction to the centre even under regular
      // thrust at low orbit. Use the position from this server sample.
      wantYaw = tracking.yaw
      wantPitch = clamp(-tracking.pitch + (small ? 0.235 : 0.21), -1.53, 1.53)
      if (canvas.dataset.nadir !== tracking.key) canvas.dataset.nadir = tracking.key
    } else if (canvas.dataset.nadir) delete canvas.dataset.nadir
    let overhead = 0
    if (levelTarget) {
      const delta = aim.subVectors(levelTarget.position, center)
      const span = Math.hypot(delta.x, delta.z)
      const incidence = Math.atan2(delta.y, span)
      const rate = T.MathUtils.smoothstep(span, 0.06, 0.95)
      const toward = bearing(center, levelTarget.position)
      wantYaw = yaw + rate * arc(yaw, toward + 0.205)
      const pole = T.MathUtils.smoothstep(Math.abs(incidence), 0.48, 1.54)
      overhead = incidence < 0 ? pole : 0
      // Keep the hull and facility on different thirds at the poles.
      // Moving the principal point avoids a barrel roll over the target.
      wantPitch = clamp(0.18 - incidence - 0.44 * overhead, -1.21, 1.21)
      canvas.dataset.sectionView = s.vertical.aim()
    } else if (canvas.dataset.sectionView) delete canvas.dataset.sectionView
    elevationZoom = first ? 0 : damp(elevationZoom, levelTarget ? 1 : 0, 4, dt)
    aim.copy(watched ? watched.position : center)
    let inbound
    if (watchLane?.mode === 'berths' && watched && !crossing && !plate) {
      const gate = s.entities.find((e) => e.id === follow && e.kind === 'gate')
      if (gate) {
        const bars = s.gateWatch.open() && !document.body.classList.contains('cinema')
        const bounds = bars
          ? s.gateWatch.opening(w, h, t, true)
          : { left: w * 0.06, right: w * 0.94, top: h * 0.105, bottom: h * 0.81 }
        const screen = { ...bounds, focal: (h * 0.5) / Math.tan((baseFov * Math.PI) / 360) }
        const angle = { yaw: wantYaw, pitch: wantPitch }
        const chosen = s.gateWatch.berths.focus()
        const field = s.gateWatch.berths.measure(gate)
        const subject =
          chosen && field.items.some((q) => q.e.id === chosen)
            ? chosen === s.id
              ? active
              : actors.get(chosen)?.obj.userData.solid
            : null
        const span = s.gateWatch.berths.ruler()
        const framed = span
          ? receiverLens(field, screen, angle, chosen, watchLane.radius)
          : profileLens(subject, screen, angle) || receiverLens(field, screen, angle, chosen)
        aim.set(framed.x, framed.y, framed.z)
        inbound = {
          ...framed,
          span,
          gate,
          range: watchDistance(framed, watchLane.zoom),
          yaw: wantYaw,
          pitch: wantPitch,
        }
      }
    } else if ((watchLane?.mode === 'hoist' || watchLane?.mode === 'arm') && watched) {
      aim.add(watchLane.offset)
      // The same damped motion moves the pivot and the eye. The near
      // stop is out on the clear side of the opening, above the sill.
      watchLane.bay?.frame(aim, wantRange)
    } else if (watchLane?.mode === 'race' && watched) {
      aim.set(watchLane.x, 0, watchLane.z)
    } else if (watchLane?.mode === 'haul' && watched) {
      aim.x += 9.4 * watchLane.x
      aim.y += 9.4 * watchLane.y + 3.1
      aim.z += 9.4 * watchLane.z
    } else if (watchLane && watched && watchLane.mode !== 'mouth') {
      aim.x += 4.57 * watchLane.x
      aim.z += 4.57 * watchLane.z
      aim.y += 4.57 * (watchLane.y || 0) - 0.48
    }
    const scope =
      watchLane?.mode === 'mouth' && s.gateWatch.open() && !document.body.classList.contains('cinema')
        ? s.gateWatch.opening(w, h, t)
        : null
    let lensScale = (watched ? 1 : length / 0.164) * scale
    if (scope) {
      // The visible opening has to clear the shelf and the ship HUD.
      // Bound a sphere around the gate, including the tips of the masts.
      const focal = (0.5 * h) / Math.tan((baseFov * Math.PI) / 360)
      lensScale = Math.max(
        lensScale,
        (watchLane.radius * Math.hypot(1, focal / scope.clear)) / watchLane.near,
      )
    }
    // Preserve the fitted approach on handover and at a new aspect
    // ratio. Never move the camera back once a pilot has taken control.
    if (berthFrame && (action !== 'idle' || manual || userZoom || watched || instrument || levelTarget || aimed))
      berthFrame = null
    // The arrival lens is fitted at the planned drop. When the last
    // metres of unpowered travel are over, refit once from the same hull
    // position a reconnect would use. Camera controls always take priority.
    if (berthFrame && gateCoast && !m.speed && s.me) {
      const near = s.entities.some((e) => e.kind === 'gate' && e.distance < 9.6)
      if (near && Math.abs(liftOf(me)) <= 0.05 && !s.scene?.reception?.[s.id])
        berthFrame = localFrame(s, sector, grid, false) || berthFrame
    }
    gateCoast = !!(berthFrame && m.speed && action === 'idle')
    if (berthFrame && !first) {
      const pose = berthFrame.pose({ hull: vehicle, ratio: lensScale, w, h, cx, cy, fov: baseFov })
      wantYaw = pose.yaw
      wantPitch = pose.pitch
      wantRange = pose.range
      frameShoulder = pose.shoulder || 0
      frameSlide = (pose.slide || 0) * h
    }
    let double
    if (paired.wing() && watched && (wing || departingWing)) {
      const here = ship.position,
        other = watched.position
      double = {
        delta: [other.x - here.x, other.y - here.y, other.z - here.z],
        first: length,
        second: watched.scale.x,
        range: wing?.distance,
        departed: !!departingWing,
        pressure: departingWing ? '' : contactPressure(s, wing),
        heading: watched.rotation.y,
      }
      aim.copy(here).lerp(other, 0.5)
      double.safeBox = s.aidWatch?.viewport(w, h)
      if (!departingWing) double.trails = s.passing?.traces(follow, aim)
      const detail = !departingWing && s.aidWatch?.optic.members(follow)
      if (detail) {
        // Preserve world positions and scales. A single perspective camera
        // fits the active members, including the full sweep of the arms.
        double.support = true
        double.ownHeading = ship.rotation.y
        double.trails = null
        double.corridors = []
        double.crew = []
        double.first *= ship.userData.medical ? 1.36 : 1
        double.second *= watched.userData.medical ? 1.36 : 1
        const mid = aim.copy(here).lerp(other, 0.5)
        for (const id of detail) {
          if (id === follow) continue
          const target = actors.get(id)?.obj
          if (!target || !target.visible) continue
          const v = target.position
          double.crew.push({
            id, offset: [v.x - mid.x, v.y - mid.y, v.z - mid.z],
            radius: target.scale.x * (target.userData.medical ? 0.85 : 0.625),
            target,
          })
        }
      } else if (s.scene.rescue?.id === follow && actors.has(portId)) {
        const rescueBox = s.rescue?.viewport(w, h)
        if (rescueBox) double.safeBox = s.aidWatch?.viewport(w, h, rescueBox) ?? rescueBox
        double.corridors = rescueCorridors(double.delta, watched, actors.get(portId).obj)
        const group = s.rescue?.crew() || []
        if (group.length) {
          double.crew = []
          const mid = aim.copy(here).lerp(other, 0.5)
          for (const id of group) {
            const target = actors.get(id)?.obj
            if (!target) continue
            const v = target.position
            const offset = [v.x - mid.x, v.y - mid.y, v.z - mid.z]
            const seat = s.scene.rescue.pods.findIndex((q) => q.owner === id)
            double.crew.push({ id, offset, radius: target.scale.x * 0.625, seat })
          }
        }
      }
    }
    const pair = inbound || paired.aim(frame, w, h, baseFov, double)
    const quarryFrame =
      quarry.current() &&
      !pair &&
      !manual &&
      !userZoom &&
      !instrument &&
      !aimed &&
      !watched &&
      !busy &&
      !m.docked &&
      !s.tactical &&
      !tracking &&
      !plate &&
      !levelTarget &&
      !reel.active() &&
      s.selected === quarry.current() &&
      s.assay?.active() &&
      !s.finder?.active() &&
      !s.soundings?.current() &&
      quarry.fit(s, actors, ship, length, w, h, baseFov, cy, aim)
    if (quarry.current() && !quarryFrame) {
      quarry.close()
      if (!manual && !userZoom && !watched && !instrument && !pair) wantRange = 0.385
    }
    const berthView =
      quayLens &&
      quayLens === m.target &&
      docking &&
      target?.visible &&
      !pair &&
      !manual &&
      !userZoom &&
      !instrument &&
      !aimed &&
      !watched &&
      !tracking &&
      !plate &&
      !levelTarget &&
      !reel.active() &&
      !s.finder?.active() &&
      !s.soundings?.current() &&
      dockingShot(
        ship.position,
        actors.get(m.target)?.kind === 'station' ? portSight(target) : target.position,
        length,
        w,
        h,
        cy,
        aim,
        document.body.classList.contains('cinema'),
      )
    if (quayLens && !berthView) {
      leaveBerth()
      if (!manual && !userZoom && !watched && !instrument && !pair) wantRange = 0.385
    }
    if (berthView && canvas.dataset.berthCamera !== quayLens) canvas.dataset.berthCamera = quayLens
    const exitView =
      casting &&
      exitLens &&
      !manual &&
      !userZoom &&
      !pair &&
      !instrument &&
      !aimed &&
      !watched &&
      !tracking &&
      !plate &&
      !levelTarget &&
      !reel.active() &&
      !s.finder?.active() &&
      !s.soundings?.current() &&
      exitShot(
        casting,
        exitLens,
        ship.position,
        length,
        w,
        h,
        cy,
        aim,
        document.body.classList.contains('cinema'),
        reduced.matches,
      )
    if (exitView) {
      const name = exitLens === 1 ? 'port' : 'forward'
      if (canvas.dataset.exitLens !== name) canvas.dataset.exitLens = name
    } else if (exitLens) releaseExit()
    const plot = dropCamera.frame(s,aim,t,w,h,
      !busy&&!plate&&!instrument&&!pair&&!quarryFrame&&!berthView&&!exitView&&!watched&&!tracking&&!levelTarget&&
      !s.rangeDial?.active()&&!s.lightDesk?.active?.()&&!reel.active()&&!s.wayGlass?.active?.()&&!s.quay?.active()&&!s.tactical)
    const plotPrior = plot && [wantYaw, wantPitch, wantRange]
    // Resolve the guest bridge once after the actor list has been refreshed.
    // A result or a missing friend hands control to the normal camera.
    const guestHull = seat?.guest && actors.get(seat.guest)?.obj
    if (seat?.guest && !guestHull?.visible) leaveSeat()
    const available = !seat && !busy && !plate && !instrument && !pair && !quarryFrame && !berthView && !exitView &&
      !levelTarget && !tracking && !s.rangeDial?.active() && !s.lightDesk?.active?.() &&
      !reel.active() && !s.wayGlass?.active?.() && !s.quay?.active() && !s.tactical
    const adjusted = manual || userZoom || watched || watchLane || aimed
    const battleView = plot || engagement.frame(s, actors, ship, vehicle, length, yaw, w, h, t, available, adjusted)
      || fleetView(s, actors, ship, aim, w, h, t, available, adjusted, cx, cy)
    if (quarryFrame || berthView || exitView || battleView) frameShoulder = 0
    const pairView = pair || quarryFrame || berthView || exitView || battleView
    // Compensate the continuous change of the camera basis, as we do
    // for the moving pivot. Damping applies to the transition only.
    if (
      double &&
      pairView &&
      previousPair &&
      !!previousPair.bearing === !!pairView.bearing &&
      previousPair.group === pairView.group
    ) {
      yaw += arc(previousPair.yaw, pairView.yaw)
      pitch += pairView.pitch - previousPair.pitch
      range *= pairView.range / previousPair.range
    }
    previousPair = double ? pairView : null
    if (pairView) {
      wantYaw = pairView.yaw
      wantPitch = pairView.pitch
      wantRange = pairView.range / lensScale
    }
    const chosen = aimed && actors.get(s.selected)?.obj
    if (
      aimed &&
      (!chosen ||
        !chosen.visible ||
        busy ||
        watched ||
        levelTarget ||
        tracking ||
        pairView ||
        manual ||
        plate ||
        m.docked ||
        s.tactical ||
        reel.active() ||
        s.finder?.active() ||
        s.soundings?.current())
    ) {
      followSight(false)
    }
    if (aimed) {
      const p = chosen.position
      const aimAt = sightBearing(p.x - center.x, p.y - center.y, p.z - center.z, yaw, pitch, small)
      wantYaw = aimAt.yaw
      wantPitch = aimAt.pitch
      if (canvas.dataset.sightSubject !== s.selected) canvas.dataset.sightSubject = s.selected
    }
    if (assaultFrame) {
      if (manual || userZoom || watched || instrument || aimed || pairView || m.docked || levelTarget || action !== 'idle') assaultFrame = false
      else {
        const clear = document.body.classList.contains('clean-view')
        frameSlide = Math.min((clear ? 0.38 : 0.236) * h, (clear ? 0.214 : 0.134) * w) * (1 - portrait)
      }
    }
    const instant = reduced.matches || first
    const pairX = pairView
      ? pairView.ox - cx
      : manual || watched || instrument || levelTarget
        ? 0
        : frameSlide
    // Keep the drive bells clear of the wave controls. Do not move the
    // frame on every pulse or adjust another pilot's chosen focus.
    const riftClearance =
      (s.nearArray || personalClaim(s)) &&
      !document.body.classList.contains('cinema') &&
      !m.docked &&
      !crossing
        ? -h * (w < 780 ? 0.168 : Math.min(0.215, 0.127 + Math.max(0, 880 - h) / 2950))
        : 0
    const pairY = pairView
      ? pairView.oy - (battleView ? cy : h * 0.5)
      : watched || instrument || levelTarget
        ? 0
        : Math.min(riftClearance, s.throttle?.shift(w, h, cx, cy) || 0)
    shiftX = instant ? pairX : damp(shiftX, pairX, 5.4, dt)
    shiftY = instant ? pairY : damp(shiftY, pairY, 5.4, dt)
    railX = instant ? pairView?.offX || 0 : damp(railX, pairView?.offX || 0, 5.4, dt)
    railY = instant ? pairView?.offY || 0 : damp(railY, pairView?.offY || 0, 5.4, dt)
    const bias = levelTarget ? overhead : frameShoulder
    overShoulder = first || reduced.matches ? bias : damp(overShoulder, bias, 4.5, dt)
    range = damp(range, wantRange * lensScale * (1 + 0.39 * curve + 0.76 * elevationZoom), 5.4, dt)
    if (manual) sweep = null
    else if (unfolding || (align && !first)) {
      if (reduced.matches) {
        yaw = wantYaw
        pitch = wantPitch
      } else sweep = openingSlew(t, yaw, pitch, wantYaw, wantPitch)
    }
    const head = sweep?.(t)
    // A tracking shot changes only the head of the pilot's camera. The
    // other optical instruments own their exact axes and handoff times.
    onGlass =
      !first &&
      !head &&
      !manual &&
      !busy &&
      !watched &&
      !levelTarget &&
      !tracking &&
      !plate &&
      !pairView &&
      !berthFrame &&
      !m.docked &&
      !reel.active() &&
      !s.finder?.active() &&
      !s.soundings?.current() &&
      (aimed || coasting || localOrder)
    if (!onGlass) pan.clear()
    if (head) {
      yaw = head.yaw
      pitch = head.pitch
    } else if (battleView) {
      sweep = null
      const moved = cameraTurn(yaw, pitch, battleView, dt)
      yaw = moved.yaw
      pitch = moved.pitch
    } else if (onGlass) {
      sweep = null
      // With reduced motion, orders never force an automatic camera pan.
      // The explicit tracking command remains available on request.
      const drift = (coasting || reduced.matches) && !aimed
      const q = pan.step(yaw, pitch, wantYaw, wantPitch, dt, s.brief?.stats?.drive, m.boost > 0, drift, aimed)
      yaw = q.yaw
      pitch = q.pitch
      if (drift) {
        wantYaw = yaw
        wantPitch = pitch
      }
    } else {
      sweep = null
      yaw = turn(yaw, wantYaw, dt)
      pitch = damp(pitch, wantPitch, 4.2, dt)
    }
    pivot.lerp(aim, 1 - Math.exp(-dt * 5.4))
    const inlet = passage && actors.get(passage.gate)?.obj
    if (first) {
      pivot.copy(aim)
      if (!unfolding) {
        pitch = wantPitch
        yaw = wantYaw
        range = wantRange * lensScale
      }
      if (inlet && !manual && action === 'idle' && !instrument) {
        // Reveal the length of the receiving lane from within the
        // afterglow. A drag or a new course takes over from this pose.
        const fromYaw = bearing(center, inlet.position) + 0.016
        const fromPitch = Math.asin(
          clamp((center.y - inlet.position.y) / (passage.radius ?? passage.km), -1, 1),
        )
        const spin = arc(fromYaw, wantYaw),
          rise = wantPitch - fromPitch
        const start = passage.at
        sweep = (time) => {
          const f = T.MathUtils.smootherstep(time - start, 0.03, 1.46)
          return f < 1 ? { yaw: fromYaw + spin * f, pitch: fromPitch + rise * f } : null
        }
        const startPose = sweep(t)
        if (startPose) {
          yaw = startPose.yaw
          pitch = startPose.pitch
        }
      }
    }
    first = !s.me
    if ((watchLane?.mode === 'hoist' || watchLane?.mode === 'arm') && watchLane.cut && watched && !pairView) {
      // Cut between decks instead of easing the eye through the hull.
      watchLane.cut = false
      pivot.copy(aim)
      yaw = wantYaw
      pitch = wantPitch
      range = wantRange * lensScale
      framing = 1
      shiftX = shiftY = railX = railY = 0
    }
    if (battleView?.lock) {
      sweep = null
      shiftX = pairX
      shiftY = pairY
      railX = railY = 0
      overShoulder = 0
    }
    if (pairView && (reduced.matches || battleView?.lock)) {
      yaw = wantYaw
      pitch = wantPitch
      range = pairView.range
      framing = battleView ? 0 : 1
      pivot.copy(aim)
    }
    forward.set(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch))
    cam.position.copy(pivot).addScaledVector(forward, -range)
    if (watched && watchLane?.deckUp && !pairView && !plate && !instrument) cam.up.copy(watchLane.deckUp)
    else cam.up.set(0, 1, 0)
    cam.lookAt(pivot)
    if (battleView?.roll) cam.rotateZ(battleView.roll)
    if (Math.abs(railX) + Math.abs(railY) > 1e-7) {
      cam.translateX(-range * railX)
      cam.translateY(-range * railY)
    }
    framing = damp(framing, watched ? 1 : 0, 5.4, dt)
    const zoom = pairView?.fov ? Math.log(baseFov / pairView.fov)
      : assaultFrame && !small ? Math.log(baseFov / 64) : 0
    opticalZoom =
      instant || battleView?.lock || action === 'cross' || action === 'slip'
        ? zoom
        : damp(opticalZoom, zoom, double ? 3.5 : 6.3, dt)
    if (Math.abs(opticalZoom - zoom) < 1e-6) opticalZoom = zoom
    cam.fov = baseFov * Math.exp(-opticalZoom) + curve * (reduced.matches ? 2 : 24 - portrait * 10)
    if(plotPrior) [wantYaw,wantPitch,wantRange] = plotPrior
    const shelf = scope ? scope.y - h * 0.5 : 0
    cam.setViewOffset(
      w,
      h,
      w / 2 - cx - shiftX - (scope ? (scope.x - cx) * framing : 0),
      (h / 2 - cy + frameOffset(w, h, overShoulder)) * (1 - framing) - shelf * framing - shiftY,
      w,
      h,
    )
    cam.near = plate ? 0.045 : (inbound?.clipNear ?? 0.003)
    cam.far = plate
      ? 1400
      : double
        ? passFar(cam.position.distanceTo(ship.position), cam.position.distanceTo(watched.position))
        : inbound ? Math.max(1200, range + 100)
          : watched ? Math.max(1200, range + 1.3 * watched.scale.x) : 1200
    if (double?.support && !plate) {
      for (const {target} of double.crew) cam.far = Math.max(cam.far,cam.position.distanceTo(target.position)+64)
    }
    if (plate) {
      cam.position.fromArray(plate.frame.eye)
      cam.lookAt(aim.fromArray(plate.focus))
      cam.fov = w < 900 ? 54 : 45
      cam.setViewOffset(w, h, w * 0.5 - plate.screen.cx, h * 0.5 - plate.screen.cy, w, h)
    }
    // Cut after release from the departure grid; hand control back to the
    // approach lens while there is still time to see the arrival gate.
    const tangential =
      crossing &&
      shot &&
      !manual &&
      !instrument &&
      !plate &&
      !reduced.matches &&
      phase >= 0.2 &&
      phase <= 0.8 &&
      track.localPair?.clearance > 0 &&
      pass(
        cam,
        pivot,
        range,
        frame,
        shot,
        stars[id].bodies[track.localPair.host],
        portrait,
        !!stars[id].ways[grid]?.[5],
      )
    if (tangential) canvas.dataset.orbitalPass = id + '/' + grid + '/' + destination
    else if (canvas.dataset.orbitalPass) delete canvas.dataset.orbitalPass
    if (reel.active()) {
      const far = gateDest(stars[id], grid)
      const station = far == null ? portId : gateKey(id, far)
      const subject = !crossing && !plate && !pairView && !watchLane && !watched && actors.get(station)?.obj
      const escort = m.pilotage
      const lead =
        subject &&
        !reduced.matches &&
        escort?.phase === 'lead' &&
        escort.ticks > 0 &&
        escort.ticks <= 14 &&
        actors.get(escort.boat)?.obj
      if (lead) {
        if (canvas.dataset.lead !== escort.boat) canvas.dataset.lead = escort.boat
        reel.draw(
          cam,
          frame,
          subject,
          lead,
          shipLength(17, s.catalog) / 1000,
          s.catalog,
          w,
          h,
          t,
          false,
          'lead',
        )
      } else {
        delete canvas.dataset.lead
        reel.draw(cam, frame, subject, ship, length, s.catalog, w, h, t, reduced.matches, action)
      }
    }
    armada.draw(
      s,
      cam,
      ship,
      t,
      crossing ? transfer : null,
      phase,
      w,
      h,
      document.body.classList.contains('cinema'),
      !tangential && !manual && !plate && !instrument && !reduced.matches,
    )
    s.quay?.apply(cam, ship, actors)
    guideLens = s.wayGlass
    if (!crossing && !plate && guideLens?.camera(cam, frame, center, w, h, baseFov)) ship.visible = false
    const guest = seat?.guest ? guestHull : null
    if (seat) {
      if (!guest) ship.visible = false
      const offset = s.throttle?.shift(w, h, w * 0.5, h * 0.5) || 0
      seat.receive(s, flagReport, actors, guest || ship, t, reduced.matches)
      seat.apply(cam, guest || ship, guest || reduced.matches ? 0 : bank, w, h, offset)
      forward.copy(seat.axis)
    }
    const opposite = gateDest(stars[id], grid)
    const piloting =
      !seat && !!ship.visible && !watched && !plate && !crossing && !instrument && !reel.active() && !s.quay?.active()
    // Looking at another local ship puts the eye over that ship's
    // shoulder. Clear the full sightline using the subject's hull length.
    const watchingShip =
      watched &&
      actors.get(follow)?.model >= 0 &&
      !plate &&
      !crossing &&
      !instrument &&
      !reel.active() &&
      !s.quay?.active()
    const freeLook =
      (piloting || watchingShip) &&
      !m.docked &&
      !pairView &&
      !watchLane &&
      !berthFrame &&
      !levelTarget &&
      !guideLens?.active?.() &&
      action !== 'slip'
    const works=s.scene?.rift?.objective && s.entities.find(e=>e.kind==='beacon'&&e.variant===9140+s.scene.rift.objective.plan)
    const facility =
      freeLook || berthView || exitView || battleView
        ? actors.get(works?.id || (opposite == null ? portId : gateKey(id, opposite)))?.obj
        : null
    const swing = boom.frame(cam, pivot, facility, watchingShip ? watched.scale.x : length, dt, instant)
    if (swing) {
      cam.getWorldDirection(forward)
      if (canvas.dataset.boom !== swing) canvas.dataset.boom = swing
    } else if (canvas.dataset.boom) delete canvas.dataset.boom
    const dial = s.rangeDial?.frame(
      rendered,
      points,
      dt,
      yaw,
      reduced.matches,
      !!(watched || plate || pairView || reel.active() || busy || aimed || watchLane || tracking),
    )
    if (dial) {
      gridMesh ??= rangeMesh(scene)
      gridMesh.apply(cam, center, dial, w, h, cx, cy)
      cam.getWorldDirection(forward)
    }
    if (!inbound && !lens.precise() && !plate && !dial && !crossing && !s.lightDesk?.active?.() &&
        !guideLens?.active?.() && !s.quay?.active() && !seat && !watched && ship.visible) {
      cam.updateProjectionMatrix()
      cam.near = clearDepth(cam,ship,length,actors)
    }
    drawLightRun(s, cam, center, length, w, h, t, reduced.matches)
    const gunning = s.gunPost?.active()
    if (gunning) {
      ship.visible = false
      s.gunPost.viewpoint(cam, actors, w, h, dt, reduced.matches,s,t)
    }
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
    if (gunning) s.gunPost.labels(cam, actors, w, h)
    if(plot)dropCamera.labelsAt(cam,actors,w,h)
    if (!crossing)
      resolveDetails(
        actors,
        cam,
        h,
        inbound ? s.gateWatch.berths.focus() : follow,
        canvas.dataset.lead,
        s.saver,
      )
    drawPortWake(actors, cam, h, !plate && !crossing && !m.docked && !s.saver && !reduced.matches)
    const weather = s.scene?.weather
    if (grid === 4 && weather) {
      const span = activity(s, 4)
      const phase = weather.until
      const build = phase < (span?.warning || 50) ? (1 - phase / (span?.warning || 50)) ** 2 : 0
      const decay = 1 - Math.min(1, ((span?.period || 160) - phase) * 0.09)
      energy = damp(energy, Math.max(build, decay) * (s.saver ? 0.3 : 1), 8, dt)
    } else energy = 0
    // The spectator can move tens of kilometres away from the pilot.
    // In free flight keep navigation, optical tracking and control aligned.
    if (frame.eclipseLighting && battle) frame.dollyFrom = ship.position
    sky(
      cam,
      t,
      sector,
      phase >= 0.5 && wayAt(stars[sector], destination) ? destination : grid,
      energy,
      crossing ? curve : 0,
      heading,
      phase,
      frame,
      reachKind(grid) === 11 || night(grid)
        ? {
            family: s.entities.find((e) => e.kind === 'rail')?.variant || 0,
            still: s.saver || reduced.matches,
          }
        : null,
    )
    if (double && pairView) {
      const projectHull = (pos) => {
        aim.copy(pos).project(cam)
        return [(aim.x + 1) * 0.5 * w, (1 - aim.y) * 0.5 * h, aim.z]
      }
      const value = [...projectHull(ship.position), ...projectHull(watched.position), cam.fov]
        .map((x) => x.toFixed(3))
        .join(' ')
      if (value !== canvas.dataset.wingEye) canvas.dataset.wingEye = value
      if (double.support) {
        const focal = h * 0.5 / Math.tan(cam.fov * Math.PI / 360)
        const anchors = []
        const point = (id, target) => {
          const [x, y, z] = projectHull(target.position)
          const gap = Math.max(0.001, cam.position.distanceTo(target.position))
          const radius = target.scale.x * 0.33 * focal / gap
          anchors.push({id, x, y, z, radius})
        }
        point(s.id,ship)
        point(follow,watched)
        for(const item of double.crew) point(item.id,item.target)
        s.aidWatch.optic.project(anchors,pairView.box)
        const points = anchors.map(({x,y,z})=>[x,y,z].map(v=>v.toFixed(3)).join(' ')).join(' / ')
        if(canvas.dataset.supportEye!==points) canvas.dataset.supportEye=points
      }
    } else if (pair && !inbound) paired.measure(frame, cam, wayProjection)
    if (!double?.support && canvas.dataset.supportEye !== undefined) {
      delete canvas.dataset.supportEye
      s.aidWatch?.optic.project(null)
    }
    if (inbound) {
      const stamp = [inbound.n, range, yaw, pitch, pivot.x, pivot.y, pivot.z, cam.fov, inbound.ox, inbound.oy]
        .map((n) => n.toFixed(5))
        .join(' ')
      if (stamp !== canvas.dataset.berthEye) canvas.dataset.berthEye = stamp
    } else if (canvas.dataset.berthEye) delete canvas.dataset.berthEye
    let relay = null
    if (opposite != null && !crossing && !plate && s.gateWatch.open()) {
      const disk = actors.get(gateKey(id, opposite))?.obj.userData.solid.userData.aperture
      // Read the signed, installed mesh at render time. Both front and
      // rear views are legal but only the outbound one reads zero.
      if (disk) s.gateWatch.measure(t, forward.angleTo(disk.getWorldDirection(aim)))
    }
    if (opposite != null && !crossing && !s.saver && !plate && !pairView) {
      const gate = gateKey(id, opposite)
      const active = s.selected === gate || follow === gate || (m.action === 'jump' && m.target === gate)
      const obj = actors.get(gate)?.obj
      fieldLines.draw(
        t,
        exiting && target === obj ? obj?.userData.solid : null,
        gateDistance,
        ship.position,
        length,
      )
      const arrived = s.landing?.id === id && s.landing.back === grid
      const far = projection.frame(id, grid, obj?.userData.solid, active && !arrived, t, dt, w >= 900)
      const site = watchLane && s.gateWatch.open() ? null : active && arrived && obj ? s.landing : far
      if (site) {
        const unitsPerKm =
          (0.5 * h * cam.projectionMatrix.elements[5]) / Math.max(0.1, cam.position.distanceTo(obj.position))
        relay = {
          gate,
          site,
          entering: exiting && target === obj,
          radius: 0.63 * obj.scale.x * unitsPerKm,
          bounds: gateBounds(obj, id, grid, s.catalog),
        }
      }
    } else {
      projection.unbind()
      fieldLines.clear()
    }
    const capture = !reduced.matches && !s.saver && exiting && target.userData.solid?.userData.aperture
    echoes.draw(
      passage,
      t,
      inlet?.userData.solid?.userData.aperture,
      length,
      capture,
      ship.position,
      gateDistance,
    )
    const emitters = opposite != null ? actors.get(gateKey(id, opposite))?.obj.userData.solid?.userData : null
    if (emitters && !crossing && !plate && !s.saver && !reduced.matches)
      axisGlow.draw(t, emitters.aperture, cam, (s.entities.find((e) => e.kind === 'gate')?.rimM || 0) / 1000)
    else axisGlow.clear()
    let pulse = 0
    if (emitters && !crossing && !s.saver && !reduced.matches) {
      pulse = relayPulse(t, emitters.wave, passage, s.gateWatch.events())
      signals.draw(s, t, emitters.aperture)
    } else if (opposite != null) {
      emitters?.wave?.set(-1, -1, 0)
      signals.clear()
      s.gateWatch.quiet()
    }
    if (pulse) {
      const beam = ['', 'out', 'in', 'both'][pulse]
      if (canvas.dataset.gatePulse !== beam) canvas.dataset.gatePulse = beam
    } else if (canvas.dataset.gatePulse) delete canvas.dataset.gatePulse
    exposeArray(
      s,
      canvas,
      actors,
      cam,
      ship,
      keyLight,
      t,
      piloting ? length * 0.95 : 0,
      crossing || inside || plate,
      reduced.matches,
    )
    const beams = drawMining(s, actors, ship, oreTime, follow, reduced.matches || s.saver)
    if (beams) {
      if (Number(canvas.dataset.collectors) !== beams) canvas.dataset.collectors = String(beams)
    } else if (canvas.dataset.collectors) delete canvas.dataset.collectors
    outward.draw(
      casting,
      ship,
      length,
      t,
      piloting && !guideLens?.active?.(),
      reduced.matches || s.saver,
      renderer.getPixelRatio() * h,
    )
    if (docking)
      leading.draw(
        m,
        ship,
        length,
        t,
        dt,
        !piloting || !!guideLens?.active?.(),
        reduced.matches || s.saver,
        renderer.getPixelRatio(),
      )
    if (crossing || inside || plate || guideLens?.active?.()) shore.clear()
    else shore.draw(s, actors, ship, t, h, s.saver || reduced.matches, dial || s.trueSky || s.vertical?.radial())
    if (!gunning && (crossing || inside || plate || guideLens?.active?.())) raysEW.clear()
    else raysEW.draw(s,actors,ship,t,h,s.saver||reduced.matches)
    if (crossing || inside || plate || guideLens?.active?.() || m.docked) {
      salvos.clear()
      nets.clear()
      if (gunning) fuzes.draw(s,actors,t,reduced.matches||s.saver,ship,cam)
      else fuzes.clear()
    } else {
      salvos.draw(s,actors,ship,t,reduced.matches||s.saver)
      nets.draw(s,actors,t,reduced.matches||s.saver,ship)
      fuzes.draw(s,actors,t,reduced.matches||s.saver,ship,cam)
    }
    const mountPixels = (.5 * h * cam.projectionMatrix.elements[5]) / Math.max(.001, cam.position.distanceTo(ship.position))
    if (crossing || inside || plate || guideLens?.active?.() || m.docked) siteSignals.clear()
    else siteSignals.draw(s,actors,t,h,s.saver || reduced.matches,ship)
    if (crossing || inside || plate || guideLens?.active?.() || m.docked) breakup.clear()
    else breakup.draw(s, cam, t, h, reduced.matches || s.saver, keyLight.position)
    // Keep the live shell in front until the last round reaches its plate.
    // Never hide an authoritative wreck for late arrivals or after a camera reset.
    for (const b of s.ruptures || []) {
      if (!b.ruin || !b.fall || t >= b.ignite + revealAt) continue
      const remnant = actors.get(b.wreck)
      if (remnant) remnant.obj.visible = false
    }
    // The exercise opens under a cover. Keep the two viewing positions
    // resident across camera cuts, with lazy loading in economy mode.
    if (battle && vehicle >= 0 && !inside && !m.docked) readyDeck(commandTier(length), s.saver)
    // Let the helm and distant port finish their initial texture transfers
    // before warming a second 6K room. An early visit still builds it below.
    if (battle && !battle.result && battle.tick >= 10 && !s.saver && !flagGlass && battle.flags?.[0]) {
      const flag = flagContact(s, battle.flags[0])
      const host = flag && actors.get(flag.id)
      if (host?.obj.visible) readyDeck(commandTier(host.obj.scale.x), false, true)
    }
    if (flagGlass && (!battle || battle.result)) {
      flagGlass.dispose()
      flagGlass = visitingTier = undefined
    }
    cockpit = seat ? readyDeck(seat.deck, s.saver, seat.guest) : null
    if (cockpit) cockpit.collect(scene, cam, seat.head)
    drawPulses(s, actors, ship, t, active, mountPixels,
      crossing || inside || plate || guideLens?.active?.() ? null : cam)
    if (plate || guideLens?.active?.()) hullDamage.clear()
    else hullDamage.draw(s, actors, ship, active, cam, h, t, keyLight.position, follow, reduced.matches || s.saver)
    drawKeels(s, t, actors, ship, crossing || inside || plate || reduced.matches || s.saver)
    drawFinish(s, t, s.saver || reduced.matches)
    drawRescue(s, t, actors, ship, cam, crossing || inside || plate, s.saver || reduced.matches, portId)
    flightRig.draw(crossing && !tangential ? shot : null, cam, center, s.catalog, t)
    sky.structures(scene)
    let planet = null
    if (frame.eclipseLighting) {
      for (const body of frame.field.bodies) {
        if (body.half > (planet?.half || 0)) planet = body
      }
      if (planet) planetSide.fromArray(planet.n).applyMatrix3(frame.local)
    }
    const focus = frame.eclipseLighting && dustCentre
    const sunlightMap = shadows.render(cam, focus, primary, planetSide, actors, active, planet?.half || 0)
    lens.dust(focus, primary, sunlightMap, sky.grain)
    streamers(focus, primary, t, sky.grain, !!battle)
    cameraCover(cam, ship.position, length, piloting)
    hullGuide.draw(
      cam,
      ship,
      length,
      actors,
      piloting && !document.body.classList.contains('cinema'),
      s.saver,
    )
    const localFlight =
      s.flightDust && freeLook && !reduced.matches && !s.saver && !s.tactical && !inside && !jumping && !spool
    const anchor = localFlight ? (watchingShip ? watched.position : center) : null
    if (scatter.frame(anchor, t, s.scene?.frame, range, w, h)) {
      const subject = watchingShip ? follow : s.id
      if (canvas.dataset.grains !== subject) canvas.dataset.grains = subject
    } else if (canvas.dataset.grains) delete canvas.dataset.grains
    const solid = actors.get(follow)?.obj.userData.solid
    const fort = hasDock(solid?.userData.cast)
    const observing=watchingShip||fort
    const shape = observing ? solid : piloting && range < 6 * length ? active : null
    readQuality(s,t,observing?solid:active,fort?'citadel':watchingShip?'inspect':'pilot')
    try {
      if (!s.saver && !crossing && !plate && !instrument && !pairView && shape) {
        relief.coat(scene, cam, primary, shape)
      }
      // Keep the host in lighting, culling, weapons and mission state.
      // Exclude it from this one exposure while the eye is inside it.
      if (guest) guest.visible = false
      glass.render(
        lens,
        scene,
        cam,
        reduced.matches || s.saver ? null : sky.aperture(),
        ship,
        active,
        s,
        t,
        reduced.matches || s.saver,
      )
      if (guest) cockpit.draw(renderer, cam, seat, seat.scope(s, flagReport, guest, actors, ship), guest, actors, t, keyLight)
      else if (seat) cockpit.draw(renderer, cam, seat, s, ship, actors, t, keyLight)
    } finally {
      if (guest) guest.visible = true
      relief.release()
    }
    const allowFlash = s.portFlash ?? !reduced.matches
    portLight.battle(renderer, cam, s, t, !allowFlash || crossing || inside || plate || guideLens?.active?.() || m.docked)
    gridMesh?.hide()
    hullGuide.hide()
    for (const p of points) {
      const obj = actors.get(p.e.id).obj
      // The marker is the control point used by the helm. Looking at
      // the station still orbits its true visual centre.
      place(p, p.e.kind === 'station' ? portSight(obj) : obj.position)
      if (p.e.id === s.selected && s.scene?.rift?.objective) {
        // Preserve the true hull scale. Add a recognition symbol only if
        // a selected contact would fit inside the central 14 pixels.
        const range = obj.position.distanceTo(cam.position)
        const diameter = (p.e.rimM || 0) * h * cam.projectionMatrix.elements[5] / (1000 * Math.max(.001,range))
        p.minuscule = diameter < 14
      }
    }
    // The bridge is inside the hull. The projected ship centre can be
    // behind the eye or on its near plane, so anchor HUD cues on the axis.
    const origin = seat
      ? { x: seat.x, y: seat.y, back: false }
      : frame.longExposure ? { x: w * 0.5, y: h * 0.5, back: true } : place({}, center)
    const nose = place({}, ship.localToWorld(aim.set(4.07, 0.25, 0)))
    const horizon = place(
      {},
      course
        ? aim.fromArray(course.n).multiplyScalar(80).add(center)
        : aim.set(Math.sin(heading) * 80, 0, -Math.cos(heading) * 80).add(center),
    )
    let judging = null
    if (watchLane?.mode === 'race') {
      const line = lineState(s)
      if (line) {
        const edge = radialPoint(line, rendered)
        judging = {
          line,
          edge: place({}, aim.set(edge.x, liftOf(edge), -edge.y)),
          hub: place({}, aim.set(line.x, 0, -line.y)),
        }
        relay = null
      }
    }
    const signalsAt =
      s.wayGlass?.active() && frame.field && !crossing
        ? { field: frame.field, project: (n) => wayProjection(n, frame.local) }
        : null
    return {
      gateScale: inbound?.span
        ? gateRange(inbound.gate, inbound.span, (x, y, z) => place({}, aim.set(x, y, z)))
        : null,
      origin,
      // Projection of the optical axis after the combat camera has made
      // room for the HUD. A bearing must follow the lens when it shifts.
      optical: {
        x: (1 - cam.projectionMatrix.elements[8]) * w / 2,
        y: (1 + cam.projectionMatrix.elements[9]) * h / 2,
      },
      seat,
      nose: seat ? origin : nose,
      horizon,
      curve,
      flash,
      yaw: seat ? seat.yaw : swing ? Math.atan2(forward.x, -forward.z) : yaw,
      distant,
      sightScreen,
      course,
      relay,
      judging,
      signalsAt,
      longExposure: !!frame.longExposure,
      pairFocus: pairView && !inbound ? follow : '',
    }
  }
  return {
    draw,
    vista: (state, s, t) => exterior(state, s.catalog, w, h, t, !s.saver && !reduced.matches),
    engagement,
    reel,
    focus,
    requestWorld,
    leaveWorld,
    wingFocus: () => paired.wing() || requestedWorld?.key,
    followSight,
    helmSeat,
    leaveSeat,
    bridgeHit,
    clearBerth: () => {
      if (quayLens || exitLens) reset()
      outward.clear()
      leading.clear()
    },
    castoffCamera: (cycle) => {
      if (cycle) {
        const next = (exitLens + 1) % 3
        if (next) {
          reset()
          reel.set(false)
          exitLens = next
        } else {
          releaseExit()
          manual = localLook = true
          wantYaw = yaw
          wantPitch = pitch
        }
      }
      return exitLens
    },
    berthCamera: (id) => {
      if (!id) return quayLens
      const close = id === quayLens
      reset()
      if (!close) {
        reel.set(false)
        quayLens = id
      }
    },
    trajectory: (s) => {
      if(s.dropLens) {dropCamera.release();return}
      if(follow||watchLane||aimed)reset()
      reel.set(false)
      sweep=null
      dropCamera.open(s)
    },
    oreView: (id) => {
      if (!id) return quarry.current()
      const close = id === quarry.current()
      reset()
      if (!close) quarry.open(id)
    },
    rangeStart,
    isFollowing: () => aimed,
    watchingBay: () => !!watchLane?.bay,
    zoomBay,
    sight,
    drag,
    wheel,
    dest,
    groundPick,
    craftPosition,
    bearingAt,
    pointAlong,
    projectLocal,
    reserveTracks,
    reserveShip,
    reset,
    resize,
    pick,
    celestial,
    clearPassage: () => {
      armada.clear()
      glass.clear()
      echoes.clear()
      signals.clear()
    },
  }
}
