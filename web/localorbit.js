// Reframe an installation and its real primary with one exterior lens.
// Angles use the current optical sky, including the player's off-axis view.
// A wide or close planet is allowed to extend past the sides of the frame.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const radians = Math.PI / 180
const unit = (v) => {
  const m = Math.hypot(...v)
  return v.map((x) => x / m)
}
const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2]

export function localBearing(n, matrix) {
  const [x, y, z] = n,
    e = matrix.elements
  return unit([
    x * e[0] + y * e[3] + z * e[6],
    x * e[1] + y * e[4] + z * e[7],
    x * e[2] + y * e[5] + z * e[8],
  ])
}

// N = right * a + up * b + forward * c. Solve the elevation first.
// At a celestial pole a horizontal separation cannot always be projected.
function solve(n, X, Y) {
  const [a, b, c] = unit([X, Y, 1])
  const s = n[1] / Math.hypot(b, c)
  if (Math.abs(s) > 1 + 1e-10) return null
  const pitch = Math.atan2(b, c) - Math.asin(clamp(s, -1, 1))
  if (Math.abs(pitch) > 1.533) return null
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch)
  const yaw = Math.atan2(n[0], -n[2]) - Math.atan2(a, c * cp + b * sp)
  const u = Math.sin(yaw),
    v = Math.cos(yaw)
  return {
    yaw,
    pitch,
    right: [v, 0, u],
    up: [u * sp, cp, -v * sp],
    forward: [u * cp, -sp, -v * cp],
  }
}

export function localBounds(w, h, clear = false) {
  const narrow = w / h < 1.15 || w < 900
  const left = clear ? w * 0.045 : w >= 900 ? Math.max(72, w * 0.094) : w * 0.052
  const right = clear ? w * 0.955 : w >= 900 ? w - clamp(w * 0.219, 269, 426) - 16 : w * 0.948
  const top = clear
    ? h * 0.068
    : Math.min(Math.max(w < 900 && w < 580 ? 164 : narrow ? 116 : 93, h * 0.16), h * 0.34)
  const bottom = clear ? h * 0.932 : h - Math.min(Math.max(narrow ? 134 : 130, h * 0.218), h * 0.34)
  return { left, right, top, bottom }
}

export function unobstructed(bounds, b) {
  // Compare the space above, next to and below a floating console.
  // Select the largest unoccluded area, including on short screens.
  const frames = [
    { ...bounds, bottom: Math.min(b.top - 6, bounds.bottom) },
    { ...bounds, left: Math.max(bounds.left, b.right + 5) },
    { ...bounds, right: Math.min(bounds.right, b.left - 5) },
    { ...bounds, top: Math.max(bounds.top, b.bottom + 5) },
  ]
  let largest = 0,
    box
  for (const f of frames) {
    const available = (f.right - f.left) * (f.bottom - f.top)
    if (f.right - f.left >= 105 && f.bottom - f.top >= 60 && available > largest) {
      box = f
      largest = available
    }
  }
  return box
}

function targetBox(w, h, fov, clear) {
  const b = localBounds(w, h, clear)
  const width = b.right - b.left,
    height = b.bottom - b.top
  const f = (h * 0.5) / Math.tan(radians * fov * 0.5)
  return { ...b, width, height, f, vertical: width / height < 1.08 }
}

// Find the signed camera distance required by every support point of the
// installed, rotated mesh. No model scale or celestial radius is changed.
function dolly(frame, points, fit) {
  const { cx, cy, right, up, forward } = frame
  const { left, right: x1, top, bottom, f } = fit
  const l = f / (cx - left),
    r = f / (x1 - cx),
    t = f / (cy - top),
    b = f / (bottom - cy)
  let d = 0.12
  for (const [e, s, h] of points) {
    const local = [e, h, s]
    const z = dot(forward, local)
    const x = dot(right, local) - frame.offX * z,
      y = dot(up, local) - frame.offY * z
    d = Math.max(d, Math.max(x * r, -x * l, y * t, -y * b, 0.15) - z)
  }
  return d
}

