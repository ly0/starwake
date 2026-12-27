import assert from 'node:assert/strict'
import * as T from 'three'
import { pilotStation } from '../web/frontseat.js'
import { markerOffset } from '../web/landinghud.js'

// The label can switch sides. Its lead and the entire click area must fit.
for (const lead of [19, 34]) {
  const block = (a, b) => (left, top, right, bottom) =>
    left <= b && right >= a && top <= 232 && bottom >= 232
  const other = -lead - 83
  assert.equal(markerOffset(undefined, 230, 232, 500, 83, lead), lead)
  assert.equal(markerOffset(undefined, 370, 232, 500, 83, lead), other)
  assert.equal(markerOffset(block(253, 317), 230, 232, 500, 83, lead), other)
  assert.equal(markerOffset(block(280, 335), 370, 232, 500, 83, lead), lead)
  assert.equal(markerOffset(block(359, 362), 370, 232, 500, 83, lead), lead)
  assert.equal(markerOffset(block(236, 240), 230, 232, 500, 83, lead), other)
  assert.equal(markerOffset(block(235, 278), 230, 254, 500, 83, lead), lead)
  assert.equal(markerOffset(block(235, 278), 230, 215, 500, 83, lead), other)
  assert.equal(markerOffset(block(235, 278), 230, 190, 500, 83, lead), lead)
  assert.equal(markerOffset(block(57, 98), 36, 232, 500, 83, lead), undefined)
  assert.equal(markerOffset(block(370, 420), 464, 232, 500, 83, lead), undefined)
  assert.equal(markerOffset(block(80, 410), 230, 232, 500, 83, lead), undefined)
}

const node = new T.Group()
node.scale.setScalar(3.2)
const deck = pilotStation({ node, inCabin: { value: false } }, 6300000)
const cam = new T.PerspectiveCamera(60, 1, 0.02, 5000)
assert.equal(deck.panelGuard(cam, 1512, 944), undefined)
globalThis.document = { createElement: () => ({ getContext: () => ({}) }) }
try {
  deck.set(true)
} finally {
  delete globalThis.document
}
const faces = node.children[0].children[1].geometry.getAttribute('position')
assert.equal(faces.count, 14 * 6)
const covered = new Set()
let checked = 0, poses = 0
const corner = new T.Vector3()
const v = new T.Vector3()
const state = { yaw: 1.25, pitch: -0.21, bank: 0.37 }
node.rotation.set(state.pitch, -state.yaw, state.bank, 'YXZ')
node.updateMatrixWorld(true)

for (const [width, height] of [[1512, 944], [844, 390], [390, 844], [320, 736], [960, 960]]) {
  cam.aspect = width / height
  for (const yaw of [0, 0.47, -0.75, 0.93, 1.48, 1.94, -1.94]) {
    for (const pitch of [0, -1.15, 0.46, 0.71]) {
      for (const scale of [1, 0.2, 2]) {
        deck.centre()
        deck.turn(yaw, pitch)
        deck.head.zoom(scale)
        cam.zoom = deck.head.pose(cam, node.scale.x, state)
        cam.updateProjectionMatrix()
        cam.updateMatrixWorld(true)
        const guard = deck.panelGuard(cam, width, height)
        poses++
        if (pitch === -1.15) assert(!guard(width / 2, height / 2, width / 2, height / 2))
        if (!yaw && !pitch && scale === 1 && width === 1512) {
          assert(!guard(738, 411, 778, 453))
          assert(guard(738, 678, 778, 720))
          assert(deck.panelAt(cam, (2 * 782) / width - 1, 1 - (2 * 698) / height))
        }
        // Independent projection of the interior of both triangles. Include
        // near-edge samples and panels that cross the camera plane.
        for (let i = 0; i < faces.count; i += 3) {
          for (const [a, b] of [[0.01, 0.01], [0.98, 0.01], [0.01, 0.98], [0.33, 0.33]]) {
            v.fromBufferAttribute(faces, i).multiplyScalar(1 - a - b)
            v.addScaledVector(corner.fromBufferAttribute(faces, i + 1), a)
            v.addScaledVector(corner.fromBufferAttribute(faces, i + 2), b)
            v.applyMatrix4(node.matrixWorld).project(cam)
            if (Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) > 1) continue
            const x = (1 + v.x) * width * 0.5
            const y = (1 - v.y) * height * 0.5
            assert(guard(x, y, x, y), 'unprotected instrument ' + Math.floor(i / 6))
            covered.add(Math.floor(i / 6))
            checked++
          }
        }
      }
    }
  }
}
assert.equal(covered.size, 14)
const plate = { x: -0.435, y: 0.822, z: -2.989, width: 0.291 }
for (const release of [
  () => deck.turn(0.02, 0),
  () => deck.head.zoom(1.1),
  () => deck.inspect(plate),
  () => deck.centre(),
]) {
  deck.inspect(plate)
  assert(deck.head.reading())
  release()
  assert(!deck.head.reading())
}
deck.set(false)
assert.equal(deck.panelGuard(cam, 1512, 944), undefined)
deck.dispose()
console.log('PASS label sides, hidden and rotated instruments', { poses, checked, screens: covered.size })
