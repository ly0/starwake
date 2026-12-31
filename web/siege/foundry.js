import * as T from 'three'
import { V, dice } from './course.js'

// Local coordinates are kilometres. A block owns its conduits, armour,
// pressure walls and running lights. Releasing the block moves all four.
export const finish = {
  iron: 0,
  plate: 1,
  ceramic: 2,
  safety: 3,
  carbon: 4,
  nickel: 5,
  louvre: 6,
  deck: 7,
  ice: 8,
  amber: 9,
  red: 10,
  city: 11,
  well: 12,
  cut: 13,
  arc: 14,
  copper: 15,
  pipe: 16,
  enamel: 17,
  number: 32,
  warning: 64,
}
export const tau = Math.PI * 2
export const Z = V(0, 0, 1)
export const X = V(1)
export const Y = V(0, 1)
const unit = new T.Quaternion()
export const turn = (r, axis = Z) => new T.Quaternion().setFromAxisAngle(axis, r)
export function triad(x, y, z) {
  return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, z))
}

function armour() {
  const vertices = []
  const layers = []
  // Cropped shoulders and two separate rolled edges. The bevels are solid,
  // also present in the light pass and the weapon intersection mesh.
  for (const [h, r, k] of [
    [-0.5, 0.474, 0.078],
    [-0.438, 0.5, 0.09],
    [0.438, 0.5, 0.09],
    [0.5, 0.474, 0.078],
  ]) {
    const ring = []
    for (const [x, y] of [
      [r, -r + k],
      [r, r - k],
      [r - k, r],
      [-r + k, r],
      [-r, r - k],
      [-r, -r + k],
      [-r + k, -r],
      [r - k, -r],
    ])
      ring.push([x, y, h])
    layers.push(ring)
  }
  for (let j = 0; j < 3; j++) {
    const a = layers[j],
      b = layers[j + 1]
    for (let i = 0; i < 8; i++) {
      const k = (i + 1) % 8
      vertices.push(...a[i], ...a[k], ...b[k], ...a[i], ...b[k], ...b[i])
    }
  }
  for (let i = 1; i < 7; i++)
    vertices.push(
      ...layers[0][0],
      ...layers[0][i + 1],
      ...layers[0][i],
      ...layers[3][0],
      ...layers[3][i],
      ...layers[3][i + 1],
    )
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.computeVertexNormals()
  return g
}

// Revolve a bevelled radial cross section. Unit X is the ring axis' radial
// direction, Y is tangent. Do not approximate a rim by intersecting boxes.
function arcStock(key) {
  const [, ratio, width] = key.split('/').map(Number)
  const r = ratio,
    span = width
  const contour = [
    [-0.44, -0.5],
    [0.44, -0.5],
    [0.5, -0.415],
    [0.5, 0.415],
    [0.44, 0.5],
    [-0.44, 0.5],
    [-0.5, 0.415],
    [-0.5, -0.415],
  ]
  function slice(s) {
    const a = (s - 0.5) * span
    return contour.map(([x, h]) => [(x + r) * Math.cos(a) - r, (x + r) * Math.sin(a), h])
  }
  const points = []
  const steps = Math.max(3, Math.ceil(span * 27))
  let a = slice(0)
  for (let i = 1; i < 7; i++) points.push(...a[0], ...a[i], ...a[i + 1])
  for (let j = 1; j <= steps; j++) {
    const b = slice(j / steps)
    for (let i = 0; i < a.length; i++) {
      const k = (i + 1) % a.length
      points.push(...a[i], ...b[i], ...b[k], ...a[i], ...b[k], ...a[k])
    }
    a = b
  }
  for (let i = 1; i < 7; i++) points.push(...a[0], ...a[i + 1], ...a[i])
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.computeVertexNormals()
  return g
}
const library = new Map()
function shape(key) {
  if (library.has(key)) return library.get(key)
  let g
  if (key === 'box') g = new T.BoxGeometry()
  else if (key === 'plate') g = armour()
  else if (key.startsWith('arc/')) g = arcStock(key)
  else if (key === 'rod') g = new T.CylinderGeometry(0.5, 0.5, 1, 8).rotateX(Math.PI / 2)
  else {
    const profile =
      key === 'cask'
        ? [
            [0, -0.5],
            [0.342, -0.5],
            [0.47, -0.46],
            [0.5, -0.41],
            [0.5, 0.41],
            [0.47, 0.46],
            [0.342, 0.5],
            [0, 0.5],
          ]
        : key === 'lip'
          ? [
              [0.371, -0.5],
              [0.48, -0.5],
              [0.5, -0.39],
              [0.5, 0.37],
              [0.474, 0.5],
              [0.367, 0.5],
              [0.35, 0.37],
              [0.35, -0.38],
              [0.371, -0.5],
            ]
          : [
              [0.43, -0.5],
              [0.5, -0.5],
              [0.5, 0.5],
              [0.43, 0.5],
              [0.43, -0.5],
            ]
    g = new T.LatheGeometry(
      profile.map(([r, z]) => new T.Vector2(r, z)),
      key === 'cask' ? 14 : key === 'lip' ? 32 : 24,
    )
    g.rotateX(Math.PI / 2)
  }
  const p = g.attributes.position,
    ix = g.index
  const points = Array.from({ length: p.count }, (_, i) => V().fromBufferAttribute(p, i))
  const faces = ix ? Array.from(ix.array, (i) => points[i]) : points
  g.computeBoundingBox()
  const item = { geometry: g, faces, box: g.boundingBox }
  library.set(key, item)
  return item
}

