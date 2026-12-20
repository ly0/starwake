// Exercise the camera separately from the real WebGL boom and the worker.
// This is a visibility check, never a substitute for server clearance.
import assert from 'node:assert/strict'
import { chaseCamera } from '../web/chase.js'
import { Crust, offsetPoint, smooth, unitPoint } from '../web/crust.js'
import { forestCache, surveyRadius } from '../web/stand.js'

const { sin, cos, abs, max, PI } = Math
const R = 6300000
const flat = { solid: true, R, level: () => 0, levelXYZ: () => 0 }
const back = (at, yaw, d, radius) => offsetPoint(at, -sin(yaw) * d, -cos(yaw) * d, radius)
const field = (at, yaw, d, top, width) => ({
  at,
  points: new Float64Array([...unitPoint(back(at, yaw, d, R), R), top, width, 5]),
})
function obstacles() {
  for (const at of [
    [0, 0],
    [0.48, PI - 0.000001],
    [PI / 2 - 0.000003, 1.5],
    [-PI / 2 + 0.000001, -2.3],
  ]) {
    for (const yaw of [0, PI * 0.5, -PI + 0.001]) {
      const camera = chaseCamera(flat)
      const mast = field(at, yaw, 57, 71, 5)
      const pitch = (s, cut = false, y = yaw) => camera.solve(at, 40, y, 125, 0.15, s, 1 / 60, cut)
      const safe = pitch(mast)
      assert.ok(safe > Math.atan2(31, 52))
      const after = pitch(null)
      assert.ok(after < safe && after > safe - 0.02)
      for (let i = 0; i < 180; i++) pitch(null)
      assert.equal(pitch(null), 0.15)
      // A replaced field, a cut, and a late survey from a distant valley
      // must never inherit a previous obstruction.
      assert.equal(pitch(mast, true), safe)
      assert.equal(pitch({ ...mast, at: back(at, yaw, surveyRadius, R) }, true), 0.15)
      assert.equal(pitch(mast, true, yaw + PI), 0.15)
      assert.equal(pitch(field(at, yaw, 174, 90, 2), true), 0.15)
      assert.equal(pitch(field(at, yaw, 40, 20, 8), true), 0.15)
      camera.reset()
      assert.equal(camera.solve(at, 220, yaw, 125, -1.31, null, 0), -1.31)
      const down = camera.solve(at, 40, yaw, 125, -1.31, null, 0, true)
      assert.ok(40 + 125 * sin(down) >= 5.49 && down < -0.25)
      assert.equal(camera.solve(at, 6200, yaw, 125, -1.31, mast, 0), -1.31)
    }
  }
  const gas = chaseCamera({ ...flat, solid: false })
  assert.equal(gas.solve([0, 0], 20, 0, 120, -0.73, null, 0), -0.73)
}
export function cameraSurvey(chart) {
  const c = new Crust(chart)
  const camera = chaseCamera(c),
    home = chart.sites[0].at
  let rays = 0,
    lifts = 0
  // Same low-altitude positions with twelve bearings per position.
  // Independently test the final sightline at 19 points, including
  // positions that do not coincide with the solver's marching steps.
  for (let z = -2700; z <= 2700; z += 90)
    for (let x = -2900; x <= 2800; x += 90) {
      const at = offsetPoint(home, x, z, c.R),
        ground = c.level(at)
      if (ground < 21 || ground > 1160) continue
      const headings = Array.from({ length: 12 }, (_, k) => (k * PI) / 6)
      if (headings.some((y) => c.level(back(at, y, 23, c.R)) > ground + 16)) continue
      const h = ground + 66.627
      const blend = smooth((h - 166) / 3500)
      const length = (75 + blend * 11) * 4.55,
        slope = 0.335 + 0.264 * blend
      for (const yaw of headings) {
        const angle = camera.solve(at, h, yaw, length, slope, null, 0, true)
        if (angle > slope) lifts++
        for (let j = 1; j < 20; j++) {
          const d = (length * j) / 20
          const gap = h + sin(angle) * d - c.level(back(at, yaw, d * cos(angle), c.R))
          assert.ok(gap > 0, 'ridge at ' + [x, z, yaw, j, gap])
        }
        rays++
      }
    }
  assert.ok(rays > 10000 && lifts > 200)
  // Rotate at 72 degrees/s under a real stand survey. Exercise the
  // wrap through north, the port tower, the canopy and a steep cliff.
  const survey = forestCache(c, home).update(0, 0).soundings
  let peak = 0,
    steps = 0
  for (const [x, z, rise, distance, tilt] of [
    [0, 0, 6.63, 69, -0.098],
    [0, 0, 6.63, 172.5, -0.098],
    [1060, 1440, 66.627, 341, 0],
    [1600, 270, 66.627, 189, 0],
    [1600, 270, 66.627, 341, -0.42],
    [-140, -288, 32, 105, -0.43],
    [50, 30, 21, 131, -0.22],
  ]) {
    const at = offsetPoint(home, x, z, c.R),
      h = c.level(at) + rise
    let previous
    for (let j = 0; j <= 300; j++) {
      let yaw = (j * 2 * PI) / 300
      if (yaw > PI) yaw -= 2 * PI
      const a = camera.solve(at, h, yaw, distance, 0.335 + tilt, survey, 1 / 60, j === 0)
      if (j > 0) {
        peak = max(peak, (abs(a - previous) * 180) / PI)
        steps++
      }
      previous = a
    }
  }
  assert.ok(peak < 2 && peak > 0.5, 'unsteady pan ' + peak)
  obstacles()
  return { rays, lifts, steps, peak }
}

export function inspectSurface(c) {
  const camera = chaseCamera(c),
    home = c.chart.sites[0].at
  let cases = 0
  for (const p of [
    home,
    ...[330, 780, 1740, 3150].map((d) => offsetPoint(home, d, d * 0.44, c.R)),
    [PI / 2 - 0.000003, 1.5],
    [-PI / 2 + 0.000001, -2.3],
    [0, PI - 0.000001],
  ]) {
    const h = c.level(p) + 98
    for (const [length, tilt] of [
      [96, -1.05],
      [357, 0.31],
      [818, -0.27],
    ]) {
      for (let j = 0; j < 12; j++) {
        const yaw = (j * PI) / 6
        const theta = camera.solve(p, h, yaw, length, tilt, null, 0, true)
        assert.ok(Number.isFinite(theta) && theta >= tilt && theta <= 1.547)
        for (let k = 1; k <= 157; k++) {
          const d = (k * length) / 157
          const gap = h + d * sin(theta) - c.level(back(p, yaw, d * cos(theta), c.R))
          assert.ok(gap > 0, 'obstructed view ' + [c.terrain, p, yaw, k, gap])
        }
        cases++
      }
    }
  }
  return cases
}
