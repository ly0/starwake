import * as T from 'three'

// Art is calibrated along +X (bow), Y (dorsal), Z (starboard). Work in
// metres / ship length so the same sockets survive banking, zoom and LOD.
// Only rigid plating participates. Lights, wakes and shields have no mass.
const indices = new WeakMap()
const block = 64 * 3
function clusters(geo) {
  let cached = indices.get(geo)
  if (cached) return cached
  const vertices = geo.attributes.position
  const raw = vertices.array,
    index = geo.index?.array,
    count = index?.length || vertices.count
  const ranges = []
  const bounds = new T.Box3()
  const v = new T.Vector3()
  for (let i = 0; i + 2 < count; i += block) {
    const end = Math.min(count, i + block)
    const box = new T.Box3()
    for (let k = i; k < end; k++) {
      const n = index ? index[k] : k
      if (vertices.itemSize === 3 && !vertices.normalized && !vertices.isInterleavedBufferAttribute)
        v.fromArray(raw, n * 3)
      else v.fromBufferAttribute(vertices, n)
      box.expandByPoint(v)
    }
    ranges.push({ i, end, box })
    bounds.union(box)
  }
  cached = { bounds, ranges, index, vertices }
  indices.set(geo, cached)
  return cached
}
const v1 = new T.Vector3(),
  v2 = new T.Vector3(),
  v3 = new T.Vector3(),
  tip = new T.Vector3()
const local = new T.Ray(),
  at = new T.Vector3(),
  normal = new T.Vector3()
function punch(ray, parts) {
  let travel = Infinity,
    closest
  for (const m of parts) {
    local.copy(ray).applyMatrix4(m.inv)
    const { vertices, index, bounds, ranges } = m.data
    if (!local.intersectsBox(bounds)) continue
    for (const { i, end, box } of ranges) {
      if (!local.intersectsBox(box)) continue
      for (let j = i; j + 2 < end; j += 3) {
        v1.fromBufferAttribute(vertices, index ? index[j] : j)
        v2.fromBufferAttribute(vertices, index ? index[j + 1] : j + 1)
        v3.fromBufferAttribute(vertices, index ? index[j + 2] : j + 2)
        if (!local.intersectTriangle(v1, v2, v3, false, tip)) continue
        at.copy(tip).applyMatrix4(m.toShip)
        const d = at.distanceToSquared(ray.origin)
        if (d >= travel) continue
        travel = d
        T.Triangle.getNormal(v1, v2, v3, normal).applyMatrix3(m.norm).normalize()
        if (normal.dot(ray.direction) > 0) normal.negate()
        closest ??= { point: new T.Vector3(), normal: new T.Vector3() }
        if (m.fixture) closest.part = m
        closest.point.copy(at)
        closest.normal.copy(normal)
      }
    }
  }
  return closest
}
function rigid(n) {
  return (
    n.isMesh &&
    !n.userData?.moving &&
    !n.material?.transparent &&
    n.material?.isMeshStandardMaterial &&
    n.geometry?.attributes?.normal &&
    n.geometry?.attributes?.position?.count
  )
}
// Mesh IDs change when an asynchronous hull or new level of detail replaces
// the silhouette. Check only the public group hierarchy between contacts.
function revision(art) {
  if (!art) return 0
  const body = art.children[0]
  return (body?.id || 0) * 1024 + art.children.length * 16 + (body?.children.length || 0)
}
const cache = new WeakMap()
export function surfaceOf(art) {
  if (!art) return null
  const rev = revision(art)
  const current = cache.get(art)
  if (current?.rev === rev) return current.surface
  const parts = []
  const hull = new T.Box3()
  const toDeck = new T.Matrix4().makeScale(0.1, 0.1, 0.1)
  art.traverseVisible((mesh) => {
    if (!rigid(mesh)) return
    const toShip = new T.Matrix4()
    for (let cur = mesh; cur && cur !== art; cur = cur.parent) {
      if (cur.matrixAutoUpdate) cur.updateMatrix()
      toShip.premultiply(cur.matrix)
    }
    toShip.premultiply(toDeck)
    const inv = toShip.clone().invert(),
      norm = new T.Matrix3().getNormalMatrix(toShip)
    const data = clusters(mesh.geometry)
    hull.union(data.bounds.clone().applyMatrix4(toShip))
    parts.push({ data, toShip, inv, norm })
  })
  const surface = parts.length && !hull.isEmpty() ? build(parts, hull) : null
  cache.set(art, { rev, surface })
  return surface
}

