// A cached shape can reappear at another address. Check the name on
// the actual inlay texture, its placement and lifetime in a WebGL render.
import assert from 'node:assert/strict'
import { resolve, sep } from 'node:path'
import { chromium } from 'playwright'

const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-gpu',
    '--enable-unsafe-swiftshader',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []),
  ],
})
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300))
  })
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url())
    if (u.origin !== 'http://yard.invalid') return route.abort()
    if (u.pathname === '/')
      return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta charset=utf-8><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><body></body>',
      })
    const dir = resolve(
      ['/catalog.json', '/galaxy.json', '/territory.json'].includes(u.pathname) ? 'internal/sim' : 'web',
    )
    const path = resolve(dir, '.' + u.pathname)
    assert(path.startsWith(dir + sep))
    return route.fulfill({ path })
  })
  await page.goto('http://yard.invalid/')
  const result = await page.evaluate(async () => {
    const T = await import('three')
    const { slipView } = await import('/loftview.js')
    const { stars, portList } = await import('/galaxy.js')
    const { stationRadii } = await import('/stationgauge.js')
    const { structure, structureType } = await import('/dimensions.js')
    const catalog = await (await fetch('/catalog.json')).json()
    const sites = new Map()
    for (const star of stars) {
      for (const way of portList(star.id)) {
        const t = structureType(star.id, way, catalog)
        if (!t || t.gate || sites.has(t.style)) continue
        sites.set(t.style, structure(star.id, way, catalog))
      }
      if (sites.size === stationRadii.length) break
    }
    const renderer = new T.WebGLRenderer({
      alpha: true,
      preserveDrawingBuffer: true,
      logarithmicDepthBuffer: true,
    })
    const view = slipView(renderer, { self: { class: 0 }, brief: { career: {} } }, { id: -1 })
    const realDraw = renderer.render.bind(renderer)
    let received,
      released = 0,
      faces = 0
    renderer.render = (scene, cam) => {
      scene.traverse((o) => {
        if (!o.userData.postName) return
        const lamps = o.children[0].children.find((m) => m.material?.map?.isCanvasTexture)
        const map = lamps.material.map
        received = { model: o, map, uv: lamps.geometry.attributes.uv }
      })
      return realDraw(scene, cam)
    }
    const w = 188
    view.resize(w, w)
    const lanes = [{ tx: 0, ty: 0, top: 0, base: w }]
    for (const [style, site] of sites) {
      function expect(value, label) {
        if (!value) throw Error('Station ' + style + ' ' + label)
      }
      async function show(s) {
        const rows = [{ code: 'p' + style, site: s }]
        expect(await view.select(rows, true), 'baked surface')
        received = null
        view.draw(
          rows,
          { k: w / (2.08 * stationRadii[style] * 0.001), lanes },
          0.38 - s.yaw,
          0.32,
          0,
          1.75,
        )
        expect(received, 'missing inlay')
        const { map, model, uv } = received
        expect(Math.abs(model.rotation.y - s.yaw) < 1e-6, 'stale bearing')
        expect(map.name === s.title.split(' · ').at(-1).trim(), 'wrong name')
        const ctx = map.image.getContext('2d')
        expect(
          ctx.getImageData(0, 0, 1, 1).data.every((k) => k === 255),
          'lights tinted by the board',
        )
        return {
          map,
          model,
          uv,
          pixels: ctx.getImageData(0, 0, map.image.width, map.image.height).data,
          revision: map.version,
        }
      }
      const first = await show(site)
      const { map, model, uv } = first
      map.addEventListener('dispose', () => released++)
      let boards = 0
      for (let i = 0; i < uv.count; i += 4) {
        if (!uv.getX(i)) continue
        expect(
          uv.getX(i) > 0.047 &&
            uv.getX(i) < uv.getX(i + 1) &&
            uv.getX(i + 1) < 1 &&
            uv.getY(i) < uv.getY(i + 2),
          'atlas',
        )
        boards++
      }
      expect(boards > 0 && boards * 4 < uv.count, 'invalid board count')
      faces += boards
      const next = { ...site, title: '新址 · 松间天文台', yaw: site.yaw + 0.41 }
      const second = await show(next)
      expect(map === second.map && model === second.model, 'unnecessary replacement')
      // GPU and software canvas rasterisation can round glyph edges differently.
      const diff = (frame) => {
        let n = 0
        for (let i = 0; i < frame.pixels.length; i += 4)
          if (Math.abs(first.pixels[i] - frame.pixels[i]) > 48) n++
        return n
      }
      expect(diff(second) > 1500 && first.revision < second.revision, 'stale texture')
      expect((await show(next)).revision === second.revision, 'unchanged texture was uploaded again')
      const drift = diff(await show(site))
      expect(drift < 350, 'old paint was retained ' + drift + ' pixels')
    }
    view.dispose()
    renderer.dispose()
    return { designs: sites.size, faces, released }
  })
  assert.deepEqual(errors, [])
  assert.equal(result.designs, 25)
  assert.equal(result.released, result.designs)
  console.log('PASS station bearings, sign surfaces and texture disposal', result)
} finally {
  await browser.close()
}
