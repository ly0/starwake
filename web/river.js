import { basis, dot3, mix, nearSquared, polar, smooth, unitPoint } from './geodesy.js'

import { springCenter, springStage, springWidth, springFrame } from './overfall.js'

// A profile is chosen by the sector owner. Rebuild the same orthographic
// frame in terrain workers, the map, the camera and the lighting pass.
export const channelSearch = 3900
export const riverSamples = 256
const { abs, min, max } = Math

export function reach(chart, route) {
  const { e, n, u } = basis(chart.sites[route.site].at)
  const [s, c] = route.axis
  return {
    route,
    origin: u,
    along: e.map((v, i) => v * s + n[i] * c),
    side: e.map((v, i) => v * c - n[i] * s),
  }
}

export function riverPoint(bed, radius, index, offset = 0) {
  const { along, side, origin, route } = bed
  const t = route.nodes[index][0] + offset
  const s = route.start + route.step * index
  const up = Math.sqrt(radius * radius - s * s - t * t)
  return polar(origin.map((v, i) => v * up + along[i] * s + side[i] * t))
}

// The raw elevation stays in the position. Only the fourth terrain
// coordinate measures height above the local water table. The remaining
// slots can still be used for wet sand, vegetation, relief and normals.
export function carve(bed, x, y, z, ground, seed, noise, hit) {
  const { along, side, route: r } = bed
  const pos = x * along[0] + y * along[1] + z * along[2] - r.start
  const step = r.step
  const end = riverSamples - 1
  if (pos < -310 || pos > step * end + 310) return ground
  const u = min(end, max(0, pos / step))
  const i = min(u | 0, end - 1),
    f = u - i
  const a = r.nodes[i],
    k = r.nodes[i + 1]
  const across = x * side[0] + y * side[1] + z * side[2] - mix(a[0], k[0], f)
  if (abs(across) > 690) return ground
  const radius = mix(a[2], k[2], f)
  const stage = mix(a[1], k[1], f)
  const j = max(0, i - 1),
    l = min(i + 2, end)
  const d1 = (k[3] - r.nodes[j][3]) / (i + 1 - j)
  const d2 = (r.nodes[l][3] - a[3]) / (l - i)
  const dist = Math.hypot((across * step) / mix(d1, d2, f), pos - u * step)
  if (dist > radius + 238) return ground
  const ripple = noise(seed + 1401, x, y, z, 9.7)
  const wash = noise(seed + 1429, x, y, z, 38)
  const edge = dist - radius - 1.23 * ripple - 2.64 * wash
  const terrace = 92 + min(124, 0.98 * abs(ground - stage)) + 13 * wash
  if (edge >= terrace) return ground
  if (hit) hit.water = stage * (1 - smooth((edge - 4) / (terrace * 0.7)))
  const depth = min(13, 2.14 + 0.172 * radius) + 0.72 * ripple + 1.09 * wash
  let rel =
    edge < 0
      ? depth * (max(0, 1 + edge / radius) ** 1.61 - 1)
      : edge * (0.196 + 0.071 * wash + 0.19 * smooth(edge / 49)) +
        (0.65 * ripple + wash * 1.6) * smooth(edge / 16)
  if (dist < radius * 1.31 && dist > 0.119 * radius) {
    const q = dist / radius
    const spit = smooth((q - 0.12) / 0.43) * (1 - smooth((q - 0.57) / 0.73))
    const drift = noise(seed + 1453, x, y, z, 53) + 0.62 * wash + 0.37 * noise(seed + 1459, x, y, z, 14.4)
    rel += spit * depth * (1.08 * smooth((drift + 0.06) / 0.86) - 0.15 + 0.121 * ripple)
  }
  let h = stage + rel
  if (r.sea) h = mix(h, min(h, ground), 1 - smooth(stage / 5))
  return mix(h, ground, smooth((edge - 9) / (terrace - 9)))
}

export function bankLevel(c, at, h, noise) {
  if (!c.channels) return 0
  const p = unitPoint(at, c.R)
  for (let i = 0; i < c.pads.length; i++) {
    const bed = c.channels[i]
    if (bed && nearSquared(c.pads[i], ...p) < channelSearch * channelSearch) {
      const hit = { water: 0 }
      carve(bed, ...p, h, c.seed, noise, hit)
      return hit.water
    }
  }
  return 0
}

