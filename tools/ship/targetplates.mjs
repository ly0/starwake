// Render the small instruments from the same geometry and materials as the field.
// Run from the project root with node tools/ship/targetplates.mjs.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'

const web = resolve('web')
const target = resolve(web, 'media/tracks')
const host = 'http://instruments.invalid'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-gpu', '--enable-unsafe-swiftshader', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])],
})
try {
  const page = await browser.newPage()
  const issues = []
  page.on('pageerror', (e) => issues.push(e.message))
  page.on('console', (e) => { if (e.type() === 'error') issues.push(e.text()) })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== host) return route.abort()
    if (url.pathname === '/') return route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>',
    })
    const path = resolve(web, '.' + url.pathname)
    assert(path.startsWith(web + sep))
    return route.fulfill({ path })
  })
  await page.goto(host + '/')
  const plates = await page.evaluate(async (nodesOnly) => {
    const T = await import('three')
    const { installation } = await import('/sortieyard.js')
    const { plateStock } = await import('/rolledplate.js')
    if (!(await plateStock().ready).every(Boolean)) throw Error('Missing hull textures')
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    renderer.setSize(288, 288)
    const scene = new T.Scene()
    const light = (x, y, z, tint, power) => {
      const lamp = new T.DirectionalLight(tint, power)
      lamp.position.set(x, y, z)
      scene.add(lamp)
    }
    scene.add(new T.HemisphereLight(0xe4f5ff, 0x819ab6, 2.3))
    light(-2, 4, 2, 0xffefdb, 4.6)
    light(1, 2, -2, 0x98dcff, 6.3)
    light(2, -1, 2, 0x9cbfea, 2.5)
    const camera = new T.OrthographicCamera(-1, 1, 1, -1, .01, 14)
    camera.position.set(0, 0, 6)
    const plates = []
    for (const id of nodesOnly === 'silo' ? [9181] : nodesOnly ? [9180] : [9101, 9102, 9103, 9104, 9105, 9106, 9107, 9108, 9109, 9170, 9180, 9181]) {
      const model = installation(id)
      const cradle = new T.Group()
      cradle.rotation.set(.43, -.6, id === 9170 ? -.30 : .18)
      cradle.add(model)
      scene.add(cradle)
      const bounds = new T.Box3().setFromObject(cradle, true)
      const size = bounds.getSize(new T.Vector3())
      const scale = 1.79 / Math.max(size.x, size.y)
      cradle.scale.setScalar(scale)
      cradle.position.copy(bounds.getCenter(new T.Vector3())).multiplyScalar(-scale)
      renderer.render(scene, camera)
      const tile = document.createElement('canvas')
      tile.width = tile.height = 144
      const ctx = tile.getContext('2d')
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(renderer.domElement, 0, 0, 144, 144)
      const pixels = ctx.getImageData(0, 0, 144, 144).data
      const area = pixels.filter((v, i) => i % 4 === 3 && v > 100).length
      if (area < 300 || area > 19000) throw Error('Invalid exposure for ' + id)
      plates.push([id, tile.toDataURL('image/webp', .95).split(',')[1]])
      scene.remove(cradle)
      model.userData.release()
    }
    renderer.dispose()
    return plates
  }, process.argv.includes('--silo') ? 'silo' : process.argv.includes('--nodes'))
  assert.deepEqual(issues, [])
  await mkdir(target, { recursive: true })
  for (const [id, data] of plates) await writeFile(resolve(target, id + '.webp'), Buffer.from(data, 'base64'))
  console.log('Field identification plates', plates.length)
} finally {
  await browser.close()
}
