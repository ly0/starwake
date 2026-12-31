import { capsuleModel } from './capspec.js'
import { modelRequest } from './modelrequest.js'
import * as T from 'three'
import { rollSteel } from './steel.js'
import { paintable } from './enamel.js'
import { ionDrive } from './iondrive.js'
import { guideDecks } from './runway.js'
import { fitVanes, radiatorCycle, separateVanes } from './heatwings.js'
import { separateDoors, fitDoors } from './baydoors.js'
import { createShip, paintwork, plumes } from './ship.js'
import { decode, finish, plating } from './keel.js'
export { shipLength } from './vessels.js'
import { pilotLights } from './lamps.js'
import { createVessel } from './traffic.js'
import { driveLights } from './torch.js'
import { calibrate } from './keelscale.js'
import { separateRotors, attachRotors } from './rotors.js'

// All meshes in this hangar have the same ten-unit length convention.
// Share buffers and paint between ships, including the shipyard turntable.
const files = new Map(),
  skins = new Map()
let specs, weather, emission
const stripeColors = [null, 0xffb331, 0x438aff, 0x2de5c4]
// Discrete pitches keep the number of shared material instances bounded.
function platePitch(metres) {
  return metres >= 6000 ? 3.8 : metres >= 1900 ? 2.65 : metres >= 780 ? 1.89 : metres >= 310 ? 1.37 : 1
}
// Share the cruiser's weathering but keep the cooling uniform local to
// each salvage lot. Do not populate the fleet cache before its atlas loads.
function hullMetal(enamel, pitch) {
  const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.53, metalness: 0.27 })
  if (!weather) {
    m.map = weather = paintwork()
    plating(m)
  }
  m.map = m.bumpMap = weather
  finish(m, false, enamel, true, pitch)
  return m
}
export function salvagedPanels() {
  return hullMetal(null, platePitch(388))
}
function paint(fit, pitch) {
  const k = fit + '/' + pitch
  if (!skins.has(k)) {
    const enamel = { value: fit ? new T.Color(stripeColors[fit]) : new T.Color(-1, 0, 0) }
    const m = hullMetal(enamel, pitch)
    skins.set(k, m)
  }
  return skins.get(k)
}
function json() {
  specs ??= modelRequest(new URL('./media/hulls/manifest.json', import.meta.url), (r) => r.json()).catch(
    (err) => {
      specs = null
      throw err
    },
  )
  return specs
}
// A mesh may be shared by several WebGL contexts. Only evict idle
// buffers, including requests that completed after the last viewer left.
function trimLayers() {
  let close = 0,
    far = 0
  for (const [key, row] of [...files].reverse()) {
    if (row.users || !row.layers) continue
    if (row.proxy ? ++far <= 26 : ++close <= 8) continue
    files.delete(key)
    for (const geometry of row.layers) geometry.dispose()
    row.doors?.steel.dispose()
    row.doors?.light.dispose()
    row.vanes?.steel.dispose()
    row.vanes?.light.dispose()
    for (const rotor of row.rotors || []) {
      rotor.steel.dispose()
      rotor.light.dispose()
    }
  }
}
export function modelUsage() {
  let active = 0,
    close = 0,
    far = 0,
    pending = 0
  for (const row of files.values()) {
    if (row.users) active++
    else if (!row.layers) pending++
    else if (row.proxy) far++
    else close++
  }
  return { active, close, far, pending }
}
// The live contact can be removed while the wreck is still in sight.
// A casualty owns one additional lease on the already resident buffers.
function borrowPlating(row, scale) {
  row.users++
  let held = true
  return {
    hull: row.layers[0],
    lights: row.layers[1],
    scale: scale * 0.1,
    release() {
      if (!held) return
      held = false
      row.users--
      trimLayers()
    },
  }
}

function data(id, proxy, leases) {
  const key = id + (proxy ? '-far' : '')
  if (!files.has(key)) {
    const load = modelRequest(new URL('./media/hulls/' + key + '.bin', import.meta.url), async (r) => {
      const { layers, wear } = decode(await r.arrayBuffer(), null)
      if (layers[0].attributes.position.count !== wear.length) throw Error('Missing hull paint')
      layers[0].setAttribute('stripe', new T.BufferAttribute(wear, 1, true))
      for (const geo of layers) geo.computeBoundingSphere()
      return layers
    })
    const entry = { proxy, users: 0 }
    const records =
      id === capsuleModel
        ? modelRequest(new URL('./media/hulls/214.json', import.meta.url), async (r) => ({
            [id]: await r.json(),
          }))
        : json()
    entry.ready = Promise.all([records, load, rollSteel()])
      .then((values) => {
        if (!proxy) entry.rotors = separateRotors(values[1], values[0][id].rotors)
        if (!proxy) entry.doors = separateDoors(values[1], values[0][id].shutters)
        const slots = values[0][id]
        const kilns = proxy ? slots.distantKilns : slots.kilns
        const journals = proxy ? slots.distantProjectors ?? slots.distantVanes : slots.projectors ?? slots.vanes
        entry.vanes = separateVanes(values[1], kilns ?? journals, !!kilns)
        entry.layers = values[1]
        values.push(entry.rotors, entry.doors, entry.vanes)
        trimLayers()
        return values
      })
      .catch((err) => {
        files.delete(key)
        throw err
      })
    files.set(key, entry)
  }
  const row = files.get(key)
  if (!leases.has(row)) {
    row.users++
    leases.add(row)
  }
  files.delete(key)
  files.set(key, row)
  return row.ready
}

