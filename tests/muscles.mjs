import assert from 'node:assert/strict'
import * as T from 'three'
import { readFile } from 'node:fs/promises'
import { chartworld } from './chartworld.mjs'
import { Crust } from '../web/crust.js'
import { faunaMesh } from '../web/naturalist.js'
import { tine } from '../web/tine.js'
import { bristle } from '../web/bristle.js'
import { herdRoom } from '../web/herdroom.js'

// A distant point has just 15/255 influence on a long, scaled joint.
// Both joint boxes collapse to points, so the entire displacement
// must come from the weighted fringe and the current scale.
function fringe() {
  const position = new T.Float32BufferAttribute([0, 0, 0, 12, 0, 0], 3)
  const skinIndex = new T.Uint8BufferAttribute([0, 0, 0, 0, 0, 1, 0, 0], 4)
  const skinWeight = new T.Uint8BufferAttribute([255, 0, 0, 0, 15, 240, 0, 0], 4, true)
  const geometry = { attributes: { position, skinIndex, skinWeight } }
  const bones = [new T.Object3D(), new T.Object3D()]
  bones[0].rotation.z = Math.PI / 2
  bones[1].position.x = -12
  const bindMatrix = new T.Matrix4()
  const mesh = { geometry, bindMatrix, skeleton: { bones, boneInverses: [bindMatrix, bindMatrix] } }
  const node = new T.Group()
  node.add(...bones)
  const models = []
  models[3] = { geometry, joints: bones }
  const lift = herdRoom(models, new Map([[1, { mesh, node }]]))
  const eye = new T.PerspectiveCamera(48, 1.5, 0.33, 460000)
  const edge = Math.tan((Math.PI * eye.fov) / 360)
  const radius = eye.near * Math.hypot(1, edge, edge * eye.aspect) + 0.12
  for (const scale of [1, 2.5, 8]) {
    bones[0].scale.x = scale
    eye.position.set(0, 0, 0)
    lift(eye, -1)
    assert(Math.abs(eye.position.y - ((12 * 15 * scale) / 255 + radius)) < 1e-6)
  }
}
fringe()

// Recover an orthonormal tangent frame on each rest triangle. Applying
// the same two linear combinations to its posed edges gives the actual
// change of length in any direction on the coat, including across seams.
function patch(geometry, code) {
  const { position, mantle } = geometry.attributes
  const points = [],
    faces = []
  for (let i = 0; i < position.count; i++) {
    if (Math.abs(mantle.getX(i) - code) > 1e-5) continue
    points[i] = { id: i, p: new T.Vector3().fromBufferAttribute(position, i), normal: new T.Vector3() }
  }
  const ix = geometry.index.array
  const u = new T.Vector3(),
    v = new T.Vector3()
  for (let i = 0; i < ix.length; i += 3) {
    const a = points[ix[i]],
      b = points[ix[i + 1]],
      c = points[ix[i + 2]]
    if (!a && !b && !c) continue
    assert(a && b && c)
    u.subVectors(b.p, a.p)
    v.subVectors(c.p, a.p)
    const r = u.length()
    const x = v.dot(u) / r
    const h = v.addScaledVector(u, -x / r).length()
    assert(r > 0 && h > 0)
    const ankle = code === 0.46 && Math.max(a.p.y, b.p.y, c.p.y) < 0.72
    faces.push({ a, b, c, r, x, h, ankle })
  }
  const vertices = points.filter(Boolean)
  assert.equal(faces.length, 2 * vertices.length - 4)
  assert(faces.length > 55000)
  const cross = new T.Vector3(),
    n = new T.Vector3(),
    joint = new T.Vector3()
  return (mesh) => {
    const { normal, skinIndex, skinWeight } = geometry.attributes
    const bones = mesh.skeleton.bones.map((bone, i) => {
      const m = new T.Matrix4().multiplyMatrices(bone.matrixWorld, mesh.skeleton.boneInverses[i])
      m.premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix)
      return new T.Matrix3().setFromMatrix4(m)
    })
    for (const v of vertices) {
      mesh.getVertexPosition(v.id, v.p)
      n.fromBufferAttribute(normal, v.id)
      v.normal.set(0, 0, 0)
      for (let k = 4 * v.id; k < 4 * v.id + 4; k++) {
        const w = skinWeight.array[k]
        if (w) v.normal.addScaledVector(joint.copy(n).applyMatrix3(bones[skinIndex.array[k]]), w / 255)
      }
    }
    let peak = 0,
      opposed = 0,
      heel = 0,
      reversed = 0,
      checks = 0
    for (const { a, b, c, r, x, h, ankle } of faces) {
      u.subVectors(b.p, a.p).divideScalar(r)
      v.subVectors(c.p, a.p).addScaledVector(u, -x).divideScalar(h)
      // Largest eigenvalue of the two-dimensional Gram matrix.
      const l = u.lengthSq(),
        d = v.lengthSq(),
        s = u.dot(v)
      const stretch = (l + d) * 0.5 + Math.sqrt(0.25 * (l - d) ** 2 + s * s)
      peak = Math.max(peak, stretch)
      cross.crossVectors(u, v)
      n.addVectors(a.normal, b.normal).add(c.normal)
      const backward = cross.dot(n) < 0
      if (backward) opposed++
      // Keep the wrist seam visible in the results even if the whole
      // pelt changes only slightly. Paws are small relative to the chest.
      if (ankle) {
        checks++
        heel = Math.max(heel, stretch)
        if (backward) reversed++
      }
    }
    return { peak: Math.sqrt(peak), opposed, faces: faces.length, heel: Math.sqrt(heel), checks, reversed }
  }
}

const { chart, line } = await chartworld('hoofProof')
const field = new Crust(chart)
let poses = 0,
  triangles = 0,
  peak = 0,
  opposed = 0,
  worst = 0,
  grazing = 0,
  ankles = 0,
  heel = 0,
  reversed = 0
for (const [name, kind, small, build, code] of [
  ['tine', 3, false, tine, 0.487],
  ['tine', 3, true, tine, 0.487],
  ['bristle', 4, false, bristle, 0.46],
]) {
  const data = await readFile(new URL('../web/media/descent/' + name + '.bin', import.meta.url))
  const model = faunaMesh(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), name)
  const animal = build(model, null, small)
  const mesh = animal.rig
  const measure = patch(model.geometry, code)
  const rows = line.flat().filter((v) => v.kind === kind && !!v.small === small)
  let high = 0,
    bad = 0
  assert(rows.length >= 320)
  for (let i = 0; i < 320; i++) {
    const sample = rows[Math.floor(((i + 0.42) * rows.length) / 320)]
    if (sample.graze > 0.75) grazing++
    animal.pose(0.2 * i, sample, field)
    mesh.updateMatrixWorld(true)
    const result = measure(mesh)
    high = Math.max(high, result.peak)
    bad += result.opposed
    worst = Math.max(worst, result.opposed)
    poses++
    triangles += result.faces
    ankles += result.checks
    reversed += result.reversed
    heel = Math.max(heel, result.heel)
  }
  console.log({ name, small, high, bad })
  peak = Math.max(peak, high)
  opposed += bad
  animal.dispose()
  for (const g of model.levels) g.dispose()
}
console.log('Skin', { poses, triangles, grazing, peak, opposed, worst, ankles, heel, reversed })
assert(poses === 960 && triangles > 55000000 && grazing > 0)
assert(peak < 4 && opposed < poses * 3 && worst < 75)
assert(ankles > 800000 && heel < 2.3 && reversed === 0)
console.log('PASS moving coat, joint fringe and scaled clearance')
