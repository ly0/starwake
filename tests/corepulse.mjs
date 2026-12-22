import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import * as T from 'three'
import { sections, scanLevel, corePulse } from '../web/corepulse.js'
import { indexLodes, lodeFactory } from '../web/lode.js'
import { samplingHead } from '../web/samplinghead.js'
import { flightBlend } from '../web/flightbuffer.js'
const load = (name) => readFile(new URL('../web/media/descent/' + name, import.meta.url))
const rig = JSON.parse(await load('sandpiper.json'))
const bytes = await load('lodes.bin')
const data = indexLodes(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length))
const node = new T.Group()
node.scale.setScalar(rig.scale)
const head = samplingHead(node)
const normal = new T.Vector3(),
  a = new T.Vector3(),
  b = new T.Vector3(),
  c = new T.Vector3()
let faces = 0,
  poses = 0,
  positions = 0,
  maximum = 0,
  clear = Infinity
head.mount.traverse((part) => {
  if (!part.isMesh) return
  const g = part.geometry
  const order = g.index.array
  const p = g.attributes.position
  for (let i = 0; i < order.length; i += 3) {
    a.fromBufferAttribute(p, order[i])
    b.fromBufferAttribute(p, order[i + 1]).sub(a)
    c.fromBufferAttribute(p, order[i + 2]).sub(a)
    b.cross(c)
    assert(b.lengthSq() > 0)
    assert(b.dot(normal.fromBufferAttribute(g.attributes.normal, order[i])) > 0, part.name)
    faces++
  }
})
const target = new T.Vector3()
for (let i = 0; i < 87; i++) {
  node.position.set(i * 814.69, -i * 152, 35.68 * i)
  node.rotation.set(i * 0.107, i * 0.735, i * 0.21, 'YXZ')
  head.aim(null, false, 0.04, true)
  for (let j = 0; j <= 32; j++) {
    const angle = -Math.PI / 2 + (j * 1.87) / 32
    target.set(Math.sin(j * 0.84) * Math.cos(angle), Math.sin(angle), -Math.cos(j * 0.84) * Math.cos(angle))
    target
      .multiplyScalar(i * 11 + 18)
      .applyQuaternion(node.quaternion)
      .add(head.origin)
    head.aim(target, true, 0.016, false)
    a.copy(target).sub(head.origin).normalize()
    maximum = Math.max(maximum, head.direction.distanceTo(a))
    assert(Math.abs(head.left.distanceTo(head.right) - rig.scale * 0.304) < 1e-9)
    const obj = head.pitch.getObjectByName('Survey illuminators')
    b.set(-0.152, 0, -0.239)
    obj.localToWorld(b)
    assert(b.distanceTo(head.left) < 1e-8)
    if (i === 0) {
      const low = new T.Box3().setFromObject(head.mount, true).min.y
      clear = Math.min(clear, low + 2.071 * rig.scale)
    }
    poses++
  }
}
assert(clear > 0.97)
assert(maximum < 1e-10)
head.dispose()
assert.equal(node.children.length, 0)
// Verify every blade and crystal silhouette against direct plane cuts,
// including the reduced index ranges used when the pilot is further away.
let tested = 0,
  returns = 0,
  empty = 0
const u = [1, 0.5, -1, -0.5]
for (const [id, row] of data) {
  const build = await lodeFactory(row),
    g = build(),
    emit = sections(g)
  const p = g.attributes.position.array,
    order = g.index.array
  for (const limit of row.counts) {
    for (let step = 0; step <= 48; step++) {
      const y = scanLevel(step * 0.25)
      const test = u.map(() => -Infinity),
        actual = test.slice()
      for (let j = 0; j < limit; j += 3) {
        for (let k = 0; k < 3; k++) {
          const a = order[j + k] * 3,
            b = order[j + ((k + 1) % 3)] * 3
          if (p[a + 1] > y || p[b + 1] <= y) continue
          const q = (y - p[a + 1]) / (p[b + 1] - p[a + 1])
          const x = p[a] + q * (p[b] - p[a]),
            z = p[a + 2] + q * (p[b + 2] - p[a + 2])
          test[0] = Math.max(test[0], x)
          test[1] = Math.max(test[1], z)
          test[2] = Math.max(test[2], -x)
          test[3] = Math.max(test[3], -z)
        }
      }
      const n = emit(y, limit, (j, x, h, z) => {
        assert(x * x + z * z <= 1.00001 && h === y)
        for (const [i, q] of [x, z, -x, -z].entries()) actual[i] = Math.max(actual[i], q)
        positions++
      })
      if (!n) empty++
      assert(n <= 28)
      for (let a = 0; a < 4; a++)
        assert(
          test[a] === actual[a] || Math.abs(test[a] - actual[a]) < 0.0026,
          JSON.stringify({ id, step, limit, a, original: test[a], cut: actual[a], y }),
        )
      tested++
    }
  }
  if (id === 6934) {
    const mesh = new T.InstancedMesh(g, new T.MeshBasicMaterial(), 1)
    mesh.setMatrixAt(0, new T.Matrix4().makeScale(13, 21, 13))
    g.setDrawRange(0, row.counts[2])
    const ground = {
      root: new T.Group(),
      sweep: { value: new T.Vector4() },
      site: (i) => (i === 0 ? mesh : null),
    }
    const at = [0.75, -3.12],
      r = 7355000
    const pulse = corePulse({ R: r, chart: { samples: [{ at, h: 90 }] } }, { node }, ground)
    const canvas = { width: 1200, height: 770 }
    node.position.set(0, 75, 0)
    node.rotation.set(0, 0, 0)
    const read = (s, life = false) =>
      pulse.update(
        { target: 8, phase: 'air', reading: 8, pulse: 6, ...s },
        at,
        90,
        canvas,
        0.026,
        false,
        life,
      )
    assert(read({}))
    assert(pulse.mesh.visible)
    returns = pulse.mesh.geometry.instanceCount
    for (const v of [
      { err: '山脊遮挡' },
      { phase: 'orbit' },
      { reading: 13 },
      { reading: 9 },
      { reading: 0 },
      { recall: true },
    ]) {
      assert(!read(v))
      assert(!pulse.mesh.visible)
      assert.equal(ground.sweep.value.w, 0)
    }
    assert(!read({}, true))
    assert(read({}))
    ground.root.matrix.makeTranslation(50, 0, 0)
    assert(!read({}))
    pulse.dispose()
    mesh.material.dispose()
    mesh.dispose()
  }
  g.dispose()
}
const previous = { ref: 1, at: [0, 0], yaw: 0, reading: 8, pulse: 3 }
const next = { ...previous, pulse: 4 }
assert.equal(flightBlend(previous, next, 0.25).pulse, 3.25)
assert.equal(flightBlend(previous, { ...next, reading: 0, pulse: 0 }, 0.25).pulse, 0)
assert.equal(flightBlend(previous, { ...next, reading: 9, pulse: 1 }, 0.25).pulse, 1)
assert.equal(flightBlend(previous, { ...next, ref: 2 }, 0.25).pulse, 4)
console.log({ poses, faces, clear, maximum, tested, positions, empty, returns })
