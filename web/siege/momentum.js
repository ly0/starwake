import * as T from 'three'
import { V, span } from './course.js'

// Local kilometres, seconds and a common bulk density. Use the installed
// components as mass proxies. All first and second moments are in the
// station frame, so a welded assembly can be split without losing spin.
const hz = 60,
  stride = 13
const zero = () => new T.Matrix3().set(0, 0, 0, 0, 0, 0, 0, 0, 0)
function addInertia(tensor, mass, v) {
  const x = v.x,
    y = v.y,
    z = v.z,
    a = tensor.elements
  a[0] += mass * (y * y + z * z)
  a[4] += mass * (x * x + z * z)
  a[8] += mass * (x * x + y * y)
  a[1] -= mass * x * y
  a[2] -= mass * x * z
  a[5] -= mass * y * z
  a[3] = a[1]
  a[6] = a[2]
  a[7] = a[5]
}
function weigh(grid) {
  for (const s of grid.sections) {
    s.mass = 0
    s.center.setScalar(0)
    s.tensor = zero()
    s.at = Infinity
    s.delay = 0
    s.angular = V()
  }
  const p = V(),
    edge = V(),
    basis = new T.Matrix3()
  for (const c of grid.components) {
    const s = grid.sections[c.part]
    const sleeve = c.key === 'ring' || c.key === 'lip'
    const arc = c.key.startsWith('arc/')
    const fill = arc
      ? c.key
          .split('/')
          .slice(1)
          .reduce((a, x) => a * Number(x), 1)
      : sleeve
        ? 0.328
        : c.key === 'cask'
          ? 0.538
          : c.key === 'rod'
            ? 0.786
            : 0.891
    const mass = Math.abs(c.matrix.determinant()) * fill
    s.mass += mass
    c.bounds.getCenter(p)
    s.center.addScaledVector(p, mass)
    addInertia(s.tensor, mass, p)
    if (arc) {
      c.bounds.getSize(p)
      basis.set(p.x, 0, 0, 0, p.y, 0, 0, 0, p.z)
    } else basis.setFromMatrix4(c.matrix)
    for (let k = 0; k < 3; k++) {
      edge.fromArray(basis.elements, k * 3)
      addInertia(s.tensor, mass / (sleeve && k < 2 ? 8 : 12), edge)
    }
  }
  for (const s of grid.sections) {
    s.center.multiplyScalar(1 / s.mass)
    addInertia(s.tensor, -s.mass, s.center)
  }
}

function weld(members, parent, first) {
  const center = V(),
    inertia = zero(),
    arm = V()
  let mass = 0
  for (const s of members) {
    center.addScaledVector(s.center, s.mass)
    mass += s.mass
  }
  center.divideScalar(mass)
  for (const s of members) {
    for (let j = 0; j < 9; j++) inertia.elements[j] += s.tensor.elements[j]
    addInertia(inertia, s.mass, arm.subVectors(s.center, center))
  }
  const body = {
    center,
    members,
    parent,
    first,
    mass,
    inertia,
    inv: inertia.clone().invert(),
    position: center.clone(),
    v: V(),
    q: new T.Quaternion(),
    moment: V(),
    omega: V(),
  }
  for (const s of members) s.body = body
  return body
}
const inverse = new T.Quaternion()
export function rotateTensor(out, q, matrix, v) {
  return out.copy(v).applyQuaternion(inverse.copy(q).invert()).applyMatrix3(matrix).applyQuaternion(q)
}
const delta = V(),
  cross = V()
function inherit(child, parent) {
  child.q.copy(parent.q)
  delta.subVectors(child.center, parent.center).applyQuaternion(parent.q)
  child.position.copy(parent.position).add(delta)
  child.v.crossVectors(parent.omega, delta).add(parent.v)
  child.omega.copy(parent.omega)
  rotateTensor(child.moment, child.q, child.inertia, child.omega)
  for (const s of child.members) s.current = child
}

