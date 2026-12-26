import assert from 'node:assert/strict'
import { game } from './harness.mjs'
import { chartworld } from './chartworld.mjs'

const { chart } = await chartworld('cameraProof')
await game(
  async (pilot, errors) => {
    const { p } = await pilot(1080, 720, 0)
    // Isolate the image pool from the main pilot's active sky.
    const page = await p.context().browser().newPage()
    page.on('pageerror', (e) => errors.push(e.message))
    const url = new URL('/map-check.html', p.url()).href
    await page.route(url, (r) =>
      r.fulfill({
        contentType: 'text/html',
        body: '<script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>',
      }),
    )
    await page.goto(url)
    const report = await page.evaluate(compare, chart)
    console.log(report)
    assert.equal(report.maps, 27)
    assert.ok(report.shared > 0 && report.levels > 260 && report.pixels > 40000000)
    assert.equal(report.different, 0)
    assert.equal(report.remaining, 0)
    // Both the bitmap and HTML decoders encounter a broken image.
    const broken = '**/media/winterfire.webp'
    await page.route(broken, (r) => r.fulfill({ contentType: 'image/webp', body: 'incomplete' }))
    assert.equal(await page.evaluate(failure), true)
    await page.unroute(broken)
    assert.equal(await page.evaluate(retry), true)
    for (const mode of ['unavailable', 'rejected']) {
      assert.equal(await page.evaluate(fallback, mode), true)
    }
    await page.close()
    assert.deepEqual(errors, [])
    console.log('PASS flight maps, mip levels, shared owners, retry and HTML fallback')
  },
  { states: [{ Sector: 1, X: 1, Y: 0, Z: 0 }], serverBinary: process.env.SW_SYSTEM_SERVER },
)

async function compare(chart) {
  const T = await import('three')
  const { Crust } = await import('./crust.js')
  const { groundPictures } = await import('./lowerair.js')
  const { scenery, worlds } = await import('./regions.js')
  const { skyTexture } = await import('./skytexture.js')
  const renderer = new T.WebGLRenderer()
  const gl = renderer.getContext()
  const maps = new Set()
  let levels = 0,
    pixels = 0,
    different = 0,
    shared = 0
  const load = (name) => new Promise((ok, no) => skyTexture(name, false, ok, no))
  function read(texture, width, height, level) {
    const prev = gl.getParameter(gl.FRAMEBUFFER_BINDING)
    const f = gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER, f)
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      renderer.properties.get(texture).__webglTexture,
      level,
    )
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
      throw Error('Incomplete texture')
    const bytes = new Uint8Array(width * height * 4)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes)
    gl.bindFramebuffer(gl.FRAMEBUFFER, prev)
    gl.deleteFramebuffer(f)
    return bytes
  }
  async function check(name, t) {
    if (!t || t.flipY || !(t.image instanceof ImageBitmap)) throw Error('Expected bitmap for ' + name)
    if (t.wrapS !== T.RepeatWrapping || t.wrapT !== T.RepeatWrapping || t.anisotropy !== 4)
      throw Error('Sampler ' + name)
    if (maps.has(name)) return
    maps.add(name)
    const original = await new T.TextureLoader().loadAsync('/media/' + name + '.webp')
    await original.image.decode()
    original.wrapS = original.wrapT = T.RepeatWrapping
    original.anisotropy = 4
    renderer.initTexture(original)
    renderer.initTexture(t)
    const { width: w, height: h } = original.image
    if (t.image.width !== w || t.image.height !== h) throw Error('Extent ' + name)
    for (let l = 0; l <= Math.floor(Math.log2(Math.max(w, h))); l++) {
      const args = [Math.max(1, w >> l), Math.max(1, h >> l), l]
      const a = read(original, ...args),
        b = read(t, ...args)
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) different++
      levels++
      pixels += a.length / 4
    }
    original.dispose()
  }
  const flight = await groundPictures(new Crust(chart))
  for (const name of flight.family.pictures) {
    const view = await load(name)
    const t = flight.picture(name)
    if (t === view || t.image !== view.image || view.wrapS !== T.ClampToEdgeWrapping)
      throw Error('Shared sampler')
    view.dispose()
    await Promise.resolve()
    await check(name, t)
    shared++
  }
  flight.dispose()
  for (let sector = 0; sector < scenery.length; sector++) {
    const terrain = sector % worlds.length
    const kin = { terrain: (terrain + 1) % worlds.length }
    const name = scenery[sector].sky
    const [view, assets] = await Promise.all([
      load(name),
      groundPictures({ chart: { sector }, terrain, seed: sector }, kin),
    ])
    if (assets.sky.image !== view.image || assets.sky === view) throw Error('Sky ownership')
    for (const key of [
      name,
      worlds[terrain].map,
      worlds[kin.terrain].map,
      'meridian',
      'skychart',
      'intertide',
    ])
      await check(key, assets.picture(key))
    assets.dispose()
    await Promise.resolve()
    if (!view.image.width || assets.moon.image.width || assets.ground.image.width)
      throw Error('Wrong lifetime')
    view.dispose()
    await Promise.resolve()
    if (view.image.width) throw Error('Leaked bitmap')
  }
  if (gl.getError() !== gl.NO_ERROR) throw Error('Texture readback')
  const remaining = renderer.info.memory.textures
  renderer.dispose()
  return { maps: maps.size, levels, pixels, different, shared, remaining }
}

async function failure() {
  const { groundPictures } = await import('./lowerair.js')
  const { skyTexture } = await import('./skytexture.js')
  window.failedView = skyTexture('winterfire', true)
  const peer = await new Promise((resolve) => skyTexture('meridian', true, resolve))
  try {
    await groundPictures({ chart: { sector: 11 }, terrain: 3, seed: 9 })
    return false
  } catch (e) {
    peer.dispose()
    await Promise.resolve()
    return e.message.includes('winterfire') && !peer.image.width
  }
}

async function retry() {
  const { groundPictures } = await import('./lowerair.js')
  const { skyTexture } = await import('./skytexture.js')
  const a = await groundPictures({ chart: { sector: 11 }, terrain: 3, seed: 9 })
  window.failedView.dispose()
  const view = await new Promise((resolve) => skyTexture('winterfire', true, resolve))
  const same = view.image === a.sky.image
  a.dispose()
  view.dispose()
  await Promise.resolve()
  return same && !view.image.width
}

async function fallback(mode) {
  const { groundPictures } = await import('./lowerair.js')
  const original = window.createImageBitmap
  window.createImageBitmap =
    mode === 'unavailable' ? undefined : () => Promise.reject(Error('No bitmap decoder'))
  try {
    const a = await groundPictures({ chart: { sector: 4 }, terrain: 2, seed: 41 })
    const ready = [a.sky, a.ground, a.meridian].every(
      (t) => t.flipY && t.image instanceof HTMLImageElement && t.image.naturalWidth,
    )
    a.dispose()
    return ready
  } finally {
    window.createImageBitmap = original
  }
}
