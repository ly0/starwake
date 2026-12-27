// Check the actual instrument mesh without creating a GPU context.
import assert from 'node:assert/strict'
import * as T from 'three'
import { bridgeGlass } from '../web/bridgeglass.js'
import { helmCamera } from '../web/spacehelm.js'
import { panelGuard } from '../web/panelguard.js'
import { placeContact } from '../web/contactlabels.js'

function check(box, left, top, right, bottom) {
  assert(box, 'missing display reservation')
  for (const [k, value] of Object.entries({ left, top, right, bottom }))
    assert(Math.abs(box[k] - value) < 1e-7, k + ' ' + box[k] + ' vs ' + value)
}

// A display crossing the eye. At depth 1, the two sloping edges hit
// (0, ±0.5). A shifted 90° view has a 200 px focal length at (280,210).
const g = new T.BufferGeometry()
const a = [-1, 0.5, -2],
  b = [-1, -0.5, -2],
  c = [2, -0.5, 1],
  d = [2, 0.5, 1]
g.setAttribute('position', new T.Float32BufferAttribute([a, b, c, a, c, d].flat(), 3))
const screen = new T.Mesh(g)
const guard = panelGuard(screen)
const eye = new T.PerspectiveCamera(90, 1.5, 1, 20)
eye.setViewOffset(600, 400, 20, -10, 600, 400)
const boxes = []
for (const flip of [1, -1]) {
  screen.scale.x = flip
  screen.updateMatrixWorld()
  const hit = guard(eye, 600, 400, boxes)
  assert.equal(boxes.length, 1)
  check(boxes[0], flip > 0 ? 180 : 280, 110, flip > 0 ? 280 : 380, 310)
  const x = 280 - 50 * flip
  assert(hit(x, 210, x, 210))
  const beyond = 280 - 260 * flip
  assert(!hit(beyond, 0, beyond + 1, 15))
  assert(guard(eye, 600, 400)(x, 210, x, 210))
}
// Move the rear edge in front of the eye but closer than the near
// plane. Its intersection now lies at x=-1 after the reflection.
for (const k of [2, 4, 5]) g.attributes.position.setZ(k, -0.5)
guard(eye, 600, 400, boxes)
assert.equal(boxes.length, 1)
check(boxes[0], 80, 110, 380, 310)
screen.position.z = 3
screen.updateMatrixWorld()
assert(!guard(eye, 600, 400, boxes)(0, 0, 600, 400))
assert.deepEqual(boxes, [])

const ctx = new Proxy({}, { get: () => () => {} })
let bridge
globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
try {
  bridge = bridgeGlass()
} finally {
  delete globalThis.document
}
const ship = new T.Group()
const seat = helmCamera(0)
const cam = new T.PerspectiveCamera()
const state = {
  self: { shield: 10, maxShield: 10, hull: 50, maxHull: 50, energy: 85, speed: 12, cargo: 1 },
  entities: [],
}
let mesh, interior
const renderer = {
  clearDepth() {},
  render(scene, camera) {
    scene.updateMatrixWorld()
    camera.updateMatrixWorld()
    mesh = scene.children.find((o) => o.material?.map?.isCanvasTexture)
    interior = camera
  },
}

const edges = new Set()
let poses = 0,
  panels = 0,
  empty = 0,
  trimmed = 0
