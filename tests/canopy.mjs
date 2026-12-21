import assert from 'node:assert/strict'
import * as T from 'three'
import { gravel, gravelSlopes } from '../web/gravel.js'
import { crownPlane } from '../web/crownviews.js'
import { branchRadius } from '../web/standbuffer.js'
import { inspectStandBuffers } from './standbuffer.mjs'
import { branchCount, branchShadows } from '../web/branchrange.js'
import { conifer } from '../web/evergreen.js'
import { fadeSunShadow } from '../web/shadowfade.js'
import {
  horizon,
  apron,
  reach,
  standIndex,
  coverQueue,
  bankMargin,
  rapidMargin,
  vergeSize,
  vergeExtra,
} from '../web/stand.js'

// The derivative has to wrap even across the four corners. Match the
// source by finite differences, allowing for half a byte of rounding.
{
  const slope = gravelSlopes(),
    stone = gravel()
  assert.equal(gravelSlopes(), slope)
  const { width: w, height: h, data: map } = stone.image
  const { data: s } = slope.image
  assert.equal(s.length, map.length)
  for (const key of ['wrapS', 'wrapT', 'minFilter', 'magFilter', 'anisotropy', 'generateMipmaps'])
    assert.equal(slope[key], stone[key])
  const read = (x, y) => 4 * (((y + h) % h) * w + ((x + w) % w))
  const mineral = (i) => 0.08 * map[i + 2] - 0.19 * 0.74 * map[i + 1]
  let strong = 0
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = read(x, y)
      const check = (off, a, b) => {
        const r = (map[b] - map[a]) * 0.5
        const m = 2 * (mineral(b) - mineral(a))
        assert.ok(Math.abs(s[k + off] - 128 - r) <= 0.501)
        assert.ok(Math.abs(s[k + off + 2] - 128 - m) <= 0.501)
        if (Math.abs(r) > 4 || Math.abs(m) > 4) strong++
      }
      check(0, read(x - 1, y), read(x + 1, y))
      check(1, read(x, y - 1), read(x, y + 1))
    }
  assert.ok(strong > w * h * 0.45)
}

// The turn reserve changes the set of prepared roots, not the fade.
assert.equal(reach, 3650)
assert.equal(apron, 416)
assert.equal(horizon, 4066)
assert.equal(horizon - reach, apron)
// Two grass footprints cover the aircraft. The diagonal one retains
// a wider safety margin along its nearest edge, despite its greater
// radial distance. A circular stand must make the opposite choice.
for (const grass of [false, true]) {
  const queue = coverQueue(2)
  const cell = grass ? { cells: [] } : {}
  queue.push({ ...cell, x: 320, z: 0 })
  queue.push({ ...cell, x: 256, z: 256 })
  assert.equal(queue.take(0, 0).x, grass ? 256 : 320)
}
// Same origin, three different radii. A still-larger request must not
// hide an intermediate stand when the previous one is running out.
for (const grass of [false, true]) {
  const queue = coverQueue(3)
  const mid = grass ? vergeExtra * vergeSize : bankMargin
  const full = grass ? mid + vergeSize : rapidMargin
  const put = (buffer) => queue.push({ x: 0, z: 0, buffer, cells: grass ? [] : undefined })
  put(0)
  assert.equal(queue.take(0, 0, false).buffer, 0)
  put(mid)
  assert.equal(queue.take(0, 0, true, true).buffer, mid)
  put(0)
  assert.equal(queue.take(0, 0, true, true), undefined)
  put(full)
  assert.equal(queue.take(0, 0, true, true).buffer, full)
  put(mid)
  assert.equal(queue.take(0, 0, false).buffer, mid)
  put(0)
  assert.equal(queue.take(0, 0, false).buffer, 0)
}
for (let s = -1200; s < 1200; s += 3) {
  // Sample a snapped cell during a turn, including lag in the opposite
  // direction from the former prediction.
  const drift = Math.abs(standIndex(s + 90) - (s - 139))
  assert.ok(drift < apron)
}

