// Independently project the gate and the calibrated pilot mesh in the
// normal 7.8 km approach, using a real perspective transform. Support
// points suffice for separating two convex silhouettes.
import assert from 'node:assert/strict'
import * as T from 'three'
import { stars, gateName } from '../web/galaxy.js'
import { structure } from '../web/dimensions.js'
import { shipModel } from '../web/shipkeys.js'
import { hullAxes } from '../web/hullaxes.js'
import { portraitWeight } from '../web/skyframe.js'
import { landingPose, laneEndpoint, frameOffset } from '../web/flyby.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }

const compact = process.argv.includes('--compact')
const all = process.argv.includes('--all') || compact
const camera = new T.PerspectiveCamera()
const v = new T.Vector3()
const hull = new T.Quaternion(),
  rotation = new T.Euler(0, 0, 0, 'YZX')
const stats = {
  gates: 0,
  grazing: 0,
  poses: 0,
  points: 0,
  swung: 0,
  overlap: 0,
  minTop: 1,
  maxBottom: 0,
  minLeft: 1,
  maxRight: 0,
  minGap: 1,
  maxDolly: 0,
}
let miss
const misses = {}
const normals = Array.from({ length: 64 }, (_, i) => [
  Math.sin((i * Math.PI) / 32),
  -Math.cos((i * Math.PI) / 32),
])
function clearance(pixels, boat) {
  let largest = -Infinity
  for (const [x, y] of normals) {
    let a = Infinity,
      b = -Infinity
    for (let i = 0; i < pixels.length; i += 2) a = Math.min(a, x * pixels[i] + y * pixels[i + 1])
    for (let i = 0; i < boat.length; i += 2) b = Math.max(b, x * boat[i] + y * boat[i + 1])
    const d = a - b
    largest = Math.max(largest, d)
  }
  return largest
}
const hullPoints = (i) =>
  Float64Array.from(hullAxes[shipModel(i)], (k) => (k * catalog.hulls[i].length) / 1e11)
