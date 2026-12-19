// Read-only collision forecast. The chart contains the server's quantised
// metal faces in BVH order, with no surfaces over open hangars or gates.
// The simulation remains authoritative. All geometry here uses km.
import { stationRadii } from './stationgauge.js'
import { objectScale } from './proportions.js'
const square = (x, y, z) => x * x + y * y + z * z
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const plus = (p, d, f) => [p[0] + d[0] * f, p[1] + d[1] * f, p[2] + d[2] * f]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const nearest = (x, y, z, dx, dy, dz) => {
  const d = square(dx, dy, dz)
  if (!d) return 0
  return Math.max(0, Math.min(1, (x * dx + y * dy + z * dz) / d))
}
// Closest point lies either inside the face or on a finite edge.
// The latter also covers small details that quantise to a line or point.
function triangle(v, i, unit, p, d, r, until) {
  const ax = v[i] * unit,
    ay = v[i + 1] * unit,
    az = v[i + 2] * unit
  const ux = v[i + 3] * unit - ax,
    uy = v[i + 4] * unit - ay,
    uz = v[i + 5] * unit - az
  const vx = v[i + 6] * unit - ax,
    vy = v[i + 7] * unit - ay,
    vz = v[i + 8] * unit - az
  const aa = square(ux, uy, uz),
    bb = square(vx, vy, vz),
    ab = ux * vx + uy * vy + uz * vz
  const determinant = aa * bb - ab * ab
  let at = 0
  for (let n = 0; n < 32; n++) {
    const x = p[0] + d[0] * at - ax,
      y = p[1] + d[1] * at - ay,
      z = p[2] + d[2] * at - az
    const a = x * ux + y * uy + z * uz,
      b = x * vx + y * vy + z * vz
    const first = a * bb - b * ab,
      second = b * aa - a * ab
    let nx, ny, nz
    if (determinant > 1e-24 && first >= 0 && second >= 0 && first + second <= determinant) {
      const f = first / determinant,
        g = second / determinant
      nx = x - ux * f - vx * g
      ny = y - uy * f - vy * g
      nz = z - uz * f - vz * g
    } else {
      const f = nearest(x, y, z, ux, uy, uz)
      nx = x - ux * f
      ny = y - uy * f
      nz = z - uz * f
      const g = nearest(x, y, z, vx, vy, vz)
      if (square(x - vx * g, y - vy * g, z - vz * g) < square(nx, ny, nz)) {
        nx = x - vx * g
        ny = y - vy * g
        nz = z - vz * g
      }
      const h = nearest(x - ux, y - uy, z - uz, vx - ux, vy - uy, vz - uz)
      const qx = x - ux - h * (vx - ux),
        qy = y - uy - h * (vy - uy),
        qz = z - uz - h * (vz - uz)
      if (square(qx, qy, qz) < square(nx, ny, nz)) {
        nx = qx
        ny = qy
        nz = qz
      }
    }
    const gap = Math.sqrt(square(nx, ny, nz))
    if (!(d[0] || d[1] || d[2])) return gap <= r ? 0 : Infinity
    const closing = -(nx * d[0] + ny * d[1] + nz * d[2])
    if (closing <= 0) return Infinity
    if (gap <= r + 1e-10) return at
    // The plane through the nearest point separates the whole triangle
    // from the hull. Moving only to it cannot skip an edge or corner.
    at += ((gap - r) * gap) / closing
    if (at > until) return Infinity
  }
  return Infinity
}

