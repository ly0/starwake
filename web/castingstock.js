import * as T from 'three'

// Shared binary format written by tools/ship/castings.py. Positions are
// normalised per axis. The fifth byte stores the finish independently
// of the colour and baked ambient occlusion of each vertex.
export function unpackCastings(data, limits, illuminated) {
  const view = new DataView(data)
  const ushort = (i) => view.getUint16(i, true)
  const uint = (i) => view.getUint32(i, true)
  const require = (ok) => {
    if (!ok) throw Error('Invalid port casting')
  }
  require(view.getUint32(0) === 0x53574350 && ushort(4) === 1 && ushort(6) === Object.keys(limits).length)
  const stock = new Map()
  const receivers = Array.isArray(illuminated) ? illuminated : illuminated ? [illuminated] : []
  const decode = new TextDecoder()
  const linear = Array.from({ length: 256 }, (_, i) => Math.round(255 * (i / 255) ** 2.2))
  let p = 8
  for (let k = 0; k < ushort(6); k++) {
    const start = p
    const key = decode.decode(new Uint8Array(data, p, 16)).replace(/\0+$/, '')
    const count = uint(p + 16),
      size = uint(p + 20)
    require(
      Object.hasOwn(limits, key) &&
        !stock.has(key) &&
        count > 0 &&
        count < 65536 &&
        size > 0 &&
        size % 3 === 0,
    )
    const scale = [24, 28, 32].map((n) => view.getFloat32(p + n, true) / 32760)
    require(scale.every((v) => v > 0 && v < 0.01))
    p += 36
    require(p + 16 * count + 2 * size <= view.byteLength)
    const pos = new Float32Array(3 * count),
      nrm = new Int8Array(3 * count),
      col = new Uint8Array(3 * count)
    const code = new Float32Array(2 * count)
    for (let j = 0; j < count; j++, p += 16) {
      const occlusion = view.getUint8(p + 12) / 255
      const mode = view.getUint8(p + 13)
      require(mode <= 4)
      for (let d = 0; d < 3; d++) {
        pos[3 * j + d] = view.getInt16(p + 2 * d, true) * scale[d]
        nrm[3 * j + d] = view.getInt8(p + 6 + d)
        col[3 * j + d] = Math.round(linear[view.getUint8(p + 9 + d)] * (mode >= 2 ? 1 : occlusion))
      }
      code[2 * j] = mode
      code[2 * j + 1] = ushort(p + 14) // Optional per-vertex assembly data.
    }
    const index = new Uint16Array(data, p, size)
    require(index.every((i) => i < count))
    p += 2 * size
    const part = { pos, nrm, col, code, index }
    if (receivers.includes(key)) part.receiver = new Uint8Array(data, start, p - start)
    stock.set(key, part)
  }
  require(p === data.byteLength)
  if (receivers.length) {
    // The atlas is indexed by the original vertex order. Match the
    // exact mesh, not just its counts, after a rolling asset update.
    let revision = 2166136261
    for (const key of receivers) {
      const part = stock.get(key)
      require(part?.receiver)
      for (const byte of part.receiver) revision = Math.imul(revision ^ byte, 16777619)
      delete part.receiver
    }
    stock.get(receivers[0]).revision = revision >>> 0
  }
  return stock
}

export function castingGeometry({ pos, nrm, col, code, index }) {
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.BufferAttribute(nrm, 3, true))
  geo.setAttribute('color', new T.BufferAttribute(col, 3, true))
  geo.setAttribute('plate', new T.BufferAttribute(code, 2))
  geo.setIndex(new T.BufferAttribute(index, 1))
  return geo
}

// Keep the light receiver at vertex zero. Only the packed plate
// numbers change between instances of a model. Leave the cached
// source untouched so two planets can load the same kit concurrently.
export function castingBatch(kit, parts, capacity, material, name, attach) {
  let vertices = 0,
    indices = 0
  for (const part of kit.values()) {
    vertices += part.pos.length / 3
    indices += part.index.length
  }
  const mesh = new T.BatchedMesh(capacity, vertices, indices, material)
  mesh.name = name
  mesh.castShadow = mesh.receiveShadow = true
  mesh.visible = mesh.sortObjects = false
  const ids = {}
  try {
    for (const [key, mask] of Object.entries(parts)) {
      const geometry = castingGeometry(kit.get(key))
      if (mask) {
        const plate = geometry.attributes.plate.clone()
        for (let j = 0; j < plate.count; j++) plate.setX(j, plate.getX(j) + mask)
        geometry.setAttribute('plate', plate)
      }
      ids[key] = mesh.addGeometry(geometry)
      geometry.dispose()
    }
    const receiver = kit.get(Object.keys(parts)[0])
    attach(mesh.geometry, receiver.revision, receiver.pos.length / 3)
    return { mesh, ids }
  } catch (error) {
    mesh.dispose()
    throw error
  }
}
