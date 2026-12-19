// An optical reticle points to a beacon. The actual body is installed a
// few km away from it. Subtract heliocentric anchors in double precision,
// keep the local offsets in kilometres, and project before entering WebGL.
import { angles, lens, offset, minCone, maxCone } from './parallax.js'
import { structure } from './dimensions.js'
import { facility } from './voyageframe.js'
import { delta, distance, dot } from './orbitalframe.js'

const change = ([x, y, z]) => [x, z, y]
const unit = (v, r = distance(v)) => [v[0] / r, v[1] / r, v[2] / r]
function add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}
export function sightline(field, q, catalog) {
  if (!q || !['gate', 'port'].includes(q.type)) return null
  const m = structure(field.id, q.way, catalog, field.historical)
  const base = delta(q.xyz, field.origin),
    local = facility(m.spot, catalog)
  const shift = change(local.offset)
  const body = add(base, shift)
  const km = distance(body),
    n = unit(body, km)
  const vertices = m.points.map(change)
  const radius = Math.max(...vertices.map(distance))
  const limit = Math.asin(radius / km)
  const center = angles(n)
  const aim = lens(center.yaw, center.pitch, Math.PI / 2, 2, 2)
  const bounds = envelope(aim, body, vertices)
  const width = Math.atan(bounds.right) - Math.atan(bounds.left)
  const height = Math.atan(bounds.bottom) - Math.atan(bounds.top)
  const tangent = Math.max(-bounds.left, bounds.right, -bounds.top, bounds.bottom)
  const cone = Math.min(maxCone, Math.max(minCone, 2 * Math.atan(tangent / 0.636)))
  // The entire bounding sphere of a structure can be behind the limb, in
  // front of the disc, or close enough to require a per-ray visibility mask.
  const masks = []
  let dark = null
  for (const b of field.discs) {
    if (b.distance - b.radius > km + radius) continue
    const gap = offset(b.n, n)
    if (gap > limit + b.half) continue
    if (b.distance * Math.cos(Math.max(0, gap - limit)) < km - radius) {
      if (gap + limit <= b.half) {
        dark = b
        break
      }
      masks.push(b)
    } else if (b.distance * Math.cos(Math.min(Math.PI, gap + limit)) < km + radius) {
      masks.push(b)
    }
  }
  if (!dark && masks.length) {
    for (let i = masks.length - 1; i >= 0; i--) {
      const disc = masks[i]
      let count = 0
      for (const point of vertices) {
        const a = add(body, point),
          d = distance(a)
        if (!clearRay(disc, unit(a, d), d)) count++
      }
      if (count === vertices.length) {
        dark = disc
        break
      }
      if (count === 0 && !touchingLimb(disc, body, vertices)) masks.splice(i, 1)
    }
  }
  return {
    q,
    m,
    base,
    shift,
    body,
    n,
    km,
    vertices,
    radius,
    limit,
    width,
    height,
    masks,
    dark,
    fit: { ...center, cone },
    offset: offset(q.n, n),
  }
}
// On the foreground body's own tangent plane its projected limb is a
// circle. An edge may enter the circle even when both ends clear the limb.
function touchingLimb(disc, body, vertices) {
  const view = lens(disc.yaw, disc.pitch, Math.PI / 2, 2, 2)
  const poly = horizon({ body, vertices }, view)
  const r2 = Math.tan(disc.half) ** 2
  let inside = true
  for (let i = 0; i < poly.length; i++) {
    const [a, b] = poly[i],
      [c, d] = poly[(i + 1) % poly.length]
    const x = a - 1,
      y = b - 1,
      u = c - a,
      v = d - b
    if (x * v - y * u < 0) inside = false
    const t = Math.max(0, Math.min(1, -(x * u + y * v) / (u * u + v * v)))
    if ((x + u * t) ** 2 + (y + v * t) ** 2 < r2) return true
  }
  return inside
}
export function envelope(view, body, vertices) {
  const [x, y, z] = view.local(body)
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity
  for (const p of vertices) {
    const [dx, dy, dz] = view.local(p)
    const u = (x + dx) / (z + dz),
      v = -(y + dy) / (z + dz)
    if (u < left) left = u
    if (u > right) right = u
    if (v < top) top = v
    if (v > bottom) bottom = v
  }
  return { left, top, right, bottom }
}
export function imagePlane(site, view) {
  const { focal, width: w, height: h } = view
  const [x, y, z] = view.local(site.body)
  if (z <= site.radius) return null
  const k = focal / z,
    u = w / 2 + x * k,
    v = h / 2 - y * k
  const cone = Math.atan(Math.hypot(w, h) / (2 * focal))
  if (offset(view.f, site.n) > cone + site.limit) return null
  const frame = {
    right: change(view.r),
    down: change(view.u.map((n) => -n)),
    toward: change(view.f.map((n) => -n)),
  }
  const project = (p) => {
    const d = change(p.offset)
    const [a, b, c] = view.local(delta(d, site.shift))
    return { x: w / 2 + (focal * (x + a)) / (z + c), y: h / 2 - (focal * (y + b)) / (z + c) }
  }
  return { k, depth: z, x: u, y: v, frame, box: { w, h }, project, extent: site.radius * k }
}
export function clearRay(block, direction, depth) {
  const r = dot(block.n, direction)
  if (r <= 0 || block.distance - block.radius > depth) return true
  const gap = offset(block.n, direction)
  if (gap > block.half) return true
  return (
    block.distance * r -
      Math.sqrt(Math.max(0, block.radius ** 2 - (block.distance * Math.sin(gap)) ** 2)) >=
    depth
  )
}
// Push a local orthographic camera back to the optical point of view
// without ever translating the model by an astronomical distance. A
// fragment at local camera depth z has clip.w = 1 - z / D. Off-axis
// subrectangles must also shift their centres with this denominator.
export function perspective(elements, screen, left, top, w, h, eye) {
  const q = 1 / screen.depth
  const x = (screen.box.w - 2 * left) / w - 1,
    y = 1 - (screen.box.h - 2 * top) / h
  elements[8] = -x * q
  elements[9] = -y * q
  elements[11] = -q
  elements[12] += eye * elements[8]
  elements[13] += eye * elements[9]
  elements[15] -= eye * q
}
// Anchor the flight of the simulated lens to the same object at both
// ends. Log interpolation keeps each decade of magnification readable.
export function rackFocus(from, to, t) {
  const s = Math.max(0, Math.min(1, t))
  if (!s) return { ...from }
  if (s === 1) return { ...to }
  const q = s * s * (3 - 2 * s)
  const a = Math.tan(from.cone / 2),
    b = Math.tan(to.cone / 2)
  const k = a * (b / a) ** q
  const f = Math.abs(a - b) > Math.max(a, b) * 1e-8 ? (k - b) / (a - b) : 1 - q
  const turn = Math.atan2(Math.sin(from.yaw - to.yaw), Math.cos(from.yaw - to.yaw))
  return {
    yaw: to.yaw + turn * f,
    pitch: to.pitch + (from.pitch - to.pitch) * f,
    cone: 2 * Math.atan(k),
  }
}

