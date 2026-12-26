import * as T from 'three'

// The exterior and map use separate WebGL contexts, but a decoded surface
// can be shared. Decode from a blob: an HTMLImageElement may perform a
// synchronous WebP conversion even inside createImageBitmap(image).
const pending = new Map()
async function decode(name) {
  const url = 'media/' + name + '.webp'
  if (typeof createImageBitmap === 'function') {
    try {
      const response = await fetch(url)
      if (response.ok) {
        const image = await createImageBitmap(await response.blob(), {
          imageOrientation: 'flipY',
          premultiplyAlpha: 'none',
          colorSpaceConversion: 'none',
        })
        return { image, flipped: true }
      }
    } catch {
      // Some devices only support a subset of the bitmap conversion flags.
    }
  }
  return new Promise((resolve) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve({ image, flipped: false })
    image.onerror = () => resolve(null)
    image.src = url
  })
}

export function skyTexture(name, repeat, ready, missing) {
  let slot = pending.get(name)
  if (!slot) {
    slot = { promise: decode(name), users: 0 }
    pending.set(name, slot)
  }
  slot.users++
  const t = new T.Texture()
  let alive = true
  if (repeat) t.wrapS = T.RepeatWrapping
  t.anisotropy = 4
  slot.promise.then((result) => {
    if (!alive) return
    if (!result) {
      // A later landing can retry even if a different view still owns
      // the placeholder for a failed request.
      if (pending.get(name) === slot) pending.delete(name)
      missing?.()
      return
    }
    t.flipY = !result.flipped
    t.image = result.image
    t.needsUpdate = true
    ready?.(t)
  })
  t.addEventListener('dispose', function disposed() {
    t.removeEventListener('dispose', disposed)
    alive = false
    if (--slot.users === 0) {
      if (pending.get(name) === slot) pending.delete(name)
      // An eviction can happen during a decode, or after the same bitmap has
      // been uploaded into both contexts. Only the last owner closes it.
      slot.promise.then((result) => result?.image.close?.())
    }
  })
  return t
}