const bodies = catalog.hulls.map((h, i) => hullPoints(i))
function check(site, shape, w, h, pilot, spin = 0.88) {
  const small = w / h < 1.15
  const fov = small ? 65 + 16 * portraitWeight(w, h) : 51
  const cx = w * (small ? 0.505 : 0.463),
    cy = h * (small ? 0.523 : 0.626)
  const ratio = (catalog.hulls[pilot].length / 164) * (small ? Math.max(1, (0.88 * h) / w) : 1)
  // A solo seat includes the pilot's radius in addition to the gate
  // radius. Check the published physical endpoint, not a point inside
  // the rigid hull which a large ship can never reach on this approach.
  if (catalog.hulls[pilot].radiusMM) {
    const reach = Math.ceil(catalog.hulls[pilot].radiusMM / 1000) / 1000
    const delta = site.delta.map((v) => v * (1 + reach / site.radius))
    site = { ...site, composed: true, radius: site.radius + reach, gap: site.gap + reach, delta }
  }
  const { points } = shape
  const {
    slide = 0,
    shoulder = 0,
    yaw,
    pitch,
    range,
  } = landingPose(site, { hull: shipModel(pilot), points, ratio, w, h, cx, cy, fov })
  if (Math.abs(yaw - Math.atan2(site.delta[0], -site.delta[2])) > 0.02) stats.swung++
  if (range / 0.385 > stats.maxDolly) {
    stats.maxDolly = range / 0.385
    stats.longest = { id: site.id, way: site.way, w, h, pilot, ratio, range }
  }
  if (range / 0.385 > 3 && spin === 0.88) {
    const k = w + 'x' + h
    stats.distant ??= {}
    stats.distant[k] = (stats.distant[k] || 0) + 1
  }
  camera.fov = fov
  camera.aspect = w / h
  camera.setViewOffset(w, h, w * 0.5 - cx - slide * h, h * 0.5 - cy + frameOffset(w, h, shoulder), w, h)
  camera.position
    .set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    .multiplyScalar(range * ratio)
  camera.lookAt(0, 0, 0)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  const gate = new Float64Array(points.length * 2)
  const [x, y, z] = site.delta
  let k = 0
  for (const [e, s, a] of points) {
    v.set(x + e, y + a, z + s).project(camera)
    const u = 0.5 + 0.5 * v.x,
      b = 0.5 - 0.5 * v.y
    if (!(
      u >= 0.0679 &&
      u <= (small ? 0.9401 : 0.7731) &&
      b >= 0.0879 &&
      b <= (small ? 0.8481 : 0.8281) &&
      Math.abs(v.z) < 1
    )) {
      assert.fail(JSON.stringify({ id: site.id, way: site.way, u, b, w, h, pilot, yaw, pitch, range }))
    }
    stats.minTop = Math.min(stats.minTop, b)
    stats.maxBottom = Math.max(stats.maxBottom, b)
    stats.minLeft = Math.min(stats.minLeft, u)
    stats.maxRight = Math.max(stats.maxRight, u)
    stats.points++
    gate[k++] = (u * w) / h
    gate[k++] = b
  }
  const raw = bodies[pilot]
  const boat = new Float64Array((raw.length / 3) * 2)
  hull.setFromEuler(rotation.set(0.16, Math.PI / 2 - yaw - spin, 0.015, 'YZX'))
  k = 0
  for (let i = 0; i < raw.length; i += 3) {
    v.set(raw[i], raw[i + 1], raw[i + 2])
      .applyQuaternion(hull)
      .project(camera)
    if (slide) {
      stats.shipLow = Math.min(stats.shipLow ?? 1, 0.5 + 0.5 * v.x)
      stats.shipHigh = Math.max(stats.shipHigh ?? 0, 0.5 + 0.5 * v.x)
      if (0.5 + 0.5 * v.x < 0.062 || 0.5 + 0.5 * v.x > (small ? 0.945 : 0.778))
        stats.badShip = (stats.badShip || 0) + 1
    }
    boat[k++] = ((0.5 + 0.5 * v.x) * w) / h
    boat[k++] = 0.5 - 0.5 * v.y
  }
  const gap = clearance(gate, boat)
  if (gap <= 0) {
    stats.overlap++
    const m = [w, pilot, Math.abs(yaw - Math.atan2(site.delta[0], -site.delta[2])) > 0.02].join('/')
    misses[m] = (misses[m] || 0) + 1
    miss ??= { id: site.id, way: site.way, w, h, pilot, spin, yaw, pitch, range, gap }
  }
  stats.minGap = Math.min(stats.minGap, gap)
  stats.poses++
}
for (const star of stars) {
  if (!all && star.id > 83 && ![403, 1191, 2301, 4095].includes(star.id)) continue
  for (const way of star.gates) {
    const site = laneEndpoint(star.id, way, 'p1', catalog)
    const shape = structure(star.id, way, catalog)
    // The lane is rounded to the public 10 m step. A different radius
    // changes two grazing classifications near the 0.2 dot threshold.
    assert(Math.abs(site.gap - 7.8) < 0.01)
    assert(Math.abs(site.radius - 7.8 - site.hub.rimM / 1000) < 0.01)
    const normal = Math.abs(site.axis.n.reduce((n, v, i) => n + v * site.lane[i], 0))
    stats.gates++
    if (normal < 0.2) stats.grazing++
    const sizes =
      star.id === 0
        ? [
            [1920, 1080],
            [1720, 980],
            [1440, 900],
            [1280, 810],
            [1024, 740],
            [1100, 922],
            [390, 844],
            [320, 568],
            [844, 390],
          ]
        : compact
          ? [
              [1720, 980],
              [1150, 1000],
              [1280, 980],
              [1120, 1000],
              [1440, 900],
              [1920, 1080],
              [3440, 1440],
              [320, 810],
            ]
          : [
              [1720, 980],
              [390, 844],
            ]
    const pilots = star.id === 0 ? catalog.hulls.map((v, i) => i) : compact ? [1] : [0, 7]
    for (const size of sizes)
      for (const i of pilots)
        for (const angle of star.id === 0 ? [0, 0.88, Math.PI / 2, -1.9] : [0.88])
          check(site, shape, ...size, i, angle)
    if (!star.id) console.log(way, gateName(star, way), normal.toFixed(5))
  }
}
console.log(stats, miss ?? 'clear', misses)
if (all) {
  assert.equal(stats.gates, 11088)
  assert.equal(stats.grazing, 1604)
}
assert(stats.swung > 0)
assert.equal(stats.badShip || 0, 0)
assert(stats.minGap > 0.018)
assert(stats.maxDolly < 3)
assert.equal(stats.overlap, 0)
