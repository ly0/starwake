// Indirect light stays in the frame of the casting. The hardware can
// turn and the work lights can change without rebaking the sky channel.
import * as T from 'three'
import { modelRequest } from './modelrequest.js'
import { unpackCastings } from './castingstock.js'

export async function readLightwell(buffer, count, revision) {
  const view = new DataView(buffer)
  const n = (i) => view.getUint32(i, true)
  const start = 20 + count * 4
  if (
    view.byteLength <= start + 24 || n(0) !== 0x574c5753 || n(4) !== 1 ||
    n(8) !== revision || n(12) !== count || n(16) !== 2048 ||
    n(start) !== 0x46464952 || n(start + 4) + 8 !== view.byteLength - start ||
    n(start + 8) !== 0x50424557
  )
    throw Error('Light map does not fit casting')
  // The first texel is the first row in the file. None of these four
  // measurements is a colour or a transparency mask.
  const image = await createImageBitmap(new Blob([new Uint8Array(buffer, start)], { type: 'image/webp' }), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
    imageOrientation: 'none',
  })
  if (image.width !== n(16) || image.height !== n(16)) {
    image.close()
    throw Error('Invalid light map size')
  }
  return { image, coords: new Uint16Array(buffer, 20, 2 * count) }
}

export function readFittings(data, revision, key) {
  const v = new DataView(data)
  const n = (i) => v.getUint32(i, true)
  if (data.byteLength < 60 || n(0) !== 0x54465753 || n(4) !== 1 || n(8) !== revision)
    throw Error('Unmatched inspection gear')
  const end = 16 + n(12)
  if (end < 60 || end >= data.byteLength) throw Error('Invalid inspection gear')
  const part = unpackCastings(data.slice(16, end), { [key]: 1 }).get(key)
  const count = part.pos.length / 3
  if (end + count * 4 !== data.byteLength) throw Error('Missing fitting light')
  for (let i = 0; i < part.code.length; i += 2) part.code[i] += 8
  return { ...part, light: new Uint8Array(data, end) }
}

export function lightwell(mat, source = new URL('./media/pinlight.bin', import.meta.url)) {
  const map = new T.Texture()
  map.name = 'Sky and three local lamp circuits'
  map.flipY = false
  let closed = false
  const uniforms = { swPool: { value: map }, swLit: { value: 0 } }
  mat.addEventListener('dispose', () => {
    closed = true
    map.image?.close()
    map.dispose()
  })
  // A multi-draw can place non-receivers (moving vanes, distant hulls)
  // after the single lit casting. Leave their coordinates at zero.
  function attach(geometry, revision, prefix) {
    const targets = Array.isArray(geometry) ? geometry : [geometry]
    let count = 0
    const receivers = targets.map((part) => {
      const length = part.getAttribute('position').count
      const offset = count * 2
      const lit = prefix ?? length
      if (prefix != null && (targets.length !== 1 || !Number.isInteger(lit) || lit < 1 || lit > length)) throw Error('Invalid light receivers')
      count += lit
      const uv = new T.BufferAttribute(new Uint16Array(length * 2), 2, true)
      part.setAttribute('lightUV', uv)
      return { uv, offset, lit }
    })
    mat.userData.lightwell = modelRequest(source, async (r) =>
      readLightwell(await r.arrayBuffer(), count, revision),
    ).then(({ image, coords }) => {
      if (closed) {
        image.close()
        return false
      }
      for (const { uv, offset, lit } of receivers) {
        uv.array.set(coords.subarray(offset, offset + lit * 2))
        uv.needsUpdate = true
      }
      map.image = image
      map.needsUpdate = true
      uniforms.swLit.value = 1
      return true
    }).catch(() => false)
    return mat.userData.lightwell
  }
  return { uniforms, attach }
}
