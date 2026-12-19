// Fit the installed gate around the on-screen ship, including an elevated
// receiver and an off-axis camera. Projection x = X / (z + dolly) converts
// the four screen limits into linear lower bounds on the dolly distance.
// This does not move the pilot, aperture, celestial sphere or transit point.
export function gateFraming({ points, delta, yaw, pitch, range, w, h, cx, cy, fov, pitchLimit = Infinity }) {
  const f = h / (2 * Math.tan((fov * Math.PI) / 360))
  const narrow = w / h < 1.15
  const left = f / (cx - 0.068 * w),
    right = f / ((narrow ? 0.94 : 0.773) * w - cx)
  const high = f / (cy - (narrow ? 0.088 : 0.095) * h),
    low = f / ((narrow ? 0.848 : 0.828) * h - cy)
  const a = Math.cos(yaw),
    b = Math.sin(yaw)
  const [dx, dy, dz] = delta
  const corners = points.map(([east, south, up]) => {
    const x = dx + east,
      y = dy + up,
      z = dz + south
    const col = x * a + z * b
    return [Math.max(-left * col, right * col, 0.08), y, x * b - z * a]
  })
  const required = (angle) => {
    let d = range
    const s = Math.sin(angle),
      c = Math.cos(angle)
    for (const [side, y, z] of corners) {
      const up = y * c + z * s
      const depth = z * c - y * s
      d = Math.max(d, Math.max(side, up * high, -up * low) - depth)
    }
    return d
  }
  const current = required(pitch)
  if (current === range) return { pitch, range }
  // Hold the intended magnification when a modest tilt is enough.
  const centre = -Math.atan2(dy, dx * b - dz * a)
  let best = { pitch, range: current },
    cost = current
  for (let i = -18; i <= 47; i++) {
    const p = centre + i * 0.01
    if (Math.abs(p) > pitchLimit) continue
    const d = required(p)
    const s = d + 0.41 * Math.abs(p - pitch)
    if (s < cost) {
      cost = s
      best = { pitch: p, range: d }
    }
  }
  return best
}

