// Rebuild the orthographic radar plates from the game's own 3D assets.
// This renderer never loads the client or connects to the game server.
import { modelCount } from '../../web/shipkeys.js'
import { chromium } from 'playwright'
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { resolve, extname } from 'node:path'
import { strict as assert } from 'node:assert'
const portraits = process.argv.includes('--berths')
const assets = portraits ? 'web/media/wharves' : 'web/media/plan'
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  headless: true,
  args: [
    '--enable-gpu',
    '--enable-unsafe-swiftshader',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
  ],
})
try {
  const p = await browser.newPage({ viewport: { width: 1344, height: 1152 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().startsWith('Using ')) errors.push(m.text())
  })
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url())
    if (u.host !== 'model.invalid') return r.abort()
    if (u.pathname === '/')
      return r.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta charset=utf-8><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><style>*{margin:0}body{display:grid;background:#0a1522;color:#c2dce7;grid-template-columns:repeat(6,minmax(0,1fr));font:13px sans-serif}div{position:relative;outline:1px solid #ffffff22}img{width:223px;height:220px;object-fit:contain}span{position:absolute;left:9px;bottom:5px}</style><body>',
      })
    const f = resolve('web', u.pathname.slice(1))
    if (!f.startsWith(resolve('web') + '/')) return r.abort()
    try {
      const body = await readFile(f)
      return r.fulfill({
        contentType:
          { '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' }[extname(f)] ||
          'application/octet-stream',
        body,
      })
    } catch (e) {
      errors.push(e.message)
      return r.abort()
    }
  })
  await p.goto('http://model.invalid/')
  const catalog = JSON.parse(await readFile('internal/sim/catalog.json'))
  const wanted = process.env.SW_ONLY_MODEL?.split(',').filter(Boolean) || []
  const readings = await p.evaluate(
    async ({ count, wanted, portraits }) => {
      const include = (key) => (!portraits || key.startsWith('port')) && (!wanted.length || wanted.includes(key))
      const T = await import('three')
      const { createStation, createGate } = await import('/architecture.js')
      const { stationDesignCount } = await import('/harbours.js')
      const { plateWidth } = await import('/proportions.js')
      const { hull } = await import('/hulls.js')
      const { landmark, preloadLandmark } = await import('/landmarks.js')
      const renderer = new T.WebGLRenderer({
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      })
      renderer.setClearColor(0, 0)
      renderer.setPixelRatio(1)
      const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 90)
      camera.position.set(0, 14, 0)
      camera.up.set(0, 0, -1)
      if (portraits) {
        camera.position.set(5.2, 9, 8.5)
        camera.up.set(0, 1, 0)
      }
      camera.lookAt(0, 0, 0)
      const scene = new T.Scene()
      scene.add(new T.HemisphereLight(0xcddcf2, 0x506583, 1.2))
      const lamp = (colour, power, x, y, z) => {
        const l = new T.DirectionalLight(colour, power)
        l.position.set(x, y, z)
        scene.add(l)
      }
      lamp(0xffe4c2, 3.3, 2, 2, -3)
      lamp(0x83ccff, 2.5, -3, 1, 1)
      if (portraits) {
        lamp(0xc7e4ff, 3, 2, 3, 3)
        lamp(0xffc888, 4, -1, -1, -1)
      }
      const files = []
      const bake = async (key, model, size, diameter) => {
        const m = model.userData
        await m.detail
        await m.inspect?.()
        await Promise.resolve()
        m.animate?.(3.57, 0.02)
        if (key.startsWith('ship'))
          model.traverse((o) => {
            if (o.isPoints || o.isSprite || o.material?.uniforms?.power) o.visible = false
          })
        scene.add(model)
        if (portraits) size = 192
        renderer.setSize(size * (portraits ? 5 : 2), size * (portraits ? 5 : 2))
        camera.top = camera.right = diameter / 2
        camera.left = camera.bottom = -diameter / 2
        camera.updateProjectionMatrix()
        renderer.render(scene, camera)
        const frame = document.createElement('canvas')
        frame.width = frame.height = size
        const ctx = frame.getContext('2d')
        ctx.imageSmoothingEnabled = true
        ctx.imageSmoothingQuality = 'high'
        if (portraits) {
          // Keep the station's actual oblique silhouette. An auto crop is for
          // icons only. The overhead plan and comparisons retain their scale.
          const w = renderer.domElement.width
          const rgba = new Uint8Array(w * w * 4)
          const gl = renderer.getContext()
          gl.readPixels(0, 0, w, w, gl.RGBA, gl.UNSIGNED_BYTE, rgba)
          let x0 = w, y0 = w, x1 = 0, y1 = 0
          for (let j = 0; j < w * w; j++) {
            if (rgba[j * 4 + 3] < 48) continue
            const x = j % w, y = w - 1 - Math.floor(j / w)
            x0 = Math.min(x0, x); x1 = Math.max(x1, x)
            y0 = Math.min(y0, y); y1 = Math.max(y1, y)
          }
          if (!x0 || !y0 || x1 >= w - 1 || y1 >= w - 1) throw Error('projection clipped ' + key)
          const extent = 1.10 * Math.max(x1 - x0 + 1, y1 - y0 + 1)
          ctx.drawImage(renderer.domElement, (x1+x0+1-extent)/2, (y1+y0+1-extent)/2,
            extent, extent, 0, 0, size, size)
        } else ctx.drawImage(renderer.domElement, 0, 0, size, size)
        const pixels = ctx.getImageData(0, 0, size, size).data
        let edge = 0,
          filled = 0
        for (let i = 3; i < pixels.length; i += 4) {
          if (pixels[i] < 100) continue
          const x = (i >> 2) % size,
            y = Math.floor((i >> 2) / size)
          if (x < 1 || y < 1 || x === size - 1 || y === size - 1) edge++
          filled++
        }
        const b = frame.toDataURL('image/webp', 0.96)
        files.push({ key, data: b.split(',')[1], filled, edge })
        const panel = document.createElement('div'),
          img = new Image(),
          name = document.createElement('span')
        img.src = b
        await img.decode()
        name.innerText = key
        panel.append(img, name)
        document.body.append(panel)
        scene.remove(model)
        m.release?.()
      }
      for (let i = 0; i < stationDesignCount; i++)
        if (include('port' + i)) await bake('port' + i, createStation(i), 1152, plateWidth('port', i))
      for (let i = 0; i < 3; i++)
        if (include('gate' + i)) await bake('gate' + i, createGate(i), 896, plateWidth('gate', i))
      for (let i = 1; i <= 5; i++) {
        if (!include('site' + i)) continue
        await preloadLandmark(i)
        await bake('site' + i, landmark(i), i === 1 ? 1792 : 896, plateWidth('site', i))
      }
      for (let i = 0; i < count; i++)
        if (include('ship' + i)) await bake('ship' + i, hull(i, true), 512, plateWidth('ship', i))
      renderer.dispose()
      return files
    },
    { count: modelCount(catalog), wanted, portraits },
  )
  if (wanted.length) assert.deepEqual(new Set(wanted), new Set(readings.map((v) => v.key)))
  await mkdir(assets, { recursive: true })
  await p.screenshot({
    path: (process.env.SW_TEST_ARTIFACTS || 'docs') + (portraits ? '/wharves.jpg' : '/projections.jpg'),
    fullPage: true,
    quality: 91,
  })
  assert.deepEqual(errors, [])
  console.log(
    'profiles',
    readings.length,
    'overhang',
    readings.filter((r) => r.edge).map(({ key, edge }) => [key, edge]),
  )
  for (const { key, filled, data } of readings) {
    assert.ok(filled > 800, key)
    assert.equal(readings.find((r) => r.key === key).edge, 0, key)
    const picture = Buffer.from(data, 'base64')
    assert.ok(picture.length > 1024, key)
    if (
      (!process.env.SW_ONLY_PORTS || key.startsWith('port')) &&
      (!process.env.SW_ONLY_GATES || key.startsWith('gate')) &&
      (!process.env.SW_ONLY_SHIPS || key.startsWith('ship')) &&
      (!process.env.SW_ONLY_MODEL || process.env.SW_ONLY_MODEL.split(',').includes(key))
    )
      await writeFile(assets + '/' + key + '.webp', picture)
  }
} finally {
  await browser.close()
}
