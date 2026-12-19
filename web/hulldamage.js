import * as T from 'three'
import { syncPlating } from './hullpass.js'
import { surfaceOf } from './hardpoints.js'
import { marksFor, clearDamage, ownDamage, seenDamage, breaksPerHull, writeSites } from './bulkheads.js'
import { cooling, tornMetal } from './anneal.js'

// Borrow the exact plated surfaces, including calibration and model swaps.
// Overlays are siblings in the scene; do not change shared materials,
// hit testing, turret bearings, the shipyard or a second pilot's hull.
const empty = new T.BufferGeometry()
const vectors = () => Array.from({ length: breaksPerHull }, () => new T.Vector4())
const scale = new T.Vector3()
function createPass(scene) {
  const film = new T.Group()
  film.name = 'Fracture contours'
  const u = {
    count: { value: 0 },
    deck: { value: new T.Matrix4() },
    wounds: { value: vectors() },
    outlets: { value: vectors() },
    clock: { value: 0 },
    service: { value: 0 },
    lit: { value: new T.Vector3() },
  }
  const coat = tornMetal(u)
  const jets = cooling(u)
  scene.add(film, jets)
  const identity = new T.Quaternion()
  function stop() {
    film.visible = jets.visible = false
    // Do not hold a retired hull buffer in an idle pool slot.
    for (const o of film.children) {
      o.visible = false
      o.geometry = empty
    }
  }
  stop()
  function draw(actor, art, id, length, reading, impacts, repairs, light, clock, quiet, paint) {
    const deck = surfaceOf(art)
    if (!deck) return
    // Always record local contacts. At station-scale zoom the ship may be
    // only a pixel wide, but the cockpit's damage display is still open.
    const marks = marksFor(actor, deck, id, reading, impacts, clock)
    const report = writeSites(deck, reading, marks, u.wounds.value, u.outlets.value)
    if (!paint) {
      stop()
      return { ...report, marks, strikes: marks.length, exhaust: false }
    }
    actor.updateWorldMatrix(true, true)
    let i = 0
    art.traverseVisible((o) => {
      if (
        !o.isMesh ||
        !o.material?.isMeshStandardMaterial ||
        o.material.transparent ||
        !o.geometry?.attributes?.normal ||
        o.isInstancedMesh
      )
        return
      if (i === film.children.length) {
        const patch = new T.Mesh(empty, coat)
        patch.matrixAutoUpdate = false
        patch.renderOrder = 2
        film.add(patch)
      }
      const layer = film.children[i++]
      syncPlating(layer, o)
      layer.matrix.copy(o.matrixWorld)
      layer.matrixWorldNeedsUpdate = true
      layer.visible = true
    })
    if (!i) return
    for (; i < film.children.length; i++) {
      film.children[i].visible = false
      film.children[i].geometry = empty
    }
    u.count.value = report.count
    u.clock.value = quiet ? 0 : clock % 4096
    u.service.value = repairs
    u.lit.value.copy(light).normalize().applyQuaternion(identity.copy(actor.quaternion).invert())
    jets.matrix.compose(actor.position, actor.quaternion, scale.setScalar(length))
    jets.matrixWorldNeedsUpdate = true
    u.deck.value.copy(jets.matrix).invert()
    film.visible = true
    jets.visible = !quiet && !!(report.vents || repairs)
    return { ...report, marks, strikes: marks.length, exhaust: jets.visible }
  }
  return { draw, stop }
}

const candidates = []
export function damagePass(scene, canvas) {
  const pool = []
  let used = 0
  function retire(n) {
    while (used > n) pool[--used].stop()
    used = n
  }
  const set = (name, x) => {
    if (!x && name in canvas.dataset) delete canvas.dataset[name]
    else if (x && canvas.dataset[name] !== x) canvas.dataset[name] = x
  }
  function clear(ship) {
    if (ship) clearDamage(ship)
    retire(0)
    set('plating', '')
    set('brokenHulls', '')
  }
  function draw(s, actors, ship, art, cam, height, t, light, follow, quiet) {
    let n = 0
    let summary = ''
    const lenses = height * 0.5 * cam.projectionMatrix.elements[5]
    const large = (body, size) => size * lenses > 32 * cam.position.distanceTo(body.position)
    function add(body, metal, id, length, reading, repairs, paint=true) {
      if (metal?.userData.modelState !== 'ready') return
      const pass = (pool[n] ??= createPass(scene))
      const r = pass.draw(body, metal, id, length, reading, s.impacts, repairs, light, t, quiet, paint)
      if (r) n++
      else pass.stop()
      return r
    }
    const damage = ownDamage(s)
    const length = ship.scale.x * 10
    if (!damage) clearDamage(ship)
    else if (ship.visible) {
      const tether = s.self.tether
      const work = tether?.active && tether.repair && s.scene?.tethers?.[s.id]?.repair && tether.work
      // Armour and structure use one budget, frame first. The remaining
      // simultaneous services do not create false welds on the hull.
      const mode = work?.frame ? (work.plate === work.frame ? 3 : 2) : work?.plate ? 1 : 0
      const r = add(ship, art, s.id, length, damage, mode, large(ship, length))
      if (r) s.damageDesk?.observe(r.marks)
      if (r) summary = [r.count, r.vents, r.strikes, +r.exhaust, mode].join('/')
    }
    candidates.length = 0
    for (const [id, actor] of actors) {
      if (actor.model < 0) continue
      const e = actor.prior
      const body = actor.obj
      if (!e || !body.visible || !actor.inFocus || !large(body, body.scale.x)) {
        clearDamage(body)
        continue
      }
      const reading = seenDamage(s, e)
      if (!reading) clearDamage(body)
      else candidates.push({ id, body, reading, rank: id === follow ? Infinity : actor.focusRank })
    }
    candidates.sort((a, b) => b.rank - a.rank)
    const start = n
    for (const { id, body, reading } of candidates) {
      if (n - start >= (s.saver ? 1 : 3)) break
      // A public beam can be servicing drones alone. Do not imply
      // an armour job without independent layer information.
      add(body, body.userData.solid, id, body.scale.x, reading, 0)
    }
    candidates.length = 0
    retire(n)
    set('plating', summary)
    set('brokenHulls', n > start ? String(n - start) : '')
  }
  return { draw, clear }
}