export function fairway(model, raw) {
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  const magic = view.getUint32(0)
  const expanded = magic === 0x53574633
  const modern = expanded || magic === 0x53574632
  const ships = modern ? view.getUint32(12, true) : 8
  const table = expanded ? 20 : modern ? 16 : 12
  const start = table + ships * 4
  const count = view.getUint32(8, true),
    vertices = expanded ? view.getUint32(16, true) : view.getUint16(6, true),
    words = 3 * ((expanded ? 2 : 1) * count + vertices)
  if (
    !Number.isInteger(model) ||
    model < 0 ||
    model >= stationRadii.length + 3 ||
    (!modern && magic !== 0x53574631) ||
    ships < 8 ||
    ships > 256 ||
    view.getUint16(4, true) !== model ||
    count < 1 ||
    count > 200000 ||
    vertices < 1 ||
    vertices > 3 * count ||
    model < stationRadii.length !== expanded ||
    (expanded && view.getUint16(6, true) !== 32760) ||
    raw.length !== start + 2 * words
  )
    throw new Error('航区轮廓版本不符')
  const point = new Int16Array(vertices * 3)
  const radii = Array.from({ length: ships }, (_, i) => view.getUint32(table + 4 * i, true) * 1e-6 + 0.002)
  const delta = (i) => {
    const code = raw[start + i] | (raw[start + words + i] << 8)
    return (code >>> 1) ^ -(code & 1)
  }
  for (let i = 0; i < point.length; i++) point[i] = (i >= 3 ? point[i - 3] : 0) + delta(i)
  const faces = new Int16Array(count * 9)
  for (let i = 0, id = 0; i < 3 * count; i++) {
    const low = delta(point.length + i) & 65535
    id = expanded ? id + low + 65536 * delta(point.length + 3 * count + i) : (id + low) & 65535
    if (id < 0 || id >= vertices) throw new Error('轮廓顶点无效')
    for (let j = 0; j < 3; j++) faces[3 * i + j] = point[3 * id + j]
  }
  const station = model < stationRadii.length
  const scale = objectScale({ kind: station ? 'station' : 'gate' }, station ? model : model - stationRadii.length)
  const unit = scale / (station ? 32760 : 8192)
  // Each node stores min/max bounds and either a leaf interval or a skip
  // index. Rejecting a whole branch requires only one index change.
  const nodes = new Int32Array(8 * 4 * Math.ceil(count / 8))
  let used = 0
  function build(begin, end) {
    const i = used
    used += 8
    if (end - begin > 8) {
      const mid = (begin + end) >>> 1,
        left = build(begin, mid),
        right = build(mid, end)
      for (let k = 0; k < 3; k++) {
        nodes[i + k] = Math.min(nodes[left + k], nodes[right + k])
        nodes[i + 3 + k] = Math.max(nodes[left + 3 + k], nodes[right + 3 + k])
      }
      nodes[i + 6] = -used
    } else {
      for (let k = 0; k < 3; k++) {
        let lo = 32767,
          hi = -32768
        for (let j = begin * 9 + k; j < end * 9; j += 3) {
          lo = Math.min(lo, faces[j])
          hi = Math.max(hi, faces[j])
        }
        nodes[i + k] = lo
        nodes[i + 3 + k] = hi
      }
      nodes[i + 6] = begin * 9
      nodes[i + 7] = end * 9
    }
    return i
  }
  build(0, count)
  function cast(p, d, r, any = false) {
    let best = Infinity
    for (let i = 0; i < used;) {
      let low = 0,
        high = Math.min(1, best)
      for (let k = 0; k < 3; k++) {
        const a = nodes[i + k] * unit - r - p[k],
          b = nodes[i + k + 3] * unit + r - p[k]
        if (d[k] > 0) {
          low = Math.max(low, a / d[k])
          high = Math.min(high, b / d[k])
        } else if (d[k] < 0) {
          low = Math.max(low, b / d[k])
          high = Math.min(high, a / d[k])
        } else if (a > 0 || b < 0) {
          high = -1
          break
        }
        if (low > high) break
      }
      const ref = nodes[i + 6]
      if (low <= high && r >= 0.25) {
        let squared = 0
        for (let k = 0; k < 3; k++) {
          const x = p[k] + d[k] * low,
            y = p[k] + d[k] * high
          const gap = Math.max(
            0,
            nodes[i + k] * unit - Math.max(x, y),
            Math.min(x, y) - nodes[i + k + 3] * unit,
          )
          squared += gap * gap
        }
        if (squared > r * r + 1e-9) high = -1
      }
      if (low > high) {
        i = ref < 0 ? -ref : i + 8
        continue
      }
      if (ref >= 0)
        for (let j = ref; j < nodes[i + 7]; j += 9) {
          const u = triangle(faces, j, unit, p, d, r, Math.min(1, best))
          if (u < best) {
            if (any || u === 0) return u
            best = u
          }
        }
      i += 8
    }
    return best
  }
  return { model, radii, faces, cast, reach: station ? scale : 5.6 }
}

// Bound a curved burn by a capsule around the chord. Only subdivide
// where this larger capsule actually reaches the structure. Use the
// same 25 cm and 1/64 tick limits as freeFlight.integrate on the server.
function curved(mesh, r, p, v, u, k, dt) {
  const diff = sub(u, v)
  const dx = plus(
    u.map((x) => x * dt),
    diff,
    k * Math.expm1(-dt / k),
  )
  const bound = (Math.sqrt(dot(diff, diff)) * dt * dt) / (8 * k)
  if (dt > 0.2 / 64 && bound > 0.00025 && mesh.cast(p, dx, r + bound, true) < Infinity) {
    const half = dt / 2
    const first = curved(mesh, r, p, v, u, k, half)
    if (first) return first
    const q = -Math.expm1(-half / k)
    const middle = plus(plus(p, u, half), diff, -q * k)
    return curved(mesh, r, middle, plus(v, diff, q), u, k, half)
  }
  if (!dot(dx, dx)) return null
  const fraction = mesh.cast(p, dx, r)
  return fraction < Infinity ? plus(p, dx, fraction) : null
}
// Caller works in metres and m/s. Return the first affected ship centre,
// not a guessed post-impact velocity or the location of the mesh vertex.
export function surfaceProbe(mesh, site, hull) {
  if (!mesh || !site || mesh.model !== site.model || !mesh.radii[hull]) return null
  const r = mesh.radii[hull]
  const { center, basis } = site
  const local = (v) => basis.map((axis) => dot(axis, v))
  const metres = (v) => v.map((x) => x * 0.001)
  const probe = (position, velocity, order, k, dt) => {
    const relative = sub(metres(position), center)
    const reach =
      mesh.reach + r + dt * 0.001 * Math.sqrt(Math.max(dot(velocity, velocity), dot(order, order)))
    if (dot(relative, relative) > reach * reach) return null
    const hit = curved(mesh, r, local(relative), local(metres(velocity)), local(metres(order)), k, dt)
    return hit
      ? center.map((x, i) => 1000 * (x + hit[0] * basis[0][i] + hit[1] * basis[1][i] + hit[2] * basis[2][i]))
      : null
  }
  // With no new thrust the entire glide is collinear, including at
  // pulse expiry. Test its finite segment in a single traversal.
  probe.blocksGlide = (position, velocity, seconds) => {
    if (seconds <= 0) return false
    const drift = velocity.map((x) => x * 0.001 * seconds)
    const start = sub(metres(position), center)
    return mesh.cast(local(start), local(drift), r, true) < Infinity
  }
  return probe
}
