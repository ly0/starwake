// All three 3-D levels and the distant portrait must be the same tree.
// A fork has a continuous centreline even when its smaller twigs fold.
import assert from 'node:assert/strict'
import * as T from 'three'
import { conifer } from '../web/evergreen.js'
import { crownPlane } from '../web/crownviews.js'
import { islandCrown } from '../web/coastal.js'

const c = { terrain: 7 }
const pt = (p, i) => new T.Vector3().fromBufferAttribute(p, i)
let triangles = 0,
  axes = 0,
  barkFaces = 0,
  roots = 0,
  leaders = 0
const forms = []
function identical(g, h) {
  assert.deepEqual(g.index.array, h.index.array)
  assert.deepEqual(Object.keys(g.attributes), Object.keys(h.attributes))
  for (const k of Object.keys(g.attributes)) assert.deepEqual(g.attributes[k].array, h.attributes[k].array)
}
for (let v = 6; v < 10; v++) {
  const plane = crownPlane(v)
  assert.deepEqual([...plane.attributes.species.array], [v, v, v, v])
  const woody = new Set(),
    sprigs = new Set()
  let high = 0,
    wide = 0,
    low = 0
  const sections = []
  for (const lod of [1, 0, 3]) {
    // Re-use of a numeric species slot must not change the palm geometry.
    identical(conifer({ terrain: 0 }, lod, v), islandCrown(lod, v, false))
    const g = conifer(c, lod, v)
    identical(g, conifer(c, lod, v, lod !== 3))
    const { position, normal, bough, spine, uv, color } = g.attributes
    for (const x of [position, normal, bough, spine, uv, color]) {
      assert.equal(x.count, position.count)
      assert(x.array.every(Number.isFinite))
    }
    const faces = g.index.array
    assert(faces.length / 3 < (lod === 3 ? 9000 : 900))
    for (let i = 0; i < position.count; i++) {
      const p = pt(position, i),
        q = pt(spine, i),
        n = pt(normal, i)
      const stem = bough.getX(i) === -2
      assert(n.length() > 0.6 && n.length() < 1.2)
      assert(uv.getX(i) > 0 && uv.getX(i) < 1 && uv.getY(i) > 0 && uv.getY(i) < 1)
      for (const t of [p, q]) {
        assert(Math.hypot(t.x, t.z) <= 1)
        assert(t.y <= 1 && t.y >= (stem ? -0.18 : 0))
      }
      if (lod === 3) continue
      if (stem) {
        assert.equal(lod, 1)
        woody.add(q.toArray().join('/'))
        if (p.y < -0.1) roots++
      } else sprigs.add(bough.getX(i))
      if (p.y === 1) leaders++
      high = Math.max(p.y, high)
      low = Math.min(low, p.y)
      wide = Math.max(wide, Math.hypot(p.x, p.z))
    }
    const face = new T.Triangle(),
      n = new T.Vector3()
    for (let k = 0; k < faces.length; k += 3) {
      const i = faces[k],
        j = faces[k + 1],
        l = faces[k + 2]
      face.set(pt(position, i), pt(position, j), pt(position, l))
      assert(face.getArea() > 1e-10)
      if (bough.getX(i) === -2) {
        const expected = pt(normal, i).add(pt(normal, j)).add(pt(normal, l))
        assert(face.getNormal(n).dot(expected) > 0)
        barkFaces++
      }
      triangles++
    }
    sections.push(faces.length / 3)
  }
  assert.equal(high, 1)
  assert(low < -0.17 && wide > 0.95)
  assert(woody.size > 7 && sprigs.size > 65)
  axes += sprigs.size
  forms.push({ v, wood: woody.size, sprays: sprigs.size, sections })
}
assert.equal(new Set(forms.map((x) => x.sprays)).size, 4)
console.log({ forms, triangles, barkFaces, axes, roots, leaders })
