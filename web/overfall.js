// See internal/sim/overfall.go. Convert to the lip's tangent frame once
// for each survey. A rebase must not move either bank relative to the jet.
import { basis, unitPoint, mix, smooth } from './geodesy.js'
const { abs, max, sin, cos } = Math

export function springFrame(chart) {
  const s = chart.spring
  if (!s) return null
  const at = chart.sites[s.site].at
  const pad = unitPoint(at, chart.radius)
  const { e, n } = basis(at)
  const [x, y] = s.mouth,
    [a, b] = s.axis
  return {
    ...s,
    origin: pad.map((q, k) => q + e[k] * x + n[k] * y),
    run: e.map((q, k) => q * a + n[k] * b),
    side: e.map((q, k) => q * b - n[k] * a),
  }
}

export function springCenter(t) {
  t = max(0, t)
  return 6.4 + smooth(t / 42) * (7.72 * sin(t * 0.074) - 5.2 * sin(t * 0.032))
}
export function springStage(s, t) {
  t = max(t, 0)
  return (
    s.rise +
    0.109 * t +
    5.7 * smooth((t - 16) / 17) +
    8.9 * smooth((t - 47) / 27) +
    23.4 * smooth((t - 89) / 40)
  )
}
export function springWidth(t, ripple) {
  return (
    11.6 +
    1.32 * sin(t * 0.19) +
    0.61 * ripple +
    3.8 * smooth((t - 6) / 13) -
    4.1 * smooth((t - 34) / 14) +
    4.9 * smooth((t - 88) / 15)
  )
}
export function springAt(s, d, x, h, hit, joints) {
  if (d <= -84 || d >= 216 || abs(x) >= 109) return h
  const t = max(d, 0)
  const w = x - springCenter(t)
  const ripple = sin(x * 0.33 + d * 0.14) * cos(x * 0.107 - d * 0.29)
  const throat = springWidth(d, ripple)
  const edge = abs(w) - throat
  const canyon = smooth((d + 84) / 46) * (1 - smooth((d - 147) / 69)) * (1 - smooth((abs(x) - 44) / 65))
  const base = springStage(s, t)
  const tail = smooth((t - 118) / 22)
  const bed = max(-3.46, edge * 0.506) + 0.39 * ripple + tail * (18 + 5 * ripple)
  const shoulder = smooth(edge / 27) * (13.8 + 6.8 * sin(d * 0.069 + x * 0.16) + 3.8 * cos(d * 0.29))
  const bank = base + bed + shoulder
  // Step the two buttresses back by different amounts. Change the
  // orientation below the shelf and break up the apron at the water.
  const side = smooth(edge / 22)
  const horn = joints(18616, (w + 0.57 * d) / 39, (d - 0.13 * w) / 17)
  const crack = joints(18617, (w - 0.43 * d) / 15, (d + 0.027 * w) / 9)
  const chip = joints(18618, w * 0.15 + d * 0.087, d * 0.31 - w * 0.05)
  const strata = sin(0.68 * d + 0.16 * w + 1.02 * crack)
  const extension = (16.4 + 16.8 * horn + 6.24 * crack + 0.044 * x) * side
  const ramp = smooth((d + 27 + extension) / 27)
  const plinth = smooth((-d - 1) / 10) * smooth((d + 58) / 25)
  const front = bank + side * (7.8 * horn + 4.8 * crack + 3.1 * chip)
  let face = mix(-22 + 0.33 * (d + 28) + 3 * ripple, front, ramp)
  face +=
    plinth *
    (8.5 * crack + 5.7 * chip + 3.67 * strata + 4.6 * ripple + 3.84 * sin(1.2 * d + 0.21 * w + crack))
  if (hit) {
    const shelf = smooth((d + 5.5) / 5.5) * (1 - smooth((t - 128) / 15)) * (1 - smooth((edge - 2) / 13))
    hit.water = mix(hit.water, base, shelf)
  }
  return mix(h, face, canyon)
}
export function springCut(s, px, py, pz, h, hit, joints) {
  const x = px - s.origin[0],
    y = py - s.origin[1],
    z = pz - s.origin[2]
  if (x * x + y * y + z * z > 282 * 282) return h
  const d = s.run[0] * x + s.run[1] * y + s.run[2] * z - s.lip
  const w = s.side[0] * x + s.side[1] * y + s.side[2] * z
  return springAt(s, d, w, h, hit, joints)
}
