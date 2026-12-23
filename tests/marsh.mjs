// Inspect the same crowns on both sides of a survey-cell handover.
// Anchor checks read the ground triangles independently of the batch.
import assert from 'node:assert/strict'
import * as T from 'three'
import { wetland, seatCrowns, rushDraw } from '../web/marsh.js'
import { Crust } from '../web/crust.js'
import { litterStride } from '../web/litter.js'
import { vergeCache, vergeSize, floorSampler, vergeIndex } from '../web/stand.js'
import { gridBasis, planePoint } from '../web/heightfield.js'
import { riverPoint } from '../web/river.js'
import { chartworld } from './chartworld.mjs'
const { max, min } = Math
const crowns = [],
  bases = []
let vertices = 0,
  triangles = 0,
  minArea = 1
for (let i = 0; i < 4; i++) {
  const sub = [],
    main = wetland(i, sub)
  bases.push(main.userData.bases)
  const points = new Map()
  for (const g of [main, sub[0]]) {
    const { position, normal, root } = g.attributes
    const p = new T.Vector3()
    for (const attr of Object.values(g.attributes)) {
      assert.equal(attr.count, position.count)
      assert(attr.array.every(Number.isFinite))
    }
    const args = [new T.Vector3(), new T.Vector3(), new T.Vector3()]
    const tri = new T.Triangle(...args)
    vertices += position.count
    triangles += g.index.count / 3
    for (let j = 0; j < g.index.count; j += 3) {
      args.forEach((v, k) => v.fromBufferAttribute(position, g.index.getX(j + k)))
      minArea = min(minArea, tri.getArea())
      assert(root.getZ(g.index.getX(j)) === root.getZ(g.index.getX(j + 1)))
      assert(root.getZ(g.index.getX(j)) === root.getZ(g.index.getX(j + 2)))
    }
    for (let j = 0; j < position.count; j++) {
      const key = root.getW(j)
      assert(Math.abs(1 - p.fromBufferAttribute(normal, j).length()) < 1e-5)
      const next = [root.getX(j), root.getY(j), position.getY(j)]
      const old = points.get(key)
      if (!old || old[2] > next[2]) points.set(key, next)
    }
    g.dispose()
  }
  crowns.push(bases[i].map((p, j) => points.get(j)))
}
assert.deepEqual(
  crowns.map((x) => x.length),
  [7, 6, 9, 5],
)
assert(triangles > 19000 && triangles < 22500 && vertices > 15000 && minArea > 1e-8)
console.log({ vertices, triangles, minArea, crowns: crowns.map((t) => t.length) })
for (const name of ['cameraProof', 'cameraProof/ocean']) {
  const { chart } = await chartworld(name)
  const c = new Crust(chart)
  const totals = [0, 0, 0, 0]
  let legacy = 0,
    mismatch = 0,
    deepest = 0,
    highest = Infinity,
    overlap = 0,
    units = 0,
    air = 0,
    buried = 0,
    marks = 0
  const v = new T.Vector3(),
    matrix = new T.Matrix4()
  for (const bed of c.channels) {
    if (!bed) continue
    const root = chart.sites[bed.route.site].at
    const frame = gridBasis(root)
    const foot = floorSampler(c, frame, false)
    const cache = vergeCache(c, root, 1)
    for (let j = 37; j < 241; j += 23) {
      const target = riverPoint(bed, c.R, j, bed.route.nodes[j][2] * (j % 2 ? 1 : -1))
      const [x, z] = planePoint(frame, c.R, target).map(vergeIndex)
      const { cells } = cache.update(x, z, true)
      const pair = vergeCache(c, root, 1).update(x + vergeSize, z, true).cells
      const map = new Map(pair.map((t) => [t.x + ':' + t.z, t]))
      for (const tile of cells) {
        const data = tile.understory,
          checked = map.get(tile.x + ':' + tile.z)
        if (checked) assert.deepEqual(data, checked.understory)
        const pads = new Float32Array(3),
          next = new Float32Array(3)
        for (let i = 0; i < data.length; i += litterStride) {
          const k = data[i + 20] - 16
          if (k < 0 || k >= 4) continue
          totals[k]++
          if (checked) overlap++
          matrix.fromArray(data, i)
          const size = v.setFromMatrixColumn(matrix, 1).length()
          seatCrowns(c.R, tile, i, bases[k], pads, 0)
          if (checked) {
            seatCrowns(c.R, checked, i, bases[k], next, 0)
            assert.deepEqual(pads, next)
          }
          for (let j = 0; j < crowns[k].length; j++) {
            const [u, w, y] = crowns[k][j]
            const rise = (((pads[Math.floor(j / 3)] >>> (8 * (j % 3))) & 255) - 128) / 256
            v.set(u, y, w).applyMatrix4(matrix)
            const r = c.R / (c.R + v.y)
            let depth = (foot.at(v.x * r, v.z * r, 2) - v.y) / size
            if (depth < 0) legacy++
            depth -= rise
            mismatch = max(mismatch, Math.abs(depth - (0.058 - y)))
            deepest = max(deepest, depth)
            highest = min(highest, depth)
            if (depth < 0) air++
            if (depth > 0.22) buried++
            units++
          }
          marks++
        }
      }
    }
  }
  assert(totals.every((n) => n > 1600) && units > 140000 && overlap > 12000)
  assert.equal(air, 0)
  assert.equal(buried, 0)
  assert(mismatch < 0.03 && highest > 0.032 && deepest < 0.16)
  console.log({ name, totals, units, deepest, highest, air, buried, marks, overlap, legacy, mismatch })
}

