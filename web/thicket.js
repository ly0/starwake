// Mesh and compressed atlas reader shared by the field renderer and
// the offline round-trip tests. The binary contains no external URIs.
import * as T from 'three'

const surveys = new Map()
function scanSet(name, layout = false) {
  if (!surveys.has(name)) {
    const request = fetch(new URL('./media/descent/' + name + '.bin', import.meta.url))
      .then((response) => {
        if (!response.ok) throw Error(String(response.status))
        return response.arrayBuffer()
      })
      .then((data) => readThicket(data, layout))
      .catch(() => {
        surveys.delete(name)
        return null
      })
    surveys.set(name, request)
  }
  return surveys.get(name)
}
export const loadThicket = () => scanSet('thicket')
export const loadRubble = () => scanSet('rubble', true)
export const loadSkerries = () => scanSet('skerries', 'shore')
export function readThicket(data, layout = false) {
  const shore = layout === 'shore'
  const lunar = layout === true
  const d = new DataView(data)
  if (new TextDecoder().decode(data.slice(0, 8)) !== (shore ? 'SWSKRY01' : lunar ? 'SWMOON01' : 'SWGLEN01'))
    throw Error('地表模型格式无效')
  let off = 8
  const u16 = () => {
    off += 2
    return d.getUint16(off - 2, true)
  }
  function part() {
    const n = u16(),
      count = u16()
    if (n < 3 || n > 4096 || !count || count > 12288 || count % 3) throw Error('地表模型大小无效')
    const position = new Float32Array(n * 3)
    const normal = new Int16Array(n * 3),
      uv = new Uint16Array(n * 2)
    for (let j = 0; j < n; j++) {
      for (let k = 0; k < 3; k++) position[3 * j + k] = d.getInt16(off + k * 2, true) / 8192
      for (let k = 0; k < 3; k++) normal[3 * j + k] = d.getInt16(off + 6 + k * 2, true)
      off += 12
      uv[2 * j] = u16()
      uv[2 * j + 1] = u16()
    }
    const index = new Uint16Array(count)
    for (let j = 0; j < count; j++) if ((index[j] = u16()) >= n) throw Error('地表模型索引无效')
    return { position, normal, uv, index }
  }
  function tiles(size) {
    const maps = []
    for (let w = size; w >= 1; w >>= 1) {
      const bytes = 16 * Math.ceil(w / 4) ** 2
      maps.push({ width: w, height: w, data: new Uint8Array(data, off, bytes) })
      off += bytes
    }
    return maps
  }
  const models = Array.from({ length: shore ? 8 : lunar ? 21 : 16 }, part)
  const diffuse = tiles(2048),
    bump = tiles(lunar || shore ? 2048 : 1024)
  if (off !== data.byteLength) throw Error('地表模型长度无效')
  return { models, diffuse, bump }
}

// Decode the color atlas once on platforms without S3TC. BC3 always
// uses the four-color mode, including blocks with equal endpoints.
export function unpackFoliage({ data, width, height }) {
  const out = new Uint8Array(width * height * 4)
  const rgb = new Uint8Array(12),
    alpha = new Uint8Array(8)
  let i = 0
  for (let y = 0; y < height; y += 4)
    for (let x = 0; x < width; x += 4, i += 16) {
      alpha[0] = data[i]
      alpha[1] = data[i + 1]
      // All non-constant blocks are encoded with the high endpoint first.
      for (let j = 0; j < 6; j++) alpha[j + 2] = Math.round(((6 - j) * alpha[0] + (j + 1) * alpha[1]) / 7)
      for (let j = 0; j < 2; j++) {
        const v = data[i + 8 + 2 * j] + 256 * data[i + 9 + 2 * j]
        rgb[j * 3] = Math.round(((v >> 11) * 255) / 31)
        rgb[j * 3 + 1] = Math.round((((v >> 5) & 63) * 255) / 63)
        rgb[j * 3 + 2] = Math.round(((v & 31) * 255) / 31)
      }
      for (let j = 0; j < 3; j++) {
        rgb[j + 6] = Math.round((2 * rgb[j] + rgb[j + 3]) / 3)
        rgb[j + 9] = Math.round((rgb[j] + 2 * rgb[j + 3]) / 3)
      }
      for (let row = 0; row < 4 && y + row < height; row++)
        for (let col = 0; col < 4 && x + col < width; col++) {
          const dest = ((row + y) * width + x + col) * 4
          const src = 3 * ((data[i + 12 + row] >> (2 * col)) & 3)
          for (let j = 0; j < 3; j++) out[dest + j] = rgb[src + j]
          const bit = 3 * (4 * row + col),
            a = i + 2 + (bit >> 3)
          out[dest + 3] = alpha[((data[a] | (data[a + 1] << 8)) >> (bit & 7)) & 7]
        }
    }
  return out
}

export function forestMaterials(renderer, bundle) {
  const { models, diffuse, bump } = bundle
  const shapes = models.map(({ position, normal, uv, index }) => {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(position, 3))
    g.setAttribute('normal', new T.BufferAttribute(normal, 3, true))
    g.setAttribute('uv', new T.BufferAttribute(uv, 2, true))
    g.setIndex(new T.BufferAttribute(index, 1))
    return g
  })
  const texture = (maps, format) => {
    const tex = new T.CompressedTexture(maps, maps[0].width, maps[0].height, format)
    tex.minFilter = T.LinearMipmapLinearFilter
    tex.magFilter = T.LinearFilter
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
    tex.needsUpdate = true
    return tex
  }
  const packed = renderer.extensions.has('WEBGL_compressed_texture_s3tc')
  const color = packed
    ? texture(diffuse, T.RGBA_S3TC_DXT5_Format)
    : new T.DataTexture(unpackFoliage(diffuse[0]), 2048, 2048)
  if (!packed) {
    color.minFilter = T.LinearMipmapLinearFilter
    color.magFilter = T.LinearFilter
    color.generateMipmaps = true
    color.needsUpdate = true
  }
  const normal = renderer.extensions.has('EXT_texture_compression_rgtc')
    ? texture(bump, T.RED_GREEN_RGTC2_Format)
    : null
  return {
    shapes,
    color,
    normal,
    dispose() {
      for (const g of shapes) g.dispose()
      color.dispose()
      normal?.dispose()
    },
  }
}
