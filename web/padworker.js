import { apronWidth, padMarkings } from './padmarkings.js'
self.onmessage = async ({ data }) => {
  try {
    const canvas = new OffscreenCanvas(apronWidth, apronWidth)
    padMarkings(canvas, data)
    // WebGL ignores UNPACK_FLIP_Y_WEBGL for ImageBitmap. Match the
    // CanvasTexture fallback by flipping while the bitmap is created.
    const image = await createImageBitmap(canvas, { imageOrientation: 'flipY', premultiplyAlpha: 'none' })
    self.postMessage({ image }, [image])
  } catch {
    self.postMessage({ image: null })
  }
}