// Exercise independent view and shadow prefixes across turns and
// resizes. An empty colour pass can still have off-camera casters.
let drawn = 0,
  onlyShadow = 0,
  hidden = 0
for (const [count, r, h] of [
  [96, 31, 31 / 0.83],
  [354, 79, 126],
]) {
  const buf = (width) => new T.InstancedBufferAttribute(new Float32Array(count * width), width)
  const geom = new T.BufferGeometry().setAttribute('crownPads', buf(3))
  const plot = new T.InstancedMesh(geom, new T.MeshBasicMaterial(), count)
  plot.instanceColor = buf(3)
  const crownPads = buf(3),
    input = { instanceMatrix: buf(16), instanceColor: buf(3) }
  const axis = new T.Vector3(0, 1, 0)
  const frame = new T.Matrix4()
  for (let i = 0; i < count; i++) {
    const m = new T.Matrix4().makeRotationY(i * 1.14)
    m.setPosition(
      Math.sin(i * 2.4) * ((1.3 * r * i) / count),
      i % 4,
      Math.cos(i * 2.4) * ((1.3 * r * i) / count),
    )
    m.toArray(input.instanceMatrix.array, 16 * i)
    input.instanceColor.setXYZ(i, i, i + 0.5, 0.125)
    crownPads.setXYZ(i, 3000 + i, 800 - i, 10000 + 7 * i)
  }
  const active = rushDraw(plot, input, crownPads.array, count, r, h)
  const ball = new T.Sphere(new T.Vector3(), 5)
  const clip = (camera) => {
    camera.updateMatrixWorld(true)
    return new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    )
  }
  const eye = new T.PerspectiveCamera(43, 1.6, 0.05, 1024)
  const sun = new T.OrthographicCamera(-37, 37, 41, -41, 0.25, 210)
  sun.position.set(21, 100, 46)
  sun.lookAt(0, 0, 0)
  for (let turn = 0; turn < 80; turn++) {
    eye.position.set(0, turn % 5 === 0 ? 13 : 4, 1)
    eye.rotation.set(0, turn * 0.62, 0)
    if (turn % 7 === 0) eye.rotation.x = Math.PI / 2
    frame.makeRotationAxis(axis, turn * 0.072)
    frame.setPosition(0.34 * turn - 4, turn % 9 === 0 ? 142 : 0, 11)
    if (turn % 10 === 0) frame.identity()
    const views = { view: clip(eye), shadow: turn % 6 === 0 ? null : clip(sun) }
    active(frame, views)
    const colour = [],
      shade = []
    for (let i = 0; i < count; i++) {
      const p = ball.center.fromArray(input.instanceMatrix.array, 16 * i + 12)
      const w = p.clone().applyMatrix4(frame)
      if (Math.hypot(w.x, w.z) > r + 0.32 || Math.abs(w.y) > h + 0.32) continue
      if (views.view.intersectsSphere(ball)) colour.push(i)
      else if (!views.shadow || views.shadow.intersectsSphere(ball)) shade.push(i)
    }
    const both = colour.concat(shade)
    assert.equal(plot.visible, both.length > 0)
    assert.equal(plot.count, colour.length)
    plot.onBeforeShadow()
    assert.equal(plot.count, both.length)
    for (const [j, i] of both.entries()) {
      assert.equal(plot.instanceColor.getX(j), i)
      assert.equal(plot.instanceMatrix.array[16 * j + 12], input.instanceMatrix.array[16 * i + 12])
      assert.equal(plot.geometry.attributes.crownPads.getZ(j), 10000 + 7 * i)
    }
    plot.onAfterShadow()
    const version = plot.instanceMatrix.version
    active(frame, views)
    assert.equal(plot.instanceMatrix.version, version)
    assert.equal(plot.count, colour.length)
    drawn += colour.length
    onlyShadow += shade.length
    hidden += count - both.length
  }
  plot.material.dispose()
  plot.dispose()
  geom.dispose()
}
console.log({ drawn, onlyShadow, hidden })
assert(drawn > 1500 && onlyShadow > 3500 && hidden > 1000)
