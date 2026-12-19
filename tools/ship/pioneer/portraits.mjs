// Render the same physically scaled, paintable assemblies the player sees.
// Chrome reads from the build tree only. No account, traffic or running game.
import { chromium } from 'playwright'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { resolve, extname, sep } from 'node:path'
import assert from 'node:assert/strict'
const [which = '8-213', meshes = 'web/media/hulls', output = meshes, proof] = process.argv.slice(2)
const json = async (file) => JSON.parse(await readFile(file, 'utf8'))
const { hulls } = await json('internal/sim/catalog.json')
const { capsuleHull, capsuleClass } = await import('../../../web/capspec.js')
const { shipModel } = await import('../../../web/shipkeys.js')
if (which === String(capsuleClass)) hulls.push(capsuleHull)
const manifest = await json('web/media/hulls/manifest.json')
const ids = which.split(',').flatMap((s) => {
  const span = s.split('-').map(Number)
  return Array.from({ length: 1 + span.at(-1) - span[0] }, (_, k) => span[0] + k)
})
const web = resolve('web')
for (const i of ids) {
  assert(i >= 8 && i < hulls.length)
  if (!manifest[shipModel(i)] || resolve(meshes) !== resolve('web/media/hulls'))
    manifest[shipModel(i)] = await json(resolve(meshes, shipModel(i) + '.json'))
  manifest[shipModel(i)].length = hulls[i].length
  manifest[shipModel(i)].yard = hulls[i].yard
}
await mkdir(output, { recursive: true })
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-swiftshader'],
})
try {
  for (let offset = 0; offset < ids.length; offset += 12) {
    const list = ids.slice(offset, offset + 12),
      cols = list.length % 3 ? 4 : 3
    const p = await browser.newPage({
      viewport: { width: cols * 536, height: Math.ceil(list.length / cols) * 328 },
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error' || m.text().startsWith('Using ')) errors.push(m.text())
    })
    await p.route('**/*', async (r) => {
      try {
        const u = new URL(r.request().url())
        assert.equal(u.origin, 'http://127.0.0.1:12346')
        const uri = u.pathname
        if (uri === '/studio')
          return r.fulfill({
            contentType: 'text/html',
            body:
              '<!doctype html><meta charset=utf-8><link rel="icon" href="data:,"><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script><style>*{margin:0} body{background:#04080f;display:grid;grid-template-columns:repeat(' +
              cols +
              ',536px);color:#adcadc;font:13px system-ui}div{position:relative;min-width:0;min-height:0;height:328px;background:radial-gradient(ellipse at 64% 10%,#1c3144,#03090f 90%);outline:1px solid #ffffff20}span{position:absolute;bottom:14px;left:24px;letter-spacing:.06em}img{display:block;width:528px;height:304px;margin:auto}</style><body>',
          })
        if (uri === '/galaxy.json')
          return r.fulfill({
            path: resolve('internal/sim/galaxy.json'),
            contentType: 'application/json',
          })
        if (uri === '/media/hulls/manifest.json') return r.fulfill({ json: manifest })
        if (uri === "/media/hulls/214.json") return r.fulfill({ path: resolve(meshes, "214.json"), contentType: "application/json" })
        const match = /^\/media\/hulls\/(\d+\.bin)$/.exec(uri)
        const path = match ? resolve(meshes, match[1]) : resolve(web, '.' + uri)
        assert(match || path.startsWith(web + sep))
        const contentType = {
          '.js': 'text/javascript',
          '.png': 'image/png',
          '.webp': 'image/webp',
          '.bin': 'application/octet-stream',
        }[extname(path)]
        assert(contentType, path)
        await r.fulfill({ path, contentType })
      } catch (e) {
        errors.push(String(e))
        await r.abort()
      }
    })
    await p.goto('http://127.0.0.1:12346/studio')
    const portraits = await p.evaluate(
      async (items) => {
        const { studio } = await import('/inspector.js')
        const canvas = document.createElement('canvas')
        const studioView = studio(canvas, { still: true })
        const shot = document.createElement('canvas')
        shot.width = 528
        shot.height = 304
        const c = shot.getContext('2d', { willReadFrequently: true })
        c.imageSmoothingEnabled = true
        c.imageSmoothingQuality = 'high'
        studioView.resize(1320, 760)
        const images = []
        for (const { id, label } of items) {
          if (!(await studioView.select(id))) throw Error('missing ' + id)
          studioView.dolly(1.22)
          studioView.draw(0, 0.045)
          const raw = document.createElement('canvas')
          raw.width = canvas.width
          raw.height = canvas.height
          const rc = raw.getContext('2d')
          rc.drawImage(canvas, 0, 0)
          const { width: w, height: h } = raw
          const pixels = rc.getImageData(0, 0, w, h).data
          let l = w,
            r = -1,
            t = h,
            b = -1,
            n = 0
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              if (pixels[4 * (x + w * y) + 3] < 192) continue
              l = Math.min(l, x)
              r = Math.max(r, x)
              t = Math.min(t, y)
              b = Math.max(b, y)
              n++
            }
          if (n < 12500 || l < 2 || r >= w - 2 || t < 2 || b >= h - 2)
            throw Error('Clipped ' + [id, n, l, t, r, b])
          const k = Math.min(469 / (r - l), 245 / (b - t))
          c.clearRect(0, 0, 528, 304)
          c.drawImage(raw, 264 - (l + r) * 0.5 * k, 152 - (t + b) * 0.5 * k, w * k, h * k)
          const data = shot.toDataURL('image/webp', 0.956)
          const box = document.createElement('div')
          const image = new Image()
          image.src = data
          await image.decode()
          const tag = document.createElement('span')
          tag.textContent = label
          box.append(image, tag)
          document.body.append(box)
          images.push(data.split(',')[1])
        }
        studioView.release()
        return images
      },
      list.map((i) => ({
        id: shipModel(i),
        label: [hulls[i].code, hulls[i].name, hulls[i].family, hulls[i].length + ' m'].join('　 '),
      })),
    )
    assert.deepEqual(errors, [])
    for (let k = 0; k < list.length; k++) {
      const buf = Buffer.from(portraits[k], 'base64')
      assert(buf.length > 4096)
      await writeFile(resolve(output, shipModel(list[k]) + '.webp'), buf)
    }
    if (proof) await p.screenshot({ path: proof + '-' + list[0] + '.jpg', quality: 97 })
    await p.close()
    console.log('Rendered', list[0], list.at(-1), list.length)
  }
} finally {
  await browser.close()
}
