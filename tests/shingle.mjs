// Walk the banks in both chart frames. Compare the rendered attachment
// centres to the independently sampled triangular height field, including
// points generated in a neighbouring tile. Exercise departure and return.
import assert from 'node:assert/strict'
import * as T from 'three'
import { Crust } from '../web/crust.js'
import { vergeCache, vergeSize, floorSampler, vergeIndex } from '../web/stand.js'
import { gridBasis, planePoint } from '../web/heightfield.js'
import { riverPoint } from '../web/river.js'
import { plantingFrame } from '../web/planting.js'
import { bedStones, shingle } from '../web/shingle.js'
import { chartworld } from './chartworld.mjs'
const { abs, max } = Math
for (const name of ['cameraProof', 'cameraProof/ocean']) {
  const { chart } = await chartworld(name)
  const c = new Crust(chart)
  const live = shingle(c, { value: new T.Vector4() })
  const camera = new T.PerspectiveCamera(),
    matrix = new T.Matrix4()
  let count = 0,
    seams = 0,
    overlap = 0,
    wet = 0,
    units = 0,
    worst = 0,
    drift = 0,
    witnessed = 0,
    pulses = 0,
    largest = 0
  let active = 0,
    peak = 0,
    raw = 0,
    submitted = 0,
    visible = 0,
    viewCalls = 0,
    viewTriangles = 0
  let small = 0,
    large = 0
  for (const bed of c.channels) {
    if (!bed) continue
    const root = chart.sites[bed.route.site].at
    const frame = gridBasis(root)
    const place = plantingFrame(c.R, root)
    const foot = floorSampler(c, frame, false)
    const cache = vergeCache(c, root, 1)
    for (let j = 37; j < 241; j += 23) {
      const target = riverPoint(bed, c.R, j, bed.route.nodes[j][2] * (j % 2 ? 1 : -1))
      const [x, z] = planePoint(frame, c.R, target).map(vergeIndex)
      const { cells } = cache.update(x, z, true)
      const tiles = new Map(cells.map((t) => [t.x + ':' + t.z, t]))
      const snapshot = cache.update(x + vergeSize, z, true)
      matrix.makeTranslation(-x, -foot.at(x, z, 2), -z)
      camera.position.set(0, 6, 0)
      camera.lookAt(4, 0, -15)
      camera.updateMatrixWorld(true)
      const probe = new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(matrix),
      )
      const eye = new T.Vector3(x, 6 + foot.at(x, z, 2), z)
      const targetPoint = new T.Vector3()
      const need = new Set()
      const key = (x, y, z) => [x, y, z].map((k) => Math.round(k * 1e5)).join()
      camera.position.set(0, 0, 0)
      for (const tile of cells) {
        if (!tile.bars) continue
        const twin = snapshot.cells.find((t) => t.x === tile.x && t.z === tile.z)
        if (twin) {
          assert.deepEqual(tile.bars, twin.bars)
          overlap += tile.bars.length / 6
        }
        units += tile.bars.length / 6
        assert(tile.bars.every(Number.isFinite))
        assert(tile.loose.every(Number.isFinite))
        bedStones(c, tile, place, (u, h, v, dx, dz, ex, ez, r, height, w, color, tone, damp) => {
          const scale = c.R / (c.R + h)
          const a = (u + tile.x) * scale,
            b = (v + tile.z) * scale
          const level = foot.at(a, b, 2)
          worst = max(worst, abs(level - h))
          assert(r > 0 && height > 0 && w > 0 && height < 0.208)
          assert(damp >= 0 && damp <= 1 && Number.isFinite(dx + dz + ex + ez + tone))
          if (damp > 0.8) wet++
          targetPoint.set(tile.x + Math.fround(u), Math.fround(h - height * 0.094), tile.z + Math.fround(v))
          const fade = Math.min(1, max(0, (r - 0.025) / 0.091))
          const range = 24 + 47 * fade * fade * (3 - 2 * fade)
          if (eye.distanceTo(targetPoint) < range && probe.containsPoint(targetPoint)) {
            need.add(key(targetPoint.x, targetPoint.y, targetPoint.z))
            witnessed++
          }
          largest = max(largest, height)
          if (vergeIndex(a) !== tile.x || vergeIndex(b) !== tile.z) seams++
          count++
        })
      }
      const t = performance.now()
      live.update(root, x, z, tiles)
      peak = max(peak, performance.now() - t)
      const meshes = live.root.children.slice()
      live.update(root, x + 0.01, z + 0.01, tiles)
      assert(live.root.children.every((q, i) => meshes[i] === q))
      matrix.makeTranslation(-x, -foot.at(x, z, 2), -z)
      live.trim(matrix, camera)
      let total = 0,
        triangles = 0
      const stone = new T.Matrix4(),
        base = new T.Vector3()
      live.root.traverse((m) => {
        if (!m.isInstancedMesh) return
        raw += m.instanceMatrix.count
        if (m.visible) {
          submitted += m.count
          total += m.count
          triangles += (m.count * m.geometry.index.count) / 3
        }
        if (m.geometry.index.count === 60) small += m.count
        else large += m.count
        for (let i = 0; i < m.count; i += 13) {
          m.getMatrixAt(i, stone)
          assert(stone.determinant() > 0)
          base.setFromMatrixPosition(stone).add(m.parent.position)
          const h = base.y + 0.094 * new T.Vector3().setFromMatrixColumn(stone, 1).length()
          const scale = c.R / (c.R + h)
          const level = foot.at(base.x * scale, base.z * scale, 2)
          drift = max(drift, abs(h - level))
          pulses++
        }
      })
      camera.position.set(0, 6, 0)
      camera.lookAt(4, 0, -15)
      camera.updateMatrixWorld(true)
      const view = new T.Frustum().setFromProjectionMatrix(
        new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(matrix),
      )
      live.trim(matrix, camera, view)
      live.root.traverse((m) => {
        if (m.isInstancedMesh && m.visible) {
          visible += m.count
          for (let i = 0; i < m.count; i++) {
            m.getMatrixAt(i, stone)
            base.setFromMatrixPosition(stone).add(m.parent.position)
            need.delete(key(base.x, base.y, base.z))
          }
          viewCalls++
          viewTriangles += (m.count * m.geometry.index.count) / 3
        }
      })
      camera.position.set(0, 0, 0)
      assert.equal(need.size, 0, 'omitted visible stone')
      active = max(active, total)
      if (process.env.MEASURE_GRAVEL) console.log('reach', bed.route.site, j, total, triangles)
      live.update(root, x + 2048, z + 2048, new Map())
      assert.equal(live.root.children.length, 0)
    }
  }
  live.dispose()
  console.log({
    name,
    units,
    count,
    overlap,
    wet,
    seams,
    worst,
    drift,
    largest,
    pulses,
    small,
    large,
    active,
    peak,
    raw,
    submitted,
    visible,
    viewCalls,
    witnessed,
    viewTriangles,
  })
  assert(units > 2000 && overlap > 1200 && wet > 1500 && count > 35000 && seams > 120)
  assert(witnessed > 10000 && visible < raw * 0.42)
  assert(pulses > 2600 && small > 9000 && large > 6000 && worst < 0.0003 && drift < 0.0003)
}
