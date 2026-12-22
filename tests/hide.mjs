import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { faunaMesh } from '../web/naturalist.js'

export async function checkedHide(species) {
  const raw = await readFile(new URL('../web/media/descent/' + species + '.bin', import.meta.url))
  const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength)
  const data = new DataView(bytes)
  const start = 20 + data.getUint32(16, true)
  const decode = (b) => faunaMesh(b, species)
  assert.throws(() => decode(bytes.slice(0, -1)))
  assert.throws(() => decode(bytes.slice(1)))
  assert.throws(() => faunaMesh(bytes, 'other'))
  for (const offset of [start + 12, start + 16, bytes.byteLength - 2]) {
    const copy = bytes.slice()
    const view = new DataView(copy)
    if (offset === start + 16) view.setUint8(offset, view.getUint8(offset) ^ 255)
    else view.setUint16(offset, 65535, true)
    assert.throws(() => decode(copy))
  }
  const model = decode(bytes)
  const { geometry: g, joints, levels } = model
  const n = g.attributes.position.count
  function topology(level) {
    const pos = level.attributes.position
    const tri = level.index.array
    const adj = new Map(),
      parent = Array.from({ length: n }, (_, i) => i)
    const volume = new Float64Array(n)
    const root = (i) => {
      while (i !== parent[i]) {
        parent[i] = parent[parent[i]]
        i = parent[i]
      }
      return i
    }
    const group = (a, b) => {
      parent[root(b)] = root(a)
    }
    const v = new T.Vector3(),
      w = new T.Vector3(),
      p = new T.Vector3()
    let min = 1,
      flat = 0
    for (let j = 0; j < tri.length; j += 3) {
      for (let k = 0; k < 3; k++) {
        const a = tri[j + k],
          b = tri[j + ((k + 1) % 3)]
        const key = n * a + b
        assert(a !== b && !adj.has(key))
        adj.set(key, n * b + a)
        group(a, b)
      }
      v.fromBufferAttribute(pos, tri[j])
      w.fromBufferAttribute(pos, tri[j + 1])
      p.fromBufferAttribute(pos, tri[j + 2])
      const cross = w.sub(v).cross(p.sub(v))
      volume[tri[j]] += v.dot(cross) / 6
      const area = cross.length()
      min = Math.min(min, area)
      if (!area) flat++
    }
    const pieces = new Map()
    for (const [k, b] of adj) {
      assert(adj.has(b), 'unpaired edge ' + k)
      pieces.set(root(Math.floor(k / n)), 0)
    }
    for (let j = 0; j < n; j++) if (volume[j]) pieces.set(root(j), pieces.get(root(j)) + volume[j])
    const enclosed = [...pieces.values()]
    assert.equal(flat, 0)
    assert(enclosed.every((v) => v > 0))
    console.log({
      faces: tri.length / 3,
      used: adj.size / 2 - tri.length / 3 + pieces.size * 2,
      shells: pieces.size,
      negative: enclosed.filter((v) => v <= 0).length,
      flat,
      min,
      volume: enclosed.reduce((a, b) => a + b, 0),
    })
  }
  for (const level of levels) {
    assert.equal(level.attributes.position, g.attributes.position)
    assert.equal(level.attributes.normal, g.attributes.normal)
    assert.equal(level.attributes.skinWeight, g.attributes.skinWeight)
    assert.equal(level.attributes.skinIndex, g.attributes.skinIndex)
    topology(level)
  }

  return model
}

// Track normalised separation of ankles, and sample each leg against
// the two lower segments of its neighbours in the same bind frame.
export function strideClearance() {
  let touch = Infinity,
    crossings = 0,
    kiss = Infinity,
    knock = 0,
    minimum = 100
  let culprit = {},
    toePair = {}
  return {
    measure(bones, size, v, tick, frame) {
      const legs = Array.from({ length: 4 }, (_, j) =>
        Array.from({ length: 4 }, (_, s) =>
          new T.Vector3()
            .setFromMatrixPosition(bones['leg' + j + '.' + s].matrixWorld)
            .multiplyScalar(1 / size),
        ),
      )
      for (let j = 0; j < 4; j++) {
        minimum = Math.min(minimum, legs[j][0].y - legs[j][1].y)
        for (let n = 0; n < j; n++) {
          const a = legs[j][3],
            b = legs[n][3]
          const dx = a.x - b.x,
            dy = a.y - b.y,
            dz = a.z - b.z
          const sep = Math.hypot(dx / 0.291, dy / 0.313, dz / 0.378)
          if (sep < touch) {
            touch = sep
            toePair = { id: v.id, tick, frame, j, n, a: a.toArray(), b: b.toArray() }
          }
          if (sep < 1) crossings++
          for (let h = 1; h < 3; h++)
            for (let o = 1; o < 3; o++) {
              for (let k = 0; k <= 4; k++) {
                const p = legs[j][h].clone().lerp(legs[j][h + 1], k / 4)
                const q = new T.Line3(legs[n][o], legs[n][o + 1])
                const r = q.closestPointToPoint(p, true, new T.Vector3())
                if (p.distanceTo(r) < kiss) {
                  kiss = p.distanceTo(r)
                  culprit = { id: v.id, tick, frame, j, n, h, o, k, pt: p.toArray(), other: r.toArray() }
                }
                if (p.distanceTo(r) < 0.128) knock++
              }
            }
        }
      }
    },
    report() {
      console.log({ touch, crossings, kiss, knock, minimum, culprit, toePair })
      assert(touch > 1 && crossings === 0)
      assert(kiss > 0.128 && knock === 0)
      assert(minimum > 0.4)
    },
  }
}
