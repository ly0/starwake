// Solver input comes from the meshes still on this grid at the instant
// the host retires the target. All lengths are km. Remove the sector
// translation before computing moments (the berth may be far off-axis).
import * as T from 'three'
import { fracture } from './siege/momentum.js'
import { detach } from './siege/spall.js'

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const M = () => new T.Matrix4()
const shift = (v) => M().makeTranslation(v.x, v.y, v.z)
export const fallSeconds = 31

// Each entry denotes a real subassembly on one of the two XL castings.
// A complete bank stays welded, including its machine rooms, until the
// shared span gives. Smaller locks and lifts are then able to break away.
const arrangements = {
  5334: {
    banks: [
      [1, 2, 3, 4, 13, 14, 15],
      [5, 6, 7, 8, 16, 17, 18],
    ],
    center: [9, 10, 11, 12],
  },
  5340: {
    banks: [
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      [11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
    ],
    center: [21, 22],
  },
}

// Find a vent facing the incoming fire on this section, using an actual face and normal.
// Looking at it from another camera must never move the source.
function ventPoint(part, incoming, bias) {
  const g = part.mesh.geometry,
    p = g.attributes.position,
    ix = g.index
  const a = V(),
    b = V(),
    c = V(),
    normal = V(),
    point = V(),
    axis = V()
  const normalMatrix = new T.Matrix3().getNormalMatrix(part.base)
  let best = -Infinity
  const step = 3 * Math.max(1, Math.floor(ix.count / 2100))
  const width = Math.max(1, part.bounds.getSize(V()).length())
  for (let i = 0; i < ix.count; i += step) {
    a.fromBufferAttribute(p, ix.getX(i))
    b.fromBufferAttribute(p, ix.getX(i + 1))
    c.fromBufferAttribute(p, ix.getX(i + 2))
    T.Triangle.getNormal(a, b, c, normal)
    if (normal.lengthSq() < 0.5) continue
    normal.applyNormalMatrix(normalMatrix)
    a.add(b)
      .add(c)
      .multiplyScalar(1 / 3)
      .applyMatrix4(part.base)
    const score = normal.dot(incoming) * 0.78 + a.dot(incoming) / width - (a.distanceTo(bias) / width) * 0.53
    if (score > best) {
      best = score
      point.copy(a)
      axis.copy(normal)
    }
  }
  return { point, axis }
}

export function splitInstallation(body, variant, origin, { point: contact, normal, origin: muzzle }, plate) {
  const layout = arrangements[variant]
  if (!layout || body.children.length !== layout.banks.flat().length + layout.center.length + 1) return
  body.updateWorldMatrix(true, true)
  const relative = shift(origin.clone().negate())
  const parent = body.matrixWorld.clone().invert().multiply(shift(origin))
  const sections = [],
    components = []
  for (const mesh of body.children) {
    if (!mesh.isMesh || !mesh.geometry.index) return
    const id = sections.length,
      base = M().multiplyMatrices(relative, mesh.matrixWorld)
    const box = mesh.geometry.boundingBox
    const bounds = box.clone().applyMatrix4(base)
    const ext = box.getSize(V())
    // Use oriented enclosure volumes as mass estimates. The inertia frame
    // follows each cast section, including an off-axis rotating antenna.
    const matrix = base.clone().scale(ext)
    if (Math.abs(matrix.determinant()) < 1e-8) return
    const pier = mesh.name.startsWith('接驳廊')
    components.push({ key: pier ? 'ring' : 'deck', bounds, matrix, part: id })
    sections.push({
      mesh,
      base,
      bounds,
      id,
      name: mesh.name,
      pier,
      center: V(),
      offset: V(),
      rotation: new T.Quaternion(),
      instant: V(),
    })
  }
  const grid = { sections, components, marks: [] }
  const motion = fracture(grid, 0, fallSeconds)
  const hub = sections[0]
  const lateral = V(1).transformDirection(body.matrixWorld)
  const up = V(0, 0, 1).transformDirection(body.matrixWorld)
  const front = V(0, 1, 0).transformDirection(body.matrixWorld)
  const hit = contact.clone().sub(origin)
  const coming = muzzle.clone().sub(contact).normalize()
  const sites = []
  const vents = (part, pt, dir, time, scale, primary = false) => {
    sites.push({ part, point: pt, axis: dir, at: time, scale, primary })
  }
  // Coolant leaks detach with the moving deck before expanding into
  // vacuum. These carry no ignition light and eject no armour.
  const leak = (part, direction, bias, at, scale) => {
    const { point, axis } = ventPoint(part, direction.clone().normalize(), bias)
    sites.push({ part, point, axis, at, scale, cold: true })
  }
  // A failed joint transfers a finite impulse at one common point. Large
  // trunks open slowly. The fast bodies are low-mass outer airlocks.
  function joint(parts, support, axis, time, duration, speed) {
    const own = parts.reduce((v, m) => v + m.mass, 0)
    const reduced = (own * support.mass) / (own + support.mass)
    const point = parts[0].center.clone().lerp(support.center, 0.46)
    motion.release(parts, support, point, axis, time, duration, 0.5 * reduced * speed * speed)
  }
  const banks = layout.banks
    .map((ids, i) => {
      const parts = ids.map((j) => sections[j])
      const side = i ? 1 : -1
      const near = parts.reduce((a, b) =>
        a.center.distanceToSquared(hit) < b.center.distanceToSquared(hit) ? a : b,
      )
      return { parts, side, dist: near.center.distanceTo(hit) }
    })
    .sort((a, b) => a.dist - b.dist)
  const start =
    sections.find((s) => s.mesh === plate) ??
    sections.reduce((a, b) => (a.bounds.distanceToPoint(hit) <= b.bounds.distanceToPoint(hit) ? a : b))
  vents(start, hit, normal.clone(), 0, 1.29, true)
  leak(start, normal.clone().addScaledVector(up, 0.58), hit, 0.91, 0.73)
  for (const [i, { parts, side, dist }] of banks.entries()) {
    const support = parts[0],
      direction = lateral.clone().multiplyScalar(side)
    const split = 2.84 + Math.min(3, dist * 0.022) + i * 2.83
    joint(parts, hub, direction.clone().addScaledVector(up, side * 0.49), split, 2.67, i === 0 ? 3.31 : 2.68)
    const inner = ventPoint(support, coming, hub.center)
    vents(support, inner.point, inner.axis, split - 0.37, 1.02)
    const outer = ventPoint(parts[1], coming, hit)
    vents(parts[1], outer.point, outer.axis, split + 1.76, 0.77)
    leak(parts[1], up.clone().addScaledVector(coming, 0.88), hit, split + 2.88, 0.79)
    const locks = parts
      .filter((p) => p.pier)
      .sort((a, b) => a.center.distanceToSquared(hit) - b.center.distanceToSquared(hit))
    for (const [n, p] of locks.entries()) {
      const axis = p.center.clone().sub(support.center).normalize().addScaledVector(direction, 0.17)
      const at = split + 0.74 + n * 1.53
      joint([p], support, axis, at, 0.57, 1.19 + n * 0.37)
      const spot = ventPoint(p, coming, hit)
      vents(p, spot.point, spot.axis, at, 0.48 + 0.053 * n)
    }
    if (variant === 5340) {
      const foot = parts[3]
      joint(
        [foot],
        support,
        up
          .clone()
          .negate()
          .addScaledVector(front, side * 0.21),
        split + 5.31,
        2.14,
        1.78,
      )
      const spot = ventPoint(foot, coming, hub.center)
      vents(foot, spot.point, spot.axis, split + 5.27, 1.14)
      leak(foot, up.clone().negate().addScaledVector(coming, 0.54), hub.center, split + 6.48, 0.68)
      // The exposed launch halls peel off after the support beneath
      // them. They keep the parent's motion at the instant of failure.
      const hangar = parts[2]
      const peel = hangar.center.clone().sub(support.center).normalize().addScaledVector(front, 0.52)
      joint([hangar], support, peel, split + 7.4, 2.63, 1.98)
      const upper = ventPoint(hangar, coming, support.center)
      vents(hangar, upper.point, upper.axis, split + 7.25, 0.94)
      leak(hangar, front.clone().addScaledVector(up, 0.57), hangar.center, split + 8.2, 0.91)
    }
  }
  // The centre span and the transmitting array remain together until
  // the final supply trunk lets go. Nothing is accelerated by gravity here.
  for (const [i, id] of layout.center.entries()) {
    const part = sections[id]
    const axis = part.center.clone().sub(hub.center).normalize().addScaledVector(front, 0.58)
    const at = 8.3 + i * 2.21
    joint([part], hub, axis, at, 1.73, 2.18 + 0.29 * i)
    const spot = ventPoint(part, coming, hit)
    vents(part, spot.point, spot.axis, at, i ? 0.68 : 1.21)
  }
  const seam = ventPoint(hub, coming, hit)
  vents(hub, seam.point, seam.axis, 1.51, 0.79)
  leak(hub, front.clone().addScaledVector(coming, 0.83), hit, 9.58, 1.21)
  motion.solve()
  for (const site of sites) {
    const localAxis = site.axis
    site.wall = true
    site.radius = site.scale * 8.24
    site.exact = site.primary
    site.emit = (t) => {
      const parcel = detach(site.part, site.point, localAxis, t)
      parcel.p.add(origin)
      return parcel
    }
    const release = site.emit(site.at)
    site.p = release.p
    site.axis = release.axis
    site.velocity = release.velocity
  }
  const matrix = M()
  function move(age) {
    for (const part of sections) {
      part.sample(part, age)
      matrix.makeRotationFromQuaternion(part.rotation).setPosition(part.offset)
      part.mesh.matrixAutoUpdate = false
      part.mesh.matrix.multiplyMatrices(parent, matrix).multiply(part.base)
      part.mesh.matrixWorldNeedsUpdate = true
    }
  }
  return { grid, sites, move }
}
