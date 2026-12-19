import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { regions } from '../web/galaxy.js'

// Contact sheet from tests/regions.mjs, with the same camera and hull
// across the sixteen capitals. No screenshot is recolored or retouched.
const folder = process.env.SW_TEST_ARTIFACTS
if (!folder || process.env.SW_HULL !== '0')
  throw Error('Run regions.mjs with SW_HULL=0 and a SW_TEST_ARTIFACTS folder first.')
const plates = await Promise.all(
  regions.map(async (r) => {
    const jpg = await readFile(join(folder, 'stars-' + r.capital + '.jpg'))
    return `<figure><img src="data:image/jpeg;base64,${jpg.toString('base64')}"><figcaption><em>${String(1 + r.id).padStart(2, '0')}</em>${r.name}<span>${r.industry}</span></figcaption></figure>`
  }),
)
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
try {
  const p = await browser.newPage({ viewport: { width: 2360, height: 1632 }, deviceScaleFactor: 1 })
  await p.setContent(`<!doctype html><html lang=zh-CN><meta charset=utf-8><style>
*{box-sizing:border-box}
body{margin:0;padding:41px 42px 44px;background:#070d16;color:#e5ecf5;font:21px/1.35 system-ui}
header{display:flex;align-items:baseline;margin:0 0 22px;font-size:36px;letter-spacing:.1em}
header span{letter-spacing:.18em;font-size:19px;color:#8dc4da;margin-left:18px}
small{margin-left:auto;font-size:18px;letter-spacing:.07em;font-weight:400;color:#91a3b9}
main{display:grid;grid-template-columns:repeat(4,1fr);gap:16px 14px}
figure{background:#0d1a29;margin:0;min-width:0}
img{display:block;width:100%}
figcaption{display:flex;gap:15px;align-items:center;padding:11px 16px}
figcaption span{font-size:17px;letter-spacing:.034em;color:#a2b4cb;margin-left:auto}
em{color:#78c3e4;font:16px ui-monospace,monospace}
</style><header>星潮<span>STARWAKE</span><small>星域图鉴　/　16 座首府　·　巡光者级护卫舰</small></header><main>${plates.join('')}</main></html>`)
  await p.screenshot({ path: join(folder, 'skies.jpg'), fullPage: true, quality: 95 })
} finally {
  await browser.close()
}
