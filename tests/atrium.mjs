import * as T from 'three'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { halls, readHall } from '../web/atrium.js'
import { concourse, service } from '../web/yardroads.js'

const black = new T.MeshBasicMaterial({ side: T.DoubleSide })
let rays = 0,
  screened = 0
const results = new Set()
let triangles = 0,
  vertices = 0
for (const [type, key] of Object.entries(halls)) {
  const data = await readFile(new URL('../web/media/descent/' + key + '.bin', import.meta.url))
  const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength)
  const [x, north, h, r] = concourse(+type)
  const pieces = readHall(buf, +type)
  assert.equal(pieces.length, 3)
  assert.deepEqual(
    pieces.map((q) => [q.name, q.light]),
    [
      ['hall', false],
      ['curtain', false],
      ['hall', true],
    ],
  )
  assert.throws(() => readHall(buf.slice(0, -4), +type))

  // Sight from the pad through each facade. Test both message rows,
  // skipping the glazing and counting any solid occlusion before the ink.
  const [center, y, z, w] = pieces[0].display
  const opaque = pieces.filter((p) => p.name === 'hall').map((p) => new T.Mesh(p.geometry, black))
  const theta = Math.atan2(x, -north)
  const probe = new T.Raycaster()
  const up = new T.Vector3(0, 1, 0)
  const blocked = []
  for (const elevation of [9.3, 13, 18]) {
    const origin = new T.Vector3(0, elevation, 0)
    for (const f of [-0.108, -0.068, 0.098, 0.132]) {
      for (let j = -7; j <= 7; j++) {
        const tip = new T.Vector3(center + w * j * 0.056, y + f * w, z - 0.306).applyAxisAngle(up, theta)
        tip.x += x
        tip.z -= north
        const ray = tip.clone().sub(origin)
        probe.far = ray.length() - 0.004
        probe.set(origin, ray.normalize())
        const hit = probe.intersectObjects(opaque)[0]
        if (hit) blocked.push([elevation, f, j, Number(hit.distance.toFixed(3))])
        rays++
      }
    }
  }
  console.log(key, 'occluded', blocked.length, blocked.slice(0, 3))
  screened += blocked.length

  let width = 0,
    top = 0,
    deep = 1,
    minArea = 100,
    panes = 0
  const parts = []
  for (const { geometry: g, name, light } of pieces) {
    const { position: p, pane, normal } = g.attributes
    assert.ok(p.count > 16)
    const faces = g.index.array
    parts.push(g.index.count / 3)
    vertices += p.count
    triangles += g.index.count / 3
    for (let j = 0; j < p.count; j++) {
      const a = p.getX(j),
        z = p.getZ(j)
      width = Math.max(width, Math.hypot(a - x, z + north))
      deep = Math.min(deep, p.getY(j))
      top = Math.max(top, p.getY(j))
      assert(service(a, z))
      if (light) continue
      assert.equal(pane.getX(j), name === 'curtain' ? 1 : 0)
      if (name === 'curtain') panes++
      const d = Math.hypot(normal.getX(j), normal.getY(j), normal.getZ(j))
      assert.ok(d > 0.96 && d < 1.04, 'non-unit normal')
    }
    for (let j = 0; j < faces.length; j += 3) {
      const a = faces[j],
        b = faces[j + 1],
        c = faces[j + 2]
      assert.ok(a < p.count && b < p.count && c < p.count)
      const dx = p.getX(b) - p.getX(a),
        dy = p.getY(b) - p.getY(a),
        dz = p.getZ(b) - p.getZ(a)
      const ux = p.getX(c) - p.getX(a),
        uy = p.getY(c) - p.getY(a),
        uz = p.getZ(c) - p.getZ(a)
      minArea = Math.min(minArea, 0.5 * Math.hypot(dy * uz - dz * uy, dz * ux - dx * uz, dx * uy - dy * ux))
    }
    g.dispose()
  }
  console.log({ type, key, parts, width, top, deep, panes, minArea, lights: pieces[2].data.length / 8 })
  assert.ok(width > 14 && width < r && top > h - 1.2 && top < h && deep < -0.09)
  assert.ok(minArea > 0, 'collapsed facet after export')
  assert.ok(parts[0] > 4000 && panes > 30 && pieces[2].data.length > 16)
  const sign = pieces[0].signs[0]
  const d = Math.hypot(sign.at[0] - x, sign.at[2] + north)
  assert.ok(Math.abs(d - 12.56) < 0.001)
  // Local -Z faces towards the pad. Check the normal encoded for the
  // readable side of the sign and the two ends against the same survey.
  assert.ok(-x * Math.cos(sign.yaw) + north * Math.sin(sign.yaw) > 81)
  for (const s of [-0.5, 0.5]) {
    const ax = sign.at[0] + s * sign.width * Math.sin(sign.yaw)
    const az = sign.at[2] - s * sign.width * Math.cos(sign.yaw)
    assert.ok(Math.hypot(ax - x, az + north) < r)
    assert.ok(service(ax, az))
  }
  results.add(parts.join(','))
}
assert.equal(results.size, 6)
black.dispose()
assert.equal(screened, 0, 'opaque terminal part hides the arrival board')
assert.equal(rays, 1080)
console.log({ triangles, vertices, rays, screened })
