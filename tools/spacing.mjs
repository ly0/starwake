// Work in chart units. Apply an elastic fit to border post pairs while
// retaining the hand-authored arms. Member stars travel with their
// constellations. This never adds/removes a gate or changes a system ID.
export function surveyFit(stars, groups, regions) {
  const { hypot, sin, cos, max, min, round } = Math
  // Keep the named regions and long-distance corridors recognizable. The
  // two shorter scales keep the central arms clear in the XY projection.
  const compress = 0.84,
    relief = 0.52,
    bias = 0.0055,
    avoid = 1.72,
    pass = 132,
    ext = 1.64,
    inner = 0.5,
    pad = 18.35,
    postSize = 0.38,
    long = 0.12
  const initial = groups.map((g) => [g.x, g.y, g.z])
  const origin = initial[0]
  const home = initial.map((p) =>
    p.map((x, a) => origin[a] + (x - origin[a]) * (a === 2 ? relief : compress)),
  )
  const center = home.map((p) => p.slice())
  const rel = stars.map((s) => {
    const [x, y, z] = initial[s.group],
      f = s.group ? 1 : 0
    // Anisotropy at the scale of an association, with a weaker perturbation
    // of individual stars. Keep structural variation between the arms.
    const m = 1 + (0.18 * sin(s.group * 11.04) + 0.094 * cos(s.group * 3.316)) * f
    const dx = s.x - x,
      dy = s.y - y,
      dz = s.z - z
    return [
      dx * m + f * (dy * 0.18 * sin(s.group) + 0.73 * sin(s.id * 1.644)),
      dy * (1 + 1.33 * (m - 1)) + f * (dx * 0.18 * cos(s.group) + 0.84 * sin(s.id * 2.009)),
      dz + f * (0.88 * cos(s.id * 1.832) + dx * 0.19 * cos(s.group)),
    ]
  })
  const position = (i) => center[stars[i].group].map((x, k) => x + rel[i][k])
  const shift = (a, b, delta, f) => {
    const step = delta.map((v) => f * v)
    for (let d = 0; d < delta.length; d++) {
      if (a) center[a][d] += step[d]
      if (b) center[b][d] -= step[d]
    }
  }
  const links = []
  for (const a of stars)
    for (const j of a.links) {
      if (a.id >= j) continue
      const b = stars[j]
      if (a.group === b.group) continue
      const d = hypot(a.x - b.x, a.y - b.y, a.z - b.z)
      const external = a.region !== b.region
      const post =
        external &&
        ((a.links.includes(regions[a.region].capital) &&
          b.links.includes(regions[b.region].capital)) ||
          a.id < 3)
      // Leave the long-distance mail lanes and historic beacons distinct.
      const radius = post
        ? max(22, postSize * d)
        : external
          ? 10.5 + 2 * sin(a.id) + 2 * cos(j)
          : 6.95 + 1.8 * sin(a.id * 0.67)
      const weight = post ? 0.025 : external ? ext : d > 54 ? long : inner
      links.push([a.id, b.id, radius, weight])
    }
  for (let q = 0; q < pass; q++) {
    const rate = 0.52 - 0.26 * (q / pass)
    for (let i = 1; i < groups.length; i++)
      for (let k = 0; k < 3; k++) center[i][k] += (home[i][k] - center[i][k]) * rate * bias
    for (const [a, b, len, weight] of links) {
      const p = position(a),
        v = position(b).map((x, i) => x - p[i])
      const d = hypot(...v)
      if (d > len) shift(stars[a].group, stars[b].group, v, (1 - len / d) * weight * rate)
    }
    const scan = center.map((_, i) => i).sort((a, b) => center[a][0] - center[b][0])
    for (let i = 1; i < scan.length; i++)
      for (let j = i - 1; j >= 0; j--) {
        const a = scan[i],
          b = scan[j]
        const dx = center[b][0] - center[a][0]
        if (dx < -25) break
        const dy = center[b][1] - center[a][1]
        const d = hypot(dx, dy),
          span = pad + 0.7 * sin(a + b)
        if (d < span) shift(a, b, [dx, dy], (1 - span / d) * avoid * rate * 0.42)
      }
  }
  const rounded = (u) => round(u * 100) / 100
  for (const s of stars) {
    const [x, y, z] = position(s.id).map(rounded)
    Object.assign(s, { x, y, z })
  }
  for (const g of groups) {
    const [x, y, z] = center[g.id].map(rounded)
    Object.assign(g, { x, y, z })
  }
  for (const r of regions) {
    const { x, y, z } = groups[r.groups[0]]
    Object.assign(r, { x, y, z })
  }
  settle(stars)
  // Keep the projection legible. Fix the capital constellation in place.
  const ordered = [...stars]
  let minimum = 0,
    iter = 0
  for (; iter < 35 && minimum < 3.08; iter++) {
    ordered.sort((a, b) => a.x - b.x)
    minimum = 999
    for (let i = 1; i < ordered.length; i++) {
      const a = ordered[i]
      for (let j = i - 1; j >= 0; j--) {
        const b = ordered[j],
          dx = a.x - b.x,
          dy = a.y - b.y
        if (dx > 6) break
        const d = hypot(dx, dy)
        if (d >= 3.24) continue
        minimum = min(minimum, d)
        if (!a.group && !b.group) continue
        const k = (3.27 - d) / (d * (a.group && b.group ? 2 : 1))
        if (a.group) {
          a.x = rounded(a.x + k * dx)
          a.y = rounded(a.y + k * dy)
        }
        if (b.group) {
          b.x = rounded(b.x - k * dx)
          b.y = rounded(b.y - k * dy)
        }
      }
    }
  }
  // The last pass still moves close pairs. Measure the actual final
  // projection, including pairs that became neighbours later in the pass.
  ordered.sort((a, b) => a.x - b.x)
  minimum = Infinity
  for (let i = 1; i < ordered.length; i++) {
    const a = ordered[i]
    for (let j = i - 1; j >= 0; j--) {
      const b = ordered[j],
        dx = a.x - b.x
      if (dx >= minimum) break
      minimum = min(minimum, hypot(dx, a.y - b.y))
    }
  }
  return { minimum, iter }
}