function boundsFor(node) {
  const bounds = node.bounds.makeEmpty()
  for (const item of node.items) bounds.union(item.bounds)
  return node
}
function split(items) {
  const n = boundsFor({ bounds: new T.Box3(), items })
  if (items.length <= 8) return n
  const size = n.bounds.getSize(V())
  const k = size.x > size.y && size.x > size.z ? 'x' : size.y > size.z ? 'y' : 'z'
  items.sort((a, b) => a.bounds.min[k] + a.bounds.max[k] - b.bounds.min[k] - b.bounds.max[k])
  const mid = items.length >> 1
  n.children = [split(items.slice(0, mid)), split(items.slice(mid))]
  n.items = null
  return n
}

// The cutter uses the same triangles as the draw pass, including handrails
// around the open bays. A ray down a bore or between spokes may miss.
export function tracer(grid) {
  const root = split(grid.components.slice()),
    ray = new T.Ray(),
    local = new T.Ray()
  const hit = V(),
    normal = V(),
    best = V(),
    normalMatrix = new T.Matrix3()
  let length, found, owner
  function walk(node) {
    if (!ray.intersectsBox(node.bounds)) return
    if (node.children) {
      for (const child of node.children) walk(child)
      return
    }
    for (const item of node.items) {
      if (owner !== undefined && item.part !== owner) continue
      if (!ray.intersectsBox(item.bounds)) continue
      item.inv ??= item.matrix.clone().invert()
      local.copy(ray).applyMatrix4(item.inv)
      const points = shape(item.key).faces
      for (let i = 0; i < points.length; i += 3) {
        const a = points[i],
          b = points[i + 1],
          c = points[i + 2]
        if (!local.intersectTriangle(a, b, c, false, hit)) continue
        hit.applyMatrix4(item.matrix)
        const distance = ray.origin.distanceToSquared(hit)
        if (distance >= length || distance < 1e-12) continue
        best.copy(hit)
        found = item
        length = distance
        T.Triangle.getNormal(a, b, c, normal)
          .applyMatrix3(normalMatrix.getNormalMatrix(item.matrix))
          .normalize()
        if (normal.dot(ray.direction) > 0) normal.negate()
      }
    }
  }
  // Only query the intact structure. Shots are interlocked before the
  // first joint releases. Detached bodies have their own inertial frame.
  return (start, heading, reach = Infinity, section) => {
    owner = section
    ray.origin.copy(start)
    ray.direction.copy(heading).normalize()
    length = reach * reach
    found = null
    walk(root)
    if (!found) return null
    return {
      point: best.clone(),
      normal: normal.clone(),
      range: Math.sqrt(length),
      part: found.part,
      material: found.paint,
    }
  }
}

