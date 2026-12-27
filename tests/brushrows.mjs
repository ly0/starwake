import assert from 'node:assert/strict'
import * as T from 'three'
import { brushRows } from '../web/woodline.js'

// Survey rows have distinct colours and inclined, non-uniform bases.
// The distant portraits keep even the roots beyond the near range.
const shape = new T.BufferGeometry()
const tips = [
  [0, 0, 0],
  [-0.3, 1.4, -0.16],
  [0.42, 0.8, 0.27],
  [0.2, -0.13, -0.06],
]
shape.setAttribute('position', new T.Float32BufferAttribute(tips.flat(), 3))
const n = 24 * 24
const mesh = () => new T.InstancedMesh(shape, new T.MeshBasicMaterial(), n)
const survey = mesh(),
  main = mesh(),
  depth = mesh()
for (const m of [survey, main, depth]) m.setColorAt(0, new T.Color())
const basis = new T.Matrix4()
for (let i = 0; i < n; i++) {
  basis.makeRotationFromEuler(new T.Euler(0.23 * Math.sin(i), i * 2.31, -0.21))
  basis.scale(new T.Vector3(0.7 + (i % 5) * 0.3, 0.44 + (i % 7) * 0.34, 1))
  basis.setPosition((i % 24) * 8 - 92, Math.sin(i * 0.15) * 8, Math.floor(i / 24) * 8 - 92)
  survey.setMatrixAt(i, basis)
  survey.setColorAt(i, new T.Color().setRGB(i + 1, 2 * i, n - i))
}
const matrix = survey.instanceMatrix.array.slice()
const colors = survey.instanceColor.array.slice()
const read = (obj) => {
  assert.equal(obj.visible, obj.count > 0)
  const ids = []
  for (let k = 0; k < obj.count; k++) {
    const i = obj.instanceColor.getX(k) - 1
    assert(i >= 0 && i < n && (!k || i > ids[k - 1]))
    for (let j = 0; j < 16; j++) assert.equal(obj.instanceMatrix.array[16 * k + j], matrix[16 * i + j])
    for (let j = 0; j < 3; j++) assert.equal(obj.instanceColor.array[3 * k + j], colors[3 * i + j])
    ids.push(i)
  }
  return ids
}
const frame = new T.Matrix4()
// A new list containing only survey row zero has no changed IDs
// in its zero-initialised storage, but its transform must upload.
const lone = brushRows(main, depth, survey, 1, 79, 126)
frame.makeTranslation(92, 0, 92)
const first = main.instanceMatrix.version
lone(frame, null)
assert.deepEqual(read(main), [0])
assert(main.instanceMatrix.version > first)
frame.identity()
lone(frame, null)
assert.deepEqual(read(main), [])
const camera = new T.PerspectiveCamera(54, 1.54, 0.08, 300)
const light = new T.OrthographicCamera(-29, 29, 27, -27, 0.01, 380)
function local(c) {
  c.updateMatrixWorld()
  const f = new T.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).multiply(frame)
  return new T.Frustum().setFromProjectionMatrix(f)
}
let checked = 0,
  visible = 0,
  outside = 0,
  onlyLight = 0
for (const [reach, vertical] of [[48, 48 / 0.81], [79, 126]]) {
  const trim = brushRows(main, depth, survey, n, reach, vertical)
  for (let j = 0; j < 28; j++) {
    frame.makeRotationY(j * 0.45)
    frame.setPosition(31 * Math.cos(j), j === 14 ? 196 : 0, 14 * Math.sin(j))
    camera.position.set(2, 6, -1)
    camera.lookAt(14 * Math.sin(j), 0, 14 * Math.cos(j))
    light.position.set(70, 140, 16)
    light.lookAt(9, 0, 4)
    const view = local(camera),
      shadow = local(light)
    const split = { view, shadow, shadowLayer: 3 }
    trim(frame, split)
    assert(!main.castShadow && depth.layers.isEnabled(3))
    const eye = read(main),
      sun = read(depth)
    const version = [main.instanceMatrix.version, depth.instanceMatrix.version]
    trim(frame, split)
    assert.deepEqual(version, [main.instanceMatrix.version, depth.instanceMatrix.version])
    const union = [...new Set(eye.concat(sun))].sort((a, b) => a - b)
    trim(frame, { view, shadow })
    assert(main.castShadow && !depth.visible)
    assert.deepEqual(read(main), union)
    onlyLight += union.length - eye.length
    trim(frame, null)
    const roots = read(main)
    trim(frame, { view, shadow: null })
    assert.deepEqual(read(main), roots)
    assert(main.castShadow && !depth.visible)
    for (let i = 0; i < n; i++) {
      const at = new T.Vector3().fromArray(matrix, 16 * i + 12).applyMatrix4(frame)
      const r = Math.hypot(at.x, at.z)
      if (Math.abs(at.y) > vertical + 1 || r > reach + 1) {
        assert(!roots.includes(i))
        outside++
        continue
      }
      if (Math.abs(at.y) >= vertical || r >= reach) continue
      assert(roots.includes(i))
      basis.fromArray(matrix, i * 16)
      for (const [x, y, z] of tips) {
        for (const sign of [-1, 1]) {
          const h = Math.max(0, y)
          const vertex = new T.Vector3(x + sign * h * 0.179, y - h * 0.036, z + sign * h * 0.034)
            .applyMatrix4(basis)
          if (view.containsPoint(vertex)) {
            assert(eye.includes(i))
            visible++
          }
          if (shadow.containsPoint(vertex)) assert(sun.includes(i))
          checked++
        }
      }
    }
    trim(frame, split)
    assert.deepEqual(read(main), eye)
    assert.deepEqual(read(depth), sun)
    if (j === 14) assert(!main.visible && !depth.visible)
  }
}
assert(visible > 1000 && onlyLight > 1000 && outside > 1000)
assert.deepEqual(matrix, survey.instanceMatrix.array)
assert.deepEqual(colors, survey.instanceColor.array)
console.log('Brush rows', { checked, visible, outside, onlyLight })
