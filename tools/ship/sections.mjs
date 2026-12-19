// Orthographic inspection plates. Run with --check to verify every
// installed chart against its full rigid assembly including the lights.
// Project triangles, never a convex outline or a portrait thumbnail.
import * as T from 'three'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { deflateSync, inflateSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { createShip } from '../../web/ship.js'
import { decode } from '../../web/keel.js'
import { calibrate } from '../../web/keelscale.js'
import { restIndices } from '../../web/rotors.js'
import { stationary } from './fixed.mjs'
import { surfaceOf } from '../../web/hardpoints.js'
import { unpackCasting, template } from '../../web/partsweep.js'
import { wovenForms } from '../../web/vessels.js'
import { shipModel } from '../../web/shipkeys.js'
import { anchor, breaksPerHull } from '../../web/bulkheads.js'
import { chartW as W, chartH as H, onChart } from '../../web/sectionplane.js'

const root = new URL('../../web/media/', import.meta.url)
const check = process.argv.includes('--check')
const folder = new URL('sections/', root)
const lamp = new T.MeshBasicMaterial()
const iron = new T.MeshStandardMaterial()
const catalog = JSON.parse(readFileSync(new URL('../../internal/sim/catalog.json', import.meta.url)))
const total = catalog.hulls.length + 1
const contacts = [...catalog.npcHulls.map((_, i) => i + 8), ...wovenForms]
const extents = {}
const contactsOnly = process.argv.includes('--contacts')
function cast(model) {
  const mesh = new T.Group()
  const bytes = new Uint8Array(readFileSync(new URL('../art/soundings/' + model + '.bin', root)))
  const { parts } = unpackCasting(bytes.buffer, model + 10000)
  for (const part of parts) {
    const geo = template(part)
    geo.rotateX(-Math.PI / 2)
    mesh.add(new T.Mesh(geo, iron))
  }
  calibrate(mesh)
  return mesh
}

function assembly(model) {
  const g = model ? new T.Group() : createShip()
  const bytes = readFileSync(new URL(model ? 'hulls/' + model + '.bin' : 'keel.bin', root))
  const { layers } = decode(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    model ? null : g.children[0].geometry.attributes.position.count,
  )
  stationary(layers, model)
  g.add(new T.Mesh(layers[0], iron), new T.Mesh(layers[1], lamp))
  calibrate(g)
  return g
}

const crc = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let j = 0; j < 8; j++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0)
  return n
})
function chunk(tag, data) {
  const dest = Buffer.alloc(data.length + 12)
  dest.writeUInt32BE(data.length)
  dest.write(tag, 4, 'ascii')
  data.copy(dest, 8)
  let n = -1
  for (let j = 4; j < dest.length - 4; j++) n = crc[(n ^ dest[j]) & 255] ^ (n >>> 8)
  dest.writeUInt32BE(~n >>> 0, dest.length - 4)
  return dest
}
function png(body) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(W, 0)
  ihdr.writeUInt32BE(2 * H, 4)
  ihdr.writeUInt8(8, 8)
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(body, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

const v = new T.Vector3(),
  n = new T.Vector3()
function project(g, top, buffer, sizes) {
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity
  const sections = []
  const k = 4
  for (const part of g.children) {
    if (!part.isMesh || part.material.isShaderMaterial) continue
    const { attributes } = part.geometry
    const { position, normal } = attributes
    const verts = new Float32Array(position.count * k)
    for (let j = 0; j < position.count; j++) {
      v.fromBufferAttribute(position, j).multiplyScalar(part.scale.x * 0.1)
      const x = v.x,
        y = top ? v.z : -v.y,
        z = top ? v.y : v.z
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
      const a = j * k
      verts[a] = x
      verts[a + 1] = y
      verts[a + 2] = z
      if (normal) n.fromBufferAttribute(normal, j)
      else n.set(0, 0, 0)
      const side = top ? n.y : n.z,
        upper = top ? -n.z : n.y
      const light = 0.12 * n.x + 0.76 * upper + 0.56 * side
      verts[a + 3] = part.material.isMeshStandardMaterial
        ? Math.max(0, light) * 0.78 + 0.22 * Math.abs(side)
        : 1.48
    }
    sections.push({ verts, order: restIndices(part.geometry) })
  }
  const scale = Math.min((W - 42) / (x1 - x0), (H - 25) / (y1 - y0))
  const origin = [(W - scale * (x0 + x1)) * 0.5, (H - scale * (y0 + y1)) * 0.5, scale]
  const q = new Float32Array(W * H).fill(-Infinity)
  const pixels = new Float32Array(W * H)
  let covered = 0
  for (const { verts: d, order } of sections) {
    for (let i = 0; i < d.length; i += k) {
      d[i] = origin[0] + d[i] * scale
      d[i + 1] = origin[1] + d[i + 1] * scale
      d[i + 2] *= scale
    }
    for (let j = 0; j + 2 < (order?.length ?? d.length / k); j += 3) {
      const ia = (order ? order[j] : j) * k,
        ib = (order ? order[j + 1] : j + 1) * k,
        ic = (order ? order[j + 2] : j + 2) * k
      const x = d[ia],
        y = d[ia + 1],
        dx = d[ib] - x,
        dy = d[ib + 1] - y,
        ex = d[ic] - x,
        ey = d[ic + 1] - y
      const det = dx * ey - dy * ex
      if (Math.abs(det) < 0.00001) continue
      const l = Math.ceil(x + Math.min(0, dx, ex)),
        r = Math.floor(x + Math.max(0, dx, ex))
      const bottom = Math.floor(y + Math.max(0, dy, ey))
      for (let b = Math.ceil(y + Math.min(0, dy, ey)); b <= bottom; b++)
        for (let a = l; a <= r; a++) {
          const u = (ey * (a - x) - ex * (b - y)) / det
          if (u < 0 || u > 1) continue
          const v = (dx * (b - y) - dy * (a - x)) / det
          if (v < 0 || u + v > 1) continue
          const w = 1 - u - v
          const z = w * d[ia + 2] + u * d[ib + 2] + v * d[ic + 2]
          const p = b * W + a
          if (z <= q[p]) continue
          if (q[p] === -Infinity) covered++
          q[p] = z
          pixels[p] = w * d[ia + 3] + u * d[ib + 3] + v * d[ic + 3]
        }
    }
  }
  assert(covered > 1050, 'missing plate ' + covered)
  for (let y = 1; y < H - 1; y++) {
    const row = (H * Number(top) + y) * (W + 1) + 1
    for (let x = 1; x < W - 1; x++) {
      const j = y * W + x
      const z = q[j]
      if (!Number.isFinite(z)) continue
      const delta = Math.max(z - q[j - 1], z - q[j + 1], z - q[j + W], z - q[j - W])
      const edge = Math.min(1, Math.max(0, (delta - 0.61) / 2.7))
      const shade = Math.min(1, Math.max(0, (Math.max(q[j - 1], q[j + 1], q[j - W], q[j + W]) - z) / 4))
      const line = Math.max(Math.abs(pixels[j - 1] - pixels[j]), Math.abs(pixels[j - W] - pixels[j]))
      const ink = 38 + 93 * pixels[j] + 107 * edge + line * 46 - 32 * shade
      buffer[row + x] = Math.min(255, Math.max(18, Math.round(ink / 3) * 3))
    }
  }
  // Profile dimensions are in source texels, with the rigid extremities
  // centred in the frame. The HUD can apply one world scale to both ships.
  sizes.push([x1 - x0, y1 - y0].map(span => Number((scale * span).toFixed(4))))
  return origin.map((v) => Number(v.toFixed(4)))
}
let bytes = 0,
  count = 0
const index = []
function emit(name, data, addition = false) {
  const path = new URL(name, folder)
  if (check || (contactsOnly && !addition)) {
    const disk = readFileSync(path)
    // Deflate versions need not choose the same byte stream. Require
    // the same header, IDAT checksum, decoded scanlines and IEND.
    if (!disk.equals(data)) {
      if (!name.endsWith('.png')) throw Error('Stale projection ' + name)
      const n = disk.readUInt32BE(33)
      const compressed = disk.subarray(41, 41 + n)
      assert(disk.subarray(0, 33).equals(data.subarray(0, 33)), name)
      assert(disk.subarray(33, 45 + n).equals(chunk('IDAT', compressed)), name)
      assert(disk.subarray(45 + n).equals(chunk('IEND', Buffer.alloc(0))), name)
      const maxOutputLength = (W + 1) * 2 * H
      const raw = (buf) => inflateSync(buf, { maxOutputLength })
      assert(raw(compressed).equals(raw(data.subarray(41, 41 + data.readUInt32BE(33)))), name)
    }
  } else writeFileSync(path, data)
  bytes += data.length
}
if (!check) mkdirSync(folder, { recursive: true })
for (let id = 0; id < total; id++) {
  const model = shipModel(id)
  const g = assembly(model)
  const scan = surfaceOf(g)
  const drawing = Buffer.alloc((W + 1) * H * 2)
  const sizes = extents[model] = []
  const view = [project(g, false, drawing, sizes), project(g, true, drawing, sizes)]
  const pads = []
  for (let i = 0; i < breaksPerHull; i++) {
    const hit = anchor(scan, i)
      .point.toArray()
      .map((v) => Number(v.toFixed(6)))
    for (const top of [0, 1]) {
      const [x, y] = onChart(view[top], top, hit)
      assert(x > 1 && x < W - 1 && y > 1 && y < H - 1, 'invalid position for ' + id)
      count++
    }
    pads.push(hit)
  }
  emit(id + '.png', png(drawing))
  index.push({ model, view, pads })
  if (id % 40 === 0) console.log('Built through class', id, bytes)
}
emit('projection.json', Buffer.from(JSON.stringify(index) + '\n'))
for (const model of contacts) {
  const g = wovenForms.includes(model) ? cast(model) : assembly(model)
  const drawing = Buffer.alloc((W + 1) * H * 2)
  assert(!extents[model], 'duplicate model')
  const sizes = extents[model] = []
  for (const top of [false,true]) project(g, top, drawing, sizes)
  emit('t' + model + '.png', png(drawing), true)
}
assert.equal(Object.keys(extents).length, total + contacts.length)
emit('dimensions.json', Buffer.from(JSON.stringify(extents) + '\n'), true)
console.log(
  'PASS',
  total,
  'ship charts,',
  contacts.length,
  'NPC charts,',
  2 * (total + contacts.length),
  'elevations,',
  count,
  'projected hits,',
  bytes,
  'bytes',
  check ? 'match' : 'written',
)
