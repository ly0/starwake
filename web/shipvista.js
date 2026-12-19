// First clear view of a large hull on the port apron. Project the real
// station and ship in kilometres. Only camera distance and view offset
// change. The port contact still points at the harbour transponder.
import { serviceBay } from './stationgauge.js'
import { hullAxes } from './hullaxes.js'
import { faceAngles } from './spatial.js'
import { portNormal } from './proportions.js'

const clamp = (x, a, b) => Math.max(a, Math.min(b, x))

function supports(site, box) {
  const { beacon, length, face } = site
  const heading = faceAngles(face)
  const yaw = Math.PI / 2 - (heading?.bearing ?? Math.atan2(-beacon[0], beacon[2]))
  const tilt = heading?.pitch ?? 0
  const a = Math.cos(yaw),
    b = Math.sin(yaw),
    c = Math.cos(tilt),
    d = Math.sin(tilt)
  const e = Math.cos(0.16),
    f = Math.sin(0.16)
  const axes = hullAxes[box.hull]
  const k = length * 1e-8
  const points = []
  // Flight uses YZX order, with a small idle roll. Leave an angular
  // allowance for that motion in the fitted margins below.
  for (let i = 0; i < axes.length; i += 3) {
    const u = axes[i] * k,
      v = axes[i + 1] * k,
      w = axes[i + 2] * k
    const y = e * v - f * w,
      z = e * w + f * v
    const x = c * u - d * y
    points.push(a * x + b * z, d * u + c * y, a * z - b * x)
  }
  const hullEnd = points.length
  // Compose for the working opening, not the entire 27–84 km skyline.
  // The rest of the city remains at full size behind this foreground.
  // On shorter vessels show the near portion of the same landing circle.
  const rim = Math.min(serviceBay.bore / 2000, length * 0.93)
  const out = portNormal(site.hub)
  const c0 = Math.cos(site.yaw), s0 = Math.sin(site.yaw)
  const vertical = Math.hypot(out[0],out[2])
  for (let i = 0; i < 24; i++) {
    const t = (i * Math.PI) / 12
    const side = Math.cos(t) * rim, up = Math.sin(t) * rim
    const depth = serviceBay.lead / 1000
    points.push(
      beacon[0] - out[0]*depth + c0*side - s0*out[1]*up,
      beacon[1] - out[1]*depth + vertical*up,
      beacon[2] - out[2]*depth - s0*side - c0*out[1]*up,
    )
  }
  points.push(...beacon)
  return { points, hullEnd }
}

// The projected extrema are monotone in the dolly when the frame
// contains the origin. Retain the closest feasible view. Horizontal
// and vertical shifts fit both subjects in the visible part of the HUD.
export function apronPose(site, box) {
  const { length, beacon: delta } = site
  const { w, h, cx, cy, fov, ratio } = box
  const narrow = w / h < 1.15
  const focal = h / (2 * Math.tan((fov * Math.PI) / 360))
  const left = w * (narrow ? 0.062 : 0.19)
  const right = w * (narrow ? 0.938 : 0.76)
  const top = h * (narrow ? 0.21 : 0.174)
  const bottom = h * (narrow ? 0.715 : 0.775)
  const { points, hullEnd } = supports(site, box)
  const lateral =
    Math.hypot(delta[0], delta[2]) < 0.075
      ? (faceAngles(site.face)?.bearing ?? -site.yaw)
      : Math.atan2(delta[0], -delta[2])
  const elevation = Math.atan2(delta[1], Math.hypot(delta[0], delta[2]))
  const rotated = new Float64Array(points.length)
  let best,
    score = -Infinity
  for (const [swing, tilt] of narrow
    ? [
        [0.98, 0.68],
        [1.33, 0.36],
        [0.62, 0.93],
        [1.49, 0.21],
      ]
    : [
        [1.31, 0.32],
        [1.5, 0.27],
        [1.16, 0.39],
        [1.64, 0.19],
      ]) {
    const yaw = lateral + swing
    const pitch = clamp(tilt - elevation * Math.cos(swing), delta[1] < 0 ? 0.38 : -0.76, 1.21)
    const a = Math.cos(yaw),
      b = Math.sin(yaw),
      c = Math.cos(pitch),
      d = Math.sin(pitch)
    let near = 0
    for (let i = 0; i < points.length; i += 3) {
      const x = points[i],
        y = points[i + 1],
        z = points[i + 2],
        forward = b * x - a * z
      rotated[i] = focal * (a * x + b * z)
      rotated[i + 1] = -focal * (c * y + d * forward)
      rotated[i + 2] = c * forward - d * y
      near = Math.max(near, -rotated[i + 2])
    }
    let x0, x1, y0, y1, shipLeft, shipRight, shipTop, shipBottom
    function fits(distance) {
      x0 = x1 = y0 = y1 = 0
      for (let i = 0; i < rotated.length; i += 3) {
        if (i === hullEnd) {
          shipLeft = x0
          shipRight = x1
          shipTop = y0
          shipBottom = y1
        }
        const q = 1 / (distance + rotated[i + 2])
        const x = rotated[i] * q,
          y = rotated[i + 1] * q
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
      return x1 - x0 <= right - left && y1 - y0 <= bottom - top
    }
    let lo = Math.max(near + 0.1, length * 1.23)
    let hi = Math.max(lo * 2, Math.hypot(...delta) + length)
    for (let n = 0; n < 12 && !fits(hi); n++) hi *= 2
    if (!fits(hi)) continue
    for (let n = 0; n < 13; n++) {
      const mid = (hi + lo) / 2
      if (fits(mid)) hi = mid
      else lo = mid
    }
    fits(hi)
    const anchorX = clamp(w * (narrow ? 0.56 : 0.544), left - x0, right - x1)
    const anchorY = clamp(h * (narrow ? 0.496 : 0.522), top - y0, bottom - y1)
    const i = rotated.length - 3
    const gap = Math.max(
      shipLeft - rotated[i] / (hi + rotated[i + 2]),
      shipTop - rotated[i + 1] / (hi + rotated[i + 2]),
    )
    const merit =
      (shipRight - shipLeft) / w +
      (0.28 * (shipBottom - shipTop)) / h +
      0.36 * clamp(gap / 28, -1, 1) -
      0.13 * Math.abs(swing - 1.29)
    if (merit > score) {
      score = merit
      best = {
        yaw,
        pitch,
        range: hi / ratio,
        slide: (anchorX - cx) / h,
        shoulder: (cy - anchorY) / (h * (narrow ? 0.24 : 0.34)),
      }
    }
  }
  return best || { yaw: lateral + 0.29, pitch: 0.187, range: 0.385 }
}
