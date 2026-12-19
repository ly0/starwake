import { stationDesignCount as yardCount } from '../web/harbours.js'
import assert from 'node:assert/strict'
import * as T from 'three'
import { readFileSync } from 'node:fs'
import { hullAxes } from '../web/hullaxes.js'
import { structure } from '../web/dimensions.js'
import { vesselID } from '../web/vessels.js'
import { stars, portList } from '../web/galaxy.js'
import { hullOutline } from '../web/quayprofile.js'
import {
  localXYZ,
  closest,
  visibleCraft,
  craft,
  quayHull,
  quaySubjects,
  frameQuay,
  openingAngle,
} from '../web/quayframe.js'
import { accessCircle } from '../web/quayart.js'

const catalog = JSON.parse(readFileSync('internal/sim/catalog.json'))
const camera = new T.PerspectiveCamera(40, 1, 0.003, 1200)
const pt = new T.Vector3(),
  seed = new T.Vector3()
const modes = ['all', 'ships', 'gap', 'range']
const setups = [
  [320, 568],
  [390, 844],
  [844, 390],
  [900, 490],
  [1280, 720],
  [1920, 1080],
  [3440, 1440],
]
const extras = [
  ['warden'],
  ['guard'],
  ['trader'],
  ['pirate', 1],
  ['pirate', 2],
  ['raider', 1],
  ['raider', 2],
  ['raider', 3],
  ['trader', 2],
  ['trader', 3],
]
const seen = new Set()
let projections = 0,
  hullVertices = 0,
  maxError = 0,
  least = Infinity,
  frames = 0
