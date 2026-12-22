// The server supplies a cargo product for each geological survey fix.
// Order can vary by climate. An absent entry keeps its rock fallback.
import * as T from 'three'
const palette = Float32Array.from({ length: 256 }, (_, i) => {
  const f = i / 255
  return f <= 0.04045 ? f / 12.92 : ((f + 0.055) / 1.055) ** 2.4
})
const word = (view, i) => view.getUint32(i, true)
function permit(test) {
  if (!test) throw Error('Invalid geological model')
}

export function indexLodes(bytes) {
  const header = new DataView(bytes)
  permit(new TextDecoder().decode(new Uint8Array(bytes, 0, 8)) === 'SWLODE01')
  const rows = word(header, 8)
  let offset = 12 + rows * 24
  const book = new Map()
  permit(rows > 0 && rows <= 128)
  for (let i = 0; i < rows; i++) {
    const k = 12 + 24 * i
    const id = word(header, k),
      vertices = word(header, k + 4)
    const counts = [word(header, k + 8), word(header, k + 12), word(header, k + 16)]
    const size = word(header, k + 20)
    permit(
      !book.has(id) && vertices >= 3 && vertices <= 65535 && size > 16 && offset + size <= bytes.byteLength,
    )
    permit(
      counts.every((v) => v >= 3 && v <= 480000 && v % 3 === 0) &&
        counts[0] <= counts[1] &&
        counts[1] <= counts[2],
    )
    book.set(id, { id, vertices, counts, blob: new Uint8Array(bytes, offset, size) })
    offset += size
  }
  permit(offset === bytes.byteLength)
  return book
}
export async function lodeFactory({ id, vertices: n, counts, blob }) {
  const stream = new Blob([blob]).stream().pipeThrough(new DecompressionStream('gzip'))
  const data = await new Response(stream).arrayBuffer()
  permit(data.byteLength === 20 * n + 2 * counts[2])
  const index = new Uint16Array(data, 20 * n)
  permit(index.every((i) => i < n))
  return () => {
    const g = new T.BufferGeometry()
    g.name = 'Survey ' + id
    g.userData.ranges = counts
    const p = new Float32Array(n * 3),
      normal = new Int16Array(n * 3),
      rgb = new Float32Array(n * 3),
      traits = new Float32Array(n * 4)
    const v = new Int16Array(data, 0, n * 10),
      u = new Uint8Array(data, 0, n * 20)
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 3; j++) {
        p[3 * i + j] = v[10 * i + j] / 32767
        normal[3 * i + j] = v[10 * i + j + 3]
        rgb[3 * i + j] = palette[u[20 * i + 12 + j]]
        traits[4 * i + j] = u[20 * i + 16 + j] / 255
      }
      // Negative band tags leave the fracture pivots of other rocks intact.
      traits[4 * i + 3] = -1 - u[20 * i + 15] - 4 * u[20 * i + 19]
    }
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    g.setAttribute('normal', new T.BufferAttribute(normal, 3, true))
    g.setAttribute('color', new T.BufferAttribute(rgb, 3))
    g.setAttribute('fragmentRoot', new T.BufferAttribute(traits, 4))
    g.setIndex(new T.BufferAttribute(index, 1))
    return g
  }
}

let archive
export async function loadLodes(supplies) {
  if (!supplies?.some((a) => a?.id) || !globalThis.DecompressionStream) return null
  try {
    archive ??= fetch(new URL('./media/descent/lodes.bin', import.meta.url))
      .then((response) => {
        permit(response.ok)
        return response.arrayBuffer()
      })
      .then(indexLodes)
    const book = await archive
    return await Promise.all(
      supplies.map((q) => {
        const row = book.get(q?.id)
        return row ? lodeFactory(row).catch(() => null) : null
      }),
    )
  } catch {
    archive = null
    return null
  }
}

const anchor = new T.Vector3()
export function sampleRange(layer, root) {
  const { geometry, instanceMatrix } = layer
  const ranges = geometry.userData.ranges
  if (!ranges || !layer.visible) return
  anchor.fromArray(instanceMatrix.array, 12).applyMatrix4(root)
  const span = Math.max(Math.hypot(anchor.x, anchor.z), Math.abs(anchor.y) * 0.71)
  // Release only detail that the colour pass has already fully faded.
  geometry.setDrawRange(0, ranges[span > 1090 ? 0 : span > 462 ? 1 : 2])
}
