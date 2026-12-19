import * as T from 'three'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { decode } from '../web/keel.js'
import { surfaceOf } from '../web/hardpoints.js'
import { calibrate } from '../web/keelscale.js'
import { separateRotors, restIndices } from '../web/rotors.js'
import { separateDoors, fitDoors } from '../web/baydoors.js'
import { shipModel } from '../web/shipkeys.js'
import { landingDecks } from '../web/carrierports.js'

const read = (f) => JSON.parse(readFileSync(f))
const manifest = read('web/media/hulls/manifest.json')
const { hulls } = read('internal/sim/catalog.json')
let leaves = 0,
  min = Infinity,
  vertices = 0,
  travel = Infinity
for (const [k, h] of hulls.entries()) {
  const id = shipModel(k),
    spec = manifest[id]
  if (!spec?.shutters) continue
  assert.equal(spec.locks.length, h.tubes)
  assert.equal(spec.shutters.length, h.tubes * 2)
  leaves += spec.shutters.length
  const { layers } = decode(new Uint8Array(readFileSync('web/media/hulls/' + id + '.bin')).buffer, null)
  const bounds = new T.Box3()
  for (const g of layers) bounds.union(new T.Box3().setFromBufferAttribute(g.attributes.position))
  const factor = 10 / (bounds.max.x - bounds.min.x)
  const metres = (h.length * factor) / 10
  const shafts = separateRotors(layers, spec.rotors) || []
  const doors = separateDoors(layers, spec.shutters)
  // The live assembly must retain all fixed hardpoints after the doors
  // and rotating bearings have left the rigid mesh.
  const art = new T.Group()
  art.add(new T.Mesh(layers[0], new T.MeshStandardMaterial()), new T.Mesh(layers[1]))
  calibrate(art)
  const rigid = surfaceOf(art)
  const used = []
  for (let slot = 0; slot < 8; slot++) {
    for (const side of [1, -1]) {
      const node = rigid.mount(slot, side)
      assert(node && node.normal.y * side >= -1e-6, h.code + ' unsupported hardpoint ' + slot)
      assert(
        used.every((v) => v.distanceTo(node.point) >= 0.031),
        h.code + ' hardpoints overlap',
      )
      used.push(node.point)
    }
  }
  for (const [j, key] of ['steel', 'light'].entries()) {
    const g = doors[key],
      table = g.morphAttributes.position
    const xyz = g.attributes.position
    const point = new T.Vector3(),
      move = new T.Vector3(),
      zero = new T.Vector3()
    const full = restIndices(layers[j]).length
    assert.equal(
      layers[j].index.count + g.index.count + shafts.reduce((n, s) => n + s[key].index.count, 0),
      full,
    )
    for (const [i, lock] of spec.locks.entries()) {
      const cam = landingDecks[h.code][i]
      const fore = new T.Vector3().fromArray(lock, 3).normalize()
      const side = new T.Vector3(0, 1, 0).cross(fore).normalize()
      const center = new T.Vector3().fromArray(lock)
      assert(
        center
          .clone()
          .multiplyScalar(factor)
          .distanceTo(new T.Vector3(...cam)) < 0.000003,
      )
      assert(Math.abs(lock[6] * factor - cam[6]) < 0.000003)
      let left = 0,
        right = 0
      for (let p = 0; p < xyz.count; p++) {
        move.fromBufferAttribute(table[i], p)
        if (move.equals(zero)) continue
        vertices++
        const sign = Math.sign(side.dot(move))
        if (sign > 0) right++
        else left++
        point.fromBufferAttribute(xyz, p).sub(center)
        assert(Math.abs(move.length() / lock[6] - 0.24) < 1e-5)
        assert(move.cross(side).length() < 1e-6)
        move.fromBufferAttribute(table[i], p)
        // All metal stays behind the clear channel throughout the stroke.
        // A linear translation takes its coordinate extrema at the endpoints.
        assert(point.dot(fore) < -0.307 * lock[6] && point.dot(side) * sign > 0)
        const open = point.add(move)
        assert(open.dot(fore) < -0.307 * lock[6])
        assert(open.add(center).length() * metres <= h.radiusMM / 1000 + 0.01)
        const reach = open.sub(center).dot(side) * sign * metres
        assert(reach > 62)
        min = Math.min(min, reach)
        travel = Math.min(travel, move.length() * metres)
      }
      assert.equal(left, right)
      assert(left > 50)
    }
    for (let p = 0; p < xyz.count; p++) {
      assert.equal(table.filter((a) => !move.fromBufferAttribute(a, p).equals(zero)).length, 1)
    }
  }
  const open = new T.Group(),
    other = new T.Group()
  const first = fitDoors(open, doors, null, null, 1)
  const spare = fitDoors(other, doors, null, null, 1)
  const indicator = new Float32Array(h.tubes),
    off = indicator.slice()
  const pos = open.children[0].morphTargetInfluences
  for (let n = 0; n < h.tubes; n++) {
    let dt = 0
    for (const [mode, count] of [
      [1, 13],
      [0, 5],
      [-1, 38],
      [0, 43],
    ]) {
      for (let j = 0; j < count; j++) {
        dt += 0.02
        const from = pos[n]
        indicator[n] = mode
        first.animate(dt, indicator)
        spare.animate(dt, off)
        assert(Math.abs(pos[n] - from) < 0.059)
        assert(mode ? pos[n] >= from : pos[n] <= from)
        assert.deepEqual(pos, open.children[1].morphTargetInfluences)
        assert(other.children[0].morphTargetInfluences.every((x) => x === 0))
        assert(pos.every((v, i) => v >= 0 && v <= 1 && (i === n || v === 0)))
      }
      if (count > 30) assert.equal(pos[n], mode ? 1 : 0)
    }
  }
  assert(!first.moving())
}
assert.equal(leaves, 124)
console.log('PASS opposed pressure doors', { leaves, vertices, minHalfWidth: min, minTravel: travel })