export function dimensionsAt(site, view) {
  const image = imagePlane(site, view)
  if (!image) return null
  const bounds = envelope(view, site.body, site.vertices)
  const width = (bounds.right - bounds.left) * view.focal
  const height = (bounds.bottom - bounds.top) * view.focal
  const left = view.width / 2 + bounds.left * view.focal
  const top = view.height / 2 + bounds.top * view.focal
  return { image, width, height, left, top, right: left + width, bottom: top + height }
}
// Convex support polygon used on low-power devices without WebGL 2.
// No synthetic top-view rotation or photos of the structure are needed.
export function horizon(site, view) {
  const [u, v, d] = view.local(site.body)
  const pts = site.vertices
    .map((p) => {
      const [x, y, z] = view.local(p),
        k = view.focal / (d + z)
      return [view.width * 0.5 + (u + x) * k, view.height * 0.5 - (v + y) * k]
    })
    .sort(([a, y], [b, z]) => a - b || y - z)
  const half = (seq) => {
    const out = []
    for (const c of seq) {
      while (out.length >= 2) {
        const [x, y] = out[out.length - 2],
          [u, v] = out[out.length - 1]
        if ((u - x) * (c[1] - y) > (v - y) * (c[0] - x)) break
        out.pop()
      }
      out.push(c)
    }
    out.pop()
    return out
  }
  return [...half(pts), ...half(pts.reverse())]
}

