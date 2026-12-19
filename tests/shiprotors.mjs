import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import * as T from 'three'
import { decode } from '../web/keel.js'
import { separateRotors, attachRotors, restIndices } from '../web/rotors.js'
import { shipModel } from '../web/shipkeys.js'

const ships = JSON.parse(await readFile(new URL('../internal/sim/catalog.json', import.meta.url))).hulls

// Each vertex follows a circle. Analytic bounds cover all relative phases,
// even between the poses sampled in the Blender collision tool.
function checkEnvelope(key, layers, groups) {
  const ship = ships[key]
  const bounds = new T.Box3()
  for (const { attributes } of layers) bounds.union(new T.Box3().setFromBufferAttribute(attributes.position))
  const metres = ship.length / (bounds.max.x - bounds.min.x)
  const swept = new T.Box3()
  const v = new T.Vector3()
  const c = new T.Vector3()
  const delta = new T.Vector3()
  let radius = 0
  for (const { pivot, axis, steel, light } of groups) {
    const along = pivot.dot(axis)
    const offset = pivot.clone().addScaledVector(axis, -along).length()
    const projection = new T.Vector3(...axis.toArray().map((x) => Math.sqrt(Math.max(0, 1 - x * x))))
    for (const g of [steel, light]) {
      const xyz = g.attributes.position
      for (let i = 0; i < xyz.count; i++) {
        v.fromBufferAttribute(xyz, i)
        const t = v.dot(axis)
        c.copy(pivot).addScaledVector(axis, t)
        const r = v.addScaledVector(axis, -t).length()
        delta.copy(projection).multiplyScalar(r)
        swept.expandByPoint(c.sub(delta))
        swept.expandByPoint(c.addScaledVector(delta, 2))
        radius = Math.max(radius, Math.hypot(t + along, offset + r))
      }
    }
  }
  const gap =
    Math.min(...swept.min.clone().sub(bounds.min).toArray(), ...bounds.max.clone().sub(swept.max).toArray()) *
    metres
  const rim = ship.radiusMM / 1000 - radius * metres
  console.log('Swept margins', key, 'profile', gap.toFixed(3), 'm, rim', rim.toFixed(3), 'm')
  assert(gap >= -0.001 && rim >= -0.001)
}

const dir = process.argv[2] || 'web/media/hulls'
for (const key of process.argv[3]?.split(',').map(Number) || [186, 190, 191, 194, 196, 198, 199]) {
  const model = shipModel(key)
  const cfg = process.argv[2]
    ? JSON.parse(await readFile(join(dir, model + '.json')))
    : JSON.parse(await readFile(join(dir, 'manifest.json')))[model]
  const file = await readFile(join(dir, model + '.bin'))
  const data = () => decode(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), null)
  const { layers, wear } = data()
  layers[0].setAttribute('stripe', new T.BufferAttribute(wear, 1, true))
  const original = layers.map((x) => x.index.array)
  const groups = separateRotors(layers, cfg.rotors)
  assert.equal(groups.length, 2)
  checkEnvelope(key, layers, groups)
  for (const [i, key] of ['steel', 'light'].entries()) {
    const parts = groups.map((x) => x[key])
    assert.equal(restIndices(layers[i]), original[i])
    assert.equal(layers[i].index.count + parts.reduce((n, g) => n + g.index.count, 0), original[i].length)
    for (const [j, g] of parts.entries()) {
      const [start, count] = cfg.rotors[j][key]
      assert.equal(count, g.index.count)
      const a = new T.Vector3(),
        b = new T.Vector3()
      for (let k = 0; k < count; k++) {
        a.fromBufferAttribute(layers[i].attributes.position, original[i][start + k])
        b.fromBufferAttribute(g.attributes.position, g.index.getX(k)).add(groups[j].pivot)
        assert(a.distanceTo(b) < 1e-6)
      }
      assert.deepEqual(Object.keys(g.attributes), Object.keys(layers[i].attributes))
    }
  }
  const rack = () => {
    const root = new T.Group()
    const d = attachRotors(root, groups, new T.MeshStandardMaterial(), nullMaterial, 1.063)
    return { root, d }
  }
  const nullMaterial = new T.MeshBasicMaterial()
  const a = rack(),
    b = rack()
  a.d.animate(12)
  const coat = new T.MeshStandardMaterial()
  a.d.setMetal(coat)
  for (const [i, arm] of a.root.children.entries()) {
    const peer = b.root.children[i]
    assert(arm.children[0].userData.moving)
    assert.equal(arm.children[0].material, coat)
    assert.notEqual(peer.children[0].material, coat)
    assert.equal(peer.children[0].geometry, arm.children[0].geometry)
    assert.equal(arm.children[1].geometry, peer.children[1].geometry)
    assert(arm.quaternion.angleTo(peer.quaternion) > 0.2)
    const expect = new T.Quaternion().setFromAxisAngle(groups[i].axis, (2 * Math.PI * 12) / groups[i].period)
    assert(arm.quaternion.angleTo(expect) < 1e-6)
    assert.equal(arm.position.distanceTo(groups[i].pivot.clone().multiplyScalar(1.063)), 0)
  }
  b.d.animate(12)
  for (const [i, arm] of a.root.children.entries()) {
    assert(arm.quaternion.angleTo(b.root.children[i].quaternion) < 1e-6)
  }
  for (const attr of ['steel', 'light']) {
    const bad = structuredClone(cfg.rotors)
    bad[0][attr][1] += 3
    const malformed = data().layers
    const before = malformed.map((g) => g.index.array)
    assert.throws(() => separateRotors(malformed, bad), /rotor draw range/)
    for (const [i, layer] of malformed.entries()) {
      assert.equal(before[i], layer.index.array)
      assert.equal(before[i], restIndices(layer))
    }
  }
  console.log(
    'PASS',
    key,
    'two actors, independent spin and paint, two optical layers, matching rest vertices and index counts',
  )
}
