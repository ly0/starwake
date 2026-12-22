// Replay a whole scheduled circuit at 60 Hz against the actual articulated
// rig. A support sole must hold a footprint even across network intervals.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import * as T from 'three'
import { marshal, dutyWatch, readSuit, dutyPose, soleHeight } from '../web/marshal.js'
import { flightBlend } from '../web/flightbuffer.js'

const folder = await mkdtemp(join(tmpdir(), 'starwake-marshals-'))
const binary = process.env.SW_TEST_PROJECTOR
const tape = join(folder, 'marshals.json')
let rows
try {
  execFileSync(
    binary || 'go',
    binary
      ? ['-test.run=^TestTerrainMarshals$']
      : ['test', '-count=1', '-run', '^TestTerrainMarshals$', './internal/sim'],
    { env: { ...process.env, SW_TEST_MARSHALS: tape }, stdio: 'inherit' },
  )
  rows = JSON.parse(await readFile(tape, 'utf8'))
} finally {
  await rm(folder, { recursive: true, force: true })
}
const raw = await readFile(new URL('../web/media/descent/marshal.bin', import.meta.url))
const buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
assert.throws(() => readSuit(buffer.slice(0, -1)))
assert.throws(() => readSuit(buffer.slice(2)))
const geometry = readSuit(buffer)
const faces = geometry.index.count / 3
const rig = marshal(geometry)
const group = new T.Group()
const watch = dutyWatch(geometry, null, group)
const mark = group.children.find((c) => c.isInstancedMesh)
const frame = (crew) => ({ at: [0.73, -1.2], yaw: 0.713, ref: 17, crew })
assert.equal(rows.length, 465)
assert.equal(rig.mesh.skeleton.bones.length, 15)
assert.equal(geometry.attributes.position.count, geometry.attributes.normal.count)
assert.ok(faces > 23000 && faces < 31000)
const p = new T.Vector3()
let contacts = 0,
  drift = 0,
  heel = 0,
  signals = 0,
  frames = 0,
  high = 0,
  speed = 0,
  held = 0,
  planted = 0,
  pivots = 0,
  pivotSlip = 0,
  minimum = 1e9,
  depth = 1e9
const contactsLast = new Map()
const fingers = new Map()
const xy = new T.Vector3()
const bbox = new T.Box3()
// A separating plane between all vertices of the two soles also
// separates the triangles, even during a diagonal pivot.
const shell = rig.sides.map((side, i) => {
  const verts = [],
    g = geometry.attributes
  for (let n = 0; n < g.position.count; n++)
    if (g.skinIndex.getX(n) === (i ? 14 : 8)) verts.push(new T.Vector3().fromBufferAttribute(g.position, n))
  assert(verts.length > 300)
  return verts
})
let gap = Infinity
const axis = new T.Vector3(),
  off = new T.Vector3(),
  local = new T.Vector3()
function extent(side, mesh, sign) {
  const a = side.foot.matrixWorld.elements
  local.set(
    a[0] * axis.x + a[1] * axis.y + a[2] * axis.z,
    a[4] * axis.x + a[5] * axis.y + a[6] * axis.z,
    a[8] * axis.x + a[9] * axis.y + a[10] * axis.z,
  )
  let support = -Infinity
  for (const v of mesh) support = Math.max(support, sign * local.dot(v))
  return support + sign * axis.dot(off.setFromMatrixPosition(side.foot.matrixWorld))
}
function bootGap() {
  let margin = -Infinity
  const a = rig.sides[0],
    b = rig.sides[1]
  for (const source of [rig.mesh, a.foot, b.foot]) {
    axis.setFromMatrixColumn(source.matrixWorld, 0)
    margin = Math.max(margin, -extent(b, shell[1], 1) - extent(a, shell[0], -1))
  }
  gap = Math.min(gap, margin)
}
for (let i = 0; i < rows.length; i++) {
  const from = frame(rows[i]),
    to = frame(rows[(i + 1) % rows.length])
  const other = frame(to.crew.map((v) => ({ ...v, id: v.id + 4 })))
  assert.deepEqual(flightBlend(from, other, 0.53).crew, other.crew)
  watch.pose(0, from, 37, 0.91)
  assert.equal(mark.count, 8)
  for (let j = 0; j < 12; j++) {
    const state = flightBlend(from, to, j / 12)
    for (const q of state.crew) {
      dutyPose(rig, q)
      frames++
      rig.mesh.updateMatrixWorld(true)
      const walking = q.stride > 0 && q.stride < 16 && q.stride !== 8
      bootGap()
      let supporting = 0
      for (const side of rig.sides) {
        const key = q.id * 2 + (side.s > 0 ? 1 : 0)
        const boot = side.foot.matrixWorld
        p.set(0, -soleHeight, 0).applyMatrix4(boot)
        const prev = contactsLast.get(key)
        if (side.rise < 1e-8) {
          contacts++
          supporting++
          heel = Math.max(heel, Math.abs(p.y - 0.2461))
          if (prev) {
            planted++
            const slip = prev.distanceTo(p)
            drift = Math.max(drift, slip)
            if (walking) held++
            if (q.pivot) {
              pivots++
              pivotSlip = Math.max(pivotSlip, slip)
            }
          }
          contactsLast.set(key, p.clone())
        } else contactsLast.delete(key)
        for (const z of [-0.202, 0.083]) {
          p.set(0, -soleHeight, z).applyMatrix4(boot)
          minimum = Math.min(minimum, p.y)
          depth = Math.min(depth, Math.abs(p.z))
        }
        xy.set(0, -0.147, 0).applyMatrix4(side.hand.matrixWorld)
        high = Math.max(high, xy.y)
        if (fingers.has(key)) speed = Math.max(speed, xy.distanceTo(fingers.get(key)) * 60)
        fingers.set(key, xy.clone())
        if ((side.s > 0 ? q.guide : q.clear) === 1) {
          signals++
          assert.ok(xy.y > 1.91)
        }
      }
      assert.ok(supporting >= 1)
      // Sample the actual boot, visor, antenna, glove and life support
      // extrema through every position on one service cycle.
      if (q.id === 1 && j === 0) {
        bbox.setFromObject(rig.mesh, true)
        assert.ok(bbox.min.x > 1.54 && bbox.max.x < 5.139)
        assert.ok(bbox.min.y > 0.2459 && bbox.max.y < 2.709)
        assert.ok(bbox.min.z > -5 && bbox.max.z < -0.12)
      }
    }
  }
}
watch.pose(0, frame(rows[0]), 597, 0.97)
assert.equal(mark.count, 0)
watch.pose(1, frame(rows[0]), 12, 0.97)
assert.equal(mark.count, 0)
watch.pose(0, frame(rows[0]), 114, 0.97)
assert.equal(mark.count, 8)
watch.dispose()
rig.dispose()
geometry.dispose()
console.log({
  gap,
  faces,
  frames,
  contacts,
  held,
  planted,
  pivots,
  pivotSlip,
  signals,
  drift,
  heel,
  minimum,
  depth,
  high,
  speed,
})
assert.ok(held > 1800 && pivots > 1200 && planted > 30000 && contacts > frames && signals > 650)
assert.ok(gap > 0)
assert.ok(heel < 1e-6 && minimum > 0.246 && drift < 0.00017 && Number.isFinite(speed))