// The last component becomes the travel time of a parcel of water.
// Integrate the reciprocal speed along the curving bed. Multiplying
// wall time by a different speed at every bend would tear the texture.
export function flowTable(chart) {
  const s = springFrame(chart)
  const capacity = 4 * riverSamples * chart.sites.length
  const data = new Float32Array(capacity + (s ? 4 * riverSamples : 0))
  if (s) springProfile(s, data, capacity)
  for (const { site, nodes } of chart.streams || []) {
    let elapsed = 0
    for (let i = 0; i < riverSamples; i++) {
      const node = nodes[i]
      if (i) {
        const j = nodes[max(i - 3, 0)],
          k = nodes[min(i + 2, riverSamples - 1)]
        const slope = (j[1] - k[1]) / (k[3] - j[3])
        const speed =
          (1.17 + 5.36 * smooth((slope - 0.006) / 0.138)) * (1.14 - 0.32 * smooth((node[2] - 13) / 27))
        elapsed += (node[3] - nodes[i - 1][3]) / speed
      }
      data.set([node[0], node[1], node[2], elapsed], 4 * (site * riverSamples + i))
    }
  }
  return data
}

// A visible landing district fits well inside the radial cutoff. Work
// in double precision until after reducing the shader origin to metres.
export function flowFrame(target, index, c, grid, at, h) {
  target[index + 8] = 0
  if (!c.channels) return
  for (const bed of c.channels) {
    if (!bed) continue
    const { route, along, side } = bed
    if (nearSquared(c.pads[route.site], ...at) > 14600 ** 2) continue
    const axis = (d, offset, i) =>
      target.set(
        [dot3(grid.e, d), dot3(grid.u, d), -dot3(grid.n, d), dot3(at, d) + h * dot3(grid.u, d) - offset],
        index + i,
      )
    axis(along, route.start, 0)
    axis(side, 0, 4)
    target.set([route.step, route.site * riverSamples, route.sea ? 1 : 0, route.start], index + 8)
    break
  }
}

// Reserve a fourth row only for the short upstream run. Keep the three
// district rivers and their boulder atlas untouched, even in this valley.
const springEnd = 142
const springStep = springEnd / (riverSamples - 1)
function springProfile(s, data, offset) {
  let elapsed = 0,
    old,
    grade
  const side = dot3(s.origin, s.side)
  for (let i = 0; i < riverSamples; i++) {
    const d = springEnd - i * springStep
    const center = springCenter(d),
      h = springStage(s, d)
    const radius = springWidth(d, 0)
    if (i) {
      const distance = Math.hypot(springStep, old - center)
      const speed = mix(3.7 + 4.3 * smooth((grade - h) / (0.38 * distance)), s.speed, 1 - smooth(d / 24))
      elapsed += distance / speed
    }
    data.set([side + center, h, radius, elapsed], offset + i * 4)
    old = center
    grade = h
  }
}
export function springFlow(target, index, c, grid, at, h) {
  target[index + 8] = 0
  const s = c.spring
  if (!s || nearSquared(c.pads[s.site], ...at) > 14600 ** 2) return
  const origin = -dot3(s.origin, s.run) - s.lip - springEnd
  const run = s.run,
    side = s.side
  target.set(
    [
      -dot3(grid.e, run),
      -dot3(grid.u, run),
      dot3(grid.n, run),
      -dot3(at, run) - h * dot3(grid.u, run) - origin,
      dot3(grid.e, side),
      dot3(grid.u, side),
      -dot3(grid.n, side),
      dot3(at, side) + h * dot3(grid.u, side),
      springStep,
      c.chart.sites.length * riverSamples,
      0,
      origin,
    ],
    index,
  )
}

// The hanging stream runs toward its lip. Its tangent coordinates refer
// to the same launch district as the deck but use a fourth profile row.
// Accumulate arc length separately from elapsed time for droplet speeds.
export function springBed(c) {
  const s = c.spring
  if (!s?.blocks?.length) return null
  const origin = unitPoint(c.chart.sites[s.site].at)
  const across = dot3(s.origin, s.side)
  let prior,
    arc = 0
  const nodes = Array.from({ length: riverSamples }, (_, i) => {
    const d = springEnd - springStep * i
    const t = springCenter(d) + across
    if (i) arc += Math.hypot(springStep, t - prior)
    prior = t
    return [t, springStage(s, d), springWidth(d, 0), arc]
  })
  return {
    route: {
      site: c.chart.sites.length,
      step: springStep,
      start: -dot3(s.origin, s.run) - s.lip - springEnd,
      nodes,
    },
    district: s.site,
    origin,
    along: s.run.map((v) => -v),
    side: s.side,
  }
}