function run(id, way, full) {
  const site = structure(id, way, catalog)
  const hub = quayHull({ id: 'pier', ...site.e }, site)
  const n = full ? 128 : 1 + (id % 19)
  const ships = Array.from({ length: n }, (_, i) => {
    const index = i % 18
    const [kind, variant] = extras[index - 8] || ['player']
    const a = 2.3999632297 * (i + id),
      b = ((i + 1) / (n + 1)) * 1.8 - 0.9
    const scale = i % 3 === 0 ? 7.8 : i % 3 === 1 ? 12 : 2.6 + i * 0.1
    const e = {
      id: 'u' + i,
      kind,
      class: index,
      variant,
      x: hub.e.x + scale * Math.cos(a) * Math.cos(b),
      y: hub.e.y + scale * Math.sin(a) * Math.cos(b),
      z: scale * Math.sin(b),
    }
    assert.equal(vesselID(e), index)
    const q = craft(e, e, catalog)
    q.attitude = new T.Quaternion().setFromEuler(new T.Euler(i * 0.51, a, b, 'YZX'))
    return q
  })
  const chosen = ships[id % n],
    peer = closest(ships, chosen)
  const index = id + way
  const [w, h] = setups[index % setups.length],
    box = { w, h, left: 18, top: 102, right: w - 18, bottom: h - (w < 680 ? 152 : 112) }
  for (const mode of modes) {
    if (!peer && (mode === 'gap' || mode === 'ships')) continue
    const group = quaySubjects(mode, hub, ships, chosen, peer)
    const angle = full
      ? openingAngle(group, box, hub, chosen, peer, mode, ships)
      : { yaw: index * 2.39996, pitch: Math.sin(id + 1) * 1.49 }
    const v = frameQuay(group.bounds, box, angle.yaw, angle.pitch)
    camera.fov = v.fov
    camera.position.fromArray(v.eye)
    camera.lookAt(...v.aim)
    camera.setViewOffset(w, h, w / 2 - v.ox, h / 2 - v.oy, w, h)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    frames++
    const check = (p) => {
      pt.fromArray(p).project(camera)
      const x = ((pt.x + 1) * w) / 2,
        y = ((1 - pt.y) * h) / 2
      const screen = v.project(p)
      maxError = Math.max(maxError, Math.abs(screen.x - x), Math.abs(screen.y - y))
      least = Math.min(least, x - box.left, box.right - x, y - box.top, box.bottom - y)
      assert.ok(Math.abs(pt.z) < 1)
      projections++
    }
    for (const { p } of group.bounds) check(p)
    if (group.facility) {
      const trace = accessCircle(hub.p, chosen.p, hub.r, v)
      for (let j = 0; j < 48; j++) {
        const p = trace.at((j * Math.PI) / 24)
        assert.ok(
          p.x >= box.left - 0.001 &&
            p.x <= box.right + 0.001 &&
            p.y >= box.top - 0.001 &&
            p.y <= box.bottom + 0.001,
        )
      }
    }
    for (const q of group.contacts) {
      if (!full && q !== chosen) continue
      const model = vesselID(q.e)
      const axis = hullAxes[model]
      const k = q.length * 1e-8
      const r = hullOutline(q, v, false)
      let x1 = Infinity,
        x2 = -Infinity,
        y1 = Infinity,
        y2 = -Infinity
      seed.fromArray(q.p)
      for (let j = 0; j < axis.length; j += 3) {
        pt.fromArray(axis, j)
          .multiplyScalar(k)
          .applyQuaternion(q.attitude)
          .add(seed)
          .project(camera)
        const x = ((pt.x + 1) * w) / 2,
          y = ((1 - pt.y) * h) / 2
        x1 = Math.min(x1, x)
        x2 = Math.max(x2, x)
        y1 = Math.min(y1, y)
        y2 = Math.max(y2, y)
        hullVertices++
      }
      maxError = Math.max(
        maxError,
        Math.abs(x1 - r.left),
        Math.abs(x2 - r.right),
        Math.abs(y1 - r.top),
        Math.abs(y2 - r.bottom),
      )
      least = Math.min(least, x1 - box.left, box.right - x2, y1 - box.top, box.bottom - y2)
    }
  }
}
// Put an unselected third vessel exactly in front of the first. Reframe
// without changing either of the original ships or the observer's zoom.
for (const [w, h] of [
  [1920, 1080],
  [390, 844],
]) {
  const hub = quayHull({ id: 'pier', ...structure(0, 34, catalog).e }, structure(0, 34, catalog))
  const box = { w, h, left: 22, top: 92, right: w - 22, bottom: h - 130 }
  for (let index = 0; index < 40; index++) {
    const a = { id: 'one', p: [1, 1, 1], r: 0.16 }
    const b = { id: 'two', p: [1 + Math.sin(index), 1 + Math.cos(index), 1.15], r: 0.2 }
    const group = quaySubjects('gap', hub, [a, b], a, b)
    const view = (scene) => {
      const { yaw, pitch } = openingAngle(group, box, hub, a, b, 'gap', scene)
      return frameQuay(group.bounds, box, yaw, pitch)
    }
    const first = view([a, b])
    const third = { id: 'three', p: first.eye.map((v, i) => (a.p[i] + v) * 0.5), r: 0.22 }
    const next = view([a, b, third])
    for (const ship of [a, b]) {
      const p = next.project(ship.p),
        q = next.project(third.p)
      if (q.z > 0 && q.z < p.z) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > q.k * third.r)
    }
  }
}
for (const star of stars) {
  const list = [...portList(star.id), ...star.gates]
  const way = list[star.id % list.length]
  const key = structure(star.id, way, catalog).key
  const all = !seen.has(key)
  run(star.id, way, all)
  seen.add(key)
}
for (const type of ['asteroid', 'station', 'gate', 'beacon', 'landmark', 'echo'])
  assert.ok(!visibleCraft({ kind: type }))
for (const extra of [{ docked: true }, { action: 'cross' }])
  assert.ok(!visibleCraft({ kind: 'player', ...extra }))
assert.deepEqual(localXYZ({ x: 2, y: -1, z: 5 }), [2, 5, 1])
console.log({ classes: seen.size, frames, projections, hullVertices, maxError, least })
assert.equal(seen.size, yardCount + 3)
assert.ok(least > -1e-5 && maxError < 1e-6)
console.log('PASS every system, installed facility, optical and tactical projections')
