// Indexed component packets from tools/ship/actuators.py. The display frame
// is Blender Z-up. These poses are illustrative and never drive a ship.
import * as T from 'three'
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  let word = i
  for (let j = 0; j < 8; j++) word = (word >>> 1) ^ (word & 1 ? 0xedb88320 : 0)
  return word
})
function crc(bytes) {
  let result = -1
  for (let j = 0; j < bytes.length; j++) result = (result >>> 8) ^ table[(result ^ bytes[j]) & 255]
  return ~result >>> 0
}
function required(val) {
  if (!val) throw Error('设备图样损坏')
}
export function unpackCasting(buffer, id) {
  const header = new DataView(buffer)
  required(header.getUint32(0) === 0x53574431)
  const length = header.getUint32(4, true)
  required(length < 32000 && length % 4 === 0)
  const version = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length)))
  const base = 8 + length,
    { materials, parts } = version
  required(version.module === id && version.crc === crc(new Uint8Array(buffer, base)))
  const known = new Set()
  let tail = 0
  for (const p of parts) {
    const { offset, vertices, indices } = p
    if (p.strokePeriod !== undefined) {
      required(Number.isFinite(p.strokePeriod) && p.strokePeriod > 0)
    }
    required(offset === tail && vertices > 0 && vertices < 65536 && indices > 0 && indices % 3 === 0)
    required(!known.has(p.role) && (!p.parent || known.has(p.parent)))
    known.add(p.role)
    const cursor = base + offset
    const count = vertices * 3
    const position = new Float32Array(count),
      normal = new Int8Array(count)
    const paint = new Float32Array(count),
      metal = new Float32Array(vertices * 4)
    for (let n = 0; n < vertices; n++) {
      const k = cursor + n * 12,
        at = n * 3
      for (let i = 0; i < 3; i++) {
        position[at + i] = header.getInt16(k + i * 2, true) / 8192
        normal[at + i] = header.getInt8(k + i + 6)
      }
      const tone = materials[header.getUint8(k + 9)]
      for (let i = 0; i < 3; i++) paint[at + i] = tone[i]
      const slot = n * 4
      metal[slot] = tone[3]
      metal[slot + 1] = tone[4]
      metal[slot + 2] = tone[5]
      metal[slot + 3] = header.getUint8(k + 10) / 255
    }
    p.faces = new Uint16Array(buffer, cursor + vertices * 12, indices)
    required(!p.faces.some((i) => i >= vertices))
    p.position = position
    p.normal = normal
    p.paint = paint
    p.metal = metal
    tail = offset + vertices * 12 + 4 * Math.ceil(indices / 2)
  }
  required(tail + base === buffer.byteLength)
  return version
}

const vec = (x) => new T.Vector3(...x)
export function template(part) {
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(part.position, 3))
  geometry.setAttribute('normal', new T.BufferAttribute(part.normal, 3, true))
  geometry.setAttribute('paint', new T.BufferAttribute(part.paint, 3))
  geometry.setAttribute('finish', new T.BufferAttribute(part.metal, 4))
  geometry.setIndex(new T.BufferAttribute(part.faces, 1))
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return geometry
}

export function linkage(parts) {
  const bearings = new Map()
  for (const b of parts) {
    bearings.set(b.role, {
      role: b.role,
      b,
      pivot: vec(b.pivot),
      axis: vec(b.axis),
      delta: vec(b.pull),
      travel: vec(b.travel),
      q: new T.Quaternion(),
      offset: new T.Vector3(),
      parent: bearings.get(b.parent),
    })
  }
  return bearings
}
export function positionParts(links, t, apart) {
  for (const v of links.values()) {
    const { b, pivot, axis, delta, travel, q, offset, parent } = v
    const nested = b.parent || b.role === 'pitch'
    const tilt = nested ? Math.max(0, 1 - apart * 4) : 1 - apart
    const lift = nested ? Math.max(0, (apart - 0.25) / 0.75) : apart
    const angle = t * b.spin + b.motion * Math.cos(t * (parent ? 1.13 : 0.815)) * tilt
    q.setFromAxisAngle(axis, angle)
    if (parent) q.premultiply(parent.q)
    // A gantry takes minutes to traverse a capital berth. The fast
    // return of the smaller actuators keeps its original timing.
    const phase = b.strokePeriod ? (2 * Math.PI * t) / b.strokePeriod : t * 3.1
    offset
      .copy(pivot)
      .applyQuaternion(q)
      .negate()
      .add(pivot)
      .addScaledVector(travel, 0.5 + 0.5 * Math.cos(phase))
      .addScaledVector(delta, lift)
  }
}

// The shipyard and flight scene use the same centre and sphere. Attachments
// and particle lights are not part of the rigid body's dimensions.
export function castingBounds(geometries) {
  const bounds = new T.Box3()
  for (const g of geometries) bounds.union(g.boundingBox)
  const center = bounds.getCenter(new T.Vector3())
  let radius = 0
  for (const g of geometries) {
    const a = g.attributes.position,
      q = new T.Vector3()
    for (let j = 0; j < a.count; j++)
      radius = Math.max(radius, center.distanceTo(q.fromBufferAttribute(a, j)))
  }
  return { center, radius }
}