export function localOrbit(installation, n, half, viewport) {
  const { w, h, fov, clear = false } = viewport
  const box = targetBox(w, h, fov, clear)
  const { vertical, left, top, width, height, f } = box
  const axis = installation.axis?.n
  const wide = half > 0.31
  const minor = Math.min(width, height)
  const major = Math.max(width, height)
  const radius = clamp(minor * (wide ? 0.36 : 0.4), 1, major * 0.235)
  const lensGap = Math.atan(radius / f)
  const gap = clamp(Math.max(half + lensGap + 0.043, Math.atan2(major * 0.425, f)), 0.105, 1.415)
  let best = null
  // Try the opposite limb when a near edge-on arch obscures the gate.
  // The second, steep family keeps a view reachable at either pole.
  const dirs = vertical
    ? [-90, -72, -108, -55, -125, 90, 72, 108, 55, 125]
    : [16, -12, 1, 30, -27, 44, -41, 164, 192, 179, 150, 207, 136, 221, 70, 110, -70, -110, 90, -90]
  for (const angle of dirs) {
    const c = Math.cos(angle * radians),
      s = Math.sin(angle * radians)
    const cx = left + width * (0.5 - c * (vertical ? 0.105 : 0.213))
    const cy = top + height * (0.5 + s * (vertical ? 0.214 : 0.113))
    for (const k of [1, 0.9, 1.12, 1.25]) {
      const a = Math.min(1.447, gap * k)
      // Put the optical axis BETWEEN the two subjects. A lens centred
      // on the gate would stretch a planet near the other side of a wide
      // frame. Translate the camera on its rails rather than the objects.
      const lead = Math.min(0.34, a * 0.54)
      const shift = Math.tan(lead)
      const offX = -c * shift,
        offY = -s * shift
      const ox = cx - f * offX,
        oy = cy + f * offY
      const dx = c * Math.tan(a - lead),
        dy = s * Math.tan(a - lead)
      const basis = solve(n, dx, dy)
      if (!basis) continue
      const opening = axis
        ? Math.abs(
            (dot(axis, basis.forward) +
              offX * dot(axis, basis.right) +
              offY * dot(axis, basis.up)) *
              Math.cos(lead),
          )
        : 1
      const baseline = vertical ? -s : c
      const x = ox + f * dx,
        y = oy - f * dy
      const limb = f * (shift + Math.tan(a - lead - half))
      const centre = clamp(Math.cos(a - lead), 0.1, 1)
      const d = half < 0.245 ? (f * Math.tan(half)) / centre : 0
      const clip = Math.max(
        0,
        left + d * 0.68 - x,
        x + d * 0.68 - box.right,
        top + d * 0.68 - y,
        y + d * 0.68 - box.bottom,
      )
      const support = clamp(half * 3, 0, 1)
      const exposure = Math.abs(baseline)
      const miss = Math.max(0, (radius - limb) / radius)
      const tilt = axis ? 0 : Math.abs(Math.abs(basis.pitch) - 0.32)
      const score =
        1.6 * exposure +
        0.065 * baseline +
        (s > 0 && !vertical ? 0.08 : 0) -
        Math.abs(k - 1) * 2.45 -
        ((wide ? 1 : 7.8) * clip) / minor -
        miss * 4 -
        tilt * 0.84 -
        (axis ? 0.58 * Math.abs(opening - 0.735) + Math.max(0, 0.5 - opening) * 9 : 0) -
        support * Math.max(0, Math.abs(basis.pitch) - 1.29)
      if (!best || score > best.score)
        best = { ...basis, cx, cy, score, opening, x, y, limb, ox, oy, offX, offY }
    }
  }
  if (!best) return null
  // A shipyard skimming a giant may be backed by its limb. Let the
  // nearer silhouette occlude that limb instead of sending the camera
  // hundreds of kilometres away to force a patch of sky between them.
  const edge = clamp(best.limb * 0.964, radius * 0.865, radius)
  const { cx, cy } = best
  const padding = minor * 0.024
  const range = dolly(best, installation.points, {
    f,
    left: Math.max(left + padding, cx - edge),
    right: Math.min(box.right - padding, cx + edge),
    top: Math.max(top + padding, cy - edge),
    bottom: Math.min(box.bottom - padding, cy + edge),
  })
  return { ...best, range, box, radius: edge, half }
}