// The separating loads act at one common point on the failed joint.
// Inverse effective mass includes both lever arms. Small covers can race
// ahead while the same work barely opens a joint between two main decks.
const axis = V(),
  dock = V(),
  r1 = V(),
  r2 = V(),
  l1 = V(),
  l2 = V(),
  dv = V(),
  gradient = V()
function transfer(link, tick) {
  const a = link.leaf.current,
    b = link.support.current
  axis.copy(link.direction).applyQuaternion(b.q)
  dock.subVectors(link.point, b.center).applyQuaternion(b.q).add(b.position)
  r1.subVectors(dock, a.position)
  r2.subVectors(dock, b.position)
  l1.crossVectors(r1, axis)
  l2.crossVectors(r2, axis)
  const k =
    1 / a.mass +
    1 / b.mass +
    l1.dot(rotateTensor(gradient, a.q, a.inv, l1)) +
    l2.dot(rotateTensor(gradient, b.q, b.inv, l2))
  const u = dv.subVectors(a.v, b.v).dot(axis) + l1.dot(a.omega) - l2.dot(b.omega)
  const before = (tick - link.tick) / link.ticks
  const after = (tick + 1 - link.tick) / link.ticks
  const ramp = (x) => x * x * (3 - 2 * x)
  const work = link.work * (ramp(after) ** 2 - ramp(before) ** 2)
  // A compressive closing speed may absorb some work, never create it.
  const separating = Math.max(0, u)
  const impulse = (2 * work) / (separating + Math.sqrt(separating * separating + 2 * k * work))
  a.v.addScaledVector(axis, impulse / a.mass)
  b.v.addScaledVector(axis, -impulse / b.mass)
  a.moment.addScaledVector(l1, impulse)
  b.moment.addScaledVector(l2, -impulse)
  rotateTensor(a.omega, a.q, a.inv, a.moment)
  rotateTensor(b.omega, b.q, b.inv, b.moment)
  link.impulse += impulse
  link.transferred += impulse * (u + 0.5 * k * impulse)
}
const change = new T.Quaternion(),
  middle = new T.Quaternion(),
  turnRate = V()
function turn(q, omega, dt) {
  const speed = omega.length()
  if (speed > 1e-15) {
    change.setFromAxisAngle(delta.copy(omega).divideScalar(speed), speed * dt)
    q.premultiply(change).normalize()
  }
}
function step(b) {
  b.position.addScaledVector(b.v, 1 / hz)
  // With torque removed, world angular momentum is fixed. Angular
  // velocity need not be fixed for an asymmetric antenna or truss.
  middle.copy(b.q)
  turn(middle, b.omega, 0.5 / hz)
  rotateTensor(turnRate, middle, b.inv, b.moment)
  turn(b.q, turnRate, 1 / hz)
  rotateTensor(b.omega, b.q, b.inv, b.moment)
}
function storeFrame(b, k) {
  const i = (k - b.first) * stride,
    data = b.keys
  b.position.toArray(data, i)
  b.q.toArray(data, i + 3)
  b.v.toArray(data, i + 7)
  cross
    .crossVectors(b.position, b.v)
    .multiplyScalar(b.mass)
    .add(b.moment)
    .toArray(data, i + 10)
}

const pos = V(),
  q = new T.Quaternion(),
  vel = V(),
  moment = V(),
  spin = V(),
  nextQ = new T.Quaternion(),
  temp = V()