// A ship can arrive anywhere on the receiver sphere. Solve an off-axis
// camera pose from the angular clearance of the two physical envelopes.
// The camera stays level. Near either pole, where longitude no longer
// gives horizontal separation, spend the remaining clearance vertically.
export function receivingPose(site, { w, h, cx, cy, ratio, fov, points }) {
  const [x, y, z] = site.delta
  const radius = Math.hypot(x, y, z)
  const run = Math.hypot(x, z)
  const small = w / h < 1.15
  const focal = h / (2 * Math.tan((fov * Math.PI) / 360))
  const scale = small ? Math.max(1, (0.88 * h) / w) : 1
  const length = (0.164 * ratio) / scale
  const pole = Math.max(0, 1 - run / (0.52 * radius))
  // Desktop has a real gap between the two side rails. Reserve it for
  // the ship and gate without hiding the mission or the selected object.
  // lensFor caches the solve until the viewport or hull changes.
  const deck = w >= 900 && h >= 560 && points?.length
  const leftEdge = Math.max(280, Math.min(365, 88 + 0.168 * w))
  const rightEdge = w - Math.max(266, Math.min(414, 20 + 0.212 * w))
  const topEdge = w < 1280 ? 126 : 78
  const lowEdge = h - Math.min(193, h * 0.24)
  // The pilot and the arch must be disjoint even on short, broad hulls.
  // Reserve two metres around the physical envelope. Back the lens up
  // in proportion to the excess, preserving the apparent angular size.
  const nominal = 0.64 * length
  const support = Math.max(nominal, (site.hullRadius || 0) + 0.002)
  let range = ((small ? 0.427 : 0.479) + 0.144 * pole * pole) * (support / nominal)
  for (let pass = 0; ; pass++) {
    const dolly = range * ratio
    // A ray leaving the lens just beyond the pilot's silhouette must be
    // tangent to the near edge of the gate. Project both centres onto the
    // ray normal. The gate's apparent radius depends on the camera range,
    // so treating its ship-relative radius as a fixed angle breaks on
    // capitals, especially when a portrait viewport backs the lens away.
    const rim = site.hub.rimM / 1000
    const hull = Math.asin(Math.min(1, support / dolly))
    const gap = Math.max(0.028, 21 / focal)
    const limit = Math.asin(Math.min(1, Math.max(0, 0.98 * radius - rim) / dolly))
    const tangent = Math.min(hull + gap, limit)
    const angle = tangent + Math.asin(Math.min(1, (rim + dolly * Math.sin(tangent)) / radius))
    const gate = Math.asin(
      Math.min(1, rim / Math.hypot(radius * Math.sin(angle), dolly + radius * Math.cos(angle))),
    )
    const separation = tangent + gate
    const span = focal * Math.tan(separation)
    const room = deck
      ? Math.max(0, rightEdge - leftEdge - focal * (Math.tan(hull) + Math.tan(gate)))
      : Infinity
    const desired = Math.max(0, Math.min(0.31 * h, 0.167 * w, 0.36 * w - 1.17 * focal * gate, room))
    const fraction = Math.min(0.77, desired / span)
    const along = radius * Math.sin(angle)
    const yaw = Math.atan2(x, -z) + Math.asin(Math.min(0.91, (along * fraction) / Math.max(run, 1e-6)))
    const right = x * Math.cos(yaw) + z * Math.sin(yaw)
    const view = x * Math.sin(yaw) - z * Math.cos(yaw)
    const tilt = -Math.atan2(y, view)
    const depth = radius * Math.cos(angle)
    const vertical = Math.sqrt(Math.max(0, along * along - right * right))
    // Keep roll unambiguous when a very large ship needs a steeper
    // deflection than the standard shoulder view allows near the pole.
    const swing = Math.atan2(vertical, depth)
    const side = tilt > 0.76 || tilt + swing > 1.46 ? -1 : 1
    const lift = side * vertical
    const pitch = tilt + side * swing
    const pixels = focal / (dolly + depth)
    let midX = (small ? 0.5 : 0.451) * w
    let midY = (small ? 0.486 : 0.455) * h
    if (deck) {
      const sx = Math.sin(yaw),
        cxAxis = Math.cos(yaw)
      const sp = Math.sin(pitch),
        cp = Math.cos(pitch)
      const half = focal * Math.tan(hull)
      let west = -half,
        east = half,
        north = -half,
        south = half
      // Project the support vertices of the installed mesh relative to
      // our hull's centre. The two-dimensional shift changes no bearing.
      for (const [ex, ez, ey] of points) {
        const col = (x + ex) * cxAxis + (z + ez) * sx
        const row = (x + ex) * sx - (z + ez) * cxAxis
        const k = focal / (dolly + row * cp - (y + ey) * sp)
        const u = col * k
        const v = -(row * sp + (y + ey) * cp) * k
        west = Math.min(west, u)
        east = Math.max(east, u)
        north = Math.min(north, v)
        south = Math.max(south, v)
      }
      // Move the lens back only as far as the usable rectangle requires.
      // On very short windows retain a usable ship size and centre any
      // unavoidable excess in the free strip.
      const a = leftEdge - west,
        b = rightEdge - east
      const c = topEdge - north,
        d = lowEdge - south
      if (pass < 8 && (a > b || c > d)) {
        range *= 1.1
        continue
      }
      const clamp = (v, lo, hi) => (lo > hi ? 0.5 * (lo + hi) : Math.max(lo, Math.min(hi, v)))
      midX = clamp(midX - 0.5 * right * pixels, a, b) + 0.5 * right * pixels
      midY = clamp(midY + 0.5 * lift * pixels, c, d) - 0.5 * lift * pixels
    }
    return {
      yaw,
      pitch,
      range,
      slide: (midX - cx - 0.5 * right * pixels) / h,
      shoulder: (cy - midY - 0.5 * lift * pixels) / ((small ? 0.24 : 0.34) * h),
    }
  }
}