// A second, shorter relaxation lets a pair of border posts lean across a
// gap, without dragging a whole travelling group over another. Tether every
// other star to its own group and the neighbours from the original survey.
function settle(stars) {
  const { round, hypot, min, max, sin, cos } = Math
  const padding = 3.5,
    post = 0.77,
    near = 0.82,
    keep = 0.045,
    wind = 1.8,
    steps = 72,
    limit = 4.64,
    ceiling = 2.8,
    power = 0.93
  const at = stars.map((s) => [s.x, s.y, s.z]),
    rest = at.map((p) => p.slice())
  const fixed = stars.map((s) => s.group === 0)
  const bonds = []
  for (const a of stars)
    for (const j of a.links) {
      if (j < a.id) continue
      const b = stars[j]
      const d = hypot(a.x - b.x, a.y - b.y, a.z - b.z)
      const own = a.group === b.group,
        local = a.region === b.region
      const desired = own
        ? d * 0.97
        : local
          ? 6.9 + 1.32 * sin(a.id * 0.864)
          : 11.72 + 2.13 * cos(b.id * 1.167)
      bonds.push([a.id, j, desired, own ? near : local ? post : post * 1.14, own])
    }
  const numbers = stars.map((s) => s.id)
  for (let n = 0; n < steps; n++) {
    const rate = 0.61 - (0.25 * n) / steps
    for (let i = 0; i < stars.length; i++) {
      if (fixed[i]) continue
      const p = at[i],
        t = rest[i]
      const d = hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2])
      const f = rate * max(keep, 1 - limit / d)
      for (let k = 0; k < 3; k++) p[k] += (t[k] - p[k]) * f
    }
    for (const [i, j, len, spring, own] of bonds) {
      const a = at[i],
        b = at[j],
        d = hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
      if (!own && d <= len) continue
      const weight = min(ceiling / d, 1 - len / d) * rate * spring
      for (let k = 0; k < 3; k++) {
        const v = weight * (b[k] - a[k])
        if (!fixed[i]) a[k] += v
        if (!fixed[j]) b[k] -= v
      }
    }
    numbers.sort((u, v) => at[u][0] - at[v][0])
    for (let i = 1; i < numbers.length; i++)
      for (let j = i - 1; j >= 0; j--) {
        const u = numbers[i],
          v = numbers[j],
          a = at[u],
          b = at[v]
        const dx = a[0] - b[0],
          dy = a[1] - b[1]
        if (dx > 7) break
        const radius = stars[u].group === stars[v].group ? padding : padding + wind
        const d = hypot(dx, dy)
        if (d >= radius) continue
        const f = power * rate * (radius / d - 1)
        if (!fixed[u]) {
          a[0] += f * dx
          a[1] += f * dy
        }
        if (!fixed[v]) {
          b[0] -= f * dx
          b[1] -= f * dy
        }
      }
  }
  for (const s of stars) {
    const [x, y, z] = at[s.id].map((v) => round(v * 100) / 100)
    Object.assign(s, { x, y, z })
  }
}
