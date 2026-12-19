import { stationDesignCount as yardCount } from '../web/harbours.js'
// Independent depth and near-clip oracle, exhaustive at small resolution.
// Then project every facility type from three very different directions.
import * as T from 'three'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createStation, createGate } from '../web/architecture.js'
import { Scan, drawParts, mapPose } from '../web/profilescan.js'
import { structure } from '../web/dimensions.js'
import { stars, portList } from '../web/galaxy.js'
import { quayHull } from '../web/quayframe.js'
import { longGlass } from '../web/longglass.js'
const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const v = {
  X: [1, 0, 0],
  Y: [0, 1, 0],
  Z: [0, 0, 1],
  eye: [0, 0, 0],
  near: 0.2,
  ox: 52.63,
  oy: 31.3,
  focal: 70,
}
const models = []
const tag = new Map()
function tri(a, b, c, kind) {
  const shape = new T.BufferGeometry().setAttribute(
    'position',
    new T.Float32BufferAttribute([...a, ...b, ...c], 3),
  )
  const o = new T.Mesh(shape, new T.MeshBasicMaterial({ side: T.DoubleSide }))
  models.push(o)
  tag.set(o, kind)
}
tri([-0.7, 0.8, -1.7], [1, -0.82, -2], [-1.29, -0.91, -1.8], 0)
tri([0.68, 0.84, -1.12], [0.81, -0.32, -0.69], [-0.62, 0.38, -1.31], 1)
tri([-0.15, -0.04, -0.77], [0.3, 0.37, 0.16], [-0.41, -0.43, -0.52], 0)
tri([-0.16, -0.1, -0.18], [0.2, -0.13, -1], [0.12, 0.28, 0.31], 1)
tri([-0.18, 0.17, -0.11], [-0.19, 0.01, 0.18], [0.27, 0.87, -0.19], 0)
const w = 106,
  h = 71
const z = new Scan(w, h)
const ray = new T.Raycaster(),
  dir = new T.Vector3()
const identity = new T.Matrix4()
let tests = 0,
  covered = 0,
  ships = 0
for (const pass of [models, [...models].reverse()]) {
  z.clear()
  for (const part of pass) drawParts(z, part, identity, v, 1, tag.get(part))
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const index = i + j * w
      dir.set(i + 0.5 - v.ox, v.oy - j - 0.5, -v.focal).normalize()
      ray.set(new T.Vector3(), dir)
      const front = ray.intersectObjects(models, false).find((q) => -q.point.z >= v.near)
      if (!front) assert.equal(z.z[index], 0)
      else {
        const d = -front.point.z
        assert(Math.abs(z.z[index] * d - 1) < 2e-6, [i, j, d, z.z[index]])
        assert.equal(z.panel[index], tag.get(front.object))
        ships += tag.get(front.object)
        covered++
      }
      tests++
    }
}
assert(covered > 5000 && ships > 2000)
const seen = new Set()
const scan = new Scan(440, 286)
const info = { w: 440, h: 286, left: 10, right: 430, top: 20, bottom: 254 }
let pixels = 0,
  frames = 0,
  diff = 0
for (const star of stars) {
  for (const way of [...portList(star.id), ...star.gates]) {
    const site = structure(star.id, way, catalog)
    if (seen.has(site.key)) continue
    seen.add(site.key)
    const hub = quayHull({ id: 'q', ...site.e }, site)
    const pose = mapPose(site, hub.center)
    const obj = site.gate ? createGate(site.style) : createStation(site.style)
    const samples = []
    for (const from of [
      [0, 100, 0],
      [32, 3, -71],
      [-1, 2, 1],
    ]) {
      const eye = from.map((x, i) => x + hub.p[i])
      const view = longGlass(eye, hub, info)
      scan.clear()
      drawParts(scan, obj, pose, view, 1, 0)
      const image = new Uint8ClampedArray(scan.w * scan.h * 4)
      scan.paint(image, view.focal)
      let solid = 0
      const near = from[0] === -1
      for (let j = 0; j < scan.h; j++)
        for (let i = 0; i < scan.w; i++) {
          const k = i + j * scan.w
          if (scan.z[k] === 0) continue
          assert(scan.z[k] > 0 && scan.z[k] < 1 / view.near + 1e-5)
          assert(image[4 * k + 3] > 180)
          if (!near)
            assert(i > info.left && i < info.right && j > info.top && j < info.bottom, site.key)
          solid++
        }
      if (!near) assert(solid > 300, site.key + ' ' + solid)
      pixels += solid
      frames++
      samples.push(solid)
    }
    if (samples[0] !== samples[1]) diff++
  }
  if (seen.size === yardCount + 3) break
}
assert.equal(seen.size, yardCount + 3)
assert.equal(diff, seen.size)
console.log('PASS', { tests, covered, ships, frames, pixels, styles: seen.size })