for (const [w, h, shift] of [
  [1536, 900, 0],
  [844, 390, 22],
  [390, 844, -77],
]) {
  const viewport = new T.Box2(new T.Vector2(), new T.Vector2(w, h))
  for (const dx of [0, -88, 97, -365, 390]) {
    for (const dy of [0, 97, -230]) {
      for (const zoom of [0.8, 1, 3]) {
        seat.home()
        seat.drag(dx, dy)
        seat.zoom(zoom)
        seat.apply(cam, ship, 0, w, h, shift)
        bridge.draw(renderer, cam, seat, state, ship, new Map(), ++poses)
        const pos = mesh.geometry.getAttribute('position')
        assert.equal(pos.count, 11 * 6)
        const hit = panelGuard(mesh)(interior, w, h)
        const inverse = seat.head.clone().invert()
        const focal = h / (2 * Math.tan((cam.fov * Math.PI) / 360))
        let n = 0
        // Project all six vertices in metres using the lens and head pose
        // directly. A panel turning past the eye is outside these views.
        for (let i = 0; i < pos.count; i += 6) {
          const rect = new T.Box2()
          for (let j = i; j < i + 6; j++) {
            const v = new T.Vector3().fromBufferAttribute(pos, j).applyQuaternion(inverse)
            if (v.z > -interior.near) continue
            const x = w / 2 - (v.x * focal) / v.z
            const y = h / 2 + shift + (v.y * focal) / v.z
            rect.expandByPoint(new T.Vector2(x, y))
            if (x > 0 && x < w && y > 0 && y < h) assert(hit(x - 0.01, y - 0.01, x + 0.01, y + 0.01))
          }
          rect.intersect(viewport)
          if (rect.isEmpty()) continue
          const { min, max } = rect
          check(seat.screens[n++], min.x, min.y, max.x, max.y)
          if (!min.x || !min.y || max.x === w || max.y === h) trimmed++
          if (!min.x) edges.add('left')
          if (!min.y) edges.add('top')
          if (max.x === w) edges.add('right')
          if (max.y === h) edges.add('bottom')
        }
        assert.equal(seat.screens.length, n)
        if (!dx && !dy && zoom === 0.8 && w > h) assert.equal(n, 11)
        panels += n
        if (!n) empty++
      }
    }
  }
}
assert(empty)
assert.equal(edges.size, 4)

// Force a horizontal 62px leader. Both captions clear the panels by 8px
// and both panels are over 28px from the bracket. Only the line crosses.
const left = { left: 146, right: 168, top: 96, bottom: 204 }
const right = { left: 232, right: 254, top: 96, bottom: 204 }
const rail = { left: 164, right: 236, top: 0, bottom: 300 }
const bounds = { left: 0, right: 400, top: 0, bottom: 300 }
for (const flip of [false, true]) {
  const blocks = flip ? [left, right, rail] : [right, left, rail]
  const p = { x: 200, y: 150, selected: true, flip }
  const place = (displays, id) => placeContact({ ...p, displays }, 80, 34, bounds, blocks, id)
  const prior = place()
  assert.deepEqual(place([]), prior)
  assert.equal(prior.d, 62)
  assert.equal(prior.align, flip ? 'right' : 'left')
  const safe = place([blocks[0]], prior.id)
  assert.equal(safe.align, flip ? 'left' : 'right')
  assert.equal(safe.d, 62)
  assert.equal(place([left, right], safe.id), null)
}

// A diagonal lead must clear the same instrument after the preferred
// side flips. Neither the bracket nor either caption touches the dial.
for (const flip of [false, true]) {
  const marks = [{ left: flip ? 155 : 232, right: flip ? 168 : 245, top: 134, bottom: 142 }]
  const p = { x: 200, y: 150, flip, clearance: 56 }
  const first = placeContact(p, 80, 34, bounds, marks)
  assert.equal(first.align, flip ? 'right' : 'left')
  const next = placeContact({ ...p, displays: marks }, 80, 34, bounds, marks, first.id)
  assert.equal(next.align, flip ? 'left' : 'right')
}

// A vertical lead has zero width but still needs a two-pixel gutter.
for (const gap of [1.9, 2.1]) {
  const displays = [{ left: 200 + gap, right: 244, top: 184, bottom: 193 }]
  const p = { x: 200, y: 150, selected: true, clearance: 52, displays }
  const next = placeContact(p, 80, 34, bounds, displays)
  assert.equal(next.oy > 0, gap > 2)
}
console.log('PASS bridge display boxes and contact leaders', { poses, panels, trimmed, empty })
