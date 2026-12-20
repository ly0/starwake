import { positionLimitKM } from './positionlimit.js'
// A wake is public motion, not the pilot's private helm packet. The first
// three numbers are end velocities (dm/s). The last is a visible exhaust
// direction and intensity, pulse flare, and an optional contact flash.
export function readWakes(extra, entities, limit = positionLimitKM) {
  if (extra?.wakes === undefined && extra?.contacts === undefined) return
  const rows = extra.wakes
  if (!Array.isArray(rows) || rows.length > entities.length) throw Error('速度读数无效')
  for (const r of rows) {
    if (!Array.isArray(r) || r.length !== 5 || !r.every(Number.isInteger)) throw Error('速度读数无效')
    const [index, x, y, z, light] = r
    const target = entities[index]
    if (
      !target ||
      target.wake ||
      target.docked ||
      ['slip', 'cross'].includes(target.action) ||
      Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > 400000 ||
      light < 0 ||
      light >= 131072
    )
      throw Error('速度分量超出范围')
    target.wake = [x, y, z, light]
  }
  if (extra.contacts !== undefined) {
    const points = extra.contacts
    if (!Array.isArray(points) || points.length > rows.length) throw Error('擦碰读数无效')
    for (const r of points) {
      if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isInteger)) throw Error('擦碰读数无效')
      const [index, x, y, z] = r
      const target = entities[index]
      if (
        !target ||
        target.touch ||
        !(target.wake?.[3] & 65536) ||
        Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > limit * 100
      )
        throw Error('擦碰坐标超出范围')
      target.touch = [x, y, z]
    }
    delete extra.contacts
  }
  delete extra.wakes
}
const stopped = [0, 0, 0, 0]
export const wakeSpeed = (q) => Math.hypot(q[0], q[1], q[2]) / 10
export function difference(e, me, old, owner) {
  if (!e.wake && !old?.wake) return
  if (e.id === me.id) return [0, 0, 0]
  const v = e.wake || stopped
  // Both vectors must correspond to the same scene. The small owner
  // packet, if present, gives the local vector in millimetres/second.
  const local = owner?.id === me.id && owner.action === me.action && owner.helm?.motion
  const other = me.wake || stopped
  return [0, 1, 2].map((i) => v[i] * 0.1 - (local ? local[i] * 0.001 : other[i] * 0.1))
}
export function publicSpeed(e, previous) {
  const q = e.wake || (previous?.wake ? stopped : null)
  if (!q) return
  return [q[0] * 1e-7, q[1] * 1e-7, q[2] * 1e-7]
}
// A displacement is the difference of two 10 m cells, hence its
// uncertainty is up to 10 m on each axis. Snapping a steady ship to the
// edge of the next 5 m half-cell can double its apparent speed. Keep a
// bounded drawing offset and slowly shed it. A manoeuvre or a new stop
// can absorb a larger correction. Ranges remain at the reported cells.
export function advanceEcho(previous, slot, period) {
  const q = slot.entity
  const here = [q.x, q.y, q.z || 0]
  const prior = previous.entity
  const start = previous.echo ?? [prior.x, prior.y, prior.z || 0]
  const v0 = previous.measured || stopped
  const v1 = slot.measured
  const touch = q.wake?.[3] & 65536
  slot.anchor = here.slice()
  slot.echo = here.map((raw, i) => {
    if (touch) return raw
    const predicted = start[i] + (v0[i] + v1[i]) * 0.5 * period
    const centre = Math.min(raw + 0.005, Math.max(raw - 0.005, predicted))
    slot.anchor[i] = centre
    if (!v1[i]) return centre
    const trim = period * (2.5e-8 + 0.05 * Math.abs(v0[i] - v1[i]))
    const eased = predicted + Math.min(trim, Math.max(-trim, centre - predicted))
    return Math.min(raw + 0.01, Math.max(raw - 0.01, eased))
  })
  return !!touch
}

export function exhaustVector(light) {
  const axis = (n) => {
    const code = n & 31
    const v = code >= 16 ? code - 32 : code
    return (v * Math.abs(v)) / 225
  }
  return [axis(light), axis(light >> 5), axis(light >> 10)]
}
