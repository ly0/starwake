// Check against the raw system catalogue, without deriving the expected
// normals or the occlusion answer from the projection path under test.
import { referenceHost } from './referencehost.mjs'
import assert from 'node:assert/strict'
import { stars, surveyChart } from '../web/galaxy.js'
import { fieldAt, lens } from '../web/parallax.js'
import {
  groundTracks,
  groundPoint,
  surfaceArc,
  surfaceHit,
  spotLens,
  groundArc,
} from '../web/groundtrack.js'
import { subpoints } from '../web/groundui.js'
import { setNightways } from '../web/nightways.js'

const count = { port: 0, lift: 0, gate: 0, deep: 0 }
const dot = (a, b) => a.reduce((v, d, i) => v + d * b[i], 0)
const length = (p) => Math.hypot(...p)
const diff = (a, b) => a.map((x, i) => x - b[i])
const vec = (w) => [w[0], w[6], w[1]]
const xyz = (b) => [b[0], b[2], b[1]]
const check = (x, y, tolerance = 1e-5) => {
  if (!(Math.abs(x - y) < tolerance)) assert.fail([x, y, tolerance])
}
let worlds = 0,
  max = 0,
  installed = 0,
  shadow = 0,
  hidden = 0,
  clear = 0,
  near = 0,
  arcPairs = 0,
  old = 0

// Use the closest point on the finite observer-to-ground segment for
// occlusion. Anything behind the surface does not count.
function obstruction(field, q, s) {
  const target = q.xyz.map((x, i) => x + q.radius * s.normal[i])
  const path = diff(target, field.origin)
  const d = length(path)
  if (dot(s.normal, path) >= 0) return 'back'
  for (const b of field.discs) {
    if (q === b) continue
    const center = diff(b.xyz, field.origin)
    const u = Math.max(0, Math.min(1, dot(center, path) / dot(path, path)))
    if (length(center.map((x, i) => x - u * path[i])) < b.radius) return 'other'
  }
  return 'clear'
}
for (const a of stars) {
  const received = new Set()
  const field = fieldAt(a.id, 0)
  assert.deepEqual(subpoints(field, field.light), [])
  for (const b of field.bodies) {
    const sites = groundTracks(a.id, b.way)
    if (!sites.length) continue
    ++worlds
    max = Math.max(max, sites.length)
    const marked = subpoints(field, b)
    const moist = b.terrain === 0 || b.terrain === 7
    const lamps = []
    const uniforms = {
      cloudDeck: { value: { z: Number(moist) } },
      harbourLights: {
        value: Array.from({ length: 3 }, () => ({ set: (...data) => lamps.push(data) })),
      },
      colonies: {},
    }
    setNightways(uniforms, field, b)
    const wanted = sites.filter((s) => s.kind !== 'gate' && moist)
    assert.equal(uniforms.colonies.value, wanted.length)
    assert.equal(lamps.length, wanted.length)
    for (const [i, p] of lamps.entries()) {
      const s = wanted[i]
      assert.deepEqual(p, [...s.normal, s.kind === 'lift' ? 2 : 1])
      installed++
    }
    for (const [k, s] of sites.entries()) {
      assert(!received.has(s.way))
      received.add(s.way)
      const w = a.ways[s.way]
      const center = xyz(a.bodies[b.way - 5])
      const origin = vec(w)
      const r = length(diff(origin, center))
      assert.equal(s.host, referenceHost(a, w))
      assert.equal(s.kind, s.way === 1 ? 'lift' : w[5] ? 'port' : 'gate')
      count[s.kind]++
      assert(s.height > 0)
      check(length(s.normal), 1, 1e-12)
      check(s.height, r - b.radius)
      check(length(center.map((x, i) => x + r * s.normal[i] - origin[i])), 0)
      const f = fieldAt(a.id, s.way)
      const q = f.byKey.get(b.key)
      const p = groundPoint(f, q, s)
      if (!p.visible) assert.fail([a.id, s.way, p.occluder?.key, p.behind])
      check(p.range, s.height)
      check(p.height, Math.PI / 2, 5e-8)
      const pose = spotLens(p)
      const cam = lens(pose.yaw, pose.pitch, pose.cone, 1280, 910)
      const pin = cam.project(p.ray)
      check(pin.x, 640)
      check(pin.y, 455)
      const hit = surfaceHit(f, q, cam.f)
      check(hit.range, s.height)
      check(surfaceArc(s, hit.normal), 0, 1e-4)
      near++
      const test = marked[k]
      assert.equal(test.site, s)
      const occ = obstruction(field, b, s)
      assert.equal(test.behind ? 'back' : test.occluder ? 'other' : 'clear', occ)
      if (occ === 'back') hidden++
      else if (occ === 'other') shadow++
      else {
        const hit = surfaceHit(field, b, test.ray)
        assert(hit)
        check(surfaceArc(s, hit.normal), 0, 0.008)
        clear++
      }
      assert.equal(!!spotLens(test), test.visible)
      for (const t of sites.slice(k + 1)) {
        arcPairs++
        const expect = b.radius * Math.acos(Math.max(-1, Math.min(1, dot(t.normal, s.normal))))
        check(surfaceArc(s, t.normal), expect)
        const rays = groundArc(f, q, s, t, 16)
        assert.equal(rays.length, 17)
        for (const [j, v] of rays.entries()) {
          if (!v) continue
          const h = surfaceHit(f, q, v)
          assert(h)
          check(surfaceArc(s, h.normal), (expect * j) / 16, 0.001)
        }
      }
    }
  }
  for (const [i, w] of a.ways.entries()) {
    const gate = a.gates.includes(i)
    if (gate && !w[2]) count.deep++
    assert.equal(received.has(i), !!(w[5] || i === 1 || (gate && w[2])))
  }
  if (a.originGates) {
    const early = surveyChart(a.id, true)
    for (const i of a.gates) {
      const w = early.ways[i]
      const s = groundTracks(a.id, w[2] + 4, true).find((s) => s.way === i)
      if (!w[2]) {
        assert.equal(s, undefined)
        continue
      }
      check(s.height, length(diff(vec(w), xyz(a.bodies[w[2] - 1]))) - s.radius)
      ++old
    }
  }
}
console.log({ count, worlds, max, installed, shadow, hidden, clear, near, arcPairs, old })
assert.deepEqual(count, { port: 15206, lift: 4096, gate: 8214, deep: 2874 })
assert.equal(near, 27516)
assert.equal(worlds, 21317)
assert.equal(max, 3)
assert.equal(hidden + shadow + clear, near)
assert(shadow > 0 && hidden > 0 && clear > 0)
console.log('PASS all installed normals and sight lines, geodesics, legacy gates and lights')
