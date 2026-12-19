import { wingFrame } from '../web/wingframe.js'
import catalog from '../internal/sim/catalog.json' with { type: 'json' }
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFileSync } from 'node:child_process'
import { passFar } from '../web/passframe.js'
const spans = (() => {
  const dir = mkdtempSync(join(tmpdir(), 'starwake-formation-'))
  try {
    const file = join(dir, 'ranges.json')
    execFileSync('go', ['test', '-run', '^TestMeetAllShips$', '-count=1', './internal/sim'], {
      env: { ...process.env, STARWAKE_MEET_SPAN: file },
      stdio: 'inherit',
    })
    return JSON.parse(readFileSync(file))
  } finally {
    rmSync(dir, { force: true, recursive: true })
  }
})()
const hulls = catalog.hulls.map((q) => q.length / 1000)
const sizes = [
  [320, 620],
  [365, 740],
  [390, 844],
  [640, 380],
  [748, 1024],
  [844, 390],
  [910, 460],
  [1024, 768],
  [1440, 900],
  [1920, 1080],
  [2320, 1024],
  [3440, 1440],
]
let near = Infinity,
  far = 0,
  checks = 0,
  frames = 0,
  fail = 0,
  padding = Infinity,
  unitGap = Infinity
const dot = (a, b) => a.reduce((sum, t, i) => sum + t * b[i], 0)
for (const [aID, first] of hulls.entries())
  for (const [bID, second] of hulls.entries())
    for (const [w, h] of sizes)
      for (const clear of [false, true])
        for (const flank of [-1, 1]) {
          // Preserve every legacy stress pose. Check all twelve real
          // seat bearings for each ordered pair at the live server range.
          const legacy = aID < 8 && bID < 8
          const sweep = legacy || process.argv.includes('--sweep')
          for (let i = sweep ? 0 : 120; i < 144; i += !sweep && i >= 120 ? 2 : 1) {
            const ang = ((i >= 120 ? Math.floor((i - 120) / 2) : i) * Math.PI) / 6
            const depth =
              i >= 120
                ? (Math.floor((i - 120) / 2) + i) % 2
                  ? -0.28
                  : 0.28
                : [0, 1, -1, 0.99999999999, -0.99999999999, 0.01, -0.87, 0.74, -0.4, 0.37, 0.28, -0.28][
                    Math.floor(i / 12)
                  ]
            const half = Math.sqrt(1 - depth * depth)
            const distance =
              i >= 120
                ? spans[aID][bID] / 1000
                : [0, 0.002, 0.41, 0.92, 1.5, 2.6, 4, 12, 28, 43, 96, 166][(i * 7 + Math.floor(i / 12)) % 12]
            const v = [half * Math.cos(ang), depth, half * Math.sin(ang)].map((k) => k * distance)
            const p = wingFrame(v, first, second, { w, h, fov: w < 900 ? 73 : 51, clear, flank })
            const f = (h * 0.5) / Math.tan((p.fov * Math.PI) / 360)
            const { yaw, pitch, ox, oy, range, box } = p
            const u = Math.cos(yaw),
              r = Math.sin(yaw),
              q = Math.cos(pitch),
              a = Math.sin(pitch)
            const right = [u, 0, r],
              up = [r * a, q, -u * a],
              forward = [r * q, -a, -u * q]
            const spots = []
            const limit = passFar(range + Math.hypot(...v) * 0.5, range + Math.hypot(...v) * 0.5)
            for (const [sign, length] of [
              [-0.5, first],
              [0.5, second],
            ]) {
              const d = range + sign * dot(v, forward),
                x = ox + (sign * f * dot(v, right)) / d,
                y = oy - (sign * f * dot(v, up)) / d
              const radius = 0.625 * length
              near = Math.min(near, d - radius)
              far = Math.max(far, d + radius)
              if (!(d + radius < limit)) throw Error('far clip')
              const norm = (f * radius) / d
              spots.push([x, y, norm])
              // For each image edge, evaluate the distance to its
              // 3D frustum plane. This covers the entire sphere without
              // assuming the closest tangent coincides with a test ray.
              const pad =
                Math.min(
                  (x - box.left) * d - radius * Math.hypot(f, ox - box.left),
                  (box.right - x) * d - radius * Math.hypot(f, box.right - ox),
                  (y - box.top) * d - radius * Math.hypot(f, oy - box.top),
                  (box.bottom - y) * d - radius * Math.hypot(f, box.bottom - oy),
                ) / d
              if (!(pad > 0)) throw Error(JSON.stringify({ aID, bID, w, h, clear, flank, i, pad }))
              padding = Math.min(padding, pad)
              if (!sweep) continue
              // Test the perspective silhouette with independently projected sample points.
              for (let j = 0; j < 24; j++) {
                const az = (Math.PI * 2 * j) / 24
                const side = radius * Math.cos(az),
                  deep = radius * Math.sin(az)
                const X = ox + (f * (sign * dot(v, right) + side)) / (d + deep)
                const Y = oy - (f * (sign * dot(v, up) + side)) / (d + deep)
                const gap = Math.min(X - box.left, box.right - X, Y - box.top, box.bottom - Y)
                if (!(gap >= 0)) fail++
                padding = Math.min(padding, gap)
                checks++
              }
            }
            frames++
            if (i >= 120) {
              const [[x, y, l], [b, c, t]] = spots
              unitGap = Math.min(unitGap, Math.hypot(x - b, y - c) / (l + t))
            }
          }
        }
console.log('hulls', hulls.length, 'frames', frames, 'samples', checks, {
  near,
  far,
  fail,
  padding,
  unitGap,
})
assert.ok(near > 0.003 && far < 420 && padding > 0 && unitGap > 1)
assert(frames >= hulls.length ** 2 * sizes.length * 4 * 12)
assert.equal(fail, 0)