function build(parts, hull) {
  const mid = hull.getCenter(new T.Vector3())
  const size = hull.getSize(new T.Vector3())
  const reach = Math.max(1, size.length() * 1.3)
  const ray = new T.Ray()
  const cast = (aim, out) => {
    ray.origin.copy(aim).addScaledVector(out, reach)
    ray.direction.copy(out).negate()
    return punch(ray, parts)
  }
  const bank = new Map()
  const onDeck = new T.Vector3()
  // Opposite broadside batteries share a high slot. Only the exposed
  // half fires. The breech and the turret head use separate matrices.
  function mount(slot, side = 1) {
    const k = slot * 2 + (side < 0 ? 1 : 0)
    if (bank.has(k)) return bank.get(k)
    const rank = slot >> 1
    const x = 0.17 - rank * 0.098
    const wing = slot % 2 === 0 ? 1 : -1
    const outward = new T.Vector3(0, side, 0)
    // Compute in a fixed order. Removing one gun must not move the other
    // sockets. Thin vanes and through-holes require a second bearing.
    if (k > 0 && !bank.has(k - 1)) mount((k - 1) >> 1, (k - 1) % 2 === 1 ? -1 : 1)
    let pad,
      best = -Infinity
    const offsets = [
      [0, 0.058],
      [0, 0.033],
      [0, 0.085],
      [0.024, 0.045],
      [-0.024, 0.04],
      [0, 0.014],
      [0.035, 0.016],
      [-0.035, 0.018],
      [0.014, 0.11],
      [-0.03, 0.13],
      [0.051, 0.063],
      [-0.051, 0.05],
      [0.016, 0],
      [-0.03, 0],
      [0, 0],
    ]
    // A ring or an open truss can have no plating near the centreline.
    // Search the broad outer spars only if the normal sockets would overlap.
    let clearance = 0
    function trySocket(dx, v) {
      onDeck.set(x + dx, 0, wing * v)
      const candidate = cast(onDeck, outward)
      if (!candidate) return false
      let gap = 0.05
      for (const used of bank.values()) if (used) gap = Math.min(gap, used.point.distanceTo(candidate.point))
      const support = side * candidate.normal.y
      const score = Math.min(0.039, gap) * 120 + 0.73 * support - Math.abs(dx) * 4
      if (score > best) {
        pad = candidate
        best = score
        clearance = gap
      }
      return gap >= 0.04 && support > 0.79
    }
    for (const [dx, v] of offsets) if (trySocket(dx, v)) break
    if (clearance < 0.031) {
      outer: for (const dx of [0, 0.026, -0.026, 0.054, -0.054, 0.084, -0.084]) {
        for (const span of [0.28, 0.21, 0.35, 0.42, 0.47]) if (trySocket(dx, span * size.z)) break outer
      }
    }
    bank.set(k, pad)
    return pad
  }
  function strike(direction, seed) {
    const t = seed * 2.399963
    const aim = new T.Vector3(0.178 * Math.sin(t), 0.018 * Math.sin(3.43 * t), 0.04 * Math.cos(t))
    let point = cast(aim, direction)
    if (!point) point = cast(aim.set(0, 0, 0), direction)
    if (!point) point = cast(mid, direction)
    // A split or ring hull can have empty space straight through its centre.
    // A ray through an actual vertex gives us an exterior point on that hull.
    if (!point) {
      const { vertices } = parts[0].data
      aim.fromBufferAttribute(vertices, (Math.abs(seed) * 113) % vertices.count).applyMatrix4(parts[0].toShip)
      point = cast(aim, direction) || { point: aim, normal: direction.clone() }
    }
    return point
  }
  // For distributed wear with no observed bearing, survey the actual skin.
  // A miss (a pylon gap, for example) is useful to the caller.
  function survey(x, y, z, outward) {
    return cast(new T.Vector3(x, y, z).multiply(size).add(mid), outward)
  }
  // Sight an optical axis in normalised hull coordinates. Unlike strike(),
  // this probe must preserve a miss through a pylon gap.
  function bore(point, outward) {
    return cast(point, outward)
  }
  function intercept(origin, direction) {
    ray.origin.copy(origin)
    ray.direction.copy(direction).normalize()
    return punch(ray, parts)
  }
  // A ship without a replicated fitting still fires from a stable pair
  // of sockets. The shot sequence must never scatter a muzzle over the skin.
  function muzzle(direction, mask = 0) {
    const slot = mask ? Math.min(7, 31 - Math.clz32(mask & -mask)) : 0
    const side = direction.y >= 0 ? 1 : -1
    for (const bank of [side, -side]) {
      const pad = mount(slot, bank)
      if (!pad || pad.normal.dot(direction) < 0.018) continue
      const from = pad.point.clone().addScaledVector(direction, 0.00001)
      if (!intercept(from, direction)) return pad
    }
    // The deck batteries can be masked by a wing. Use the exposed
    // face of a fixed axial sight line for this slot.
    return (
      bore(new T.Vector3(0.16, 0.017 * side, slot % 2 ? -0.037 : 0.037), direction) || strike(direction, slot)
    )
  }
  return { mount, strike, size, survey, bore, intercept, muzzle, bow: hull.max.x }
}

const orientation = new T.Quaternion(),
  bearing = new T.Vector3()
const stamps = new WeakMap()