let boughs = 0
for (const terrain of [0, 7]) {
  for (let v = 0; v < 6; v++) {
    const whole = new Set()
    const total = v >= 4 ? 72 : terrain === 0 ? 92 : 139
    const plane = crownPlane(v)
    assert.equal(plane.index.count, 6)
    assert.equal(plane.attributes.position.count, 4)
    assert.deepEqual(Array.from(plane.attributes.species.array), [v, v, v, v])
    plane.dispose()
    let leader = 0
    for (const lod of [0, 1]) {
      const geo = conifer({ terrain }, lod, v)
      const { position, bough, normal, uv, color, spine } = geo.attributes
      for (const a of [position, bough, normal, uv, color, spine]) {
        assert.equal(a.count, position.count)
        assert.ok(a.array.every(Number.isFinite))
      }
      const half = lod === 0 ? 6 : 4
      for (let i = 0; i < position.count; i++) {
        for (const points of [position, spine]) {
          assert.ok(Math.hypot(points.getX(i), points.getZ(i)) <= 1.000001)
          assert.ok(points.getY(i) <= 1 && points.getY(i) >= (bough.getX(i) === -2 ? -0.18 : 0))
        }
        assert.ok(uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1)
        if (position.getY(i) === 1) leader++
      }
      assert.ok(geo.index.array.every((i) => i < position.count))
      let trunks = 0,
        arms = 0
      for (let i = 0; i < position.count;) {
        if (bough.getX(i) === -2) {
          assert.equal(lod, 1)
          trunks++
          i += 4
          continue
        }
        // The two halves of a bough shrink at the same distance. There
        // should be only one copy across all levels of the tree.
        const key = position.getX(i) + ',' + position.getY(i) + ',' + position.getZ(i)
        assert.ok(!whole.has(key))
        whole.add(key)
        for (let j = 0; j < half; j++) {
          const a = i + j,
            b = a + half
          assert.equal(bough.getX(a), bough.getX(i))
          assert.equal(bough.getX(b), bough.getX(i))
          for (const axis of ['getX', 'getY', 'getZ']) {
            assert.equal(spine[axis](a), spine[axis](b))
            assert.equal(spine[axis](a), position[axis](a - (j % 2)))
          }
        }
        i += half * 2
        arms++
      }
      assert.equal(trunks, lod === 1 ? 14 * 6 : 0)
      const primary = Math.ceil(total / (terrain === 0 ? 2 : 3))
      assert.equal(arms, lod === 1 ? primary : total - primary)
      assert.equal(geo.index.count, trunks * 6 + arms * (lod === 0 ? 24 : 12))
      geo.dispose()
    }
    assert.equal(leader, 2)
    assert.equal(whole.size, total)
    boughs += whole.size
  }
}
// Submission order can lag the camera by a cell and scroll backwards.
// Compare each trimmed suffix with the positions seen by the shader.
const mesh = new T.InstancedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial(), 683)
const lights = branchShadows(mesh)
const model = new T.Matrix4(),
  p = new T.Vector3()
const items = new Float32Array([0, 5, 0, 1, 44, 13, 0, 5, 5, 5, 6, 9, 8])
for (let i = 0; i < mesh.count; i++) {
  const a = i * 2.39996,
    d = i * 1.49 + Math.sin(i) * 132
  items[0] = d * Math.sin(a)
  items[2] = d * Math.cos(a)
  mesh.setMatrixAt(i, model.makeScale(13, 44, 13).setPosition(items[0], 5, items[2]))
  lights[i] = branchRadius(items, 0, 900000)
}
const sun = new T.OrthographicCamera(-175, 175, 175, -175, 1, 780)
sun.updateProjectionMatrix()
let saved = 0,
  shadow = 0
for (let s = 0; s <= 180; s++) {
  const t = (s * Math.PI) / 90
  model.makeRotationY(t * 0.32).multiply(new T.Matrix4().makeRotationX(0.037 * Math.cos(t)))
  model.setPosition(187 * Math.cos(t), -80 - 99 * Math.sin(t), 219 * Math.sin(t))
  mesh.matrixWorld.copy(model)
  for (const r of [399, 832]) {
    const end = branchCount(mesh, mesh.count, r, model)
    assert.ok(end > 0 && end <= mesh.count)
    saved += mesh.count - end
    for (let j = end; j < mesh.count; j++) {
      p.fromArray(mesh.instanceMatrix.array, 16 * j + 12).applyMatrix4(model)
      assert.ok(Math.hypot(p.x, p.z) > r || Math.abs(p.y) * 0.71 > r)
    }
  }
  const full = mesh.count
  sun.position.set(Math.cos(t) * 322, 149, Math.sin(t) * 322)
  sun.lookAt(0, 0, 0)
  sun.updateMatrixWorld()
  mesh.onBeforeShadow(null, mesh, null, sun)
  shadow += full - mesh.count
  for (let j = mesh.count; j < full; j++) {
    for (const y of [-8, 3, 24, 50]) {
      p.fromArray(mesh.instanceMatrix.array, 16 * j + 12)
      p.y += y
      p.applyMatrix4(model).applyMatrix4(sun.matrixWorldInverse)
      assert.ok(Math.abs(p.x) > 175 || Math.abs(p.y) > 175 || -p.z < 1 || -p.z > 780)
    }
  }
  mesh.onAfterShadow()
  assert.equal(mesh.count, full)
}
assert.ok(saved > 0 && shadow > 0)
mesh.geometry.dispose()
mesh.material.dispose()
mesh.dispose()
// Fail on an incompatible shader upgrade rather than silently losing
// the shadow boundary fade.
const shader = { fragmentShader: '#include <lights_fragment_begin>' }
fadeSunShadow(shader)
assert.match(shader.fragmentShader, /sunEdge\(vDirectionalShadowCoord/)
console.log({ horizon, apron, boughs, stand: inspectStandBuffers() })
