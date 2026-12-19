// Regression check on the published geometry, including the silhouettes
// rendered beyond the detail switch. This does not test perceived quality.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import * as T from 'three'
import { decode } from '../web/keel.js'
import { createShip } from '../web/ship.js'
import { unpackCasting, template } from '../web/partsweep.js'
import doors from '../internal/sim/port_lanes.json' with {type:'json'}
import { installedYaw } from '../web/proportions.js'

async function bytes(path) {
  const a = await readFile(new URL('../web/' + path, import.meta.url))
  return a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength)
}

// Count area on faces carrying more than two steps of signed-byte
// normal variation. Tiny kit details should not mask a flat-shaded body.
function area(geometry) {
  const { position, normal } = geometry.attributes
  const { array } = geometry.index
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  const n = normal.array
  assert(n instanceof Int8Array && normal.normalized)
  let full = 0,
    smooth = 0
  const different = (x, y) =>
    Math.abs(n[x] - n[y]) > 2 || Math.abs(n[x + 1] - n[y + 1]) > 2 || Math.abs(n[x + 2] - n[y + 2]) > 2
  for (let i = 0; i < array.length; i += 3) {
    const x = array[i],
      y = array[i + 1],
      z = array[i + 2]
    a.fromBufferAttribute(position, x)
    b.fromBufferAttribute(position, y).sub(a)
    c.fromBufferAttribute(position, z).sub(a)
    const w = b.cross(c).length()
    full += w
    if (different(3 * x, 3 * y) || different(3 * y, 3 * z) || different(3 * z, 3 * x)) smooth += w
  }
  return [smooth, full]
}
const records = { near: [], far: [], quay: [] }
const floor = { near: 0.25, far: 0.4, quay: 0.4 }
const baseCount = createShip().children[0].geometry.attributes.position.count
for (let i = 0; i < 214; i++) {
  for (const far of i ? [false, true] : [false]) {
    const path = i ? 'media/hulls/' + i + (far ? '-far' : '') + '.bin' : 'media/keel.bin'
    const { layers } = decode(await bytes(path), i ? null : baseCount)
    const [total, full] = area(layers[0])
    records[far ? 'far' : 'near'].push([path, total / full])
    for (const layer of layers) layer.dispose()
  }
}
let berths = 0
for (let id = 5332; id <= 5345; id++) {
  const path = 'art/mill/' + id + '.bin'
  const { parts } = unpackCasting(await bytes(path), 10000 + id)
  let total = 0,
    full = 0
  for (const part of parts) {
    const g = template(part)
    const [w, all] = area(g)
    total += w
    full += all
    g.dispose()
  }
  records.quay.push([path, total / full])
  const { ports } = parts[0]
  berths += ports.length
  const lanes = doors[id-5332]
  assert.equal(lanes.length,ports.length)
  for (const [i, [, , , angle]] of ports.entries()) {
    const [x,y,z,c,s,span] = lanes[i]
    const heading = angle+installedYaw({kind:'habitat'})
    assert(Math.abs(c-Math.cos(heading))<1e-8)
    assert(Math.abs(s-Math.sin(heading))<1e-8)
    assert(span>0 && Math.hypot(x,y,z)<=1.2 && x*c+y*s>0)
  }
}
assert.equal(berths, 64)
for (const [key, recordsForKey] of Object.entries(records)) {
  for (const [path, share] of recordsForKey)
    assert(share >= floor[key] && share <= 1, path + ' check corner normals ' + share)
  recordsForKey.sort((a, b) => a[1] - b[1])
  console.log(key, recordsForKey.length, recordsForKey[0], recordsForKey[recordsForKey.length >> 1])
}
