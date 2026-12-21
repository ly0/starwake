import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { decode } from '../web/keel.js'
import { submesh } from '../web/rotors.js'
import { detailedShip, flightMeshes, formation } from '../web/airformation.js'
import { plateCoordinates } from '../web/tailcode.js'

const packet = async (file) => {
  const bytes = await readFile(new URL('../web/media/descent/' + file, import.meta.url))
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
}
const rig = JSON.parse(new TextDecoder().decode(await packet('sandpiper.json')))
const body = decode(await packet('sandpiper.bin'), null)
const parts = Object.entries(rig.groups)
const pivot = new T.Vector3()
const feet = new Map(),
  plates = [],
  masks = []
let triangles = 0
for (const [slot, g] of body.layers.entries()) {
  const used = new Uint8Array(g.index.count)
  for (const { group: name, steel, light } of rig.parts) {
    const span = slot ? light : steel
    if (!span) continue
    const [offset, lim] = span
    assert.equal(lim % 3, 0)
    triangles += lim / 3
    assert.ok(offset >= 0 && offset + lim <= used.length)
    assert.equal(used.subarray(offset, offset + lim).includes(1), false)
    used.fill(1, offset, offset + lim)
    const spec = rig.groups[name]
    const part = submesh(g, offset, lim, pivot.fromArray(spec.pivot))
    assert.ok(Number.isFinite(part.boundingSphere.radius))
    if (name === 'windscreen') assert.ok(!slot && lim > 10)
    if (spec.motion === 'shoe' && !slot) {
      const sole = new T.Box3().setFromBufferAttribute(part.attributes.position)
      feet.set(name, Math.min(feet.get(name) ?? Infinity, (sole.min.y + pivot.y + rig.foot) * rig.scale))
    }
    plateCoordinates(part, name)
    if (!slot) {
      const uv = part.attributes.uv
      const index = part.index
      for (let i = 0; i < lim; i += 3) {
        const start = uv.getX(index.getX(i)) > 0
        const rest = [1, 2].every((k) => uv.getX(index.getX(i + k)) > 0 === start)
        // Reject a stretched decal that crosses a seam.
        if (!rest) masks.push(name)
        if (!start) continue
        assert.equal(name, 'pressureHull')
        plates.push(
          uv.getX(index.getX(i)) > 0.5 ? 'ramp' : uv.getY(index.getX(i)) < 0.211 ? 'latches' : 'nose',
        )
      }
    }
    part.dispose()
  }
  assert.ok(!used.includes(0))
}
console.log({ feet, plates: plates.length, partial: masks.length })
assert.ok(!masks.length)
assert.deepEqual(new Set(plates), new Set(['latches', 'ramp', 'nose']))
assert.equal(triangles, rig.triangles)
assert.ok(triangles > 96000 && triangles < 120000)
assert.equal(feet.size, 4)
assert.ok([...feet.values()].every((h) => Math.abs(h) < 0.001))
assert.equal(parts.filter(([, g]) => g.motion === 'tilt').length, 4)
assert.equal(parts.filter(([, g]) => g.motion === 'rotor').length, 4)

const farBytes = await packet('sandpiper-flight.bin')
const traffic = flightMeshes(farBytes, rig.flight)
const wing = formation({ traffic, rig })
assert.throws(() => flightMeshes(farBytes, { ...rig.flight, triangles: 1 }))
assert.throws(() =>
  flightMeshes(farBytes, { ...rig.flight, parts: [...rig.flight.parts, ...rig.flight.parts] }),
)
assert.throws(() => flightMeshes(farBytes, { ...rig.flight, parts: [] }))
const p = new T.Vector3(200, 20, -120)
const pose = (k) => ({
  gear: k / 15,
  pitch: 0.282,
  yaw: 0.2 * k,
  bank: -0.15,
  thrust: 0.224,
  lift: 0.87,
  tilt: 1 - k / 15,
})
const fallback = formation({ traffic: [], rig })
fallback.begin()
assert.equal(fallback.add(p, pose(0)), false)
fallback.finish()
assert.equal(fallback.root.visible, false)
fallback.dispose()
const mx = new T.Matrix4()
wing.begin()
for (let k = 0; k < 16; k++) assert.ok(wing.add(p, pose(k)))
assert.equal(wing.add(p, pose(16)), false)
wing.finish()
assert.equal(wing.root.children.length, 2)
let farCount = 0
for (const layer of wing.root.children) {
  const { attitude, airHinge, fanPower, position } = layer.geometry.attributes
  assert.equal(layer.count, 16)
  assert.ok(layer.isInstancedMesh)
  assert.equal(airHinge.count, position.count)
  assert.ok(airHinge.array.every(Number.isFinite))
  farCount += (position.count / 3) * layer.count
  for (let k = 0; k < 16; k++) {
    const { gear, pitch, yaw, bank, tilt } = pose(k)
    layer.getMatrixAt(k, mx)
    const q = new T.Matrix4()
      .makeRotationFromEuler(new T.Euler(pitch, -yaw, bank, 'YXZ'))
      .scale(new T.Vector3().setScalar(rig.scale))
      .setPosition(p)
    assert.ok(mx.elements.every((v, i) => Math.abs(v - q.elements[i]) < 0.00001))
    assert.ok(Math.abs(attitude.getX(k) - (tilt * Math.PI) / 2) < 1e-6)
    assert.ok(Math.abs(attitude.getZ(k) - (1 - gear) ** 2 * (1 + 2 * gear) * 1.437) < 1e-6)
    assert.ok(fanPower.getX(k) > 1)
  }
}
assert.ok(farCount > 40000 && farCount < 60000)
for (const [name, g] of Object.entries(rig.flight.groups)) {
  const near = name.replace(
    /^(lead|tail)([LR])(Leg|Brace|Shoe)$/,
    (a, b, c, d) => (b === 'lead' ? 'nose' : 'main') + d + c,
  )
  if (g.motion === 'fixed') continue
  const detail = rig.groups[near]
  assert.equal(g.motion, detail.motion)
  assert.deepEqual(g.pivot, detail.pivot)
  if (g.motion === 'shoe') assert.ok(Math.abs(g.drop - detail.arm[1]) < 0.00001)
}
wing.begin()
wing.finish()
assert.equal(wing.root.visible, false)
assert.ok(wing.root.children.every((q) => q.count === 0))
wing.dispose()
assert.equal(wing.root.children.length, 0)
const cam = new T.PerspectiveCamera(48, 1.602, 0.33, 460000)
cam.updateMatrixWorld()
const full = (span, old = false) =>
  detailedShip(cam, 944, p.set(0, 0, (-17.15 * 944 * cam.projectionMatrix.elements[5]) / span), old)
assert.equal(full(97, true), false)
assert.equal(full(112, true), true)
assert.equal(full(112), false)
assert.equal(full(122), true)
const sights = (x, z) => detailedShip(cam, 944, p.set(x, 112, z), false)
assert.equal(sights(0, -615), false)
cam.zoom = 5
cam.updateProjectionMatrix()
assert.equal(sights(0, -615), false)
assert.equal(detailedShip(cam, 944, p.set(0, 0, -615), false), true)
assert.equal(detailedShip(cam, 944, p.set(191, 0, -615), false), false)
assert.equal(detailedShip(cam, 944, p.set(0, 0, 120), false), true)
assert.equal(detailedShip(cam, 944, p.set(0, 0, 565), false), false)
cam.position.set(-12, 4, -17)
cam.lookAt(-1200, 4, -17)
cam.updateMatrixWorld()
assert.equal(detailedShip(cam, 944, p.set(-700, 4, -27), false), true)
console.log({ triangles, farCount })