// Local model turntables keep the most recently used ships warm.
// Active objects in another scene own separate leases on the same layers.
export function rememberModel(pool, key, create, max = 5) {
  const art = pool.get(key) || create()
  pool.delete(key)
  pool.set(key, art)
  if (pool.size > max) {
    const [old, obj] = pool.entries().next().value
    pool.delete(old)
    obj.userData.release?.()
  }
  return art
}

let sharedCourier
function courierClone(far) {
  // A far escort can be upgraded when the camera follows it. Give all
  // remote couriers a shared mesh and never mutate the local pilot's paint.
  sharedCourier ??= createShip()
  const g = new T.Group()
  const reveal = () => {
    for (const part of far ? sharedCourier.children.slice(0, 2) : sharedCourier.children) {
      if (!part.isMesh || part.material.isShaderMaterial) continue
      const defaultLights = part.geometry.attributes.swNozzle
      if (defaultLights) emission ??= new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
      g.add(new T.Mesh(part.geometry, defaultLights ? emission : part.material))
    }
  }
  g.userData.detail = sharedCourier.userData.detail.then(reveal)
  return g
}
export function hull(id = 0, proxy = false, { flight = false } = {}) {
  const root = paintable(assemble(id, proxy, flight))
  const surface = root.userData
  surface.artwork = id
  surface.modelState = 'pending'
  surface.detail = surface.detail.then((ready) => {
    surface.modelState = ready ? 'ready' : 'failed'
    return ready
  })
  return root
}
function assemble(id, proxy, flight) {
  if (!id && !proxy) {
    const art = createShip()
    art.userData.detail = art.userData.detail.then((done) => {
      calibrate(art)
      return done
    })
    return art
  }
  const root = new T.Group(),
    coarse = createVessel(
      id === 9 || (id >= 19 && id <= 21)
        ? 'guard'
        : id === 10 || id === 15 || id === 16 || id === 17 || id === 18
          ? 'trader'
          : id >= 8 && id < 22
            ? 'pirate'
            : 'player',
    )
  coarse.scale.setScalar(10)
  root.add(coarse)
  let jet,
    drive,
    metal,
    moving,
    shutters,
    radiators,
    fit = 0,
    pitch = 1,
    fine,
    distant,
    preferDetail = !proxy,
    disposed = false,
    retryAt = 0,
    loading
  const leases = new Set()
  const controls = root.userData
  const lamps = id === 17 ? pilotLights() : null
  // Keep both scales once fetched. The pilot may select a different
  // subject or turn the camera before the detailed surface is ready.
  function reveal() {
    const group = preferDetail ? fine || distant : distant || fine
    if (!group || disposed || group.parent === root) return
    root.clear()
    metal = id ? group.children[0] : undefined
    if (metal) metal.material = paint(fit, pitch)
    radiators?.material(group, metal.material)
    if (group === fine && moving) moving.setMetal(metal.material)
    if (group === fine && shutters) shutters.setMetal(metal.material)
    if (lamps) {
      group.add(lamps)
      lamps.scale.setScalar(10 / group.userData.rigidLength)
    }
    root.add(group)
    controls.refreshPaint?.()
  }
  function install(group, far, rotors, doors, vanes) {
    const scale = calibrate(group)
    if (rotors) moving = attachRotors(group, rotors, group.children[0].material, emission, scale)
    if (doors) {
      shutters = fitDoors(group, doors, group.children[0].material, emission, scale)
      controls.cycling = shutters.moving
      // A replay can seek in either direction. Drive the original
      // pressure leaves and their approach lights from one playhead.
      controls.flightDeck = {
        scale,
        pose(i, fraction) {
          shutters.pose(i, fraction)
          drive.userData.signals[i] = fraction
        },
      }
    }
    if (vanes) {
      radiators ??= radiatorCycle(vanes.industrial)
      radiators.link(group, fitVanes(group, vanes, group.children[0].material, scale))
      controls.cycling = radiators.moving
      controls.medical = vanes.medical
      controls.industrial = vanes.industrial
      if (vanes.industrial) controls.kilnClock = radiators.turn
      if (vanes.medical) controls.apertures = () => radiators.sources(root.children[0])
      controls.setSiege = radiators.set
      controls.siegeTravel = radiators.position
      controls.siegeExtents = () => radiators.extents(root.children[0])
      controls.previewSiege = radiators.seek
    }
    if (far) distant = group
    else fine = group
    reveal()
    return true
  }
  const load = async (far) => {
    if (disposed) return false
    if (!id) {
      const clone = courierClone(far)
      await clone.userData.detail
      if (disposed) return false
      if (!far) {
        jet = plumes()
        const lights = clone.children.find((p) => p.geometry.attributes.swNozzle)
        if (lights) lights.material = drive = driveLights(lights.geometry, jet)
        clone.add(jet)
      }
      return install(clone, far)
    }
    try {
      const [fleet, layers, , rotors, doors, vanes] = await data(id, far, leases)
      if (disposed) return false
      if (far) controls.propulsion = fleet[id]
      const out = new T.Group()
      emission ??= new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
      pitch = platePitch(fleet[id].length)
      const shell = new T.Mesh(layers[0], paint(fit, pitch))
      const glow = new T.Mesh(layers[1], emission)
      out.add(shell, glow)
      if (!far) {
        const cfg = fleet[id]
        // All capital flight decks have deep multi-engine banks.
        const bank = cfg.length >= 11000 || cfg.locks?.length
        jet = bank || flight
          ? ionDrive(cfg.drives, cfg.color, !bank)
          : plumes(cfg.drives, cfg.color)
        glow.material = drive = driveLights(glow.geometry, jet, cfg.drives, cfg.yard)
        if (cfg.locks?.length) {
          controls.flightLocks = cfg.locks
          guideDecks(drive, glow.geometry, cfg.locks)
        }
        out.add(jet)
      }
      return install(out, far, rotors, doors, vanes)
    } catch (err) {
      console.warn('Using horizon hull.', id, err)
      return false
    }
  }
  // The distant shell follows exactly the same ten-unit convention as
  // the close assembly. Keep it available to the solar pass across LODs.
  controls.shadowShell = () => (distant || fine)?.children[0]
  controls.outerPlate = () => {
    const skin = distant?.children[0]
    if (skin) return { geometry: skin.geometry, scale: skin.scale.x }
  }
  controls.borrowOuter = () => {
    if (!fine || disposed) return
    const skin = fine.children[0]
    for (const row of leases) {
      if (!row.proxy && row.layers?.[0] === skin.geometry) return borrowPlating(row, skin.scale.x)
    }
  }
  controls.detail = load(proxy)
  controls.detailed = () => !!fine && root.children[0] === fine
  controls.prefetch = () => {
    if (!proxy || disposed || loading || Date.now() < retryAt) return false
    loading = load(false).then((ready) => {
      if (!ready) {
        retryAt = Date.now() + 4000
        loading = null
      }
      return ready
    })
    return true
  }
  controls.inspect = () => {
    if (!proxy || disposed) return controls.detail
    if (!preferDetail) {
      preferDetail = true
      reveal()
    }
    controls.prefetch()
    return loading || controls.detail
  }
  controls.standOff = () => {
    if (proxy && preferDetail) {
      preferDetail = false
      reveal()
    }
  }
  controls.setFit = (v) => {
    if (v !== fit) {
      fit = v
      if (metal) metal.material = paint(fit, pitch)
      radiators?.material(root.children[0], metal.material)
      if (moving && controls.detailed()) moving.setMetal(metal.material)
      if (shutters && controls.detailed()) shutters.setMetal(metal.material)
    }
  }
  // The metrology views must show the metal envelope independently
  // of the particle cone. The illuminated engine nozzles remain visible.
  controls.showExhaust = (on) => { if (jet) jet.visible = Boolean(on) }
  controls.animate = (t, power = 0, overdrive = 0, crew, owner, preview) => {
    lamps?.userData.tick(t)
    radiators?.animate(t)
    if (jet && controls.detailed()) {
      moving?.animate(t)
      drive?.userData.guide?.(t, crew, owner)
      if (shutters) {
        const signals = drive.userData.signals
        if (preview && !owner) signals[Math.abs(preview) - 1] = Math.sign(preview)
        shutters.animate(t, signals)
      }
      const u = jet.material.uniforms
      u.power.value = T.MathUtils.clamp(power, 0, 1)
      u.overdrive.value = T.MathUtils.clamp(overdrive, 0, 1)
      u.stream.value = (t * 12.5) % (2 * Math.PI)
      u.pulse.value = 0.77 + 0.18 * u.power.value + 0.041 * Math.sin(t * 29) + 0.017 * Math.cos(47 * t)
    }
  }
  controls.coast = (t) => {
    const u = jet?.material.uniforms
    if (u) controls.animate(t, u.power.value, u.overdrive.value)
  }
  controls.release = () => {
    if (disposed) return
    disposed = true
    for (const row of leases) row.users--
    leases.clear()
    trimLayers()
    lamps?.material.dispose()
    drive?.dispose()
    jet?.geometry.dispose()
    jet?.material.dispose()
    root.clear()
    metal = distant = fine = jet = moving = shutters = null
    radiators?.dispose()
    radiators = undefined
    controls.setSiege = controls.siegeTravel = controls.cycling = undefined
    controls.industrial = controls.kilnClock = undefined
    controls.apertures = controls.medical = controls.previewSiege = controls.siegeExtents = undefined
  }
  return root
}
