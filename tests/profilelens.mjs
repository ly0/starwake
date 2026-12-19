import { modelCount } from '../web/shipkeys.js'
// Validate the framing solution against every delivered solid and light
// vertex with a separate THREE perspective camera. Test both mesh tiers.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { profileLens, watchDistance } from '../web/profilelens.js'
import { createShip } from '../web/ship.js'
import { decode } from '../web/keel.js'
import { calibrate } from '../web/keelscale.js'
import { shipLength } from '../web/vessels.js'
const catalog = JSON.parse(await readFile('internal/sim/catalog.json', 'utf8'))
const stats = []
const probe = new T.Vector3()
const camera = new T.PerspectiveCamera(51, 1, 0.003, 420)
let farthest = 0,
  checks = 0,
  cases = 0
const read = async (f) => new Uint8Array(await readFile('web/media/' + f)).buffer
for (let id = 0; id < modelCount(catalog); id++)
  for (const fine of [false, true]) {
    const group = new T.Group()
    const hull = id === 0 ? createShip() : new T.Group()
    group.add(hull)
    group.scale.setScalar(shipLength(id, catalog) / 10000)
    const size = []
    if (id || fine) {
      const { layers } =
        id === 0
          ? decode(await read('keel.bin'), hull.children[0].geometry.attributes.position.count)
          : decode(await read('hulls/' + id + (fine ? '' : '-far') + '.bin'), null)
      for (const geo of layers) hull.add(new T.Mesh(geo))
    }
    const factor = calibrate(hull)
    assert.ok(factor > 0.76 && factor < 1.3)
    group.updateMatrixWorld(true)
    const measured = new T.Box3()
    hull.traverse((part) => {
      if (!part.isMesh || part.material.isShaderMaterial) return
      const a = part.geometry.attributes.position
      for (let i = 0; i < a.count; i++)
        measured.expandByPoint(probe.fromBufferAttribute(a, i).applyMatrix4(part.matrixWorld))
    })
    const actual = measured.getSize(new T.Vector3()).x * 1000
    assert(Math.abs(actual - shipLength(id, catalog)) < 1e-5)
    console.log(
      'length',
      id,
      fine ? 'near' : 'far',
      (actual / factor).toFixed(3),
      '=>',
      actual.toFixed(3),
      'm',
    )
    for (let n = 0; n < 24; n++) {
      group.position.set(Math.sin(n * 8) * 31, (n - 11) * 0.39, 29 * Math.cos(n * 18))
      group.rotation.set(n * 0.17, n * 0.67, n * 0.13, 'YZX')
      const [w, h, l, r, t, b] = [
        [1920, 1080, 346, 1495, 94, 879],
        [390, 844, 12, 378, 337, 610],
        [844, 390, 288, 652, 77, 269],
        [320, 566, 12, 308, 254, 354],
      ][n % 4]
      const angle = { yaw: 0.37 * n, pitch: 1.48 * Math.cos(n * 0.97) }
      const focal = (h * 0.5) / Math.tan((camera.fov * Math.PI) / 360)
      const box = profileLens(hull, { left: l, right: r, top: t, bottom: b, focal }, angle)
      assert.ok(box && box.clearance <= box.range && Number.isFinite(box.range))
      const { ox, oy } = box
      const range = watchDistance(box, 1)
      assert.equal(range, box.range)
      assert.equal(watchDistance(box, 4), 4 * range)
      assert(watchDistance(box, 0.15) >= box.clearance)
      farthest = Math.max(farthest, range)
      const target = new T.Vector3(box.x, box.y, box.z)
      const axis = new T.Vector3().setFromSphericalCoords(range, Math.PI / 2 - angle.pitch, -angle.yaw)
      camera.position.copy(target).add(axis)
      camera.lookAt(target)
      camera.setViewOffset(w, h, w * 0.5 - ox, h * 0.5 - oy, w, h)
      assert.ok(box.clipNear > 0 && box.clipNear <= 0.003)
      camera.near = box.clipNear
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      let minX = Infinity,
        maxX = -Infinity,
        minY = Infinity,
        maxY = -Infinity
      hull.traverse((obj) => {
        if (!obj.isMesh || obj.material.isShaderMaterial) return
        const positions = obj.geometry.attributes.position
        const mat = camera.projectionMatrix
          .clone()
          .multiply(camera.matrixWorldInverse)
          .multiply(obj.matrixWorld)
        for (let i = 0; i < positions.count; i++) {
          probe.fromBufferAttribute(positions, i).applyMatrix4(mat)
          const x = (probe.x + 1) * w * 0.5,
            y = (1 - probe.y) * h * 0.5
          if (x < l || x > r || y < t || y > b || !(probe.z >= -1 && probe.z <= 1))
            throw Error(JSON.stringify({ id, fine, n, x, y, z: probe.z, l, r, t, b }))
          minX = Math.min(minX, x)
          maxX = Math.max(maxX, x)
          minY = Math.min(minY, y)
          maxY = Math.max(maxY, y)
          checks++
        }
      })
      cases++
      size.push(Math.max((maxX - minX) / (r - l), (maxY - minY) / (b - t)))
    }
    stats.push([id, fine, Math.min(...size), Math.max(...size)])
  }
const low = Math.min(...stats.map((q) => q[2])),
  high = Math.max(...stats.map((q) => q[3]))
console.log(stats.sort((a, b) => a[2] - b[2]).slice(0, 3))
assert(farthest > 110 && farthest < camera.far)
console.log('fill', low, high, 'range', farthest)
assert.ok(low > 0.52 && high < 0.88)
console.log('PASS', cases, 'camera poses', checks, 'actual vertex projections')
