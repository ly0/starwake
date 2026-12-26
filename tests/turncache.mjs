// The frustum at the current pose always wins over a predicted turn.
// Check the actual ordered index sent to the camera against a second,
// independently culled copy of the same survey without any look-ahead.
import assert from 'node:assert/strict'
import * as T from 'three'
import { half, line, stride, indices } from '../web/heightfield.js'
import { screenSheet, sightLines } from '../web/viewshed.js'

const radius = 5663500
const camera = new T.PerspectiveCamera(48, 1.6, 0.33, 460000)
const root = new T.Group(),
  clip = new T.Matrix4(),
  exact = new T.Frustum()
const geometry = new T.BufferGeometry()
const limits = screenSheet(geometry),
  reference = screenSheet(geometry)
const tile = { limits, geometry, stone: { geometry } }
const draw = sightLines(root, [tile], radius)
const vertices = new Float32Array(line * line * stride)
for (let j = 0; j < line; j++) {
  for (let i = 0; i < line; i++) {
    const b = (j * line + i) * stride,
      x = 3 * (i - half),
      z = 3 * (j - half)
    const y = 11 * Math.sin(x * 0.066) + 5 * Math.cos(z * 0.057)
    vertices.set([x, y, z, 0], b)
    vertices.set([x, y + 0.67, z, 0], b + 10)
  }
}
const entire = indices()
function survey(alternate) {
  const faces = entire.slice()
  // Rotate each triangle's starting corner to expose a stale index
  // after a refresh without moving any vertex or changing winding.
  if (alternate)
    for (let i = 0; i < faces.length; i += 3) {
      const start = faces[i]
      faces[i] = faces[i + 1]
      faces[i + 1] = faces[i + 2]
      faces[i + 2] = start
    }
  for (const part of [limits, reference]) {
    part.load({ vertices, faces })
    assert.equal(part.build(144, radius, false), 144)
  }
}
const seen = new Uint8Array((line - 1) ** 2)
let uploads = 0,
  tight = 0,
  draws = 0,
  extra = 0,
  cells = 0,
  reused = 0,
  hidden = 0
let serial = -1,
  baseline = -1,
  expected
function verify(mesh, alternate) {
  const count = Math.min(mesh.index.count, mesh.drawRange.count)
  const data = mesh.index.array
  seen.fill(0)
  let prev = -1
  for (let i = 0; i < count; i += 6) {
    const point = data[i + (alternate && mesh !== geometry ? 2 : 0)]
    const x = point % line,
      z = Math.floor(point / line)
    const left = half / 2 + tile.left,
      top = half / 2 + tile.top
    if (x >= left && x < left + half && z >= top && z < top + half)
      assert.fail('overlap with finer level')
    const cell = z * (line - 1) + x
    if (cell <= prev) assert.fail('wet triangle order')
    prev = cell
    seen[cell] = 1
    for (let k = 0; k < 6; k++) {
      const roll = alternate && mesh !== geometry ? (k % 3 === 2 ? -2 : 1) : 0
      if (data[i + k] !== entire[6 * cell + k + roll]) assert.fail('stale survey')
    }
  }
  const need = Math.min(expected.index.count, expected.drawRange.count)
  const index = expected.index.array
  for (let i = 0; i < need; i += 6) {
    const point = index[i + (alternate && expected !== geometry ? 2 : 0)]
    if (!seen[Math.floor(point / line) * (line - 1) + (point % line)]) assert.fail('missing cell')
  }
  // A narrowing field must retire surplus tiles, including every
  // single one when the camera looks away from the ground.
  const block = 16 * 16 * 6
  const allowance = need ? block * Math.max(4, Math.ceil((need * 0.28) / block)) : 0
  assert(count <= need + allowance, 'surplus')
  if (!need) hidden++
  cells += need / 6
  extra += (count - need) / 6
  assert.ok(count >= need)
  if (mesh !== geometry) {
    if (mesh.index.version !== serial) uploads++
    else reused++
    serial = mesh.index.version
  }
  if (expected !== geometry) {
    if (expected.index.version !== baseline) tight++
    baseline = expected.index.version
  }
  draws++
}

let alternate = false
const renderer = {
  render() {
    verify(tile.stone.geometry, alternate)
  },
}
for (const span of [
  [undefined, undefined],
  [-16, 16],
  [16, -16],
  [0, 0],
]) {
  ;[tile.left, tile.top] = span
  geometry.setIndex(new T.BufferAttribute(indices(tile.left, tile.top), 1))
  for (let j = 0; j < 257; j++) {
    if (j === 0 || j === 73 || j === 169) {
      alternate = !alternate
      survey(alternate)
    }
    // Accelerate, reverse the turn, zoom in and cut across the horizon.
    const a = j < 120 ? j * 0.028 : 3.36 - (j - 120) * 0.037
    const x = Math.sin(j * 0.02) * 7,
      z = 18 * Math.cos(j * 0.05)
    camera.zoom = j >= 72 && j < 94 ? 3.25 : 1
    camera.aspect = tile.left === 16 ? 0.51 : 1.6
    camera.updateProjectionMatrix()
    camera.position.set(x, 19, z)
    camera.lookAt(x + 30 * Math.sin(a), j > 250 ? 120 : 10 + 9 * Math.sin(2 * a), z + 30 * Math.cos(a))
    camera.updateMatrixWorld()
    root.rotation.y = span[0] === 0 ? 0.315 : 0
    root.updateMatrix()
    clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(root.matrix)
    exact.setFromProjectionMatrix(clip)
    expected = reference.select(exact, tile.left, tile.top)
    draw(renderer, null, camera)
    assert.equal(tile.stone.geometry, geometry)
  }
}
console.log({ draws, tight, uploads, reused, cells, extra, hidden })
assert.equal(draws, 1028)
assert.ok(tight > 600 && uploads < tight * 0.5 && reused > 300)
assert.ok(cells > 3000000 && extra > 0 && extra < cells * 0.17)
assert.ok(hidden > 4)

// Move a level boundary into an existing view. Nothing new is
// exposed, but keeping a few extra blocks now causes a double draw.
root.rotation.y = 0
root.updateMatrix()
camera.zoom = camera.aspect = 1
camera.updateProjectionMatrix()
for (const x of [-286, -270, -248, -225]) {
  camera.position.set(x, 320, 0)
  camera.lookAt(x, 0, -0.1)
  camera.updateMatrixWorld()
  clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(root.matrix)
  exact.setFromProjectionMatrix(clip)
  survey(false)
  alternate = false
  for (const offset of [undefined, 0, -16]) {
    tile.left = tile.top = offset
    geometry.setIndex(new T.BufferAttribute(indices(offset, offset), 1))
    expected = reference.select(exact, offset, offset)
    draw(renderer, null, camera)
  }
}
geometry.dispose()
