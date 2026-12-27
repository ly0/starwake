// Both landscapes use the last quadrant of the bark atlas for broad
// leaves. A strip of opaque bark here shows up as straight sides and
// diagonals across the folded branches, especially through the long lens.
import assert from 'node:assert/strict'
import { game } from './harness.mjs'

await game(
  async (pilot, errors) => {
    const { p } = await pilot(960, 600, 0)
    const results = await p.evaluate(leafMips)
    assert.deepEqual(errors, [])
    assert.equal(results.length, 8)
    for (const row of results) {
      const { size, pad, dirty, alive, missingBark, rim } = row
      assert.equal(rim, size ** 2 - (size - 2 * pad) ** 2)
      assert.equal(dirty, 0, JSON.stringify(row))
      assert.equal(missingBark, 0, JSON.stringify(row))
      assert.ok(alive > size * size * 0.15 && alive < size * size * 0.62, JSON.stringify(row))
    }
    console.log('Broadleaf atlas', results)
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function leafMips() {
  const { treeBark } = await import('./evergreen.js')
  const gl = document.createElement('canvas').getContext('webgl2')
  if (!gl) throw Error('WebGL 2 unavailable')
  const results = []
  const target = gl.createFramebuffer()
  const surface = gl.createTexture()
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  gl.bindTexture(gl.TEXTURE_2D, surface)
  try {
    for (const coastal of [false, true]) {
      const map = treeBark(coastal)
      try {
        if (map.image.width !== 1536 || map.image.height !== 1536)
          throw Error('Unexpected foliage atlas size')
        // Read in canvas order. Generate the smaller levels on the GPU
        // to catch a partially covered texel surviving minification.
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, map.image)
        gl.generateMipmap(gl.TEXTURE_2D)
        for (let level = 0; level <= 3; level++) {
          const size = 768 >> level
          const pad = 12 >> level
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, surface, level)
          if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
            throw Error('Incomplete leaf mip')
          const buf = new Uint8Array(2 * size * size * 4)
          gl.readPixels(0, size, 2 * size, size, gl.RGBA, gl.UNSIGNED_BYTE, buf)
          if (gl.getError() !== gl.NO_ERROR) throw Error('Foliage readback failed')
          let rim = 0,
            dirty = 0,
            alive = 0,
            missingBark = 0
          for (let y = 0; y < size; y++)
            for (let x = 0; x < size; x++) {
              const k = 4 * (y * 2 * size + x) + 3
              if (buf[k] !== 255) missingBark++
              const alpha = buf[k + 4 * size]
              if (Math.min(x, y, size - 1 - x, size - 1 - y) < pad) {
                rim++
                if (alpha !== 0) dirty++
              }
              if (alpha > 127) alive++
            }
          results.push({ coastal, level, size, pad, rim, dirty, alive, missingBark })
        }
      } finally {
        map.dispose()
      }
    }
  } finally {
    gl.deleteFramebuffer(target)
    gl.deleteTexture(surface)
  }
  return results
}