// This is the exact contact already used by the transient impact. A
// marker from a retired LOD cannot be applied to the new triangle mesh.
export function armourContact(fx, surface) {
  const hit = stamps.get(fx)?.hit
  return hit?.surface === surface ? hit.contact : null
}
export function pointOnHull(fx, body, art, outward, length, origin, out, axis) {
  const surface = surfaceOf(art)
  if (!surface) return false
  const slot = origin ? 'muzzle' : 'hit'
  let track = stamps.get(fx)
  if (!track) {
    track = {}
    stamps.set(fx, track)
  }
  let placement = track[slot]
  if (placement?.surface !== surface) {
    bearing.copy(outward).applyQuaternion(orientation.copy(body.quaternion).invert())
    if (bearing.lengthSq() < 0.001) bearing.set(0, 1, 0)
    else bearing.normalize()
    const contact = origin ? surface.muzzle(bearing, fx.bank) : surface.strike(bearing, fx.seq)
    placement = track[slot] = { surface, contact }
  }
  const { normal, point } = placement.contact
  out.copy(point).multiplyScalar(length).applyQuaternion(body.quaternion).add(body.position)
  axis.copy(normal).applyQuaternion(body.quaternion)
  return true
}

// Stations, orbital batteries and industrial structures are not scaled
// ships. Preserve their visible LOD, animated joints and instance matrices.
// Retain a contact in the impacted part's own frame for lingering damage.
const fixtures = new WeakMap()
const probe = new T.Ray()
function fixtureParts(art) {
  const parts = []
  art.traverseVisible((node) => {
    if (!node.isMesh || node.isSkinnedMesh || !node.geometry?.attributes.position) return
    const mat = node.material
    if (!mat || mat.transparent || mat.depthWrite === false || mat.visible === false) return
    const data = clusters(node.geometry)
    const add = (toShip, index) => {
      if (Math.abs(toShip.determinant()) < 1e-29) return
      parts.push({
        fixture: node,
        index,
        data,
        toShip,
        inv: toShip.clone().invert(),
        norm: new T.Matrix3().getNormalMatrix(toShip),
      })
    }
    if (node.isInstancedMesh) {
      for (let i = 0; i < node.count; i++) {
        const world = new T.Matrix4()
        node.getMatrixAt(i, world)
        add(world.premultiply(node.matrixWorld), i)
      }
    } else add(node.matrixWorld.clone())
  })
  return parts
}
function attached(node, art) {
  for (let obj = node; obj && obj.visible; obj = obj.parent) if (obj === art) return true
  return false
}
function attachment(slot, art, out, axis) {
  if (!slot || !attached(slot.node, art)) return false
  const world = slot.node.matrixWorld.clone()
  if (slot.index != null) {
    if (slot.index >= slot.node.count) return false
    const pose = new T.Matrix4()
    slot.node.getMatrixAt(slot.index, pose)
    world.multiply(pose)
  }
  out.copy(slot.point).applyMatrix4(world)
  axis.copy(slot.normal).applyNormalMatrix(new T.Matrix3().getNormalMatrix(world))
  return true
}
function castVisible(parts, aim) {
  probe.direction.subVectors(aim, probe.origin).normalize()
  if (probe.direction.lengthSq() < 0.01) return null
  return punch(probe, parts)
}
export function fixturePoint(fx, body, source, outward, origin, out, axis) {
  const art = body?.userData?.solid
  if (!art) return false
  art.updateWorldMatrix(true, true)
  const key = origin ? 'emitter' : 'plate'
  let track = fixtures.get(fx)
  if (!track) {
    track = {}
    fixtures.set(fx, track)
  }
  if (attachment(track[key], art, out, axis)) return true

  const parts = fixtureParts(art)
  if (!parts.length) return false
  probe.origin.copy(body.position).addScaledVector(outward, Math.max(1, body.scale.x) * 4)
  if (source && source.distanceToSquared(body.position) > 1e-10) probe.origin.copy(source)
  const sight = body.position.clone()
  let hit = castVisible(parts, sight)
  if (!hit) {
    // A wheel is hollow. Aim through the largest real panel instead
    // of accepting a sphere contact in its central gap.
    let best = -1,
      panel
    for (const part of parts) {
      const box = part.data.bounds
      const area = box.getSize(v1).applyMatrix3(new T.Matrix3().setFromMatrix4(part.toShip)).lengthSq()
      if (area > best) {
        best = area
        panel = part
      }
    }
    panel.data.bounds.getCenter(sight).applyMatrix4(panel.toShip)
    hit = castVisible(parts, sight)
    if (!hit) {
      const { vertices, index } = panel.data
      for (let i = 0; i < 3; i++) {
        const count = index?.length || vertices.count
        const first = 3 * Math.floor(((i + 1) * count) / 12)
        if (first + 2 >= count) break
        sight.setScalar(0)
        for (let j = first; j < first + 3; j++)
          sight.add(v1.fromBufferAttribute(vertices, index ? index[j] : j))
        sight.multiplyScalar(1 / 3).applyMatrix4(panel.toShip)
        hit = castVisible(parts, sight)
        if (hit) break
      }
    }
  }
  if (!hit) return false
  const { part } = hit
  track[key] = {
    node: part.fixture,
    index: part.index,
    point: hit.point.clone().applyMatrix4(part.inv),
    normal: hit.normal.clone().applyNormalMatrix(new T.Matrix3().getNormalMatrix(part.inv)),
  }
  out.copy(hit.point)
  axis.copy(hit.normal)
  return true
}
