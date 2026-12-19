import { strict as assert } from 'node:assert'
import { execFileSync } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const artifact = process.env.SW_TEST_ARTIFACTS
if (artifact) await mkdir(artifact, { recursive: true })
const game = JSON.parse(
  execFileSync(process.execPath, ['tools/distances.mjs', '--series'], {
    maxBuffer: 32 * 1024 ** 2,
  }),
)
const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
)
try {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('request', (r) => {
    if (!r.url().startsWith('file:')) errors.push(r.url())
  })
  const source = new URL('../docs/distances.html', import.meta.url).href
  await page.goto(source)
  const { metrics, limits } = await page.locator('#study').evaluate((el) => JSON.parse(el.textContent))
  assert.equal(Object.keys(metrics).length, 33)
  assert.equal(metrics['station to nearest gate AU'][0].below[2], 1542)
  assert.equal(metrics['station gate pairs AU'][0].n, 15185)
  assert.equal(metrics['station gate pairs AU'][1].n, 42990)
  for (const [metric, counts] of Object.entries({
    'gate internal to planet km': [11408, 9594],
    'gate regional to planet km': [1830, 1370],
    'gate external to planet km': [740, 124],
    'gate internal to station AU': [3764, 9594],
    'gate regional to station AU': [724, 1370],
    'gate external to station AU': [326, 124],
    'station shared planet km': [102, 172],
    'station shared moon km': [171, 280],
    'station pairs AU': [10629, 22728],
    'station to nearest station AU': [4481, 15206],
  }))
    assert.deepEqual(
      metrics[metric].map((x) => x.n),
      counts,
    )
  for (const [kind, expected] of Object.entries({
    internal: [11319, 8210],
    regional: [24, 4],
    external: [11, 0],
  })) {
    assert.deepEqual(
      metrics['gate ' + kind + ' to planet km'].map((r) => r.below[limits.km.indexOf(1000000)]),
      expected,
    )
  }
  for (const [metric, [eve, local]] of Object.entries(metrics)) {
    const values = game[metric]
    assert.equal(values.length, local.n)
    assert.ok(
      eve.n > 1 && eve.p.every((n, i, a) => n > 0 && Number.isFinite(n) && (!i || n >= a[i - 1])),
    )
    assert.equal(eve.p.length, 101)
    assert.equal(local.p.length, 101)
    for (let i = 0; i <= 100; i++) {
      const k = ((values.length - 1) * i) / 100,
        j = Math.floor(k)
      const q = values[j] + (k - j) * (values[Math.ceil(k)] - values[j])
      assert.ok(Math.abs(q - local.p[i]) <= q * 6e-9, metric + ' p' + i)
    }
    assert.deepEqual(
      local.below,
      limits[metric.split(' ').at(-1)].map((x) => values.filter((v) => v < x).length),
    )
  }
  for (const width of [1440, 870, 760, 390, 320]) {
    await page.setViewportSize({ width, height: width > 800 ? 1060 : 980 })
    await page.locator('nav button').first().click()
    await page.locator('#log').click()
    await page.locator('[data-value="50"]').click()
    await page.evaluate(() => window.scrollTo(0, 0))
    if (artifact) await page.screenshot({ path: join(artifact, `study-${width}.jpg`), quality: 91 })
    const seen = await page.evaluate(() => {
      const one = (q) => document.querySelector(q),
        all = (q) => [...document.querySelectorAll(q)]
      const seen = []
      for (const b of all('nav button')) {
        b.click()
        const select = one('select')
        for (const opt of [...select.options]) {
          select.value = opt.value
          select.dispatchEvent(new Event('change'))
          seen.push(opt.value)
          for (const mode of all('.modes button')) {
            mode.click()
            for (const v of [0, 1, 25, 50, 75, 99, 100]) {
              one('#slide').value = v
              one('#slide').dispatchEvent(new Event('input'))
              if (
                document.body.scrollWidth > innerWidth ||
                /NaN|Infinity|undefined/.test(document.body.innerText + one('svg').innerHTML)
              )
                throw Error('Invalid view ' + opt.value + ' ' + v)
              if (
                all('tbody tr').length !== 7 ||
                all('path.trace').length !== 2 ||
                all('.pin').length !== 2
              )
                throw Error('Missing series ' + opt.value)
              const bounds = one('svg').getBoundingClientRect()
              for (const node of all('svg text,.pin')) {
                const r = node.getBoundingClientRect()
                if (
                  r.left < bounds.left - 3 ||
                  r.right > bounds.right + 3 ||
                  r.top < bounds.top ||
                  r.bottom > bounds.bottom + 4
                )
                  throw Error(
                    [
                      innerWidth,
                      opt.value,
                      node.outerHTML,
                      r.left,
                      r.right,
                      bounds.left,
                      bounds.right,
                    ].join(' '),
                  )
              }
            }
          }
        }
      }
      return seen
    })
    assert.deepEqual(seen.sort(), Object.keys(metrics).sort())
    console.log(width, seen.length, 'metrics, both axes, 7 percentile positions')
  }
  await page.goto(source + '#station-gate-pairs-AU')
  await page.waitForFunction(() => document.querySelector('select').value === 'station gate pairs AU')
  await page.locator('#slide').press('Home')
  assert.match(await page.locator('.result .ref').innerText(), /3,379 km/)
  assert.match(await page.locator('.result .game').innerText(), /1.26 AU/)
  const box = await page.locator('svg').boundingBox()
  await page.mouse.click(box.x + box.width - 21, box.y + 47)
  assert.ok(+(await page.locator('#slide').inputValue()) >= 99)
  assert.deepEqual(errors, [])
  console.log('PASS local distributions, offline references, all metrics and pointer input')
} finally {
  await browser.close()
}
