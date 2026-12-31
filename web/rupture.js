import { shipLength, vesselID } from './vessels.js'
import { lostContact } from './targetloss.js'
import { capsuleModel } from './capspec.js'
import { objectScale } from './proportions.js'
import { operationModel } from './sortietags.js'
import { faceAngles } from './spatial.js'
import { whiteoutTime } from './portflash.js'

// The destruction receipt carries a position and a sequence number, not a
// second copy of the ship. Resolve it against the *previous* local view.
// By the time this is drawn, the pilot id may already denote a capsule.
export const maxRuptures = 12

function drift(state, e) {
  if (e.id === state.id && state.self?.class === (e.class || 0) && state.self.helm?.motion)
    return state.self.helm.motion.map((n) => n * 0.000001)
  if (e.wake) return e.wake.map((n) => n * 0.0001)
  const v = e.flightVector
  if (!v?.v || (v.estimated && Math.hypot(...v.v) > 15000)) return [0, 0, 0]
  return v.v.map((n) => n * 0.001)
}

export function destruction(state, effect, previous, start) {
  if (effect.effect !== 'shatter' || !previous || state.me?.docked) return
  const { victim, x, y, z = 0, seq } = effect
  const e = previous.get(victim)
  if (!e || e.docked || ![x, y, z].every(Number.isFinite)) return
  const model = vesselID(e)
  const node = operationModel(e) === 9170
  const scrap = ['wreck', 'flotsam', 'remnant'].includes(e.kind)
  const light = e.kind === 'drone' || model === capsuleModel
  const type = node ? 'node' : scrap ? 'scrap' : light ? 'light' : model >= 0 ? 'ship' : 'structure'
  const length = model >= 0 ? shipLength(model, state.catalog) * 0.001 : objectScale(e)
  const size = Math.max(0.004, Math.min(25, length))
  const last = state.impacts.findLast(
    (b) =>
      b.victim === victim &&
      !b.detached &&
      start - b.start < 0.3 &&
      b.amount > 0 &&
      b.effect !== 'link' &&
      b.effect !== 'supply',
  )
  const source = last?.source || effect.source
  const attacker = previous.get(source)
  // Only the last shot can delay the flash, and only for its remaining
  // time in flight. A missile impact already arrived at the server tick.
  const ignite = last ? Math.max(start, last.start + (last.bloom || 0)) : start
  const ruin = type === 'structure' && !!effect.wreck && effect.wreck.startsWith('ruin-')
  const duration = ruin ? whiteoutTime : scrap ? 1.16 : light ? 1.34 : Math.min(4.6, 1.72 + 1.05 * Math.pow(size, 0.47))
  const focus =
    victim === state.id
      ? 4
      : victim === state.selected || victim === state.self?.target
        ? 3
        : source === state.id
          ? 2
          : 1
  return {
    seq,
    source,
    victim,
    contact: lostContact(state, e, seq, start),
    wreck: effect.wreck,
    ruin,
    radius: length,
    model,
    type,
    size,
    start,
    ignite,
    duration,
    focus,
    center: [x, z, -y],
    face: faceAngles(e.face),
    motion: model >= 0 || e.kind === 'drone' ? drift(state, e) : [0, 0, 0],
    from: attacker && attacker !== e ? [attacker.x - x, (attacker.z || 0) - z, y - attacker.y] : null,
  }
}

export function storeRupture(list, item) {
  if (!item) return
  // A ship and its pod could both die between two frames. Only the first
  // loss has a verifiable shape in the previous snapshot.
  if (list.some((q) => q.start === item.start && q.victim === item.victim)) return
  list.push(item)
  if (list.length > maxRuptures) {
    let index = 0
    for (let i = 1; i < list.length; i++) if (list[i].focus < list[index].focus) index = i
    list.splice(index, 1)
  }
}

export const stillBurning = (q, now) => now < q.ignite + q.duration

// Stay on a lost subject for the ignition and primary vent only. A choice
// made during the hold, a manual pan or a different grid always wins.
export function lossInView(s, id, t, reduced) {
  if (!id || reduced || s.saver || s.tactical || s.self?.docked || (s.selected && s.selected !== id))
    return
  const b = s.ruptures?.findLast((q) => q.victim === id)
  if (!b || t >= lossEnd(b)) return
  return b
}
export const lossEnd = (b) => b.ignite + (b.fall ? b.duration : Math.min(1.32, b.duration * 0.39))
// The salvage lot rests at the simulation's final position. Bind the
// flash to that point. Only the detached plates and trails inherit motion.
export const lossPosition = (out, b) => out.fromArray(b.center)

// Local motion over one burn, in ship lengths along the world axes.
// Both the shader and the chase camera use the same bounded drift.
export function fragmentMotion(out, b, length = b.size) {
  const [dx, dy, dz] = b.motion
  return out.set(dx, dz, -dy).multiplyScalar(b.duration / length).clampLength(0, 3)
}