export function workshop() {
  const components = [],
    sections = [],
    groups = new Map()
  const marks = []
  let current
  function section(name, center, at, velocity = V(), spin = V(), delay = 0.18) {
    current = {
      id: sections.length,
      name,
      center: center.clone(),
      at,
      velocity: velocity.clone(),
      spin: spin.clone(),
      delay,
      instant: V(),
      step: 0,
      omega: spin.length(),
      axis: spin.clone().normalize(),
      rotation: unit.clone(),
      offset: V(),
    }
    sections.push(current)
    return current
  }
  function piece(key, p, size, paint, orientation = unit, detail = false) {
    const matrix = new T.Matrix4().compose(p, orientation, size)
    const stock = shape(key)
    const bounds = stock.box.clone().applyMatrix4(matrix)
    const item = { key, matrix, bounds, paint, part: current.id, seed: dice(289 + components.length * 79) }
    components.push(item)
    const id = key + (detail ? '-fine' : '')
    if (!groups.has(id)) groups.set(id, [])
    groups.get(id).push(item)
  }
  function beam(a, b, width, paint, round = false, detail = false) {
    const dir = b.clone().sub(a)
    const span = dir.length()
    if (span < 1e-6) return
    const angle = new T.Quaternion().setFromUnitVectors(Z, dir.multiplyScalar(1 / span))
    piece(
      round ? 'rod' : 'box',
      a.clone().lerp(b, 0.5),
      V(width, width, span + width * 0.031),
      paint,
      angle,
      detail,
    )
  }
  function mark(p, axis, at, radius, serial = marks.length) {
    marks.push({ p, axis: axis.normalize(), at, radius, serial, part: current.id })
  }
  function frame(origin, orientation = unit) {
    const at = (x = 0, y = 0, z = 0) => V(x, y, z).applyQuaternion(orientation).add(origin)
    const dir = (x, y, z) => V(x, y, z).applyQuaternion(orientation)
    const unitShape =
      (key) =>
      (x, y, z, l, w, h, paint, detail = false, angle) => {
        piece(
          key,
          at(x, y, z),
          V(l, w, h),
          paint,
          angle ? orientation.clone().multiply(angle) : orientation,
          detail,
        )
      }
    const arc = (r, z, w, h, span, paint, detail = false) => {
      piece(
        'arc/' + (r / w).toFixed(6) + '/' + span.toFixed(6),
        at(r, 0, z),
        V(w, w, h),
        paint,
        orientation,
        detail,
      )
    }
    const line = (a, b, w, c, pipe = false, detail = false) => beam(at(...a), at(...b), w, c, pipe, detail)
    return {
      at,
      dir,
      arc,
      box: unitShape('box'),
      slab: unitShape('plate'),
      tank: unitShape('cask'),
      round: unitShape('rod'),
      hoop: unitShape('ring'),
      lip: unitShape('lip'),
      line,
      sub: (x, y, z, q = unit) => frame(at(x, y, z), orientation.clone().multiply(q)),
    }
  }
  return { section, frame, piece, beam, mark, sections, components, groups, marks }
}

// Constant thrust up to release, then constant linear and angular velocity.
// Integrate analytically so reverse seeking does not run a second simulation.
export function coast(age, duration) {
  return age <= 0 ? 0 : age < duration ? (0.5 * age * age) / duration : age - 0.5 * duration
}
export function pose(section, t) {
  const { center, rotation, axis, omega, offset, velocity, delay } = section
  const seconds = coast(t - section.at, delay)
  if (seconds > 0 && omega > 0) rotation.setFromAxisAngle(axis, omega * seconds)
  else rotation.identity()
  const change = section.kick || velocity
  offset.copy(center).applyQuaternion(rotation).negate().add(center).addScaledVector(change, seconds)
  section.instant.copy(change).multiplyScalar(T.MathUtils.clamp((t - section.at) / delay, 0, 1))
  for (let i = 0; i < section.step; i++) {
    const wave = section.history[i]
    const age = t - wave.at
    if (age <= 0) break
    offset.addScaledVector(wave.impulse, coast(age, wave.delay))
    section.instant.addScaledVector(wave.impulse, Math.min(1, age / wave.delay))
  }
  return section
}

// Small, rigid machines such as traversing optics use one draw per
// assembly instead of instancing one batch for every type of fastener.
export function machine(grid) {
  const position = [],
    normal = [],
    stock = []
  const p = V(),
    n = V(),
    nm = new T.Matrix3()
  for (const { matrix, key, paint, seed } of grid.components) {
    const { geometry: g, faces } = shape(key)
    nm.getNormalMatrix(matrix)
    for (let i = 0; i < faces.length; i++) {
      p.copy(faces[i]).applyMatrix4(matrix)
      n.fromBufferAttribute(g.attributes.normal, g.index ? g.index.array[i] : i).applyNormalMatrix(nm)
      position.push(p.x, p.y, p.z)
      normal.push(n.x, n.y, n.z)
      stock.push(paint, seed)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('alloy', new T.Float32BufferAttribute(stock, 2))
  return g
}

export function assemble(grid, material, shadows) {
  const root = new T.Group()
  let triangles = 0
  for (const [id, batch] of grid.groups) {
    const source = shape(batch[0].key).geometry
    const g = new T.InstancedBufferGeometry()
    g.index = source.index
    g.setAttribute('position', source.attributes.position)
    g.setAttribute('normal', source.attributes.normal)
    const codes = new Float32Array(batch.length * 3)
    const mesh = new T.InstancedMesh(g, material, batch.length)
    mesh.name = id
    mesh.frustumCulled = false
    for (const [i, entry] of batch.entries()) {
      mesh.setMatrixAt(i, entry.matrix)
      codes.set([entry.part, entry.paint, entry.seed], i * 3)
    }
    g.instanceCount = batch.length
    g.setAttribute('work', new T.InstancedBufferAttribute(codes, 3))
    root.add(mesh)
    triangles += (batch.length * (g.index?.count || g.attributes.position.count)) / 3
    if (shadows && !id.endsWith('-fine')) {
      const twin = new T.InstancedMesh(g, shadows.material, batch.length)
      twin.instanceMatrix = mesh.instanceMatrix
      twin.frustumCulled = false
      shadows.scene.add(twin)
    }
  }
  root.userData.triangles = triangles
  root.userData.fittings = grid.components.length
  return root
}
