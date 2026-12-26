// Navigation stays on its original signal. These positions belong to
// the optical instrument and use the pressure datum of gasDeck().
import { dot3, unitPoint } from './geodesy.js'
import { hasCloudSea } from './cloudsea.js'
import { stormCentres } from './weatherplate.js'

export function cloudEyes(chart) {
  if (!hasCloudSea(chart)) return null
  return stormCentres(chart).map(({ id, at }) => ({
    cloud: true,
    key: 'eye-' + id,
    name: '气旋 0' + id,
    axis: unitPoint(at),
    kind: '风眼',
  }))
}

// Use km throughout, as in skyfinder. For a point on the cloud sphere
// visibility is determined at the *target*. A visible eye still has a
// negative elevation in the camera's local frame.
export function cloudFix(body, frame, radius) {
  const r = radius * 0.001
  const v = body.axis
  const d = v.map((n, i) => n * r - frame.eye.getComponent(i))
  const x = dot3(d, frame.e),
    y = dot3(d, frame.u),
    z = dot3(d, frame.n)
  const horizon = dot3(v, d) > 0
  return {
    key: body.key,
    name: body.name,
    kind: body.kind,
    body,
    cloud: true,
    bearing: Math.atan2(x, z),
    elevation: Math.atan2(y, Math.hypot(x, z)),
    distance: Math.hypot(x, y, z),
    horizon,
    visible: !horizon,
  }
}

// First intersection of the centre ray with the pressure sphere. Avoid
// subtracting two nearly equal roots. No reading above the limb.
export function deckRange({ height, tilt }, radius) {
  if (tilt <= 0) return null
  const depth = height * (2 * radius + height)
  const toward = (radius + height) * Math.sin(tilt)
  const disc = toward * toward - depth
  return disc < 0 ? null : depth / (toward + Math.sqrt(disc))
}

// A missed observation can be made on a different orbital leg. Return
// an instrument suggestion only. The pilot still picks a signal on L.
export function vantage(chart, eyes, fix) {
  if (!eyes || !fix) return
  const here = unitPoint(fix.at)
  const threshold = chart.radius / (chart.radius + fix.height)
  let best = -Infinity,
    mark
  for (const [i, signal] of chart.signals.entries()) {
    const at = unitPoint(signal.at)
    const rank = dot3(here, at)
    if (rank <= best || !eyes.some((body) => dot3(at, body.axis) >= threshold)) continue
    best = rank
    mark = 3 + i
  }
  return mark
}
