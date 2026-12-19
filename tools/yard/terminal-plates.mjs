// Export the same orthographic plates as the game's dock inspector.
// Run at repository root. The destination must be a new directory.
// All Chrome requests are intercepted. Neither port 8791 nor a pilot is used.
import { chromium } from 'playwright'
import { writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { strict as assert } from 'node:assert'
const site = resolve('web')
assert(
  process.argv.length === 4 && process.argv[2] === '--render' && process.argv[3],
  'node tools/yard/terminal-plates.mjs --render <new-directory>',
)
const dir = resolve(process.argv[3])
await mkdir(dir)
const saved = new Set()
const errors = []
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-swiftshader'],
})
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  const url = 'http://quay.invalid/'
  await page.route('**/*', async (r) => {
    if (!r.request().url().startsWith(url)) return r.abort()
    const f = new URL(r.request().url()).pathname
    if (f === '/')
      return r.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<html lang="zh-CN"><meta charset="utf-8"><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><body></body></html>',
      })
    const allowed = new Set(['/catalog.json', '/galaxy.json', '/territory.json'])
    const path = allowed.has(f) ? resolve('internal/sim', '.' + f) : resolve(site, '.' + f)
    assert(path.startsWith(site + '/') || allowed.has(f))
    await r.fulfill({ path }).catch(async (err) => {
      console.error('route', f, err.message.slice(0, 64))
      await r.abort()
    })
  })
  await page.exposeFunction('saveFile', async (name, data) => {
    assert(/^[a-zA-Z0-9-]+\.webp$/.test(name))
    const bytes = Buffer.from(data.split(',')[1], 'base64')
    assert(bytes.length > 1024, name)
    assert(!saved.has(name), name)
    saved.add(name)
    await writeFile(resolve(dir, name), bytes, { flag: 'wx' })
  })
  await page.goto(url)
  await page.evaluate(async () => {
    const T = await import('three')
    const { slipView } = await import('/loftview.js')
    const { shipModel } = await import('/shipkeys.js')
    const { stationFit } = await import('/stationfit.js')
    const { structure } = await import('/dimensions.js')
    const { stationRadii } = await import('/stationgauge.js')
    const { vehicleSpec, capsuleClass } = await import('/capspec.js')
    const { stars, portList } = await import('/galaxy.js')
    const catalog = await (await fetch('/catalog.json')).json()
    const renderer = new T.WebGLRenderer({
      alpha: true,
      preserveDrawingBuffer: true,
      antialias: true,
      logarithmicDepthBuffer: true,
    })
    renderer.outputColorSpace = T.SRGBColorSpace
    renderer.setClearColor(0, 0)
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.autoClear = false
    const view = slipView(renderer, { self: { class: 0 }, brief: { career: {} } }, { id: -1 })
    const axis = (name) => saveFile(name + '.webp', renderer.domElement.toDataURL('image/webp', 0.952))
    const draw = (p, w, h, k, yaw, pitch) => {
      view.resize(w, h)
      view.draw([p], { k, lanes: [{ tx: 0, ty: 0, top: 0, base: h }] }, yaw, pitch, 0, 1.75)
    }
    window.total = capsuleClass + 1
    window.make = async (i) => {
      const key = 'v' + i
      const h = vehicleSpec(catalog, i),
        { length } = h
      const ship = { code: key, index: shipModel(i), span: length / 1000 }
      const fit = stationFit(h, i)
      if (!(await view.select([ship]))) throw Error('hull not loaded ' + i)
      const w = i >= 144 || i === 0 ? 1152 : 664
      const side = (fit.span / 1000) * 1.068
      draw(ship, w, w, w / side, 0, 0)
      await axis(key)
      draw(ship, w, w, w / side, Math.PI / 2, 0)
      await axis(key + '-nose')
      return h.code
    }
    const sites = []
    for (const star of [stars[1], ...stars]) {
      for (const way of portList(star.id)) {
        const candidate = structure(star.id, way, catalog)
        if (candidate.gate) continue
        sites[candidate.style] ??= candidate
      }
      if (sites.filter(Boolean).length === stationRadii.length) break
    }
    window.showSites = async () => {
      for (const s of sites) {
        const row = { code: 'p' + s.style, site: s }
        if (!(await view.select([row], true))) throw Error('no site')
        const width = s.style === 5 ? 2240 : 1280
        const side = ((2 * stationRadii[s.style]) / 1000) * 1.04
        draw(row, width, width, width / side, 0.09 - s.yaw, 0.315)
        await axis(row.code)
        const ship = { index: 0, span: 0.164, code: 'seed' }
        if (!(await view.select([row, ship], true))) throw Error('no bore')
        for (const axial of [false, true]) {
          const w = s.style === 5 ? 1664 : 832
          view.resize(w, w)
          view.section(
            { port: row, ship },
            { cx: axial ? w / 2 : w * 0.09, cy: w * 0.5, k: w / 10, x: -950, width: w, height: w, axial },
            1.75,
          )
          await axis(row.code + (axial ? '-face' : '-cut'))
        }
      }
      return sites.length
    }
    window.finish = () => {
      view.dispose()
      renderer.dispose()
    }
  })
  const count = await page.evaluate(() => window.showSites())
  const total = await page.evaluate(() => window.total)
  for (let i = 0; i < total; i++) {
    const code = await page.evaluate((i) => window.make(i), i)
    if (i % 20 === 0) console.log('Export', i, code)
  }
  await page.evaluate(() => window.finish())
  assert.deepEqual(errors, [])
  assert.equal(saved.size, count * 3 + total * 2)
  console.log('Exported', count, 'stations and', total, 'vessels in', saved.size, 'views')
} finally {
  await browser.close()
}
