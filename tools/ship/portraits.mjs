// Bake shipyard portraits from the exact in-game models. No screenshot
// dependency on a save file, and no account is created by this tool.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
const npc = process.argv.includes('--npc')
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  headless: true,
  args: ['--enable-gpu', '--use-angle=metal', '--enable-unsafe-swiftshader'],
})
try {
  const p = await browser.newPage({ viewport: { width: npc ? 2300 : 1440, height: npc ? 942 : 846 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().startsWith('Using ')) errors.push(m.text())
  })
  const base = process.env.STARWAKE_URL || 'http://127.0.0.1:8787'
  await p.route('**/portraits.html', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<!doctype html>
  <meta charset=utf-8><script type="importmap">{"imports":{"three":"/vendor/three.module.js"}}</script>
  <style>*{margin:0}body{display:grid;height:100vh;grid-template-rows:repeat(3,minmax(0,1fr));grid-template-columns:repeat(${npc ? 5 : 3},minmax(0,1fr));background:#020508;color:#b4cde4;font:13px sans-serif}
  div{position:relative;min-width:0;min-height:0;background:radial-gradient(ellipse at 71% 24%,#233747,#070f19 80%);outline:1px solid #ffffff15}
  img{display:block;width:100%;height:100%;object-fit:contain}span{position:absolute;left:18px;bottom:14px;letter-spacing:.09em}</style><body>`,
    }),
  )
  await p.goto(base + '/portraits.html')
  const imgs = await p.evaluate(async (npc) => {
    const { studio } = await import('/inspector.js')
    const { hulls: players, npcHulls } = await (await fetch('/catalog.json')).json()
    const hulls = players.slice(0, 8)
    const fleet = [...hulls, ...npcHulls]
    const canvas = document.createElement('canvas')
    const viewer = studio(canvas, { still: true })
    viewer.resize(1056, 608)
    const assets = []
    for (let i = npc ? hulls.length : 0; i < (npc ? fleet.length : hulls.length + 1); i++) {
      const loaded = await viewer.select(i)
      if (!loaded) throw Error('Unable to inspect ship ' + i)
      viewer.draw(0, 0.045)
      const shot = document.createElement('canvas')
      shot.width = 528
      shot.height = 304
      const c = shot.getContext('2d')
      c.imageSmoothingEnabled = true
      c.imageSmoothingQuality = 'high'
      c.drawImage(canvas, 0, 0, 528, 304)
      if (i >= 19) {
        const { width: w, height: h } = shot
        const rgba = c.getImageData(0, 0, w, h).data
        let margin = Infinity
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            if (rgba[4 * (x + w * y) + 3] > 210) margin = Math.min(margin, x, y, w - 1 - x, h - 1 - y)
          }
        if (margin < 10 || !Number.isFinite(margin))
          throw Error('Hull ' + i + ' has a ' + margin + ' px portrait margin')
      }
      const data = shot.toDataURL('image/webp', 0.94)
      const box = document.createElement('div')
      const image = new Image()
      image.src = data
      await image.decode()
      const tag = document.createElement('span')
      tag.textContent = fleet[i].code + '    /   ' + fleet[i].name + '   ' + fleet[i].family
      box.append(image, tag)
      document.body.append(box)
      assets.push(data.split(',')[1])
    }
    if (npc && fleet.length - hulls.length === 14) {
      const end = document.createElement('aside')
      end.style =
        'display:grid;align-content:center;padding:0 12%;color:#7593A6;letter-spacing:.18em;font-size:14px;line-height:3;background:linear-gradient(120deg,#101d27,#060b11)'
      end.innerHTML =
        '<b style="font-size:25px;color:#b4f1e3">星潮　/　舰船识别</b><div>STARWAKE　・　FIELD GUIDE</div><div>14 型　　治安 / 航运 / 探索 / 救援</div>'
      document.body.append(end)
    }
    viewer.release()
    return assets
  }, npc)
  assert.deepEqual(errors, [])
  const dest = 'web/media/hulls'
  await mkdir(dest, { recursive: true })
  for (const [i, b] of imgs.entries()) {
    const buf = Buffer.from(b, 'base64')
    assert(buf.length > 4096)
    const id = i + (npc ? 8 : 0)
    if (!process.env.SW_ONLY_MODEL || process.env.SW_ONLY_MODEL.split(',').includes('ship' + id))
      await writeFile(dest + '/' + id + '.webp', buf)
  }
  await p.screenshot({ path: npc ? 'docs/npc-fleet.png' : 'docs/fleet.png' })
  console.log('Rendered ' + imgs.length + ' vessel portraits')
} finally {
  await browser.close()
}
