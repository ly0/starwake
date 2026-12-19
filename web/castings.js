// The face stream follows the indexed quad order exactly. A successfully
// verified model can be shared between the hangar and the flight renderer.
import * as T from 'three'
export function checksum(bytes) {
  let code = 2166136261
  for (const byte of bytes) code = Math.imul(code ^ byte, 16777619)
  return code >>> 0
}
// Quantise only the identity check. Coordinates on the GPU remain Float32.
// The offset keeps a bin boundary away from axes and half metre positions.
export function layoutCode(positions) {
  let tag = 2166136261
  for (let i = 0; i < positions.length; i++) {
    tag = Math.imul(tag ^ Math.floor(positions[i] * 16 + 0.36602540378), 16777619)
  }
  return tag >>> 0
}
export function readStamp(raw, vertices, index, layout) {
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  if (
    raw.length !== 20 + (vertices / 4) * 11 ||
    view.getUint32(0) !== 0x53574d32 ||
    view.getUint32(4, true) !== index ||
    view.getUint32(8, true) !== vertices ||
    view.getUint32(12, true) !== checksum(raw.subarray(20)) ||
    view.getUint32(16, true) !== layout
  )
    throw Error('Mismatched yard or gate surface')
  const out = new Uint16Array(3 * vertices)
  for (let p = 20, k = 0; p < raw.length; p += 11) {
    const edge = (raw[p + 8] << 8) | raw[p + 9]
    for (let c = 0; c < 4; c++) {
      out[k++] = (raw[p + 2 * c] << 8) | raw[p + 2 * c + 1]
      out[k++] = edge
      out[k++] = raw[p + 10]
    }
  }
  return out
}

// A small buffer is retained per design. Material instances and GPU
// uploads remain owned by their scene, including the separate map lens.
const surfaces = new Map()
function stream(key, index, vertices, layout) {
  const id = key + '/' + layout
  let task = surfaces.get(id)
  if (!task) {
    const file = new URL('./media/yards/' + key + '.bin', import.meta.url)
    task = fetch(file)
      .then((res) => {
        if (!res.ok) throw Error(key)
        return res.arrayBuffer()
      })
      .then((blob) => readStamp(new Uint8Array(blob), vertices, index, layout))
    surfaces.set(id, task)
    task.catch(() => surfaces.delete(id))
  }
  return task
}
export function plateStream(group, mesh, key, offset) {
  const { geometry, material } = mesh
  const vertices = geometry.attributes.position.count
  const values = new T.BufferAttribute(new Uint16Array(vertices * 3), 3)
  geometry.setAttribute('swPress', values)
  let alive = true
  material.addEventListener('dispose', () => {
    alive = false
  })
  const index = key.startsWith('port') ? Number(key.slice(4)) : offset + Number(key.slice(4))
  return stream(key, index, vertices, layoutCode(geometry.attributes.position.array)).then(
    (bytes) => {
      if (!alive || bytes.length !== values.array.length) return false
      values.array = bytes
      values.needsUpdate = true
      group.userData.stamped = key
      return true
    },
    () => false,
  )
}