// Clip a grazing sight on the tangent plane at the facility centre.
// x points towards the foreground body, y runs along its limb. In this
// frame a ray is n + x*r + y*u. With d = centre separation and a =
// angular radius, the exact horizon is
//   (cos d + x sin d)² = cos² a (1+x²+y²).
// Use sin sums and the small root of the quadratic: subtracting two
// near-one cosines loses the entire limb for micro-arcsecond targets.
//
// The sweep of the physical catalogue also checks the assumptions used
// here. Every grazing foreground centre is closer than the entire
// facility, and its angular radius exceeds the four-radius sampling
// strip on both sides of the facility.
export function limbPath(site, b, view, dpr = 1) {
  const d = offset(b.n, site.n),
    a = b.half
  const A = Math.sin(a + d) * Math.sin(a - d),
    B = Math.sin(d) * Math.cos(d)
  const D = Math.cos(a) ** 2,
    C = Math.sin(d) ** 2 - D
  const { r, u, local } = lens(site.fit.yaw, site.fit.pitch, 1, 1, 1)
  const [p, q] = local(b.n),
    length = Math.hypot(p, q)
  const c = p / length,
    s = q / length
  const point = (x, y) =>
    view.project(site.n.map((v, i) => v + r[i] * (c * x - s * y) + u[i] * (s * x + c * y)))
  const limb = (y) => {
    const k = D * y * y - A
    return point(k / (B + Math.sqrt(Math.max(0, B * B + C * k))), y)
  }
  // Limit the tessellation to the visible strip through the bounding
  // sphere. This also bounds the work when magnifying a single rivet.
  const range = 4 * Math.tan(site.limit)
  const [vx, vy, vz] = local(view.f)
  const middle = (c * vy - s * vx) / vz
  const pad = (1.5 * Math.hypot(view.width, view.height)) / view.focal
  const lo = Math.max(-range, middle - pad),
    hi = Math.min(range, middle + pad)
  if (lo >= hi) return []
  const l = limb(lo),
    h = limb(hi)
  const out = [point(-range, lo), l]
  function arc(t, x, u, y, depth = 0) {
    const m = (t + u) / 2,
      mid = limb(m)
    if (depth < 13 && Math.hypot(mid.x - (x.x + y.x) * 0.5, mid.y - (x.y + y.y) * 0.5) * dpr > 0.04) {
      arc(t, x, m, mid, depth + 1)
      arc(m, mid, u, y, depth + 1)
    } else out.push(y)
  }
  arc(lo, l, hi, h)
  out.push(point(-range, hi))
  // GPU path rasterizers have limited precision on huge off-screen
  // coordinates. Crop the polygon one device pixel beyond the image.
  let path = out
  for (const [axis, edge, sign] of [
    ['x', -1, 1],
    ['x', view.width + 1, -1],
    ['y', -1, 1],
    ['y', view.height + 1, -1],
  ]) {
    if (!path.length) break
    const next = []
    let last = path.at(-1),
      inside = sign * (last[axis] - edge) >= 0
    for (const v of path) {
      const keep = sign * (v[axis] - edge) >= 0
      if (keep !== inside) {
        const t = (edge - last[axis]) / (v[axis] - last[axis])
        next.push({ x: last.x + (v.x - last.x) * t, y: last.y + (v.y - last.y) * t })
      }
      if (keep) next.push(v)
      last = v
      inside = keep
    }
    path = next
  }
  return path
}
