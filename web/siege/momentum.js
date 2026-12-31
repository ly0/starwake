import * as T from 'three'
import { V } from './course.js'

// The exhibition has no simulated mass inventory. Estimate a relative
// mass from each closed bay's occupied volume. Treat each broken bay as
// an isotropic rotor; its mass, centre and inertia belong to the model,
// not the lens. These are not gameplay masses or material strengths.
function weigh(grid) {
  const p = V(),
    size = V()
  for (const s of grid.sections) {
    s.mass = 0
    s.inertia = 0
    s.center.setScalar(0)
  }
  for (const c of grid.components) {
    const part = grid.sections[c.part]
    c.bounds.getCenter(p)
    c.bounds.getSize(size)
    const area = c.matrix.determinant()
    const sleeve = c.key === 'ring' || c.key === 'lip'
    const curve = c.key.startsWith('arc/')
    const fraction = curve
      ? c.key
          .split('/')
          .slice(1)
          .reduce((r, x) => r * Number(x), 1)
      : sleeve
        ? 0.328
        : c.key === 'cask'
          ? 0.538
          : c.key === 'rod'
            ? 0.786
            : 0.891
    const mass = area * fraction
    part.mass += mass
    part.center.addScaledVector(p, mass)
    part.inertia += mass * (size.lengthSq() / 18 + (2 / 3) * p.lengthSq())
  }
  let total = 0
  const center = V()
  for (const s of grid.sections) {
    s.center.divideScalar(s.mass)
    s.inertia = Math.max(s.inertia - ((s.mass * 2) / 3) * s.center.lengthSq(), s.mass * 1e-8)
    center.addScaledVector(s.center, s.mass)
    total += s.mass
  }
  return { total, center: center.divideScalar(total) }
}

function waves(grid) {
  const order = grid.sections.slice().sort((a, b) => a.at - b.at)
  const groups = []
  // A few connected sections break at each pulse. All pieces in the
  // pulse and their common reaction share one acceleration envelope.
  for (let i = 0; i < order.length;) {
    const items = order.slice(i, i + (order.length - i < 8 ? 8 : 5))
    i += items.length
    const at = items[0].at
    const delay = items.reduce((x, s) => x + s.delay, 0) / items.length
    groups.push({ items, at, delay })
  }
  let end = Infinity
  for (const group of groups.slice().reverse()) {
    group.delay = Math.min(group.delay, end - group.at)
    end = group.at + group.delay
  }
  return groups
}

// Project the planned relative velocities onto the closed system of one
// wave. The still-connected part recoils as one mass whose centre is at
// the remaining first moment. All earlier waves act as pure translations
// on this set, so overlapping pulses add no cross torque.
function closeWave(parts) {
  const center = V(),
    drift = V(),
    spin = V(),
    arm = V(),
    tmp = V()
  const inertia = new T.Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0)
  const tensor = inertia.elements
  let total = 0
  for (const s of parts) {
    center.addScaledVector(s.center, s.mass)
    drift.addScaledVector(s.velocity, s.mass)
    total += s.mass
  }
  center.divideScalar(total)
  drift.divideScalar(total)
  for (const s of parts) {
    arm.subVectors(s.center, center)
    spin.addScaledVector(tmp.crossVectors(arm, s.velocity), s.mass).addScaledVector(s.spin, s.inertia)
    const along = arm.lengthSq() * s.mass + s.inertia
    for (let c = 0; c < 3; c++)
      for (let r = 0; r < 3; r++) {
        tensor[c * 3 + r] += (r === c ? along : 0) - s.mass * arm.getComponent(r) * arm.getComponent(c)
      }
  }
  spin.applyMatrix3(inertia.invert())
  for (const s of parts) {
    arm.subVectors(s.center, center)
    s.velocity.sub(drift).sub(tmp.crossVectors(spin, arm))
    s.spin.sub(spin)
  }
}
export function balance(grid) {
  const { total, center } = weigh(grid)
  const groups = waves(grid)
  const weighted = center.multiplyScalar(total),
    flow = V()
  for (const s of grid.sections) flow.addScaledVector(s.velocity, s.mass)
  let mass = total
  const history = [],
    parent = V()
  for (const [i, { items, at, delay }] of groups.entries()) {
    for (const s of items) {
      weighted.addScaledVector(s.center, -s.mass)
      flow.addScaledVector(s.velocity, -s.mass)
      mass -= s.mass
    }
    const rest = i + 1 < groups.length && {
      mass,
      center: weighted.clone().divideScalar(mass),
      velocity: flow.clone().divideScalar(mass),
      spin: V(),
      inertia: 0,
    }
    closeWave(rest ? [...items, rest] : items)
    for (const s of items) {
      s.history = history
      s.step = history.length
      s.kick = s.velocity.clone()
      s.velocity.add(parent)
      s.omega = s.spin.length()
      s.axis.copy(s.spin).normalize()
      for (const site of grid.marks) if (site.part === s.id) site.at += at - s.at
      s.at = at
      s.delay = delay
    }
    if (rest) {
      history.push({ at, delay, impulse: rest.velocity })
      parent.add(rest.velocity)
    }
  }
  return grid
}
