// Indirect light stays in the frame of the casting. The hardware can
// turn and the work lights can change without rebaking the sky channel.
import * as T from 'three'
import { modelRequest } from './modelrequest.js'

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

export function lightwell(mat) {
  const map = new T.Texture()
  map.name = 'Bearing / sky and three lamp circuits'
  map.flipY = false
  let closed = false
  const uniforms = { swPool: { value: map }, swLit: { value: 0 } }
  mat.addEventListener('dispose', () => {
    closed = true
    map.image?.close()
    map.dispose()
  })
  function attach(geometry, revision) {
    const count = geometry.getAttribute('position').count
    const uv = new T.BufferAttribute(new Uint16Array(count * 2), 2, true)
    geometry.setAttribute('lightUV', uv)
    mat.userData.lightwell = modelRequest(new URL('./media/pinlight.bin', import.meta.url), async (r) =>
      readLightwell(await r.arrayBuffer(), count, revision),
    ).then(({ image, coords }) => {
      if (closed) {
        image.close()
        return false
      }
      uv.array.set(coords)
      uv.needsUpdate = true
      map.image = image
      map.needsUpdate = true
      uniforms.swLit.value = 1
      return true
    }).catch(() => false)
  }
  return { uniforms, attach }
}