function sample(s, t) {
  let b = s.body
  const time = Math.max(0, Math.min(b.score.limit, (t - b.score.start) * hz))
  while (time < b.first && b.parent) b = b.parent
  if (!b.parent) {
    s.offset.setScalar(0)
    s.rotation.identity()
    s.instant.setScalar(0)
    s.angular.setScalar(0)
    return s
  }
  if (b.sampleTime !== time) {
    const j = Math.min(b.end - 1, Math.floor(time))
    const i = (j - b.first) * stride,
      w = time - j,
      a = b.keys
    const vec = (v, k) => v.fromArray(a, i + k).lerp(temp.fromArray(a, i + k + stride), w)
    vec(pos, 0)
    q.fromArray(a, i + 3).slerp(nextQ.fromArray(a, i + 3 + stride), w)
    vec(vel, 7)
    vec(moment, 10).addScaledVector(cross.crossVectors(pos, vel), -b.mass)
    rotateTensor(spin, q, b.inv, moment)
    b.position.copy(pos)
    b.q.copy(q)
    b.v.copy(vel)
    b.omega.copy(spin)
    b.offset.copy(b.center).applyQuaternion(q).negate().add(pos)
    b.sampleTime = time
  }
  s.rotation.copy(b.q)
  s.offset.copy(b.offset)
  s.angular.copy(b.omega)
  s.instant.crossVectors(s.angular, delta.subVectors(s.center, b.center).applyQuaternion(b.q)).add(b.v)
  return s
}

// Build once and keep short, seekable inertial tracks per assembly.
// Until a joint fails all its sections share precisely the same transform.
export function fracture(grid, start, duration = span + 7 - start) {
  weigh(grid)
  const links = [],
    sites = grid.marks
  const limit = Math.ceil(duration * hz)
  const score = { start, limit, links }
  const root = weld(grid.sections, null, 0)
  const bodies = [root]
  function release(items, support, point, axis, at, duration, work) {
    const tick = Math.max(0, Math.ceil((at - start) * hz - 1e-7))
    const ticks = Math.max(2, Math.round(duration * hz))
    const members = Array.isArray(items) ? items : [items]
    const link = {
      members,
      leaf: members[0],
      support,
      point,
      direction: axis.clone().normalize(),
      work,
      tick,
      ticks,
      at: start + tick / hz,
      impulse: 0,
      transferred: 0,
    }
    for (const s of members) {
      s.at = link.at
      s.delay = ticks / hz
    }
    links.push(link)
    return link
  }
  function vent(part, p, axis, at, radius, exact = false) {
    if (at < part.at) part.at = at
    const slot = sites.some((s) => s.part === part.id) ? 4 : 0
    sites.push({
      p,
      axis: axis.clone().normalize(),
      at,
      radius,
      part: part.id,
      serial: sites.length,
      exact,
      slot,
    })
  }
  function solve() {
    links.sort((a, b) => a.tick - b.tick)
    for (const e of links) {
      const parent = e.leaf.body
      const left = new Set(e.members)
      if (
        parent !== e.support.body ||
        e.members.some((s) => s.body !== parent) ||
        left.has(e.support) ||
        left.size !== e.members.length
      )
        throw Error('Invalid fracture joint ' + e.leaf.name)
      parent.end = e.tick
      e.free = weld(e.members, parent, e.tick)
      e.back = weld(
        parent.members.filter((x) => !left.has(x)),
        parent,
        e.tick,
      )
      bodies.push(e.free, e.back)
    }
    for (const s of grid.sections) {
      s.current = root
      s.sample = sample
    }
    for (const b of bodies) {
      b.score = score
      b.end ??= limit
      b.keys = new Float64Array((b.end - b.first + 1) * stride)
      b.offset = V()
    }
    let next = 0
    const acting = [],
      moving = new Set([root])
    for (let k = 0; k <= limit; k++) {
      while (next < links.length && links[next].tick === k) {
        const link = links[next++],
          prior = link.free.parent
        storeFrame(prior, k)
        moving.delete(prior)
        for (const b of [link.free, link.back]) {
          inherit(b, prior)
          moving.add(b)
        }
        acting.push(link)
      }
      for (const b of moving) storeFrame(b, k)
      if (k === limit) break
      for (let i = acting.length - 1; i >= 0; i--) {
        const e = acting[i]
        if (k >= e.tick + e.ticks) acting.splice(i, 1)
        else transfer(e, k)
      }
      for (const b of moving) step(b)
    }
    for (const s of grid.sections) delete s.current
    grid.score = score
    grid.mass = root.mass
    grid.bodies = bodies
    return grid
  }
  return { release, vent, solve }
}
