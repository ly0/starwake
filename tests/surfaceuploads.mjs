// Compare actual texels in two different WebGL contexts. The bitmap path
// and classic HTML path must agree in orientation and surface colour.
import { game } from './harness.mjs'
import assert from 'node:assert/strict'
await game(async (pilot, errors) => {
  const { p } = await pilot(1220, 760)
  const result = await p.evaluate(async () => {
    const { skyTexture } = await import('/skytexture.js')
    const { worlds } = await import('/regions.js')
    const make = () => document.createElement('canvas').getContext('webgl2')
    const contexts = [make(), make()]
    function read(gl, image, flipY) {
      const tex = gl.createTexture(),
        fb = gl.createFramebuffer()
      gl.bindTexture(gl.TEXTURE_2D, tex)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipY)
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image)
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
        throw Error('Missing texture')
      const out = new Uint8Array(4 * image.width * image.height)
      gl.readPixels(0, 0, image.width, image.height, gl.RGBA, gl.UNSIGNED_BYTE, out)
      gl.deleteFramebuffer(fb)
      gl.deleteTexture(tex)
      if (gl.getError() !== gl.NO_ERROR) throw Error('Texel transfer')
      return out
    }
    const load = (name) => new Promise((ok) => skyTexture(name, true, ok))
    const rows = []
    for (const name of [...worlds.map((w) => w.map), 'helium', 'meridian', 'vela']) {
      const img = new Image()
      img.src = 'media/' + name + '.webp'
      const pending = load(name)
      const second = load(name)
      const [a, b] = await Promise.all([pending, second, img.decode()])
      if (a === b || a.image !== b.image || a.flipY !== b.flipY) throw Error('No sharing')
      const reference = read(contexts[0], img, true)
      a.dispose()
      await Promise.resolve()
      if (!b.image?.width) throw Error('Released an image still in use')
      const candidate = read(contexts[1], b.image, b.flipY)
      if (candidate.length !== reference.length) throw Error('Size changed')
      let max = 0,
        diff = 0,
        count = 0
      for (let i = 0; i < candidate.length; i++) {
        const gap = Math.abs(reference[i] - candidate[i])
        if (gap > max) max = gap
        if (gap) count++
        diff += gap
      }
      rows.push({
        name,
        n: candidate.length,
        bitmap: !b.flipY,
        max,
        avg: diff / candidate.length,
        count,
      })
      b.dispose()
    }
    // Disposing before the decode completes should not call ready.
    let revived = false
    const temp = skyTexture('winterfire', false, () => {
      revived = true
    })
    temp.dispose()
    const fallback = window.createImageBitmap
    window.createImageBitmap = undefined
    try {
      const t = await load('goldrush')
      if (!t.flipY || !t.image?.naturalWidth) throw Error('Fallback failed')
      t.dispose()
    } finally {
      window.createImageBitmap = fallback
    }
    return { rows, revived }
  })
  console.log(result)
  assert.deepEqual(errors, [])
  assert.equal(result.revived, false)
  for (const r of result.rows) {
    assert.ok(r.bitmap && r.max <= 2 && r.avg < 0.25, JSON.stringify(r))
  }
  console.log('PASS two renderers share a decoded image across independent texture lifetimes')
})
