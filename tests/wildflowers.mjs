// Inspect the same instanced geometry used by the meadow, in metres.
// The flower frames may tilt below the horizon. Check their local axes.
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { sprig, meadowTypes } from '../web/sprigs.js'
import { jitter } from '../web/crust.js'

const up = new Vector3(0, 1, 0)
const dir = (a, b) => b.clone().sub(a).normalize()
const centre = (points) => points.reduce((z, p) => z.add(p), new Vector3()).divideScalar(points.length)
const vec = (a, i) => new Vector3().fromBufferAttribute(a, i)
let faces = 0,
  roots = 0,
  leaves = 0,
  bells = 0,
  rays = 0
function inspect(g) {
  const { position, normal } = g.attributes
  const indices = g.index.array
  const edges = new Set()
  const vertices = new Set()
  const block = position.count / 3
  const edge = (a, b) => a * position.count + b
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.subarray(i, i + 3)
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      assert.ok(u < position.count && u !== v)
      assert.equal(Math.floor(u / block), Math.floor(v / block), 'Joined neighbouring flowers')
      assert.ok(!edges.has(edge(u, v)), 'Duplicate or backwards seam')
      edges.add(edge(u, v))
      vertices.add(u)
    }
    const p = vec(position, a)
    const face = vec(position, b).sub(p).cross(vec(position, c).sub(p))
    const outward = vec(normal, a).add(vec(normal, b)).add(vec(normal, c))
    assert.ok(face.length() > 1e-6, 'Flat triangle')
    assert.ok(face.normalize().dot(outward.normalize()) > 0.2, 'Inverted triangle')
    faces++
  }
  assert.equal(vertices.size, position.count)
  return (a, b) => edges.has(edge(a, b)) && edges.has(edge(b, a))
}
function verify(seed, name) {
  const id = meadowTypes.indexOf(name)
  const white = name === 'oxeye'
  const g = sprig(id, seed)
  const { position } = g.attributes
  const stitched = inspect(g)
  const stride = position.count / 3
  assert.equal(stride, white ? 463 : 322)
  assert.ok(g.index.count <= 3 * 3 * 480)
  for (let stem = 0; stem < 3; stem++) {
    const begin = stem * stride
    const at = (i) => vec(position, begin + i)
    const ring = (start, count) => centre(Array.from({ length: count }, (_, i) => at(start + i)))
    const closed = (start, count) => {
      for (let j = 0; j < count; j++)
        assert.ok(stitched(begin + start + j, begin + start + ((j + 1) % count)), 'Open collar')
    }
    const stalk = Array.from({ length: 4 }, (_, j) => ring(3 * j, 3))
    // Changing how many random values a blossom consumes would move the next plant.
    const key = seed + id * 31943 + stem * (white ? 32 : 13)
    const turn = stem * 2.4 + 0.5 + 0.5 * jitter(key + 1)
    const root = new Vector3(Math.cos(turn) * stem * 0.047, -0.035, Math.sin(turn) * stem * 0.047)
    assert.ok(stalk[0].distanceTo(root) < 2e-7, 'Shifted root')
    assert.ok(Math.abs(stalk[3].y - (0.343 + 0.125 * jitter(key + 2))) < 2e-7, 'Changed height')
    roots++
    for (let i = 0; i < 4; i++) {
      const t = 3 * 0.182 * (i + 1)
      const j = Math.floor(t)
      const attach = stalk[j].clone().lerp(stalk[j + 1], t - j)
      assert.ok(attach.distanceTo(at(13 + 18 * i)) < 2e-7, 'Detached leaf')
      leaves++
    }
    if (white) {
      const axis = dir(stalk[3], at(303))
      assert.ok(axis.y > 0.77 && axis.y < 1)
      for (let j = 0; j < 13; j++) {
        const r = at(109 + 15 * j).distanceTo(stalk[3])
        const tip = at(121 + 15 * j).distanceTo(stalk[3])
        assert.ok(r < 0.011 && tip > 0.055 && tip < 0.07, 'Ray disconnected from disk')
        rays++
      }
      for (let j = 0; j < 24; j++) {
        const grain = at(343 + j * 5).sub(stalk[3])
        assert.ok(grain.dot(axis) > 0.011 && grain.cross(axis).length() < 0.017)
      }
    } else {
      closed(9, 3)
      for (let j = 0; j < 7; j++) closed(84 + j * 6, 6)
      const neck = ring(126, 6)
      const axis = dir(neck, ring(197, 20))
      // The bottom of the bell is capped and the mouth is deliberately open.
      closed(157, 20)
      for (let j = 1; j < 5; j++) closed(157 + j * 20, 20)
      assert.ok(at(156).distanceTo(neck) < 0.004)
      const lip = Array.from({ length: 20 }, (_, i) =>
        at(257 + i)
          .sub(neck)
          .dot(axis),
      )
      assert.equal(lip.filter((z, i) => z > lip[(i + 19) % 20] && z > lip[(i + 1) % 20]).length, 5)
      assert.ok(Math.max(...lip) - Math.min(...lip) > 0.009)
      if (stem === 0) assert.ok(axis.y > 0.18)
      if (stem === 2) assert.ok(axis.y < -0.27)
      bells++
    }
  }
  g.dispose()
}
const seeds = [0, 4010286557, 0xffffffff, ...Array.from({ length: 62 }, (_, i) => (i + 1) * 3821917)]
for (const seed of seeds) for (const name of ['oxeye', 'harebell']) verify(seed, name)
console.log('PASS wildflowers', { seeds: seeds.length, roots, leaves, faces, rays, bells })
